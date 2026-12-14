/* =========================================================
   CONFIGURACIÓN
========================================================= */

const API_ESCALADAS = "/api/escaladas-b";

let registrosEscaladas = [];
let registrosFiltrados = [];

/* clave "ESTATUS_2" = segunda columna de estatus (columna estatus_2) */
const columnasEscaladas = [
    { clave: "FECHA" },
    { clave: "NivelEscala" },
    { clave: "TOPICO" },
    { clave: "estat plex" },
    { clave: "COPES" },
    { clave: "TAREA" },
    { clave: "FOLIO" },
    { clave: "ESTATUS" },
    { clave: "etapa tmx" },
    { clave: "etapa rnum" },
    { clave: "Reincidencia" },
    { clave: "Tipo de Tarea" },
    { clave: "TELEFONO" },
    { clave: "terminal" },
    { clave: "dill" },
    { clave: "TECNICO" },
    { clave: "TERCERO" },
    { clave: "POSICION" },
    { clave: "ZONA" },
    { clave: "ESTATUS_2" },
    { clave: "MEMO" },
    { clave: "ESTATUS COPE" }
];

const CLAVES_CON_COLOR = ["ESTATUS_2", "ESTATUS COPE"];


/* =========================================================
   ELEMENTOS DEL DOM
========================================================= */

const logoUsuario = document.getElementById("logoUsuario");
const menuUsuario = document.getElementById("menuUsuario");
const btnCerrarSesionPortal = document.getElementById("btnCerrarSesionPortal");
const nombreUsuarioPortal = document.getElementById("nombreUsuarioPortal");
const rolUsuarioPortal = document.getElementById("rolUsuarioPortal");


/* =========================================================
   USUARIO
========================================================= */

function cargarUsuarioPortal() {

    const guardado = localStorage.getItem("usuarioActivo");

    if (!guardado) return;

    try {
        const usuario = JSON.parse(guardado);

        if (nombreUsuarioPortal) {
            nombreUsuarioPortal.textContent = usuario.nombre || "Usuario";
        }

        if (rolUsuarioPortal) {
            rolUsuarioPortal.textContent = usuario.rol || "Usuario";
        }

    } catch (error) {
        console.error("Error al cargar usuario:", error);
    }
}

function configurarUsuario() {

    if (!logoUsuario || !menuUsuario) return;

    logoUsuario.addEventListener("click", function(event) {
        event.stopPropagation();
        menuUsuario.classList.toggle("visible");
    });

    menuUsuario.addEventListener("click", function(event) {
        event.stopPropagation();
    });

    document.addEventListener("click", function() {
        menuUsuario.classList.remove("visible");
    });
}

function configurarCerrarSesion() {

    if (!btnCerrarSesionPortal) return;

    btnCerrarSesionPortal.addEventListener("click", async function() {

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
   MENÚ: MARCAR PÁGINA ACTUAL
========================================================= */

function marcarPaginaActual() {

    const paginaActual = decodeURIComponent(window.location.pathname)
        .split("/").pop().toLowerCase().trim();

    document.querySelectorAll(".item-menu").forEach(item => {

        const href = item.getAttribute("href");

        if (!href) return;

        const enlace = decodeURIComponent(href)
            .split("/").pop().toLowerCase().trim();

        item.classList.toggle("activo", enlace === paginaActual);
    });
}


/* =========================================================
   UTILIDADES DE DATOS
========================================================= */

function normalizarNombre(nombre) {

    return String(nombre ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[\s_-]+/g, "")
        .trim();
}

function obtenerValor(registro, clave) {

    if (!registro || typeof registro !== "object") return "";

    const claveNormalizada = normalizarNombre(clave);

    const encontrado = Object.keys(registro).find(
        llave => normalizarNombre(llave) === claveNormalizada
    );

    return encontrado !== undefined ? registro[encontrado] : "";
}

function extraerRegistros(respuesta) {

    if (Array.isArray(respuesta)) return respuesta;

    const propiedades = [
        "registros", "datos", "data",
        "informacion", "resultados", "informacion_portal"
    ];

    for (const propiedad of propiedades) {
        if (Array.isArray(respuesta?.[propiedad])) {
            return respuesta[propiedad];
        }
    }

    return [];
}

function valorDeColumna(registro, columna) {

    let valor = obtenerValor(registro, columna.clave);

    if (valor === null || valor === undefined) valor = "";

    if (typeof valor === "object") valor = JSON.stringify(valor);

    return valor;
}


/* =========================================================
   TABLA
========================================================= */

function crearFila(registro) {

    const fila = document.createElement("tr");

    columnasEscaladas.forEach(columna => {

        const celda = document.createElement("td");
        const valor = valorDeColumna(registro, columna);

        celda.textContent = valor;
        celda.title = String(valor);

        if (CLAVES_CON_COLOR.includes(columna.clave)) {

            const estado = String(valor).toUpperCase().trim();

            if (estado === "COMPLETADA") celda.classList.add("estado-completada");
            if (estado === "PENDIENTE") celda.classList.add("estado-pendiente");
        }

        fila.appendChild(celda);
    });

    return fila;
}

function mostrarTabla(registros) {

    const cuerpo = document.getElementById("cuerpoEscaladas");

    if (!cuerpo) return;

    cuerpo.innerHTML = "";

    if (!registros || registros.length === 0) {

        cuerpo.innerHTML = `
            <tr>
                <td colspan="${columnasEscaladas.length}" class="mensaje-tabla">
                    <div class="mensaje-fijo">No se encontraron registros.</div>
                </td>
            </tr>
        `;

        return;
    }

    const fragmento = document.createDocumentFragment();

    registros.forEach(registro => fragmento.appendChild(crearFila(registro)));

    cuerpo.appendChild(fragmento);
}


/* =========================================================
   BUSCADOR
========================================================= */

function buscar() {

    const campo = document.getElementById("buscar");

    const texto = normalizarNombre(campo ? campo.value : "");

    registrosFiltrados = !texto
        ? [...registrosEscaladas]
        : registrosEscaladas.filter(registro =>
            columnasEscaladas.some(columna =>
                normalizarNombre(valorDeColumna(registro, columna)).includes(texto)
            )
        );

    mostrarTabla(registrosFiltrados);
}

function configurarBuscador() {

    const campo = document.getElementById("buscar");
    const lupa = document.getElementById("btnLupa");

    if (!campo) return;

    campo.addEventListener("input", buscar);

    campo.addEventListener("keydown", function(event) {
        if (event.key === "Escape") {
            campo.value = "";
            buscar();
        }
    });

    if (lupa) {
        lupa.addEventListener("click", function() {
            buscar();
            campo.focus();
        });
    }
}


/* =========================================================
   CARGAR / ACTUALIZAR (sincroniza desde INFORMACION DEL PORTAL)
========================================================= */

let cargando = false;
let firmaPortal = null;          // última "firma" conocida del portal

async function cargarEscaladasB(silencioso = false) {

    if (cargando) return;

    const boton = document.getElementById("btnActualizar");
    const estado = document.getElementById("estadoCarga");

    if (!boton || !estado) return;

    cargando = true;

    if (!silencioso) {
        boton.disabled = true;
        boton.textContent = "Cargando...";
        estado.textContent = "Consultando información...";
    }

    try {

        const respuesta = await fetch(API_ESCALADAS, {
            method: "GET",
            headers: { "Accept": "application/json" },
            cache: "no-store",
            credentials: "same-origin"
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

        const datos = await respuesta.json();

        registrosEscaladas = extraerRegistros(datos);

        buscar();   // aplica el filtro actual y dibuja la tabla

        const hora = new Date().toLocaleTimeString("es-MX");

        estado.textContent =
            (silencioso ? "Actualizada automáticamente a las " : "Actualizada a las ") +
            hora + " · " + registrosEscaladas.length + " registros.";

        await revisarCambiosPortal(true);   // guarda la firma actual

    } catch (error) {

        console.error("Error al cargar ESCALADAS B:", error);

        estado.textContent = "No fue posible obtener la información: " + error.message;

        registrosEscaladas = [];
        registrosFiltrados = [];

        mostrarTabla([]);

    } finally {

        cargando = false;

        boton.disabled = false;
        boton.textContent = "↻ Actualizar tabla";
    }
}


/* =========================================================
   ACTUALIZACIÓN AUTOMÁTICA
   Cada pocos segundos pregunta si cambió "INFORMACION DEL PORTAL".
   Solo si cambió, vuelve a cargar la tabla.
========================================================= */

const INTERVALO_REVISION_MS = 10000;

async function revisarCambiosPortal(soloGuardar = false) {

    try {

        const respuesta = await fetch(API_ESCALADAS + "/version", {
            headers: { "Accept": "application/json" },
            cache: "no-store",
            credentials: "same-origin"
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
            await cargarEscaladasB(true);
        }

    } catch (error) {
        console.error("Error al revisar cambios del portal:", error);
    }
}

function iniciarActualizacionAutomatica() {

    setInterval(function() {

        if (document.hidden || cargando) return;

        revisarCambiosPortal();

    }, INTERVALO_REVISION_MS);

    // Al volver a la pestaña, revisa de inmediato.
    document.addEventListener("visibilitychange", function() {
        if (!document.hidden) revisarCambiosPortal();
    });
}


/* =========================================================
   INICIALIZAR
========================================================= */

document.addEventListener("DOMContentLoaded", function() {

    cargarUsuarioPortal();
    configurarUsuario();
    configurarCerrarSesion();
    marcarPaginaActual();
    configurarBuscador();

    const btnActualizar = document.getElementById("btnActualizar");

    if (btnActualizar) {
        btnActualizar.addEventListener("click", function() {
            cargarEscaladasB(false);
        });
    }

    cargarEscaladasB(false);

    iniciarActualizacionAutomatica();
});