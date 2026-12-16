
"use strict";

/* =========================================================
   CONFIGURACIÓN GENERAL
========================================================= */

const API_FILTROS = "/api/filtros";
const INTERVALO_ACTUALIZACION_FILTROS = 30000;

let registrosPortalFiltros = [];
let filasManualesFiltros = [];
let cargandoFiltros = false;

/* =========================================================
   ELEMENTOS HTML
========================================================= */

const logoUsuario = document.getElementById("logoUsuario");
const menuUsuario = document.getElementById("menuUsuario");

const btnCerrarSesionPortal = document.getElementById(
    "btnCerrarSesionPortal"
);

const nombreUsuarioPortal = document.getElementById(
    "nombreUsuarioPortal"
);

const rolUsuarioPortal = document.getElementById(
    "rolUsuarioPortal"
);

const cuerpoTablaFiltros = document.getElementById(
    "cuerpoTablaFiltros"
);

const btnAgregarFila = document.getElementById(
    "btnAgregarFila"
);

const campoBuscar = document.getElementById("buscar");

/* =========================================================
   COLUMNAS DE FILTROS
   Corresponden a los campos de public.filtros
========================================================= */

const COLUMNAS_FILTROS = [
    { nombre: "ESTATUS", campo: "estatus" },
    { nombre: "COPES", campo: "copes" },
    { nombre: "TAREA", campo: "tarea" },
    { nombre: "FOLIO", campo: "folio" },
    { nombre: "ESTATUS", campo: "estatus_tmx" },
    { nombre: "ETAPA TMX", campo: "etapa_tmx" },
    { nombre: "ETAPA RNUM", campo: "etapa_rnum" },
    { nombre: "EMPRESA", campo: "empresa" },
    { nombre: "TELÉFONO", campo: "telefono" },
    { nombre: "TELEFONOSF", campo: "telefonosf" },
    { nombre: "TERMINAL", campo: "terminal" },
    { nombre: "FOLIO TELMEX", campo: "folio_telmex" },
    { nombre: "DILL", campo: "dill" },
    { nombre: "REINCIDENCIA", campo: "reincidencia" },
    { nombre: "MIGRADO", campo: "migrado" },
    { nombre: "ESTADO", campo: "estado" },
    { nombre: "COMENTARIOS", campo: "comentarios" },
    { nombre: "GEOREFERENCIAS", campo: "georeferencias" },
    { nombre: "FECHA", campo: "fecha" },
    { nombre: "TERMINA", campo: "termina" },
    { nombre: "DISTRITO", campo: "distrito" },
    { nombre: "ZONA", campo: "zona" },
    { nombre: "DESCRIPCIÓN", campo: "descripcion" }
];

/* =========================================================
   CARGAR USUARIO
========================================================= */

function cargarUsuarioPortal() {

    const usuarioGuardado = localStorage.getItem(
        "usuarioActivo"
    );

    if (!usuarioGuardado) return;

    try {

        const usuario = JSON.parse(usuarioGuardado);

        if (nombreUsuarioPortal && usuario.nombre) {
            nombreUsuarioPortal.textContent = usuario.nombre;
        }

        if (rolUsuarioPortal && usuario.rol) {
            rolUsuarioPortal.textContent = usuario.rol;
        }

    } catch (error) {

        console.error(
            "[FILTROS] Error al cargar usuario:",
            error
        );
    }
}

/* =========================================================
   MENÚ DE NAVEGACIÓN
========================================================= */

function seleccionarMenu(elemento) {

    document.querySelectorAll(".item-menu").forEach(item => {
        item.classList.remove("activo");
    });

    elemento.classList.add("activo");
}

function marcarPaginaActual() {

    const paginaActual = decodeURIComponent(
        window.location.pathname
    ).split("/").pop().toLowerCase().trim();

    document.querySelectorAll(".item-menu").forEach(item => {

        const href = item.getAttribute("href");

        if (!href) return;

        const enlace = decodeURIComponent(href)
            .split("/")
            .pop()
            .toLowerCase()
            .trim();

        item.classList.toggle(
            "activo",
            enlace === paginaActual
        );
    });
}

function configurarAnimacionMenu() {

    const botonesMenu = document.querySelectorAll(
        ".panel-menu .item-menu"
    );

    botonesMenu.forEach(boton => {

        boton.addEventListener("mouseenter", function() {

            this.style.transform = "translateX(5px)";

            this.style.boxShadow =
                "0 2px 6px rgba(0, 0, 0, 0.12)";
        });

        boton.addEventListener("mouseleave", function() {

            this.style.transform = "";
            this.style.boxShadow = "";
        });

        boton.addEventListener("mousedown", function() {

            this.style.transform =
                "translateX(3px) scale(0.98)";
        });

        boton.addEventListener("mouseup", function() {

            this.style.transform = "translateX(5px)";
        });

        boton.addEventListener("click", function() {

            seleccionarMenu(this);
        });
    });
}

/* =========================================================
   MENÚ DE USUARIO
========================================================= */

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

/* =========================================================
   CERRAR SESIÓN
========================================================= */

function configurarCerrarSesion() {

    if (!btnCerrarSesionPortal) return;

    btnCerrarSesionPortal.addEventListener("click", function() {

        sessionStorage.clear();

        localStorage.removeItem("usuarioActivo");

        window.location.href = "login.html";
    });
}

/* =========================================================
   NORMALIZAR VALORES
========================================================= */

function normalizarValorFiltro(valor) {

    if (valor === null || valor === undefined) {
        return "";
    }

    if (typeof valor === "object") {
        return JSON.stringify(valor);
    }

    return String(valor).trim();
}

/* =========================================================
   EXTRAER REGISTROS DE LA RESPUESTA
========================================================= */

function extraerRegistrosFiltros(respuesta) {

    if (Array.isArray(respuesta)) {
        return respuesta;
    }

    if (!respuesta || typeof respuesta !== "object") {
        return [];
    }

    const posiblesListas = [
        respuesta.registros,
        respuesta.data,
        respuesta.datos,
        respuesta.resultados,
        respuesta.rows,
        respuesta.informacion,
        respuesta.informacion_portal
    ];

    for (const lista of posiblesListas) {

        if (Array.isArray(lista)) {
            return lista;
        }

        if (
            lista &&
            typeof lista === "object" &&
            Array.isArray(lista.registros)
        ) {
            return lista.registros;
        }
    }

    console.error(
        "[FILTROS] Formato de respuesta no reconocido:",
        respuesta
    );

    return [];
}

/* =========================================================
   CARGAR INFORMACIÓN DESDE POSTGRESQL
========================================================= */

async function cargarInformacionFiltros() {

    if (!cuerpoTablaFiltros || cargandoFiltros) return;

    cargandoFiltros = true;

    const teniaRegistros = registrosPortalFiltros.length > 0;

    if (!teniaRegistros) {

        cuerpoTablaFiltros.innerHTML = `
            <tr>
                <td colspan="23">
                    Cargando información...
                </td>
            </tr>
        `;
    }

    try {

        const respuesta = await fetch(API_FILTROS, {
            method: "GET",

            headers: {
                "Accept": "application/json"
            },

            credentials: "same-origin",

            cache: "no-store"
        });

        if (!respuesta.ok) {

            const mensaje = await respuesta.text();

            throw new Error(
                `HTTP ${respuesta.status}: ${mensaje}`
            );
        }

        const datos = await respuesta.json();

        const nuevosRegistros = extraerRegistrosFiltros(datos);

        registrosPortalFiltros = nuevosRegistros;

        console.log(
            "[FILTROS] Registros recibidos:",
            registrosPortalFiltros.length
        );

        if (registrosPortalFiltros.length > 0) {

            console.log(
                "[FILTROS] Primer registro:",
                registrosPortalFiltros[0]
            );
        }

        renderizarTablaFiltros();

    } catch (error) {

        console.error(
            "[FILTROS] Error al consultar la API:",
            error
        );

        if (!teniaRegistros) {

            cuerpoTablaFiltros.innerHTML = `
                <tr>
                    <td colspan="23">
                        No fue posible cargar la información.
                        Verifica la conexión con PostgreSQL.
                    </td>
                </tr>
            `;
        }

    } finally {

        cargandoFiltros = false;
    }
}

/* =========================================================
   CREAR FILA CON INFORMACIÓN DEL PORTAL
========================================================= */

function crearFilaPortalFiltro(registro) {

    const fila = document.createElement("tr");

    COLUMNAS_FILTROS.forEach((columna, indice) => {

        const celda = document.createElement("td");

        const valor = columna.campo
            ? registro[columna.campo]
            : "";

        const texto = normalizarValorFiltro(valor);

        celda.textContent = texto;
        celda.title = texto;

        if (indice === 22) {
            celda.style.textAlign = "left";
        }

        fila.appendChild(celda);
    });

    fila.dataset.origen = "portal";

    return fila;
}

/* =========================================================
   CREAR FILA MANUAL EDITABLE
========================================================= */

function crearFilaManualFiltro(registro = null) {

    const fila = document.createElement("tr");

    fila.classList.add("fila-manual-filtros");

    COLUMNAS_FILTROS.forEach((columna, indice) => {

        const celda = document.createElement("td");

        const valor = registro
            ? normalizarValorFiltro(registro[indice])
            : "";

        let campo;

        if (indice === 22) {

            campo = document.createElement("textarea");

            campo.className = "campo-descripcion";

            campo.rows = 2;

        } else {

            campo = document.createElement("input");

            campo.type = "text";
        }

        campo.value = valor;

        campo.placeholder = columna.nombre;

        campo.dataset.columna = indice;

        celda.appendChild(campo);

        fila.appendChild(celda);
    });

    fila.dataset.origen = "manual";

    return fila;
}

/* =========================================================
   RECUPERAR FILAS MANUALES
========================================================= */

function recuperarFilasManualesFiltros() {

    if (!cuerpoTablaFiltros) return;

    const filas = cuerpoTablaFiltros.querySelectorAll(
        ".fila-manual-filtros"
    );

    filasManualesFiltros = Array.from(filas, fila => {

        const campos = fila.querySelectorAll(
            "input, textarea"
        );

        return Array.from(
            campos,
            campo => campo.value
        );
    });
}

/* =========================================================
   AGREGAR FILA MANUAL
========================================================= */

function agregarRegistroFiltro() {

    recuperarFilasManualesFiltros();

    filasManualesFiltros.push(
        Array(COLUMNAS_FILTROS.length).fill("")
    );

    renderizarTablaFiltros();

    const filas = cuerpoTablaFiltros.querySelectorAll(
        ".fila-manual-filtros"
    );

    const ultimaFila = filas[filas.length - 1];

    if (ultimaFila) {

        ultimaFila.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
        const primerCampo = ultimaFila.querySelector("input");

        if (primerCampo) {
            primerCampo.focus();
        }
    }
}
function renderizarTablaFiltros() {

    if (!cuerpoTablaFiltros) return;

    recuperarFilasManualesFiltros();

    cuerpoTablaFiltros.innerHTML = "";

    const fragmento = document.createDocumentFragment();

    registrosPortalFiltros.forEach(registro => {

        fragmento.appendChild(
            crearFilaPortalFiltro(registro)
        );
    });

    filasManualesFiltros.forEach(registro => {

        fragmento.appendChild(
            crearFilaManualFiltro(registro)
        );
    });

    if (
        registrosPortalFiltros.length === 0 &&
        filasManualesFiltros.length === 0
    ) {

        const fila = document.createElement("tr");

        const celda = document.createElement("td");

        celda.colSpan = COLUMNAS_FILTROS.length;

        celda.textContent = "No hay registros disponibles.";

        fila.appendChild(celda);

        fragmento.appendChild(fila);
    }

    cuerpoTablaFiltros.appendChild(fragmento);

    aplicarBusquedaTablaFiltros();
}
function buscarMenu(texto) {

    const termino = texto.toLowerCase().trim();

    document.querySelectorAll(".item-menu").forEach(elemento => {

        const contenido = elemento.textContent.toLowerCase();

        elemento.style.display =
            contenido.includes(termino) ? "flex" : "none";
    });
}
function aplicarBusquedaTablaFiltros() {

    if (!cuerpoTablaFiltros) return;

    const termino = campoBuscar
        ? campoBuscar.value.toLowerCase().trim()
        : "";

    const filas = cuerpoTablaFiltros.querySelectorAll("tr");

    filas.forEach(fila => {

        const contenido = fila.textContent.toLowerCase();

        const valoresEditables = Array.from(
            fila.querySelectorAll("input, textarea")
        )
            .map(campo => campo.value.toLowerCase())
            .join(" ");

        const coincide =
            contenido.includes(termino) ||
            valoresEditables.includes(termino);

        fila.style.display = coincide ? "" : "none";
    });
}

function buscar() {

    if (!campoBuscar) return;

    const texto = campoBuscar.value;

    aplicarBusquedaTablaFiltros();

    if (texto.toLowerCase().startsWith("menu:")) {

        buscarMenu(texto.substring(5));

    } else {

        document.querySelectorAll(".item-menu").forEach(elemento => {

            elemento.style.display = "flex";
        });
    }
}
function configurarBuscador() {

    if (!campoBuscar) return;

    campoBuscar.addEventListener("input", buscar);

    campoBuscar.addEventListener("keydown", function(event) {

        if (event.key === "Enter") {
            buscar();
        }
    });

    const boton = document.querySelector(".btn-lupa");

    if (boton) {
        boton.addEventListener("click", buscar);
    }
}
function configurarBotonAgregar() {

    if (!btnAgregarFila) return;

    btnAgregarFila.addEventListener(
        "click",
        agregarRegistroFiltro
    );
}

document.addEventListener("DOMContentLoaded", function() {
    console.log("[FILTROS] Inicializando módulo...");
    cargarUsuarioPortal();
    configurarUsuario();
    configurarCerrarSesion();
    marcarPaginaActual();
    configurarAnimacionMenu();
    configurarBuscador();
    configurarBotonAgregar();
    cargarInformacionFiltros();
    setInterval(
        cargarInformacionFiltros,
        INTERVALO_ACTUALIZACION_FILTROS
    );
});
window.buscar = buscar;
window.cargarInformacionFiltros =
    cargarInformacionFiltros;
window.agregarRegistroFiltro =
    agregarRegistroFiltro;
window.renderizarTablaFiltros =
    renderizarTablaFiltros;
