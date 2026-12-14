
/* =========================================================
   CONFIGURACION
========================================================= */
// Endpoint real configurado en app.py
const API_INCIDENCIAS = "/api/informacion-portal";

// Frecuencia de actualización automática: 30 segundos.
const INTERVALO_ACTUALIZACION = 30000;

// Límite para considerar una incidencia alarmante.
const DIAS_ALARMANTES = 9;

// En renderizarTabla():
const filtroCope = document.getElementById("filtroCope")?.value ?? "todos";

// En configurarFiltros():
const selectCope = document.getElementById("filtroCope");
if (selectCope) {
    selectCope.addEventListener("change", renderizarTabla);
}

/* =========================================================
   VARIABLES
========================================================= */

let incidencias = [];

let incidenciaSeleccionada = null;

let ultimaCargaExitosa = null;


/* =========================================================
   ELEMENTOS DEL DOM
========================================================= */

const logoUsuario =
    document.getElementById("logoUsuario");

const menuUsuario =
    document.getElementById("menuUsuario");

const btnCerrarSesionPortal =
    document.getElementById("btnCerrarSesionPortal");

const nombreUsuarioPortal =
    document.getElementById("nombreUsuarioPortal");

const rolUsuarioPortal =
    document.getElementById("rolUsuarioPortal");

const btnCampana =
    document.getElementById("btnCampana");

const panelNotificaciones =
    document.getElementById("panelNotificaciones");

const contadorNotificaciones =
    document.getElementById("contadorNotificaciones");

const listaNotificaciones =
    document.getElementById("listaNotificaciones");

const tablaIncidencias =
    document.getElementById("tablaIncidencias");

const modalIncidencia =
    document.getElementById("modalIncidencia");


/* =========================================================
   SEGURIDAD: ESCAPAR TEXTO HTML
========================================================= */

function escaparHTML(valor) {

    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}


/* =========================================================
   USUARIO
========================================================= */

function cargarUsuarioPortal() {

    const usuarioGuardado =
        localStorage.getItem("usuarioActivo");

    if (!usuarioGuardado) return;

    try {

        const usuario =
            JSON.parse(usuarioGuardado);

        if (usuario.nombre) {
            nombreUsuarioPortal.textContent =
                usuario.nombre;
        }

        if (usuario.rol) {
            rolUsuarioPortal.textContent =
                usuario.rol;
        }

    } catch (error) {

        console.error(
            "Error al cargar usuario:",
            error
        );

    }
}


/* =========================================================
   SELECCIONAR MENU
========================================================= */

function seleccionarMenu(elemento) {

    document
        .querySelectorAll(".item-menu")
        .forEach(item => {

            item.classList.remove("activo");

        });

    elemento.classList.add("activo");
}


/* =========================================================
   MARCAR PAGINA ACTUAL
========================================================= */

function marcarPaginaActual() {

    const paginaActual =
        decodeURIComponent(
            window.location.pathname
                .split("/")
                .pop()
        ).toLowerCase();

    document
        .querySelectorAll(".item-menu")
        .forEach(item => {

            const enlace =
                decodeURIComponent(
                    item.getAttribute("href")
                        .split("/")
                        .pop()
                ).toLowerCase();

            item.classList.toggle(
                "activo",
                enlace === paginaActual
            );

        });

}


/* =========================================================
   MENU USUARIO
========================================================= */

function configurarUsuario() {

    if (!logoUsuario || !menuUsuario) return;

    logoUsuario.addEventListener(
        "click",
        function(event) {

            event.stopPropagation();

            menuUsuario.classList.toggle("visible");

        }
    );

    menuUsuario.addEventListener(
        "click",
        function(event) {

            event.stopPropagation();

        }
    );

    document.addEventListener(
        "click",
        function() {

            menuUsuario.classList.remove("visible");

        }
    );

}


/* =========================================================
   CERRAR SESION
========================================================= */

function configurarCerrarSesion() {

    if (!btnCerrarSesionPortal) return;

    btnCerrarSesionPortal.addEventListener(
        "click",
        function() {

            sessionStorage.clear();

            localStorage.removeItem("usuarioActivo");

            window.location.href = "login.html";

        }
    );

}
/* =========================================================
   NORMALIZAR DATOS DEL PORTAL
========================================================= */

function normalizarIncidencia(registro) {

    const id =
        registro.id_queja ??
        registro.folio ??
        registro.plexfolio ??
        registro.idQueja ??
        registro.id ??
        "";

    const fecha =
        registro.fecha ??
        registro.f_gen ??
        registro.fecha_recepcion ??
        registro.fechaRecepcion ??
        registro.fecha_ingreso ??
        null;

    const estado =
        registro.plexestado ??
        registro.etapa ??
        registro.tipoquejas ??
        registro.estado ??
        registro.estatus ??
        "Pendiente";

    // --- COPE ---
    const copeOriginal = String(
        registro.catdesccope ??
        registro.nombre_cope ??
        registro.cope ??
        registro.sede ??
        ""
    ).toUpperCase();

    let cope = "SIN COPE";
    if (copeOriginal.includes("DIANA")) cope = "DIANA";
    else if (copeOriginal.includes("ZEPEDA") || copeOriginal.includes("ABRAHAM")) cope = "ZEPEDA";
    else if (copeOriginal.includes("JOJUTLA")) cope = "JOJUTLA";
    else if (copeOriginal.includes("CUAUTLA")) cope = "CUAUTLA";
    else if (registro.id_cope) {
        const idCopeMap = { 1: "CUAUTLA", 2: "DIANA", 3: "ZEPEDA", 4: "JOJUTLA" };
        cope = idCopeMap[registro.id_cope] ?? "SIN COPE";
    }

    const descripcion =
        registro.leyenda ??
        registro.descripcion ??
        registro.observaciones ??
        registro.detalle ??
        "Sin descripción disponible";

    const fechaResolucion =
        registro.f_cer ??
        registro.fecha_resolucion ??
        registro.fechaResolucion ??
        null;

    const textoEstado = String(estado).toLowerCase().trim();

    // Palabras clave que indican que una queja ya fue terminada
    const estadosResueltos = [
        "resuelta",
        "resuelto",
        "solucionada",
        "solucionado",
        "completada",
        "completado",
        "cerrada",
        "cerrado",
        "atendida",
        "atendido",
        "liquidada",
        "liquidado"
    ];

    // Detectar si la queja está resuelta
    const resuelta =
        Boolean(fechaResolucion) ||
        registro.resuelta === true ||
        registro.resuelta === 1 ||
        registro.resuelta === "true" ||
        registro.resuelta === "1" ||
        estadosResueltos.some(est => textoEstado.includes(est));

    return {
        id: String(id),
        fecha: fecha,
        estado: estado,
        cope: cope,
        descripcion: descripcion,
        fechaResolucion: fechaResolucion,
        resuelta: resuelta,
        registroOriginal: registro
    };
}
/* =========================================================
   CONVERTIR FECHA
========================================================= */

function convertirFecha(fecha) {

    if (!fecha) return null;

    if (fecha instanceof Date) {

        return isNaN(fecha.getTime())
            ? null
            : fecha;

    }

    const texto = String(fecha).trim();

    // Formato DD/MM/YYYY o DD-MM-YYYY

    const formatoMX =
        texto.match(
            /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/
        );

    if (formatoMX) {

        const fechaConvertida = new Date(
            Number(formatoMX[3]),
            Number(formatoMX[2]) - 1,
            Number(formatoMX[1])
        );

        return isNaN(fechaConvertida.getTime())
            ? null
            : fechaConvertida;

    }

    // ISO u otros formatos reconocidos por JavaScript.

    const resultado = new Date(texto);

    return isNaN(resultado.getTime())
        ? null
        : resultado;

}


/* =========================================================
   CALCULAR DIAS TRANSCURRIDOS
========================================================= */

function calcularDias(fecha) {

    const fechaInicial =
        convertirFecha(fecha);

    if (!fechaInicial) return null;

    const ahora = new Date();

    const diferencia =
        ahora.getTime() - fechaInicial.getTime();

    return Math.max(
        0,
        Math.floor(
            diferencia / (1000 * 60 * 60 * 24)
        )
    );

}


/* =========================================================
   CLASIFICAR INCIDENCIA
========================================================= */

function clasificarIncidencia(incidencia) {

    if (incidencia.resuelta) {

        return "resuelta";

    }

    const dias =
        calcularDias(incidencia.fecha);

    if (dias === null) {

        return "sin-fecha";

    }

    if (dias >= DIAS_ALARMANTES) {

        return "alarmante";

    }

    return "seguimiento";

}


/* =========================================================
   FORMATEAR FECHA
========================================================= */

function formatearFecha(fecha) {

    const fechaConvertida =
        convertirFecha(fecha);

    if (!fechaConvertida) {
        return "Sin fecha";
    }

    return fechaConvertida.toLocaleString("es-MX");

}


/* =========================================================
   OBTENER INCIDENCIAS DESDE FLASK
========================================================= */

async function cargarIncidencias() {

    const boton =
        document.getElementById("btnActualizar");

    if (boton) {
        boton.disabled = true;
        boton.textContent = "Actualizando...";
    }

    try {

        const respuesta = await fetch(
            API_INCIDENCIAS,
            {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store",
                headers: {
                    "Accept": "application/json"
                }
            }
        );

        if (!respuesta.ok) {

            throw new Error(
                "Error al consultar incidencias: HTTP " +
                respuesta.status
            );

        }

        const datos = await respuesta.json();

        const registros = Array.isArray(datos)
            ? datos
            : datos.incidencias ?? datos.registros ?? [];

        if (!Array.isArray(registros)) {

            throw new Error(
                "La respuesta del servidor no contiene una lista válida."
            );

        }

        incidencias = registros
            .map(normalizarIncidencia)
            .filter(item => item.id !== "");

        // Evitar registros duplicados por identificador.
        const unicas = new Map();

        incidencias.forEach(item => {

            unicas.set(item.id, item);

        });

        incidencias = Array.from(unicas.values());

        ultimaCargaExitosa = new Date();

        actualizarPanel();

        actualizarHora();

        // Si se abrió la pantalla desde una notificación.
        localizarIncidenciaDesdeURL();

    } catch (error) {

        console.error(
            "Error cargando incidencias:",
            error
        );

        if (!ultimaCargaExitosa) {

            tablaIncidencias.innerHTML = `
                <tr>
                    <td colspan="7" class="tabla-cargando">
                        No fue posible obtener información del servidor.
                        Verifica la conexión con Flask.
                    </td>
                </tr>
            `;

        }

        const texto =
            document.getElementById("textoResultados");

        if (texto) {
            texto.textContent =
                "No fue posible actualizar los datos.";
        }

    } finally {

        if (boton) {
            boton.disabled = false;
            boton.textContent = "↻ Actualizar información";
        }

    }

}


/* =========================================================
   ACTUALIZAR PANEL
========================================================= */

function actualizarPanel() {

    const activas =
        incidencias.filter(item => !item.resuelta);

    const resueltas =
        incidencias.filter(item => item.resuelta);

    const alarmantes =
        activas.filter(
            item => clasificarIncidencia(item) === "alarmante"
        );

    const seguimiento =
        activas.filter(
            item => clasificarIncidencia(item) === "seguimiento"
        );

    document.getElementById("totalActivas").textContent =
        activas.length;

    document.getElementById("totalAlarmantes").textContent =
        alarmantes.length;

    document.getElementById("totalResueltas").textContent =
        resueltas.length;

    document.getElementById("totalSeguimiento").textContent =
        seguimiento.length;

    actualizarCampana(activas);

    renderizarTabla();

}


/* =========================================================
   ACTUALIZAR CAMPANA
========================================================= */

function actualizarCampana(activas) {

    const total = activas.length;

    contadorNotificaciones.textContent =
        total > 99 ? "99+" : total;

    contadorNotificaciones.classList.toggle(
        "oculto",
        total === 0
    );

    document.getElementById(
        "totalNotificaciones"
    ).textContent =
        `${total} incidencias pendientes`;

    if (total === 0) {

        listaNotificaciones.innerHTML = `
            <div class="notificaciones-vacias">
                No hay incidencias pendientes.
            </div>
        `;

        return;

    }

    // Primero las alarmantes y después las más antiguas.
    const ordenadas = [...activas].sort((a, b) => {

        const diasA = calcularDias(a.fecha) ?? -1;
        const diasB = calcularDias(b.fecha) ?? -1;

        return diasB - diasA;

    });

    listaNotificaciones.innerHTML =
        ordenadas.map(item => {

            const dias =
                calcularDias(item.fecha);

            const alarmante =
                clasificarIncidencia(item) === "alarmante";

            return `

                <button
                    type="button"
                    class="notificacion-item ${alarmante ? "alarmante" : "seguimiento"}"
                    data-id="${escaparHTML(item.id)}"
                >

                    <span class="notificacion-fila">

                        <span class="notificacion-id">
                            Queja ${escaparHTML(item.id)}
                        </span>

                        <span class="notificacion-dias">
                            ${dias === null ? "Sin fecha" : dias + " días"}
                        </span>

                    </span>

                    <span class="notificacion-descripcion">

                        COPE: ${escaparHTML(item.cope)}
                        ·
                        ${alarmante ? "ALARMANTE" : "EN SEGUIMIENTO"}

                    </span>

                </button>

            `;

        }).join("");

}


/* =========================================================
   RENDERIZAR TABLA
========================================================= */

function renderizarTabla() {

    const filtroEstado =
        document.getElementById("filtroEstado").value;

    const filtroCope =
        document.getElementById("filtroCope").value;

    const filtroAntiguedad =
        document.getElementById("filtroAntiguedad").value;

    const textoBusqueda =
        document.getElementById("buscar")
            .value.toLowerCase().trim();

    let resultados = [...incidencias];

    // Filtrar por estado.

    if (filtroEstado === "activas") {

        resultados = resultados.filter(
            item => !item.resuelta
        );

    }

    if (filtroEstado === "alarmantes") {

        resultados = resultados.filter(
            item =>
                clasificarIncidencia(item) === "alarmante"
        );

    }

    if (filtroEstado === "seguimiento") {

        resultados = resultados.filter(
            item =>
                clasificarIncidencia(item) === "seguimiento"
        );

    }

    if (filtroEstado === "resueltas") {

        resultados = resultados.filter(
            item => item.resuelta
        );

    }

    // Filtrar por COPE.

    if (filtroCope !== "todos") {

        resultados = resultados.filter(
            item =>
                String(item.cope).toUpperCase() === filtroCope
        );

    }

    // Filtrar por antigüedad.

    if (filtroAntiguedad === "menor9") {

        resultados = resultados.filter(item => {

            const dias = calcularDias(item.fecha);

            return !item.resuelta &&
                dias !== null &&
                dias < DIAS_ALARMANTES;

        });

    }

    if (filtroAntiguedad === "mayor9") {

        resultados = resultados.filter(item => {

            const dias = calcularDias(item.fecha);

            return !item.resuelta &&
                dias !== null &&
                dias >= DIAS_ALARMANTES;

        });

    }

    // Búsqueda.

    if (textoBusqueda) {

        resultados = resultados.filter(item => {

            const contenido = [

                item.id,
                item.cope,
                item.estado,
                item.descripcion,
                item.fecha

            ].join(" ").toLowerCase();

            return contenido.includes(textoBusqueda);

        });

    }

    // Ordenar: alarmantes primero, luego mayor antigüedad.

    resultados.sort((a, b) => {

        const diasA = calcularDias(a.fecha) ?? -1;
        const diasB = calcularDias(b.fecha) ?? -1;

        return diasB - diasA;

    });

    if (resultados.length === 0) {

        tablaIncidencias.innerHTML = `
            <tr>
                <td colspan="7" class="tabla-vacia">
                    No se encontraron incidencias.
                </td>
            </tr>
        `;

    } else {

        tablaIncidencias.innerHTML =
            resultados.map(item => {

                const clasificacion =
                    clasificarIncidencia(item);

                const dias =
                    calcularDias(item.fecha);

                const esAlarmante =
                    clasificacion === "alarmante";

                const estadoHTML =
                    item.resuelta
                        ? `<span class="estado-etiqueta etiqueta-resuelta">Resuelta</span>`
                        : `<span class="estado-etiqueta etiqueta-activa">Pendiente</span>`;

                let clasificacionHTML;

                if (item.resuelta) {

                    clasificacionHTML = `
                        <span class="clasificacion-etiqueta etiqueta-resuelta">
                            Resuelta
                        </span>
                    `;

                } else if (esAlarmante) {

                    clasificacionHTML = `
                        <span class="clasificacion-etiqueta etiqueta-alarmante">
                            Alarmante
                        </span>
                    `;

                } else if (dias === null) {

                    clasificacionHTML = `
                        <span class="clasificacion-etiqueta etiqueta-normal">
                            Sin fecha
                        </span>
                    `;

                } else {

                    clasificacionHTML = `
                        <span class="clasificacion-etiqueta etiqueta-normal">
                            En seguimiento
                        </span>
                    `;

                }

                return `

                    <tr
                        id="incidencia-${escaparHTML(item.id)}"
                        class="${esAlarmante ? "fila-alarmante" : ""}"
                    >

                        <td>
                            <strong>${escaparHTML(item.id)}</strong>
                        </td>

                        <td>
                            ${escaparHTML(item.cope)}
                        </td>

                        <td>
                            ${escaparHTML(formatearFecha(item.fecha))}
                        </td>

                        <td>
                            ${dias === null ? "N/D" : dias + " días"}
                        </td>

                        <td>
                            ${estadoHTML}
                        </td>

                        <td>
                            ${clasificacionHTML}
                        </td>

                        <td>

                            <button
                                type="button"
                                class="btn-detalles"
                                data-detalle="${escaparHTML(item.id)}"
                            >
                                Ver detalles
                            </button>

                        </td>

                    </tr>

                `;

            }).join("");

    }

    document.getElementById(
        "textoResultados"
    ).textContent =
        `Mostrando ${resultados.length} de ${incidencias.length} registros`;

}


/* =========================================================
   MOSTRAR DETALLES
========================================================= */

function mostrarDetalle(id) {

    const item = incidencias.find(
        registro => registro.id === String(id)
    );

    if (!item) return;

    incidenciaSeleccionada = item;

    const dias =
        calcularDias(item.fecha);

    const clasificacion =
        clasificarIncidencia(item);

    const detalle =
        document.getElementById("detalleIncidencia");

    const campos = [

        ["Identificador de queja", item.id],

        ["COPE / Sede", item.cope],

        ["Fecha de recepción", formatearFecha(item.fecha)],

        ["Días transcurridos", dias === null ? "No disponible" : dias],

        ["Estado del portal", item.estado],

        ["Clasificación", clasificacion === "alarmante"
            ? "ALARMANTE"
            : clasificacion === "resuelta"
                ? "RESUELTA"
                : "EN SEGUIMIENTO"],

        ["Fecha de resolución", item.fechaResolucion
            ? formatearFecha(item.fechaResolucion)
            : "Sin resolución registrada"],

        ["Descripción", item.descripcion]

    ];

    detalle.innerHTML =
        campos.map(([nombre, valor]) => `

            <div class="detalle-fila">

                <strong>${escaparHTML(nombre)}</strong>

                <span>${escaparHTML(valor)}</span>

            </div>

        `).join("");

    modalIncidencia.classList.add("visible");

}


/* =========================================================
   CERRAR MODAL
========================================================= */

function cerrarModal() {

    modalIncidencia.classList.remove("visible");

    incidenciaSeleccionada = null;

}


/* =========================================================
   ABRIR INCIDENCIA DESDE CAMPANA
========================================================= */

function abrirIncidencia(id) {

    const url = new URL(
        window.location.href
    );

    url.searchParams.set("id", id);

    window.location.href = url.toString();

}


/* =========================================================
   LOCALIZAR INCIDENCIA DESDE URL
========================================================= */

function localizarIncidenciaDesdeURL() {

    const parametros =
        new URLSearchParams(window.location.search);

    const id =
        parametros.get("id");

    if (!id) return;

    const existe = incidencias.some(
        item => item.id === id
    );

    if (!existe) return;

    const fila = document.getElementById(
        "incidencia-" + CSS.escape(id)
    );

    if (fila) {

        fila.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        fila.classList.add("fila-seleccionada");

    }

    mostrarDetalle(id);

}


/* =========================================================
   CAMPANA: ABRIR Y CERRAR
========================================================= */

function configurarCampana() {

    if (!btnCampana || !panelNotificaciones) return;

    btnCampana.addEventListener(
        "click",
        function(event) {

            event.stopPropagation();

            const visible =
                panelNotificaciones.classList.toggle("visible");

            btnCampana.setAttribute(
                "aria-expanded",
                String(visible)
            );

        }
    );

    panelNotificaciones.addEventListener(
        "click",
        function(event) {

            event.stopPropagation();

        }
    );

    document.addEventListener(
        "click",
        function() {

            panelNotificaciones.classList.remove("visible");

            btnCampana.setAttribute(
                "aria-expanded",
                "false"
            );

        }
    );


    // Seleccionar una notificación.

    listaNotificaciones.addEventListener(
        "click",
        function(event) {

            const boton =
                event.target.closest(".notificacion-item");

            if (!boton) return;

            abrirIncidencia(
                boton.dataset.id
            );

        }
    );


    // Ver todas.

    document.getElementById(
        "btnVerIncidencias"
    ).addEventListener(
        "click",
        function() {

            panelNotificaciones.classList.remove("visible");

            document.getElementById(
                "filtroEstado"
            ).value = "activas";

            renderizarTabla();

            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });

        }
    );

}


/* =========================================================
   BUSCADOR
========================================================= */

function buscar() {

    if (!document.getElementById("tablaIncidencias")) {
        return;
    }

    renderizarTabla();

}


/* =========================================================
   CONFIGURAR FILTROS
========================================================= */

function configurarFiltros() {

    document.getElementById(
        "filtroEstado"
    ).addEventListener(
        "change",
        renderizarTabla
    );

    document.getElementById(
        "filtroCope"
    ).addEventListener(
        "change",
        renderizarTabla
    );

    document.getElementById(
        "filtroAntiguedad"
    ).addEventListener(
        "change",
        renderizarTabla
    );

    document.getElementById(
        "buscar"
    ).addEventListener(
        "input",
        renderizarTabla
    );

}


/* =========================================================
   ACTUALIZACION MANUAL
========================================================= */

function configurarActualizacion() {

    document.getElementById(
        "btnActualizar"
    ).addEventListener(
        "click",
        cargarIncidencias
    );

}


/* =========================================================
   ACTUALIZACION AUTOMATICA
========================================================= */

function iniciarActualizacionAutomatica() {

    setInterval(
        function() {

            if (!document.hidden) {

                cargarIncidencias();

            }

        },
        INTERVALO_ACTUALIZACION
    );

}


/* =========================================================
   HORA DE ACTUALIZACION
========================================================= */

function actualizarHora() {

    const elemento =
        document.getElementById("ultimaActualizacion");

    if (!elemento) return;

    elemento.textContent =
        "Última actualización: " +
        new Date().toLocaleTimeString("es-MX");

}


/* =========================================================
   CONFIGURAR MODAL
========================================================= */

function configurarModal() {

    document.getElementById(
        "btnCerrarModal"
    ).addEventListener(
        "click",
        cerrarModal
    );

    document.getElementById(
        "btnCerrarDetalle"
    ).addEventListener(
        "click",
        cerrarModal
    );

    modalIncidencia.addEventListener(
        "click",
        function(event) {

            if (event.target === modalIncidencia) {

                cerrarModal();

            }

        }
    );

    document.addEventListener(
        "keydown",
        function(event) {

            if (event.key === "Escape") {

                cerrarModal();

            }

        }
    );

    tablaIncidencias.addEventListener(
        "click",
        function(event) {

            const boton =
                event.target.closest("[data-detalle]");

            if (!boton) return;

            mostrarDetalle(
                boton.dataset.detalle
            );

        }
    );

}


/* =========================================================
   INICIALIZACION
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    function() {
        cargarUsuarioPortal();
        configurarUsuario();
        configurarCerrarSesion();
        marcarPaginaActual();
        configurarCampana();
        configurarFiltros();

        configurarActualizacion();

        configurarModal();

        // Primera consulta al servidor.
        cargarIncidencias();

        // Consultas posteriores cada 30 segundos.
        iniciarActualizacionAutomatica();

    }
);
