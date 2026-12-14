
/* =========================================================
   RESUMEN B
   - Menú lateral
   - Información del usuario
   - Cierre de sesión
   - Buscador
   - Consulta de datos desde PostgreSQL
   - Actualización de la tabla de teléfonos por COPE
========================================================= */

/* =========================================================
   CONFIGURACIÓN
========================================================= */

const API_RESUMEN_B = "/api/resumen-b";

const logoUsuario = document.getElementById("logoUsuario");
const menuUsuario = document.getElementById("menuUsuario");
const btnCerrarSesionPortal = document.getElementById("btnCerrarSesionPortal");
const nombreUsuarioPortal = document.getElementById("nombreUsuarioPortal");
const rolUsuarioPortal = document.getElementById("rolUsuarioPortal");

let datosResumenB = null;
let cargandoResumenB = false;

/*
   Relación entre los nombres que aparecen en el HTML
   y los identificadores de la tabla public.cope.
*/
const COPES_RESUMEN_B = {
    CTCL: 1,
    CTDIN: 2,
    CTZEP: 3,
    CTJOJ: 4
};

/* =========================================================
   USUARIO
========================================================= */

function cargarUsuarioPortal() {
    let usuario = null;

    try {
        const usuarioGuardado =
            sessionStorage.getItem("usuarioActivo") ||
            localStorage.getItem("usuarioActivo");

        if (usuarioGuardado) {
            usuario = JSON.parse(usuarioGuardado);
        }
    } catch (error) {
        console.error("Error al recuperar el usuario:", error);
    }

    if (!usuario) {
        if (nombreUsuarioPortal) {
            nombreUsuarioPortal.textContent = "Usuario";
        }

        if (rolUsuarioPortal) {
            rolUsuarioPortal.textContent = "";
        }

        return;
    }

    if (nombreUsuarioPortal) {
        nombreUsuarioPortal.textContent =
            usuario.nombre ||
            usuario.usuario ||
            usuario.nombre_usuario ||
            "Usuario";
    }

    if (rolUsuarioPortal) {
        rolUsuarioPortal.textContent =
            usuario.rol ||
            usuario.tipo ||
            "";
    }
}

/* =========================================================
   MENÚ
========================================================= */

function seleccionarMenu(elemento) {
    if (!elemento) return;

    document.querySelectorAll(".menu a, .menu li").forEach(item => {
        item.classList.remove("activo");
        item.classList.remove("seleccionado");
    });

    elemento.classList.add("activo");
    elemento.classList.add("seleccionado");
}

function marcarPaginaActual() {
    const paginaActual = window.location.pathname
        .split("/")
        .pop()
        .toLowerCase();

    document.querySelectorAll(".menu a").forEach(enlace => {
        const destino = (enlace.getAttribute("href") || "")
            .split("/")
            .pop()
            .toLowerCase();

        if (destino && destino === paginaActual) {
            seleccionarMenu(enlace);
        }
    });
}

function configurarAnimacionMenu() {
    const elementosMenu = document.querySelectorAll(".menu li");

    elementosMenu.forEach((elemento, indice) => {
        elemento.style.animationDelay = `${indice * 0.04}s`;
    });
}

function animacionEntradaMenu() {
    const elementosMenu = document.querySelectorAll(".menu li");

    elementosMenu.forEach((elemento, indice) => {
        elemento.style.opacity = "0";

        setTimeout(() => {
            elemento.style.transition = "opacity 0.3s ease";
            elemento.style.opacity = "1";
        }, indice * 40);
    });
}

/* =========================================================
   MENÚ DEL USUARIO
========================================================= */

function configurarUsuario() {
    if (!logoUsuario || !menuUsuario) return;

    logoUsuario.addEventListener("click", function (evento) {
        evento.stopPropagation();

        menuUsuario.classList.toggle("mostrar");
        menuUsuario.classList.toggle("activo");
    });

    document.addEventListener("click", function (evento) {
        if (
            !menuUsuario.contains(evento.target) &&
            !logoUsuario.contains(evento.target)
        ) {
            menuUsuario.classList.remove("mostrar");
            menuUsuario.classList.remove("activo");
        }
    });
}

/* =========================================================
   CERRAR SESIÓN
========================================================= */

function configurarCerrarSesion() {
    if (!btnCerrarSesionPortal) return;

    btnCerrarSesionPortal.addEventListener("click", function () {
        sessionStorage.removeItem("usuarioActivo");
        localStorage.removeItem("usuarioActivo");

        sessionStorage.clear();

        window.location.href = "login.html";
    });
}

/* =========================================================
   BUSCADOR
========================================================= */

function buscar() {
    const buscador =
        document.getElementById("buscador") ||
        document.getElementById("buscar") ||
        document.querySelector(".buscador input");

    if (!buscador) return;

    const texto = buscador.value
        .trim()
        .toLowerCase();

    const tablas = document.querySelectorAll(".tabla-resumen");

    tablas.forEach(tabla => {
        const filas = tabla.querySelectorAll("tbody tr");

        filas.forEach(fila => {
            const contenido = fila.textContent.toLowerCase();

            fila.style.display =
                !texto || contenido.includes(texto)
                    ? ""
                    : "none";
        });
    });
}

function configurarBuscador() {
    const buscador =
        document.getElementById("buscador") ||
        document.getElementById("buscar") ||
        document.querySelector(".buscador input");

    if (!buscador) return;

    buscador.addEventListener("input", buscar);

    buscador.addEventListener("keydown", function (evento) {
        if (evento.key === "Enter") {
            evento.preventDefault();
            buscar();
        }
    });
}

/* =========================================================
   UTILIDADES DE RESUMEN B
========================================================= */

function obtenerNumero(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : 0;
}

function formatearNumero(valor) {
    return obtenerNumero(valor).toLocaleString("es-MX");
}

function mostrarMensajeResumenB(mensaje, tipo = "info") {
    let aviso = document.getElementById("avisoResumenB");

    if (!aviso) {
        aviso = document.createElement("div");
        aviso.id = "avisoResumenB";

        aviso.style.padding = "8px 12px";
        aviso.style.margin = "10px 0";
        aviso.style.borderRadius = "5px";
        aviso.style.fontSize = "13px";

        const contenedor =
            document.querySelector(".tablas-resumen") ||
            document.querySelector("main") ||
            document.body;

        contenedor.prepend(aviso);
    }

    aviso.textContent = mensaje;

    aviso.style.background =
        tipo === "error" ? "#f8d7da" :
        tipo === "exito" ? "#d4edda" :
        "#e8f1fb";

    aviso.style.color =
        tipo === "error" ? "#721c24" :
        tipo === "exito" ? "#155724" :
        "#174a75";
}

/* =========================================================
   CONSULTAR API
========================================================= */

async function obtenerDatosResumenB() {
    if (cargandoResumenB) return;

    cargandoResumenB = true;

    const boton = document.getElementById("btnActualizarResumenB");

    if (boton) {
        boton.disabled = true;
        boton.textContent = "Actualizando...";
    }

    try {
        const respuesta = await fetch(API_RESUMEN_B, {
            method: "GET",
            headers: {
                "Accept": "application/json"
            },
            credentials: "same-origin",
            cache: "no-store"
        });

        if (!respuesta.ok) {
            throw new Error(
                `Error del servidor: ${respuesta.status}`
            );
        }

        const resultado = await respuesta.json();

        if (resultado.ok === false) {
            throw new Error(
                resultado.mensaje ||
                resultado.error ||
                "No se pudieron obtener los datos."
            );
        }

        datosResumenB = resultado;

        actualizarTablaTelefonosResumenB(resultado);

        mostrarMensajeResumenB(
            "Información de RESUMEN B actualizada correctamente.",
            "exito"
        );

        const fecha = document.getElementById(
            "fechaActualizacionResumenB"
        );

        if (fecha) {
            fecha.textContent =
                "Última consulta: " +
                new Date().toLocaleString("es-MX");
        }

    } catch (error) {
        console.error("Error al cargar RESUMEN B:", error);

        mostrarMensajeResumenB(
            "No fue posible cargar la información. " + error.message,
            "error"
        );

    } finally {
        cargandoResumenB = false;

        if (boton) {
            boton.disabled = false;
            boton.textContent = "Actualizar";
        }
    }
}

/* =========================================================
   OBTENER INFORMACIÓN DE UN COPE
========================================================= */

function obtenerResumenCope(datos, idCope) {
    const copes = datos.copes || {};

    const cope = copes[String(idCope)] ||
                 copes[idCope] ||
                 {};

    return {
        HOY: cope.HOY || {},
        VENCIDAS: cope.VENCIDAS || {},
        FUTURAS: cope.FUTURAS || {},
        "SIN FECHA": cope["SIN FECHA"] || {}
    };
}

/* =========================================================
   ACTUALIZAR TABLA TELEFONOS / ESTADO
========================================================= */

function actualizarTablaTelefonosResumenB(datos) {
    const tabla = document.querySelector(
        ".tabla-resumen.tabla-telefonos"
    );

    if (!tabla) {
        console.warn("No se encontró la tabla de teléfonos.");
        return;
    }

    const filas = Array.from(
        tabla.querySelectorAll("tbody tr")
    );

    const acumulado = {
        HOY: { pendientes: 0, total: 0 },
        VENCIDAS: { pendientes: 0, total: 0 },
        FUTURAS: { pendientes: 0, total: 0 },
        "SIN FECHA": { pendientes: 0, total: 0 }
    };

    let copeActual = null;

    filas.forEach(fila => {
        const celdas = fila.cells;

        if (!celdas || celdas.length === 0) return;

        const textoFila = fila.textContent
            .trim()
            .toUpperCase();

        /*
           Detectar encabezados de los grupos CTCL, CTJOJ,
           CTDIN y CTZEP.
        */
        const grupoEncontrado = Object.keys(COPES_RESUMEN_B)
            .find(grupo => textoFila.includes(grupo));

        if (
            grupoEncontrado &&
            (
                textoFila.includes("CTCL") ||
                textoFila.includes("CTJOJ") ||
                textoFila.includes("CTDIN") ||
                textoFila.includes("CTZEP")
            )
        ) {
            copeActual = COPES_RESUMEN_B[grupoEncontrado];
            return;
        }

        if (!copeActual) return;

        const clasificacionTexto = textoFila;

        let clasificacion = null;

        if (clasificacionTexto.includes("VENCIDAS")) {
            clasificacion = "VENCIDAS";
        } else if (clasificacionTexto.includes("FUTURAS")) {
            clasificacion = "FUTURAS";
        } else if (
            clasificacionTexto.includes("HOY") &&
            !clasificacionTexto.includes("TOTAL")
        ) {
            clasificacion = "HOY";
        }

        if (!clasificacion) return;

        const resumen = obtenerResumenCope(datos, copeActual);
        const registro = resumen[clasificacion] || {};

        const pendientes = obtenerNumero(
            registro.pendientes
        );

        const total = obtenerNumero(
            registro.total
        );

        /*
           Estructura esperada:
           Celda 0: TELEFONO
           Celda 1: Estado
           Celda 2: PENDIENTE
           Celda 3: Total
           Celda 4: Resultado adicional

           Se conservan las demás celdas sin modificarlas.
        */
        if (celdas.length > 2) {
            celdas[2].textContent =
                formatearNumero(pendientes);
        }

        if (celdas.length > 3) {
            celdas[3].textContent =
                formatearNumero(total);
        }

        acumulado[clasificacion].pendientes += pendientes;
        acumulado[clasificacion].total += total;
    });

    /*
       Actualizar la fila final de totales, si existe.
    */
    const filaTotal = tabla.querySelector(
        "tbody tr.fila-total"
    );

    if (filaTotal && filaTotal.cells.length > 3) {
        const totalPendientes = Object.values(acumulado)
            .reduce((suma, item) => suma + item.pendientes, 0);

        const totalRegistros = Object.values(acumulado)
            .reduce((suma, item) => suma + item.total, 0);

        filaTotal.cells[2].textContent =
            formatearNumero(totalPendientes);

        filaTotal.cells[3].textContent =
            formatearNumero(totalRegistros);
    }
}

/* =========================================================
   BOTÓN ACTUALIZAR
========================================================= */

function configurarBotonActualizarResumenB() {
    let boton = document.getElementById(
        "btnActualizarResumenB"
    );

    /*
       Si el HTML ya tiene un botón con id="btnActualizar",
       se utiliza ese botón para no duplicarlo.
    */
    if (!boton) {
        boton = document.getElementById("btnActualizar");

        if (boton) {
            boton.id = "btnActualizarResumenB";
        }
    }

    /*
       Si no existe ningún botón, se crea uno.
    */
    if (!boton) {
        boton = document.createElement("button");
        boton.id = "btnActualizarResumenB";
        boton.type = "button";
        boton.textContent = "Actualizar";

        boton.style.padding = "9px 18px";
        boton.style.background = "#0066a1";
        boton.style.color = "#ffffff";
        boton.style.border = "none";
        boton.style.borderRadius = "5px";
        boton.style.cursor = "pointer";
        boton.style.margin = "10px 0";

        const encabezado =
            document.querySelector(".encabezado") ||
            document.querySelector(".titulo") ||
            document.querySelector(".tablas-resumen");

        if (encabezado) {
            encabezado.appendChild(boton);
        }
    }

    if (!boton.dataset.eventoConfigurado) {
        boton.addEventListener("click", function () {
            obtenerDatosResumenB();
        });

        boton.dataset.eventoConfigurado = "true";
    }
}

/* =========================================================
   INICIALIZACIÓN
========================================================= */

document.addEventListener("DOMContentLoaded", function () {
    cargarUsuarioPortal();

    configurarUsuario();
    configurarCerrarSesion();

    marcarPaginaActual();
    configurarAnimacionMenu();
    animacionEntradaMenu();

    configurarBuscador();

    configurarBotonActualizarResumenB();

    /*
       Primera consulta automática al abrir la página.
    */
    obtenerDatosResumenB();
});
