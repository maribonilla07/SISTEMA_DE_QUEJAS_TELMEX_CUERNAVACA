/* ============================================================
   SISTEMA TELMEX - CIERRE AUTOMÁTICO POR INACTIVIDAD
   Tiempo: 15 minutos | Advertencia: 1 minuto
   ============================================================ */
(() => {
    "use strict";

    /* ========================================================
       CONFIGURACIÓN
       ================================================================ */
    const TIEMPO_INACTIVIDAD = 15 * 60 * 1000; // 15 minutos en milisegundos
    const TIEMPO_ADVERTENCIA = 60 * 1000;      // 1 minuto en milisegundos
    const INTERVALO_VERIFICACION = 1000;       // Cada 1 segundo
    const INTERVALO_SERVIDOR = 15000;          // Notificar actividad al servidor cada 15s

    let temporizadorAdvertencia = null;
    let temporizadorCierre = null;
    let intervaloCuentaRegresiva = null;
    let ultimaActividad = Date.now();
    let ultimoEnvioServidor = 0;
    let sesionCerrada = false;
    let advertenciaVisible = false;

    /* ========================================================
       CREAR VENTANA DE ADVERTENCIA (MODAL)
       ================================================================ */
    function crearModalInactividad() {
        if (document.getElementById("modalInactividad")) {
            return;
        }

        const modal = document.createElement("div");
        modal.id = "modalInactividad";
        modal.style.cssText = `
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.65);
            display: none;
            justify-content: center;
            align-items: center;
            z-index: 999999;
            font-family: Arial, sans-serif;
        `;

        modal.innerHTML = `
            <div style="
                background: white;
                width: 90%;
                max-width: 430px;
                padding: 30px;
                border-radius: 12px;
                text-align: center;
                box-shadow: 0 5px 25px rgba(0,0,0,.3);
            ">
                <div style="font-size: 45px; margin-bottom: 15px;">
                    &#9200;
                </div>
                <h2 style="color: #003b70; margin-bottom: 12px;">Sesión por expirar</h2>
                <p style="color: #555; font-size: 15px; line-height: 1.5;">
                    Tu sesión está a punto de cerrarse debido a la falta de actividad.
                </p>
                <p style="color: #555; margin-top: 15px;">Tiempo restante:</p>
                <div id="contadorInactividad" style="font-size: 35px; font-weight: bold; color: #d93025; margin: 15px 0;">
                    01:00
                </div>
                <p style="color: #777; font-size: 13px;">¿Deseas continuar trabajando?</p>
                <div style="display: flex; justify-content: center; gap: 12px; margin-top: 25px; flex-wrap: wrap;">
                    <button type="button" id="btnContinuarSesion" style="
                        background: #0066cc;
                        color: white;
                        border: none;
                        padding: 12px 20px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-weight: bold;
                    ">Continuar sesión</button>
                    <button type="button" id="btnCerrarSesionInactividad" style="
                        background: #e5e5e5;
                        color: #333;
                        border: none;
                        padding: 12px 20px;
                        border-radius: 6px;
                        cursor: pointer;
                    ">Cerrar sesión</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        document.getElementById("btnContinuarSesion").addEventListener("click", continuarSesion);
        document.getElementById("btnCerrarSesionInactividad").addEventListener("click", () => {
            cerrarSesion("manual");
        });
    }

    /* ========================================================
       MOSTRAR ADVERTENCIA
       ================================================================ */
    function mostrarAdvertencia() {
        if (sesionCerrada || advertenciaVisible) {
            return;
        }

        advertenciaVisible = true;
        const modal = document.getElementById("modalInactividad");
        if (!modal) return;

        modal.style.display = "flex";

        let segundosRestantes = Math.ceil(TIEMPO_ADVERTENCIA / 1000);
        actualizarContador(segundosRestantes);

        clearInterval(intervaloCuentaRegresiva);
        intervaloCuentaRegresiva = setInterval(() => {
            segundosRestantes--;
            actualizarContador(segundosRestantes);

            if (segundosRestantes <= 0) {
                clearInterval(intervaloCuentaRegresiva);
                cerrarSesion("inactividad");
            }
        }, 1000);
    }

    /* ========================================================
       ACTUALIZAR CONTADOR VISUAL
       ================================================================ */
    function actualizarContador(segundos) {
        const contador = document.getElementById("contadorInactividad");
        if (!contador) return;

        const min = Math.floor(segundos / 60);
        const seg = segundos % 60;
        contador.textContent = `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
    }

    /* ========================================================
       OCULTAR ADVERTENCIA
       ================================================================ */
    function ocultarAdvertencia() {
        advertenciaVisible = false;
        clearInterval(intervaloCuentaRegresiva);
        const modal = document.getElementById("modalInactividad");
        if (modal) {
            modal.style.display = "none";
        }
    }

    /* ========================================================
       CONTINUAR SESIÓN (BOTÓN)
       ================================================================ */
    async function continuarSesion() {
        ocultarAdvertencia();
        ultimaActividad = Date.now();

        try {
            await fetch("/api/sesion/actividad", {
                method: "POST",
                credentials: "same-origin"
            });
        } catch (error) {
            console.error("Error al reportar actividad:", error);
        }
    }

    /* ========================================================
       CERRAR SESIÓN
       ================================================================ */
    async function cerrarSesion(motivo) {
        if (sesionCerrada) return;
        sesionCerrada = true;

        ocultarAdvertencia();

        try {
            await fetch("/api/logout", {
                method: "POST",
                credentials: "same-origin"
            });
        } catch (error) {
            console.error("Error al cerrar sesión en el servidor:", error);
        }

        localStorage.removeItem("usuarioActivo");

        if (motivo === "inactividad") {
            alert("Tu sesión se ha cerrado automáticamente por inactividad.");
        }

        window.location.href = "iniciar_sesion.html";
    }

    /* ========================================================
       REGISTRAR ACTIVIDAD DEL USUARIO
       ================================================================ */
    function registrarActividad() {
        if (sesionCerrada || advertenciaVisible) {
            return;
        }

        const ahora = Date.now();
        ultimaActividad = ahora;

        // Limitar las peticiones al servidor para no saturarlo
        if (ahora - ultimoEnvioServidor > INTERVALO_SERVIDOR) {
            ultimoEnvioServidor = ahora;
            fetch("/api/sesion/actividad", {
                method: "POST",
                credentials: "same-origin"
            }).catch(() => {});
        }
    }

    /* ========================================================
       VERIFICADOR PERIÓDICO DE INACTIVIDAD
       ================================================================ */
    function iniciarVerificador() {
        setInterval(() => {
            if (sesionCerrada) return;

            const ahora = Date.now();
            const tiempoTranscurrido = ahora - ultimaActividad;
            const tiempoLimiteAdvertencia = TIEMPO_INACTIVIDAD - TIEMPO_ADVERTENCIA;

            if (tiempoTranscurrido >= TIEMPO_INACTIVIDAD) {
                cerrarSesion("inactividad");
            } else if (tiempoTranscurrido >= tiempoLimiteAdvertencia) {
                mostrarAdvertencia();
            }
        }, INTERVALO_VERIFICACION);
    }

    /* ========================================================
       INICIALIZAR SISTEMA AL CARGAR LA PÁGINA
       ================================================================ */
    document.addEventListener("DOMContentLoaded", () => {
        crearModalInactividad();
        iniciarVerificador();

        // Eventos que indican actividad del usuario
        const eventos = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "click"];
        eventos.forEach(evento => {
            document.addEventListener(evento, registrarActividad, { passive: true });
        });
    });
})();