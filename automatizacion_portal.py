from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from webdriver_manager.chrome import ChromeDriverManager
import time

def ejecutar_automatizacion_oculta():
    options = Options()
    options.add_argument("--headless=new")  
    options.add_argument("--window-size=1920,1080")
    options.add_argument("--disable-gpu") 
    options.add_argument("--no-sandbox") 
    options.add_argument("--disable-dev-shm-usage")  
    options.add_argument("--disable-blink-features=AutomationControlled")
    print("Iniciando navegador en segundo plano...")
    service = Service(ChromeDriverManager().install())
    driver = webdriver.Chrome(service=service, options=options)
    try:
        print("Entrando a la página...")
        driver.get("https://www.google.com")
        time.sleep(2)
        
        print(f"Título de la página actual: {driver.title}")
    except Exception as e:
        print(f"Ocurrió un error durante la ejecución: {e}")
    finally:
        print("Cerrando navegador...")
        driver.quit()
def main():
    print("Ejecutando Selenium...")
if __name__ == "__main__": main()