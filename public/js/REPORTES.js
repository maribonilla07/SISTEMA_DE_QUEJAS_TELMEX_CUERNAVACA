const API_REPORTES = "/api/reportes";
let registrosReportes = [];
let registrosFiltrados = [];
function obtenerElemento(id) {
    return document.getElementById(id);
}

function obtenerFechaLocal(fecha = new Date()) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");

    return `${anio}-${mes}-${dia}`;
}

function normalizarTexto(valor) {
    return String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
}
function obtenerCampo(registro, nombres) {
    if (!registro) return "";

    const claves = Object.keys(registro);

    for (const nombre of nombres) {
        const clave = claves.find(
            k => normalizarTexto(k).replace(/[_\s-]/g, "") ===
                normalizarTexto(nombre).replace(/[_\s-]/g, "")
        );

        if (clave !== undefined && registro[clave] != null) {
            return registro[clave];
        }
    }

    return "";
}

function obtenerFechaRegistro(valor) {

    if (!valor) return "";

    const texto = String(valor).trim();

    let coincidencia;

    // DD/MM/YYYY o DD-MM-YYYY
    coincidencia = texto.match(
        /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/
    );

    if (coincidencia) {

        return [
            coincidencia[3],
            coincidencia[2].padStart(2, "0"),
            coincidencia[1].padStart(2, "0")
        ].join("-");
    }

    // YYYY-MM-DD o YYYY/MM/DD
    coincidencia = texto.match(
        /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/
    );

    if (coincidencia) {

        return [
            coincidencia[1],
            coincidencia[2].padStart(2, "0"),
            coincidencia[3].padStart(2, "0")
        ].join("-");
    }

    return "";
}
function obtenerFechaCierre(registro) {
    return obtenerFechaRegistro(
        obtenerCampo(registro, [
            "f_cer",
            "fecha_cierre",
            "fecha_cer"
        ])
    );
}
function obtenerFolio(registro) {
    return obtenerCampo(registro, [
        "folio",
        "id_queja",
        "numero_folio",
        "num_folio"
    ]) || "Sin folio";
}
function obtenerCope(registro) {
    return String(obtenerCampo(registro, [
        "catdesccope",
        "catDescCope",
        "catsiglascope",
        "catSiglasCope",
        "cope",
        "nombre_cope",
        "sede"
    ]) || "");
}

function normalizarCope(registro) {
    const nombre = normalizarTexto(obtenerCope(registro));

    if (nombre.includes("cuautla")) return "cuautla";
    if (nombre.includes("diana")) return "diana";
    if (nombre.includes("zepeda")) return "zepeda";
    if (nombre.includes("jojutla")) return "jojutla";

    return nombre;
}
function esPrioritaria(registro) {
    if (!registro) return false;

    const campos = Object.keys(registro);

    const camposPrioridad = campos.filter(campo =>
        /prioridad|urgencia|criticidad/i.test(campo)
    );

    for (const campo of camposPrioridad) {
        const valor = normalizarTexto(registro[campo]);

        if (
            valor === "prioridad" ||
            valor === "si" ||
            valor === "sí" ||
            valor === "1" ||
            valor === "true" ||
            valor === "urgente" ||
            valor === "critica" ||
            valor === "critico" ||
            valor === "alta"
        ) {
            return true;
        }
    }

    return false;
}
async function cargarReportes() {
    const mensaje = obtenerElemento("mensajeReportes");

    try {
        if (mensaje) {
            mensaje.textContent =
                "Consultando información de PostgreSQL...";
        }

        const respuesta = await fetch(API_REPORTES, {
            method: "GET",
            headers: {
                "Accept": "application/json"
            },
            cache: "no-store"
        });

        if (!respuesta.ok) {
            throw new Error(
                `Error HTTP ${respuesta.status}: no se pudo consultar el servidor.`
            );
        }

        const datos = await respuesta.json();
        let registros = [];

        if (Array.isArray(datos)) {
            registros = datos;
        } else if (Array.isArray(datos.registros)) {
            registros = datos.registros;
        } else if (Array.isArray(datos.data)) {
            registros = datos.data;
        } else if (Array.isArray(datos.datos)) {
            registros = datos.datos;
        } else {
            throw new Error(
                datos.mensaje ||
                datos.error ||
                "El servidor no devolvió una lista de registros."
            );
        }

        registrosReportes = registros;

        configurarFechasReportes();

        aplicarFiltrosReportes();

        if (mensaje) {
            mensaje.textContent =
                `Información actualizada correctamente. Registros recibidos: ${registrosReportes.length}.`;
        }

    } catch (error) {
        console.error("Error al cargar reportes:", error);

        if (mensaje) {
            mensaje.textContent =
                "Error al cargar los reportes: " + error.message;
        }
    }
}
function configurarFechasReportes() {
    const hoy = new Date();

    const ayer = new Date();
    ayer.setDate(ayer.getDate() - 1);

    obtenerElemento("fechaInicio").value =
        obtenerFechaLocal(ayer);

    obtenerElemento("fechaFin").value =
        obtenerFechaLocal(hoy);
}
function aplicarFiltrosReportes() {
    const inicio = obtenerElemento("fechaInicio").value;
    const fin = obtenerElemento("fechaFin").value;
    const cope = obtenerElemento("filtroCope").value;

    const mensaje = obtenerElemento("mensajeReportes");

    if (inicio && fin && inicio > fin) {
        mensaje.textContent =
            "La fecha inicial no puede ser posterior a la fecha final.";

        return;
    }

    registrosFiltrados = registrosReportes.filter(registro => {
        const fecha = obtenerFechaCierre(registro);

        const coincideFecha =
            fecha !== "" &&
            (!inicio || fecha >= inicio) &&
            (!fin || fecha <= fin);

        const copeRegistro = normalizarCope(registro);

        const coincideCope =
            cope === "todos" ||
            copeRegistro.includes(cope);

        return coincideFecha && coincideCope;
    });

    actualizarIndicadores();
    actualizarComparacion();
    actualizarResumenCope();
    actualizarTablaPrioridad();
    actualizarHistorial();
}
function obtenerRegistrosDiarios() {
    const hoy = obtenerFechaLocal();

    const fechaAyer = new Date();
    fechaAyer.setDate(fechaAyer.getDate() - 1);

    const ayer = obtenerFechaLocal(fechaAyer);

    const cope = obtenerElemento("filtroCope").value;

    const datos = registrosReportes.filter(registro => {
        return cope === "todos" ||
            normalizarCope(registro).includes(cope);
    });

    return {
        hoy: datos.filter(registro =>
            obtenerFechaCierre(registro) === hoy
        ),

        ayer: datos.filter(registro =>
            obtenerFechaCierre(registro) === ayer
        )
    };
}
function actualizarIndicadores() {
    const diarios = obtenerRegistrosDiarios();

    const hoyTotal = diarios.hoy.length;
    const ayerTotal = diarios.ayer.length;

    const prioridades = registrosFiltrados.filter(
        esPrioritaria
    ).length;

    obtenerElemento("resueltasHoy").textContent =
        hoyTotal;

    obtenerElemento("resueltasAyer").textContent =
        ayerTotal;

    obtenerElemento("totalPrioridad").textContent =
        prioridades;

    let variacion = 0;

    if (ayerTotal > 0) {
        variacion =
            ((hoyTotal - ayerTotal) / ayerTotal) * 100;
    } else if (hoyTotal > 0) {
        variacion = 100;
    }

    const texto =
        (variacion > 0 ? "+" : "") +
        variacion.toFixed(1) + "%";

    obtenerElemento("variacionDiaria").textContent =
        texto;
}
function actualizarComparacion() {
    const diarios = obtenerRegistrosDiarios();

    const totalHoy = diarios.hoy.length;
    const totalAyer = diarios.ayer.length;

    const maximo = Math.max(totalHoy, totalAyer, 1);

    obtenerElemento("barraHoy").style.width =
        (totalHoy / maximo * 100) + "%";

    obtenerElemento("barraAyer").style.width =
        (totalAyer / maximo * 100) + "%";

    obtenerElemento("textoBarraHoy").textContent =
        totalHoy;

    obtenerElemento("textoBarraAyer").textContent =
        totalAyer;
}


/* =========================================================
   RESUMEN POR COPE
========================================================= */

function actualizarResumenCope() {
    const copes = [
        "cuautla",
        "diana",
        "zepeda",
        "jojutla"
    ];

    const nombres = {
        cuautla: "Cuautla",
        diana: "Diana",
        zepeda: "Zepeda",
        jojutla: "Jojutla"
    };

    const cuerpo = obtenerElemento("tablaResumenCope");

    cuerpo.innerHTML = "";

    copes.forEach(cope => {
        const registros = registrosFiltrados.filter(
            registro => normalizarCope(registro) === cope
        );

        const prioridades = registros.filter(
            esPrioritaria
        ).length;

        const fila = document.createElement("tr");

        const celdaNombre = document.createElement("td");
        const celdaResueltas = document.createElement("td");
        const celdaPrioridad = document.createElement("td");

        celdaNombre.textContent = nombres[cope];
        celdaResueltas.textContent = registros.length;
        celdaPrioridad.textContent = prioridades;

        fila.append(
            celdaNombre,
            celdaResueltas,
            celdaPrioridad
        );

        cuerpo.appendChild(fila);
    });
}
function actualizarTablaPrioridad() {
    const cuerpo = obtenerElemento("tablaPrioridad");

    cuerpo.innerHTML = "";

    const prioridades = registrosFiltrados.filter(
        esPrioritaria
    );

    if (prioridades.length === 0) {
        cuerpo.innerHTML = `
            <tr>
                <td colspan="4">
                    No se encontraron incidencias prioritarias.
                </td>
            </tr>
        `;

        return;
    }

    prioridades.forEach(registro => {
        const fila = document.createElement("tr");

        const valores = [
            obtenerFolio(registro),
            obtenerCope(registro),
            obtenerFechaCierre(registro),
            "Prioridad"
        ];

        valores.forEach((valor, indice) => {
            const celda = document.createElement("td");

            if (indice === 3) {
                const etiqueta = document.createElement("span");
                etiqueta.className = "etiqueta-prioridad";
                etiqueta.textContent = valor;
                celda.appendChild(etiqueta);
            } else {
                celda.textContent = valor;
            }

            fila.appendChild(celda);
        });

        cuerpo.appendChild(fila);
    });
}
function actualizarHistorial() {
    const cuerpo = obtenerElemento("tablaHistorial");

    cuerpo.innerHTML = "";

    if (registrosFiltrados.length === 0) {
        cuerpo.innerHTML = `
            <tr>
                <td colspan="4">
                    No existen incidencias cerradas en este periodo.
                </td>
            </tr>
        `;

        return;
    }

    registrosFiltrados.forEach(registro => {
        const fila = document.createElement("tr");

        const valores = [
            obtenerFolio(registro),
            obtenerCope(registro),
            obtenerFechaCierre(registro),
            "Cerrada"
        ];

        valores.forEach(valor => {
            const celda = document.createElement("td");
            celda.textContent = valor;
            fila.appendChild(celda);
        });

        cuerpo.appendChild(fila);
    });
}
function generarReportePDF() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert("No se encontró la biblioteca jsPDF.");
        return;
    }

    const { jsPDF } = window.jspdf;

    const pdf = new jsPDF("p", "mm", "a4");

    if (typeof pdf.autoTable !== "function") {
        alert("No se encontró la extensión jsPDF-AutoTable.");
        return;
    }

    const fecha = obtenerFechaLocal();

    const inicio = obtenerElemento("fechaInicio").value;
    const fin = obtenerElemento("fechaFin").value;

    const cope = obtenerElemento("filtroCope")
        .selectedOptions[0].text;

    const hoy = obtenerElemento("resueltasHoy").textContent;
    const ayer = obtenerElemento("resueltasAyer").textContent;
    const prioridad = obtenerElemento("totalPrioridad").textContent;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);

    pdf.text("TELMEX - REPORTE DE INCIDENCIAS", 14, 18);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);

    pdf.text("Área: Telecomunicaciones", 14, 27);
    pdf.text("Fecha de generación: " + fecha, 14, 33);
    pdf.text("Periodo: " + inicio + " al " + fin, 14, 39);
    pdf.text("COPE: " + cope, 14, 45);

    pdf.setFont("helvetica", "bold");
    pdf.text("RESUMEN GENERAL", 14, 57);

    pdf.setFont("helvetica", "normal");

    pdf.text("Incidencias resueltas hoy: " + hoy, 14, 65);
    pdf.text("Incidencias resueltas ayer: " + ayer, 14, 71);
    pdf.text("Incidencias prioritarias: " + prioridad, 14, 77);

    pdf.autoTable({
        startY: 86,

        head: [[
            "Folio",
            "COPE",
            "Fecha de cierre",
            "Prioridad"
        ]],

        body: registrosFiltrados.map(registro => [
            String(obtenerFolio(registro)),
            obtenerCope(registro),
            obtenerFechaCierre(registro),
            esPrioritaria(registro) ? "Sí" : "No"
        ]),

        styles: {
            fontSize: 8,
            cellPadding: 3
        },

        headStyles: {
            fillColor: [30, 144, 255]
        },

        margin: {
            left: 14,
            right: 14
        }
    });

    const paginas = pdf.internal.getNumberOfPages();

    for (let i = 1; i <= paginas; i++) {
        pdf.setPage(i);

        pdf.setFontSize(8);

        pdf.text(
            "TELMEX - Reporte operativo | Página " +
            i + " de " + paginas,
            14,
            290
        );
    }

    pdf.save("Reporte_Telmex_" + fecha + ".pdf");
}
function limpiarFiltrosReportes() {
    configurarFechasReportes();

    obtenerElemento("filtroCope").value = "todos";

    aplicarFiltrosReportes();
}
function inicializarReportes() {
    const botonFiltrar = obtenerElemento("btnFiltrarReportes");

    if (!botonFiltrar) {
        return;
    }

    botonFiltrar.addEventListener(
        "click",
        aplicarFiltrosReportes
    );

    obtenerElemento("btnGenerarPDF").addEventListener(
        "click",
        generarReportePDF
    );

    obtenerElemento("btnLimpiarReportes").addEventListener(
        "click",
        limpiarFiltrosReportes
    );

    cargarReportes();
}
if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        inicializarReportes
    );
} else {
    inicializarReportes();
}
