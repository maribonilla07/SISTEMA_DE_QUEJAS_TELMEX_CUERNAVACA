
/* =========================================================
   FORMATOLAYOUT - CONEXION CON INFORMACION DEL PORTAL
   Fuente: public.vw_formato_layout
========================================================= */

const API_FORMATOLAYOUT = "/api/formato-layout";

const INTERVALO_ACTUALIZACION_FORMATO = 30000;

let registrosFormatoLayout = [];
let cargandoFormatoLayout = false;

let intervaloFormatoLayout = null;

/* =========================================================
   REFERENCIAS HTML
========================================================= */

const cuerpoTablaFormatoLayout =
    document.getElementById("cuerpoTablaFormatoLayout");

const totalRegistrosFormatoLayout =
    document.getElementById("totalRegistros");

const campoBuscarFormatoLayout =
    document.getElementById("buscarFormatoLayout");

const estadoFormatoLayout =
    document.getElementById("estadoFormatoLayout");

const btnActualizarFormatoLayout =
    document.getElementById("btnActualizarFormatoLayout");

/* =========================================================
   COLUMNAS
========================================================= */

const columnasFormatoLayout = [
    { campo: "telefono", posibles: ["telefono", "telefono_cliente"] },
    { campo: "id_tarea", posibles: ["id_tarea", "idtarea"] },
    { campo: "folio_pisa", posibles: ["folio_pisa", "foliopisa"] },
    { campo: "tipo_tarea", posibles: ["tipo_tarea", "tipodetarea"] },
    { campo: "siglas_division", posibles: ["siglas_division", "division"] },
    { campo: "siglas_area", posibles: ["siglas_area", "area"] },
    { campo: "siglas_cope", posibles: ["siglas_cope", "cope", "catsiglascope"] },
    { campo: "lib", posibles: ["lib"] },
    { campo: "codigo_liquidacion", posibles: ["codigo_liquidacion", "cod_liq"] },
    { campo: "codigo_falla", posibles: ["codigo_falla", "cod_falta"] },
    { campo: "codigo_causa", posibles: ["codigo_causa", "cod_causa"] },
    { campo: "codigo_accion", posibles: ["codigo_accion", "cod_accion"] },
    { campo: "folio_telmex", posibles: ["folio_telmex", "folio"] },
    { campo: "etapa", posibles: ["etapa"] },
    { campo: "estatus", posibles: ["estatus", "status"] },
    { campo: "etapa_tmx_1", posibles: ["etapa_tmx_1", "etapa_tmx"] },
    { campo: "etapa_rnum_1", posibles: ["etapa_rnum_1", "etapa_rnum"] },
    { campo: "etapa_tmx_2", posibles: ["etapa_tmx_2"] }
];

/* =========================================================
   NORMALIZAR TEXTO
========================================================= */

function normalizarCampoFormato(valor) {
    return String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

/* =========================================================
   OBTENER VALOR
========================================================= */

function obtenerCampoFormato(registro, posibles) {

    if (!registro || typeof registro !== "object") {
        return "";
    }

    const claves = Object.keys(registro);

    for (const posible of posibles) {

        const buscado = normalizarCampoFormato(posible);

        const encontrada = claves.find(clave =>
            normalizarCampoFormato(clave) === buscado
        );

        if (encontrada !== undefined) {

            const valor = registro[encontrada];

            return valor === null || valor === undefined
                ? ""
                : String(valor);
        }
    }

    return "";
}

/* =========================================================
   MENSAJES DE TABLA
========================================================= */

function mostrarMensajeFormato(mensaje) {

    if (!cuerpoTablaFormatoLayout) {
        console.error("No se encontró el cuerpo de la tabla.");
        return;
    }

    cuerpoTablaFormatoLayout.innerHTML = "";

    const fila = document.createElement("tr");
    const celda = document.createElement("td");

    celda.colSpan = columnasFormatoLayout.length;
    celda.textContent = mensaje;

    fila.appendChild(celda);
    cuerpoTablaFormatoLayout.appendChild(fila);
}

/* =========================================================
   MOSTRAR REGISTROS
========================================================= */

function mostrarRegistrosFormatoLayout(registros) {

    if (!cuerpoTablaFormatoLayout) {
        return;
    }

    cuerpoTablaFormatoLayout.innerHTML = "";

    if (!Array.isArray(registros) || registros.length === 0) {

        mostrarMensajeFormato("No hay registros disponibles.");

        if (totalRegistrosFormatoLayout) {
            totalRegistrosFormatoLayout.textContent = "0";
        }

        return;
    }

    const fragmento = document.createDocumentFragment();

    registros.forEach(registro => {

        const fila = document.createElement("tr");

        columnasFormatoLayout.forEach(columna => {

            const celda = document.createElement("td");

            celda.textContent = obtenerCampoFormato(
                registro,
                columna.posibles
            );

            fila.appendChild(celda);
        });

        fragmento.appendChild(fila);
    });

    cuerpoTablaFormatoLayout.appendChild(fragmento);

    if (totalRegistrosFormatoLayout) {
        totalRegistrosFormatoLayout.textContent =
            registros.length.toLocaleString("es-MX");
    }
}
function filtrarTablaFormatoLayout() {

    const busqueda = normalizarCampoFormato(
        campoBuscarFormatoLayout?.value || ""
    );

    if (!busqueda) {
        mostrarRegistrosFormatoLayout(registrosFormatoLayout);
        return;
    }

    const filtrados = registrosFormatoLayout.filter(registro => {

        return columnasFormatoLayout.some(columna => {

            const valor = obtenerCampoFormato(
                registro,
                columna.posibles
            );
            return normalizarCampoFormato(valor).includes(busqueda);
        });
    });
    mostrarRegistrosFormatoLayout(filtrados);
}
async function cargarInformacionFormatoLayout() {

    if (cargandoFormatoLayout) {
        return;
    }

    cargandoFormatoLayout = true;

    if (btnActualizarFormatoLayout) {
        btnActualizarFormatoLayout.disabled = true;
        btnActualizarFormatoLayout.textContent = "Actualizando...";
    }

    try {

        const respuesta = await fetch(
            API_FORMATOLAYOUT + "?_=" + Date.now(),
            {
                method: "GET",
                cache: "no-store",
                headers: {
                    "Accept": "application/json"
                }
            }
        );
        if (!respuesta.ok) {
            throw new Error("Error HTTP " + respuesta.status);
        }
        const resultado = await respuesta.json();
        if (!resultado.ok) {
            throw new Error(
                resultado.error ||
                resultado.mensaje ||
                "No se pudo consultar FORMATOLAYOUT."
            );
        }
        if (!Array.isArray(resultado.datos)) {
            throw new Error("La respuesta no contiene datos válidos.");
        }
        registrosFormatoLayout = resultado.datos;
        filtrarTablaFormatoLayout();
        if (estadoFormatoLayout) {
            estadoFormatoLayout.textContent =
                "Información actualizada correctamente.";
        }
        console.log(
            "FORMATOLAYOUT actualizado:",
            registrosFormatoLayout.length,
            "registros."
        );
    } catch (error) {
        console.error("ERROR FORMATOLAYOUT:", error);
        if (estadoFormatoLayout) {
            estadoFormatoLayout.textContent =
                "Error al actualizar la información.";
        }
        if (registrosFormatoLayout.length === 0) {
            mostrarMensajeFormato(
                "No se pudo conectar con la información del portal."
            );
            if (totalRegistrosFormatoLayout) {
                totalRegistrosFormatoLayout.textContent = "0";
            }
        }
    } finally {
        cargandoFormatoLayout = false;
        if (btnActualizarFormatoLayout) {
            btnActualizarFormatoLayout.disabled = false;
            btnActualizarFormatoLayout.textContent = "Actualizar tabla";
        }
    }
}
function iniciarActualizacionFormatoLayout() {
    cargarInformacionFormatoLayout();
    if (intervaloFormatoLayout !== null) {
        clearInterval(intervaloFormatoLayout);
    }
    intervaloFormatoLayout = setInterval(() => {
        if (!document.hidden) {
            cargarInformacionFormatoLayout();
        }
    }, INTERVALO_ACTUALIZACION_FORMATO);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            cargarInformacionFormatoLayout();
        }
    });
}
document.addEventListener("DOMContentLoaded", () => {

    if (campoBuscarFormatoLayout) {
        campoBuscarFormatoLayout.addEventListener(
            "input",
            filtrarTablaFormatoLayout
        );
    }
    if (btnActualizarFormatoLayout) {
        btnActualizarFormatoLayout.addEventListener(
            "click",
            cargarInformacionFormatoLayout
        );
    }
    iniciarActualizacionFormatoLayout();
});
