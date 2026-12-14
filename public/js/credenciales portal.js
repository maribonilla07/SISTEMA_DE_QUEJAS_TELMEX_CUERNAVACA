/* =========================================================
   CREDENCIALES DEL PORTAL TELMEX
========================================================= */

const API_CREDENCIALES = "/api/credenciales-portal";
const API_USUARIO_ACTIVO = "/api/selenium/usuario-activo";
const API_INICIAR_SELENIUM = "/api/selenium/iniciar";

let usuarioActual = null;
let credencialesGuardadas = false;
let seleniumIniciando = false;


document.addEventListener("DOMContentLoaded", () => {
    iniciarCredencialesPortal();
});

async function iniciarCredencialesPortal() {
    console.log("[PORTAL] Iniciando sistema de credenciales...");
    configurarEventosCredenciales();
    await cargarUsuarioActual();
}

function obtenerElemento(id) {
    return document.getElementById(id);
}

/* Extrae el usuario del portal de cualquier formato de respuesta */
function extraerUsuarioPortal(datos) {
    return datos.credencial?.usuario_portal ||
           datos.usuario_portal ||
           datos.usuario ||
           "";
}


/* =========================================================
   EVENTOS
========================================================= */

function configurarEventosCredenciales() {

    document.addEventListener("click", function (evento) {

        const objetivo = evento.target;
        if (!objetivo) return;

        // Clic en el fondo: solo cierra si ya hay credenciales guardadas
        if (objetivo.id === "modalCredencialesPortal") {
            evento.preventDefault();
            evento.stopPropagation();
            cerrarModalCredenciales();
            return;
        }

        let boton = null;
        if (objetivo instanceof Element) {
            boton = objetivo.closest("button, a, [role='button']");
        }
        if (!boton) return;

        switch (boton.id) {

            case "btnAbrirCredencialesDesdeUsuario":
                evento.preventDefault();
                evento.stopPropagation();
                mostrarCredencialesGuardadas();
                break;

            case "btnAbrirCredencialesPortal":
                evento.preventDefault();
                evento.stopPropagation();
                abrirModalCredenciales();
                break;

            case "btnCerrarCredencialesPortal":
            case "btnCancelarCredencialesPortal":
                evento.preventDefault();
                evento.stopPropagation();
                cerrarModalCredenciales();
                break;

            case "btnEditarCredencialesPortal":
                evento.preventDefault();
                evento.stopPropagation();
                editarCredenciales();
                break;
        }

    }, true);

    const formulario = obtenerElemento("formCredencialesPortal");
    if (formulario) {
        formulario.addEventListener("submit", guardarCredenciales);
    }

    document.addEventListener("keydown", function (evento) {
        if (evento.key === "Escape") {
            cerrarModalCredenciales();
        }
    });
}


/* =========================================================
   USUARIO ACTIVO
========================================================= */

async function cargarUsuarioActual() {

    try {
        const respuesta = await fetch(API_USUARIO_ACTIVO, {
            method: "GET",
            credentials: "same-origin"
        });

        if (!respuesta.ok) {
            throw new Error("No se pudo consultar el usuario activo.");
        }

        const datos = await respuesta.json();
        usuarioActual = datos.usuario_activo || datos;

        console.log("[PORTAL] Usuario activo:", usuarioActual);

        if (!usuarioActual || !usuarioActual.id_usuario) {
            console.warn("[PORTAL] No existe un usuario activo.");
            return;
        }

        actualizarNombreUsuarioMostrado();
        await verificarCredencialesGuardadas();

    } catch (error) {
        console.error("[PORTAL] Error cargando usuario:", error);
    }
}

function actualizarNombreUsuarioMostrado() {

    const elemento = obtenerElemento("nombreUsuario");
    if (!elemento) return;

    elemento.textContent =
        usuarioActual?.nombre ||
        usuarioActual?.usuario ||
        usuarioActual?.nombre_usuario ||
        "Usuario";
}


/* =========================================================
   VERIFICAR CREDENCIALES EN POSTGRESQL
========================================================= */

async function verificarCredencialesGuardadas() {

    if (!usuarioActual?.id_usuario) return;

    try {
        const respuesta = await fetch(
            `${API_CREDENCIALES}/${usuarioActual.id_usuario}`,
            { method: "GET", credentials: "same-origin" }
        );

        if (respuesta.status === 404) {
            credencialesGuardadas = false;
            ocultarPanelCredenciales();
            abrirModalCredenciales();
            mostrarMensaje(
                "Ingresa tus credenciales del portal Telmex para iniciar la automatización.",
                "error"
            );
            return;
        }

        if (!respuesta.ok) {
            throw new Error("No se pudieron consultar las credenciales.");
        }

        const datos = await respuesta.json();
        const usuarioPortal = extraerUsuarioPortal(datos);

        credencialesGuardadas = Boolean(datos.tiene_credenciales || usuarioPortal);

        if (!credencialesGuardadas) {
            ocultarPanelCredenciales();
            abrirModalCredenciales();
            mostrarMensaje(
                "Ingresa tus credenciales del portal Telmex.",
                "error"
            );
            return;
        }

        mostrarPanelCredenciales(usuarioPortal);
        console.log("[PORTAL] Credenciales encontradas en PostgreSQL.");

        // Ya existen: iniciar Selenium automáticamente
        await iniciarSelenium();

    } catch (error) {
        console.error("[PORTAL] Error verificando credenciales:", error);
    }
}


/* =========================================================
   INICIAR SELENIUM
========================================================= */

async function iniciarSelenium() {

    if (!usuarioActual?.id_usuario) {
        console.error("[SELENIUM] No existe un usuario activo.");
        return false;
    }

    if (!credencialesGuardadas) {
        console.warn("[SELENIUM] No existen credenciales guardadas.");
        return false;
    }

    if (seleniumIniciando) {
        console.log("[SELENIUM] Ya existe una solicitud de inicio.");
        return false;
    }

    seleniumIniciando = true;
    console.log("[SELENIUM] Solicitando inicio de automatización...");

    try {
        const respuesta = await fetch(API_INICIAR_SELENIUM, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ id_usuario: usuarioActual.id_usuario })
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw new Error(
                datos.error ||
                datos.mensaje ||
                "No se pudo iniciar Selenium."
            );
        }

        console.log("[SELENIUM] Respuesta del servidor:", datos);

        mostrarMensaje(
            datos.mensaje || "Automatización Selenium iniciada correctamente.",
            "exito"
        );

        return true;

    } catch (error) {
        console.error("[SELENIUM] Error al iniciar:", error);
        mostrarMensaje(
            error.message || "No se pudo iniciar la automatización.",
            "error"
        );
        return false;

    } finally {
        seleniumIniciando = false;
    }
}


/* =========================================================
   MOSTRAR / EDITAR CREDENCIALES GUARDADAS
========================================================= */

async function mostrarCredencialesGuardadas() {

    if (!usuarioActual?.id_usuario) {
        abrirModalCredenciales();
        mostrarMensaje("No hay un usuario activo. Inicia sesión nuevamente.", "error");
        return;
    }

    try {
        const respuesta = await fetch(
            `${API_CREDENCIALES}/${usuarioActual.id_usuario}`,
            { method: "GET", credentials: "same-origin" }
        );

        if (respuesta.status === 404) {
            abrirModalCredenciales();
            mostrarMensaje("Este usuario todavía no tiene credenciales guardadas.", "error");
            return;
        }

        if (!respuesta.ok) {
            throw new Error("No se pudieron consultar las credenciales.");
        }

        const datos = await respuesta.json();
        const usuarioPortal = extraerUsuarioPortal(datos);

        if (!datos.tiene_credenciales && !usuarioPortal) {
            abrirModalCredenciales();
            mostrarMensaje("Este usuario todavía no tiene credenciales guardadas.", "error");
            return;
        }

        abrirModalCredenciales(true);

        const campoUsuario = obtenerElemento("usuarioPortal");
        if (campoUsuario) campoUsuario.value = usuarioPortal;

        const campoPassword = obtenerElemento("passwordPortal");
        if (campoPassword) {
            campoPassword.value = "";
            campoPassword.placeholder = "Contraseña guardada ••••••••";
        }

        credencialesGuardadas = true;

        mostrarMensaje("Credenciales guardadas correctamente.", "exito");

    } catch (error) {
        abrirModalCredenciales();
        mostrarMensaje("No se pudieron cargar las credenciales guardadas.", "error");
    }
}

async function editarCredenciales() {

    if (!usuarioActual?.id_usuario) {
        mostrarMensaje("No hay un usuario activo para editar las credenciales.", "error");
        return;
    }

    try {
        const respuesta = await fetch(
            `${API_CREDENCIALES}/${usuarioActual.id_usuario}`,
            { method: "GET", credentials: "same-origin" }
        );

        if (!respuesta.ok) {
            throw new Error("No se pudieron recuperar los datos.");
        }

        const datos = await respuesta.json();
        const usuarioPortal = extraerUsuarioPortal(datos);

        abrirModalCredenciales(true);

        const campoUsuario = obtenerElemento("usuarioPortal");
        if (campoUsuario) campoUsuario.value = usuarioPortal;

        const campoPassword = obtenerElemento("passwordPortal");
        if (campoPassword) {
            campoPassword.value = "";
            campoPassword.placeholder = "Escribe una nueva contraseña";
        }

        mostrarMensaje(
            "Modifica el usuario y escribe la contraseña del portal para actualizarla.",
            "exito"
        );

    } catch (error) {
        mostrarMensaje("No se pudieron cargar las credenciales guardadas.", "error");
    }
}


/* =========================================================
   MODAL
========================================================= */

function abrirModalCredenciales(conservarDatos = false) {

    const modal = obtenerElemento("modalCredencialesPortal");

    if (!modal) {
        console.error("[PORTAL] No existe el modal de credenciales.");
        return;
    }

    limpiarMensaje();

    const formulario = obtenerElemento("formCredencialesPortal");

    if (formulario && !conservarDatos) {
        formulario.reset();

        const campoPassword = obtenerElemento("passwordPortal");
        if (campoPassword) {
            campoPassword.placeholder = "Contraseña del Portal Telmex";
        }
    }

    modal.classList.add("visible");
    modal.style.display = "flex";
    modal.style.visibility = "visible";
    modal.style.opacity = "1";
    modal.style.pointerEvents = "auto";
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";

    setTimeout(() => {
        const campo = obtenerElemento("usuarioPortal");
        if (campo) campo.focus();
    }, 100);
}

function cerrarModalCredenciales(forzar = false) {

    // Sin credenciales guardadas el modal es obligatorio
    if (!credencialesGuardadas && !forzar) return;

    const modal = obtenerElemento("modalCredencialesPortal");
    if (!modal) return;

    modal.classList.remove("visible");
    modal.style.display = "none";
    modal.style.visibility = "hidden";
    modal.style.opacity = "0";
    modal.style.pointerEvents = "none";
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";

    limpiarMensaje();
}


/* =========================================================
   PANEL DE ESTADO
========================================================= */

function ocultarPanelCredenciales() {
    const panel = obtenerElemento("estadoCredencialesPortal");
    if (panel) panel.style.display = "none";
}

function mostrarPanelCredenciales(usuario) {
    const panel = obtenerElemento("estadoCredencialesPortal");
    const campoUsuario = obtenerElemento("usuarioPortalGuardado");

    if (campoUsuario) campoUsuario.textContent = usuario || "-";
    if (panel) panel.style.display = "block";
}


/* =========================================================
   GUARDAR CREDENCIALES Y ARRANCAR SELENIUM
========================================================= */

async function guardarCredenciales(evento) {

    if (evento) evento.preventDefault();

    const campoUsuario = obtenerElemento("usuarioPortal");
    const campoPassword = obtenerElemento("passwordPortal");
    const botonGuardar = obtenerElemento("btnGuardarCredencialesPortal");

    const usuarioPortal = campoUsuario?.value.trim();
    const passwordPortal = campoPassword?.value;

    if (!usuarioActual?.id_usuario) {
        mostrarMensaje("No hay una sesión activa. Inicia sesión nuevamente.", "error");
        return;
    }

    if (!usuarioPortal || !passwordPortal) {
        mostrarMensaje("Completa el usuario y la contraseña del portal.", "error");
        return;
    }

    if (botonGuardar) {
        botonGuardar.disabled = true;
        botonGuardar.textContent = "Guardando...";
    }

    try {

        // 1. Guardar en PostgreSQL
        const respuesta = await fetch(API_CREDENCIALES, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
                id_usuario: usuarioActual.id_usuario,
                usuario_portal: usuarioPortal,
                password_portal: passwordPortal
            })
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok || !datos.ok) {
            throw new Error(
                datos.error ||
                datos.mensaje ||
                "No se pudieron guardar las credenciales."
            );
        }

        credencialesGuardadas = true;
        mostrarPanelCredenciales(usuarioPortal);

        if (campoPassword) campoPassword.value = "";

        console.log("[PORTAL] Credenciales guardadas.");
        mostrarMensaje("Credenciales guardadas. Iniciando automatización...", "exito");

        // 2. Iniciar Selenium
        const seleniumIniciado = await iniciarSelenium();

        if (!seleniumIniciado) {
            throw new Error(
                "Las credenciales se guardaron, pero no se pudo iniciar Selenium. Puedes intentarlo nuevamente."
            );
        }

        mostrarMensaje("Automatización iniciada correctamente.", "exito");

        // 3. Cerrar la ventana
        setTimeout(() => {
            cerrarModalCredenciales(true);
        }, 1200);

    } catch (error) {
        console.error("[PORTAL] Error:", error);
        mostrarMensaje(error.message, "error");

    } finally {
        if (botonGuardar) {
            botonGuardar.disabled = false;
            botonGuardar.textContent = "Guardar";
        }
    }
}


/* =========================================================
   MENSAJES
========================================================= */

function mostrarMensaje(texto, tipo = "error") {
    const mensaje = obtenerElemento("mensajeCredenciales");
    if (!mensaje) return;

    mensaje.textContent = texto;
    mensaje.className = `mensaje-credenciales visible ${tipo}`;
}

function limpiarMensaje() {
    const mensaje = obtenerElemento("mensajeCredenciales");
    if (!mensaje) return;

    mensaje.textContent = "";
    mensaje.className = "mensaje-credenciales";
}