const API_DASHBOARD = "/api/qj-dashboard";
const API_VERSION_PORTAL = "/api/portal/version";
const INTERVALO_REVISION_MS = 15000;

let registrosDashboard = [];
let registrosFiltrados = [];
let columnasManuales = [];
let cargandoDashboard = false;
let ultimaFirma = null;


const camposPortal = `
dias
garantia
FDASHBOARD
Hoy
LAyer
RAyer
Inic
ETAPALIQ
REINC>Q2
DTTO
CTL
OSGAR
OSGAR30DIAS
ACT
TERCERO
QUIEN?
PCALIDAD
TRABAJO
DISTVTA
DTTOPRIORI
NBREPRIORI
ZONACOMER
TIP SERV
criticos
ESCALACIONES
reagendas
biblioteca
TipoQuejas
FOLIO
TIPO_Q
FUENTE
TELEFONO
TipoServicio
Nombre
F_GEN
HR_GEN
EXP_GEN
F_CER
HR_CER
COD_RED
EXP_LIQ
COD_LIQ
CEN_TRAB
COD_CAUSA
COD_FALTA
COD_ACCION
ETAPA
Reincidencia
pisaCentroTrabajo
Central
Zona
Distrito
DISTANCIA
Terminal
CablePrin
Terminal3
Terminal4
COLONIA
GESTORVOZ
LEYENDA
DROPID
QuejaCanal
QuejaFecha
QuejaFechaLiquida
EtapaNuevaFecha
QuejaDilacion
QuejaEtapaDilacion
QuejaGrupoDilacion
QuejaGrupoEtapaDilacion
division
subdireccion
area
EtapaResponsable
Ciudades20
QuejaResponsable
catSiglasCope
catDescCope
OSPreviaTipo
OSPreviaEtapa
OSPreviaFolio
OSPreviaFechaCreacion
OSPreviaFechaPosteo
OSPreviaExpedienteASS
OSPreviaExpedientePS
OSPreviaEmpresa
EnPlanta
PlexVersion
PlexFolio
PlexTareaTipo
PlexEstado
PlexNombreTecnico
PlexExpediente
PlexZona
PlexGrupoAsignacion
PlexEmpresa
PlexCita
ExistenEnPLEX
QJPreviaFolio
QJPreviaFechaCreacion
QJPreviaFechaLiquida
QJPreviaExpediente
QJPreviaExpedienteLiquida
QJPreviaCodigoLiquida
EvaluaGarantia
FibraCobre
Escalacion
escalacionfecha
FechaPlexCita
HoraPlexCita
FECHACITA
Producto
SFFolioPar
SFFolioParEtapa
SFidContrato
SFPLEXTareaTipo
SFPLEXEstado
SFPLEXCalifica
SFPLEXExpediente
SFPLEXNombreTecnico
SFPLEXEmpresa
TECNOLOGIA
FibraRP
FibraRPV
FibraRPOcup
FibraMigra
LiquidaUsuario
LiquidaCausa
VelNavega
DQEResultado
DQEResDesc
ModemModelo
esBajaCandidato
`
.trim()
.split("\n")
.map(campo => campo.trim())
.filter(Boolean);


/* =========================================================
   COLUMNAS DEL DASHBOARD
   ========================================================= */

function obtenerColumnas() {

    const originales = camposPortal.map(campo => ({
        nombre: campo,
        origen: campo,
        tipo: "portal",
        color: "azul"
    }));

    return [
        ...originales,
        ...columnasManuales
    ];
}


/* =========================================================
   ELEMENTOS HTML
   ========================================================= */

const tablaDashboard =
    document.getElementById("tablaDashboard");

const encabezadoTabla =
    document.getElementById("encabezadoTabla");

const cuerpoTabla =
    document.getElementById("cuerpoTabla");

const infoTabla =
    document.getElementById("infoTabla");

const campoBuscar =
    document.getElementById("buscar");


/* =========================================================
   USUARIO Y NAVEGACIÓN
   ========================================================= */

const logoUsuario =
    document.getElementById("logoUsuario");

const menuUsuario =
    document.getElementById("menuUsuario");

const btnCerrarSesionPortal =
    document.getElementById("btnCerrarSesionPortal");


function cargarUsuarioPortal() {

    const usuarioGuardado =
        localStorage.getItem("usuarioActivo");

    if (!usuarioGuardado) return;

    try {

        const usuario = JSON.parse(usuarioGuardado);

        const elemNombre =
            document.getElementById("nombreUsuarioPortal");

        const elemRol =
            document.getElementById("rolUsuarioPortal");

        if (elemNombre) {
            elemNombre.textContent =
                usuario.nombre || "Usuario";
        }

        if (elemRol) {
            elemRol.textContent =
                usuario.rol || "Usuario";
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

        try {

            await fetch("/api/logout", {
                method: "POST",
                credentials: "same-origin"
            });

        } catch (error) {

            console.error("Error al cerrar sesión:", error);

        }

        sessionStorage.clear();

        localStorage.removeItem("usuarioActivo");

        window.location.href = "login.html";

    });

}


function configurarMenu() {

    const paginaActual = decodeURIComponent(
        window.location.pathname
    ).split("/").pop().toLowerCase();

    document.querySelectorAll(".item-menu").forEach(item => {

        const destino = decodeURIComponent(
            item.getAttribute("href") || ""
        ).split("/").pop().toLowerCase();

        if (destino === paginaActual) {

            item.classList.add("activo");

        }

    });

    const panelMenu = document.getElementById("panelMenu");
    const btnOcultarMenu = document.getElementById("btnOcultarMenu");

    if (panelMenu && btnOcultarMenu) {

        btnOcultarMenu.addEventListener("click", function() {

            panelMenu.classList.toggle("oculto");

        });

    }

}


/* =========================================================
   AGREGAR COLUMNAS
   ========================================================= */

function cargarOpcionesOrigen() {

    const selector =
        document.getElementById("nuevaColumnaOrigen");

    if (!selector) return;

    selector.innerHTML =
        '<option value="">Manual (sin portal)</option>';

    camposPortal.forEach(campo => {

        const opcion = document.createElement("option");

        opcion.value = campo;

        opcion.textContent = campo;

        selector.appendChild(opcion);

    });

}


function agregarColumna() {

    const inputNombre =
        document.getElementById("nuevaColumnaNombre");

    const selectorOrigen =
        document.getElementById("nuevaColumnaOrigen");

    const selectorColor =
        document.getElementById("nuevaColumnaGrupo");

    const nombre = inputNombre.value.trim();

    const origen = selectorOrigen.value;

    const color = selectorColor.value;

    if (!nombre) {

        alert("Escribe el nombre de la columna.");

        return;

    }

    const existe = obtenerColumnas().some(columna => {

        return columna.nombre.toLowerCase() ===
            nombre.toLowerCase();

    });

    if (existe) {

        alert("Ya existe una columna con ese nombre.");

        return;

    }

    columnasManuales.push({

        nombre: nombre,

        origen: origen,

        tipo: origen ? "portal" : "manual",

        color: color

    });

    inputNombre.value = "";

    selectorOrigen.value = "";

    aplicarBusqueda();

    if (infoTabla) {

        infoTabla.textContent =
            "Columna agregada correctamente.";

    }

}


/* =========================================================
   NORMALIZAR RESPUESTA DEL SERVIDOR
   ========================================================= */

function obtenerRegistrosRespuesta(data) {

    if (Array.isArray(data)) {

        return normalizarRegistros(data);

    }

    if (!data || typeof data !== "object") {

        return [];

    }

    const posiblesPropiedades = [

        "registros",
        "datos",
        "informacion",
        "informacion_portal",
        "resultados",
        "results"

    ];

    for (const propiedad of posiblesPropiedades) {

        if (Array.isArray(data[propiedad])) {

            return normalizarRegistros(data[propiedad]);

        }

    }

    return [];

}


/* =========================================================
   CONVERTIR REGISTROS JSONB
   ========================================================= */

function normalizarRegistros(registros) {

    return registros.map(registro => {

        if (!registro || typeof registro !== "object") {

            return {};

        }

        if (
            registro.datos &&
            typeof registro.datos === "object" &&
            !Array.isArray(registro.datos)
        ) {

            return {

                ...registro.datos,

                FOLIO:
                    registro.datos.FOLIO ??
                    registro.folio ??
                    ""

            };

        }

        return registro;

    });

}


/* =========================================================
   BUSCAR VALORES DE FORMA SEGURA
   ========================================================= */

function normalizarNombreCampo(nombre) {

    // Ignora acentos, mayúsculas, espacios, >, ?, _ y -
    return String(nombre ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[>\s?_\-]/g, "")
        .toLowerCase();

}


// Índice por registro para no recorrer las claves en cada celda.
const cacheClaves = new WeakMap();

function obtenerIndiceClaves(registro) {

    let indice = cacheClaves.get(registro);

    if (!indice) {

        indice = new Map();

        Object.keys(registro).forEach(clave => {

            const normal = normalizarNombreCampo(clave);

            if (!indice.has(normal)) {
                indice.set(normal, clave);
            }

        });

        cacheClaves.set(registro, indice);

    }

    return indice;

}


function obtenerValorRegistro(registro, nombreCampo) {

    if (!registro) return "";

    // Primero intenta el nombre exacto.
    if (
        Object.prototype.hasOwnProperty.call(
            registro,
            nombreCampo
        )
    ) {

        return registro[nombreCampo] ?? "";

    }

    // Después intenta nombres equivalentes.
    const clave = obtenerIndiceClaves(registro)
        .get(normalizarNombreCampo(nombreCampo));

    if (clave !== undefined) {

        return registro[clave] ?? "";

    }

    return "";

}


function obtenerValor(registro, columna) {

    if (
        columna.tipo === "manual" &&
        !columna.origen
    ) {

        return "";

    }

    const origen =
        columna.origen || columna.nombre;

    return obtenerValorRegistro(registro, origen);

}


/* =========================================================
   ACTUALIZAR INFORMACIÓN DESDE POSTGRESQL
   ========================================================= */

async function actualizarDashboard() {

    if (cargandoDashboard) return;

    cargandoDashboard = true;

    const boton =
        document.getElementById("btnActualizarTabla");

    if (boton) {

        boton.disabled = true;

        boton.textContent = "⟳ Actualizando...";

    }

    if (infoTabla) {

        infoTabla.textContent =
            "Consultando qj_dashboard...";

    }

    try {

        const respuesta = await fetch(API_DASHBOARD, {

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

        let data = null;

        try {

            data = await respuesta.json();

        } catch (e) {

            data = null;

        }

        if (!respuesta.ok || !data || data.ok === false) {

            const detalle =
                (data && (data.mensaje || data.error)) ||
                `Error del servidor: ${respuesta.status}`;

            throw new Error(detalle);

        }

        registrosDashboard =
            obtenerRegistrosRespuesta(data);

        aplicarBusqueda();

        if (infoTabla) {

            let texto =
                "Información actualizada correctamente. " +
                `(${registrosDashboard.length} registros cargados)`;

            if (data.omitidos > 0) {

                texto +=
                    ` — ${data.omitidos} omitidos por id_cope ` +
                    "sin coincidencia en cope.";

            }

            infoTabla.textContent = texto;

        }

        console.log(
            "[QJ DASHBOARD] Registros recibidos:",
            registrosDashboard.length
        );

    } catch (error) {

        console.error(
            "[QJ DASHBOARD] Error de conexión:",
            error
        );

        if (infoTabla) {

            infoTabla.textContent =
                "No se pudo consultar qj_dashboard: " +
                error.message;

        }

    } finally {

        cargandoDashboard = false;

        if (boton) {

            boton.disabled = false;

            boton.textContent = "⟳ Actualizar";

        }

    }

}


/* =========================================================
   ACTUALIZACIÓN AUTOMÁTICA CUANDO CAMBIA LA BASE
   ========================================================= */

async function revisarCambios() {

    if (cargandoDashboard || document.hidden) return;

    try {

        const respuesta = await fetch(API_VERSION_PORTAL, {

            credentials: "same-origin",

            cache: "no-store"

        });

        if (!respuesta.ok) return;

        const data = await respuesta.json();

        if (!data || !data.firma) return;

        const cambio =
            ultimaFirma !== null &&
            data.firma !== ultimaFirma;

        ultimaFirma = data.firma;

        if (cambio) {

            console.log(
                "[QJ DASHBOARD] La base cambió, actualizando..."
            );

            await actualizarDashboard();

        }

    } catch (error) {

        console.error(
            "[QJ DASHBOARD] Error revisando cambios:",
            error
        );

    }

}


function iniciarRevisionAutomatica() {

    // Guarda la firma inicial.
    revisarCambios();

    setInterval(revisarCambios, INTERVALO_REVISION_MS);

    // Al volver a la pestaña, revisa de inmediato.
    document.addEventListener("visibilitychange", function() {

        if (!document.hidden) revisarCambios();

    });

}


/* =========================================================
   BUSCADOR
   ========================================================= */

function aplicarBusqueda() {

    const texto = campoBuscar
        ? campoBuscar.value.toLowerCase().trim()
        : "";

    if (!texto) {

        registrosFiltrados = [
            ...registrosDashboard
        ];

    } else {

        const columnas = obtenerColumnas();

        registrosFiltrados =
            registrosDashboard.filter(registro => {

                return columnas.some(columna => {

                    const valor =
                        obtenerValor(registro, columna);

                    return String(valor ?? "")
                        .toLowerCase()
                        .includes(texto);

                });

            });

    }

    renderizarTabla();

}


function buscar() {

    aplicarBusqueda();

}


/* =========================================================
   RENDERIZAR ENCABEZADOS
   ========================================================= */

function renderizarEncabezados(columnas) {

    if (!encabezadoTabla) return;

    encabezadoTabla.innerHTML = "";

    const fila = document.createElement("tr");

    columnas.forEach((columna, indice) => {

        const th = document.createElement("th");

        th.textContent = columna.nombre;

        th.title = columna.nombre;

        th.classList.add(
            "columna-" + (columna.color || "azul")
        );

        th.dataset.columna = indice;

        fila.appendChild(th);

    });

    encabezadoTabla.appendChild(fila);

}


/* =========================================================
   RENDERIZAR REGISTROS
   ========================================================= */

function renderizarRegistros(columnas) {

    if (!cuerpoTabla) return;

    cuerpoTabla.innerHTML = "";

    if (registrosFiltrados.length === 0) {

        const fila = document.createElement("tr");

        const celda = document.createElement("td");

        celda.colSpan = Math.max(columnas.length, 1);

        celda.className = "sin-registros";

        celda.textContent =
            registrosDashboard.length === 0
                ? "No hay información disponible."
                : "No se encontraron registros.";

        fila.appendChild(celda);

        cuerpoTabla.appendChild(fila);

        return;

    }

    const fragmento =
        document.createDocumentFragment();

    registrosFiltrados.forEach(registro => {

        const fila = document.createElement("tr");

        columnas.forEach(columna => {

            const celda = document.createElement("td");

            const valor =
                obtenerValor(registro, columna);

            celda.textContent =
                valor === null || valor === undefined
                    ? ""
                    : String(valor);

            celda.title = celda.textContent;

            if (
                columna.tipo === "manual" &&
                !columna.origen
            ) {

                celda.classList.add("celda-manual");

            }

            fila.appendChild(celda);

        });

        fragmento.appendChild(fila);

    });

    cuerpoTabla.appendChild(fragmento);

}


/* =========================================================
   RENDERIZAR TABLA COMPLETA
   ========================================================= */

function renderizarTabla() {

    const columnas = obtenerColumnas();

    renderizarEncabezados(columnas);

    renderizarRegistros(columnas);

    const elTotal =
        document.getElementById("totalRegistros");

    const elCols =
        document.getElementById("totalColumnas");

    const elMostrados =
        document.getElementById("registrosMostrados");

    if (elTotal) {

        elTotal.textContent =
            registrosDashboard.length;

    }

    if (elCols) {

        elCols.textContent =
            columnas.length;

    }

    if (elMostrados) {

        elMostrados.textContent =
            registrosFiltrados.length;

    }

}


/* =========================================================
   CONFIGURAR EVENTOS
   ========================================================= */

function configurarEventos() {

    const btnAct =
        document.getElementById("btnActualizarTabla");

    const btnAdd =
        document.getElementById("btnAgregarColumna");

    const btnBus =
        document.getElementById("btnBuscar");

    if (btnAct) {

        btnAct.addEventListener(
            "click",
            actualizarDashboard
        );

    }

    if (btnAdd) {

        btnAdd.addEventListener(
            "click",
            agregarColumna
        );

    }

    if (btnBus) {

        btnBus.addEventListener(
            "click",
            buscar
        );

    }

    if (campoBuscar) {

        campoBuscar.addEventListener(
            "input",
            buscar
        );

    }

}


/* =========================================================
   INICIALIZACIÓN
   ========================================================= */

document.addEventListener("DOMContentLoaded", async function() {

    cargarUsuarioPortal();

    configurarUsuario();

    configurarCerrarSesion();
    configurarMenu();

    cargarOpcionesOrigen();

    configurarEventos();

    renderizarTabla();

    // Carga los registros de PostgreSQL al abrir la ventana.
    await actualizarDashboard();

    // Después vigila cambios en la base cada 15 segundos.
    iniciarRevisionAutomatica();

});
function configurarMenu() {

    const paginaActual = decodeURIComponent(
        window.location.pathname
    ).split("/").pop().toLowerCase();

    document.querySelectorAll(".item-menu").forEach(item => {

        const destino = decodeURIComponent(
            item.getAttribute("href") || ""
        ).split("/").pop().toLowerCase();

        if (destino === paginaActual) {

            item.classList.add("activo");

        }

    });

    const panelMenu = document.getElementById("panelMenu");
    const btnOcultarMenu = document.getElementById("btnOcultarMenu");
    const btnMostrarMenu = document.getElementById("btnMostrarMenu");

    if (!panelMenu) return;

    // En móvil el menú empieza oculto para no tapar la tabla.
    if (window.matchMedia("(max-width: 600px)").matches) {

        panelMenu.classList.add("oculto");

    }

    if (btnOcultarMenu) {

        btnOcultarMenu.addEventListener("click", function() {

            panelMenu.classList.add("oculto");

        });

    }

    if (btnMostrarMenu) {

        btnMostrarMenu.addEventListener("click", function() {

            panelMenu.classList.remove("oculto");

        });

    }

}
function obtenerColumnas() {

    const columnaCope = {
        nombre: "COPE",
        origen: "cope_nombre",
        tipo: "portal",
        color: "amarillo"
    };

    const originales = camposPortal.map(campo => ({
        nombre: campo,
        origen: campo,
        tipo: "portal",
        color: "azul"
    }));

    return [
        columnaCope,
        ...originales,
        ...columnasManuales
    ];
}