
"use strict";

/* =====================================================
   ELEMENTOS Y CONFIGURACIÓN
===================================================== */

const logoUsuario = document.getElementById("logoUsuario");
const menuUsuario = document.getElementById("menuUsuario");
const btnCerrarSesionPortal = document.getElementById("btnCerrarSesionPortal");
const nombreUsuarioPortal = document.getElementById("nombreUsuarioPortal");
const rolUsuarioPortal = document.getElementById("rolUsuarioPortal");

const API_INFORMACION_PORTAL = "/api/informacion-portal";

/* =====================================================
   USUARIO
===================================================== */

function cargarUsuarioPortal() {
    if (!nombreUsuarioPortal || !rolUsuarioPortal) return;

    const usuarioGuardado = localStorage.getItem("usuarioActivo");

    if (!usuarioGuardado) return;

    try {
        const usuario = JSON.parse(usuarioGuardado);

        if (usuario.nombre) {
            nombreUsuarioPortal.textContent = usuario.nombre;
        }

        if (usuario.rol) {
            rolUsuarioPortal.textContent = usuario.rol;
        }
    } catch (error) {
        console.error("Error al cargar usuario:", error);
    }
}

function configurarMenuUsuario() {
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

function configurarCerrarSesion() {
    if (!btnCerrarSesionPortal) return;

    btnCerrarSesionPortal.addEventListener("click", function () {
        sessionStorage.clear();
        localStorage.removeItem("usuarioActivo");
        window.location.href = "login.html";
    });
}

/* =====================================================
   MENÚ LATERAL
===================================================== */

function seleccionarMenu(elemento) {
    document.querySelectorAll(".item-menu").forEach(function (item) {
        item.classList.remove("activo");
    });

    elemento.classList.add("activo");
}

function configurarMenuLateral() {
    const elementosMenu = document.querySelectorAll(".item-menu");

    elementosMenu.forEach(function (elemento) {
        elemento.addEventListener("click", function () {
            seleccionarMenu(elemento);
        });
    });
}

/* =====================================================
   COLUMNAS DE LA TABLA
===================================================== */

const columnasTabla = [
    "sede",
    "biblioteca",
    "tipoquejas",
    "folio",
    "tipo_q",
    "fuente",
    "telefono",
    "tiposervicio",
    "nombre",
    "f_gen",
    "hr_gen",
    "exp_gen",
    "f_cer",
    "hr_cer",
    "cod_red",
    "exp_liq",
    "cod_liq",
    "cen_trab",
    "cod_causa",
    "cod_falta",
    "cod_accion",
    "etapa",
    "reincidencia",
    "pisacentrotrabajo",
    "central",
    "zona",
    "distrito",
    "distancia",
    "terminal",
    "cableprin",
    "terminal3",
    "terminal4",
    "colonia",
    "gestorvoz",
    "leyenda",
    "dropid",
    "quejacanal",
    "quejafecha",
    "quejafechaliquida",
    "etapanuevafecha",
    "quejadilacion",
    "quejaetapadilacion",
    "quejagrupodilacion",
    "quejagrupoetapadilacion",
    "division",
    "subdireccion",
    "area",
    "etaparesponsable",
    "ciudades20",
    "quejaresponsable",
    "catsiglascope",
    "catdesccope",
    "ospreviatipo",
    "ospreviaetapa",
    "ospreviafolio",
    "ospreviafechacreacion",
    "ospreviafechaposteo",
    "ospreviaexpedienteass",
    "ospreviaexpedienteps",
    "ospreviaempresa",
    "enplanta",
    "plexversion",
    "plexfolio",
    "plextareatipo",
    "plexestado",
    "plexnombretecnico",
    "plexexpediente",
    "plexzona",
    "plexgrupoasignacion",
    "plexempresa",
    "plexcita",
    "existenenplex",
    "qjpreviafolio",
    "qjpreviafechacreacion",
    "qjpreviafechaliquida",
    "qjpreviaexpediente",
    "qjpreviaexpedienteliquida",
    "qjpreviacodigoliquida",
    "evaluagarantia",
    "fibracobre",
    "escalacion",
    "escalacionfecha",
    "fechaplexcita",
    "horaplexcita",
    "fechacita",
    "producto",
    "sffoliopar",
    "sffolioparetapa",
    "sfidcontrato",
    "sfplextareatipo",
    "sfplexestado",
    "sfplexcalifica",
    "sfplexexpediente",
    "sfplexnombretecnico",
    "sfplexempresa",
    "tecnologia",
    "fibrarp",
    "fibrarpv",
    "fibrarpocup",
    "fibramigra",
    "liquidausuario",
    "liquidacausa",
    "velnavega",
    "dqeresultado",
    "dqeresdesc",
    "modemmodelo",
    "esbajacandidato"
];

function obtenerRegistrosRespuesta(respuesta) {
    if (Array.isArray(respuesta)) {
        return respuesta;
    }
    if (respuesta && Array.isArray(respuesta.datos)) {
        return respuesta.datos;
    }
    if (respuesta && Array.isArray(respuesta.registros)) {
        return respuesta.registros;
    }
    if (respuesta && Array.isArray(respuesta.data)) {
        return respuesta.data;
    }
    if (respuesta && Array.isArray(respuesta.resultados)) {
        return respuesta.resultados;
    }
    return [];
}
function obtenerValorRegistro(registro, nombre) {
    if (!registro) return "";

    if (Object.prototype.hasOwnProperty.call(registro, nombre)) {
        return registro[nombre];
    }

    const normalizar = function (texto) {
        return String(texto)
            .toLowerCase()
            .replace(/\s+/g, "")
            .replace(/_/g, "");
    };
    const nombreNormalizado = normalizar(nombre);
    const claveEncontrada = Object.keys(registro).find(function (clave) {
        return normalizar(clave) === nombreNormalizado;
    });
    return claveEncontrada ? registro[claveEncontrada] : "";
}

function formatearValor(valor) {
    if (valor === null || valor === undefined) {
        return "";
    }

    if (String(valor).toLowerCase() === "null") {
        return "";
    }

    return String(valor);
}

/* =====================================================
   CARGAR DATOS DEL PORTAL
===================================================== */

async function cargarDatosPortal() {
    const tbody = document.querySelector("#tablaDatos tbody");
    const cantidadRegistros = document.getElementById("cantidadRegistros");
    const horaActualizacion = document.getElementById("horaActualizacion");

    if (!tbody) {
        console.error("No se encontró el tbody de la tabla.");
        return;
    }

    try {
        console.log("Cargando información del portal...");

        const respuesta = await fetch(API_INFORMACION_PORTAL, {
            method: "GET",
            headers: {
                "Accept": "application/json"
            },
            cache: "no-store"
        });

        if (!respuesta.ok) {
            throw new Error("Error HTTP " + respuesta.status);
        }

        const resultado = await respuesta.json();
        const registros = obtenerRegistrosRespuesta(resultado);

        tbody.innerHTML = "";

        const fragmento = document.createDocumentFragment();

        registros.forEach(function (registro) {
            const fila = document.createElement("tr");

            columnasTabla.forEach(function (columna) {
                const celda = document.createElement("td");
                const valor = obtenerValorRegistro(registro, columna);

                celda.textContent = formatearValor(valor);
                fila.appendChild(celda);
            });

            fragmento.appendChild(fila);
        });

        tbody.appendChild(fragmento);

        if (cantidadRegistros) {
            cantidadRegistros.textContent = registros.length + " registros";
        }

        if (horaActualizacion) {
            horaActualizacion.textContent = new Date().toLocaleTimeString(
                "es-MX",
                {
                    hour: "2-digit",
                    minute: "2-digit"
                }
            );
        }

        console.log(
            "Tabla cargada correctamente:",
            registros.length,
            "registros"
        );

    } catch (error) {
        console.error("Error al cargar información del portal:", error);

        tbody.innerHTML = "";

        if (cantidadRegistros) {
            cantidadRegistros.textContent = "0 registros";
        }
    }
}
function buscarTabla() {
    const input = document.getElementById("buscar");
    const cantidadRegistros = document.getElementById("cantidadRegistros");

    if (!input) return;

    const texto = input.value.toLowerCase().trim();
    const filas = document.querySelectorAll("#tablaDatos tbody tr");

    let visibles = 0;

    filas.forEach(function (fila) {
        const contenido = fila.textContent.toLowerCase();

        if (contenido.includes(texto)) {
            fila.style.display = "";
            visibles++;
        } else {
            fila.style.display = "none";
        }
    });

    if (cantidadRegistros) {
        cantidadRegistros.textContent = visibles + " registros";
    }
}

function configurarBuscador() {
    const input = document.getElementById("buscar");
    const boton = document.getElementById("btnBuscar");

    if (input) {
        input.addEventListener("input", buscarTabla);
    }

    if (boton) {
        boton.addEventListener("click", function () {
            buscarTabla();

            if (input) {
                input.focus();
            }
        });
    }
}
async function actualizarTabla() {
    const contenedor = document.getElementById("contenedorTabla");
    const boton = document.getElementById("btnActualizar");
    const cantidadRegistros = document.getElementById("cantidadRegistros");

    if (!contenedor || !boton) return;

    contenedor.classList.remove("actualizando");
    void contenedor.offsetWidth;
    contenedor.classList.add("actualizando");

    boton.disabled = true;
    boton.innerHTML = '<span class="icono-actualizar">↻</span> Actualizando...';

    try {
        await cargarDatosPortal();
        buscarTabla();

        if (cantidadRegistros) {
            const filasVisibles = [
                ...document.querySelectorAll("#tablaDatos tbody tr")
            ].filter(function (fila) {
                return fila.style.display !== "none";
            });

            cantidadRegistros.textContent =
                filasVisibles.length + " registros";
        }

        boton.innerHTML =
            '<span class="icono-actualizar">✓</span> Tabla actualizada';

    } catch (error) {
        console.error("Error al actualizar tabla:", error);

        boton.innerHTML =
            '<span class="icono-actualizar">!</span> Error al actualizar';
    }

    window.setTimeout(function () {
        boton.innerHTML =
            '<span class="icono-actualizar">↻</span> Actualizar tabla';

        boton.disabled = false;
    }, 1500);
}

function configurarBotonActualizar() {
    const boton = document.getElementById("btnActualizar");

    if (!boton) return;

    boton.addEventListener("click", actualizarTabla);
}
function volverMenuPrincipal() {
    window.location.href = "menuprincipal.html";
}

function configurarBotonAtras() {
    const boton = document.getElementById("btnAtras");

    if (!boton) return;

    boton.addEventListener("click", volverMenuPrincipal);
}
function actualizarCantidadInicial() {
    const filas = document.querySelectorAll("#tablaDatos tbody tr");
    const cantidadRegistros = document.getElementById("cantidadRegistros");

    if (cantidadRegistros) {
        cantidadRegistros.textContent = filas.length + " registros";
    }
}
document.addEventListener("DOMContentLoaded", async function () {
    cargarUsuarioPortal();
    configurarMenuUsuario();
    configurarCerrarSesion();
    configurarMenuLateral();
    configurarBuscador();
    configurarBotonActualizar();
    configurarBotonAtras();
    await cargarDatosPortal();
    actualizarCantidadInicial();

});
