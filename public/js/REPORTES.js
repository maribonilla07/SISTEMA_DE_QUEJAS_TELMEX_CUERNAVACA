
"use strict";

/* =========================================================
   CONFIGURACIÓN
========================================================= */

const API_REPORTES = "/api/reportes";

let registrosReportes = [];
let registrosFiltrados = [];
let registrosCerrados = [];
let registrosPrioritarios = [];

let cargandoReportes = false;


/* =========================================================
   ELEMENTOS HTML
========================================================= */

const fechaInicio = document.getElementById("fechaInicio");
const fechaFin = document.getElementById("fechaFin");
const filtroCope = document.getElementById("filtroCope");

const btnFiltrarReportes =
    document.getElementById("btnFiltrarReportes");

const btnLimpiarReportes =
    document.getElementById("btnLimpiarReportes");

const btnGenerarPDF =
    document.getElementById("btnGenerarPDF");

const buscarReportes =
    document.getElementById("buscar");

const tablaResumenCope =
    document.getElementById("tablaResumenCope");

const tablaPrioridad =
    document.getElementById("tablaPrioridad");

const tablaHistorial =
    document.getElementById("tablaHistorial");

const mensajeReportes =
    document.getElementById("mensajeReportes");


/* =========================================================
   UTILIDADES
========================================================= */

function escaparHTML(valor) {

    return String(valor ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function obtenerFechaLocal(fecha = new Date()) {

    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");

    return `${anio}-${mes}-${dia}`;
}


function convertirFecha(valor) {

    if (!valor) {
        return null;
    }

    const texto = String(valor).trim();

    // Formato ISO: YYYY-MM-DD
    let coincidencia = texto.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})/
    );

    if (coincidencia) {

        const anio = Number(coincidencia[1]);
        const mes = Number(coincidencia[2]) - 1;
        const dia = Number(coincidencia[3]);

        const fecha = new Date(anio, mes, dia);

        return Number.isNaN(fecha.getTime()) ? null : fecha;
    }

    // Formato DD/MM/YYYY o DD-MM-YYYY
    coincidencia = texto.match(
        /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/
    );

    if (coincidencia) {

        const dia = Number(coincidencia[1]);
        const mes = Number(coincidencia[2]) - 1;
        const anio = Number(coincidencia[3]);

        const fecha = new Date(anio, mes, dia);

        return Number.isNaN(fecha.getTime()) ? null : fecha;
    }

    return null;
}


function formatearFecha(valor) {

    const fecha = convertirFecha(valor);

    if (!fecha) {
        return "Sin fecha";
    }

    return fecha.toLocaleDateString("es-MX", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
}


function normalizarTexto(valor) {

    return String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
}


function obtenerCope(registro) {

    const nombre = registro.catdesccope || "";
    const siglas = registro.catsiglascope || "";

    return String(nombre || siglas || "Sin COPE").trim();
}


function normalizarCope(valor) {

    const texto = normalizarTexto(valor);

    if (texto.includes("cuautla")) return "cuautla";
    if (texto.includes("diana")) return "diana";
    if (texto.includes("zepeda")) return "zepeda";
    if (texto.includes("jojutla")) return "jojutla";

    return texto;
}


function obtenerFolio(registro) {

    return registro.folio ||
           registro.id_queja ||
           "Sin folio";
}


function obtenerFechaCierre(registro) {

    return registro.f_cer || null;
}


function tieneFechaCierre(registro) {

    return Boolean(obtenerFechaCierre(registro));
}


function obtenerPrioridad(registro) {

    return registro.nbrepriori ||
           registro.dttopriori ||
           "Sin clasificar";
}


/*
   La clasificación automática es provisional.
   Solo reconoce etiquetas explícitas.
   No interpreta códigos numéricos desconocidos.
*/

function esPrioritaria(registro) {

    const nombre = normalizarTexto(registro.nbrepriori);
    const dato = normalizarTexto(registro.dttopriori);

    const texto = `${nombre} ${dato}`;

    return (
        texto.includes("prioridad") ||
        texto.includes("prioritario") ||
        texto.includes("urgente") ||
        texto.includes("critica") ||
        texto.includes("critico") ||
        texto.includes("alta")
    );
}


function mostrarMensajeReportes(mensaje, tipo = "info") {

    if (!mensajeReportes) {
        return;
    }

    mensajeReportes.textContent = mensaje;
    mensajeReportes.className = "mensaje-reportes";

    if (tipo === "error") {
        mensajeReportes.classList.add("error");
    } else if (tipo === "exito") {
        mensajeReportes.classList.add("exito");
    }
}


function mostrarCargando() {

    if (tablaResumenCope) {
        tablaResumenCope.innerHTML = `
            <tr>
                <td colspan="3">Cargando información...</td>
            </tr>
        `;
    }

    if (tablaPrioridad) {
        tablaPrioridad.innerHTML = `
            <tr>
                <td colspan="4">Cargando información...</td>
            </tr>
        `;
    }

    if (tablaHistorial) {
        tablaHistorial.innerHTML = `
            <tr>
                <td colspan="4">Cargando información...</td>
            </tr>
        `;
    }
}


/* =========================================================
   CONSULTAR API
========================================================= */

async function cargarReportes() {

    if (cargandoReportes) {
        return;
    }

    cargandoReportes = true;

    try {

        mostrarCargando();

        const respuesta = await fetch(API_REPORTES, {
            method: "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            },
            cache: "no-store"
        });

        const datos = await respuesta.json();

        if (!respuesta.ok || !datos.ok) {

            throw new Error(
                datos.mensaje ||
                datos.error ||
                "No se pudo consultar la información."
            );
        }

        registrosReportes = Array.isArray(datos.registros)
            ? datos.registros
            : [];

        console.log(
            "[REPORTES] Registros recibidos:",
            registrosReportes.length
        );

        aplicarFiltrosReportes();

        mostrarMensajeReportes(
            `Información cargada correctamente. Registros recibidos: ${registrosReportes.length}.`,
            "exito"
        );

    } catch (error) {

        console.error("[ERROR REPORTES]", error);

        mostrarMensajeReportes(
            error.message || "No fue posible cargar los reportes.",
            "error"
        );

        if (tablaResumenCope) {
            tablaResumenCope.innerHTML = `
                <tr><td colspan="3">No se pudo cargar la información.</td></tr>
            `;
        }

        if (tablaPrioridad) {
            tablaPrioridad.innerHTML = `
                <tr><td colspan="4">No se pudo cargar la información.</td></tr>
            `;
        }

        if (tablaHistorial) {
            tablaHistorial.innerHTML = `
                <tr><td colspan="4">No se pudo cargar la información.</td></tr>
            `;
        }

    } finally {

        cargandoReportes = false;
    }
}


/* =========================================================
   FILTROS
========================================================= */

function aplicarFiltrosReportes() {

    const inicio = fechaInicio?.value || "";
    const fin = fechaFin?.value || "";
    const copeSeleccionado = filtroCope?.value || "todos";

    const busqueda = normalizarTexto(
        buscarReportes?.value || ""
    );

    registrosFiltrados = registrosReportes.filter(registro => {

        const cope = normalizarCope(obtenerCope(registro));

        // Filtro por COPE
        if (
            copeSeleccionado !== "todos" &&
            cope !== normalizarCope(copeSeleccionado)
        ) {
            return false;
        }

        /*
          Se utiliza la fecha de cierre cuando existe.
          Si no existe, se usa fecha y después f_gen.
          Esto permite que las incidencias sin cierre
          también aparezcan en la lista de prioridades.
        */

        const fechaReferencia =
            registro.f_cer ||
            registro.fecha ||
            registro.f_gen;

        const fechaRegistro = convertirFecha(fechaReferencia);

        if (inicio) {

            const fechaInicial = convertirFecha(inicio);

            if (
                fechaInicial &&
                (!fechaRegistro || fechaRegistro < fechaInicial)
            ) {
                return false;
            }
        }

        if (fin) {

            const fechaFinal = convertirFecha(fin);

            if (
                fechaFinal &&
                (!fechaRegistro || fechaRegistro > fechaFinal)
            ) {
                return false;
            }
        }

        // Búsqueda general
        if (busqueda) {

            const contenido = normalizarTexto([
                registro.id_queja,
                registro.folio,
                registro.catdesccope,
                registro.catsiglascope,
                registro.estado,
                registro.etapa,
                registro.dttopriori,
                registro.nbrepriori
            ].join(" "));

            if (!contenido.includes(busqueda)) {
                return false;
            }
        }

        return true;
    });

    // Registros con fecha de cierre
    registrosCerrados = registrosFiltrados.filter(
        tieneFechaCierre
    );

    // Registros prioritarios
    registrosPrioritarios = registrosFiltrados.filter(
        esPrioritaria
    );

    actualizarIndicadores();
    actualizarComparacion();
    actualizarResumenCope();
    actualizarTablaPrioridad();
    actualizarHistorial();

    console.log("[REPORTES] Filtrados:", registrosFiltrados.length);
    console.log("[REPORTES] Cerrados:", registrosCerrados.length);
    console.log("[REPORTES] Prioritarios:", registrosPrioritarios.length);
}


/* =========================================================
   INDICADORES
========================================================= */

function obtenerRegistrosDiarios(fechaObjetivo) {

    const fechaTexto = obtenerFechaLocal(fechaObjetivo);

    return registrosCerrados.filter(registro => {

        const fechaCierre = convertirFecha(
            obtenerFechaCierre(registro)
        );

        return fechaCierre &&
               obtenerFechaLocal(fechaCierre) === fechaTexto;
    });
}


function actualizarIndicadores() {

    const hoy = new Date();

    const ayer = new Date(hoy);
    ayer.setDate(ayer.getDate() - 1);

    const totalHoy = obtenerRegistrosDiarios(hoy).length;
    const totalAyer = obtenerRegistrosDiarios(ayer).length;

    const totalPrioridad = registrosPrioritarios.length;

    const elementoHoy = document.getElementById("resueltasHoy");
    const elementoAyer = document.getElementById("resueltasAyer");
    const elementoPrioridad = document.getElementById("totalPrioridad");
    const elementoVariacion = document.getElementById("variacionDiaria");

    if (elementoHoy) {
        elementoHoy.textContent = totalHoy;
    }

    if (elementoAyer) {
        elementoAyer.textContent = totalAyer;
    }

    if (elementoPrioridad) {
        elementoPrioridad.textContent = totalPrioridad;
    }

    if (elementoVariacion) {

        let variacion = 0;

        if (totalAyer > 0) {

            variacion = (
                (totalHoy - totalAyer) / totalAyer
            ) * 100;

        } else if (totalHoy > 0) {

            variacion = 100;
        }

        const signo = variacion > 0 ? "+" : "";

        elementoVariacion.textContent =
            `${signo}${variacion.toFixed(1)}%`;
    }
}


/* =========================================================
   COMPARACIÓN DIARIA
========================================================= */

function actualizarComparacion() {

    const hoy = new Date();

    const ayer = new Date(hoy);
    ayer.setDate(ayer.getDate() - 1);

    const totalHoy = obtenerRegistrosDiarios(hoy).length;
    const totalAyer = obtenerRegistrosDiarios(ayer).length;

    const maximo = Math.max(totalHoy, totalAyer, 1);

    const porcentajeHoy = (totalHoy / maximo) * 100;
    const porcentajeAyer = (totalAyer / maximo) * 100;

    const barraHoy = document.getElementById("barraHoy");
    const barraAyer = document.getElementById("barraAyer");

    const textoHoy = document.getElementById("textoBarraHoy");
    const textoAyer = document.getElementById("textoBarraAyer");

    if (barraHoy) {
        barraHoy.style.width = `${porcentajeHoy}%`;
    }

    if (barraAyer) {
        barraAyer.style.width = `${porcentajeAyer}%`;
    }

    if (textoHoy) {
        textoHoy.textContent = totalHoy;
    }

    if (textoAyer) {
        textoAyer.textContent = totalAyer;
    }
}


/* =========================================================
   RESUMEN POR COPE
========================================================= */

function actualizarResumenCope() {

    if (!tablaResumenCope) {
        return;
    }

    const resumen = {};

    registrosCerrados.forEach(registro => {

        const cope = obtenerCope(registro);

        if (!resumen[cope]) {
            resumen[cope] = {
                resueltas: 0,
                prioridad: 0
            };
        }

        resumen[cope].resueltas++;

        if (esPrioritaria(registro)) {
            resumen[cope].prioridad++;
        }
    });

    const copes = Object.keys(resumen).sort();

    if (copes.length === 0) {

        tablaResumenCope.innerHTML = `
            <tr>
                <td colspan="3">No hay incidencias cerradas para los filtros seleccionados.</td>
            </tr>
        `;

        return;
    }

    tablaResumenCope.innerHTML = copes.map(cope => {

        const datos = resumen[cope];

        return `
            <tr>
                <td>${escaparHTML(cope)}</td>
                <td>${datos.resueltas}</td>
                <td>${datos.prioridad}</td>
            </tr>
        `;

    }).join("");
}


/* =========================================================
   TABLA DE INCIDENCIAS PRIORITARIAS
========================================================= */

function actualizarTablaPrioridad() {

    if (!tablaPrioridad) {
        return;
    }

    if (registrosPrioritarios.length === 0) {

        tablaPrioridad.innerHTML = `
            <tr>
                <td colspan="4">No se encontraron incidencias prioritarias.</td>
            </tr>
        `;

        return;
    }

    tablaPrioridad.innerHTML = registrosPrioritarios.map(registro => {

        const folio = obtenerFolio(registro);
        const cope = obtenerCope(registro);
        const fecha = formatearFecha(registro.f_cer);
        const prioridad = obtenerPrioridad(registro);

        return `
            <tr>
                <td>${escaparHTML(folio)}</td>
                <td>${escaparHTML(cope)}</td>
                <td>${escaparHTML(fecha)}</td>
                <td>${escaparHTML(prioridad)}</td>
            </tr>
        `;

    }).join("");
}


/* =========================================================
   HISTORIAL DE INCIDENCIAS CERRADAS
========================================================= */

function actualizarHistorial() {

    if (!tablaHistorial) {
        return;
    }

    const historial = [...registrosCerrados].sort((a, b) => {

        const fechaA = convertirFecha(a.f_cer);
        const fechaB = convertirFecha(b.f_cer);

        return (fechaB?.getTime() || 0) -
               (fechaA?.getTime() || 0);
    });

    if (historial.length === 0) {

        tablaHistorial.innerHTML = `
            <tr>
                <td colspan="4">No hay incidencias con fecha de cierre para los filtros seleccionados.</td>
            </tr>
        `;

        return;
    }

    tablaHistorial.innerHTML = historial.map(registro => {

        const folio = obtenerFolio(registro);
        const cope = obtenerCope(registro);
        const fecha = formatearFecha(registro.f_cer);

        const estado = registro.estado ||
            "Con fecha de cierre";

        return `
            <tr>
                <td>${escaparHTML(folio)}</td>
                <td>${escaparHTML(cope)}</td>
                <td>${escaparHTML(fecha)}</td>
                <td>${escaparHTML(estado)}</td>
            </tr>
        `;

    }).join("");
}


/* =========================================================
   BÚSQUEDA
========================================================= */

function buscar() {

    aplicarFiltrosReportes();
}


/* =========================================================
   LIMPIAR FILTROS
========================================================= */

function limpiarFiltrosReportes() {

    if (fechaInicio) {
        fechaInicio.value = "";
    }

    if (fechaFin) {
        fechaFin.value = "";
    }

    if (filtroCope) {
        filtroCope.value = "todos";
    }

    if (buscarReportes) {
        buscarReportes.value = "";
    }

    aplicarFiltrosReportes();

    mostrarMensajeReportes(
        "Se limpiaron los filtros.",
        "exito"
    );
}


/* =========================================================
   GENERAR PDF
========================================================= */

function generarReportePDF() {

    if (!window.jspdf || !window.jspdf.jsPDF) {

        mostrarMensajeReportes(
            "No se encontró la biblioteca jsPDF.",
            "error"
        );

        return;
    }

    const { jsPDF } = window.jspdf;

    const pdf = new jsPDF("landscape");

    const fechaGeneracion = new Date().toLocaleString("es-MX");

    pdf.setFontSize(18);
    pdf.text("REPORTE DE INCIDENCIAS", 14, 18);

    pdf.setFontSize(10);
    pdf.text(
        `Fecha de generación: ${fechaGeneracion}`,
        14,
        26
    );

    pdf.text(
        `Registros consultados: ${registrosFiltrados.length}`,
        14,
        32
    );

    pdf.text(
        `Incidencias con fecha de cierre: ${registrosCerrados.length}`,
        14,
        38
    );

    pdf.text(
        `Incidencias prioritarias: ${registrosPrioritarios.length}`,
        14,
        44
    );
    let posicionY = 52;
    const resumen = {};
    registrosCerrados.forEach(registro => {
        const cope = obtenerCope(registro);
        if (!resumen[cope]) {
            resumen[cope] = {
                resueltas: 0,
                prioridad: 0
            };
        }
        resumen[cope].resueltas++;
        if (esPrioritaria(registro)) {
            resumen[cope].prioridad++;
        }
    });
    pdf.setFontSize(13);
    pdf.text("Resumen por COPE", 14, posicionY);
    if (typeof pdf.autoTable !== "function") {
        mostrarMensajeReportes(
            "No se encontró la biblioteca jsPDF-AutoTable.",
            "error"
        );
        return;
    }
    pdf.autoTable({
        startY: posicionY + 4,
        head: [["COPE", "Resueltas", "Prioridad"]],
        body: Object.entries(resumen).map(([cope, datos]) => [
            cope,
            datos.resueltas,
            datos.prioridad
        ]),
        theme: "grid"
    });
    posicionY = pdf.lastAutoTable.finalY + 12;
    pdf.setFontSize(13);
    pdf.text("Incidencias prioritarias", 14, posicionY);
    pdf.autoTable({
        startY: posicionY + 4,
        head: [["Folio", "COPE", "Fecha de cierre", "Prioridad"]],
        body: registrosPrioritarios.map(registro => [
            String(obtenerFolio(registro)),
            obtenerCope(registro),
            formatearFecha(registro.f_cer),
            String(obtenerPrioridad(registro))
        ]),
        theme: "grid",
        styles: {
            fontSize: 8
        }
    });
    posicionY = pdf.lastAutoTable.finalY + 12;
    if (posicionY > 170) {
        pdf.addPage();
        posicionY = 20;
    }
    pdf.setFontSize(13);
    pdf.text("Historial de incidencias con fecha de cierre", 14, posicionY);
    pdf.autoTable({
        startY: posicionY + 4,
        head: [["Folio", "COPE", "Fecha de cierre", "Estado"]],
        body: registrosCerrados.map(registro => [
            String(obtenerFolio(registro)),
            obtenerCope(registro),
            formatearFecha(registro.f_cer),
            String(registro.estado || "Con fecha de cierre")
        ]),
        theme: "grid",
        styles: {
            fontSize: 8
        }
    });

    pdf.save("Reporte_Incidencias_Telmex.pdf");

    mostrarMensajeReportes(
        "El reporte PDF se generó correctamente.",
        "exito"
    );
}
function inicializarReportes() {
    btnFiltrarReportes?.addEventListener(
        "click",
        aplicarFiltrosReportes
    );
    btnLimpiarReportes?.addEventListener(
        "click",
        limpiarFiltrosReportes
    );
    btnGenerarPDF?.addEventListener(
        "click",
        generarReportePDF
    );
    fechaInicio?.addEventListener(
        "change",
        aplicarFiltrosReportes
    );
    fechaFin?.addEventListener(
        "change",
        aplicarFiltrosReportes
    );
    filtroCope?.addEventListener(
        "change",
        aplicarFiltrosReportes
    );
    buscarReportes?.addEventListener(
        "input",
        buscar
    );
    cargarReportes();
}
window.buscar = buscar;
if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        inicializarReportes
    );
} else {
    inicializarReportes();
}
