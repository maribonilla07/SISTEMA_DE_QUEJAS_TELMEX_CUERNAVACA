/* =========================================================
   CONFIGURACIÓN
========================================================= */

// Devuelve las filas de PISAPLEX armadas desde INFORMACION DEL PORTAL.
const API_DATOS_PISAPLEX = "/api/pisaplex";

// Pregunta si cambió INFORMACION DEL PORTAL (para recargar sola la tabla).
const API_VERSION_PORTAL = "/api/portal/version";

const INTERVALO_REVISION_MS = 10000;


/* =========================================================
   ELEMENTOS
========================================================= */

const panelMenu = document.getElementById("panelMenu");
const contenidoPrincipal = document.getElementById("contenidoPrincipal");
const btnOcultarMenu = document.getElementById("btnOcultarMenu");
const btnMostrarMenu = document.getElementById("btnMostrarMenu");

const logoUsuario = document.getElementById("logoUsuario");
const menuUsuario = document.getElementById("menuUsuario");

const btnCerrarSesionPortal =
    document.getElementById("btnCerrarSesionPortal");

const nombreUsuarioPortal =
    document.getElementById("nombreUsuarioPortal");

const rolUsuarioPortal =
    document.getElementById("rolUsuarioPortal");

const cuerpoTabla = document.getElementById("cuerpoTabla");
const btnActualizar = document.getElementById("btnActualizar");
const mensajeEstado = document.getElementById("mensajeEstado");
const ultimaActualizacion = document.getElementById("ultimaActualizacion");


/* =========================================================
   COLUMNAS: [título en pantalla, clave que devuelve el servidor]
   (el orden coincide con los 25 <th> del HTML)
========================================================= */

const columnasPisaplex = [
    ["telef", "telef"],
    ["Reinc.", "reinc"],
    ["Dilación", "dilacion"],
    ["Folio", "folio"],
    ["No. Pedido", "no_pedido"],
    ["Id Contrato", "id_contrato"],
    ["Teléfono Cliente Final", "telefono_cliente"],
    ["Zona", "zona"],
    ["Distrito", "distrito"],
    ["Tipo de Tarea", "tipo_tarea"],
    ["Estado", "estado"],
    ["Expediente", "expediente"],
    ["Nombre Técnico", "nombre_tecnico"],
    ["Asignado a", "asignado_a"],
    ["Escalación", "escalacion"],
    ["Fecha Escalación", "fecha_escalacion"],
    ["Cita", "cita"],
    ["Hora Cita", "hora_cita"],
    ["Tecnología", "tecnologia"],
    ["Serv. Inst.", "serv_inst"],
    ["Servicio Gestor", "servicio_gestor"],
    ["Tipo de Queja", "tipo_queja"],
    ["Fecha Hora Reportada", "fecha_hora_reportada"],
    ["Paquete", "paquete"],
    ["Calificador", "calificador"]
];


/* =========================================================
   MENSAJES
========================================================= */

function mostrarMensaje(texto, tipo = "normal") {
    if (!mensajeEstado) return;

    mensajeEstado.textContent = texto;
    mensajeEstado.classList.add("visible");
    mensajeEstado.classList.toggle("error", tipo === "error");
}

function ocultarMensaje() {
    if (!mensajeEstado) return;

    mensajeEstado.classList.remove("visible", "error");
}


/* =========================================================
   CARGAR USUARIO
========================================================= */

function cargarUsuarioPortal() {
    const usuarioGuardado = localStorage.getItem("usuarioActivo");

    if (!usuarioGuardado) return;

    try {
        const usuario = JSON.parse(usuarioGuardado);

        if (usuario.nombre && nombreUsuarioPortal) {
            nombreUsuarioPortal.textContent = usuario.nombre;
        }

        if (usuario.rol && rolUsuarioPortal) {
            rolUsuarioPortal.textContent = usuario.rol;
        }
    } catch (error) {
        console.error("Error al cargar usuario:", error);
    }
}


/* =========================================================
   MENÚ LATERAL: GUARDAR Y MOSTRAR
========================================================= */

function aplicarEstadoMenu(oculto) {
    if (!panelMenu || !contenidoPrincipal) return;

    panelMenu.classList.toggle("oculto", oculto);
    contenidoPrincipal.classList.toggle("menu-oculto", oculto);

    if (btnMostrarMenu) {
        btnMostrarMenu.classList.toggle("visible", oculto);
    }

    localStorage.setItem("pisaplex_menu_oculto", oculto ? "true" : "false");
}

function configurarMenuLateral() {
    const estadoGuardado = localStorage.getItem("pisaplex_menu_oculto");
    aplicarEstadoMenu(estadoGuardado === "true");

    if (btnOcultarMenu) {
        btnOcultarMenu.addEventListener("click", () => {
            aplicarEstadoMenu(true);
        });
    }

    if (btnMostrarMenu) {
        btnMostrarMenu.addEventListener("click", () => {
            aplicarEstadoMenu(false);
        });
    }
}


/* =========================================================
   SELECCIONAR Y MARCAR MENÚ
========================================================= */

function seleccionarMenu(elemento) {
    if (!elemento) return;

    document.querySelectorAll(".item-menu").forEach(item => {
        item.classList.remove("activo");
    });

    elemento.classList.add("activo");
}

function marcarPaginaActual() {
    let paginaActual = window.location.pathname.split("/").pop().toLowerCase();

    try {
        paginaActual = decodeURIComponent(paginaActual);
    } catch (error) {
        console.warn("No se pudo decodificar la página actual:", error);
    }

    document.querySelectorAll(".item-menu").forEach(item => {
        const href = item.getAttribute("href");
        if (!href) return;

        let enlace = href.split("/").pop().toLowerCase();

        try {
            enlace = decodeURIComponent(enlace);
        } catch (error) {
            console.warn("No se pudo decodificar el enlace:", error);
        }

        if (enlace === paginaActual) {
            item.classList.add("activo");
        }
    });
}

function configurarAnimacionMenu() {
    document.querySelectorAll(".item-menu").forEach((elemento, indice) => {
        elemento.style.setProperty("--indice-menu", indice);

        elemento.addEventListener("click", function () {
            seleccionarMenu(this);
        });
    });
}


/* =========================================================
   PERFIL DE USUARIO
========================================================= */

function configurarUsuario() {
    if (!logoUsuario || !menuUsuario) return;

    logoUsuario.addEventListener("click", function (event) {
        event.stopPropagation();
        menuUsuario.classList.toggle("visible");
    });

    menuUsuario.addEventListener("click", function (event) {
        event.stopPropagation();
    });

    document.addEventListener("click", function () {
        menuUsuario.classList.remove("visible");
    });
}


/* =========================================================
   CERRAR SESIÓN
========================================================= */

function configurarCerrarSesion() {
    if (!btnCerrarSesionPortal) return;

    btnCerrarSesionPortal.addEventListener("click", async function () {

        btnCerrarSesionPortal.disabled = true;

        try {
            await fetch("/api/logout", {
                method: "POST",
                headers: { "Accept": "application/json" },
                credentials: "same-origin"
            });
        } catch (error) {
            console.error("Error al cerrar sesión:", error);
        } finally {
            sessionStorage.clear();
            localStorage.removeItem("usuarioActivo");
            window.location.href = "login.html";
        }
    });
}


/* =========================================================
   OBTENER VALOR DE UNA FILA
========================================================= */

function obtenerValor(fila, clave) {
    if (!fila || typeof fila !== "object") return "";

    const valor = fila[clave];

    return valor === null || valor === undefined ? "" : valor;
}


/* =========================================================
   NORMALIZAR RESPUESTA DEL SERVIDOR
========================================================= */

function obtenerArregloDatos(respuesta) {
    if (Array.isArray(respuesta)) return respuesta;

    const propiedades = ["registros", "data", "datos", "informacion"];

    for (const propiedad of propiedades) {
        if (respuesta && Array.isArray(respuesta[propiedad])) {
            return respuesta[propiedad];
        }
    }

    return [];
}


/* =========================================================
   DIBUJAR TABLA
========================================================= */

function dibujarTabla(registros) {
    if (!cuerpoTabla) return;

    cuerpoTabla.innerHTML = "";

    if (!Array.isArray(registros) || registros.length === 0) {
        const fila = document.createElement("tr");
        fila.className = "fila-vacia";

        const celda = document.createElement("td");
        celda.colSpan = columnasPisaplex.length;
        celda.textContent = "No se encontraron registros.";

        fila.appendChild(celda);
        cuerpoTabla.appendChild(fila);
        return;
    }

    const fragmento = document.createDocumentFragment();

    registros.forEach(registro => {
        const fila = document.createElement("tr");
        fila.classList.add("elemento-buscable");

        columnasPisaplex.forEach(([, clave]) => {
            const celda = document.createElement("td");
            const valor = obtenerValor(registro, clave);

            celda.textContent = String(valor);
            celda.title = String(valor);

            fila.appendChild(celda);
        });

        fragmento.appendChild(fila);
    });

    cuerpoTabla.appendChild(fragmento);
}


/* =========================================================
   CARGAR INFORMACIÓN DEL PORTAL
========================================================= */

let cargando = false;
let firmaPortal = null;   // última "firma" conocida del portal

async function cargarInformacionPortal(silencioso = false) {

    if (cargando) return;

    cargando = true;

    if (!silencioso) {
        if (btnActualizar) {
            btnActualizar.disabled = true;
            btnActualizar.textContent = "↻ Consultando...";
        }

        mostrarMensaje("Consultando información del portal...");
    }

    try {
        const respuesta = await fetch(API_DATOS_PISAPLEX, {
            method: "GET",
            headers: {
                "Accept": "application/json"
            },
            credentials: "same-origin",
            cache: "no-store"
        });

        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!respuesta.ok) {

            let detalle = "";

            try {
                const err = await respuesta.json();
                detalle = [err.mensaje, err.detalle].filter(Boolean).join(" — ");
            } catch (e) { /* sin cuerpo JSON */ }

            throw new Error(detalle || ("Error del servidor: " + respuesta.status));
        }

        const resultado = await respuesta.json();

        if (resultado && resultado.ok === false) {
            throw new Error(resultado.mensaje || "El servidor no pudo entregar los datos.");
        }

        const registros = obtenerArregloDatos(resultado);

        dibujarTabla(registros);
        buscar();   // vuelve a aplicar lo escrito en el buscador

        ocultarMensaje();

        const hora = new Date().toLocaleTimeString("es-MX");

        if (ultimaActualizacion) {
            ultimaActualizacion.textContent =
                (silencioso ? "Actualizado automáticamente a las " : "Actualizado a las ") +
                hora + " · " + registros.length + " registros";
        }

        if (registros.length === 0) {
            mostrarMensaje("La consulta se realizó correctamente, pero no hay registros disponibles.");
        } else {
            const sinOrigen = Array.isArray(resultado.columnas_sin_origen)
                ? resultado.columnas_sin_origen.length
                : 0;

            if (sinOrigen > 0) {
                mostrarMensaje(
                    "Se llenaron " + (columnasPisaplex.length - sinOrigen) +
                    " de " + columnasPisaplex.length +
                    " columnas. Las demás no tienen dato en INFORMACIÓN DEL PORTAL."
                );
            }
        }

        await revisarCambiosPortal(true);   // guarda la firma actual

    } catch (error) {
        console.error("Error al consultar INFORMACIÓN DEL PORTAL:", error);

        mostrarMensaje(
            "No fue posible obtener la información: " + error.message,
            "error"
        );

        // No se eliminan los datos que ya estaban mostrados
        // cuando falla una consulta posterior.
    } finally {

        cargando = false;

        if (btnActualizar) {
            btnActualizar.disabled = false;
            btnActualizar.textContent = "↻ Actualizar tabla";
        }
    }
}


/* =========================================================
   ACTUALIZACIÓN AUTOMÁTICA
   Cada pocos segundos pregunta si cambió INFORMACION DEL PORTAL.
   Solo si cambió, vuelve a cargar la tabla.
========================================================= */

async function revisarCambiosPortal(soloGuardar = false) {

    try {
        const respuesta = await fetch(API_VERSION_PORTAL, {
            headers: { "Accept": "application/json" },
            credentials: "same-origin",
            cache: "no-store"
        });

        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!respuesta.ok) return;

        const datos = await respuesta.json();

        if (!datos.firma) return;

        if (soloGuardar) {
            firmaPortal = datos.firma;
            return;
        }

        if (firmaPortal !== null && datos.firma !== firmaPortal) {
            await cargarInformacionPortal(true);
        }

    } catch (error) {
        console.error("Error al revisar cambios del portal:", error);
    }
}

function iniciarActualizacionAutomatica() {

    setInterval(function () {

        if (document.hidden || cargando) return;

        revisarCambiosPortal();

    }, INTERVALO_REVISION_MS);

    // Al volver a la pestaña, revisa de inmediato.
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) revisarCambiosPortal();
    });
}


/* =========================================================
   BOTÓN ACTUALIZAR TABLA
========================================================= */

function configurarActualizacion() {
    if (!btnActualizar) return;

    btnActualizar.addEventListener("click", function () {
        cargarInformacionPortal(false);
    });
}


/* =========================================================
   BUSCADOR DE LA TABLA
========================================================= */

function buscar() {
    const campo = document.getElementById("buscar");
    if (!campo || !cuerpoTabla) return;

    const texto = campo.value.toLowerCase().trim();

    const filas = cuerpoTabla.querySelectorAll("tr");

    filas.forEach(fila => {
        if (fila.classList.contains("fila-vacia")) return;

        const contenido = fila.textContent.toLowerCase();
        fila.style.display = contenido.includes(texto) ? "" : "none";
    });
}

function configurarBuscador() {
    const campo = document.getElementById("buscar");
    const boton = document.getElementById("btnBuscar");

    if (campo) {
        campo.addEventListener("input", buscar);
        campo.addEventListener("search", buscar);
    }

    if (boton) {
        boton.addEventListener("click", buscar);
    }
}


/* =========================================================
   INICIALIZACIÓN
========================================================= */

document.addEventListener("DOMContentLoaded", function () {
    cargarUsuarioPortal();
    configurarMenuLateral();
    configurarUsuario();
    configurarCerrarSesion();
    marcarPaginaActual();
    configurarAnimacionMenu();
    configurarActualizacion();
    configurarBuscador();

    cargarInformacionPortal(false);

    iniciarActualizacionAutomatica();
});
