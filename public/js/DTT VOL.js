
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

function cargarUsuarioPortal() {
    const usuarioGuardado =
        localStorage.getItem("usuarioActivo");
    if (!usuarioGuardado) {
        return;
    }
    try {
        const usuario =
            JSON.parse(usuarioGuardado);

        if (
            nombreUsuarioPortal &&
            usuario.nombre
        ) {

            nombreUsuarioPortal.textContent =
                usuario.nombre;
        }
        if (
            rolUsuarioPortal &&
            usuario.rol
        ) {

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

    if (!elemento) {
        return;
    }


    /* -----------------------------------------
       QUITAR ACTIVO
    ----------------------------------------- */

    document
        .querySelectorAll(".item-menu")
        .forEach(item => {

            item.classList.remove("activo");

        });


    /* -----------------------------------------
       ACTIVAR ELEMENTO
    ----------------------------------------- */

    elemento.classList.add("activo");

}


/* =========================================================
   MARCAR PAGINA ACTUAL
========================================================= */

function marcarPaginaActual() {

    let paginaActual =
        window.location.pathname
            .split("/")
            .pop()
            .toLowerCase();


    /* -----------------------------------------
       DECODIFICAR ESPACIOS Y CARACTERES
    ----------------------------------------- */

    try {

        paginaActual =
            decodeURIComponent(
                paginaActual
            );

    } catch (error) {

        console.warn(
            "No se pudo decodificar la URL:",
            error
        );

    }


    /* -----------------------------------------
       REVISAR TODOS LOS ELEMENTOS
    ----------------------------------------- */

    document
        .querySelectorAll(".item-menu")
        .forEach(item => {

            const href =
                item.getAttribute("href");


            /* ---------------------------------
               SI NO TIENE HREF
            --------------------------------- */

            if (!href) {
                return;
            }


            let paginaEnlace =
                href
                    .split("/")
                    .pop()
                    .toLowerCase();


            /* ---------------------------------
               DECODIFICAR ENLACE
            --------------------------------- */

            try {

                paginaEnlace =
                    decodeURIComponent(
                        paginaEnlace
                    );

            } catch (error) {

                console.warn(
                    "No se pudo decodificar enlace:",
                    error
                );

            }


            /* ---------------------------------
               QUITAR ACTIVO
            --------------------------------- */

            item.classList.remove(
                "activo"
            );


            /* ---------------------------------
               COMPARAR PAGINA
            --------------------------------- */

            if (
                paginaEnlace ===
                paginaActual
            ) {

                item.classList.add(
                    "activo"
                );

            }

        });

}


/* =========================================================
   ANIMACION DEL MENU
========================================================= */

function configurarAnimacionMenu() {

    const elementos =
        document.querySelectorAll(
            ".item-menu"
        );


    elementos.forEach(
        (elemento, indice) => {


            /* ---------------------------------
               ANIMACION AL ENTRAR
            --------------------------------- */

            elemento.style.animationDelay =
                `${indice * 0.025}s`;


            /* ---------------------------------
               CLICK
            --------------------------------- */

            elemento.addEventListener(
                "click",
                function() {

                    seleccionarMenu(
                        this
                    );

                }
            );


            /* ---------------------------------
               EFECTO MOUSE ENTER
            --------------------------------- */

            elemento.addEventListener(
                "mouseenter",
                function() {

                    this.classList.add(
                        "menu-hover"
                    );

                }
            );


            /* ---------------------------------
               EFECTO MOUSE LEAVE
            --------------------------------- */

            elemento.addEventListener(
                "mouseleave",
                function() {

                    this.classList.remove(
                        "menu-hover"
                    );

                }
            );

        }
    );

}


/* =========================================================
   ABRIR / CERRAR MENU DE USUARIO
========================================================= */

function configurarUsuario() {

    if (
        !logoUsuario ||
        !menuUsuario
    ) {

        return;

    }


    /* -----------------------------------------
       ABRIR MENU
    ----------------------------------------- */

    logoUsuario.addEventListener(
        "click",
        function(event) {

            event.stopPropagation();

            menuUsuario.classList.toggle(
                "visible"
            );

        }
    );


    /* -----------------------------------------
       EVITAR CIERRE AL HACER CLICK DENTRO
    ----------------------------------------- */

    menuUsuario.addEventListener(
        "click",
        function(event) {

            event.stopPropagation();

        }
    );


    /* -----------------------------------------
       CERRAR AL HACER CLICK FUERA
    ----------------------------------------- */

    document.addEventListener(
        "click",
        function() {

            menuUsuario.classList.remove(
                "visible"
            );

        }
    );

}


/* =========================================================
   CERRAR SESION
========================================================= */

function configurarCerrarSesion() {

    if (
        !btnCerrarSesionPortal
    ) {

        return;

    }


    btnCerrarSesionPortal.addEventListener(
        "click",
        function(event) {

            event.preventDefault();

            event.stopPropagation();


            /* ---------------------------------
               LIMPIAR SESION
            --------------------------------- */

            sessionStorage.clear();

            localStorage.removeItem(
                "usuarioActivo"
            );


            /* ---------------------------------
               CERRAR MENU
            --------------------------------- */

            if (menuUsuario) {

                menuUsuario.classList.remove(
                    "visible"
                );

            }


            /* ---------------------------------
               IR AL LOGIN
            --------------------------------- */

            window.location.href =
                "login.html";

        }
    );

}


/* =========================================================
   BUSCADOR
========================================================= */

function buscar() {

    const campo =
        document.getElementById(
            "buscar"
        );


    if (!campo) {
        return;
    }


    const texto =
        campo.value
            .toLowerCase()
            .trim();


    const elementos =
        document.querySelectorAll(
            ".elemento-buscable"
        );


    /* -----------------------------------------
       SI NO EXISTEN ELEMENTOS
    ----------------------------------------- */

    if (
        elementos.length === 0
    ) {

        return;

    }


    /* -----------------------------------------
       FILTRAR
    ----------------------------------------- */

    elementos.forEach(
        elemento => {

            const contenido =
                elemento.textContent
                    .toLowerCase();


            if (
                contenido.includes(
                    texto
                )
            ) {

                elemento.style.display =
                    "";

            } else {

                elemento.style.display =
                    "none";

            }

        }
    );

}


/* =========================================================
   TECLA ENTER EN BUSCADOR
========================================================= */

function configurarBuscador() {

    const campo =
        document.getElementById(
            "buscar"
        );


    if (!campo) {
        return;
    }


    campo.addEventListener(
        "keydown",
        function(event) {

            if (
                event.key ===
                "Enter"
            ) {

                buscar();

            }

        }
    );

}


/* =========================================================
   ANIMACION DE ENTRADA DEL MENU
========================================================= */

function animacionEntradaMenu() {

    const elementos =
        document.querySelectorAll(
            ".item-menu"
        );


    elementos.forEach(
        (elemento, indice) => {

            elemento.style.opacity =
                "0";

            elemento.style.transform =
                "translateX(-15px)";


            setTimeout(
                function() {

                    elemento.style.transition =
                        "opacity .25s ease, transform .25s ease";

                    elemento.style.opacity =
                        "1";

                    elemento.style.transform =
                        "";

                },
                50 + (indice * 30)
            );

        }
    );

}


/* =========================================================
   DETECTAR CAMBIO DE PAGINA
========================================================= */

function actualizarMenuActivo() {

    marcarPaginaActual();

}


/* =========================================================
   INICIALIZACION
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    function() {
        cargarUsuarioPortal();


        /* ---------------------------- ---------
           MENU USUARIO
        ------------------------------------- */

        configurarUsuario();


        /* -------------------------------------
           CERRAR SESION
        ------------------------------------- */

        configurarCerrarSesion();


        /* -------------------------------------
           PAGINA ACTUAL
        ------------------------------------- */

        marcarPaginaActual();


        /* -------------------------------------
           ANIMACION MENU
        ------------------------------------- */

        configurarAnimacionMenu();

        animacionEntradaMenu();


        /* -------------------------------------
           BUSCADOR
        ------------------------------------- */

        configurarBuscador();

    }
);

/* ============================================================
   INTEGRACIÓN DTT VOL CON FLASK Y POSTGRESQL
   Conserva las funciones existentes del menú y del usuario.
   ============================================================ */

(() => {
    "use strict";

    const DTT_API_BASE = "/api/dtt-vol";
    const DTT_COPES = ["CUAUTLA", "ZEPEDA", "JOJUTLA", "DIANA"];

    // Consultar Flask y validar la respuesta.
    async function dttSolicitar(ruta) {
        const respuesta = await fetch(`${DTT_API_BASE}${ruta}`, {
            method: "GET",
            headers: { Accept: "application/json" },
            credentials: "same-origin",
            cache: "no-store"
        });

        let resultado;

        try {
            resultado = await respuesta.json();
        } catch {
            throw new Error(
                `Respuesta no válida del servidor: HTTP ${respuesta.status}`
            );
        }

        if (!respuesta.ok || resultado.ok === false) {
            throw new Error(
                resultado.mensaje ||
                resultado.error ||
                `Error HTTP ${respuesta.status}`
            );
        }

        // Acepta directamente un arreglo o la propiedad datos.
        const datos = Array.isArray(resultado)
            ? resultado
            : resultado.datos;

        if (!Array.isArray(datos)) {
            throw new Error(
                "La API debe devolver un arreglo o una propiedad datos."
            );
        }

        return datos;
    }

    // Evitar que el texto recibido se interprete como HTML.
    function dttEscapar(valor) {
        return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[caracter]);
    }

    function dttNumero(valor) {
        const numero = Number(valor ?? 0);

        return Number.isFinite(numero)
            ? numero.toLocaleString("es-MX")
            : "0";
    }

    function dttNormalizarCope(valor) {
        const cope = String(valor ?? "")
            .trim()
            .toUpperCase();

        if (cope === "ABRAHAM ZEPEDA") {
            return "ZEPEDA";
        }

        return cope;
    }

    // Identificar a qué sede pertenece cada contenedor.
    function dttObtenerCope(contenedor) {
        const identificador =
            contenedor.dataset.dttCope ||
            contenedor.dataset.cope ||
            contenedor.dataset.sede;

        if (identificador) {
            return dttNormalizarCope(identificador);
        }

        const titulo = contenedor.querySelector(
            "h1, h2, h3, h4, .titulo-sede, .nombre-sede"
        );

        const texto = titulo?.textContent.toUpperCase() || "";

        return DTT_COPES.find(cope =>
            texto.includes(cope) ||
            (cope === "ZEPEDA" && texto.includes("ABRAHAM ZEPEDA"))
        ) || "";
    }

    // Construir la tabla con los datos devueltos por Flask.
    function dttCrearTabla(contenedor, filas, cope) {
        let tabla = contenedor.matches("table")
            ? contenedor
            : contenedor.querySelector("table.tabla-dtt, table");

        if (!tabla) {
            tabla = document.createElement("table");
            tabla.className = "tabla-dtt";
            contenedor.appendChild(tabla);
        }

        tabla.classList.add("tabla-dtt");

        const filasNormales = filas.filter(fila =>
            Number(fila.es_total_general) !== 1
        );

        const htmlFilas = filasNormales.map(fila => {
            const esTotal =
                String(fila.distrito || "").trim().toUpperCase() === "TOTAL";

            return `
                <tr class="${esTotal ? "fila-total" : ""}">
                    <td>${dttEscapar(fila.area || "Sin área")}</td>
                    <td>${dttEscapar(fila.distrito || "")}</td>
                    <td class="numero">${dttNumero(fila.ingreso_0)}</td>
                    <td class="numero">${dttNumero(fila.ingreso_1)}</td>
                    <td class="numero">${dttNumero(fila.total)}</td>
                </tr>
            `;
        }).join("");

        const totalGeneral = filas.find(fila =>
            Number(fila.es_total_general) === 1
        );

        const pie = totalGeneral ? `
            <tfoot>
                <tr class="fila-total-general">
                    <th colspan="2">TOTAL GENERAL</th>
                    <th class="numero">${dttNumero(totalGeneral.ingreso_0)}</th>
                    <th class="numero">${dttNumero(totalGeneral.ingreso_1)}</th>
                    <th class="numero">${dttNumero(totalGeneral.total)}</th>
                </tr>
            </tfoot>
        ` : "";

        tabla.innerHTML = `
            <thead>
                <tr>
                    <th>Área</th>
                    <th>Distrito</th>
                    <th>Ingreso 0</th>
                    <th>Ingreso 1</th>
                    <th>Total</th>
                </tr>
            </thead>
            <tbody>
                ${htmlFilas || `
                    <tr>
                        <td colspan="5">
                            Sin información para esta sede.
                        </td>
                    </tr>
                `}
            </tbody>
            ${pie}
        `;

        tabla.setAttribute("aria-label", `Volumen de quejas ${cope}`);
    }

    function dttMostrarError(contenedor, mensaje) {
        let aviso = contenedor.querySelector(":scope > .dtt-vol-error");

        if (!aviso) {
            aviso = document.createElement("p");
            aviso.className = "dtt-vol-error";
            aviso.setAttribute("role", "alert");
            contenedor.prepend(aviso);
        }

        aviso.textContent = `No fue posible cargar DTT VOL: ${mensaje}`;
    }

    // Cargar una sede.
    async function dttCargarTablaSede(contenedor, cope) {
        if (!DTT_COPES.includes(cope)) return;

        try {
            const filas = await dttSolicitar(
                `/tabla-dinamica?cope=${encodeURIComponent(cope)}`
            );

            const aviso = contenedor.querySelector(
                ":scope > .dtt-vol-error"
            );

            if (aviso) aviso.remove();

            dttCrearTabla(contenedor, filas, cope);

        } catch (error) {
            console.error(`[DTT VOL] Error en ${cope}:`, error);
            dttMostrarError(contenedor, error.message);
        }
    }

    // Cargar el resumen, si existe en el HTML.
    async function dttCargarResumen() {
        const resumen = document.querySelector(
            "#resumenDttVol, [data-dtt-resumen]"
        );

        if (!resumen) return;

        try {
            const datos = await dttSolicitar("/resumen");

            resumen.innerHTML = datos.map(fila => `
                <div class="dtt-resumen-sede">
                    <strong>${dttEscapar(fila.sede)}</strong>
                    <span>Ingreso 0: ${dttNumero(fila.ingreso_0)}</span>
                    <span>Ingreso 1: ${dttNumero(fila.ingreso_1)}</span>
                    <span>Total: ${dttNumero(fila.total)}</span>
                </div>
            `).join("") || "Sin información disponible.";

        } catch (error) {
            console.error("[DTT VOL] Error en resumen:", error);
            resumen.textContent =
                `No fue posible cargar el resumen: ${error.message}`;
        }
    }

    // Recargar todas las sedes.
    async function dttCargarTodo() {
        const contenedores = document.querySelectorAll(
            ".bloque-sede, [data-dtt-cope]"
        );

        const tareas = [];

        contenedores.forEach(contenedor => {
            const cope = dttNormalizarCope(
                dttObtenerCope(contenedor)
            );

            if (DTT_COPES.includes(cope)) {
                tareas.push(dttCargarTablaSede(contenedor, cope));
            }
        });

        await Promise.all(tareas);
        await dttCargarResumen();
    }

    function dttConfigurarEventos() {
        // Actualizar al cambiar el filtro de sede.
        document.querySelectorAll(
            "select[data-cope], select[name='cope'], " +
            "#filtroCope, #cope, #sede"
        ).forEach(select => {
            if (select.dataset.dttListener === "1") return;

            select.dataset.dttListener = "1";

            select.addEventListener("change", () => {
                const cope = dttNormalizarCope(select.value);

                const contenedor = select.closest(
                    ".bloque-sede, [data-dtt-cope]"
                );

                const destino = contenedor ||
                    document.querySelector(
                        `.bloque-sede[data-cope="${cope}"], ` +
                        `[data-dtt-cope="${cope}"]`
                    );

                if (destino && DTT_COPES.includes(cope)) {
                    dttCargarTablaSede(destino, cope);
                }
            });
        });

        // Conservar los botones existentes y añadir actualización.
        document.querySelectorAll(
            "[data-accion='actualizar-dtt-vol'], " +
            "#btnActualizarDttVol, #btnActualizar"
        ).forEach(boton => {
            if (boton.dataset.dttListener === "1") return;

            boton.dataset.dttListener = "1";

            boton.addEventListener("click", evento => {
                evento.preventDefault();
                dttCargarTodo();
            });
        });
    }

    function dttInicializar() {
        const existeDtt = document.querySelector(
            ".bloque-sede, [data-dtt-cope], " +
            "#resumenDttVol, [data-dtt-resumen]"
        );

        // No ejecutar en páginas que no sean DTT VOL.
        if (!existeDtt) return;

        dttConfigurarEventos();
        dttCargarTodo();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            dttInicializar,
            { once: true }
        );
    } else {
        dttInicializar();
    }

    // Permitir que otras funciones soliciten una actualización.
    window.cargarDatosDttVol = dttCargarTodo;

})();
