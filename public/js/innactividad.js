(() => {
    "use strict";

    if (window.__inactividadSistema) return;
    window.__inactividadSistema = true;

    const TIEMPO_INACTIVIDAD = 16 * 60 * 1000;  
    const TIEMPO_ADVERTENCIA = 60 * 1000;        
    const INTERVALO_VERIFICACION = 1000;
    const INTERVALO_SERVIDOR = 15000;
    const PAGINA_LOGIN = "/login.html";
    const CLAVE_ACTIVIDAD = "ultimaActividadSistema";

    const esIframe = window.top !== window;
    const fetchOriginal = window.fetch.bind(window);

    let sesionCerrada = false;
    let advertenciaVisible = false;
    let ultimoEnvioServidor = 0;
    let ultimaLocal = Date.now();
    function hayUsuarioActivo() {
        try {
            return Boolean(
                localStorage.getItem("usuarioActivo") ||
                sessionStorage.getItem("usuarioActivo")
            );
        } catch (e) {
            return false;
        }
    }

    if (/login\.html$/i.test(window.location.pathname) || !hayUsuarioActivo()) {
        return;
    }
    function leerUltimaActividad() {
        let guardada = 0;

        try {
            guardada = Number(localStorage.getItem(CLAVE_ACTIVIDAD));
        } catch (e) { /* sin almacenamiento */ }

        return Number.isFinite(guardada)
            ? Math.max(guardada, ultimaLocal)
            : ultimaLocal;
    }

    function guardarActividad(ts) {
        ultimaLocal = ts;

        try {
            localStorage.setItem(CLAVE_ACTIVIDAD, String(ts));
        } catch (e) { /* sin almacenamiento */ }
    }

    function avisarServidor(forzar = false) {
        const ahora = Date.now();

        if (!forzar && ahora - ultimoEnvioServidor < INTERVALO_SERVIDOR) {
            return;
        }

        ultimoEnvioServidor = ahora;

        window.fetch("/api/sesion/actividad", {
            method: "POST",
            credentials: "same-origin"
        }).catch(() => {});
    }

    function registrarActividad() {
        if (sesionCerrada || advertenciaVisible) return;

        const ahora = Date.now();

        // Limita las escrituras (mousemove se dispara muchas veces)
        if (ahora - ultimaLocal < 1000) return;

        guardarActividad(ahora);
        avisarServidor();
    }
    function crearModalInactividad() {
        if (document.getElementById("modalInactividad")) return;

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
            <div style="background:white;width:90%;max-width:430px;padding:30px;border-radius:12px;text-align:center;box-shadow:0 5px 25px rgba(0,0,0,.3);">
                <div style="font-size:45px;margin-bottom:15px;">&#9200;</div>
                <h2 style="color:#003b70;margin-bottom:12px;">Sesión por expirar</h2>
                <p style="color:#555;font-size:15px;line-height:1.5;">
                    Tu sesión está a punto de cerrarse debido a la falta de actividad.
                </p>
                <p style="color:#555;margin-top:15px;">Tiempo restante:</p>
                <div id="contadorInactividad" style="font-size:35px;font-weight:bold;color:#d93025;margin:15px 0;">01:00</div>
                <p style="color:#777;font-size:13px;">¿Deseas continuar trabajando?</p>
                <div style="display:flex;justify-content:center;gap:12px;margin-top:25px;flex-wrap:wrap;">
                    <button type="button" id="btnContinuarSesion" style="background:#0066cc;color:white;border:none;padding:12px 20px;border-radius:6px;cursor:pointer;font-weight:bold;">Continuar sesión</button>
                    <button type="button" id="btnCerrarSesionInactividad" style="background:#e5e5e5;color:#333;border:none;padding:12px 20px;border-radius:6px;cursor:pointer;">Cerrar sesión</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        document
            .getElementById("btnContinuarSesion")
            .addEventListener("click", continuarSesion);

        document
            .getElementById("btnCerrarSesionInactividad")
            .addEventListener("click", () => cerrarSesion("manual"));
    }

    function mostrarAdvertencia(restanteMs) {
        const modal = document.getElementById("modalInactividad");
        if (!modal) return;

        advertenciaVisible = true;
        modal.style.display = "flex";

        const segundos = Math.max(0, Math.ceil(restanteMs / 1000));
        const contador = document.getElementById("contadorInactividad");

        if (contador) {
            const min = Math.floor(segundos / 60);
            const seg = segundos % 60;

            contador.textContent =
                `${String(min).padStart(2, "0")}:${String(seg).padStart(2, "0")}`;
        }
    }

    function ocultarAdvertencia() {
        advertenciaVisible = false;

        const modal = document.getElementById("modalInactividad");
        if (modal) modal.style.display = "none";
    }

    function continuarSesion() {
        ocultarAdvertencia();
        guardarActividad(Date.now());
        avisarServidor(true);
    }
    async function cerrarSesion(motivo) {
        if (sesionCerrada) return;
        sesionCerrada = true;

        ocultarAdvertencia();

        try {
            await fetchOriginal("/api/logout", {
                method: "POST",
                credentials: "same-origin"
            });
        } catch (error) {
            console.error("Error al cerrar sesión en el servidor:", error);
        }

        try {
            localStorage.removeItem("usuarioActivo");
            localStorage.removeItem(CLAVE_ACTIVIDAD);
            sessionStorage.clear();
        } catch (e) { /* sin almacenamiento */ }

        const ventana = window.top || window;

        if (motivo === "inactividad") {
            ventana.alert("Tu sesión se ha cerrado automáticamente por inactividad.");
        } else if (motivo === "expirada") {
            ventana.alert("Tu sesión ha expirado. Inicia sesión nuevamente.");
        }

        ventana.location.href = PAGINA_LOGIN;
    }
    window.fetch = async function (...args) {
        const respuesta = await fetchOriginal(...args);

        try {
            if (
                respuesta.status === 401 &&
                respuesta.headers.get("X-Sesion-Invalida") === "1" &&
                !sesionCerrada
            ) {
                const peticion = args[0];
                const url = typeof peticion === "string"
                    ? peticion
                    : (peticion && peticion.url) || "";

                if (!url.includes("/api/login") && !url.includes("/api/logout")) {
                    cerrarSesion("expirada");
                }
            }
        } catch (e) { /* no interrumpir la petición original */ }

        return respuesta;
    };
    function verificar() {
        if (sesionCerrada) return;

        const transcurrido = Date.now() - leerUltimaActividad();
        const restante = TIEMPO_INACTIVIDAD - transcurrido;

        if (restante <= 0) {
            cerrarSesion("inactividad");
        } else if (restante <= TIEMPO_ADVERTENCIA) {
            mostrarAdvertencia(restante);
        } else if (advertenciaVisible) {
            // Hubo actividad en otra pestaña o ventana
            ocultarAdvertencia();
        }
    }
    function iniciar() {
        // Cargar una página cuenta como actividad
        guardarActividad(Date.now());
        avisarServidor(true);

        [
            "mousemove", "mousedown", "keydown",
            "scroll", "wheel", "touchstart", "click"
        ].forEach(evento => {
            document.addEventListener(evento, registrarActividad, {
                passive: true,
                capture: true
            });
        });
        window.addEventListener("storage", evento => {
            if (evento.key === "usuarioActivo" && !evento.newValue && !sesionCerrada) {
                sesionCerrada = true;
                (window.top || window).location.href = PAGINA_LOGIN;
            }
        });
        if (esIframe) return;

        crearModalInactividad();

        setInterval(verificar, INTERVALO_VERIFICACION);

        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) verificar();
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", iniciar);
    } else {
        iniciar();
    }
})();
