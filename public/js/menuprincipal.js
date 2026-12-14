const API_INCIDENCIAS_MENU = "/api/informacion-portal";
const DIAS_ALARMANTES_MENU = 9;

// Marca en sessionStorage para mostrar la alerta una sola vez por sesión
const CLAVE_ALERTA_MOSTRADA = "alertaIncidenciaMostrada";


/* =========================================================
   ELEMENTOS DEL DOM
========================================================= */

const ventana = document.getElementById("ventana");
const btnMenu = document.getElementById("btnMenu");
const btnAtras = document.getElementById("btnAtras");

const iconoUsuario = document.getElementById("iconoUsuario");
const menuUsuario = document.getElementById("menuUsuario");
const btnCerrarSesion = document.getElementById("btnCerrarSesion");

const iconoCampana = document.getElementById("iconoCampana");
const panelNotificaciones = document.getElementById("panelNotificaciones");
const listaNotificaciones = document.getElementById("listaNotificaciones");
const badgeNotificaciones = document.getElementById("badgeNotificaciones");

const nombreUsuario = document.getElementById("nombreUsuario");
const rolUsuario = document.getElementById("rolUsuario");

// ADMINISTRACIÓN DE USUARIOS
const btnAbrirAdminUsuarios = document.getElementById(
    "btnAbrirAdministracionUsuarios"
);

const modalAdminUsuarios = document.getElementById(
    "modalAdministracionUsuarios"
);

const btnCerrarAdminUsuarios = document.getElementById(
    "btnCerrarAdministracionUsuarios"
);

const iframeAdminUsuarios = document.getElementById(
    "iframeAdministracionUsuarios"
);


/* =========================================================
   UTILIDAD DE SEGURIDAD HTML
========================================================= */

function escaparHTMLMenu(str) {

    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

}


/* =========================================================
   CONTROL DE LA ALERTA (UNA SOLA VEZ POR SESIÓN)
========================================================= */

function alertaYaMostrada() {

    try {
        return sessionStorage.getItem(CLAVE_ALERTA_MOSTRADA) === "1";
    } catch (e) {
        return false;
    }

}

function marcarAlertaMostrada() {

    try {
        sessionStorage.setItem(CLAVE_ALERTA_MOSTRADA, "1");
    } catch (e) {
        // Si el almacenamiento no está disponible, se ignora
    }

}


/* =========================================================
   RECONOCIMIENTO DEL USUARIO ACTIVO
========================================================= */

function obtenerUsuarioActivo() {

    const usuarioGuardado =
        localStorage.getItem("usuarioActivo") ||
        sessionStorage.getItem("usuarioActivo");

    if (!usuarioGuardado) {
        return null;
    }

    try {

        const usuarioOriginal = JSON.parse(usuarioGuardado);

        // Soporta usuarios guardados dentro de otra propiedad
        const usuario =
            usuarioOriginal.usuario &&
            typeof usuarioOriginal.usuario === "object"
                ? usuarioOriginal.usuario
                : usuarioOriginal;

        return usuario;

    } catch (error) {

        console.error(
            "Error al recuperar los datos del usuario:",
            error
        );

        return null;

    }

}


/* =========================================================
   OBTENER Y NORMALIZAR EL ROL
========================================================= */

function obtenerRolUsuario(usuario) {

    if (!usuario) return "";

    const rol =
        usuario.rol ??
        usuario.rol_usuario ??
        usuario.tipo_usuario ??
        usuario.tipo ??
        usuario.role ??
        "";

    return String(rol)
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

}


/* =========================================================
   VERIFICAR PERMISOS DE ADMINISTRADOR
========================================================= */

function esAdministrador(usuario) {

    const rol = obtenerRolUsuario(usuario);

    return (
        rol === "administrador" ||
        rol === "admin"
    );

}


/* =========================================================
   CARGAR INFORMACIÓN DEL USUARIO
========================================================= */

function cargarUsuario() {

    const usuario = obtenerUsuarioActivo();

    // Ocultar administración inicialmente
    if (btnAbrirAdminUsuarios) {
        btnAbrirAdminUsuarios.style.display = "none";
    }

    if (!usuario) {

        console.warn("No existe un usuario activo.");

        if (nombreUsuario) {
            nombreUsuario.textContent = "Usuario";
        }

        if (rolUsuario) {
            rolUsuario.textContent = "Sin sesión";
        }

        return;

    }

    // Obtener nombre
    const nombre =
        usuario.nombre ??
        usuario.nombre_completo ??
        usuario.nombre_usuario ??
        "Usuario";

    // Obtener rol normalizado
    const rol = obtenerRolUsuario(usuario);

    // Mostrar nombre
    if (nombreUsuario) {
        nombreUsuario.textContent = nombre;
    }

    // Mostrar rol
    if (rolUsuario) {
        rolUsuario.textContent = rol || "Sin rol";
    }

    // Mostrar botón únicamente al administrador
    if (btnAbrirAdminUsuarios) {

        btnAbrirAdminUsuarios.style.display =
            esAdministrador(usuario) ? "block" : "none";

    }

    // Información de diagnóstico
    console.log("================================");
    console.log("USUARIO ACTIVO:", usuario);
    console.log("NOMBRE:", nombre);
    console.log("ROL:", rol);
    console.log("¿ES ADMINISTRADOR?:", esAdministrador(usuario));
    console.log("================================");

}


/* =========================================================
   NAVEGACIÓN DEL MENÚ PRINCIPAL
========================================================= */

function configurarNavegacionMenu() {

    const elementosMenu = document.querySelectorAll(".item-menu");

    elementosMenu.forEach(item => {

        item.addEventListener("click", function(event) {

            event.preventDefault();

            elementosMenu.forEach(el => {
                el.classList.remove("activo");
            });

            this.classList.add("activo");

            if (ventana) {
                ventana.classList.remove("menu-abierto");
            }

            if (btnMenu) {
                btnMenu.setAttribute("aria-expanded", "false");
            }

            const pagina = this.getAttribute("data-pagina");

            if (pagina) {
                window.location.href = pagina;
            }

        });

    });

}


/* =========================================================
   CARGAR INCIDENCIAS DESDE FLASK
========================================================= */

async function cargarNotificacionesIncidencias() {

    try {

        const res = await fetch(API_INCIDENCIAS_MENU, {

            method: "GET",
            cache: "no-store",
            credentials: "same-origin"

        });

        if (!res.ok) {

            console.error(
                "Error al consultar incidencias:",
                res.status
            );

            return;
        }
        const datos = await res.json();
        const registros = Array.isArray(datos)
            ? datos
            : datos.incidencias ?? datos.registros ?? [];
        const pendientes = registros.filter(reg => {
            const f_cer =
                reg.f_cer ??
                reg.fecha_resolucion;
            const estado = String(
                reg.plexestado ??
                reg.etapa ??
                reg.estado ??
                ""
            ).toLowerCase();
            const resuelta =
                Boolean(f_cer) ||
                estado.includes("liquid") ||
                estado.includes("cerrad");

            return !resuelta;

        });

        actualizarUICampana(pendientes);

    } catch (err) {

        console.error(
            "Error al cargar notificaciones:",
            err
        );

    }

}


/* =========================================================
   CALCULAR DÍAS TRANSCURRIDOS
========================================================= */

function calcularDiasTranscurridos(fechaStr) {

    if (!fechaStr) return null;

    const fecha = new Date(fechaStr);

    if (isNaN(fecha.getTime())) {
        return null;
    }

    const ahora = new Date();

    const dif = ahora.getTime() - fecha.getTime();

    return Math.max(
        0,
        Math.floor(dif / (1000 * 60 * 60 * 24))
    );

}


/* =========================================================
   ACTUALIZAR CAMPANA DE NOTIFICACIONES
========================================================= */

function actualizarUICampana(pendientes) {

    if (!badgeNotificaciones || !listaNotificaciones) {
        return;
    }

    const total = pendientes.length;

    // Actualizar contador
    badgeNotificaciones.textContent =
        total > 99 ? "99+" : total;

    badgeNotificaciones.style.display =
        total > 0 ? "flex" : "none";

    // Activar alerta de campana
    if (iconoCampana) {

        iconoCampana.classList.toggle(
            "tiene-alerta",
            total > 0
        );

    }

    // Sin incidencias pendientes
    if (total === 0) {

        listaNotificaciones.innerHTML = `
            <div class="sin-notificaciones">
                No hay incidencias nuevas
            </div>
        `;

        ocultarIncidencia();

        return;

    }

    // Ordenar de la más antigua a la más reciente
    pendientes.sort((a, b) => {

        const diasA = calcularDiasTranscurridos(
            a.f_gen ?? a.fecha
        ) ?? 0;

        const diasB = calcularDiasTranscurridos(
            b.f_gen ?? b.fecha
        ) ?? 0;

        return diasB - diasA;

    });

    // Identificar la incidencia más antigua
    const masAntiguaDias = calcularDiasTranscurridos(
        pendientes[0].f_gen ?? pendientes[0].fecha
    );

    if (
        masAntiguaDias !== null &&
        masAntiguaDias >= DIAS_ALARMANTES_MENU
    ) {

        // Solo se muestra la primera vez de la sesión
        if (!alertaYaMostrada()) {
            mostrarIncidencia(masAntiguaDias);
            marcarAlertaMostrada();
        }

    } else {

        ocultarIncidencia();

    }

    // Construir notificaciones
    listaNotificaciones.innerHTML = pendientes.map(item => {

        const id =
            item.id_queja ??
            item.folio ??
            item.plexfolio ??
            "";

        const fecha =
            item.f_gen ??
            item.fecha;

        const dias = calcularDiasTranscurridos(fecha);

        const cope =
            item.catdesccope ??
            item.cope ??
            "Sin COPE";

        const esAlarmante =
            dias !== null &&
            dias >= DIAS_ALARMANTES_MENU;

        return `

            <div
                class="notificacion ${esAlarmante ? "notificacion-alarmante" : ""}"
                style="cursor:pointer; padding:10px; border-bottom:1px solid #eee;"
                onclick="irAIncidencia('${escaparHTMLMenu(id)}')"
            >

                <div style="
                    font-weight:bold;
                    color:${esAlarmante ? "#d9534f" : "#0878d1"};
                ">

                    Queja ${escaparHTMLMenu(id)}
                    (${dias === null ? "S/F" : dias + " días"})

                </div>

                <div style="
                    font-size:12px;
                    color:#555;
                ">

                    COPE: ${escaparHTMLMenu(cope)}
                    ·
                    ${esAlarmante ? "🚨 ALARMANTE" : "⏳ EN SEGUIMIENTO"}

                </div>

            </div>

        `;

    }).join("");

}


/* =========================================================
   REDIRECCIONAR A INCIDENCIA
========================================================= */

function irAIncidencia(idQueja) {

    window.location.href =
        `INCIDENCIAS.html?id=${encodeURIComponent(idQueja)}`;

}


/* =========================================================
   MOSTRAR ALERTA DE INCIDENCIA
========================================================= */

function mostrarIncidencia(dias) {

    const flecha = document.getElementById("flechaAlerta");
    const caja = document.getElementById("cajaAlerta");
    const diasElemento = document.getElementById("diasIncidencia");

    if (flecha) {
        flecha.hidden = false;
    }

    if (caja) {
        caja.hidden = false;
    }

    if (diasElemento) {
        diasElemento.textContent = dias;
    }

}


/* =========================================================
   OCULTAR ALERTA DE INCIDENCIA
========================================================= */

function ocultarIncidencia() {

    const flecha = document.getElementById("flechaAlerta");
    const caja = document.getElementById("cajaAlerta");

    if (flecha) {
        flecha.hidden = true;
    }

    if (caja) {
        caja.hidden = true;
    }

}


/* =========================================================
   ABRIR ADMINISTRACIÓN DE USUARIOS
========================================================= */

function abrirAdministracionUsuarios(event) {

    if (event) {
        event.stopPropagation();
    }

    // Recuperar usuario activo
    const usuario = obtenerUsuarioActivo();

    // Comprobar sesión
    if (!usuario) {

        alert("Debes iniciar sesión para continuar.");

        window.location.href = "login.html";

        return;

    }

    // Comprobar rol
    if (!esAdministrador(usuario)) {

        alert("No tienes permisos para administrar usuarios.");

        return;

    }

    // Ocultar menú de usuario
    if (menuUsuario) {
        menuUsuario.classList.remove("visible");
    }

    // Abrir administración en iframe
    if (iframeAdminUsuarios && modalAdminUsuarios) {

        iframeAdminUsuarios.src =
            "administracion_de_usuarios.html";

        modalAdminUsuarios.style.display = "flex";

    }

}


/* =========================================================
   CERRAR ADMINISTRACIÓN DE USUARIOS
========================================================= */

function cerrarModalAdminUsuarios() {

    if (!modalAdminUsuarios || !iframeAdminUsuarios) {
        return;
    }

    modalAdminUsuarios.style.display = "none";

    iframeAdminUsuarios.src = "about:blank";

}


/* =========================================================
   EVENTOS DEL MENÚ LATERAL
========================================================= */

if (btnMenu && ventana) {

    btnMenu.addEventListener("click", function() {

        const abierto = ventana.classList.toggle("menu-abierto");

        btnMenu.setAttribute(
            "aria-expanded",
            abierto ? "true" : "false"
        );

    });

}


/* =========================================================
   EVENTOS DEL MENÚ DE USUARIO
========================================================= */

if (iconoUsuario) {

    iconoUsuario.addEventListener("click", function(event) {

        event.stopPropagation();

        if (panelNotificaciones) {
            panelNotificaciones.classList.remove("visible");
        }

        if (menuUsuario) {
            menuUsuario.classList.toggle("visible");
        }

    });

}


if (menuUsuario) {

    menuUsuario.addEventListener("click", function(event) {

        event.stopPropagation();

    });

}


/* =========================================================
   EVENTOS DE NOTIFICACIONES
========================================================= */

if (iconoCampana) {

    iconoCampana.addEventListener("click", function(event) {

        event.stopPropagation();

        if (menuUsuario) {
            menuUsuario.classList.remove("visible");
        }

        if (panelNotificaciones) {
            panelNotificaciones.classList.toggle("visible");
        }

    });

}


/* =========================================================
   CERRAR MENÚS AL HACER CLIC FUERA
========================================================= */

document.addEventListener("click", function() {

    if (menuUsuario) {
        menuUsuario.classList.remove("visible");
    }

    if (panelNotificaciones) {
        panelNotificaciones.classList.remove("visible");
    }

});


/* =========================================================
   CERRAR SESIÓN
========================================================= */

if (btnCerrarSesion) {

    btnCerrarSesion.addEventListener("click", async function() {

        // sessionStorage.clear() también borra la marca de la alerta,
        // así que volverá a mostrarse una vez en el siguiente inicio de sesión
        sessionStorage.clear();

        localStorage.removeItem("usuarioActivo");

        window.location.href = "login.html";

    });

}


/* =========================================================
   BOTÓN ATRÁS
========================================================= */

if (btnAtras) {

    btnAtras.addEventListener("click", function() {

        window.location.href = "login.html";

    });

}


/* =========================================================
   EVENTOS DE ADMINISTRACIÓN DE USUARIOS
========================================================= */

// Registrar una sola vez
if (btnAbrirAdminUsuarios) {

    btnAbrirAdminUsuarios.addEventListener(
        "click",
        abrirAdministracionUsuarios
    );

}


// Botón cerrar
if (btnCerrarAdminUsuarios) {

    btnCerrarAdminUsuarios.addEventListener(
        "click",
        cerrarModalAdminUsuarios
    );

}


// Cerrar al hacer clic fuera del modal
if (modalAdminUsuarios) {

    modalAdminUsuarios.addEventListener("click", function(event) {

        if (event.target === modalAdminUsuarios) {

            cerrarModalAdminUsuarios();

        }

    });

}


// Cerrar con Escape
document.addEventListener("keydown", function(event) {

    if (
        event.key === "Escape" &&
        modalAdminUsuarios &&
        modalAdminUsuarios.style.display === "flex"
    ) {

        cerrarModalAdminUsuarios();

    }

});


/* =========================================================
   INICIALIZACIÓN DEL SISTEMA
========================================================= */

document.addEventListener("DOMContentLoaded", function() {

    console.log("==================================");
    console.log("SISTEMA TELMEX INICIADO");
    console.log("==================================");

    // Reconocer usuario y permisos
    cargarUsuario();

    // Configurar navegación
    configurarNavegacionMenu();

    // Cargar notificaciones
    cargarNotificacionesIncidencias();

    // Actualizar notificaciones cada 30 segundos
    setInterval(
        cargarNotificacionesIncidencias,
        30000
    );

    // Cerrar alerta manualmente
    const btnCerrarAlerta = document.getElementById(
        "btnCerrarAlerta"
    );

    if (btnCerrarAlerta) {

        btnCerrarAlerta.addEventListener("click", function(event) {

            event.stopPropagation();

            ocultarIncidencia();

        });

    }

    // Mostrar estado de sesión
    const usuario = obtenerUsuarioActivo();

    if (usuario) {

        console.log("Sesión reconocida correctamente.");

        console.log(
            "Rol del usuario:",
            obtenerRolUsuario(usuario)
        );

        console.log(
            "Permisos de administración:",
            esAdministrador(usuario)
        );

    } else {

        console.warn("No se encontró una sesión activa.");

    }

});
