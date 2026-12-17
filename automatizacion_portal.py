import os
import re
import time
import json
import threading
from datetime import datetime, date, time as dt_time
from decimal import Decimal

import pandas as pd
import requests
import psycopg2
from psycopg2 import sql

from dotenv import load_dotenv
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.common.action_chains import ActionChains
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import (TimeoutException,
    NoSuchElementException,
    StaleElementReferenceException,
    WebDriverException,)
from dotenv import load_dotenv
import sys
from selenium.webdriver.chrome.service import Service

load_dotenv()

BASE_DIR = os.path.dirname(
    os.path.abspath(__file__)
)
PORTAL_URL = os.getenv(
    "PORTAL_URL",
    "https://reportesplanta.intranet.telmex.com/"
    "testing/capnacional/Dashboard.asp?"
)

SABANA_QUEJAS_URL = (
    "https://reportesplanta.intranet.telmex.com/"
    "testing/capnacional/SabanaQuejas.asp"
)

BUSCAR = os.getenv(
    "PORTAL_DIVISION",
    "Morelos"
)

DOWNLOAD_DIR = os.path.expanduser(
    os.getenv(
        "DOWNLOAD_DIR",
        "~/descargas_quejas"
    )
)

os.makedirs(
    DOWNLOAD_DIR,
    exist_ok=True
)

RUTA_JSON = os.path.join(
    BASE_DIR,
    "INFORMACION DEL PORTAL.json"
)

FLASK_URL = os.getenv(
    "BASE_URL",
    "http://127.0.0.1:5000"
).rstrip("/")

API_HISTORIAL = (
    f"{FLASK_URL}/api/historial-descargas"
)

API_USUARIO_ACTIVO = (
    f"{FLASK_URL}/api/selenium/usuario-activo"
)

API_CREDENCIALES_PORTAL = (
    f"{FLASK_URL}/api/selenium/credenciales-portal"
)


DB_CONFIG = {
    "host": os.getenv("DB_HOST", "localhost"),
    "port": os.getenv("DB_PORT", "5432"),
    "dbname": os.getenv("DB_NAME", "telmex-sistema"),
    "user": os.getenv("DB_USER", "postgres"),
    "password": os.getenv("DB_PASSWORD", "")
}


INTERVALO_REVISION = int(
    os.getenv("SELENIUM_INTERVALO", "300")
)

FORZAR_DESCARGA_CADA = 3600

TIMEOUT_DESCARGA = int(
    os.getenv("SELENIUM_TIMEOUT_DESCARGA", "180")
)
# En .env: SELENIUM_VISIBLE=0 (oculto, por defecto) o 1 (visible, para depurar)
VISIBLE = os.getenv("SELENIUM_VISIBLE", "0") == "1"
TEMPORALES = (
    ".crdownload",
    ".tmp",
    ".part",
)


CRED = {
    "usuario": "",
    "password": "",
}


LOGIN_ID_USUARIO = "TODO_id_usuario"

LOGIN_ID_PASSWORD = "TODO_id_password"

LOGIN_ID_BOTON = "TODO_id_boton_login"


XPATH_MENU_QUEJAS = (
    "//a[@href='#']"
    "[.//span[normalize-space(.)='Quejas']]"
)


XPATH_SABANA = (
    "//a[@href='SabanaQuejas.asp']"
)


# ============================================================
# ESTADO
# ============================================================

estado = {
    "firma": None,
    "ultima_descarga": 0,
    "ultimo_archivo": None,
    "ultima_revision": None,
}


evento_manual = threading.Event()

detener = threading.Event()


# ============================================================
# CONEXIÓN POSTGRESQL
# ============================================================

def conectar_bd():

    return psycopg2.connect(
        host=DB_CONFIG["host"],
        port=DB_CONFIG["port"],
        dbname=DB_CONFIG["dbname"],
        user=DB_CONFIG["user"],
        password=DB_CONFIG["password"],
        client_encoding="UTF8"
    )


# ============================================================
# OBTENER CREDENCIALES DEL PORTAL
# ============================================================

def obtener_credenciales_portal(id_usuario):

    try:

        url = (
            f"{API_CREDENCIALES_PORTAL}/"
            f"{id_usuario}"
        )

        respuesta = requests.get(
            url,
            timeout=10
        )

        if respuesta.status_code != 200:

            print(
                "[ERROR] El usuario no tiene "
                "credenciales del Portal Telmex."
            )

            return None

        datos = respuesta.json()

        if not datos.get("ok"):

            print(
                "[ERROR] No se obtuvieron "
                "las credenciales."
            )

            return None

        usuario_portal = datos.get(
            "usuario_portal"
        )

        password_portal = datos.get(
            "password_portal"
        )

        if not usuario_portal or not password_portal:

            print(
                "[ERROR] Las credenciales están incompletas."
            )

            return None

        return {
            "usuario": usuario_portal,
            "password": password_portal
        }

    except Exception as e:

        print(
            f"[ERROR CREDENCIALES] {e}"
        )

        return None
def ahora():

    return datetime.now().strftime(
        "%Y-%m-%d %H:%M:%S"
    )
import sys
from selenium.webdriver.chrome.service import Service

# En .env: SELENIUM_VISIBLE=0 (oculto, por defecto) o 1 (para depurar)
VISIBLE = os.getenv("SELENIUM_VISIBLE", "0") == "1"


def crear_driver():
    opciones = Options()

    if not VISIBLE:
        opciones.add_argument("--headless=new")
    else:
        opciones.add_argument("--start-maximized")

    opciones.add_argument("--window-size=1920,1080")
    opciones.add_argument("--disable-gpu")
    opciones.add_argument("--no-first-run")
    opciones.add_argument("--no-default-browser-check")
    opciones.add_argument("--disable-popup-blocking")
    opciones.add_argument("--ignore-certificate-errors")
    opciones.add_argument("--allow-running-insecure-content")

    # Quita la barra "Chrome está siendo controlado por software automatizado"
    # y la marca navigator.webdriver
    opciones.add_argument("--disable-blink-features=AutomationControlled")
    opciones.add_experimental_option(
        "excludeSwitches", ["enable-logging", "enable-automation"]
    )
    opciones.add_experimental_option("useAutomationExtension", False)

    # En headless el user-agent dice "HeadlessChrome"; se normaliza
    opciones.add_argument(
        "--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    )

    prefs = {
        "download.default_directory": DOWNLOAD_DIR,
        "download.prompt_for_download": False,
        "download.directory_upgrade": True,
        "safebrowsing.enabled": True,
        "safebrowsing.disable_download_protection": True,
        "profile.default_content_setting_values.automatic_downloads": 1,
    }
    opciones.add_experimental_option("prefs", prefs)

    # Evita que se abra la ventana negra de chromedriver en Windows
    servicio = Service()
    if sys.platform == "win32":
        servicio.creation_flags = 0x08000000  # CREATE_NO_WINDOW

    try:
        driver = webdriver.Chrome(service=servicio, options=opciones)

        driver.execute_cdp_cmd(
            "Browser.setDownloadBehavior",
            {
                "behavior": "allow",
                "downloadPath": DOWNLOAD_DIR,
                "eventsEnabled": True,
            },
        )

        # Oculta navigator.webdriver en cada página
        driver.execute_cdp_cmd(
            "Page.addScriptToEvaluateOnNewDocument",
            {"source": "Object.defineProperty(navigator,'webdriver',{get:()=>undefined})"},
        )

        driver.set_page_load_timeout(60)
        return driver

    except Exception as e:
        print("[ERROR] No se pudo iniciar Selenium.")
        print(e)
        raise
def click_seguro(driver, elemento):

    try:

        driver.execute_script(
            """
            arguments[0].scrollIntoView({
                block: 'center',
                inline: 'center'
            });
            """,
            elemento
        )

        time.sleep(0.5)

    except Exception:

        pass

    try:

        elemento.click()

        return True

    except Exception:

        pass

    try:

        driver.execute_script(
            "arguments[0].click();",
            elemento
        )

        return True

    except Exception:

        pass

    return False


# ============================================================
# SNAPSHOT
# ============================================================

def snapshot_descargas():

    datos = {}

    try:

        archivos = os.listdir(
            DOWNLOAD_DIR
        )

    except OSError:

        return datos

    for nombre in archivos:

        ruta = os.path.join(
            DOWNLOAD_DIR,
            nombre
        )

        if not os.path.isfile(ruta):

            continue

        try:

            datos[nombre] = (
                os.path.getmtime(ruta)
            )

        except OSError:

            pass

    return datos


# ============================================================
# XPATH MORELOS
# ============================================================

def _xpaths_morelos():

    minus = (
        "translate(normalize-space(.),"
        "'ABCDEFGHIJKLMNOPQRSTUVWXYZ',"
        "'abcdefghijklmnopqrstuvwxyz')"
    )

    cond = (
        f"contains({minus},"
        f"'{BUSCAR.lower()}')"
    )

    return [

        f"//tr[not(.//tr)][{cond}]",

        f"//*[not(self::script "
        f"or self::style "
        f"or self::html "
        f"or self::body "
        f"or self::option)]"
        f"[not(ancestor::head)]"
        f"[{cond}]",
    ]


# ============================================================
# BUSCAR EN CONTEXTO
# ============================================================

def _buscar_en_contexto(driver):

    for xpath in _xpaths_morelos():

        try:

            elementos = driver.find_elements(
                By.XPATH,
                xpath
            )

            for elemento in elementos:

                try:

                    if not elemento.is_displayed():

                        continue

                    texto = (
                        elemento.text or ""
                    ).strip()

                    if BUSCAR.lower() in texto.lower():

                        return elemento

                except StaleElementReferenceException:

                    continue

        except Exception:

            continue

    return None


# ============================================================
# BUSCAR MORELOS
# ============================================================

def buscar_fila_morelos(driver):

    try:

        encontrado = _buscar_en_contexto(
            driver
        )

        if encontrado:

            try:

                tag = (
                    encontrado.tag_name.lower()
                )

                if tag != "tr":

                    fila = encontrado.find_element(
                        By.XPATH,
                        "ancestor::tr[1]"
                    )

                    if fila:

                        return fila

            except Exception:

                pass

            return encontrado

    except Exception:

        pass

    try:

        driver.switch_to.default_content()

        frames = driver.find_elements(
            By.CSS_SELECTOR,
            "iframe, frame"
        )

        for i, frame in enumerate(frames):

            try:

                driver.switch_to.default_content()

                driver.switch_to.frame(
                    frame
                )

                encontrado = _buscar_en_contexto(
                    driver
                )

                if encontrado:

                    try:

                        tag = (
                            encontrado.tag_name.lower()
                        )

                        if tag != "tr":

                            fila = encontrado.find_element(
                                By.XPATH,
                                "ancestor::tr[1]"
                            )

                            if fila:

                                print(
                                    f"[OK] Morelos encontrado "
                                    f"en iframe {i}."
                                )

                                return fila

                    except Exception:

                        pass

                    print(
                        f"[OK] Morelos encontrado "
                        f"en iframe {i}."
                    )
                    return encontrado
            except Exception:
                continue
        driver.switch_to.default_content()
    except Exception:
        pass
    return None
def _filtrar_buscador(driver):
    selectores = [
        (
            By.XPATH,
            "//input[@type='search' "
            "or contains(@aria-controls,"
            "'DataTables')]"
        ),
        (
            By.CSS_SELECTOR,
            "input[type='search']"
        ),
    ]
    for by, selector in selectores:
        try:
            campos = driver.find_elements(
                by,
                selector
            )
            for campo in campos:
                try:
                    if not campo.is_displayed():
                        continue
                    campo.clear()
                    campo.send_keys(
                        BUSCAR
                    )
                    campo.send_keys(
                        Keys.ENTER
                    )
                    time.sleep(2)
                    print(
                        f"[OK] Buscador filtrado "
                        f"por: {BUSCAR}"
                    )
                    return True
                except Exception:
                    continue
        except Exception:
            continue
    return False
def abrir_quejas(driver):
    print(
        "\n[INFO] Buscando menú Quejas..."
    )
    driver.switch_to.default_content()
    try:
        elemento = WebDriverWait(
            driver,
            15
        ).until(
            EC.presence_of_element_located(
                (
                    By.XPATH,
                    XPATH_MENU_QUEJAS
                )
            )
        )
        print(
            "[OK] Menú Quejas encontrado."
        )
        if click_seguro(
            driver,
            elemento
        ):
            print(
                "[OK] Se hizo clic en Quejas."
            )
            time.sleep(2)
            return True
    except Exception as e:
        print(
            "[ERROR] No se pudo abrir Quejas:"
        )
        print(e)
    return False
def abrir_sabana_quejas(driver):

    print(
        "\n[INFO] Buscando "
        "Descarga de Sábanas Quejas..."
    )

    try:

        elementos = driver.find_elements(
            By.XPATH,
            XPATH_SABANA
        )

        for elemento in elementos:

            try:

                if not elemento.is_displayed():

                    continue

                print(
                    "[OK] Enlace "
                    "SabanaQuejas.asp encontrado."
                )

                if click_seguro(
                    driver,
                    elemento
                ):

                    time.sleep(3)

                    return True

            except Exception:

                continue

    except Exception as e:

        print(
            "[ERROR] Error buscando "
            "SabanaQuejas.asp:"
        )

        print(e)

    try:

        print(
            "[INFO] Abriendo URL directa..."
        )

        driver.get(
            SABANA_QUEJAS_URL
        )

        time.sleep(3)

        return True

    except Exception as e:

        print(
            "[ERROR] No se pudo abrir "
            "SabanaQuejas:"
        )

        print(e)

    return False


# ============================================================
# LEER FIRMA
# ============================================================

def leer_firma(driver, fila):

    try:

        texto = driver.execute_script(
            """
            return arguments[0].textContent || '';
            """,
            fila
        )

    except Exception:

        try:

            texto = fila.text or ""

        except Exception:

            texto = ""

    enlaces = []

    try:

        elementos = fila.find_elements(
            By.XPATH,
            ".//a[@href or @onclick]"
        )

        for elemento in elementos:

            try:

                datos = []

                for atributo in (
                    "href",
                    "onclick",
                    "title",
                    "class",
                    "textContent",
                ):

                    try:

                        datos.append(
                            elemento.get_attribute(
                                atributo
                            ) or ""
                        )

                    except Exception:

                        pass

                enlaces.append(
                    " | ".join(datos)
                )

            except Exception:

                continue

    except Exception:

        pass

    return (
        str(texto).strip()
        + " || "
        + " || ".join(enlaces)
    )


# ============================================================
# CLIC DESCARGA
# ============================================================

def hacer_clic_descarga(driver, fila):
    """
    Busca el enlace de descarga dentro de la fila de Morelos
    y realiza ALT + clic.
    """

    print()
    print("=" * 60)
    print(" BUSCANDO BOTÓN DE DESCARGA")
    print("=" * 60)

    try:

        candidatos = fila.find_elements(
            By.XPATH,
            ".//a[@href or @onclick] | "
            ".//button | "
            ".//input[@type='button' "
            "or @type='submit' "
            "or @type='image'] | "
            ".//*[@onclick]"
        )

        if not candidatos:

            print(
                "[WARN] No se encontraron controles "
                "dentro de la fila."
            )

            return False

        candidatos_validos = []

        palabras = [
            "descarg",
            "download",
            "xls",
            "xlsx",
            "xlsm",
            "csv",
            "txt",
            "excel",
            "export",
            "sábana",
            "sabana",
            "filecnacional"
        ]

        for elemento in candidatos:

            try:

                texto = (
                    (elemento.text or "")
                    + " "
                    + (
                        elemento.get_attribute(
                            "href"
                        ) or ""
                    )
                    + " "
                    + (
                        elemento.get_attribute(
                            "onclick"
                        ) or ""
                    )
                    + " "
                    + (
                        elemento.get_attribute(
                            "title"
                        ) or ""
                    )
                    + " "
                    + (
                        elemento.get_attribute(
                            "class"
                        ) or ""
                    )
                    + " "
                    + (
                        elemento.get_attribute(
                            "textContent"
                        ) or ""
                    )
                ).lower()

                puntos = sum(
                    1
                    for palabra in palabras
                    if palabra in texto
                )

                href = elemento.get_attribute(
                    "href"
                )

                print(
                    f"[INFO] Candidato: "
                    f"{texto[:180]}"
                )

                if href:

                    print(
                        f"[INFO] HREF: {href}"
                    )

                candidatos_validos.append(
                    (
                        elemento,
                        puntos,
                        href
                    )
                )

            except Exception:

                continue

        if not candidatos_validos:

            print(
                "[WARN] No se encontraron "
                "candidatos válidos."
            )

            return False

        candidatos_validos.sort(
            key=lambda x: x[1],
            reverse=True
        )

        elemento = candidatos_validos[0][0]

        href = candidatos_validos[0][2]

        print()
        print(
            "[INFO] Enlace seleccionado:"
        )

        print(
            href
        )

        try:

            driver.execute_script(
                """
                arguments[0].scrollIntoView({
                    behavior: 'instant',
                    block: 'center',
                    inline: 'center'
                });
                """,
                elemento
            )

            time.sleep(1)

        except Exception:

            pass

        print(
            "[INFO] Realizando ALT + clic..."
        )

        try:

            ActionChains(driver) \
                .key_down(Keys.ALT) \
                .click(elemento) \
                .key_up(Keys.ALT) \
                .perform()

            print(
                "[OK] ALT + clic realizado correctamente."
            )

            return True

        except Exception as e:

            print(
                f"[WARN] Falló ALT + clic: {e}"
            )

        # ----------------------------------------------------
        # SEGUNDO INTENTO
        # ----------------------------------------------------

        try:

            print(
                "[INFO] Intentando nuevamente "
                "con JavaScript..."
            )

            driver.execute_script(
                """
                const elemento = arguments[0];

                const evento = new MouseEvent(
                    'click',
                    {
                        bubbles: true,
                        cancelable: true,
                        view: window,
                        altKey: true
                    }
                );

                elemento.dispatchEvent(evento);
                """,
                elemento
            )

            print(
                "[OK] Evento de clic con ALT enviado."
            )

            return True

        except Exception as e:

            print(
                f"[ERROR] No se pudo realizar "
                f"la descarga: {e}"
            )

        return False

    except Exception as e:

        print(
            f"[ERROR] Error buscando botón "
            f"de descarga: {e}"
        )

        return False


# ============================================================
# ESPERAR DESCARGA
# ============================================================

def esperar_descarga_completa(
    antes,
    timeout=TIMEOUT_DESCARGA
):

    print()
    print("=" * 60)
    print(" ESPERANDO DESCARGA")
    print("=" * 60)

    print(
        "[INFO] Carpeta monitoreada:"
    )

    print(
        DOWNLOAD_DIR
    )

    inicio = time.time()

    while time.time() - inicio < timeout:

        try:

            encontrados = []

            for nombre in os.listdir(
                DOWNLOAD_DIR
            ):

                ruta = os.path.join(
                    DOWNLOAD_DIR,
                    nombre
                )

                if not os.path.isfile(
                    ruta
                ):

                    continue

                nombre_lower = (
                    nombre.lower()
                )

                if nombre_lower.endswith(
                    TEMPORALES
                ):

                    continue

                try:

                    tamano = os.path.getsize(
                        ruta
                    )

                    modificacion = (
                        os.path.getmtime(
                            ruta
                        )
                    )

                except OSError:

                    continue

                if tamano <= 0:

                    continue

                if nombre not in antes:

                    encontrados.append(
                        (
                            ruta,
                            modificacion,
                            tamano
                        )
                    )

                    continue

                if (
                    modificacion
                    > antes[nombre]
                ):

                    encontrados.append(
                        (
                            ruta,
                            modificacion,
                            tamano
                        )
                    )

            if encontrados:

                encontrados.sort(
                    key=lambda x: x[1],
                    reverse=True
                )

                ruta = encontrados[0][0]

                print()
                print(
                    "[INFO] Archivo detectado:"
                )

                print(
                    f"       {ruta}"
                )

                try:

                    tamano1 = (
                        os.path.getsize(
                            ruta
                        )
                    )

                    time.sleep(2)

                    tamano2 = (
                        os.path.getsize(
                            ruta
                        )
                    )

                except OSError:

                    time.sleep(1)

                    continue

                if (
                    tamano1 > 0
                    and tamano1 == tamano2
                ):

                    print()
                    print(
                        "[OK] DESCARGA COMPLETADA"
                    )

                    print(
                        f"[OK] Archivo: {ruta}"
                    )

                    print(
                        f"[OK] Tamaño: "
                        f"{tamano2:,} bytes"
                    )

                    print(
                        "=" * 60
                    )

                    return ruta

        except Exception as e:

            print(
                f"[WARN] Error monitoreando "
                f"descargas: {e}"
            )

        time.sleep(1)

    print()
    print(
        "[ERROR] No se detectó una descarga "
        "completa."
    )

    print(
        "[ERROR] Carpeta revisada:"
    )

    print(
        DOWNLOAD_DIR
    )

    print()
    print(
        "[INFO] Archivos encontrados actualmente:"
    )

    try:

        for nombre in os.listdir(
            DOWNLOAD_DIR
        ):

            print(
                f"       - {nombre}"
            )

    except Exception as e:

        print(
            f"[ERROR] No se pudo leer "
            f"la carpeta: {e}"
        )

    raise TimeoutError(
        "La descarga no terminó "
        f"en {timeout} segundos."
    )


# ============================================================
# LEER ARCHIVO
# ============================================================

def leer_archivo(ruta):

    print()
    print("=" * 60)
    print(" LECTURA DEL ARCHIVO DESCARGADO")
    print("=" * 60)

    print(
        f"[INFO] Leyendo archivo:\n{ruta}"
    )

    extension = (
        os.path.splitext(ruta)[1]
        .lower()
    )

    # ========================================================
    # LIMPIAR COLUMNAS
    # ========================================================

    def limpiar_columnas(df):

        columnas_limpias = []

        for columna in df.columns:

            nombre = (
                str(columna)
                .replace("\ufeff", "")
                .replace("\r", "")
                .replace("\n", "")
                .strip()
            )

            columnas_limpias.append(
                nombre
            )

        df.columns = columnas_limpias

        return df

    # ========================================================
    # VALIDAR FOLIO
    # ========================================================

    def validar_folio(df):

        df = limpiar_columnas(
            df
        )

        if "FOLIO" in df.columns:

            print(
                "[OK] Columna FOLIO encontrada."
            )

            print(
                f"[OK] Total de columnas: "
                f"{len(df.columns)}"
            )

            print(
                f"[OK] Total de registros: "
                f"{len(df)}"
            )

            return df

        for columna in df.columns:

            texto = (
                str(columna)
                .replace("\ufeff", "")
                .strip()
                .upper()
            )

            if texto == "FOLIO":

                df.rename(
                    columns={
                        columna: "FOLIO"
                    },
                    inplace=True
                )

                print(
                    "[OK] Columna FOLIO "
                    "normalizada."
                )

                return df

        return None

    # ========================================================
    # EXCEL XLSX / XLSM
    # ========================================================

    if extension in (
        ".xlsx",
        ".xlsm",
    ):

        print(
            "[INFO] Formato Excel detectado."
        )

        try:

            df = pd.read_excel(
                ruta,
                engine="openpyxl",
                dtype=str
            )

            df = validar_folio(
                df
            )

            if df is not None:

                print(
                    "[OK] Excel leído correctamente."
                )

                return df

        except Exception as e:

            print(
                f"[WARN] Error leyendo Excel: {e}"
            )

        print(
            "[INFO] Buscando encabezado "
            "real dentro del Excel..."
        )

        df_sin_encabezado = pd.read_excel(
            ruta,
            engine="openpyxl",
            header=None,
            dtype=str
        )

        fila_encabezado = None

        for indice, fila in (
            df_sin_encabezado.iterrows()
        ):

            valores = [
                str(valor)
                .replace("\ufeff", "")
                .strip()
                .upper()
                for valor in fila.tolist()
                if pd.notna(valor)
            ]

            if "FOLIO" in valores:

                fila_encabezado = indice

                print(
                    f"[OK] Encabezado encontrado "
                    f"en fila {indice + 1}."
                )

                break

        if fila_encabezado is None:

            print(
                "[ERROR] No se encontró FOLIO "
                "en el Excel."
            )

            raise ValueError(
                "No se encontró la columna "
                "'FOLIO' en el archivo Excel."
            )

        df = pd.read_excel(
            ruta,
            engine="openpyxl",
            header=fila_encabezado,
            dtype=str
        )

        df = limpiar_columnas(
            df
        )

        columnas_validas = [
            columna
            for columna in df.columns
            if not str(
                columna
            ).startswith("Unnamed:")
        ]

        df = df[
            columnas_validas
        ]

        df = validar_folio(
            df
        )

        if df is None:

            raise ValueError(
                "Se detectó el encabezado "
                "pero no se encontró FOLIO."
            )

        print(
            f"[OK] Excel preparado: "
            f"{len(df)} registros."
        )

        return df

    # ========================================================
    # XLS
    # ========================================================

    if extension == ".xls":

        print(
            "[INFO] Formato XLS detectado."
        )

        try:

            df = pd.read_excel(
                ruta,
                dtype=str
            )

            df = validar_folio(
                df
            )

            if df is not None:

                return df

        except Exception as e:

            print(
                f"[WARN] Error leyendo XLS: {e}"
            )

        df_sin_encabezado = pd.read_excel(
            ruta,
            header=None,
            dtype=str
        )

        fila_encabezado = None

        for indice, fila in (
            df_sin_encabezado.iterrows()
        ):

            valores = [
                str(valor)
                .strip()
                .upper()
                for valor in fila.tolist()
                if pd.notna(valor)
            ]

            if "FOLIO" in valores:

                fila_encabezado = indice

                break

        if fila_encabezado is None:

            raise ValueError(
                "No se encontró la columna "
                "'FOLIO' en el archivo XLS."
            )

        df = pd.read_excel(
            ruta,
            header=fila_encabezado,
            dtype=str
        )

        df = limpiar_columnas(
            df
        )

        df = validar_folio(
            df
        )

        if df is None:

            raise ValueError(
                "No fue posible obtener "
                "la columna FOLIO del XLS."
            )

        return df

    # ========================================================
    # CSV / TXT
    # ========================================================

    if extension in (
        ".csv",
        ".txt",
    ):

        print(
            "[INFO] Archivo CSV/TXT detectado."
        )

        separadores = [
            ("\t", "TABULADOR"),
            (";", "PUNTO Y COMA"),
            (",", "COMA"),
            ("|", "PIPE"),
        ]

        codificaciones = [
            "utf-8-sig",
            "utf-8",
            "latin-1",
            "cp1252",
        ]

        df_final = None

        separador_utilizado = None

        codificacion_utilizada = None

        for separador, nombre_separador in separadores:

            for codificacion in codificaciones:

                try:

                    print(
                        "[INFO] Probando "
                        f"separador={nombre_separador} "
                        f"| encoding={codificacion}"
                    )

                    df = pd.read_csv(
                        ruta,
                        sep=separador,
                        encoding=codificacion,
                        dtype=str,
                        keep_default_na=False,
                        na_filter=False,
                        engine="python"
                    )

                    df = validar_folio(
                        df
                    )

                    if df is not None:

                        df_final = df

                        separador_utilizado = (
                            nombre_separador
                        )

                        codificacion_utilizada = (
                            codificacion
                        )

                        break

                except Exception as e:

                    print(
                        "[WARN] Falló combinación "
                        f"{nombre_separador} / "
                        f"{codificacion}: {e}"
                    )

                    continue

            if df_final is not None:

                break

        if df_final is None:

            print()
            print(
                "=" * 60
            )

            print(
                "[ERROR] No se pudo detectar "
                "la columna FOLIO."
            )

            print(
                "=" * 60
            )

            try:

                print(
                    "\n[DIAGNOSTICO] Primeras líneas:"
                )

                with open(
                    ruta,
                    "r",
                    encoding="utf-8-sig",
                    errors="replace"
                ) as archivo:

                    for numero, linea in enumerate(
                        archivo
                    ):

                        print(
                            f"[LINEA {numero + 1}] "
                            f"{repr(linea[:1000])}"
                        )

                        if numero >= 4:

                            break

            except Exception as e:

                print(
                    f"[WARN] No se pudo mostrar "
                    f"el contenido: {e}"
                )

            raise ValueError(
                "No se encontró la columna "
                "'FOLIO' en el CSV/TXT. "
                "El archivo no pudo ser interpretado "
                "con los separadores disponibles."
            )

        print()
        print(
            "=" * 60
        )

        print(
            "[OK] ARCHIVO CSV/TXT "
            "LEÍDO CORRECTAMENTE"
        )

        print(
            f"[OK] Separador utilizado: "
            f"{separador_utilizado}"
        )

        print(
            f"[OK] Codificación utilizada: "
            f"{codificacion_utilizada}"
        )

        print(
            f"[OK] Columnas detectadas: "
            f"{len(df_final.columns)}"
        )

        print(
            f"[OK] Registros detectados: "
            f"{len(df_final)}"
        )

        print(
            f"[OK] FOLIO existe: "
            f"{'FOLIO' in df_final.columns}"
        )

        print(
            "=" * 60
        )

        print(
            "\n[INFO] Primeras columnas:"
        )

        print(
            list(df_final.columns)[:20]
        )

        if "FOLIO" in df_final.columns:

            print(
                "\n[INFO] Ejemplos de FOLIO:"
            )

            print(
                df_final["FOLIO"]
                .head(5)
                .tolist()
            )

        return df_final

    # ========================================================
    # HTML
    # ========================================================

    if extension in (
        ".html",
        ".htm",
    ):

        print(
            "[INFO] Formato HTML detectado."
        )

        tablas = pd.read_html(
            ruta
        )

        if not tablas:

            raise ValueError(
                "No se encontraron tablas "
                "en el HTML."
            )

        for tabla in tablas:

            tabla = limpiar_columnas(
                tabla
            )

            tabla_folio = validar_folio(
                tabla
            )

            if tabla_folio is not None:

                print(
                    "[OK] Tabla HTML con FOLIO encontrada."
                )

                return tabla_folio

        raise ValueError(
            "Las tablas HTML encontradas "
            "no contienen la columna 'FOLIO'."
        )

    # ========================================================
    # FORMATO DESCONOCIDO
    # ========================================================

    print(
        f"[INFO] Formato desconocido: "
        f"{extension}"
    )

    try:

        df = pd.read_excel(
            ruta,
            dtype=str
        )

        df = validar_folio(
            df
        )

        if df is not None:

            return df

    except Exception as e:

        print(
            f"[ERROR] No se pudo interpretar "
            f"el archivo: {e}"
        )

    raise ValueError(
        "El archivo descargado no contiene "
        "la columna 'FOLIO'."
    )


# ============================================================
# GUARDAR RESPALDO JSON
# ============================================================

def guardar_INFORMACION_DEL_PORTAL(
    df,
    texto_fila
):

    try:

        print()
        print("=" * 60)
        print(" GUARDANDO RESPALDO JSON")
        print("=" * 60)

        datos = df.copy()

        datos.columns = [
            str(columna)
            .replace("\ufeff", "")
            .strip()
            for columna in datos.columns
        ]

        datos = datos.where(
            pd.notna(datos),
            None
        )

        registros = datos.to_dict(
            orient="records"
        )

        informacion = {

            "fecha_respaldo":
                datetime.now().strftime(
                    "%Y-%m-%d"
                ),

            "hora_respaldo":
                datetime.now().strftime(
                    "%H:%M:%S"
                ),

            "fecha_hora_respaldo":
                datetime.now().strftime(
                    "%Y-%m-%d %H:%M:%S"
                ),

            "origen":
                "Portal Telmex - SabanaQuejas.asp",

            "busqueda":
                BUSCAR,

            "texto_portal":
                texto_fila,

            "total_registros":
                len(registros),

            "datos":
                registros,
        }

        with open(
            RUTA_JSON,
            "w",
            encoding="utf-8"
        ) as archivo:

            json.dump(
                informacion,
                archivo,
                ensure_ascii=False,
                indent=4,
                default=str
            )

        print(
            "[OK] Respaldo JSON guardado correctamente."
        )

        print(
            f"[OK] Archivo: {RUTA_JSON}"
        )

        print(
            f"[OK] Registros respaldados: "
            f"{len(registros)}"
        )

        print("=" * 60)

        return True

    except Exception as e:

        print()
        print(
            "[ERROR] No se pudo guardar "
            "el respaldo JSON."
        )

        print(
            f"[ERROR] {e}"
        )

        return False


# ============================================================
# IMPORTAR SÁBANA A POSTGRESQL
# ============================================================
NOMBRE_TABLA = "informacion del portal"

COLUMNAS_PROPIAS = {
    "id_queja",
    "fecha",
    "hora",
    "id_cope",
    "estado",
    "descripcion",
}

# Valores que el portal usa para "sin dato"
VALORES_VACIOS_FECHA = {"0", "00000000", "0000-00-00", "00:00:00 0"}


# ============================================================
# LIMPIAR VALOR
# ============================================================

def limpiar_valor(v):
    if v is None:
        return None

    try:
        r = pd.isna(v)
        if isinstance(r, bool) and r:
            return None
    except (TypeError, ValueError):
        pass

    if isinstance(v, bytes):
        try:
            v = v.decode("latin-1")
        except Exception:
            v = v.decode("utf-8", errors="replace")

    if isinstance(v, str):
        v = v.replace("\x00", "").strip()
        return v if v else None

    return v


def _es_vacio_fecha(valor):
    return str(valor).strip() in VALORES_VACIOS_FECHA


# ============================================================
# CONVERTIR HORA
# ============================================================

def convertir_hora(valor):
    valor = limpiar_valor(valor)

    if valor is None or _es_vacio_fecha(valor):
        return None

    if isinstance(valor, dt_time):
        return valor

    if isinstance(valor, datetime):
        return valor.time()

    if isinstance(valor, (int, float, Decimal)):
        try:
            n = float(valor)
            if 0 <= n < 1:
                seg = round(n * 86400) % 86400
                return dt_time(seg // 3600, (seg % 3600) // 60, seg % 60)
        except Exception:
            pass

    texto = re.sub(r"\s+", " ", str(valor).strip())
    texto = re.sub(r"\s*a\.\s*m\.?\s*$", " AM", texto, flags=re.IGNORECASE)
    texto = re.sub(r"\s*p\.\s*m\.?\s*$", " PM", texto, flags=re.IGNORECASE)
    texto = re.sub(r"(\d{1,2}:\d{2}:\d{2}),(\d+)", r"\1.\2", texto)

    formatos = [
        "%H:%M:%S.%f", "%H:%M:%S", "%H:%M",
        "%I:%M:%S.%f %p", "%I:%M:%S %p", "%I:%M %p",
        "%I:%M:%S%p", "%I:%M%p",
        "%H.%M.%S", "%H.%M",
        "%I.%M.%S %p", "%I.%M %p",
        "%H-%M-%S", "%H-%M",
    ]

    for f in formatos:
        try:
            return datetime.strptime(texto, f).time()
        except (ValueError, TypeError):
            pass

    formatos_fh = [
        "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M",
        "%m/%d/%Y %I:%M:%S %p", "%m/%d/%Y %H:%M:%S",
        "%d/%m/%Y %I:%M:%S %p", "%d/%m/%Y %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M:%S.%f",
    ]

    for f in formatos_fh:
        try:
            return datetime.strptime(texto, f).time()
        except (ValueError, TypeError):
            pass

    try:
        r = pd.to_datetime(texto, errors="coerce")
        if not pd.isna(r):
            return r.to_pydatetime().time()
    except Exception:
        pass

    return None


# ============================================================
# CONVERTIR FECHA
#
# NOTA: si tus fechas vienen como MES/DÍA/AÑO (10/2/2026 = 2 de
# octubre), mueve los formatos "%m/%d/%Y" ANTES de "%d/%m/%Y".
# ============================================================

def convertir_fecha(valor):
    valor = limpiar_valor(valor)

    if valor is None or _es_vacio_fecha(valor):
        return None

    if isinstance(valor, datetime):
        return valor.date()

    if isinstance(valor, date):
        return valor

    if isinstance(valor, (int, float, Decimal)):
        try:
            n = float(valor)
            if 1 <= n <= 100000:
                f = pd.to_datetime(n, unit="D", origin="1899-12-30", errors="coerce")
                if not pd.isna(f):
                    return f.date()
        except Exception:
            pass

    texto = re.sub(r"\s+", " ", str(valor).strip())

    if re.fullmatch(r"\d{8}", texto):
        for f in ("%Y%m%d", "%d%m%Y"):
            try:
                return datetime.strptime(texto, f).date()
            except ValueError:
                pass

    formatos = [
        "%Y-%m-%d", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M",
        "%d/%m/%Y", "%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M",
        "%m/%d/%Y", "%m/%d/%Y %H:%M:%S", "%m/%d/%Y %H:%M",
        "%m/%d/%Y %I:%M:%S %p", "%d/%m/%Y %I:%M:%S %p",
        "%d-%m-%Y", "%d-%m-%Y %H:%M:%S",
        "%m-%d-%Y", "%m-%d-%Y %H:%M:%S",
        "%Y/%m/%d", "%Y/%m/%d %H:%M:%S",
        "%d.%m.%Y", "%d.%m.%Y %H:%M:%S",
        "%d/%m/%y", "%m/%d/%y", "%d-%m-%y",
        "%d %B %Y", "%d %b %Y",
        "%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M:%S.%f",
    ]

    for f in formatos:
        try:
            return datetime.strptime(texto, f).date()
        except (ValueError, TypeError):
            pass

    for dayfirst in (False, True):
        try:
            r = pd.to_datetime(texto, errors="coerce", dayfirst=dayfirst)
            if not pd.isna(r):
                return r.to_pydatetime().date()
        except Exception:
            pass

    return None


# ============================================================
# CONVERTIR TIMESTAMP
# ============================================================

def convertir_timestamp(valor):
    valor = limpiar_valor(valor)

    if valor is None or _es_vacio_fecha(valor):
        return None

    if isinstance(valor, datetime):
        return valor.replace(tzinfo=None)

    if isinstance(valor, date):
        return datetime.combine(valor, dt_time.min)

    if isinstance(valor, (int, float, Decimal)):
        try:
            n = float(valor)
            if 1 <= n <= 100000:
                r = pd.to_datetime(n, unit="D", origin="1899-12-30", errors="coerce")
                if not pd.isna(r):
                    return r.to_pydatetime()
        except Exception:
            pass

    texto = re.sub(r"\s+", " ", str(valor).strip())

    formatos = [
        "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d %H:%M:%S.%f",
        "%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M", "%d/%m/%Y %H:%M:%S.%f",
        "%m/%d/%Y %H:%M:%S", "%m/%d/%Y %H:%M", "%m/%d/%Y %H:%M:%S.%f",
        "%d-%m-%Y %H:%M:%S", "%d-%m-%Y %H:%M",
        "%m-%d-%Y %H:%M:%S", "%m-%d-%Y %H:%M",
        "%Y/%m/%d %H:%M:%S", "%Y/%m/%d %H:%M",
        "%d.%m.%Y %H:%M:%S", "%d.%m.%Y %H:%M",
        "%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M:%S.%f", "%Y-%m-%dT%H:%M",
        "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%S.%f%z",
        "%d/%m/%Y %I:%M:%S %p", "%d/%m/%Y %I:%M %p",
        "%m/%d/%Y %I:%M:%S %p", "%m/%d/%Y %I:%M %p",
        "%Y-%m-%d %I:%M:%S %p", "%Y-%m-%d %I:%M %p",
    ]

    for f in formatos:
        try:
            return datetime.strptime(texto, f).replace(tzinfo=None)
        except (ValueError, TypeError):
            pass

    for dayfirst in (False, True):
        try:
            r = pd.to_datetime(texto, errors="coerce", dayfirst=dayfirst)
            if not pd.isna(r):
                return r.to_pydatetime().replace(tzinfo=None)
        except Exception:
            pass

    return None


# ============================================================
# BUSCAR TABLA
# ============================================================

def _buscar_tabla(cursor):
    cursor.execute(
        """
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND lower(replace(table_name, '_', ' ')) = %s
        LIMIT 1
        """,
        (NOMBRE_TABLA,),
    )
    fila = cursor.fetchone()
    return fila[0] if fila else None


# ============================================================
# NORMALIZAR NÚMERO
# ============================================================

def _normalizar_numero(texto):
    texto = str(texto).strip()

    if "," in texto and "." in texto:
        if texto.rfind(",") > texto.rfind("."):
            texto = texto.replace(".", "").replace(",", ".")
        else:
            texto = texto.replace(",", "")
    elif "," in texto:
        texto = texto.replace(",", ".")

    return texto


# ============================================================
# CONVERTIR COLUMNA
# ============================================================

def _convertir_columna(serie, tipo_postgres, maxlen, nombre_columna):

    resultado = []
    fallidas = 0
    tipo = str(tipo_postgres).lower().strip()

    es_fecha_hora = (
        tipo == "date"
        or tipo.startswith("time")
        or "timestamp" in tipo
    )

    for valor_original in serie:

        valor = limpiar_valor(valor_original)

        if valor is None:
            resultado.append(None)
            continue

        try:
            if tipo == "date":
                convertido = convertir_fecha(valor)

            elif tipo.startswith("time") and "timestamp" not in tipo:
                convertido = convertir_hora(valor)

            elif "timestamp" in tipo:
                convertido = convertir_timestamp(valor)

            elif tipo in ("smallint", "integer", "bigint"):
                numero = Decimal(_normalizar_numero(valor))
                if numero != numero.to_integral_value():
                    raise ValueError(f"Valor no entero: {valor}")
                convertido = int(numero)

            elif "numeric" in tipo or "decimal" in tipo:
                convertido = Decimal(_normalizar_numero(valor))

            elif tipo in ("real", "double precision"):
                convertido = float(_normalizar_numero(valor))

            elif tipo == "boolean":
                t = str(valor).strip().lower()
                if t in ("true", "t", "1", "si", "sí", "yes", "verdadero", "y"):
                    convertido = True
                elif t in ("false", "f", "0", "no", "n", "falso"):
                    convertido = False
                else:
                    raise ValueError(f"Boolean no reconocido: {valor}")

            else:
                convertido = valor

            # Cuenta como fallo solo si NO era un "sin dato" conocido
            if (
                es_fecha_hora
                and convertido is None
                and not _es_vacio_fecha(valor)
            ):
                fallidas += 1
                if fallidas <= 3:
                    print(
                        f"[DEBUG] {nombre_columna} ({tipo_postgres}) "
                        f"no se pudo convertir: {valor!r}"
                    )

            resultado.append(convertido)

        except Exception as e:
            fallidas += 1
            if fallidas <= 3:
                print(
                    f"[DEBUG] {nombre_columna} ({tipo_postgres}): "
                    f"{valor!r} -> {type(e).__name__}: {e}"
                )
            resultado.append(None)

    if fallidas > 0:
        print(
            f"[WARN] Columna {nombre_columna} ({tipo_postgres}): "
            f"{fallidas} valores no pudieron convertirse."
        )
    else:
        print(
            f"[OK] Columna {nombre_columna} ({tipo_postgres}) "
            f"convertida correctamente."
        )

    return pd.Series(resultado, index=serie.index, dtype="object")

# ============================================================
# IMPORTAR DATAFRAME POSTGRESQL aquino eliminar nada
# ============================================================

def importar_dataframe_postgresql(df):

    print()
    print("=" * 60)
    print(" IMPORTACIÓN AUTOMÁTICA A POSTGRESQL")
    print("=" * 60)

    conexion = None
    cursor = None

    try:

        # ----------------------------------------------------
        # COPIA DEL DATAFRAME
        # ----------------------------------------------------

        df = df.copy()

        # ----------------------------------------------------
        # LIMPIAR NOMBRES DE COLUMNAS
        # ----------------------------------------------------

        df.columns = [

            str(c)
            .replace(
                "\ufeff",
                ""
            )
            .replace(
                "\r",
                ""
            )
            .replace(
                "\n",
                ""
            )
            .strip()

            for c in df.columns
        ]

        # Eliminar columnas duplicadas
        df = df.loc[
            :,
            ~df.columns.duplicated()
        ]

        total = len(df)

        # ----------------------------------------------------
        # LIMPIAR VALORES NUL
        # ----------------------------------------------------

        for columna in df.columns:

            df[columna] = df[
                columna
            ].map(
                limpiar_valor
            )

        # ----------------------------------------------------
        # CONEXIÓN
        # ----------------------------------------------------

        conexion = conectar_bd()

        cursor = conexion.cursor()

        print(
            "[OK] Conexión PostgreSQL establecida."
        )

        # ----------------------------------------------------
        # BUSCAR TABLA
        # ----------------------------------------------------

        nombre_tabla = _buscar_tabla(
            cursor
        )

        if not nombre_tabla:

            raise ValueError(
                "No existe la tabla "
                "'INFORMACION DEL PORTAL'. "
                'Créala con: CREATE TABLE '
                '"INFORMACION DEL PORTAL" (...)'
            )

        print(
            f"[OK] Tabla destino: "
            f"{nombre_tabla!r}"
        )

        tabla = sql.Identifier(
            nombre_tabla
        )

        # ----------------------------------------------------
        # OBTENER COLUMNAS DE BD
        # ----------------------------------------------------

        cursor.execute(
            """
            SELECT
                column_name,
                data_type,
                character_maximum_length
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = %s
            ORDER BY ordinal_position
            """,
            (
                nombre_tabla,
            ),
        )

        cols_bd = {

            nombre.lower():
                (
                    nombre,
                    tipo,
                    longitud
                )

            for nombre, tipo, longitud
            in cursor.fetchall()
        }

        # ----------------------------------------------------
        # COLUMNAS OBLIGATORIAS
        # ----------------------------------------------------

        for obligatoria in (
            "id_queja",
            "fecha",
            "hora",
            "id_cope",
            "folio"
        ):

            if obligatoria not in cols_bd:

                raise ValueError(
                    f"La tabla no tiene "
                    f"la columna "
                    f"'{obligatoria}'."
                )

        col_pk = cols_bd[
            "id_queja"
        ][0]

        col_fecha = cols_bd[
            "fecha"
        ][0]

        col_hora = cols_bd[
            "hora"
        ][0]

        col_cope = cols_bd[
            "id_cope"
        ][0]

        # ----------------------------------------------------
        # COLUMNAS DEL ARCHIVO
        # ----------------------------------------------------

        pares = []

        for col in df.columns:

            clave = col.lower()

            if (
                clave in cols_bd
                and clave not in COLUMNAS_PROPIAS
            ):

                pares.append(
                    (
                        col,
                        *cols_bd[clave]
                    )
                )

        # ----------------------------------------------------
        # VALIDAR FOLIO
        # ----------------------------------------------------

        if not any(
            p[1].lower() == "folio"
            for p in pares
        ):

            raise ValueError(
                "El archivo no contiene "
                "la columna FOLIO."
            )

        ignoradas = [

            c

            for c in df.columns

            if c.lower()
            not in cols_bd
        ]

        print(
            f"[OK] Columnas que se "
            f"importarán: {len(pares)}"
        )

        if ignoradas:

            print(
                "[INFO] Columnas del archivo "
                "sin equivalente en la tabla:"
            )

            print(
                ignoradas
            )

        # ----------------------------------------------------
        # CONVERTIR COLUMNAS
        # ----------------------------------------------------

        valores_col = []

        for (
            col,
            real,
            tipo,
            maxlen
        ) in pares:

            valores = _convertir_columna(

                df[col],

                tipo,

                maxlen,

                real
            )

            valores_col.append(
                valores
            )

        reales = [

            p[1]

            for p in pares
        ]

        idx_folio = next(

            i

            for i, p in enumerate(
                pares
            )

            if p[1].lower()
            == "folio"
        )

        # ----------------------------------------------------
        # CATÁLOGO COPE
        # ----------------------------------------------------

        cursor.execute(
            """
            SELECT id_cope, nombre
            FROM cope
            ORDER BY id_cope
            """
        )

        mapa_cope = {

            str(nombre)
            .strip()
            .upper():

            int(id_cope)

            for id_cope, nombre
            in cursor.fetchall()

            if nombre is not None
        }

        print(
            f"[OK] Registros COPE cargados: "
            f"{len(mapa_cope)}"
        )

        # ----------------------------------------------------
        # CATDESCCOPE
        # ----------------------------------------------------

        col_desc = next(

            (
                c

                for c in df.columns

                if c.lower()
                == "catdesccope"
            ),

            None
        )

        if col_desc:

            desc_cope = [

                limpiar_valor(
                    valor
                )

                for valor
                in df[col_desc]
            ]

        else:

            desc_cope = [
                None
            ] * total

        cache_cope = {}

        # ----------------------------------------------------
        # OBTENER ID COPE
        # ----------------------------------------------------

        def id_cope_de(texto):

            texto = limpiar_valor(
                texto
            )

            if texto is None:

                return None

            clave = str(
                texto
            ).strip().upper()

            if not clave:

                return None

            if clave in cache_cope:

                return cache_cope[
                    clave
                ]

            resultado = mapa_cope.get(
                clave
            )

            if resultado is None:

                for nombre, idc in mapa_cope.items():

                    if (
                        nombre
                        and
                        (
                            nombre in clave
                            or clave in nombre
                        )
                    ):

                        resultado = idc

                        break

            cache_cope[
                clave
            ] = resultado

            return resultado

        # ----------------------------------------------------
        # FOLIOS EXISTENTES
        # ----------------------------------------------------

        cursor.execute(

            sql.SQL(
                """
                SELECT {f}, {pk}
                FROM {t}
                ORDER BY {pk}
                """
            ).format(

                f=sql.Identifier(
                    cols_bd["folio"][0]
                ),

                pk=sql.Identifier(
                    col_pk
                ),

                t=tabla
            )
        )

        existentes = {}

        for folio_bd, id_bd in cursor.fetchall():

            if folio_bd is None:

                continue

            clave = str(
                folio_bd
            ).strip()

            existentes.setdefault(
                clave,
                id_bd
            )

        print(
            f"[OK] Folios ya existentes "
            f"en la tabla: "
            f"{len(existentes)}"
        )

        # ----------------------------------------------------
        # SENTENCIA UPDATE
        # ----------------------------------------------------

        sets = [

            sql.SQL(
                "{} = %s"
            ).format(
                sql.Identifier(
                    columna
                )
            )

            for columna in reales
        ]

        sets.append(

            sql.SQL(
                "{} = %s"
            ).format(
                sql.Identifier(
                    col_fecha
                )
            )
        )

        sets.append(

            sql.SQL(
                "{} = %s"
            ).format(
                sql.Identifier(
                    col_hora
                )
            )
        )

        sets.append(

            sql.SQL(
                "{c} = COALESCE(%s, {c})"
            ).format(
                c=sql.Identifier(
                    col_cope
                )
            )
        )

        q_upd = sql.SQL(
            """
            UPDATE {t}
            SET {s}
            WHERE {pk} = %s
            """
        ).format(

            t=tabla,

            s=sql.SQL(
                ", "
            ).join(
                sets
            ),

            pk=sql.Identifier(
                col_pk
            )
        )

        # ----------------------------------------------------
        # SENTENCIA INSERT
        # ----------------------------------------------------

        cols_ins = (

            reales

            + [
                col_fecha,
                col_hora,
                col_cope
            ]
        )

        q_ins = sql.SQL(
            """
            INSERT INTO {t}
            ({c})
            VALUES ({p})
            RETURNING {pk}
            """
        ).format(

            t=tabla,

            c=sql.SQL(
                ", "
            ).join(
                sql.Identifier(c)
                for c in cols_ins
            ),

            p=sql.SQL(
                ", "
            ).join(
                sql.Placeholder()
                for _ in cols_ins
            ),

            pk=sql.Identifier(
                col_pk
            )
        )

        # ----------------------------------------------------
        # FECHA Y HORA DE IMPORTACIÓN
        # ----------------------------------------------------

        ahora_importacion = datetime.now()

        fecha_imp = (
            ahora_importacion.date()
        )

        hora_imp = (
            ahora_importacion.time()
            .replace(
                microsecond=0
            )
        )

        # ----------------------------------------------------
        # CONTADORES
        # ----------------------------------------------------

        insertados = 0
        actualizados = 0
        sin_cope = 0
        sin_folio = 0
        errores = 0

        primer_error = None

        # ----------------------------------------------------
        # PROCESAR FILAS
        # ----------------------------------------------------

        for i in range(total):

            fila = [

                valores[i]

                for valores
                in valores_col
            ]

            # ------------------------------------------------
            # FOLIO
            # ------------------------------------------------

            folio = fila[
                idx_folio
            ]

            folio = limpiar_valor(
                folio
            )

            if folio is None:

                sin_folio += 1

                continue

            if isinstance(
                folio,
                str
            ):

                folio_comparacion = (
                    folio.strip()
                )

            else:

                folio_comparacion = str(
                    folio
                ).strip()

            if not folio_comparacion:

                sin_folio += 1

                continue

            # ------------------------------------------------
            # COPE
            # ------------------------------------------------

            id_cope = id_cope_de(
                desc_cope[i]
            )

            if id_cope is None:

                sin_cope += 1

                if sin_cope <= 10:

                    print(
                        f"[WARN] FOLIO "
                        f"{folio_comparacion}: "
                        f"sin id_cope "
                        f"(catDescCope="
                        f"{desc_cope[i]!r})"
                    )

            # ------------------------------------------------
            # SAVEPOINT
            # ------------------------------------------------

            cursor.execute(
                "SAVEPOINT sp_fila"
            )

            try:

                id_existente = (
                    existentes.get(
                        folio_comparacion
                    )
                )

                # ============================================
                # ACTUALIZAR
                # ============================================

                if id_existente is not None:

                    cursor.execute(

                        q_upd,

                        fila
                        + [
                            fecha_imp,
                            hora_imp,
                            id_cope,
                            id_existente
                        ]
                    )

                    actualizados += 1

                # ============================================
                # INSERTAR
                # ============================================

                else:

                    cursor.execute(

                        q_ins,

                        fila
                        + [
                            fecha_imp,
                            hora_imp,
                            id_cope
                        ]
                    )

                    nuevo_id = (
                        cursor.fetchone()[0]
                    )

                    existentes[
                        folio_comparacion
                    ] = nuevo_id

                    insertados += 1

                cursor.execute(
                    "RELEASE SAVEPOINT sp_fila"
                )

            except Exception as e:

                cursor.execute(
                    "ROLLBACK TO SAVEPOINT sp_fila"
                )

                errores += 1

                if primer_error is None:

                    primer_error = (
                        f"FOLIO "
                        f"{folio_comparacion}: "
                        f"{e}"
                    )

                if errores <= 10:

                    print(
                        f"[ERROR FILA] "
                        f"FOLIO "
                        f"{folio_comparacion}: "
                        f"{str(e).strip()}"
                    )

        # ----------------------------------------------------
        # NINGUNA FILA IMPORTADA
        # ----------------------------------------------------

        if (
            insertados
            + actualizados
            == 0
            and errores > 0
        ):

            raise ValueError(

                "Ninguna fila pudo "
                "importarse. "
                f"Primer error: "
                f"{primer_error}"
            )

        # ----------------------------------------------------
        # COMMIT
        # ----------------------------------------------------

        conexion.commit()

        print()
        print("=" * 60)
        print(
            " IMPORTACIÓN TERMINADA"
        )
        print("=" * 60)

        print(
            f"[OK] Nuevos registros:       "
            f"{insertados}"
        )

        print(
            f"[OK] Registros actualizados: "
            f"{actualizados}"
        )

        print(
            f"[WARN] Sin COPE:             "
            f"{sin_cope}"
        )

        print(
            f"[WARN] Sin FOLIO:            "
            f"{sin_folio}"
        )

        print(
            f"[WARN] Filas con error:      "
            f"{errores}"
        )

        print("=" * 60)

        return {

            "ok": True,

            "insertados":
                insertados,

            "actualizados":
                actualizados,

            "sin_cope":
                sin_cope,

            "sin_folio":
                sin_folio,

            "errores":
                errores,

            "total":
                insertados
                + actualizados,
        }

    except Exception as e:

        if conexion:

            try:

                conexion.rollback()

                print(
                    "[INFO] Se realizó "
                    "rollback de la transacción."
                )

            except Exception:

                pass

        print()
        print("=" * 60)
        print(
            " ERROR EN IMPORTACIÓN POSTGRESQL"
        )
        print("=" * 60)

        print(
            repr(e)
        )

        print("=" * 60)

        return {

            "ok": False,

            "insertados": 0,

            "actualizados": 0,

            "sin_cope": 0,

            "sin_folio": 0,

            "errores": 0,

            "total": 0,

            "error":
                str(e),
        }

    finally:

        if cursor:

            try:

                cursor.close()

            except Exception:

                pass

        if conexion:

            try:

                conexion.close()

            except Exception:

                pass


# ============================================================
# REGISTRAR HISTORIAL
# ============================================================

def registrar_historial_en_flask(
    archivo,
    cantidad_registros,
    estado_descarga="Completada",
    observaciones="",
):

    try:

        tamano_bytes = 0

        try:

            tamano_bytes = os.path.getsize(
                archivo
            )

        except Exception:

            pass

        payload = {

            "archivo":
                os.path.basename(
                    archivo
                ),

            "cantidad_registros":
                int(cantidad_registros),

            "origen":
                "Selenium / Portal Telmex",

            "estado":
                estado_descarga,

            "observaciones":
                observaciones,

            "tamano_bytes":
                int(tamano_bytes),
        }

        print(
            "\n[INFO] Registrando descarga "
            "en Flask..."
        )

        respuesta = requests.post(
            API_HISTORIAL,
            json=payload,
            timeout=15
        )

        if respuesta.ok:

            print(
                "[OK] Descarga registrada "
                "en PostgreSQL."
            )

            return True

        print(
            "[ERROR] Flask respondió:"
        )

        print(
            respuesta.status_code
        )

        print(
            respuesta.text
        )

    except requests.RequestException as e:

        print(
            "[ERROR] No se pudo conectar "
            "con Flask:"
        )

        print(e)

    except Exception as e:

        print(
            "[ERROR] Error registrando "
            "historial:"
        )

        print(e)

    return False


# ============================================================
# DIAGNÓSTICO
# ============================================================

def guardar_diagnostico(
    driver,
    nombre="diagnostico"
):

    timestamp = datetime.now().strftime(
        "%Y%m%d_%H%M%S"
    )

    nombre_base = (
        f"{nombre}_{timestamp}"
    )

    ruta_html = os.path.join(
        BASE_DIR,
        nombre_base + ".html"
    )

    ruta_png = os.path.join(
        BASE_DIR,
        nombre_base + ".png"
    )

    try:

        with open(
            ruta_html,
            "w",
            encoding="utf-8"
        ) as archivo:

            archivo.write(
                driver.page_source
            )

        print(
            f"[DIAGNOSTICO] HTML: "
            f"{ruta_html}"
        )

    except Exception as e:

        print(
            "[WARN] No se pudo guardar HTML:"
        )

        print(e)

    try:

        driver.save_screenshot(
            ruta_png
        )

        print(
            f"[DIAGNOSTICO] PNG: "
            f"{ruta_png}"
        )

    except Exception as e:

        print(
            "[WARN] No se pudo guardar captura:"
        )

        print(e)
def hacer_login(driver):
    """Abre el portal con el acceso ya disponible en el equipo.

    El usuario confirmó que el portal abre directamente; por eso esta
    función NO solicita ni introduce usuario/contraseña del portal.
    """
    print()
    print("=" * 40)
    print(" VALIDANDO ACCESO AL PORTAL TELMEX")
    print("=" * 40)

    try:
        WebDriverWait(driver, 45).until(
            lambda d: d.execute_script(
                "return document.readyState"
            ) in ("interactive", "complete")
        )
        time.sleep(2)

        url_actual = (driver.current_url or "").lower()
        titulo = (driver.title or "").strip()

        if not url_actual or "dashboard.asp" not in url_actual:
            print(
                "[AVISO] El portal redirigió a otra página. "
                f"URL actual: {driver.current_url}"
            )
            guardar_diagnostico(driver, "acceso_portal_redireccion")
            return False

        print("[OK] Portal Telmex abierto directamente.")
        if titulo:
            print(f"[INFO] Título: {titulo}")
        print(f"[INFO] URL: {driver.current_url}")
        return True

    except Exception as e:
        print(f"[ERROR] No se pudo validar el acceso al portal: {e}")
        guardar_diagnostico(driver, "error_acceso_portal")
        return False

def revisar_portal(
    driver,
    estado,
    forzar=False
):

    print()
    print("=" * 40)

    print(
        f" REVISIÓN: {ahora()}"
    )

    print("=" * 40)

    estado["ultima_revision"] = time.time()

    try:

        driver.switch_to.default_content()
        if (
            not driver.current_url
            or "SabanaQuejas.asp"
            not in driver.current_url
        ):
            if not abrir_quejas(
                driver
            ):
                print(
                    "[ERROR] No se pudo abrir "
                    "el menú Quejas."
                )
                return False
            time.sleep(1)
            if not abrir_sabana_quejas(
                driver
            ):
                print(
                    "[ERROR] No se pudo abrir "
                    "SabanaQuejas."
                )
                return False
        else:
            print(
                "[OK] Ya estamos en "
                "SabanaQuejas.asp"
            )
        time.sleep(2)
        _filtrar_buscador(
            driver
        )
        time.sleep(1)
        fila = buscar_fila_morelos(
            driver
        )
        if not fila:
            print(
                f"[ERROR] No se encontró "
                f"'{BUSCAR}'."
            )
            guardar_diagnostico(
                driver,
                "morelos_no_encontrado"
            )
            return False
        print(
            f"[OK] Se encontró "
            f"'{BUSCAR}'."
        )
        try:
            texto = (
                fila.text
                or ""
            ).strip()
        except Exception:
            texto = ""
        print(
            "\n[INFO] Contenido encontrado:"
        )
        print(
            texto[:1000]
        )
        firma = leer_firma(
            driver,
            fila
        )
        print(
            "\n[INFO] Firma actual:"
        )
        print(
            firma[:500]
        )
        primera_vez = (
            estado["firma"] is None
        )
        cambio = (
            estado["firma"] != firma
        )
        ahora_timestamp = time.time()
        descarga_hora = (
            ahora_timestamp
            - estado["ultima_descarga"]
            >= FORZAR_DESCARGA_CADA
        )
        debe_descargar = (
            primera_vez
            or cambio
            or descarga_hora
            or forzar
        )
        print(
            "[INFO] Primera vez:",
            primera_vez
        )
        print(
            "[INFO] Cambio detectado:",
            cambio
        )
        print(
            "[INFO] Descarga horaria:",
            descarga_hora
        )
        print(
            "[INFO] Forzada:",
            forzar
        )
        if not debe_descargar:
            print(
                "[INFO] No hay cambios "
                "que requieran descarga."
            )
            return True
        print(
            "[INFO] Se realizará "
            "una nueva descarga."
        )
        antes = snapshot_descargas()
        if not hacer_clic_descarga(
            driver,
            fila
        ):
            print(
                "[ERROR] No se pudo hacer "
                "clic en la descarga."
            )
            guardar_diagnostico(
                driver,
                "error_click_descarga"
            )
            return False
        archivo = esperar_descarga_completa(
            antes,
            timeout=TIMEOUT_DESCARGA
        )
        df = leer_archivo(
            archivo
        )

        print()
        print(
            "[OK] Archivo leído correctamente."
        )
        print(
            f"[OK] Registros encontrados: "
            f"{len(df)}"
        )
        guardar_INFORMACION_DEL_PORTAL(
            df,
            texto
        )
        resultado_bd = (
            importar_dataframe_postgresql(
                df
            )
        )
        if not resultado_bd.get("ok"):
            print()
            print(
                "[ERROR] La descarga se realizó, "
                "pero la importación a PostgreSQL falló."
            )
            registrar_historial_en_flask(
                archivo=archivo,
                cantidad_registros=len(df),
                estado_descarga="Error",
                observaciones=(
                    "La descarga se realizó correctamente, "
                    "pero ocurrió un error al importar "
                    "los registros a PostgreSQL. "
                    f"Error: "
                    f"{resultado_bd.get('error', '')}"
                ),
            )
            return False
        registrar_historial_en_flask(
            archivo=archivo,
            cantidad_registros=len(df),
            estado_descarga="Completada",
            observaciones=(
                f"Descarga automática de "
                f"'{BUSCAR}' desde "
                "SabanaQuejas.asp. "
                f"PostgreSQL: "
                f"{resultado_bd['insertados']} nuevos, "
                f"{resultado_bd['actualizados']} actualizados, "
                f"{resultado_bd['sin_cope']} sin COPE."
            ),
        )
        estado["firma"] = firma
        estado["ultima_descarga"] = (
            time.time()
        )
        estado["ultimo_archivo"] = (
            os.path.basename(
                archivo
            )
        )

        print()
        print("=" * 40)
        print(
            " DESCARGA E IMPORTACIÓN COMPLETADAS"
        )
        print("=" * 40)

        print(
            f"[OK] Nuevos registros: "
            f"{resultado_bd['insertados']}"
        )

        print(
            f"[OK] Registros actualizados: "
            f"{resultado_bd['actualizados']}"
        )

        print(
            f"[OK] Registros sin COPE: "
            f"{resultado_bd['sin_cope']}"
        )

        print("=" * 40)

        return True

    except TimeoutError as e:

        print(
            "[ERROR] Timeout:"
        )

        print(e)

        guardar_diagnostico(
            driver,
            "timeout_descarga"
        )

        return False

    except Exception as e:

        print(
            "[ERROR] Error durante "
            "la revisión:"
        )

        print(
            repr(e)
        )

        guardar_diagnostico(
            driver,
            "error_revision"
        )

        return False
def obtener_id_usuario():

    print(
        " ESPERANDO INICIO DE SESIÓN"
    )
    print(
        "Selenium está esperando que un usuario "
        "inicie sesión en el sistema web."
    )

    print(
        "==============================================\n"
    )

    while not detener.is_set():

        try:

            respuesta = requests.get(
                API_USUARIO_ACTIVO,
                timeout=10
            )

            if respuesta.status_code == 200:

                datos = respuesta.json()

                if (
                    datos.get("ok")
                    and datos.get("activo")
                ):

                    id_usuario = (
                        datos.get("id_usuario")
                    )

                    if id_usuario:

                        print(
                            "\n✓ Usuario detectado."
                        )

                        print(
                            f"✓ ID usuario: "
                            f"{id_usuario}"
                        )

                        print(
                            f"✓ Usuario: "
                            f"{datos.get('usuario')}"
                        )

                        print(
                            f"✓ Nombre: "
                            f"{datos.get('nombre')}"
                        )

                        print(
                            f"✓ Rol: "
                            f"{datos.get('rol')}"
                        )

                        return int(
                            id_usuario
                        )

            else:

                print(
                    "[ESPERANDO] "
                    "No hay usuario activo."
                )

        except requests.exceptions.RequestException:

            print(
                "[ESPERANDO] Flask todavía "
                "no está disponible."
            )

        except Exception as e:

            print(
                f"[ERROR] Usuario activo: {e}"
            )

        time.sleep(5)

    return None
def main():

    print(
        "\n=============================================="
    )
    print(
        "       SISTEMA TELMEX - SELENIUM"
    )
    print(
        "==============================================\n"
    )
    id_usuario = obtener_id_usuario()
    if not id_usuario:
        print(
            "[ERROR] No se obtuvo id_usuario."
        )
        return
    print("✓ Se utilizará el acceso directo al Portal Telmex.")
    driver = crear_driver()
    if not driver:
        print(
            "[ERROR] No se pudo crear Chrome."
        )
        return
    try:
        print(
            "\n[INFO] Abriendo Portal Telmex..."
        )
        driver.get(
            PORTAL_URL
        )
        if not hacer_login(
            driver
        ):
            print(
                "[ERROR] No se pudo iniciar "
                "sesión en Portal Telmex."
            )
            return
        print(
            "✓ Sesión Portal Telmex iniciada."
        )
        revisar_portal(
            driver,
            estado
        )
        while not detener.is_set():
            disparo_manual = (
                evento_manual.wait(
                    timeout=INTERVALO_REVISION
                )
            )
            if disparo_manual:
                evento_manual.clear()
                print(
                    "\n[MANUAL] Actualización "
                    "solicitada desde la API."
                )
            if detener.is_set():
                break
            revisar_portal(
                driver,
                estado,
                forzar=disparo_manual
            )
    except KeyboardInterrupt:
        print(
            "\n[INFO] Selenium detenido."
        )
    except Exception as e:
        print(
            f"\n[ERROR SELENIUM] {e}"
        )
    finally:
        try:
            driver.quit()
        except Exception:
            pass
        print(
            "✓ Chrome cerrado."
        )
if __name__ == "__main__":

    main()