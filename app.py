import os
import sys
import threading
import traceback
import re
import unicodedata
import secrets
from functools import wraps
from datetime import datetime, date, time as dt_time
from decimal import Decimal
from flask import Flask, request, jsonify, send_from_directory, session, g, Response
from werkzeug.security import generate_password_hash, check_password_hash
import psycopg2
import psycopg2.errors
from psycopg2.extras import RealDictCursor
from flask_cors import CORS
from dotenv import load_dotenv
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import json
import zipfile
import io
from werkzeug.utils import secure_filename
from psycopg2 import Binary
from flask import Flask, render_template, redirect, url_for
try:
    import bcrypt
except ImportError:
    bcrypt = None
load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_URL = os.getenv("BASE_URL", "http://127.0.0.1:5000")

DB_CONFIG = {
    "host": os.getenv("DB_HOST", "localhost"),
    "port": os.getenv("DB_PORT", "5432"),
    "dbname": os.getenv("DB_NAME", "telmex-sistema"),
    "user": os.getenv("DB_USER", "postgres"),
    "password": os.getenv("DB_PASSWORD", ""),
    "connect_timeout": 5,
    "options": "-c lock_timeout=10000",
}

DOWNLOAD_DIR = os.path.expanduser(
    os.getenv("DOWNLOAD_DIR", "~/descargas_quejas")
)

os.makedirs(DOWNLOAD_DIR, exist_ok=True)

USUARIO_VACIO = {
    "id_usuario": None,
    "nombre": None,
    "usuario": None,
    "rol": None,
    "correo": None,
    "login_at": None,
}

USUARIO_ACTIVO_SELENIUM = dict(USUARIO_VACIO)

LOCK_SELENIUM = threading.Lock()
HILO_SELENIUM = None
SELENIUM_INICIADO = False

ROLES_VALIDOS = (
    "administrador",
    "operador",
    "visitante"
)

CORREO_REGEX = re.compile(
    r"^[^\s@]+@[^\s@]+\.[^\s@]+$"
)

TIEMPO_EXPIRACION_PRESENCIA = 90
SESION_INACTIVIDAD_MIN = int(os.getenv("SESION_INACTIVIDAD_MIN", "16"))
SESION_INACTIVIDAD_HOLGURA_SEG = 30
TIEMPO_INACTIVIDAD_SESION = (
    SESION_INACTIVIDAD_MIN * 60 + SESION_INACTIVIDAD_HOLGURA_SEG
)


def conectar_bd():
    try:
        return psycopg2.connect(**DB_CONFIG)
    except Exception as e:
        print(f"[ERROR BD] No se pudo conectar: {e}")
        return None

def cerrar(conn=None, cur=None, rollback=False):

    try:
        if cur:
            cur.close()
    except Exception:
        pass

    try:
        if conn:
            if rollback:
                conn.rollback()
            conn.close()
    except Exception:
        pass
def a_json(valor):

    if valor is None:
        return None
    if isinstance(valor, (datetime, date, dt_time)):
        return valor.isoformat()

    if isinstance(valor, Decimal):
        return float(valor)

    if isinstance(valor, (bytes, memoryview)):
        return bytes(valor).decode("latin-1", errors="replace")

    return valor


def fila_a_json(fila):
    return {
        clave: a_json(valor)
        for clave, valor in fila.items()
    }


def respuesta_error(mensaje, codigo=500, **extra):

    datos = {
        "ok": False,
        "mensaje": mensaje
    }

    datos.update(extra)

    return jsonify(datos), codigo


def generar_codigo_6_digitos():
    return str(secrets.randbelow(900000) + 100000)
def enviar_correo_html(destino, asunto, cuerpo_html):

    remitente = os.getenv(
        "MAIL_USUARIO",
        "tucorreo@gmail.com"
    )

    password_correo = os.getenv("MAIL_PASSWORD", "")
    servidor_smtp = os.getenv("MAIL_SERVIDOR", "smtp.gmail.com")
    puerto_smtp = int(os.getenv("MAIL_PUERTO", 587))

    mensaje = MIMEMultipart("alternative")
    mensaje["Subject"] = asunto
    mensaje["From"] = remitente
    mensaje["To"] = destino

    mensaje.attach(MIMEText(cuerpo_html, "html"))

    with smtplib.SMTP(
        servidor_smtp,
        puerto_smtp,
        timeout=30
    ) as servidor:

        servidor.starttls()
        servidor.login(remitente, password_correo)
        servidor.sendmail(
            remitente,
            destino,
            mensaje.as_string()
        )
def registrar_ultimo_acceso(id_usuario):

    conn = conectar_bd()

    if not conn:
        return

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            UPDATE usuarios
            SET ultimo_acceso = CURRENT_TIMESTAMP
            WHERE id_usuario = %s
        """, (id_usuario,))

        conn.commit()

    except Exception as e:
        print(f"[WARN ULTIMO ACCESO] {e}")

    finally:
        cerrar(conn, cur, rollback=True)


def eliminar_cuenta_pendiente(correo):

    conn = conectar_bd()

    if not conn:
        return

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            DELETE FROM usuarios
            WHERE correo = %s
            AND activo = FALSE
        """, (correo,))

        conn.commit()

    except Exception as e:
        print(f"[WARN CUENTA PENDIENTE] {e}")

    finally:
        cerrar(conn, cur, rollback=True)


def verificar_configuracion():

    print("\n" + "=" * 46)
    print(" CONFIGURACIÓN DEL SISTEMA")
    print("=" * 46)

    conn = conectar_bd()

    if conn:
        print("✓ Configuración de PostgreSQL detectada.")
        conn.close()
    else:
        print("✗ No se pudo conectar a PostgreSQL.")

    print("=" * 46 + "\n")
# VALIDACIÓN DE SESIÓN
def _ahora_ts():
    return datetime.now().timestamp()


def sesion_inactiva_expirada():
    """True si pasó más tiempo del permitido desde la última actividad
    reportada por el usuario (solo /api/sesion/actividad y el login la
    renuevan; las consultas automáticas NO mantienen viva la sesión)."""
    ultima = session.get("_ultima_actividad")
    if ultima is None:
        session["_ultima_actividad"] = _ahora_ts()
        return False

    try:
        return (_ahora_ts() - float(ultima)) > TIEMPO_INACTIVIDAD_SESION
    except (TypeError, ValueError):
        return True
def cerrar_sesion_por_inactividad():
    global USUARIO_ACTIVO_SELENIUM
    print("[SESION] Cerrada por inactividad.")
    eliminar_presencia_actual()
    USUARIO_ACTIVO_SELENIUM = dict(USUARIO_VACIO)
    session.clear()
def usuario_sesion_vigente():
    usuario_sesion = session.get("usuario")
    if not usuario_sesion:
        g.sesion_invalida = True
        return None
    if sesion_inactiva_expirada():
        cerrar_sesion_por_inactividad()
        g.sesion_invalida = True
        return None
    conn = conectar_bd()
    if not conn:
        return None
    cur = None
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        cur.execute("""
            SELECT
                id_usuario,
                nombre,
                usuario,
                correo,
                rol,
                activo
            FROM public.usuarios
            WHERE id_usuario = %s
        """, (
            usuario_sesion.get("id_usuario"),
        ))

        fila = cur.fetchone()

        if not fila or fila["activo"] is False:
            g.sesion_invalida = True
            session.pop("usuario", None)
            session.pop("_presencia_id", None)
            return None

        return fila

    except Exception as e:
        print("[ERROR VALIDAR SESIÓN VIGENTE]", e)
        return None

    finally:
        cerrar(conn, cur, rollback=True)


def es_local():

    ip = request.remote_addr or ""

    return ip in (
        "127.0.0.1",
        "::1"
    )
# SEGURIDAD Y ADMINISTRACIÓN DE USUARIOS
def verificar_password(password_ingresada, password_guardada):

    if not password_ingresada or not password_guardada:
        return False, False

    password_guardada = str(password_guardada)

    # Contraseñas bcrypt que pudieran venir de Express.
    if password_guardada.startswith(("$2a$", "$2b$", "$2y$")):

        if bcrypt is None:
            print(
                "[ERROR PASSWORD] Instala bcrypt con: pip install bcrypt"
            )
            return False, False

        try:
            valido = bcrypt.checkpw(
                password_ingresada.encode("utf-8"),
                password_guardada.encode("utf-8")
            )

            return valido, valido

        except Exception as e:
            print("[ERROR BCRYPT]", e)
            return False, False

    # Contraseñas cifradas con Werkzeug.
    if password_guardada.startswith(("scrypt:", "pbkdf2:")):

        try:
            valido = check_password_hash(
                password_guardada,
                password_ingresada
            )

            return valido, False

        except Exception as e:
            print("[ERROR VERIFICAR PASSWORD]", e)
            return False, False

    # Compatibilidad con contraseñas antiguas en texto plano.
    valido = secrets.compare_digest(
        password_guardada,
        password_ingresada
    )

    return valido, valido
# REP QPENDIENTES
REP_QP_TTL_SEG = 120 
def _refrescar_rep_qp():
    """Recalcula el snapshot (una sola pasada SQL). Devuelve la fecha de corte."""
    conn = conectar_bd()

    if not conn:
        raise RuntimeError("No se pudo conectar a PostgreSQL.")

    try:
        with conn, conn.cursor() as cur:
            cur.execute("SELECT public.rep_qp_refrescar()")
            return cur.fetchone()[0]
    finally:
        conn.close()


def _leer_rep_qp():
    conn = conectar_bd()

    if not conn:
        raise RuntimeError("No se pudo conectar a PostgreSQL.")

    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT tabla, area_cope, col_idx, valor, fecha_corte,
                       actualizado_at,
                       EXTRACT(EPOCH FROM (now() - actualizado_at))::int
                FROM public.vw_rep_qpendientes_ultimo
                ORDER BY tabla, area_cope, col_idx
            """)
            return cur.fetchall()
    finally:
        conn.close()

import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

CARPETA_PUBLIC = os.path.join(BASE_DIR, "public")
CARPETA_TEMPLATES = os.path.join(BASE_DIR, "templates")
CARPETA_JS = os.path.join(CARPETA_PUBLIC, "js")
CARPETA_CSS = os.path.join(CARPETA_PUBLIC, "css")
app = Flask(
    __name__,
    template_folder=CARPETA_TEMPLATES,
    static_folder=CARPETA_PUBLIC,
    static_url_path="/public"
)
app.secret_key = os.getenv(
    "SECRET_KEY",
    "telmex-sistema-clave-local"
)
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"


@app.after_request
def marcar_sesion_invalida(respuesta):
    """Distingue 'sesión expirada' de otros 401 (p. ej. fallo de la BD)
    para que el navegador regrese al inicio de sesión solo cuando toca."""

    if respuesta.status_code == 401 and getattr(g, "sesion_invalida", False):
        respuesta.headers["X-Sesion-Invalida"] = "1"

    return respuesta

RUTA_MAPA_JS = os.path.join(
    CARPETA_JS,
    "mapa.js"
)

RUTA_MAPA_CSS = os.path.join(
    CARPETA_CSS,
    "mapa.css"
)
print("Directorio principal:", BASE_DIR)
print("Carpeta pública:", CARPETA_PUBLIC)
print("Carpeta JavaScript:", CARPETA_JS)
print("Carpeta CSS:", CARPETA_CSS)
print(
    "Archivo mapa.js:",
    "ENCONTRADO" if os.path.isfile(RUTA_MAPA_JS) else "NO ENCONTRADO"
)

print(
    "Archivo mapa.css:",
    "ENCONTRADO" if os.path.isfile(RUTA_MAPA_CSS) else "NO ENCONTRADO"
)
@app.route("/api/rep-qpendientes", methods=["GET"])
def obtener_rep_qpendientes():

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    try:
        filas = _leer_rep_qp()

        vencida = bool(filas) and filas[0][6] > REP_QP_TTL_SEG

        if not filas or vencida or request.args.get("forzar") == "1":
            _refrescar_rep_qp()
            filas = _leer_rep_qp()

        # {tabla: {area: [v0, v1, ...]}}  (el JS calcula los Totales)
        tablas = {}

        for tabla, area, idx, valor, _fc, _act, _edad in filas:
            lista = tablas.setdefault(tabla, {}).setdefault(area, [])
            while len(lista) <= idx:
                lista.append(0)
            lista[idx] = valor

        return jsonify({
            "ok": True,
            "fecha_corte": a_json(filas[0][4]) if filas else None,
            "actualizado": a_json(filas[0][5]) if filas else None,
            "tablas": tablas
        }), 200

    except psycopg2.errors.UndefinedTable:
        return respuesta_error(
            "Falta ejecutar 01_rep_qpendientes.sql en PostgreSQL.", 404
        )

    except Exception as e:
        print("[ERROR REP QPENDIENTES]", e)
        traceback.print_exc()
        return respuesta_error("No se pudo consultar REP QPENDIENTES.")


@app.route("/api/rep-qpendientes/refrescar", methods=["POST"])
def refrescar_rep_qpendientes():
    """Para llamarlo desde Selenium al terminar de cargar el portal
    (solo local) o manualmente con la sesión iniciada."""

    if not (es_local() or usuario_sesion_vigente()):
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    try:
        fecha = _refrescar_rep_qp()

        return jsonify({
            "ok": True,
            "fecha_corte": a_json(fecha)
        }), 200

    except Exception as e:
        print("[ERROR REFRESCAR REP QPENDIENTES]", e)
        traceback.print_exc()
        return respuesta_error("No se pudo recalcular REP QPENDIENTES.")


def requiere_administrador(funcion):

    @wraps(funcion)
    def decorador(*args, **kwargs):

        usuario_actual = usuario_sesion_vigente()

        if not usuario_actual:
            return respuesta_error(
                "Debes iniciar sesión.",
                401
            )

        rol = str(
            usuario_actual.get("rol") or ""
        ).strip().lower()

        if rol != "administrador":
            return respuesta_error(
                "No tienes permisos para administrar usuarios.",
                403
            )

        return funcion(*args, **kwargs)

    return decorador


def validar_datos_usuario(datos, es_edicion=False):

    nombre = str(datos.get("nombre", "")).strip()
    usuario = str(datos.get("usuario", "")).strip()
    correo = str(datos.get("correo", "")).strip().lower()
    rol = str(datos.get("rol", "")).strip().lower()
    password = str(datos.get("password", ""))

    if not nombre or not usuario or not correo or not rol:
        return None, "Completa nombre, usuario, correo y rol."

    if len(nombre) > 150:
        return None, "El nombre no puede superar los 150 caracteres."

    if len(usuario) > 100:
        return None, "El usuario no puede superar los 100 caracteres."

    if len(correo) > 150 or not CORREO_REGEX.match(correo):
        return None, "El correo electrónico no es válido."

    if rol not in ROLES_VALIDOS:
        return None, "El rol seleccionado no es válido."

    if not es_edicion and len(password) < 8:
        return None, "La contraseña debe tener al menos 8 caracteres."

    if es_edicion and password and len(password) < 8:
        return None, "La nueva contraseña debe tener al menos 8 caracteres."

    return {
        "nombre": nombre,
        "usuario": usuario,
        "correo": correo,
        "rol": rol,
        "password": password
    }, None
def crear_tabla_historial():
    conn = conectar_bd()
    if not conn:
        return
    cur = None
    try:
        cur = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS historial_descargas (
                id_historial SERIAL PRIMARY KEY,
                archivo VARCHAR(255) NOT NULL,
                fecha_descarga TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                cantidad_registros INTEGER DEFAULT 0,
                origen VARCHAR(100),
                estado VARCHAR(50),
                observaciones TEXT,
                tamano_bytes BIGINT DEFAULT 0,
                fecha_archivo TIMESTAMP WITHOUT TIME ZONE
            )
        """)
        cur.execute("""
            ALTER TABLE public.historial_descargas
            ADD COLUMN IF NOT EXISTS fecha_archivo TIMESTAMP WITHOUT TIME ZONE
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_historial_descargas_fecha
            ON public.historial_descargas (fecha_descarga DESC)
        """)

        conn.commit()
        print("✓ Tabla historial_descargas verificada.")

    except Exception as e:
        print(f"[ERROR] Tabla historial: {e}")
        cerrar(conn, cur, rollback=True)
        return

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


def crear_tabla_credenciales_portal():

    conn = conectar_bd()

    if not conn:
        return

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            CREATE TABLE IF NOT EXISTS credenciales_portal (
                id_credencial SERIAL PRIMARY KEY,
                id_usuario INTEGER NOT NULL,
                usuario_portal VARCHAR(150) NOT NULL,
                password_portal TEXT NOT NULL,
                fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_credencial_usuario
                    FOREIGN KEY (id_usuario)
                    REFERENCES usuarios(id_usuario)
                    ON DELETE CASCADE,
                CONSTRAINT unique_usuario_portal
                    UNIQUE (id_usuario)
            )
        """)

        conn.commit()
        print("✓ Tabla credenciales_portal verificada.")

    except Exception as e:
        print(f"[ERROR] Tabla credenciales_portal: {e}")
        cerrar(conn, cur, rollback=True)
        return

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


def crear_tablas_qj_cuautla():

    conn = conectar_bd()

    if not conn:
        print(
            "[ERROR QJ CUAUTLA] "
            "No se pudo conectar para crear estructura."
        )
        return

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            CREATE TABLE IF NOT EXISTS tablas_configuracion (
                id_tabla SERIAL PRIMARY KEY,
                nombre_tabla VARCHAR(255) NOT NULL,
                identificador VARCHAR(100) NOT NULL UNIQUE,
                pagina VARCHAR(100) NOT NULL,
                activa BOOLEAN DEFAULT TRUE,
                fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS columnas_tabla (
                id_columna SERIAL PRIMARY KEY,
                id_tabla INTEGER NOT NULL,
                nombre_columna VARCHAR(150) NOT NULL,
                nombre_visual VARCHAR(255) NOT NULL,
                tipo_dato VARCHAR(50) DEFAULT 'texto',
                posicion INTEGER DEFAULT 0,
                ancho INTEGER DEFAULT 150,
                editable BOOLEAN DEFAULT TRUE,
                visible BOOLEAN DEFAULT TRUE,
                fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_columnas_tabla
                    FOREIGN KEY (id_tabla)
                    REFERENCES tablas_configuracion(id_tabla)
                    ON DELETE CASCADE,
                CONSTRAINT unique_columna_tabla
                    UNIQUE (id_tabla, nombre_columna)
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS estilos_tabla (
                id_estilo SERIAL PRIMARY KEY,
                id_tabla INTEGER NOT NULL UNIQUE,
                color_encabezado VARCHAR(30) DEFAULT '#1e90ff',
                color_texto_encabezado VARCHAR(30) DEFAULT '#ffffff',
                color_fondo VARCHAR(30) DEFAULT '#ffffff',
                color_filas VARCHAR(30) DEFAULT '#ffffff',
                color_fila_alterna VARCHAR(30) DEFAULT '#f2f6fa',
                color_borde VARCHAR(30) DEFAULT '#cccccc',
                color_texto VARCHAR(30) DEFAULT '#000000',
                tipo_letra VARCHAR(100) DEFAULT 'Arial',
                tamano_letra INTEGER DEFAULT 14,
                tamano_encabezado INTEGER DEFAULT 14,
                alto_fila INTEGER DEFAULT 35,
                alineacion VARCHAR(30) DEFAULT 'center',
                bordes BOOLEAN DEFAULT TRUE,
                fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_estilos_tabla
                    FOREIGN KEY (id_tabla)
                    REFERENCES tablas_configuracion(id_tabla)
                    ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS registros_tabla (
                id_registro SERIAL PRIMARY KEY,
                id_tabla INTEGER NOT NULL,
                datos JSONB NOT NULL DEFAULT '{}'::jsonb,
                posicion INTEGER DEFAULT 0,
                activo BOOLEAN DEFAULT TRUE,
                creado_por INTEGER,
                actualizado_por INTEGER,
                fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_registros_tabla
                    FOREIGN KEY (id_tabla)
                    REFERENCES tablas_configuracion(id_tabla)
                    ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS historial_ediciones_tablas (
                id_historial SERIAL PRIMARY KEY,
                id_tabla INTEGER NOT NULL,
                id_usuario INTEGER,
                tipo_operacion VARCHAR(100) NOT NULL,
                descripcion TEXT,
                datos_anteriores JSONB,
                datos_nuevos JSONB,
                fecha_operacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_historial_tabla
                    FOREIGN KEY (id_tabla)
                    REFERENCES tablas_configuracion(id_tabla)
                    ON DELETE CASCADE
            )
        """)

        conn.commit()

        print("✓ Estructura de TABLAS QJ CUAUTLA verificada.")

    except Exception as e:
        print(
            "[ERROR QJ CUAUTLA] "
            "No se pudo crear estructura:",
            e
        )
        traceback.print_exc()
        cerrar(conn, cur, rollback=True)
        return

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


def preparar_estructura_quejas():
    """
    Crea las tablas que usan los endpoints de quejas:
      - columnas_personalizadas_quejas
      - comentarios_quejas (separada de "INFORMACION DEL PORTAL"
        para que Selenium no borre los comentarios al recargar datos)
    """

    conn = conectar_bd()

    if not conn:
        return False

    try:
        with conn, conn.cursor() as cur:

            cur.execute("""
                CREATE TABLE IF NOT EXISTS public.columnas_personalizadas_quejas (
                    id_columna SERIAL PRIMARY KEY,
                    nombre_visual VARCHAR(255) NOT NULL,
                    nombre_columna VARCHAR(150) NOT NULL UNIQUE,
                    tipo_dato VARCHAR(50) DEFAULT 'texto',
                    posicion INTEGER DEFAULT 0,
                    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            cur.execute("""
                CREATE TABLE IF NOT EXISTS public.comentarios_quejas (
                    folio TEXT PRIMARY KEY,
                    comentario TEXT,
                    actualizado_por INTEGER,
                    fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

        print("✓ Estructura de quejas verificada.")
        return True

    except Exception as e:
        print(f"[ERROR ESTRUCTURA QUEJAS] {e}")
        traceback.print_exc()
        return False

    finally:
        conn.close()


def preparar_estructura_portal():

    conn = conectar_bd()

    if not conn:
        return False

    try:
        with conn, conn.cursor() as cur:

            cur.execute("""
                CREATE TABLE IF NOT EXISTS usuarios (
                    id_usuario SERIAL PRIMARY KEY,
                    nombre VARCHAR(150),
                    usuario VARCHAR(100) UNIQUE,
                    correo VARCHAR(150) UNIQUE,
                    password TEXT,
                    rol VARCHAR(50) DEFAULT 'visitante'
                )
            """)

            cur.execute("""
                ALTER TABLE IF EXISTS usuarios
                ADD COLUMN IF NOT EXISTS token_recuperacion VARCHAR(6);

                ALTER TABLE IF EXISTS usuarios
                ADD COLUMN IF NOT EXISTS token_expiracion TIMESTAMP;

                ALTER TABLE IF EXISTS usuarios
                ADD COLUMN IF NOT EXISTS intentos_token INT DEFAULT 3;

                ALTER TABLE IF EXISTS usuarios
                ADD COLUMN IF NOT EXISTS bloqueo_hasta TIMESTAMP;

                ALTER TABLE IF EXISTS usuarios
                ADD COLUMN IF NOT EXISTS activo BOOLEAN DEFAULT TRUE;

                ALTER TABLE IF EXISTS usuarios
                ADD COLUMN IF NOT EXISTS token_verificado BOOLEAN DEFAULT FALSE;

                ALTER TABLE IF EXISTS usuarios
                ADD COLUMN IF NOT EXISTS fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

                ALTER TABLE IF EXISTS usuarios
                ADD COLUMN IF NOT EXISTS ultimo_acceso TIMESTAMP;
            """)

        print(
            "✓ Estructura de usuarios y portal "
            "verificada correctamente."
        )

        return True

    except Exception as e:
        print(f"[ERROR PORTAL] preparar_estructura_portal: {e}")
        traceback.print_exc()
        return False

    finally:
        conn.close()
PAGINA_QJ = "qj-cuautla"

TABLAS_QJ = [
    ("pendientes", "Quejas Pendientes COPE CUAUTLA", ["COPE", "Total"]),
    ("dilacion", "Rango Dilación", ["Rango Dilación", "Total"]),
    ("reparador", "Reparador", ["Reparador", "Recibidas", "Liquidadas", "PVE"]),
    ("analisis", "Análisis de Quejas", ["COPE", "Total", "Atendidas", "Pendientes"]),
    ("asignadas", "Quejas Asignadas", ["COPE", "Total"]),
    ("sin-asignar", "Quejas Sin Asignar", ["COPE", "Pendientes"]),
    ("liberacion", "Quejas Liberación", ["COPE", "Total"]),
    ("comerciales", "Quejas Comerciales", ["COPE", "0 - 1", "2 - 3", "4+", "Total"]),
    ("case", "Quejas CASE", ["COPE", "Total"]),
    ("desagregacion", "Quejas Desagregación", ["COPE", "Total"]),
    ("escalacion", "Quejas Escalación", ["COPE", "Total"]),
    ("cobre", "Quejas COBRE", ["COPE", "Total"]),
]
def slug(texto):

    t = unicodedata.normalize(
        "NFKD",
        texto or ""
    ).encode(
        "ascii",
        "ignore"
    ).decode().lower()

    t = re.sub(r"[^a-z0-9]+", "_", t).strip("_")

    return t or "col"


def seed_tablas_qj():

    conn = conectar_bd()

    if not conn:
        raise RuntimeError("No se pudo conectar a PostgreSQL")

    try:
        with conn, conn.cursor() as cur:

            for ident, nombre, cols in TABLAS_QJ:

                cur.execute("""
                    INSERT INTO tablas_configuracion (
                        nombre_tabla,
                        identificador,
                        pagina
                    )
                    VALUES (%s, %s, %s)
                    ON CONFLICT (identificador)
                    DO UPDATE SET pagina = EXCLUDED.pagina
                    RETURNING id_tabla
                """, (
                    nombre,
                    ident,
                    PAGINA_QJ
                ))

                id_tabla = cur.fetchone()[0]

                cur.execute("""
                    SELECT COUNT(*)
                    FROM columnas_tabla
                    WHERE id_tabla = %s
                """, (id_tabla,))

                if cur.fetchone()[0] == 0:

                    for pos, visual in enumerate(cols):

                        cur.execute("""
                            INSERT INTO columnas_tabla (
                                id_tabla,
                                nombre_columna,
                                nombre_visual,
                                posicion
                            )
                            VALUES (%s, %s, %s, %s)
                        """, (
                            id_tabla,
                            slug(visual),
                            visual,
                            pos
                        ))

                cur.execute("""
                    INSERT INTO estilos_tabla (id_tabla)
                    VALUES (%s)
                    ON CONFLICT (id_tabla) DO NOTHING
                """, (id_tabla,))

        print("✓ Seed TABLAS QJ CUAUTLA completado.")

    finally:
        conn.close()
EXTENSIONES_TEMPORALES_DESCARGA = (
    ".crdownload",
    ".part",
    ".tmp",
    ".download",
)
def _nombre_seguro_descarga(nombre_archivo):
    """Devuelve solamente el nombre, nunca una ruta recibida del cliente."""
    if nombre_archivo is None:
        return ""
    nombre = str(nombre_archivo).replace("\\", "/").strip()
    nombre = os.path.basename(nombre)
    if nombre in ("", ".", ".."):
        return ""
    return nombre
def _fecha_modificacion_archivo(ruta):
    try:
        return datetime.fromtimestamp(os.path.getmtime(ruta))
    except (OSError, TypeError, ValueError):
        return None
def registrar_descarga(
    archivo,
    cantidad_registros=0,
    origen="Selenium",
    estado="Completada",
    observaciones="",
    tamano_bytes=0,
):
    """Registra una descarga sin alterar las demás tablas del sistema."""

    archivo = _nombre_seguro_descarga(archivo)
    if not archivo:
        print("[HISTORIAL] Se rechazó un nombre de archivo vacío o inválido.")
        return False

    ruta = os.path.join(DOWNLOAD_DIR, archivo)
    fecha_archivo = _fecha_modificacion_archivo(ruta)

    try:
        tamano = int(tamano_bytes or 0)
    except (TypeError, ValueError):
        tamano = 0

    # Si el archivo ya está disponible, sus metadatos reales tienen prioridad.
    if os.path.isfile(ruta):
        try:
            tamano = os.path.getsize(ruta)
        except OSError:
            pass

    try:
        cantidad = int(cantidad_registros or 0)
    except (TypeError, ValueError):
        cantidad = 0

    conn = conectar_bd()
    if not conn:
        return False

    cur = None
    try:
        cur = conn.cursor()
        cur.execute("""
            INSERT INTO public.historial_descargas (
                archivo,
                cantidad_registros,
                origen,
                estado,
                observaciones,
                tamano_bytes,
                fecha_archivo
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """, (
            archivo,
            max(cantidad, 0),
            str(origen or "Selenium")[:100],
            str(estado or "Completada")[:50],
            str(observaciones or ""),
            max(tamano, 0),
            fecha_archivo,
        ))
        conn.commit()
        return True

    except Exception as e:
        print("[ERROR REGISTRAR DESCARGA]", e)
        conn.rollback()
        return False

    finally:
        cerrar(conn, cur)


def sincronizar_descargas_con_historial():
    """
    Incorpora al historial los archivos que ya existen en DOWNLOAD_DIR.
    La comparación por nombre, tamaño y fecha de modificación evita que
    cada consulta GET vuelva a insertar los mismos archivos.
    """

    if not os.path.isdir(DOWNLOAD_DIR):
        try:
            os.makedirs(DOWNLOAD_DIR, exist_ok=True)
        except OSError as e:
            print("[HISTORIAL] No se pudo preparar DOWNLOAD_DIR:", e)
            return 0

    conn = conectar_bd()
    if not conn:
        return 0

    cur = None
    insertados = 0

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute("""
            SELECT archivo, tamano_bytes, fecha_archivo
            FROM public.historial_descargas
        """)

        existentes = cur.fetchall()
        claves_exactas = set()
        claves_legacy = set()

        for registro in existentes:
            nombre = registro.get("archivo") or ""
            tamano = int(registro.get("tamano_bytes") or 0)
            fecha_archivo = registro.get("fecha_archivo")

            if fecha_archivo is None:
                # Compatibilidad con registros creados antes de esta actualización.
                claves_legacy.add((nombre, tamano))
            else:
                claves_exactas.add((nombre, tamano, fecha_archivo))

        try:
            elementos = list(os.scandir(DOWNLOAD_DIR))
        except OSError as e:
            print("[HISTORIAL] No se pudo leer la carpeta de descargas:", e)
            return 0

        for elemento in elementos:
            try:
                if not elemento.is_file():
                    continue

                nombre = _nombre_seguro_descarga(elemento.name)
                if not nombre or nombre.startswith("."):
                    continue

                if nombre.lower().endswith(EXTENSIONES_TEMPORALES_DESCARGA):
                    continue

                stat = elemento.stat()
                tamano = int(stat.st_size)
                fecha_archivo = datetime.fromtimestamp(stat.st_mtime)
                clave = (nombre, tamano, fecha_archivo)

                if clave in claves_exactas or (nombre, tamano) in claves_legacy:
                    continue

                cur.execute("""
                    INSERT INTO public.historial_descargas (
                        archivo,
                        fecha_descarga,
                        cantidad_registros,
                        origen,
                        estado,
                        observaciones,
                        tamano_bytes,
                        fecha_archivo
                    )
                    VALUES (
                        %s,
                        %s,
                        0,
                        %s,
                        %s,
                        %s,
                        %s,
                        %s
                    )
                """, (
                    nombre,
                    fecha_archivo,
                    "Carpeta de descargas",
                    "Disponible",
                    "Detectado automáticamente al sincronizar el historial.",
                    tamano,
                    fecha_archivo,
                ))

                claves_exactas.add(clave)
                insertados += 1

            except OSError as e:
                print(f"[HISTORIAL] No se pudo revisar {elemento.name}: {e}")

        conn.commit()
        if insertados:
            print(f"[HISTORIAL] Se sincronizaron {insertados} archivo(s) nuevo(s).")
        return insertados

    except Exception as e:
        print("[ERROR SINCRONIZAR HISTORIAL]", e)
        traceback.print_exc()
        conn.rollback()
        return 0

    finally:
        cerrar(conn, cur)


@app.route("/api/historial-descargas", methods=["GET", "POST"])
def historial_descargas():

    # Selenium utiliza POST desde la misma máquina donde corre Flask.
    if request.method == "POST":
        if not es_local():
            return respuesta_error("Acceso no permitido.", 403)

        datos = request.get_json(silent=True) or {}
        archivo = datos.get("archivo")

        if not archivo:
            return respuesta_error("Falta el nombre del archivo.", 400)

        try:
            ok = registrar_descarga(
                archivo=archivo,
                cantidad_registros=datos.get("cantidad_registros", 0),
                origen=datos.get("origen", "Selenium"),
                estado=datos.get("estado", "Completada"),
                observaciones=datos.get("observaciones", ""),
                tamano_bytes=datos.get("tamano_bytes", 0),
            )
        except Exception as e:
            print("[ERROR POST HISTORIAL]", e)
            traceback.print_exc()
            return respuesta_error("Error registrando la descarga.", 500)

        if not ok:
            return respuesta_error("No se pudo registrar la descarga.", 500)

        return jsonify({
            "ok": True,
            "mensaje": "Descarga registrada correctamente.",
            "archivo": _nombre_seguro_descarga(archivo),
        }), 200

    # GET: sincroniza archivos locales y devuelve todos los registros,
    # incluidos los históricos guardados previamente en PostgreSQL.
    sincronizar_descargas_con_historial()

    conn = conectar_bd()
    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.", 500)

    cur = None
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute("""
            SELECT
                id_historial,
                archivo,
                fecha_descarga,
                cantidad_registros,
                origen,
                estado,
                observaciones,
                tamano_bytes
            FROM public.historial_descargas
            ORDER BY fecha_descarga DESC, id_historial DESC
        """)

        registros = cur.fetchall()
        descargas = []

        for registro in registros:
            fecha = registro.get("fecha_descarga")
            descargas.append({
                "id_historial": registro.get("id_historial"),
                "fecha": fecha.strftime("%d/%m/%Y") if fecha else "",
                "hora": fecha.strftime("%H:%M:%S") if fecha else "",
                "timestamp": fecha.isoformat() if fecha else "",
                "archivo": registro.get("archivo") or "",
                "origen": registro.get("origen") or "",
                "tamano_bytes": registro.get("tamano_bytes") or 0,
                "estado": registro.get("estado") or "",
                "observaciones": registro.get("observaciones") or "",
                "cantidad_registros": registro.get("cantidad_registros") or 0,
            })

        return jsonify({
            "ok": True,
            "total": len(descargas),
            "descargas": descargas,
        }), 200

    except Exception as e:
        print("[ERROR OBTENER HISTORIAL]", e)
        traceback.print_exc()
        return respuesta_error("Error obteniendo el historial de descargas.", 500)

    finally:
        cerrar(conn, cur)


@app.route(
    "/api/historial-descargas/archivo/<path:nombre_archivo>",
    methods=["GET"]
)
def descargar_archivo_historial(nombre_archivo):

    nombre_archivo = _nombre_seguro_descarga(nombre_archivo)
    if not nombre_archivo:
        return respuesta_error("Nombre de archivo inválido.", 400)

    ruta = os.path.join(DOWNLOAD_DIR, nombre_archivo)
    if not os.path.isfile(ruta):
        return respuesta_error("Archivo no encontrado.", 404)

    return send_from_directory(
        DOWNLOAD_DIR,
        nombre_archivo,
        as_attachment=True,
        download_name=nombre_archivo,
    )


# SELENIUM - FORZAR ACTUALIZACIÓN
@app.route("/api/selenium/forzar-actualizacion", methods=["POST"])
def forzar_actualizacion_selenium():
    try:
        from automatizacion_portal import evento_manual
        evento_manual.set()
        return jsonify({"ok": True, "mensaje": "Actualización solicitada. Selenium revisará el portal en breve."})
    except ImportError:
        return respuesta_error("El módulo de Selenium no está disponible")
    except Exception:
        return respuesta_error("No se pudo solicitar la actualización")
    
# ADMINISTRACIÓN DE USUARIOS
@app.route("/api/usuarios", methods=["GET"])
@requiere_administrador
def obtener_usuarios():

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        cur.execute("""
            SELECT
                id_usuario,
                nombre,
                usuario,
                correo,
                LOWER(TRIM(rol)) AS rol,
                fecha_registro,
                ultimo_acceso
            FROM public.usuarios
            ORDER BY id_usuario ASC
        """)

        usuarios = [
            fila_a_json(fila)
            for fila in cur.fetchall()
        ]

        return jsonify({
            "ok": True,
            "usuarios": usuarios,
            "total": len(usuarios)
        }), 200

    except Exception as e:
        print("[USUARIOS] Error al consultar:", e)
        traceback.print_exc()
        return respuesta_error("No se pudieron consultar los usuarios.")

    finally:
        cerrar(conn, cur)


@app.route("/api/usuarios", methods=["POST"])
@requiere_administrador
def crear_usuario():

    datos = request.get_json(silent=True) or {}

    usuario_datos, error = validar_datos_usuario(datos)

    if error:
        return respuesta_error(error, 400)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        password_hash = generate_password_hash(
            usuario_datos["password"]
        )

        cur.execute("""
            INSERT INTO public.usuarios (
                nombre,
                usuario,
                correo,
                password,
                rol,
                activo
            )
            VALUES (%s, %s, %s, %s, %s, TRUE)
            RETURNING
                id_usuario,
                nombre,
                usuario,
                correo,
                rol,
                fecha_registro,
                ultimo_acceso
        """, (
            usuario_datos["nombre"],
            usuario_datos["usuario"],
            usuario_datos["correo"],
            password_hash,
            usuario_datos["rol"]
        ))

        nuevo_usuario = fila_a_json(cur.fetchone())

        conn.commit()

        return jsonify({
            "ok": True,
            "mensaje": "Usuario registrado correctamente.",
            "usuario": nuevo_usuario
        }), 201

    except psycopg2.errors.UniqueViolation:
        conn.rollback()
        return respuesta_error(
            "El nombre de usuario o correo electrónico ya está registrado.",
            409
        )

    except Exception as e:
        conn.rollback()
        print("[USUARIOS] Error al crear:", e)
        traceback.print_exc()
        return respuesta_error("No se pudo registrar el usuario.")

    finally:
        cerrar(conn, cur)


@app.route("/api/usuarios/<int:id_usuario>", methods=["PUT"])
@requiere_administrador
def actualizar_usuario(id_usuario):

    datos = request.get_json(silent=True) or {}

    usuario_datos, error = validar_datos_usuario(
        datos,
        es_edicion=True
    )

    if error:
        return respuesta_error(error, 400)

    usuario_actual = usuario_sesion_vigente()
    id_actual = int(usuario_actual["id_usuario"])

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        cur.execute("""
            LOCK TABLE public.usuarios
            IN SHARE ROW EXCLUSIVE MODE
        """)

        cur.execute("""
            SELECT id_usuario, rol
            FROM public.usuarios
            WHERE id_usuario = %s
            FOR UPDATE
        """, (id_usuario,))

        usuario_existente = cur.fetchone()

        if not usuario_existente:
            conn.rollback()
            return respuesta_error("El usuario no existe.", 404)

        rol_anterior = str(
            usuario_existente["rol"] or ""
        ).strip().lower()

        nuevo_rol = usuario_datos["rol"]

        if id_usuario == id_actual and nuevo_rol != "administrador":
            conn.rollback()
            return respuesta_error(
                "No puedes quitarte tu propio rol de administrador.",
                403
            )

        if rol_anterior == "administrador" and nuevo_rol != "administrador":

            cur.execute("""
                SELECT COUNT(*) AS total
                FROM public.usuarios
                WHERE LOWER(TRIM(rol)) = 'administrador'
            """)

            total_admins = cur.fetchone()["total"]

            if total_admins <= 1:
                conn.rollback()
                return respuesta_error(
                    "No puedes quitar el rol al último administrador.",
                    400
                )

        if usuario_datos["password"]:

            password_hash = generate_password_hash(
                usuario_datos["password"]
            )

            cur.execute("""
                UPDATE public.usuarios
                SET
                    nombre = %s,
                    usuario = %s,
                    correo = %s,
                    rol = %s,
                    password = %s
                WHERE id_usuario = %s
                RETURNING
                    id_usuario,
                    nombre,
                    usuario,
                    correo,
                    rol,
                    fecha_registro,
                    ultimo_acceso
            """, (
                usuario_datos["nombre"],
                usuario_datos["usuario"],
                usuario_datos["correo"],
                nuevo_rol,
                password_hash,
                id_usuario
            ))

        else:

            cur.execute("""
                UPDATE public.usuarios
                SET
                    nombre = %s,
                    usuario = %s,
                    correo = %s,
                    rol = %s
                WHERE id_usuario = %s
                RETURNING
                    id_usuario,
                    nombre,
                    usuario,
                    correo,
                    rol,
                    fecha_registro,
                    ultimo_acceso
            """, (
                usuario_datos["nombre"],
                usuario_datos["usuario"],
                usuario_datos["correo"],
                nuevo_rol,
                id_usuario
            ))

        usuario_actualizado = fila_a_json(cur.fetchone())

        conn.commit()

        if id_usuario == id_actual:
            session["usuario"].update({
                "nombre": usuario_datos["nombre"],
                "usuario": usuario_datos["usuario"],
                "correo": usuario_datos["correo"],
                "rol": nuevo_rol
            })

        return jsonify({
            "ok": True,
            "mensaje": "Usuario actualizado correctamente.",
            "usuario": usuario_actualizado
        }), 200

    except psycopg2.errors.UniqueViolation:
        conn.rollback()
        return respuesta_error(
            "El nombre de usuario o correo electrónico ya pertenece a otra cuenta.",
            409
        )

    except Exception as e:
        conn.rollback()
        print("[USUARIOS] Error al actualizar:", e)
        traceback.print_exc()
        return respuesta_error("No se pudo actualizar el usuario.")

    finally:
        cerrar(conn, cur)


@app.route("/api/usuarios/<int:id_usuario>", methods=["DELETE"])
@requiere_administrador
def eliminar_usuario(id_usuario):

    usuario_actual = usuario_sesion_vigente()
    id_actual = int(usuario_actual["id_usuario"])

    if id_usuario == id_actual:
        return respuesta_error(
            "No puedes eliminar tu propia cuenta mientras tienes la sesión iniciada.",
            403
        )

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        cur.execute("""
            LOCK TABLE public.usuarios
            IN SHARE ROW EXCLUSIVE MODE
        """)

        cur.execute("""
            SELECT id_usuario, nombre, rol
            FROM public.usuarios
            WHERE id_usuario = %s
            FOR UPDATE
        """, (id_usuario,))

        usuario_existente = cur.fetchone()

        if not usuario_existente:
            conn.rollback()
            return respuesta_error("El usuario no existe.", 404)

        rol = str(
            usuario_existente["rol"] or ""
        ).strip().lower()

        if rol == "administrador":

            cur.execute("""
                SELECT COUNT(*) AS total
                FROM public.usuarios
                WHERE LOWER(TRIM(rol)) = 'administrador'
            """)

            total_admins = cur.fetchone()["total"]

            if total_admins <= 1:
                conn.rollback()
                return respuesta_error(
                    "No puedes eliminar al último administrador.",
                    400
                )

        cur.execute("""
            DELETE FROM public.credenciales_portal
            WHERE id_usuario = %s
        """, (id_usuario,))

        cur.execute("""
            DELETE FROM public.usuarios
            WHERE id_usuario = %s
        """, (id_usuario,))

        conn.commit()

        return jsonify({
            "ok": True,
            "mensaje": "Usuario eliminado correctamente."
        }), 200

    except Exception as e:
        conn.rollback()
        print("[USUARIOS] Error al eliminar:", e)
        traceback.print_exc()
        return respuesta_error("No se pudo eliminar el usuario.")

    finally:
        cerrar(conn, cur)


# ============================================================
# CONTROL DE PRESENCIA DE USUARIOS
# ============================================================

def crear_tabla_sesiones_activas():

    conn = conectar_bd()

    if not conn:
        print("[PRESENCIA] No se pudo conectar a PostgreSQL.")
        return False

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            CREATE TABLE IF NOT EXISTS public.sesiones_activas (
                session_id VARCHAR(255) PRIMARY KEY,
                id_usuario INTEGER NOT NULL,
                ultimo_ping TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_sesiones_activas_usuario
                    FOREIGN KEY (id_usuario)
                    REFERENCES public.usuarios(id_usuario)
                    ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_sesiones_activas_usuario
            ON public.sesiones_activas(id_usuario)
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_sesiones_activas_ping
            ON public.sesiones_activas(ultimo_ping)
        """)

        conn.commit()

        print("[PRESENCIA] Tabla de sesiones activas verificada.")
        return True

    except Exception as e:
        print("[ERROR TABLA PRESENCIA]", e)
        traceback.print_exc()
        cerrar(conn, cur, rollback=True)
        return False

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


def obtener_id_sesion_presencia():

    if not session.get("_presencia_id"):
        session["_presencia_id"] = secrets.token_urlsafe(32)

    return session["_presencia_id"]


def eliminar_presencia_actual():

    session_id = session.get("_presencia_id")

    if not session_id:
        return

    conn = conectar_bd()

    if not conn:
        return

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            DELETE FROM public.sesiones_activas
            WHERE session_id = %s
        """, (session_id,))

        conn.commit()

        print("[PRESENCIA] Sesión eliminada correctamente.")

    except Exception as e:
        print("[ERROR ELIMINAR PRESENCIA]", e)
        cerrar(conn, cur, rollback=True)

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


@app.route("/api/usuarios/presencia", methods=["POST"])
def registrar_presencia():

    usuario = usuario_sesion_vigente()

    if not usuario:
        return respuesta_error(
            "Debes iniciar sesión en el sistema.",
            401
        )

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        session_id = obtener_id_sesion_presencia()
        cur = conn.cursor()

        cur.execute("""
            INSERT INTO public.sesiones_activas (
                session_id,
                id_usuario,
                ultimo_ping
            )
            VALUES (%s, %s, CURRENT_TIMESTAMP)
            ON CONFLICT (session_id)
            DO UPDATE SET
                id_usuario = EXCLUDED.id_usuario,
                ultimo_ping = CURRENT_TIMESTAMP
        """, (
            session_id,
            usuario["id_usuario"]
        ))

        conn.commit()

        return jsonify({
            "ok": True,
            "mensaje": "Presencia actualizada."
        })

    except Exception as e:
        print("[ERROR PRESENCIA]", e)
        traceback.print_exc()
        cerrar(conn, cur, rollback=True)
        return respuesta_error("No se pudo registrar la presencia.")

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


@app.route("/api/usuarios/en-linea", methods=["GET"])
def consultar_usuarios_en_linea():

    usuario = usuario_sesion_vigente()

    if not usuario:
        return respuesta_error("Debes iniciar sesión.", 401)

    rol = str(
        usuario.get("rol") or ""
    ).strip().lower()

    if rol != "administrador":
        return respuesta_error(
            "No tienes permisos para consultar las sesiones.",
            403
        )

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        cur.execute("""
            DELETE FROM public.sesiones_activas
            WHERE ultimo_ping <
                CURRENT_TIMESTAMP - (%s * INTERVAL '1 second')
        """, (TIEMPO_EXPIRACION_PRESENCIA,))

        conn.commit()

        cur.execute("""
            SELECT
                u.id_usuario,
                u.nombre,
                u.usuario,
                u.correo,
                LOWER(TRIM(u.rol)) AS rol,
                u.ultimo_acceso,
                MAX(s.ultimo_ping) AS ultima_actividad,
                COUNT(s.session_id)::INTEGER AS sesiones_activas
            FROM public.usuarios u
            LEFT JOIN public.sesiones_activas s
                ON s.id_usuario = u.id_usuario
            GROUP BY
                u.id_usuario,
                u.nombre,
                u.usuario,
                u.correo,
                u.rol,
                u.ultimo_acceso
            ORDER BY
                MAX(s.ultimo_ping) DESC NULLS LAST,
                u.nombre ASC
        """)

        filas = cur.fetchall()
        usuarios = []

        for fila in filas:

            sesiones = int(fila["sesiones_activas"] or 0)
            conectado = sesiones > 0

            usuarios.append({
                "id_usuario": fila["id_usuario"],
                "nombre": fila["nombre"],
                "usuario": fila["usuario"],
                "correo": fila["correo"],
                "rol": fila["rol"],
                "ultimo_acceso": a_json(fila["ultimo_acceso"]),
                "ultima_actividad": a_json(fila["ultima_actividad"]),
                "sesiones_activas": sesiones,
                "conectado": conectado,
                "estado": "En línea" if conectado else "Desconectado"
            })

        conectados = sum(1 for u in usuarios if u["conectado"])
        desconectados = len(usuarios) - conectados

        total_sesiones = sum(
            u["sesiones_activas"]
            for u in usuarios
        )

        return jsonify({
            "ok": True,
            "total": len(usuarios),
            "conectados": conectados,
            "desconectados": desconectados,
            "sesiones": total_sesiones,
            "usuarios": usuarios
        })

    except Exception as e:
        print("[ERROR CONSULTAR PRESENCIA]", e)
        traceback.print_exc()
        cerrar(conn, cur, rollback=True)
        return respuesta_error(
            "No se pudieron consultar los usuarios."
        )

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


# ============================================================
# LOGIN
# ============================================================

@app.route("/api/login", methods=["POST"])
def login():

    global USUARIO_ACTIVO_SELENIUM

    conexion = None
    cursor = None

    try:
        datos = request.get_json(silent=True) or {}

        usuario = str(
            datos.get("usuario", "")
        ).strip()

        password = str(
            datos.get("password", "")
        )

        if not usuario or not password:
            return respuesta_error(
                "Ingresa tu usuario y contraseña.",
                400
            )

        conexion = conectar_bd()

        if not conexion:
            return respuesta_error(
                "No se pudo conectar a la base de datos."
            )

        cursor = conexion.cursor(
            cursor_factory=RealDictCursor
        )

        cursor.execute("""
            SELECT
                id_usuario,
                nombre,
                usuario,
                password,
                rol,
                correo,
                activo
            FROM public.usuarios
            WHERE LOWER(TRIM(usuario)) = LOWER(TRIM(%s))
            LIMIT 1
        """, (usuario,))

        usuario_bd = cursor.fetchone()

        if not usuario_bd:
            return respuesta_error(
                "El usuario del sistema no existe.",
                401
            )

        if usuario_bd["activo"] is not True:
            return respuesta_error(
                "Tu cuenta está desactivada.",
                403
            )

        password_valida, necesita_rehash = verificar_password(
            password,
            usuario_bd["password"]
        )

        if not password_valida:
            return respuesta_error(
                "La contraseña del sistema es incorrecta.",
                401
            )

        rol = str(
            usuario_bd["rol"] or ""
        ).strip().lower()

        if rol not in ROLES_VALIDOS:
            return respuesta_error(
                "El usuario tiene un rol no permitido.",
                403
            )

        # Migrar contraseñas antiguas a Werkzeug.
        if necesita_rehash:

            cursor.execute("""
                UPDATE public.usuarios
                SET
                    password = %s,
                    ultimo_acceso = CURRENT_TIMESTAMP
                WHERE id_usuario = %s
            """, (
                generate_password_hash(password),
                usuario_bd["id_usuario"]
            ))

        else:

            cursor.execute("""
                UPDATE public.usuarios
                SET ultimo_acceso = CURRENT_TIMESTAMP
                WHERE id_usuario = %s
            """, (
                usuario_bd["id_usuario"],
            ))

        conexion.commit()

        # Iniciar una sesión nueva.
        session.clear()
        session["_ultima_actividad"] = _ahora_ts()

        session["usuario"] = {
            "id_usuario": usuario_bd["id_usuario"],
            "nombre": usuario_bd["nombre"],
            "usuario": usuario_bd["usuario"],
            "correo": usuario_bd["correo"] or "",
            "rol": rol
        }

        USUARIO_ACTIVO_SELENIUM = {
            "id_usuario": usuario_bd["id_usuario"],
            "nombre": usuario_bd["nombre"],
            "usuario": usuario_bd["usuario"],
            "rol": rol,
            "correo": usuario_bd["correo"] or "",
            "login_at": datetime.now().isoformat()
        }

        print(
            f"[LOGIN] Usuario activo: "
            f"{usuario_bd['usuario']} "
            f"(ID: {usuario_bd['id_usuario']})"
        )

        return jsonify({
            "ok": True,
            "mensaje": "Inicio de sesión exitoso.",
            "id_usuario": usuario_bd["id_usuario"],
            "nombre": usuario_bd["nombre"],
            "usuario": usuario_bd["usuario"],
            "rol": rol,
            "correo": usuario_bd["correo"] or ""
        }), 200

    except Exception as e:

        if conexion:
            conexion.rollback()

        print("[ERROR LOGIN]:", str(e))
        traceback.print_exc()

        return respuesta_error(
            "Error interno al iniciar sesión."
        )

    finally:
        if cursor:
            cursor.close()

        if conexion:
            conexion.close()


# ============================================================
# CREDENCIALES DEL PORTAL TELMEX
# ============================================================

@app.route("/api/credenciales-portal", methods=["POST"])
def guardar_credenciales_portal():

    usuario_sesion = usuario_sesion_vigente()

    if not usuario_sesion:
        return respuesta_error(
            "Debes iniciar sesión en el sistema.",
            401
        )

    conn = None
    cur = None

    try:
        datos = request.get_json(silent=True) or {}

        id_usuario = datos.get("id_usuario")

        usuario_portal = str(
            datos.get("usuario_portal", "")
        ).strip()

        password_portal = str(
            datos.get("password_portal", "")
        )

        if not id_usuario or not usuario_portal or not password_portal:
            return respuesta_error(
                "Completa las credenciales del Portal Telmex.",
                400
            )

        try:
            id_usuario = int(id_usuario)
        except (TypeError, ValueError):
            return respuesta_error("El ID de usuario no es válido.", 400)

        if id_usuario != int(usuario_sesion["id_usuario"]):
            return respuesta_error(
                "No puedes guardar credenciales para otro usuario.",
                403
            )

        conn = conectar_bd()

        if not conn:
            return respuesta_error("No se pudo conectar a PostgreSQL.")

        cur = conn.cursor()

        cur.execute("""
            INSERT INTO credenciales_portal (
                id_usuario,
                usuario_portal,
                password_portal
            )
            VALUES (%s, %s, %s)
            ON CONFLICT (id_usuario)
            DO UPDATE SET
                usuario_portal = EXCLUDED.usuario_portal,
                password_portal = EXCLUDED.password_portal,
                fecha_actualizacion = CURRENT_TIMESTAMP
        """, (
            id_usuario,
            usuario_portal,
            password_portal
        ))

        conn.commit()

        print(
            "[PORTAL] Credenciales guardadas para "
            f"el usuario ID {id_usuario}."
        )

        modulo = sys.modules.get("automatizacion_portal")

        if (
            modulo
            and HILO_SELENIUM is not None
            and HILO_SELENIUM.is_alive()
        ):
            modulo.CRED["usuario"] = usuario_portal
            modulo.CRED["password"] = password_portal

        return jsonify({
            "ok": True,
            "mensaje": "Credenciales guardadas correctamente."
        }), 200

    except Exception as e:
        print("[ERROR CREDENCIALES PORTAL]", e)
        traceback.print_exc()
        cerrar(conn, cur, rollback=True)
        return respuesta_error(
            "No se pudieron guardar las credenciales."
        )

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


@app.route("/api/credenciales-portal/<int:id_usuario>", methods=["GET"])
def consultar_credenciales_portal(id_usuario):

    usuario_sesion = usuario_sesion_vigente()

    if not usuario_sesion:
        return respuesta_error(
            "Debes iniciar sesión en el sistema.",
            401
        )

    if id_usuario != int(usuario_sesion["id_usuario"]):
        return respuesta_error("Acceso no permitido.", 403)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn.cursor() as cur:

            cur.execute("""
                SELECT usuario_portal
                FROM credenciales_portal
                WHERE id_usuario = %s
                LIMIT 1
            """, (id_usuario,))

            fila = cur.fetchone()

        return jsonify({
            "ok": True,
            "tiene_credenciales": bool(fila),
            "usuario_portal": fila[0] if fila else ""
        })

    except Exception as e:
        print("[ERROR CONSULTAR CREDENCIALES]", e)
        return respuesta_error(
            "Error consultando las credenciales."
        )

    finally:
        conn.close()


# ============================================================
# CREDENCIALES PARA SELENIUM
# SOLO MÁQUINA LOCAL
# ============================================================

@app.route(
    "/api/selenium/credenciales-portal/<int:id_usuario>",
    methods=["GET"]
)
def selenium_credenciales_portal(id_usuario):

    if not es_local():
        return respuesta_error("Acceso no permitido.", 403)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:

            cur.execute("""
                SELECT
                    usuario_portal,
                    password_portal
                FROM credenciales_portal
                WHERE id_usuario = %s
                LIMIT 1
            """, (id_usuario,))

            fila = cur.fetchone()

        if not fila:
            return respuesta_error(
                "El usuario todavía no tiene credenciales del portal.",
                404
            )

        return jsonify({
            "ok": True,
            "usuario_portal": fila["usuario_portal"],
            "password_portal": fila["password_portal"]
        })

    except Exception as e:
        print("[ERROR SELENIUM CREDENCIALES]", e)
        return respuesta_error(
            "Error obteniendo las credenciales."
        )

    finally:
        conn.close()


# ============================================================
# USUARIO ACTIVO
# ============================================================

@app.route("/api/selenium/usuario-activo", methods=["GET"])
def usuario_activo_selenium():

    fuente = (
        session.get("usuario")
        or USUARIO_ACTIVO_SELENIUM
    )

    if not fuente or not fuente.get("id_usuario"):
        return jsonify({
            "ok": False,
            "activo": False,
            "mensaje": "No hay ningún usuario con sesión iniciada."
        }), 404

    return jsonify({
        "ok": True,
        "activo": True,
        "id_usuario": fuente["id_usuario"],
        "nombre": fuente.get("nombre"),
        "usuario": fuente.get("usuario"),
        "rol": fuente.get("rol"),
        "correo": fuente.get("correo", "")
    })


# ============================================================
# INICIAR SELENIUM
# ============================================================

@app.route("/api/selenium/iniciar", methods=["POST"])
def iniciar_selenium_api():

    global USUARIO_ACTIVO_SELENIUM

    usuario_sesion = usuario_sesion_vigente()

    if not usuario_sesion:
        return respuesta_error(
            "Debes iniciar sesión en el sistema.",
            401
        )

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn.cursor() as cur:

            cur.execute("""
                SELECT 1
                FROM credenciales_portal
                WHERE id_usuario = %s
            """, (
                usuario_sesion["id_usuario"],
            ))

            if not cur.fetchone():
                return respuesta_error(
                    "Primero guarda las credenciales del portal.",
                    400
                )

    finally:
        conn.close()

    USUARIO_ACTIVO_SELENIUM = {
        "id_usuario": usuario_sesion["id_usuario"],
        "nombre": usuario_sesion["nombre"],
        "usuario": usuario_sesion["usuario"],
        "rol": usuario_sesion["rol"],
        "correo": usuario_sesion["correo"] or "",
        "login_at": datetime.now().isoformat()
    }

    if not iniciar_hilo_selenium():
        return respuesta_error(
            "No se pudo iniciar Selenium. "
            "Revisa automatizacion_portal.py."
        )

    return jsonify({
        "ok": True,
        "mensaje": "Automatización iniciada correctamente."
    })

    """
    Crea la tabla independiente de QJ DASHBOARD.
    Conserva todos los campos del portal dentro de datos_portal.
    """

    conn = conectar_bd()

    if not conn:
        print("[QJ DASHBOARD] No se pudo conectar para crear la tabla.")
        return False

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            CREATE TABLE IF NOT EXISTS public.qj_dashboard (
                id_dashboard BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                id_cope INTEGER NOT NULL,
                folio VARCHAR(150),
                datos_portal JSONB NOT NULL,
                fecha_importacion TIMESTAMP WITHOUT TIME ZONE
                    NOT NULL DEFAULT CURRENT_TIMESTAMP,
                fecha_actualizacion TIMESTAMP WITHOUT TIME ZONE
                    NOT NULL DEFAULT CURRENT_TIMESTAMP,

                CONSTRAINT fk_qj_dashboard_cope
                    FOREIGN KEY (id_cope)
                    REFERENCES public.cope(id_cope)
                    ON UPDATE CASCADE
                    ON DELETE RESTRICT
            )
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_qj_dashboard_folio
            ON public.qj_dashboard (folio)
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_qj_dashboard_cope
            ON public.qj_dashboard (id_cope)
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_qj_dashboard_datos
            ON public.qj_dashboard
            USING GIN (datos_portal)
        """)

        conn.commit()

        print("[QJ DASHBOARD] Tabla qj_dashboard verificada.")
        return True

    except Exception as e:
        conn.rollback()
        print("[ERROR QJ DASHBOARD] No se pudo crear la tabla:", e)
        traceback.print_exc()
        return False

    finally:
        cerrar(conn, cur)
def crear_tabla_qj_dashboard():

    conn = conectar_bd()

    if not conn:
        print("[QJ DASHBOARD] No se pudo conectar para crear la tabla.")
        return False

    cur = None

    try:
        cur = conn.cursor()

        # =====================================================
        # 1. CREAR TABLA PRINCIPAL
        # =====================================================
        cur.execute("""
            CREATE TABLE IF NOT EXISTS public.qj_dashboard (
                id_dashboard BIGSERIAL PRIMARY KEY,
                id_cope INTEGER NOT NULL
                    REFERENCES public.cope(id_cope),
                folio VARCHAR(150) NOT NULL,
                datos_portal JSONB NOT NULL DEFAULT '{}'::jsonb,
                fecha_importacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # =====================================================
        # 2. VERIFICAR SI EXISTE EL ÍNDICE ÚNICO
        # =====================================================
        cur.execute("""
            SELECT 1
            FROM pg_indexes
            WHERE schemaname = 'public'
              AND indexname = 'uq_qj_dashboard_cope_folio'
        """)

        indice_existe = cur.fetchone() is not None

        # =====================================================
        # 3. ELIMINAR DUPLICADOS SOLO SI NO EXISTE EL ÍNDICE
        # =====================================================
        if not indice_existe:

            print(
                "[QJ DASHBOARD] Verificando duplicados "
                "antes de crear el índice único."
            )

            cur.execute("""
                DELETE FROM public.qj_dashboard a
                USING public.qj_dashboard b
                WHERE a.id_cope = b.id_cope
                  AND a.folio = b.folio
                  AND a.id_dashboard < b.id_dashboard
            """)

            cur.execute("""
                CREATE UNIQUE INDEX uq_qj_dashboard_cope_folio
                ON public.qj_dashboard (id_cope, folio)
            """)

            print("[QJ DASHBOARD] Índice único creado.")

        # =====================================================
        # 4. CREAR ÍNDICES SECUNDARIOS
        # =====================================================
        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_qj_dashboard_cope
            ON public.qj_dashboard (id_cope)
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_qj_dashboard_datos
            ON public.qj_dashboard USING GIN (datos_portal)
        """)

        # =====================================================
        # 5. CREAR TABLA DE COLUMNAS
        # =====================================================
        cur.execute("""
            CREATE TABLE IF NOT EXISTS public.qj_dashboard_columnas (
                id_columna SERIAL PRIMARY KEY,
                nombre VARCHAR(150) NOT NULL UNIQUE,
                origen VARCHAR(150),
                color VARCHAR(30) DEFAULT 'azul',
                tipo VARCHAR(20) DEFAULT 'manual',
                orden INTEGER DEFAULT 0,
                fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # =====================================================
        # 6. CREAR TABLA DE VALORES
        # =====================================================
        cur.execute("""
            CREATE TABLE IF NOT EXISTS public.qj_dashboard_valores (
                id_valor BIGSERIAL PRIMARY KEY,
                id_dashboard BIGINT NOT NULL
                    REFERENCES public.qj_dashboard(id_dashboard)
                    ON DELETE CASCADE,
                id_columna INTEGER NOT NULL
                    REFERENCES public.qj_dashboard_columnas(id_columna)
                    ON DELETE CASCADE,
                valor TEXT,
                fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE (id_dashboard, id_columna)
            )
        """)

        conn.commit()

        print("[QJ DASHBOARD] Tablas verificadas correctamente.")

        return True

    except Exception as e:

        if conn:
            conn.rollback()

        print(
            f"[QJ DASHBOARD] Error al crear las tablas: {e}"
        )

        return False

    finally:
        cerrar(conn, cur)
@app.route("/api/informacion-portal", methods=["GET"])
def obtener_informacion_portal():

    conn = None
    cur = None

    try:
        if not usuario_sesion_vigente():
            return respuesta_error(
                "Debes iniciar sesión en el sistema.",
                401
            )

        conn = conectar_bd()

        if not conn:
            return respuesta_error(
                "No se pudo conectar a PostgreSQL.",
                500
            )

        cur = conn.cursor(cursor_factory=RealDictCursor)

        cur.execute("""
            SELECT *
            FROM public."INFORMACION DEL PORTAL"
        """)

        filas = cur.fetchall()

        registros = [
            fila_a_json(dict(fila))
            for fila in filas
        ]

        print(
            "[INFORMACION PORTAL] Se consultaron "
            f"{len(registros)} registros."
        )

        return jsonify(registros), 200

    except psycopg2.errors.UndefinedTable:

        if conn:
            conn.rollback()

        print(
            '[ERROR PORTAL] No existe la tabla '
            '"INFORMACION DEL PORTAL" en PostgreSQL.'
        )

        return respuesta_error(
            'No existe la tabla "INFORMACION DEL PORTAL" '
            "en PostgreSQL. Verifica el nombre de la tabla "
            "donde automatizacion_portal.py guarda los registros.",
            404
        )

    except Exception as e:

        if conn:
            conn.rollback()

        print("[ERROR INFORMACION PORTAL]", str(e))
        traceback.print_exc()

        return respuesta_error(
            "Ocurrió un error al consultar "
            "la información del portal.",
            500
        )

    finally:
        cerrar(conn, cur)


# ============================================================
# API EXCLUSIVA DE QJ DASHBOARD
# ============================================================
@app.route("/api/qj-dashboard", methods=["GET"])
def obtener_qj_dashboard():
    """
    QJ DASHBOARD: copia de "INFORMACION DEL PORTAL" en public.qj_dashboard,
    relacionada con public.cope para mostrar el nombre del COPE.

      ?sincronizar=0  -> solo lee lo que ya está guardado.
    """

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    sincronizar = request.args.get("sincronizar", "1") != "0"

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.", 500)

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        total_portal = 0
        omitidos = 0
        total = 0

        if sincronizar:

            cur.execute("SELECT pg_advisory_xact_lock(7003)")

            cur.execute(f'SELECT COUNT(*) AS total FROM public."{TABLA_PORTAL}"')
            total_portal = cur.fetchone()["total"]

            # Los COPES vienen de public.cope (por id_cope).
            cur.execute(f"""
                INSERT INTO public.qj_dashboard
                    (id_cope, folio, datos_portal,
                    fecha_importacion, fecha_actualizacion)
                SELECT DISTINCT ON (p.id_cope, NULLIF(BTRIM(p.folio::text), ''))
                    p.id_cope,
                    NULLIF(BTRIM(p.folio::text), ''),
                    to_jsonb(p),
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP
                FROM public."{TABLA_PORTAL}" AS p
                JOIN public.cope AS c ON c.id_cope = p.id_cope
                WHERE NULLIF(BTRIM(p.folio::text), '') IS NOT NULL
                ORDER BY p.id_cope,
                NULLIF(BTRIM(p.folio::text), ''),
                p.id_queja DESC
                ON CONFLICT (id_cope, folio) DO UPDATE
                SET datos_portal = EXCLUDED.datos_portal,
                    fecha_actualizacion = CURRENT_TIMESTAMP
            """)

            # Quita lo que ya no está en el portal
            cur.execute(f"""
                DELETE FROM public.qj_dashboard d
                WHERE NOT EXISTS (
                    SELECT 1 FROM public."{TABLA_PORTAL}" p
                    WHERE p.id_cope = d.id_cope
                    AND NULLIF(BTRIM(p.folio::text), '') = d.folio
                )
            """)

            cur.execute("SELECT COUNT(*) AS total FROM public.qj_dashboard")
            total = cur.fetchone()["total"]
            omitidos = max(total_portal - total, 0)

            if omitidos:
                print(f"[QJ DASHBOARD] {omitidos} registro(s) omitidos "
                    "(sin id_cope válido, sin folio o folio repetido).")
        # Lectura relacionada con la tabla cope.
        cur.execute("""
            SELECT
                d.id_dashboard,
                d.id_cope,
                c.nombre AS cope_nombre,
                d.folio,
                d.datos_portal,
                d.fecha_importacion,
                d.fecha_actualizacion
            FROM public.qj_dashboard AS d
            LEFT JOIN public.cope AS c
                ON c.id_cope = d.id_cope
            ORDER BY d.id_dashboard ASC
        """)

        filas = cur.fetchall()

        registros = []
        for fila in filas:

            datos = {
                k: (v.strip() if isinstance(v, str) else v)
                for k, v in (fila["datos_portal"] or {}).items()
            }

            for destino, origen in ALIAS_DASHBOARD.items():
                datos.setdefault(destino, datos.get(origen))

            datos["id_dashboard"] = fila["id_dashboard"]
            datos["id_cope"] = fila["id_cope"]
            datos["cope_nombre"] = fila["cope_nombre"] or ""

            if not datos.get("folio") and not datos.get("FOLIO"):
                datos["folio"] = fila["folio"]

            datos["fecha_importacion"] = a_json(fila["fecha_importacion"])
            datos["fecha_actualizacion"] = a_json(fila["fecha_actualizacion"])

            registros.append(datos)
        conn.commit()

        if sincronizar:
            print(
                "[QJ DASHBOARD] Sincronizados "
                f"{total} de {total_portal} registros del portal."
            )

        return jsonify({
            "ok": True,
            "total": len(registros),
            "total_portal": total_portal,
            "omitidos": omitidos,
            "registros": registros
        }), 200

    except psycopg2.errors.UndefinedTable:
        cerrar(conn, cur, rollback=True)
        conn = cur = None

        print(
            '[ERROR QJ DASHBOARD] No existe '
            '"INFORMACION DEL PORTAL", qj_dashboard o cope.'
        )

        return respuesta_error(
            'No se encontró una de las tablas necesarias: '
            '"INFORMACION DEL PORTAL", "qj_dashboard" o "cope".',
            404
        )

    except psycopg2.errors.UndefinedColumn as e:
        detalle = str(e).strip()
        cerrar(conn, cur, rollback=True)
        conn = cur = None

        print("[ERROR QJ DASHBOARD] Columna inexistente:", detalle)

        return respuesta_error(
            'Falta una columna: revisa "id_cope" y "folio" en el portal '
            'y "nombre" en la tabla cope.',
            500,
            detalle=detalle
        )

    except Exception as e:
        detalle = str(e).strip()
        cerrar(conn, cur, rollback=True)
        conn = cur = None

        print("[ERROR QJ DASHBOARD]", detalle)
        traceback.print_exc()

        return respuesta_error(
            "No se pudo actualizar la información de QJ DASHBOARD.",
            500,
            detalle=detalle
        )

    finally:
        cerrar(conn, cur)
#RESUMEN B
@app.route("/api/resumen-b", methods=["GET"])
def api_resumen_b():

    if not usuario_sesion_vigente():
        return respuesta_error(
            "Debes iniciar sesión en el sistema.",
            401
        )

    conn = conectar_bd()

    if not conn:
        return respuesta_error(
            "No se pudo conectar a PostgreSQL."
        )

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        cur.execute("""
            WITH base AS (
                SELECT
                    p.id_cope,
                    p.telefono,
                    p.tipoquejas,
                    p.etapanuevafecha::date AS fecha_etapa,

                    CASE
                        WHEN p.etapanuevafecha IS NULL
                            THEN 'SIN FECHA'

                        WHEN p.etapanuevafecha::date = CURRENT_DATE
                            THEN 'HOY'

                        WHEN p.etapanuevafecha::date < CURRENT_DATE
                            THEN 'VENCIDAS'

                        ELSE 'FUTURAS'
                    END AS clasificacion,

                    CASE
                        WHEN UPPER(TRIM(
                            COALESCE(p.tipoquejas, '')
                        )) LIKE 'QJAABIER%'
                            THEN TRUE
                        ELSE FALSE
                    END AS pendiente

                FROM public."INFORMACION DEL PORTAL" p

                WHERE p.id_cope IN (1, 2, 3, 4)
            )

            SELECT
                id_cope,
                clasificacion,

                COUNT(*) AS total,

                COUNT(*) FILTER (
                    WHERE pendiente = TRUE
                ) AS pendientes,

                COUNT(DISTINCT NULLIF(
                    TRIM(telefono), ''
                )) AS telefonos,

                COUNT(*) FILTER (
                    WHERE fecha_etapa IS NULL
                ) AS sin_fecha

            FROM base

            GROUP BY
                id_cope,
                clasificacion

            ORDER BY
                id_cope,
                clasificacion
        """)

        filas = cur.fetchall()

        resultado = {
            "1": {},
            "2": {},
            "3": {},
            "4": {}
        }

        for fila in filas:

            id_cope = str(fila["id_cope"])
            clasificacion = fila["clasificacion"]

            resultado[id_cope][clasificacion] = {
                "total": fila["total"],
                "pendientes": fila["pendientes"],
                "telefonos": fila["telefonos"],
                "sin_fecha": fila["sin_fecha"]
            }

        return jsonify({
            "ok": True,
            "fecha_corte": date.today().isoformat(),
            "copes": resultado
        }), 200

    except Exception as e:

        print("[ERROR RESUMEN B]", e)
        traceback.print_exc()

        return respuesta_error(
            "No se pudo consultar la información de RESUMEN B."
        )

    finally:
        cerrar(conn, cur)

# ESCALADAS B

FILTRAR_SOLO_ESCALADAS = False

TABLA_PORTAL = "INFORMACION DEL PORTAL"

ALIAS_DASHBOARD = {
    "tipserv":      "tiposervicio",
    "garantia":     "evaluagarantia",
    "escalaciones": "escalacion",
    "ctl":          "pisacentrotrabajo",
}
SQL_FUNCION_JSONB_CAMPO = r"""
    CREATE OR REPLACE FUNCTION public.jsonb_campo(datos jsonb, clave text)
    RETURNS text AS $$
        SELECT kv.value
        FROM jsonb_each_text(datos) AS kv
        WHERE regexp_replace(
                  translate(lower(kv.key), 'áéíóúü', 'aeiouu'),
                  '[\s_-]+', '', 'g')
            = regexp_replace(
                  translate(lower(clave), 'áéíóúü', 'aeiouu'),
                  '[\s_-]+', '', 'g')
        ORDER BY kv.key
        LIMIT 1
    $$ LANGUAGE sql IMMUTABLE
"""

SQL_FUNCION_NORMALIZAR = r"""
    CREATE OR REPLACE FUNCTION public.normalizar_json(datos jsonb)
    RETURNS jsonb AS $$
        SELECT COALESCE(
            jsonb_object_agg(
                regexp_replace(
                    translate(lower(t.k), 'áéíóúü', 'aeiouu'),
                    '[\s_-]+', '', 'g'),
                t.v),
            '{}'::jsonb)
        FROM jsonb_each_text(datos) AS t(k, v)
    $$ LANGUAGE sql IMMUTABLE
"""

SQL_TABLA_ESCALADAS_B = """
    CREATE TABLE IF NOT EXISTS public.escaladas_b (
        id_registro   BIGSERIAL PRIMARY KEY,
        huella        TEXT NOT NULL UNIQUE,
        fecha         TEXT,
        nivel_escala  TEXT,
        topico        TEXT,
        estat_plex    TEXT,
        copes         TEXT,
        tarea         TEXT,
        folio         TEXT,
        estatus       TEXT,
        etapa_tmx     TEXT,
        etapa_rnum    TEXT,
        reincidencia  TEXT,
        tipo_de_tarea TEXT,
        telefono      TEXT,
        terminal      TEXT,
        dill          TEXT,
        tecnico       TEXT,
        tercero       TEXT,
        posicion      TEXT,
        zona          TEXT,
        estatus_2     TEXT,
        memo          TEXT,
        estatus_cope  TEXT,
        datos         JSONB NOT NULL,
        vigente       BOOLEAN NOT NULL DEFAULT TRUE,
        primera_vez   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        ultima_vez    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
"""

COLUMNAS_ESCALADAS_B = """
    id_registro, fecha, nivel_escala, topico, estat_plex, copes, tarea,
    folio, estatus, etapa_tmx, etapa_rnum, reincidencia, tipo_de_tarea,
    telefono, terminal, dill, tecnico, tercero, posicion, zona,
    estatus_2, memo, estatus_cope, vigente, primera_vez, ultima_vez
"""


def crear_tabla_escaladas_b():

    conn = conectar_bd()

    if not conn:
        print("[ESCALADAS B] No se pudo conectar para crear la tabla.")
        return False

    cur = None

    try:
        cur = conn.cursor()

        cur.execute(SQL_FUNCION_JSONB_CAMPO)
        cur.execute(SQL_FUNCION_NORMALIZAR)
        cur.execute(SQL_TABLA_ESCALADAS_B)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_escaladas_b_folio
            ON public.escaladas_b (folio)
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_escaladas_b_vigente
            ON public.escaladas_b (vigente)
        """)

        conn.commit()
        print("[ESCALADAS B] Tabla escaladas_b verificada.")
        return True

    except Exception as e:
        print("[ERROR ESCALADAS B] No se pudo crear la tabla:", e)
        traceback.print_exc()
        cerrar(conn, cur, rollback=True)
        return False

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


def _sincronizar_escaladas_b(cur):
    """
    Copia/actualiza escaladas_b desde "INFORMACION DEL PORTAL".
    Rápido: normaliza las llaves de cada fila UNA sola vez y solo
    escribe lo que realmente cambió.
    """

    import time as _time

    inicio = _time.perf_counter()

    # Evita que dos sincronizaciones corran al mismo tiempo.
    cur.execute("SELECT pg_advisory_xact_lock(7001)")

    filtro = ""

    if FILTRAR_SOLO_ESCALADAS:
        filtro = """
            WHERE NULLIF(BTRIM(n->>'nivelescala'), '') IS NOT NULL
        """

    # 1) Foto de lo que hay HOY en el portal (tabla temporal).
    cur.execute("DROP TABLE IF EXISTS _esc_actual")

    cur.execute(f"""
        CREATE TEMP TABLE _esc_actual ON COMMIT DROP AS
        SELECT DISTINCT ON (huella) huella, d, n
        FROM (
            SELECT
                md5(x.d::text) AS huella,
                x.d,
                public.normalizar_json(x.d) AS n
            FROM (
                SELECT to_jsonb(p) AS d
                FROM public."{TABLA_PORTAL}" AS p
            ) AS x
        ) AS y
        {filtro}
    """)

    cur.execute("CREATE INDEX ON _esc_actual (huella)")

    # 2) Inserta lo nuevo/modificado y reactiva lo que había vuelto.
    cur.execute("""
        INSERT INTO public.escaladas_b (
            huella, fecha, nivel_escala, topico, estat_plex, copes,
            tarea, folio, estatus, etapa_tmx, etapa_rnum,
            reincidencia, tipo_de_tarea, telefono, terminal, dill,
            tecnico, tercero, posicion, zona, estatus_2, memo,
            estatus_cope, datos, vigente, primera_vez, ultima_vez
        )
        SELECT
            huella,
            n->>'fecha',
            n->>'nivelescala',
            n->>'topico',
            n->>'estatplex',
            n->>'copes',
            n->>'tarea',
            NULLIF(BTRIM(n->>'folio'), ''),
            n->>'estatus',
            n->>'etapatmx',
            n->>'etaparnum',
            n->>'reincidencia',
            n->>'tipodetarea',
            n->>'telefono',
            n->>'terminal',
            n->>'dill',
            n->>'tecnico',
            n->>'tercero',
            n->>'posicion',
            n->>'zona',
            n->>'estatus2',
            n->>'memo',
            n->>'estatuscope',
            d,
            TRUE,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP
        FROM _esc_actual
        ON CONFLICT (huella) DO UPDATE SET
            vigente = TRUE,
            ultima_vez = CURRENT_TIMESTAMP
        WHERE escaladas_b.vigente = FALSE
    """)

    # 3) Lo que ya no está en el portal se conserva como historial.
    cur.execute("""
        UPDATE public.escaladas_b AS e
        SET vigente = FALSE
        WHERE e.vigente = TRUE
          AND NOT EXISTS (
              SELECT 1 FROM _esc_actual a WHERE a.huella = e.huella
          )
    """)

    print(
        "[ESCALADAS B] Sincronización lista en "
        f"{_time.perf_counter() - inicio:.2f} s."
    )


@app.route("/api/escaladas-b", methods=["GET"])
def obtener_escaladas_b():
    """
    Sincroniza escaladas_b desde "INFORMACION DEL PORTAL" y devuelve
    los registros.
      ?sincronizar=0  -> solo lee lo que ya está guardado.
      ?historial=1    -> incluye también los registros que ya no
                         están en el portal (vigente = false).
    """

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    sincronizar = request.args.get("sincronizar", "1") != "0"
    historial = request.args.get("historial", "0") == "1"

    # Dos intentos: si falta la tabla o la función de escaladas_b,
    # se crean automáticamente y se reintenta.
    for intento in range(2):

        conn = conectar_bd()

        if not conn:
            return respuesta_error("No se pudo conectar a PostgreSQL.")

        cur = None

        try:
            cur = conn.cursor(cursor_factory=RealDictCursor)

            if sincronizar:
                _sincronizar_escaladas_b(cur)

            where = "" if historial else "WHERE vigente = TRUE"

            cur.execute(f"""
                SELECT {COLUMNAS_ESCALADAS_B}
                FROM public.escaladas_b
                {where}
                ORDER BY id_registro ASC
            """)

            filas = cur.fetchall()

            conn.commit()

            registros = [fila_a_json(dict(f)) for f in filas]

            return jsonify({
                "ok": True,
                "total": len(registros),
                "historial": historial,
                "registros": registros
            }), 200

        except (
            psycopg2.errors.UndefinedTable,
            psycopg2.errors.UndefinedFunction
        ) as e:

            detalle = str(e).strip()
            cerrar(conn, cur, rollback=True)

            print("[ESCALADAS B] Falta un objeto en la base:", detalle)

            if intento == 0:
                crear_tabla_escaladas_b()
                continue

            return respuesta_error(
                f'No se encontró la tabla "{TABLA_PORTAL}" o la estructura '
                "de escaladas_b. Revisa el nombre de la tabla del portal.",
                404,
                detalle=detalle
            )

        except Exception as e:

            detalle = str(e).strip()
            cerrar(conn, cur, rollback=True)

            print("[ERROR ESCALADAS B]", detalle)
            traceback.print_exc()

            return respuesta_error(
                "No se pudo actualizar ESCALADAS B.",
                500,
                detalle=detalle
            )

        finally:
            cerrar(conn, cur)


@app.route("/api/escaladas-b/version", methods=["GET"])
def version_escaladas_b():
    """
    Devuelve una 'firma' barata de "INFORMACION DEL PORTAL".
    Cambia cuando se insertan, modifican o borran registros, así
    la pantalla sabe cuándo debe recargarse sola.
    """

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor()

        # Firma inmediata: cantidad de filas + la versión interna (xmin)
        # más reciente. Cambia al insertar, modificar o borrar filas.
        cur.execute(f"""
            SELECT
                COUNT(*),
                COALESCE(MAX(xmin::text::bigint), 0)
            FROM public."{TABLA_PORTAL}"
        """)

        total, movimientos = cur.fetchone()

        return jsonify({
            "ok": True,
            "firma": f"{total}-{movimientos}",
            "total_portal": total
        }), 200

    except psycopg2.errors.UndefinedTable:
        return respuesta_error(
            f'No existe la tabla "{TABLA_PORTAL}".', 404
        )

    except Exception as e:
        print("[ERROR VERSION ESCALADAS B]", e)
        return respuesta_error(
            "No se pudo consultar la versión de los datos.",
            500,
            detalle=str(e).strip()
        )

    finally:
        cerrar(conn, cur, rollback=True)


@app.route("/api/escaladas-b/columnas", methods=["GET"])
def columnas_portal_escaladas_b():
    """Lista las columnas reales de "INFORMACION DEL PORTAL"
    (sirve para verificar que los nombres coincidan)."""

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = %s
            ORDER BY ordinal_position
        """, (TABLA_PORTAL,))

        columnas = [f[0] for f in cur.fetchall()]

        return jsonify({
            "ok": True,
            "tabla": TABLA_PORTAL,
            "total": len(columnas),
            "columnas": columnas
        }), 200

    except Exception as e:
        print("[ERROR COLUMNAS PORTAL]", e)
        return respuesta_error(
            "No se pudieron consultar las columnas.",
            500,
            detalle=str(e).strip()
        )

    finally:
        cerrar(conn, cur, rollback=True)
PISAPLEX_SOLO_ULTIMA_FECHA = True
PISAPLEX_SOLO_CON_PLEX = True

PISAPLEX_COLUMNAS = [
    ("telef",               ["telefono"]),
    ("reinc",               ["reincidencia"]),
    ("dilacion",            ["quejadilacion"]),
    ("folio",               ["plexfolio", "folio"]),
    ("no_pedido",           ["ospreviafolio"]),            # revisar
    ("id_contrato",         ["sfidcontrato"]),
    ("telefono_cliente",    ["telefono"]),
    ("zona",                ["plexzona", "zona"]),
    ("distrito",            ["distrito"]),
    ("tipo_tarea",          ["plextareatipo"]),
    ("estado",              ["plexestado"]),
    ("expediente",          ["plexexpediente"]),
    ("nombre_tecnico",      ["plexnombretecnico"]),
    ("asignado_a",          ["plexgrupoasignacion"]),      # revisar
    ("escalacion",          ["escalacion"]),
    ("fecha_escalacion",    ["escalacionfecha"]),
    ("cita",                ["plexcita", "fechacita"]),
    ("hora_cita",           ["horaplexcita"]),
    ("tecnologia",          ["tecnologia"]),
    ("serv_inst",           ["tiposervicio"]),
    ("servicio_gestor",     ["gestorvoz"]),                # revisar
    ("tipo_queja",          ["tipo_q"]),
    ("fecha_hora_reportada",["quejafecha"]),
    ("paquete",             ["producto"]),
    ("calificador",         ["sfplexcalifica"]),
]
def _columnas_tabla_portal(cur):
    """{nombre_en_minusculas: nombre_real} de "INFORMACION DEL PORTAL"."""

    cur.execute("""
        SELECT column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = %s
    """, (TABLA_PORTAL,))

    return {fila[0].lower(): fila[0] for fila in cur.fetchall()}


def _construir_sql_pisaplex(cols):
    """Arma el SELECT usando solo las columnas que sí existen."""

    def q(nombre):
        return '"' + cols[nombre].replace('"', '""') + '"'

    partes = []
    sin_origen = []

    for clave, fuentes in PISAPLEX_COLUMNAS:

        reales = [f for f in fuentes if f in cols]

        if not reales:
            expr = "NULL::text"
            sin_origen.append(clave)

        else:
            candidatos = [
                "NULLIF(BTRIM(p." + q(f) + "::text), '')"
                for f in reales
            ]

            expr = (
                candidatos[0]
                if len(candidatos) == 1
                else "COALESCE(" + ", ".join(candidatos) + ")"
            )

        partes.append(expr + ' AS "' + clave + '"')

    condiciones = []

    if PISAPLEX_SOLO_ULTIMA_FECHA and "fecha" in cols:
        condiciones.append(
            "p." + q("fecha") + " = (SELECT MAX(x." + q("fecha") + ") "
            'FROM public."' + TABLA_PORTAL + '" AS x)'
        )

    if PISAPLEX_SOLO_CON_PLEX and "plexfolio" in cols:
        condiciones.append(
            "NULLIF(BTRIM(p." + q("plexfolio") + "::text), '') IS NOT NULL"
        )

    distinct = ""
    orden = ""

    if "folio" in cols:
        distinct = "DISTINCT ON (p." + q("folio") + ")"
        orden = "ORDER BY p." + q("folio")

        if "id_queja" in cols:
            orden += ", p." + q("id_queja") + " DESC"

    donde = ("WHERE " + " AND ".join(condiciones)) if condiciones else ""

    sql = (
        "SELECT " + distinct + " " + ", ".join(partes) + " "
        'FROM public."' + TABLA_PORTAL + '" AS p '
        + donde + " " + orden
    )

    return sql, sin_origen

def crear_tabla_pisaplex_portal():

    conn = conectar_bd()

    if not conn:
        print("[PISAPLEX] No se pudo conectar para crear la tabla.")
        return False

    cur = None

    try:
        cur = conn.cursor()

        columnas_sql = ",\n            ".join(
            f"{clave} TEXT" for clave, _ in PISAPLEX_COLUMNAS
        )

        cur.execute(f"""
            CREATE TABLE IF NOT EXISTS public.pisaplex_portal (
                id_registro BIGSERIAL PRIMARY KEY,
                huella      TEXT NOT NULL UNIQUE,
                {columnas_sql},
                vigente     BOOLEAN NOT NULL DEFAULT TRUE,
                primera_vez TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                ultima_vez  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Si agregas columnas a PISAPLEX_COLUMNAS, se añaden solas.
        for clave, _ in PISAPLEX_COLUMNAS:
            cur.execute(
                "ALTER TABLE public.pisaplex_portal "
                f"ADD COLUMN IF NOT EXISTS {clave} TEXT"
            )

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_pisaplex_portal_folio
            ON public.pisaplex_portal (folio)
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_pisaplex_portal_vigente
            ON public.pisaplex_portal (vigente)
        """)

        conn.commit()
        print("[PISAPLEX] Tabla pisaplex_portal verificada.")
        return True

    except Exception as e:
        print("[ERROR PISAPLEX] No se pudo crear la tabla:", e)
        traceback.print_exc()
        cerrar(conn, cur, rollback=True)
        return False

    finally:
        if conn and not conn.closed:
            cerrar(conn, cur)


def _sincronizar_pisaplex(cur, cols):
    """
    Copia/actualiza pisaplex_portal desde "INFORMACION DEL PORTAL".
    Solo escribe lo que cambió. Devuelve las columnas sin origen.
    """

    import time as _time

    inicio = _time.perf_counter()

    sql_origen, sin_origen = _construir_sql_pisaplex(cols)

    claves = [clave for clave, _ in PISAPLEX_COLUMNAS]
    lista = ", ".join(claves)

    huella = (
        "md5(concat_ws('|', "
        + ", ".join(f"COALESCE({c}, '')" for c in claves)
        + "))"
    )

    # Evita que dos sincronizaciones corran al mismo tiempo.
    cur.execute("SELECT pg_advisory_xact_lock(7002)")

    # 1) Foto de lo que hay HOY en el portal.
    cur.execute("DROP TABLE IF EXISTS _pisa_actual")

    cur.execute(f"""
        CREATE TEMP TABLE _pisa_actual ON COMMIT DROP AS
        SELECT DISTINCT ON (huella) *
        FROM (
            SELECT {huella} AS huella, {lista}
            FROM ({sql_origen}) AS o
        ) AS h
    """)

    cur.execute("CREATE INDEX ON _pisa_actual (huella)")

    # 2) Inserta lo nuevo/modificado y reactiva lo que había vuelto.
    cur.execute(f"""
        INSERT INTO public.pisaplex_portal (huella, {lista})
        SELECT huella, {lista} FROM _pisa_actual
        ON CONFLICT (huella) DO UPDATE SET
            vigente = TRUE,
            ultima_vez = CURRENT_TIMESTAMP
        WHERE pisaplex_portal.vigente = FALSE
    """)

    # 3) Lo que ya no está en el portal se conserva como historial.
    cur.execute("""
        UPDATE public.pisaplex_portal AS e
        SET vigente = FALSE
        WHERE e.vigente = TRUE
          AND NOT EXISTS (
              SELECT 1 FROM _pisa_actual a WHERE a.huella = e.huella
          )
    """)

    print(
        "[PISAPLEX] Sincronización lista en "
        f"{_time.perf_counter() - inicio:.2f} s."
    )

    return sin_origen


@app.route("/api/pisaplex", methods=["GET"])
def obtener_pisaplex():
    """
    Sincroniza pisaplex_portal desde "INFORMACION DEL PORTAL" y
    devuelve los registros.
      ?sincronizar=0  -> solo lee lo guardado.
      ?historial=1    -> incluye lo que ya no está en el portal.
    """

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)
    sincronizar = request.args.get("sincronizar", "1") != "0"
    historial = request.args.get("historial", "0") == "1"
    claves = [clave for clave, _ in PISAPLEX_COLUMNAS]
    lista = ", ".join(claves)
    for intento in range(2):
        conn = conectar_bd()
        if not conn:
            return respuesta_error("No se pudo conectar a PostgreSQL.")
        cur = None
        try:
            cur = conn.cursor()
            cols = _columnas_tabla_portal(cur)
            if not cols:
                return respuesta_error(
                    f'No existe la tabla "{TABLA_PORTAL}" en PostgreSQL.',
                    404
                )
            if sincronizar:
                sin_origen = _sincronizar_pisaplex(cur, cols)
            else:
                _, sin_origen = _construir_sql_pisaplex(cols)
            donde = "" if historial else "WHERE vigente = TRUE"
            cur.execute(f"""
                SELECT {lista}, vigente, primera_vez, ultima_vez
                FROM public.pisaplex_portal
                {donde}
                ORDER BY id_registro ASC
            """)
            nombres = [d[0] for d in cur.description]
            registros = [
                {n: a_json(v) for n, v in zip(nombres, fila)}
                for fila in cur.fetchall()
            ]
            conn.commit()
            return jsonify({
                "ok": True,
                "total": len(registros),
                "historial": historial,
                "columnas_sin_origen": sin_origen,
                "actualizado": datetime.now().isoformat(),
                "registros": registros
            }), 200
        except psycopg2.errors.UndefinedTable as e:
            detalle = str(e).strip()
            cerrar(conn, cur, rollback=True)
            print("[PISAPLEX] Falta la tabla:", detalle)
            if intento == 0:
                crear_tabla_pisaplex_portal()
                continue
            return respuesta_error(
                "No se encontró la tabla pisaplex_portal.",
                404,
                detalle=detalle
            )
        except Exception as e:
            detalle = str(e).strip()
            cerrar(conn, cur, rollback=True)
            print("[ERROR PISAPLEX]", detalle)
            traceback.print_exc()
            return respuesta_error(
                "No se pudo consultar PISAPLEX.",
                500,
                detalle=detalle
            )
        finally:
            cerrar(conn, cur, rollback=True)


@app.route("/api/portal/version", methods=["GET"])
def version_portal():
    """
    'Firma' barata de "INFORMACION DEL PORTAL": cambia cuando se
    insertan, modifican o borran registros. Las pantallas la usan
    para saber cuándo recargarse solas.
    """

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor()

        # Firma inmediata: cantidad de filas + la versión interna (xmin)
        # más reciente. Cambia al insertar, modificar o borrar filas.
        cur.execute(f"""
            SELECT
                COUNT(*),
                COALESCE(MAX(xmin::text::bigint), 0)
            FROM public."{TABLA_PORTAL}"
        """)

        total, movimientos = cur.fetchone()

        return jsonify({
            "ok": True,
            "firma": f"{total}-{movimientos}",
            "total_portal": total
        }), 200

    except psycopg2.errors.UndefinedTable:
        return respuesta_error(
            f'No existe la tabla "{TABLA_PORTAL}".', 404
        )

    except Exception as e:
        print("[ERROR VERSION PORTAL]", e)
        return respuesta_error(
            "No se pudo consultar la versión de los datos.",
            500,
            detalle=str(e).strip()
        )

    finally:
        cerrar(conn, cur, rollback=True)
#formatolayout
@app.route("/api/formato-layout", methods=["GET"])
def api_formato_layout():

    conexion = None
    cursor = None

    try:

        conexion = conectar_bd()

        cursor = conexion.cursor(
            cursor_factory=RealDictCursor
        )

        cursor.execute("""
            SELECT *
            FROM public.vw_formato_layout
            ORDER BY folio_telmex NULLS LAST;
        """)

        registros = cursor.fetchall()

        datos = [
            dict(registro)
            for registro in registros
        ]

        return jsonify({
            "ok": True,
            "datos": datos,
            "total": len(datos)
        })

    except Exception as e:

        print(
            "ERROR API FORMATOLAYOUT:",
            str(e)
        )

        return jsonify({
            "ok": False,
            "mensaje": "Error al consultar FORMATOLAYOUT",
            "error": str(e)
        }), 500

    finally:

        if cursor:
            cursor.close()

        if conexion:
            conexion.close()

@app.route("/api/ftth", methods=["GET"])
def obtener_datos_ftth():

    conn = None
    cur = None

    try:
        if not usuario_sesion_vigente():
            return jsonify({
                "ok": False,
                "mensaje": "Debes iniciar sesión."
            }), 401

        conn = conectar_bd()
        cur = conn.cursor()

        cur.execute("""
            SELECT
                id_ftth,
                puertos_disponibles,
                ptos_inst,
                ptos_serv,
                terminales_en_cero,
                terminales_con_1_2_ptos,
                terminales_totales,
                meses_inventario_12m,
                clientes_cobre_por_migrar,
                clientes_1p,
                infinitum_349,
                infinitum_389,
                infinitum_479,
                infinitum_499,
                infinitum_599,
                infinitum_649,
                bolsa_5,
                bolsa_6,
                bolsa_7,
                casas_pasadas,
                casas_pasadas_telmex,
                donados,
                cts_infi,
                cts_infi_ftth,
                cts_infi_cobre,
                altas_mes_anterior,
                altas_mes_actual,
                fecha_registro,
                fecha_actualizacion
            FROM public.ftth
            ORDER BY id_ftth DESC
        """)

        columnas = [desc[0] for desc in cur.description]

        registros = [
            dict(zip(columnas, fila))
            for fila in cur.fetchall()
        ]

        return jsonify({
            "ok": True,
            "total": len(registros),
            "registros": registros
        }), 200

    except Exception as e:
        print("[ERROR API FTTH]", e)

        return jsonify({
            "ok": False,
            "mensaje": "Error al consultar los datos FTTH."
        }), 500

    finally:
        if cur:
            cur.close()

        if conn:
            conn.close()

@app.route("/api/reportes", methods=["GET"])
def obtener_reportes():

    conn = None
    cur = None

    try:
        # Validar sesión
        if not usuario_sesion_vigente():
            return respuesta_error(
                "Debes iniciar sesión para consultar los reportes.",
                401
            )

        conn = conectar_bd()

        cur = conn.cursor(
            cursor_factory=psycopg2.extras.RealDictCursor
        )

        cur.execute("""
            SELECT
                id_queja,
                folio,
                fecha,
                hora,
                f_gen,
                f_cer,
                id_cope,
                catdesccope,
                catsiglascope,
                estado,
                etapa,
                etapanuevafecha,
                dttopriori,
                nbrepriori
            FROM public.vista_reportes
            ORDER BY
                f_cer DESC NULLS LAST,
                fecha DESC NULLS LAST,
                id_queja DESC
        """)

        registros = cur.fetchall()

        resultado = []

        for registro in registros:

            fila = {}

            for campo, valor in registro.items():

                if isinstance(valor, (datetime, date)):
                    fila[campo] = valor.isoformat()

                elif isinstance(valor, dt_time):
                    fila[campo] = valor.isoformat()

                elif isinstance(valor, Decimal):
                    fila[campo] = float(valor)

                else:
                    fila[campo] = valor

            resultado.append(fila)

        return jsonify({
            "ok": True,
            "total": len(resultado),
            "registros": resultado
        }), 200

    except psycopg2.errors.UndefinedTable:
        print("[REPORTES] No existe public.vista_reportes")

        return respuesta_error(
            "No existe la vista vista_reportes. "
            "Ejecuta primero el código SQL en PostgreSQL.",
            404
        )

    except Exception as e:

        print("[ERROR API REPORTES]", str(e))

        return respuesta_error(
            "Ocurrió un error al consultar los reportes.",
            500
        )

    finally:

        if cur:
            cur.close()

        if conn:
            conn.close()

# FTTH: usa /api/informacion-portal (obtener_informacion_portal).
# Se eliminó la ruta duplicada api_informacion_portal().
@app.route("/api/quejas", methods=["GET"])
def obtener_quejas():

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        try:
            pagina = max(int(request.args.get("pagina", 1)), 1)
            limite = min(max(int(request.args.get("limite", 50)), 1), 500)
        except (TypeError, ValueError):
            return respuesta_error("Parámetros de paginación no válidos.", 400)

        buscar = request.args.get("buscar", "").strip()
        offset = (pagina - 1) * limite

        where_clause = ""
        params = []

        if buscar:
            where_clause = """
                WHERE (
                    CAST(p.folio AS TEXT) ILIKE %s OR
                    CAST(p.telefono AS TEXT) ILIKE %s OR
                    CAST(p.empresa AS TEXT) ILIKE %s OR
                    CAST(p.cope AS TEXT) ILIKE %s OR
                    CAST(p.estado AS TEXT) ILIKE %s
                )
            """
            filtro_busq = f"%{buscar}%"
            params = [filtro_busq] * 5

        cur.execute(f"""
            SELECT COUNT(*) AS total
            FROM public."INFORMACION DEL PORTAL" p
            {where_clause}
        """, params)

        total = cur.fetchone()["total"]

        # Los comentarios viven en una tabla aparte (comentarios_quejas)
        # para que no se pierdan cuando Selenium recargue el portal.
        cur.execute(f"""
            SELECT
                p.*,
                c.comentario
            FROM public."INFORMACION DEL PORTAL" p
            LEFT JOIN public.comentarios_quejas c
                ON CAST(p.folio AS TEXT) = c.folio
            {where_clause}
            LIMIT %s OFFSET %s
        """, params + [limite, offset])

        filas = cur.fetchall()

        registros = [fila_a_json(dict(fila)) for fila in filas]

        return jsonify({
            "ok": True,
            "total": total,
            "registros": registros
        }), 200

    except psycopg2.errors.UndefinedTable:
        conn.rollback()
        return respuesta_error(
            'Falta la tabla "INFORMACION DEL PORTAL" '
            "o la tabla comentarios_quejas en la base de datos.",
            404
        )

    except psycopg2.errors.UndefinedColumn as e:
        conn.rollback()
        print("[ERROR QUEJAS] Columna inexistente:", str(e))
        return respuesta_error(
            "Alguna columna usada en la búsqueda "
            "(folio, telefono, empresa, cope, estado) "
            'no existe en "INFORMACION DEL PORTAL".',
            500
        )

    except Exception as e:
        conn.rollback()
        print("[ERROR QUEJAS]", str(e))
        traceback.print_exc()
        return respuesta_error(
            "Error al consultar la información del portal."
        )

    finally:
        cerrar(conn, cur)


@app.route("/api/quejas/columnas", methods=["GET", "POST"])
def gestionar_columnas_quejas():

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión.", 401)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a la base de datos.")

    cur = None

    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)

        if request.method == "GET":

            cur.execute("""
                SELECT *
                FROM public.columnas_personalizadas_quejas
                ORDER BY posicion ASC, id_columna ASC
            """)

            columnas = [fila_a_json(dict(f)) for f in cur.fetchall()]

            return jsonify(columnas), 200

        # POST
        datos = request.get_json(silent=True) or {}

        nombre_visual = str(datos.get("nombre_visual", "")).strip()
        nombre_columna = str(datos.get("nombre_columna", "")).strip()
        tipo_dato = str(datos.get("tipo_dato", "texto")).strip() or "texto"

        if not nombre_visual:
            return respuesta_error("El nombre visual es obligatorio.", 400)

        # Si no mandan nombre_columna, se genera a partir del visual.
        nombre_columna = slug(nombre_columna or nombre_visual)

        cur.execute("""
            SELECT COALESCE(MAX(posicion), -1) + 1 AS siguiente
            FROM public.columnas_personalizadas_quejas
        """)

        posicion = cur.fetchone()["siguiente"]

        cur.execute("""
            INSERT INTO public.columnas_personalizadas_quejas
                (nombre_visual, nombre_columna, tipo_dato, posicion)
            VALUES (%s, %s, %s, %s)
            RETURNING *
        """, (nombre_visual, nombre_columna, tipo_dato, posicion))

        nueva_col = fila_a_json(dict(cur.fetchone()))

        conn.commit()

        return jsonify({"ok": True, "columna": nueva_col}), 201

    except psycopg2.errors.UniqueViolation:
        conn.rollback()
        return respuesta_error("Ya existe una columna con ese nombre.", 409)

    except Exception as e:
        conn.rollback()
        print("[ERROR COLUMNAS]", str(e))
        traceback.print_exc()
        return respuesta_error("No se pudo procesar la solicitud de columnas.")

    finally:
        cerrar(conn, cur)


@app.route("/api/quejas/comentario", methods=["POST"])
def guardar_comentario_queja():

    usuario = usuario_sesion_vigente()

    if not usuario:
        return respuesta_error("Debes iniciar sesión.", 401)

    datos = request.get_json(silent=True) or {}

    folio = str(datos.get("folio", "")).strip()
    comentario = str(datos.get("comentario", ""))

    if not folio:
        return respuesta_error("El folio es obligatorio.", 400)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a la base de datos.")

    cur = None

    try:
        cur = conn.cursor()

        cur.execute("""
            INSERT INTO public.comentarios_quejas (
                folio,
                comentario,
                actualizado_por
            )
            VALUES (%s, %s, %s)
            ON CONFLICT (folio)
            DO UPDATE SET
                comentario = EXCLUDED.comentario,
                actualizado_por = EXCLUDED.actualizado_por,
                fecha_actualizacion = CURRENT_TIMESTAMP
        """, (folio, comentario, usuario["id_usuario"]))

        conn.commit()

        return jsonify({
            "ok": True,
            "mensaje": "Comentario guardado."
        }), 200

    except Exception as e:
        conn.rollback()
        print("[ERROR COMENTARIO]", str(e))
        traceback.print_exc()
        return respuesta_error("No se pudo guardar el comentario.")

    finally:
        cerrar(conn, cur)
@app.route("/api/sesion/actividad", methods=["POST"])
def sesion_actividad():

    if not usuario_sesion_vigente():
        return respuesta_error("Sesión no válida.", 401)
    session["_ultima_actividad"] = _ahora_ts()
    return jsonify({"ok": True})
@app.route("/api/logout", methods=["POST"])
def logout():

    global USUARIO_ACTIVO_SELENIUM

    eliminar_presencia_actual()

    USUARIO_ACTIVO_SELENIUM = dict(USUARIO_VACIO)

    session.clear()

    return jsonify({
        "ok": True,
        "mensaje": "Sesión cerrada correctamente."
    })
def iniciar_hilo_selenium():

    global HILO_SELENIUM
    global SELENIUM_INICIADO

    with LOCK_SELENIUM:

        if (
            HILO_SELENIUM is not None
            and HILO_SELENIUM.is_alive()
        ):
            print("[SELENIUM] Ya existe un hilo activo.")
            return True

        try:
            import automatizacion_portal

            HILO_SELENIUM = threading.Thread(
                target=automatizacion_portal.main,
                daemon=True,
                name="selenium"
            )

            HILO_SELENIUM.start()

            SELENIUM_INICIADO = True

            print("[SELENIUM] Hilo iniciado correctamente.")

            return True

        except Exception as e:

            SELENIUM_INICIADO = False

            print(
                f"[ERROR SELENIUM] No se pudo iniciar: {e}"
            )

            traceback.print_exc()

            return False
def crear_estructura_dtt_vol():
    """Crea/actualiza la configuración de sedes y la vista DTT VOL."""
    conn = conectar_bd()
    if not conn:
        print("[DTT VOL] No se pudo conectar a PostgreSQL.")
        return False

    try:
        with conn, conn.cursor() as cur:
            cur.execute("""
                CREATE TABLE IF NOT EXISTS public.dtt_vol_sedes (
                    id_sede INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                    id_cope INTEGER NOT NULL UNIQUE
                        REFERENCES public.cope (id_cope) ON DELETE CASCADE,
                    nombre_mostrar VARCHAR(100) NOT NULL,
                    orden INTEGER NOT NULL DEFAULT 0,
                    activa BOOLEAN NOT NULL DEFAULT TRUE
                )
            """)
            cur.execute("""
                INSERT INTO public.dtt_vol_sedes
                    (id_cope, nombre_mostrar, orden)
                SELECT c.id_cope, v.nombre_mostrar, v.orden
                FROM (VALUES
                    ('CUAUTLA', 'CUAUTLA', 1),
                    ('DIANA', 'DIANA', 2),
                    ('ZEPEDA', 'ABRAHAM ZEPEDA', 3),
                    ('JOJUTLA', 'JOJUTLA', 4)
                ) AS v(nombre_cope, nombre_mostrar, orden)
                JOIN public.cope c
                ON UPPER(BTRIM(c.nombre)) = v.nombre_cope
                ON CONFLICT (id_cope) DO UPDATE
                SET nombre_mostrar = EXCLUDED.nombre_mostrar,
                    orden = EXCLUDED.orden
            """)
        print("[DTT VOL] Tabla de sedes verificada.")
    except Exception as e:
        print(f"[DTT VOL] Error configurando sedes: {e}")
        conn.rollback()
        conn.close()
        return False

    try:
        with conn, conn.cursor() as cur:
            cur.execute("""
                CREATE OR REPLACE VIEW public.vista_dtt_volumen_quejas AS
                SELECT
                    s.id_sede,
                    s.nombre_mostrar AS sede,
                    s.orden,
                    BTRIM(p.area) AS area,
                    BTRIM(p.distrito) AS distrito,
                    COUNT(*) FILTER (
                        WHERE p.f_gen IS DISTINCT FROM p.fecha
                    ) AS ingreso_0,
                    COUNT(*) FILTER (
                        WHERE p.f_gen = p.fecha
                    ) AS ingreso_1,
                    COUNT(*) AS total
                FROM public."INFORMACION DEL PORTAL" p
                JOIN public.dtt_vol_sedes s
                ON s.id_cope = p.id_cope AND s.activa
                WHERE p.fecha = (
                    SELECT MAX(x.fecha)
                    FROM public."INFORMACION DEL PORTAL" x
                )
                AND BTRIM(p.tipoquejas) = 'QJAAbierta'
                AND BTRIM(COALESCE(p.distrito, '')) <> ''
                GROUP BY
                    s.id_sede, s.nombre_mostrar, s.orden,
                    BTRIM(p.area), BTRIM(p.distrito)
            """)
        print("[DTT VOL] Vista de volumen de quejas verificada.")
        return True
    except Exception as e:
        print(
            "[DTT VOL] No se pudo crear la vista. Verifica las columnas "
            f"de INFORMACION DEL PORTAL: {e}"
        )
        conn.rollback()
        return False
    finally:
        conn.close()


def ejecutar_consulta_dtt_vol(sql, parametros=None):
    conn = conectar_bd()
    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL")
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(sql, parametros or ())
            datos = [fila_a_json(fila) for fila in cur.fetchall()]
        return jsonify({"ok": True, "cantidad": len(datos), "datos": datos})
    except Exception as e:
        app.logger.exception("Error en API DTT VOL")
        return respuesta_error("Error consultando DTT VOL", error=str(e))
    finally:
        conn.close()


EQUIVALENCIAS_COPE = {
    "CUAUTLA": "CUAUTLA",
    "DIANA": "DIANA",
    "ZEPEDA": "ABRAHAM ZEPEDA",
    "ABRAHAM ZEPEDA": "ABRAHAM ZEPEDA",
    "JOJUTLA": "JOJUTLA",
}


@app.route("/api/dtt-vol/sedes", methods=["GET"])
def dtt_vol_sedes():
    return ejecutar_consulta_dtt_vol("""
        SELECT s.id_sede, s.id_cope, s.nombre_mostrar AS sede,
        c.nombre AS nombre_cope, s.orden, s.activa
        FROM public.dtt_vol_sedes s
        JOIN public.cope c ON c.id_cope = s.id_cope
        WHERE s.activa = TRUE
        ORDER BY s.orden, s.nombre_mostrar
    """)


@app.route("/api/dtt-vol/distritos", methods=["GET"])
def dtt_vol_distritos():
    return ejecutar_consulta_dtt_vol("""
        SELECT distrito, SUM(ingreso_0) AS ingreso_0,
        SUM(ingreso_1) AS ingreso_1, SUM(total) AS total
        FROM public.vista_dtt_volumen_quejas
        GROUP BY distrito
        ORDER BY total DESC, distrito
    """)


@app.route("/api/dtt-vol/volumen", methods=["GET"])
def dtt_vol_volumen():
    cope = request.args.get("cope", "").strip().upper()
    if cope not in EQUIVALENCIAS_COPE:
        return respuesta_error(
            "Indica un COPE válido: CUAUTLA, DIANA, ZEPEDA o JOJUTLA.", 400
        )
    return ejecutar_consulta_dtt_vol("""
        SELECT distrito, SUM(ingreso_0) AS ingreso_0,
        SUM(ingreso_1) AS ingreso_1, SUM(total) AS total
        FROM public.vista_dtt_volumen_quejas
        WHERE UPPER(BTRIM(sede)) = %s
        GROUP BY distrito
        ORDER BY total DESC, distrito
    """, (EQUIVALENCIAS_COPE[cope],))


@app.route("/api/dtt-vol/tabla-dinamica", methods=["GET"])
def dtt_vol_tabla_dinamica():
    cope = request.args.get("cope", "").strip().upper()
    if cope not in EQUIVALENCIAS_COPE:
        return respuesta_error(
            "Indica un COPE válido: CUAUTLA, DIANA, ZEPEDA o JOJUTLA.", 400
        )
    return ejecutar_consulta_dtt_vol("""
        SELECT
            CASE WHEN GROUPING(area) = 1 THEN 'Total'
            ELSE COALESCE(area, 'Sin área') END AS area,
            CASE WHEN GROUPING(distrito) = 1 THEN 'Total'
            ELSE distrito END AS distrito,
            SUM(ingreso_0) AS ingreso_0,
            SUM(ingreso_1) AS ingreso_1,
            SUM(total) AS total,
            GROUPING(area) AS es_total_general,
            GROUPING(distrito) AS es_subtotal_area
        FROM public.vista_dtt_volumen_quejas
        WHERE UPPER(BTRIM(sede)) = %s
        GROUP BY ROLLUP (area, distrito)
        ORDER BY GROUPING(area), area,
        GROUPING(distrito) DESC,
        SUM(total) DESC, distrito
    """, (EQUIVALENCIAS_COPE[cope],))


@app.route("/api/dtt-vol/todos-copes", methods=["GET"])
def dtt_vol_todos_copes():
    return ejecutar_consulta_dtt_vol("""
        SELECT sede, orden, distrito,
        SUM(ingreso_0) AS ingreso_0,
        SUM(ingreso_1) AS ingreso_1,
        SUM(total) AS total
        FROM public.vista_dtt_volumen_quejas
        GROUP BY sede, orden, distrito
        ORDER BY orden, total DESC, distrito
    """)


@app.route("/api/dtt-vol/resumen", methods=["GET"])
def dtt_vol_resumen():
    return ejecutar_consulta_dtt_vol("""
        SELECT sede, orden,
        SUM(ingreso_0) AS ingreso_0,
        SUM(ingreso_1) AS ingreso_1,
        SUM(total) AS total
        FROM public.vista_dtt_volumen_quejas
        GROUP BY sede, orden
        ORDER BY orden
    """)
app.config["MAX_CONTENT_LENGTH"] = 300 * 1024 * 1024
app.config["MAX_FORM_MEMORY_SIZE"] = 300 * 1024 * 1024
@app.errorhandler(413)
def archivo_demasiado_grande(_e):
    mensaje = "El archivo es demasiado grande para el servidor."
    return respuesta_error(mensaje, 413, error=mensaje)

MAPA_CACHE_SEG = 30
_mapa_cache = {"t": 0.0, "datos": None}
_mapa_lock = threading.Lock()
def crear_tablas_mapa():

    conn = conectar_bd()

    if not conn:
        return False

    try:
        with conn, conn.cursor() as cur:

            cur.execute("""
                CREATE TABLE IF NOT EXISTS public.kmz_archivos (
                    id_kmz SERIAL PRIMARY KEY,
                    nombre TEXT NOT NULL,
                    nombre_archivo TEXT,
                    archivo BYTEA,
                    geojson JSONB NOT NULL,
                    tamano_bytes BIGINT DEFAULT 0,
                    subido_por INTEGER,
                    activo BOOLEAN NOT NULL DEFAULT TRUE,
                    fecha_subida TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
            """)

            cur.execute("""
                CREATE TABLE IF NOT EXISTS public.copes_mapa (
                    id_cope SERIAL PRIMARY KEY,
                    clave VARCHAR(50) UNIQUE NOT NULL,
                    nombre TEXT NOT NULL,
                    lat DOUBLE PRECISION NOT NULL,
                    lng DOUBLE PRECISION NOT NULL,
                    patron TEXT NOT NULL,
                    activo BOOLEAN NOT NULL DEFAULT TRUE
                )
            """)

            cur.execute("""
                INSERT INTO public.copes_mapa (clave, nombre, lat, lng, patron)
                VALUES
                 ('zepeda',  'CT ABRAHAM ZEPEDA', 18.9150, -98.9600, '%ZEPEDA%'),
                 ('cuautla', 'CT CUAUTLA',        18.8100, -98.9550, '%CUAUTLA%'),
                 ('diana',   'CT DIANA',          18.9210, -99.2100, '%DIANA%'),
                 ('jojutla', 'CT JOJUTLA',        18.6150, -99.1800, '%JOJUTLA%')
                ON CONFLICT (clave) DO NOTHING
            """)

        print("✓ Tablas del mapa (kmz_archivos, copes_mapa) verificadas.")
        return True

    except Exception as e:
        print("[ERROR MAPA] No se pudieron crear las tablas:", e)
        traceback.print_exc()
        return False

    finally:
        conn.close()


@app.route("/api/kmz", methods=["GET"])
def listar_kmz():

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión.", 401)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # No se lee la columna BYTEA: solo lo necesario para dibujar.
            cur.execute("""
                SELECT id_kmz AS id, nombre, geojson
                FROM public.kmz_archivos
                WHERE activo = TRUE
                ORDER BY id_kmz ASC
            """)
            return jsonify(cur.fetchall()), 200

    except psycopg2.errors.UndefinedTable:
        conn.rollback()
        crear_tablas_mapa()
        return jsonify([]), 200

    except Exception as e:
        print("[ERROR LISTAR KMZ]", e)
        traceback.print_exc()
        return respuesta_error("No se pudieron consultar los KMZ.")

    finally:
        conn.close()


@app.route("/api/kmz", methods=["POST"])
def subir_kmz():

    usuario = usuario_sesion_vigente()

    if not usuario:
        return respuesta_error("Debes iniciar sesión.", 401)

    if str(usuario.get("rol") or "").lower() == "visitante":
        return respuesta_error(
            "No tienes permisos para subir archivos.", 403,
            error="No tienes permisos para subir archivos."
        )

    archivo = request.files.get("archivo")
    nombre = request.form.get("nombre", "").strip()

    try:
        geojson = json.loads(request.form.get("geojson", ""))
    except (TypeError, ValueError):
        return respuesta_error(
            "El GeoJSON no es válido.", 400,
            error="El GeoJSON no es válido."
        )

    if not archivo or not archivo.filename.lower().endswith(".kmz"):
        return respuesta_error(
            "Sube un archivo .kmz.", 400,
            error="Sube un archivo .kmz."
        )

    if not isinstance(geojson, dict) or not geojson.get("features"):
        return respuesta_error(
            "El KMZ no contiene elementos.", 400,
            error="El KMZ no contiene elementos."
        )

    contenido = archivo.read()
    nombre_archivo = secure_filename(archivo.filename)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn, conn.cursor() as cur:
            cur.execute("""
                INSERT INTO public.kmz_archivos
                    (nombre, nombre_archivo, archivo, geojson,
                     tamano_bytes, subido_por)
                VALUES (%s, %s, %s, %s::jsonb, %s, %s)
                RETURNING id_kmz
            """, (
                nombre or nombre_archivo,
                nombre_archivo,
                Binary(contenido),
                json.dumps(geojson),
                len(contenido),
                usuario["id_usuario"]
            ))
            nuevo_id = cur.fetchone()[0]

        return jsonify({"ok": True, "id": nuevo_id}), 201

    except psycopg2.errors.UndefinedTable:
        conn.rollback()
        crear_tablas_mapa()
        return respuesta_error(
            "Estructura del mapa creada, vuelve a intentar.", 503,
            error="Estructura del mapa creada, vuelve a intentar."
        )

    except Exception as e:
        print("[ERROR SUBIR KMZ]", e)
        traceback.print_exc()
        return respuesta_error(
            "No se pudo guardar el KMZ.", 500,
            error="No se pudo guardar el KMZ."
        )

    finally:
        conn.close()

@app.route("/api/mapa/copes", methods=["GET"])
def obtener_copes_mapa():
    """Obtiene los COPES y su cantidad de quejas desde PostgreSQL.
    Utiliza el catálogo public.cope y una sola consulta.
    Caché de 30 segundos.
    """

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión.", 401)

    import time as _t

    forzar = request.args.get("forzar") == "1"

    with _mapa_lock:
        if (
            not forzar
            and _mapa_cache["datos"] is not None
            and _t.time() - _mapa_cache["t"] < MAPA_CACHE_SEG
        ):
            return jsonify(_mapa_cache["datos"]), 200

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:

            cur.execute(f"""
                SELECT
                    c.id_cope,
                    c.nombre,
                    CASE
                        WHEN LOWER(BTRIM(c.nombre)) = 'zepeda'
                            THEN 'CT ABRAHAM ZEPEDA'
                        ELSE 'CT ' || UPPER(BTRIM(c.nombre))
                    END AS nombre_mapa,

                    COUNT(DISTINCT NULLIF(BTRIM(p.folio::text), ''))::int
                        AS quejas

                FROM public.cope AS c

                LEFT JOIN public."{TABLA_PORTAL}" AS p
                    ON p.id_cope = c.id_cope

                GROUP BY
                    c.id_cope,
                    c.nombre

                ORDER BY
                    c.id_cope
            """)

            copes = cur.fetchall()

        datos = {
            "ok": True,
            "actualizado": datetime.now().isoformat(),
            "copes": copes
        }

        with _mapa_lock:
            _mapa_cache.update({
                "t": _t.time(),
                "datos": datos
            })

        return jsonify(datos), 200

    except psycopg2.errors.UndefinedTable:
        conn.rollback()
        print("[ERROR COPES MAPA] No existe la tabla consultada.")
        return respuesta_error(
            "No se encontró la tabla del catálogo de COPES o del portal.",
            500
        )

    except psycopg2.errors.UndefinedColumn:
        conn.rollback()
        print("[ERROR COPES MAPA] No existe alguna columna de la consulta.")
        traceback.print_exc()
        return respuesta_error(
            "No se encontró id_cope, nombre, folio o la columna de relación.",
            500
        )

    except Exception as e:
        conn.rollback()
        print("[ERROR COPES MAPA]", e)
        traceback.print_exc()
        return respuesta_error("No se pudieron consultar los COPES.")

    finally:
        conn.close()

COLUMNAS_ESTILO_TEXTO = (
    "color_encabezado", "color_texto_encabezado", "color_fondo",
    "color_filas", "color_fila_alterna", "color_borde", "color_texto"
)

COLUMNAS_ESTILO_NUMERO = {
    "tamano_letra": (8, 80),
    "tamano_encabezado": (8, 80),
    "alto_fila": (15, 120),
}

COLOR_REGEX = re.compile(r"^#[0-9a-fA-F]{3,8}$")


def _usuario_editor():
    """(usuario, None) si puede editar; (None, respuesta) si no."""

    usuario = usuario_sesion_vigente()

    if not usuario:
        return None, respuesta_error("Debes iniciar sesión.", 401)

    if str(usuario.get("rol") or "").strip().lower() == "visitante":
        return None, respuesta_error(
            "No tienes permisos para editar las tablas.", 403
        )

    return usuario, None


def _id_tabla_qj(cur, identificador):

    cur.execute("""
        SELECT id_tabla
        FROM tablas_configuracion
        WHERE identificador = %s AND pagina = %s
    """, (identificador, PAGINA_QJ))

    fila = cur.fetchone()

    return fila["id_tabla"] if fila else None



def _historial_tabla(cur, id_tabla, id_usuario, tipo, descripcion):

    cur.execute("""
        INSERT INTO historial_ediciones_tablas
            (id_tabla, id_usuario, tipo_operacion, descripcion)
        VALUES (%s, %s, %s, %s)
    """, (id_tabla, id_usuario, tipo, descripcion))


def _leer_tablas_qj(cur, identificador=None):
    """Tablas con columnas, registros y estilos (4 consultas en total)."""

    params = [PAGINA_QJ]
    extra = ""

    if identificador:
        extra = "AND identificador = %s"
        params.append(identificador)

    cur.execute(f"""
        SELECT id_tabla, nombre_tabla, identificador
        FROM tablas_configuracion
        WHERE pagina = %s AND activa = TRUE {extra}
        ORDER BY id_tabla
    """, params)

    tablas = [dict(f) for f in cur.fetchall()]

    if not tablas:
        return []

    ids = [t["id_tabla"] for t in tablas]

    cur.execute("""
        SELECT id_tabla, nombre_columna, nombre_visual,
               tipo_dato, posicion, ancho
        FROM columnas_tabla
        WHERE id_tabla = ANY(%s) AND visible = TRUE
        ORDER BY id_tabla, posicion, id_columna
    """, (ids,))

    columnas = {}
    for f in cur.fetchall():
        columnas.setdefault(f["id_tabla"], []).append(dict(f))

    cur.execute("""
        SELECT id_tabla, datos
        FROM registros_tabla
        WHERE id_tabla = ANY(%s) AND activo = TRUE
        ORDER BY id_tabla, posicion, id_registro
    """, (ids,))

    registros = {}
    for f in cur.fetchall():
        registros.setdefault(f["id_tabla"], []).append(f["datos"])

    cur.execute("""
        SELECT *
        FROM estilos_tabla
        WHERE id_tabla = ANY(%s)
    """, (ids,))

    estilos = {}
    for f in cur.fetchall():
        e = fila_a_json(dict(f))
        for k in ("id_estilo", "id_tabla", "fecha_actualizacion"):
            e.pop(k, None)
        estilos[f["id_tabla"]] = e

    for t in tablas:
        t["columnas"] = [
            {k: v for k, v in c.items() if k != "id_tabla"}
            for c in columnas.get(t["id_tabla"], [])
        ]
        t["registros"] = registros.get(t["id_tabla"], [])
        t["estilos"] = estilos.get(t["id_tabla"])

    return tablas


def _reemplazar_registros(cur, id_tabla, registros, id_usuario=None):

    cur.execute(
        "DELETE FROM registros_tabla WHERE id_tabla = %s", (id_tabla,)
    )

    for pos, datos in enumerate(registros):
        cur.execute("""
            INSERT INTO registros_tabla
                (id_tabla, datos, posicion, creado_por, actualizado_por)
            VALUES (%s, %s::jsonb, %s, %s, %s)
        """, (id_tabla, json.dumps(datos), pos, id_usuario, id_usuario))


def _sincronizar_tablas_qj(id_usuario=None):
    """
    Recalcula los registros de las tablas QJ desde REP QPENDIENTES
    (snapshot calculado sobre "INFORMACION DEL PORTAL").
    Devuelve (actualizadas, errores).
    """

    actualizadas = []
    errores = {}

    # 1) Snapshot del portal. Si no se puede refrescar, se usa el último.
    try:
        _refrescar_rep_qp()
    except Exception as e:
        print("[SYNC QJ] No se pudo refrescar REP QP:", e)

    datos_rep = {}

    try:
        for tabla, area, idx, valor, _fc, _act, _edad in _leer_rep_qp():
            lista = datos_rep.setdefault(slug(tabla), {}) \
                             .setdefault(area, [])
            while len(lista) <= idx:
                lista.append(0)
            lista[idx] = valor
    except Exception as e:
        errores["rep_qpendientes"] = str(e).strip()

    conn = conectar_bd()

    if not conn:
        errores["bd"] = "No se pudo conectar a PostgreSQL."
        return actualizadas, errores

    try:
        with conn, conn.cursor(cursor_factory=RealDictCursor) as cur:

            cur.execute("""
                SELECT id_tabla, identificador, nombre_tabla
                FROM tablas_configuracion
                WHERE pagina = %s AND activa = TRUE
                ORDER BY id_tabla
            """, (PAGINA_QJ,))

            for t in [dict(f) for f in cur.fetchall()]:

                ident = t["identificador"]

                cur.execute("""
                    SELECT nombre_columna
                    FROM columnas_tabla
                    WHERE id_tabla = %s AND visible = TRUE
                    ORDER BY posicion, id_columna
                """, (t["id_tabla"],))

                claves = [f["nombre_columna"] for f in cur.fetchall()]

                if len(claves) < 2:
                    continue

                fuente = (
                    datos_rep.get(slug(ident))
                    or datos_rep.get(slug(t["nombre_tabla"]))
                )

                registros = []

                if fuente:
                    # Primera columna = área/COPE; las demás, los valores.
                    for area, valores in fuente.items():
                        fila = {claves[0]: area}
                        for i, clave in enumerate(claves[1:]):
                            fila[clave] = valores[i] if i < len(valores) else 0
                        registros.append(fila)

                elif ident == "pendientes":
                    # Respaldo: conteo directo desde el portal.
                    cur.execute("SAVEPOINT sp_pendientes")
                    try:
                        cur.execute(f"""
                            SELECT
                                COALESCE(NULLIF(BTRIM(p.cope::text), ''),
                                         'SIN COPE') AS cope,
                                COUNT(DISTINCT NULLIF(
                                    BTRIM(p.folio::text), ''))::int AS total
                            FROM public."{TABLA_PORTAL}" p
                            GROUP BY 1
                            ORDER BY 1
                        """)
                        registros = [
                            {claves[0]: f["cope"], claves[1]: f["total"]}
                            for f in cur.fetchall()
                        ]
                    except Exception as e:
                        cur.execute("ROLLBACK TO SAVEPOINT sp_pendientes")
                        errores[ident] = str(e).strip()
                        continue

                else:
                    errores[ident] = (
                        "REP QPENDIENTES no tiene datos para esta tabla."
                    )
                    continue

                _reemplazar_registros(
                    cur, t["id_tabla"], registros, id_usuario
                )

                _historial_tabla(
                    cur, t["id_tabla"], id_usuario, "sincronizacion",
                    f"{len(registros)} registros desde el portal."
                )

                actualizadas.append(ident)

    except Exception as e:
        print("[ERROR SYNC QJ]", e)
        traceback.print_exc()
        errores["sincronizacion"] = str(e).strip()

    finally:
        conn.close()

    return actualizadas, errores


@app.route("/api/tablas/qj-cuautla", methods=["GET"])
def obtener_tablas_qj():

    if not usuario_sesion_vigente():
        return respuesta_error("Debes iniciar sesión en el sistema.", 401)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            tablas = _leer_tablas_qj(cur)

        # Primera vez (nada guardado todavía): se llenan desde el portal.
        if tablas and not any(t["registros"] for t in tablas):
            try:
                _sincronizar_tablas_qj()

                with conn.cursor(cursor_factory=RealDictCursor) as cur:
                    tablas = _leer_tablas_qj(cur)
            except Exception as e:
                print("[TABLAS QJ] Sincronización inicial falló:", e)

        return jsonify({"ok": True, "tablas": tablas}), 200

    except psycopg2.errors.UndefinedTable:
        conn.rollback()
        crear_tablas_qj_cuautla()
        return respuesta_error(
            "Estructura de tablas creada, vuelve a intentar.", 503
        )

    except Exception as e:
        conn.rollback()
        print("[ERROR TABLAS QJ]", e)
        traceback.print_exc()
        return respuesta_error("No se pudieron consultar las tablas.")

    finally:
        conn.close()


@app.route("/api/tablas/qj-cuautla/sincronizar", methods=["POST"])
def sincronizar_tablas_qj():

    usuario, error = _usuario_editor()

    if error:
        return error

    actualizadas, errores = _sincronizar_tablas_qj(usuario["id_usuario"])

    ok = bool(actualizadas) or not errores

    return jsonify({
        "ok": ok,
        "actualizadas": actualizadas,
        "errores": errores
    }), 200 if ok else 500


@app.route("/api/tablas/qj-cuautla/crear", methods=["POST"])
def crear_tabla_qj():

    usuario, error = _usuario_editor()

    if error:
        return error

    datos = request.get_json(silent=True) or {}

    nombre = str(datos.get("nombre", "")).strip()[:255]

    visuales = [
        str(c).strip()[:255]
        for c in (datos.get("columnas") or [])
        if str(c).strip()
    ]

    if not nombre or not visuales:
        return respuesta_error(
            "Indica el nombre y al menos una columna.", 400
        )

    base = slug(nombre).replace("_", "-")[:90]

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn, conn.cursor(cursor_factory=RealDictCursor) as cur:

            ident = base
            n = 2

            while _id_tabla_qj(cur, ident) is not None:
                ident = f"{base}-{n}"
                n += 1

            cur.execute("""
                INSERT INTO tablas_configuracion
                    (nombre_tabla, identificador, pagina)
                VALUES (%s, %s, %s)
                RETURNING id_tabla
            """, (nombre, ident, PAGINA_QJ))

            id_tabla = cur.fetchone()["id_tabla"]

            vistas = set()

            for pos, visual in enumerate(visuales):
                clave = slug(visual)[:150]

                if clave in vistas:
                    continue

                vistas.add(clave)

                cur.execute("""
                    INSERT INTO columnas_tabla
                        (id_tabla, nombre_columna, nombre_visual, posicion)
                    VALUES (%s, %s, %s, %s)
                """, (id_tabla, clave, visual, pos))

            cur.execute("""
                INSERT INTO estilos_tabla (id_tabla) VALUES (%s)
                ON CONFLICT (id_tabla) DO NOTHING
            """, (id_tabla,))

            _historial_tabla(
                cur, id_tabla, usuario["id_usuario"], "crear_tabla", nombre
            )

            tabla = _leer_tablas_qj(cur, ident)[0]

        return jsonify({"ok": True, "tabla": tabla}), 201

    except Exception as e:
        print("[ERROR CREAR TABLA QJ]", e)
        traceback.print_exc()
        return respuesta_error("No se pudo crear la tabla.")

    finally:
        conn.close()


@app.route("/api/tablas/<identificador>/estilos", methods=["PUT"])
def guardar_estilos_tabla(identificador):

    usuario, error = _usuario_editor()

    if error:
        return error

    datos = request.get_json(silent=True) or {}

    valores = {}

    for campo in COLUMNAS_ESTILO_TEXTO:
        v = datos.get(campo)
        if isinstance(v, str) and COLOR_REGEX.match(v):
            valores[campo] = v

    for campo, (minimo, maximo) in COLUMNAS_ESTILO_NUMERO.items():
        try:
            valores[campo] = min(max(int(datos[campo]), minimo), maximo)
        except (KeyError, TypeError, ValueError):
            pass

    if isinstance(datos.get("tipo_letra"), str):
        valores["tipo_letra"] = datos["tipo_letra"].strip()[:100]

    if datos.get("alineacion") in ("left", "center", "right"):
        valores["alineacion"] = datos["alineacion"]

    if isinstance(datos.get("bordes"), bool):
        valores["bordes"] = datos["bordes"]

    if not valores:
        return respuesta_error("No hay estilos válidos para guardar.", 400)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn, conn.cursor(cursor_factory=RealDictCursor) as cur:

            id_tabla = _id_tabla_qj(cur, identificador)

            if id_tabla is None:
                return respuesta_error("La tabla no existe.", 404)

            campos = list(valores)

            cur.execute(
                "INSERT INTO estilos_tabla (id_tabla, "
                + ", ".join(campos) + ") VALUES (%s, "
                + ", ".join(["%s"] * len(campos)) + ") "
                "ON CONFLICT (id_tabla) DO UPDATE SET "
                + ", ".join(f"{c} = EXCLUDED.{c}" for c in campos)
                + ", fecha_actualizacion = CURRENT_TIMESTAMP",
                [id_tabla] + [valores[c] for c in campos]
            )

            _historial_tabla(
                cur, id_tabla, usuario["id_usuario"], "estilos",
                "Diseño actualizado."
            )

        return jsonify({"ok": True}), 200

    except Exception as e:
        print("[ERROR ESTILOS TABLA]", e)
        traceback.print_exc()
        return respuesta_error("No se pudo guardar el diseño.")

    finally:
        conn.close()


@app.route("/api/tablas/<identificador>/nombre", methods=["PUT"])
def renombrar_tabla_qj(identificador):

    usuario, error = _usuario_editor()

    if error:
        return error

    datos = request.get_json(silent=True) or {}
    nombre = str(datos.get("nombre", "")).strip()[:255]

    if not nombre:
        return respuesta_error("El nombre no puede quedar vacío.", 400)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn, conn.cursor(cursor_factory=RealDictCursor) as cur:

            id_tabla = _id_tabla_qj(cur, identificador)

            if id_tabla is None:
                return respuesta_error("La tabla no existe.", 404)

            cur.execute("""
                UPDATE tablas_configuracion
                SET nombre_tabla = %s,
                    fecha_actualizacion = CURRENT_TIMESTAMP
                WHERE id_tabla = %s
            """, (nombre, id_tabla))

            _historial_tabla(
                cur, id_tabla, usuario["id_usuario"], "renombrar", nombre
            )

        return jsonify({"ok": True}), 200

    except Exception as e:
        print("[ERROR RENOMBRAR TABLA]", e)
        return respuesta_error("No se pudo cambiar el nombre.")

    finally:
        conn.close()


@app.route("/api/tablas/<identificador>/columnas", methods=["PUT"])
def guardar_columnas_tabla(identificador):

    usuario, error = _usuario_editor()

    if error:
        return error

    datos = request.get_json(silent=True) or {}
    columnas = datos.get("columnas")

    if not isinstance(columnas, list) or not columnas:
        return respuesta_error("La tabla necesita al menos una columna.", 400)

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn, conn.cursor(cursor_factory=RealDictCursor) as cur:

            id_tabla = _id_tabla_qj(cur, identificador)

            if id_tabla is None:
                return respuesta_error("La tabla no existe.", 404)

            claves = []

            for pos, c in enumerate(columnas):

                if not isinstance(c, dict):
                    continue

                clave = slug(
                    c.get("nombre_columna") or c.get("nombre_visual")
                )[:150]

                visual = str(c.get("nombre_visual") or clave).strip()[:255]

                try:
                    ancho = min(max(int(c.get("ancho") or 150), 50), 1000)
                except (TypeError, ValueError):
                    ancho = 150

                if clave in claves:
                    continue

                claves.append(clave)

                cur.execute("""
                    INSERT INTO columnas_tabla
                        (id_tabla, nombre_columna, nombre_visual,
                         posicion, ancho)
                    VALUES (%s, %s, %s, %s, %s)
                    ON CONFLICT (id_tabla, nombre_columna) DO UPDATE SET
                        nombre_visual = EXCLUDED.nombre_visual,
                        posicion = EXCLUDED.posicion,
                        ancho = EXCLUDED.ancho,
                        fecha_actualizacion = CURRENT_TIMESTAMP
                """, (id_tabla, clave, visual, pos, ancho))

            cur.execute("""
                DELETE FROM columnas_tabla
                WHERE id_tabla = %s
                  AND NOT (nombre_columna = ANY(%s))
            """, (id_tabla, claves))

            _historial_tabla(
                cur, id_tabla, usuario["id_usuario"], "columnas",
                f"{len(claves)} columnas."
            )

        return jsonify({"ok": True}), 200

    except Exception as e:
        print("[ERROR COLUMNAS TABLA]", e)
        traceback.print_exc()
        return respuesta_error("No se pudieron guardar las columnas.")

    finally:
        conn.close()


@app.route("/api/tablas/<identificador>/guardar", methods=["POST"])
def guardar_registros_tabla(identificador):

    usuario, error = _usuario_editor()

    if error:
        return error

    datos = request.get_json(silent=True) or {}
    registros = datos.get("registros")

    if not isinstance(registros, list) or len(registros) > 20000:
        return respuesta_error("Los registros no son válidos.", 400)

    limpios = [
        {str(k)[:150]: ("" if v is None else v) for k, v in r.items()}
        for r in registros
        if isinstance(r, dict)
    ]

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn, conn.cursor(cursor_factory=RealDictCursor) as cur:

            id_tabla = _id_tabla_qj(cur, identificador)

            if id_tabla is None:
                return respuesta_error("La tabla no existe.", 404)

            _reemplazar_registros(
                cur, id_tabla, limpios, usuario["id_usuario"]
            )

            _historial_tabla(
                cur, id_tabla, usuario["id_usuario"], "registros",
                f"{len(limpios)} registros guardados."
            )

        return jsonify({"ok": True, "total": len(limpios)}), 200

    except Exception as e:
        print("[ERROR GUARDAR REGISTROS]", e)
        traceback.print_exc()
        return respuesta_error("No se pudieron guardar los registros.")

    finally:
        conn.close()
@app.route("/api/tablas/<identificador>", methods=["DELETE"])
def eliminar_tabla_qj(identificador):

    usuario, error = _usuario_editor()

    if error:
        return error

    conn = conectar_bd()

    if not conn:
        return respuesta_error("No se pudo conectar a PostgreSQL.")

    try:
        with conn, conn.cursor(cursor_factory=RealDictCursor) as cur:

            id_tabla = _id_tabla_qj(cur, identificador)

            if id_tabla is None:
                return respuesta_error("La tabla no existe.", 404)

            # Columnas, registros, estilos e historial se borran en cascada.
            cur.execute(
                "DELETE FROM tablas_configuracion WHERE id_tabla = %s",
                (id_tabla,)
            )

        return jsonify({"ok": True}), 200

    except Exception as e:
        print("[ERROR ELIMINAR TABLA QJ]", e)
        return respuesta_error("No se pudo eliminar la tabla.")

    finally:
        conn.close()
@app.route("/api/filtros", methods=["GET"])
def obtener_filtros():
    conn = None
    cur = None

    try:
        if not usuario_sesion_vigente():
            return respuesta_error(
                "Debes iniciar sesión en el sistema.",
                401
            )

        conn = conectar_bd()

        if not conn:
            return respuesta_error(
                "No se pudo conectar a PostgreSQL.",
                500
            )

        cur = conn.cursor(cursor_factory=RealDictCursor)

        cur.execute("""
            SELECT *
            FROM public.filtros
            ORDER BY id_queja DESC
        """)

        filas = cur.fetchall()

        registros = [
            fila_a_json(dict(fila))
            for fila in filas
        ]

        return jsonify(registros), 200

    except Exception as e:

        if conn:
            conn.rollback()

        print("[ERROR API FILTROS]", str(e))
        traceback.print_exc()

        return respuesta_error(
            "No fue posible consultar la tabla FILTROS.",
            500
        )

    finally:
        cerrar(conn, cur)
@app.route("/")
def inicio():

    return send_from_directory(
        app.static_folder,
        "login.html"
    )
PAGINAS_SIN_INACTIVIDAD = {"login.html"}
SCRIPT_INACTIVIDAD = '<script src="/js/inactividad.js"></script>'


@app.route("/<path:nombre_archivo>")
def archivos(nombre_archivo):

    if nombre_archivo.startswith("api/"):
        return respuesta_error("Ruta no encontrada", 404)

    nombre_min = nombre_archivo.lower()

    # Todas las páginas HTML (menos el login) cargan el control de
    # inactividad automáticamente, sin editar cada archivo.
    if nombre_min.endswith(".html") and nombre_min not in PAGINAS_SIN_INACTIVIDAD:

        base = os.path.normpath(app.static_folder)
        ruta = os.path.normpath(os.path.join(base, nombre_archivo))

        if ruta.startswith(base + os.sep) and os.path.isfile(ruta):

            try:
                with open(ruta, "r", encoding="utf-8") as archivo:
                    html = archivo.read()
            except (OSError, UnicodeDecodeError):
                html = None

            if html is not None:

                if "inactividad.js" not in html:
                    pos = html.lower().rfind("</body>")

                    if pos != -1:
                        html = (
                            html[:pos]
                            + SCRIPT_INACTIVIDAD + "\n"
                            + html[pos:]
                        )
                    else:
                        html += "\n" + SCRIPT_INACTIVIDAD

                respuesta = Response(html, mimetype="text/html")
                respuesta.headers["Cache-Control"] = "no-cache"
                return respuesta

    return send_from_directory(
        app.static_folder,
        nombre_archivo
    )
def ocultar_consola_y_guardar_log():
    """
    Si en .env pones OCULTAR_CONSOLA=1:
      - Oculta la ventana de consola (Windows).
      - Guarda todos los print() en sistema_log.txt para poder revisarlos.
    """
    if os.getenv("OCULTAR_CONSOLA", "0") != "1":
        return

    ruta_log = os.path.join(BASE_DIR, "sistema_log.txt")
    archivo_log = open(ruta_log, "a", encoding="utf-8", buffering=1)
    sys.stdout = archivo_log
    sys.stderr = archivo_log

    if sys.platform == "win32":
        try:
            import ctypes
            hwnd = ctypes.windll.kernel32.GetConsoleWindow()
            if hwnd:
                ctypes.windll.user32.ShowWindow(hwnd, 0)  # 0 = ocultar
        except Exception:
            pass
if __name__ == "__main__":

    ocultar_consola_y_guardar_log()

    print("\n" + "=" * 46)
    print("              SISTEMA TELMEX")
    print("=" * 46 + "\n")

    verificar_configuracion()

    # Solo crea/verifica tablas cuando INICIALIZAR_BD=1 en el .env
    if os.getenv("INICIALIZAR_BD", "0") == "1":
        preparar_estructura_portal()
        crear_tabla_historial()
        crear_tabla_credenciales_portal()
        crear_tablas_qj_cuautla()
        preparar_estructura_quejas()
        crear_tabla_qj_dashboard()
        crear_tabla_escaladas_b()
        crear_tabla_pisaplex_portal()
        crear_tablas_mapa()
        crear_tabla_sesiones_activas()
        crear_estructura_dtt_vol()
        try:
            seed_tablas_qj()
        except Exception as e:
            print(f"[ERROR SEED QJ CUAUTLA] {e}")
            traceback.print_exc()
    else:
        print("[BD] Inicialización omitida (INICIALIZAR_BD=0).")

    print("\nRutas /api registradas:")

    for regla in sorted(
        app.url_map.iter_rules(),
        key=lambda r: r.rule
    ):
        if regla.rule.startswith("/api"):
            print(
                f"  {regla.rule} "
                f"{sorted(regla.methods - {'HEAD', 'OPTIONS'})}"
            )

    print(
        "\n[SELENIUM] Se iniciará cuando el usuario "
        "guarde o ya tenga credenciales del portal."
    )

    print(f"\nAbre el sistema en:\n{BASE_URL}\n")

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False,
        use_reloader=False
    )