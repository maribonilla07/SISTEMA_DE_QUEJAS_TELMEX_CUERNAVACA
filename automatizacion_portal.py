import os
import json
import time
import threading
import traceback
import urllib.request
import urllib.error
from datetime import datetime

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass
BASE_URL = os.getenv("BASE_URL", "http://127.0.0.1:5000").rstrip("/")
DOWNLOAD_DIR = os.path.abspath(
    os.path.expanduser(os.getenv("DOWNLOAD_DIR", "~/descargas_quejas"))
)
os.makedirs(DOWNLOAD_DIR, exist_ok=True)

# URL de login del portal Telmex (OBLIGATORIA, ponla en el .env).
PORTAL_URL = os.getenv("https://reportesplanta.intranet.telmex.com/", "").strip()

# Selectores del formulario de login (ajústalos al portal real).
SEL_USUARIO = os.getenv(
    "PORTAL_SEL_USUARIO",
    "input[type='text'], input[type='email'], input[name*='user' i]"
)
SEL_PASSWORD = os.getenv("PORTAL_SEL_PASSWORD", "input[type='password']")
SEL_ENTRAR = os.getenv(
    "PORTAL_SEL_ENTRAR",
    "button[type='submit'], input[type='submit']"
)

# Qué descargar, separado por "|". Cada elemento puede ser:
#   - una URL directa (http...), o
#   - un XPath de un botón/enlace al que hay que dar clic.
# Ejemplo en .env:
#   PORTAL_DESCARGAS=//a[contains(.,'Exportar')]|https://portal/reporte.xlsx
DESCARGAS = [
    d.strip()
    for d in os.getenv("PORTAL_DESCARGAS", "").split("|")
    if d.strip()
]

INTERVALO_SEG = int(os.getenv("SELENIUM_INTERVALO", "900"))
TIMEOUT_DESCARGA = int(os.getenv("SELENIUM_TIMEOUT_DESCARGA", "180"))
HEADLESS = os.getenv("SELENIUM_HEADLESS", "1") != "0"

EXT_TEMPORALES = (".crdownload", ".part", ".tmp", ".download")

# ============================================================
# ESTADO COMPARTIDO CON app.py
# ============================================================

CRED = {"usuario": None, "password": None}
evento_manual = threading.Event()


def log(mensaje):
    print(f"[SELENIUM {datetime.now():%H:%M:%S}] {mensaje}", flush=True)


# ============================================================
# COMUNICACIÓN CON FLASK
# ============================================================

def _http_json(url, metodo="GET", cuerpo=None, timeout=20):
    datos = json.dumps(cuerpo).encode("utf-8") if cuerpo is not None else None
    req = urllib.request.Request(
        url,
        data=datos,
        method=metodo,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def obtener_credenciales():
    """Usa CRED si ya está cargado; si no, las pide a Flask (solo local)."""

    if CRED.get("usuario") and CRED.get("password"):
        return True

    try:
        activo = _http_json(f"{BASE_URL}/api/selenium/usuario-activo")
        id_usuario = activo.get("id_usuario")

        if not id_usuario:
            log("No hay usuario con sesión iniciada en el sistema.")
            return False

        cred = _http_json(
            f"{BASE_URL}/api/selenium/credenciales-portal/{id_usuario}"
        )

        CRED["usuario"] = cred.get("usuario_portal")
        CRED["password"] = cred.get("password_portal")

        return bool(CRED["usuario"] and CRED["password"])

    except urllib.error.HTTPError as e:
        log(f"Flask respondió HTTP {e.code} al pedir credenciales.")
    except Exception as e:
        log(f"No se pudieron obtener las credenciales: {e}")

    return False


def registrar_en_historial(archivo, estado="Completada", observaciones=""):
    try:
        _http_json(
            f"{BASE_URL}/api/historial-descargas",
            "POST",
            {
                "archivo": archivo,
                "origen": "Selenium",
                "estado": estado,
                "observaciones": observaciones,
            },
        )
    except Exception as e:
        log(f"No se pudo registrar {archivo} en el historial: {e}")


# ============================================================
# NAVEGADOR
# ============================================================

def crear_driver():
    options = Options()

    if HEADLESS:
        options.add_argument("--headless=new")

    options.add_argument("--window-size=1920,1080")
    options.add_argument("--disable-gpu")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-blink-features=AutomationControlled")

    # Sin estas preferencias Chrome no guarda el archivo en la carpeta
    # correcta o pregunta dónde guardar (y en headless nunca descarga).
    options.add_experimental_option("prefs", {
        "download.default_directory": DOWNLOAD_DIR,
        "download.prompt_for_download": False,
        "download.directory_upgrade": True,
        "safebrowsing.enabled": True,
        "profile.default_content_settings.popups": 0,
        "profile.default_content_setting_values.automatic_downloads": 1,
    })

    try:
        from webdriver_manager.chrome import ChromeDriverManager
        driver = webdriver.Chrome(
            service=Service(ChromeDriverManager().install()),
            options=options,
        )
    except Exception as e:
        log(f"webdriver_manager falló ({e}); usando Selenium Manager.")
        driver = webdriver.Chrome(options=options)

    # En headless hay que permitir las descargas explícitamente.
    try:
        driver.execute_cdp_cmd("Browser.setDownloadBehavior", {
            "behavior": "allow",
            "downloadPath": DOWNLOAD_DIR,
            "eventsEnabled": True,
        })
    except Exception:
        try:
            driver.execute_cdp_cmd("Page.setDownloadBehavior", {
                "behavior": "allow",
                "downloadPath": DOWNLOAD_DIR,
            })
        except Exception as e:
            log(f"No se pudo habilitar la descarga por CDP: {e}")

    driver.set_page_load_timeout(120)
    return driver


def captura_error(driver, nombre):
    """Guarda una captura para ver qué vio el navegador oculto."""
    try:
        ruta = os.path.join(
            os.path.dirname(os.path.abspath(__file__)),
            f"selenium_{nombre}.png",
        )
        driver.save_screenshot(ruta)
        log(f"Captura guardada en {ruta}")
    except Exception:
        pass


# ============================================================
# LOGIN
# ============================================================

def iniciar_sesion_portal(driver):

    if not PORTAL_URL:
        raise RuntimeError(
            "Falta PORTAL_URL en el .env (URL de login del portal Telmex)."
        )

    log(f"Abriendo {PORTAL_URL}")
    driver.get(PORTAL_URL)

    espera = WebDriverWait(driver, 40)

    campo_usuario = espera.until(
        EC.visibility_of_element_located((By.CSS_SELECTOR, SEL_USUARIO))
    )
    campo_usuario.clear()
    campo_usuario.send_keys(CRED["usuario"])

    campo_password = driver.find_element(By.CSS_SELECTOR, SEL_PASSWORD)
    campo_password.clear()
    campo_password.send_keys(CRED["password"])

    driver.find_element(By.CSS_SELECTOR, SEL_ENTRAR).click()

    # Espera a que desaparezca el campo de contraseña (login correcto).
    try:
        espera.until(
            EC.invisibility_of_element_located(
                (By.CSS_SELECTOR, SEL_PASSWORD)
            )
        )
    except Exception:
        captura_error(driver, "login")
        raise RuntimeError(
            "El login no avanzó: revisa usuario/contraseña del portal "
            "o los selectores PORTAL_SEL_*."
        )

    log("Sesión del portal iniciada.")


# ============================================================
# DESCARGAS
# ============================================================

def _archivos_actuales():
    try:
        return {
            f: os.path.getmtime(os.path.join(DOWNLOAD_DIR, f))
            for f in os.listdir(DOWNLOAD_DIR)
            if os.path.isfile(os.path.join(DOWNLOAD_DIR, f))
        }
    except OSError:
        return {}


def esperar_descarga(antes, timeout=TIMEOUT_DESCARGA):
    """Devuelve el nombre del archivo nuevo ya terminado, o None."""

    limite = time.time() + timeout
    ultimo = None
    tamano_previo = -1
    estable = 0

    while time.time() < limite:
        ahora = _archivos_actuales()

        nuevos = [
            f for f, mt in ahora.items()
            if (f not in antes or mt > antes[f])
            and not f.startswith(".")
        ]

        en_curso = [f for f in nuevos if f.lower().endswith(EXT_TEMPORALES)]
        listos = [f for f in nuevos if f not in en_curso]

        if listos and not en_curso:
            candidato = max(
                listos,
                key=lambda f: os.path.getmtime(
                    os.path.join(DOWNLOAD_DIR, f)
                ),
            )
            tamano = os.path.getsize(os.path.join(DOWNLOAD_DIR, candidato))

            # El tamaño debe mantenerse igual 2 revisiones seguidas.
            if candidato == ultimo and tamano == tamano_previo and tamano > 0:
                estable += 1
                if estable >= 2:
                    return candidato
            else:
                estable = 0

            ultimo = candidato
            tamano_previo = tamano

        time.sleep(1)

    return None


def descargar_elemento(driver, destino):

    antes = _archivos_actuales()

    if destino.lower().startswith(("http://", "https://")):
        log(f"Descargando URL: {destino}")
        try:
            driver.get(destino)
        except Exception:
            # Las descargas directas a veces cortan la carga de la página.
            pass
    else:
        log(f"Clic en: {destino}")
        elemento = WebDriverWait(driver, 40).until(
            EC.element_to_be_clickable((By.XPATH, destino))
        )
        driver.execute_script("arguments[0].click();", elemento)

    archivo = esperar_descarga(antes)

    if archivo:
        log(f"Descarga terminada: {archivo}")
        registrar_en_historial(archivo, "Completada")
    else:
        log(f"No apareció ningún archivo nuevo tras {destino}")
        captura_error(driver, "descarga")
        registrar_en_historial(
            "descarga_fallida.txt".replace(
                ".txt", f"_{datetime.now():%Y%m%d_%H%M%S}.txt"
            ),
            "Error",
            f"No se obtuvo archivo al ejecutar: {destino}",
        )

    return archivo


def ciclo_descarga():

    if not DESCARGAS:
        log(
            "PORTAL_DESCARGAS está vacío: no hay nada que descargar. "
            "Defínelo en el .env (XPaths o URLs separados por '|')."
        )
        return

    if not obtener_credenciales():
        return

    driver = None

    try:
        driver = crear_driver()
        iniciar_sesion_portal(driver)

        for destino in DESCARGAS:
            try:
                descargar_elemento(driver, destino)
            except Exception as e:
                log(f"Error descargando '{destino}': {e}")
                captura_error(driver, "elemento")

    finally:
        if driver:
            try:
                driver.quit()
            except Exception:
                pass
def main():

    log("Automatización iniciada.")
    log(f"Carpeta de descargas: {DOWNLOAD_DIR}")

    while True:
        try:
            ciclo_descarga()
        except Exception as e:
            log(f"Error en el ciclo: {e}")
            traceback.print_exc()

        # Espera el intervalo, o antes si piden "Forzar actualización".
        evento_manual.wait(timeout=INTERVALO_SEG)
        evento_manual.clear()


if __name__ == "__main__":
    main()