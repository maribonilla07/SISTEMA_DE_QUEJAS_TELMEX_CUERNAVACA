const API_REPORTES = "/api/informacion-portal";

const INTERVALO_ACTUALIZACION_FTTH = 30000;


// Evitar consultas simultáneas
let cargandoFTTH = false;


// Control de temporizador
let temporizadorFTTH = null;


// Registros actuales
let registrosFTTH = [];


// Firma de los datos anteriores
let firmaDatosFTTH = "";


// Control de primera carga
let primeraCargaFTTH = true;


/* =========================================================
   REFERENCIAS DEL MENU DE USUARIO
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


/* =========================================================
   CARGAR USUARIO DEL PORTAL
========================================================= */

function cargarUsuarioPortal() {

    const usuarioGuardado =
        localStorage.getItem("usuarioActivo");

    if (!usuarioGuardado) return;

    try {

        const usuario =
            JSON.parse(usuarioGuardado);

        if (usuario.nombre && nombreUsuarioPortal) {

            nombreUsuarioPortal.textContent =
                usuario.nombre;

        }

        if (usuario.rol && rolUsuarioPortal) {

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
        window.location.pathname
            .split("/")
            .pop()
            .toLowerCase();

    document
        .querySelectorAll(".item-menu")
        .forEach(item => {

            const href =
                item.getAttribute("href");

            if (!href) return;

            const enlace =
                href.split("/")
                    .pop()
                    .toLowerCase();

            item.classList.toggle(
                "activo",
                enlace === paginaActual
            );

        });

}


/* =========================================================
   ABRIR MENU USUARIO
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
   BUSCADOR FTTH
   FILTRADO DIRECTO SOBRE LAS FILAS
========================================================= */

function buscar() {

    const campo =
        document.getElementById("buscar");

    const cuerpo =
        document.getElementById("cuerpoTablaFTTH");

    if (!campo || !cuerpo) return;

    const texto =
        normalizarTextoFTTH(campo.value);

    const filas =
        cuerpo.querySelectorAll("tr.elemento-buscable");

    filas.forEach(fila => {

        const contenido =
            fila.dataset.busqueda || "";

        fila.style.display =
            contenido.includes(texto) ? "" : "none";

    });

}


/* =========================================================
   NORMALIZAR TEXTO
   PERMITE COMPARAR NOMBRES DE COLUMNAS
========================================================= */

function normalizarTextoFTTH(texto) {

    return String(texto ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

}


/* =========================================================
   ANIMACION DEL MENU
========================================================= */

function configurarAnimacionMenu() {

    const elementos =
        document.querySelectorAll(".item-menu");

    elementos.forEach(elemento => {

        elemento.addEventListener(
            "mouseenter",
            function() {

                this.classList.add("menu-hover");

            }
        );

        elemento.addEventListener(
            "mouseleave",
            function() {

                this.classList.remove("menu-hover");

            }
        );

    });

}


/* =========================================================
   ANIMACION DE ENTRADA
========================================================= */

function animacionEntradaMenu() {

    const elementos =
        document.querySelectorAll(".item-menu");

    elementos.forEach((elemento, indice) => {

        elemento.style.opacity = "0";

        elemento.style.transform =
            "translateX(-15px)";

        setTimeout(() => {

            elemento.style.transition =
                "opacity .25s ease, transform .25s ease";

            elemento.style.opacity = "1";

            elemento.style.transform =
                "translateX(0)";

            setTimeout(() => {

                elemento.style.opacity = "";

                elemento.style.transform = "";

                elemento.style.transition = "";

            }, 300);

        }, 80 + (indice * 35));

    });

}


/* =========================================================
   COLUMNAS FTTH
   CORRESPONDEN A LOS 26 ENCABEZADOS DEL HTML
========================================================= */

const columnasFTTH = [

    "Puertos Disponibles",
    "Ptos Inst",
    "Ptos Serv",
    "Terminales En Cero",
    "Terminales Con 1 2 Ptos",
    "Terminales Totales",
    "Meses Inventario 12M",
    "Clientes Cobre Por Migrar",
    "Clientes 1P",
    "Infinitum 349",
    "Infinitum 389",
    "Infinitum 479",
    "Infinitum 499",
    "Infinitum 599",
    "Infinitum 649",
    "Bolsa 5",
    "Bolsa 6",
    "Bolsa 7",
    "Casas Pasadas",
    "Casas Pasadas Telmex",
    "Donados",
    "Cts Infi",
    "Cts Infi Ftth",
    "Cts Infi Cobre",
    "Altas Mes Anterior",
    "Altas Mes Actual"

];


/* =========================================================
   ALIAS DE COLUMNAS
   PERMITE LEER DIFERENTES NOMBRES DEL PORTAL
========================================================= */

const aliasColumnasFTTH = {

    "Puertos Disponibles": [
        "Puertos Disponibles",
        "PUERTOS DISPONIBLES"
    ],

    "Ptos Inst": [
        "Ptos Inst",
        "Ptos Instalados",
        "Puertos Instalados"
    ],

    "Ptos Serv": [
        "Ptos Serv",
        "Puertos Servidos"
    ],

    "Terminales En Cero": [
        "Terminales En Cero"
    ],

    "Terminales Con 1 2 Ptos": [
        "Terminales Con 1 2 Ptos",
        "Terminales Con 1-2 Ptos",
        "Terminales Con 1 y 2 Ptos"
    ],

    "Terminales Totales": [
        "Terminales Totales"
    ],

    "Meses Inventario 12M": [
        "Meses Inventario 12M"
    ],

    "Clientes Cobre Por Migrar": [
        "Clientes Cobre Por Migrar"
    ],

    "Clientes 1P": [
        "Clientes 1P"
    ],

    "Infinitum 349": [
        "Infinitum 349"
    ],

    "Infinitum 389": [
        "Infinitum 389"
    ],

    "Infinitum 479": [
        "Infinitum 479"
    ],

    "Infinitum 499": [
        "Infinitum 499"
    ],

    "Infinitum 599": [
        "Infinitum 599"
    ],

    "Infinitum 649": [
        "Infinitum 649"
    ],

    "Bolsa 5": [
        "Bolsa 5"
    ],

    "Bolsa 6": [
        "Bolsa 6"
    ],

    "Bolsa 7": [
        "Bolsa 7"
    ],

    "Casas Pasadas": [
        "Casas Pasadas"
    ],

    "Casas Pasadas Telmex": [
        "Casas Pasadas Telmex"
    ],

    "Donados": [
        "Donados"
    ],

    "Cts Infi": [
        "Cts Infi"
    ],

    "Cts Infi Ftth": [
        "Cts Infi Ftth"
    ],

    "Cts Infi Cobre": [
        "Cts Infi Cobre"
    ],

    "Altas Mes Anterior": [
        "Altas Mes Anterior"
    ],

    "Altas Mes Actual": [
        "Altas Mes Actual"
    ]

};


/* =========================================================
   OBTENER VALOR DE UNA COLUMNA
   BUSQUEDA OPTIMIZADA POR NOMBRE NORMALIZADO
========================================================= */

function obtenerValorFTTH(registro, columna) {

    if (!registro || typeof registro !== "object") {

        return "";

    }

    const alias =
        aliasColumnasFTTH[columna] || [columna];


    // Búsqueda directa
    for (const nombre of alias) {

        if (
            Object.prototype.hasOwnProperty.call(
                registro,
                nombre
            )
        ) {

            return registro[nombre] ?? "";

        }

    }


    // Búsqueda normalizada para diferencias de acentos
    if (!registro.__indicesFTTH) {

        const indices = {};

        Object.keys(registro).forEach(clave => {

            const normalizada =
                normalizarTextoFTTH(clave);

            indices[normalizada] = clave;

        });

        Object.defineProperty(
            registro,
            "__indicesFTTH",
            {
                value: indices,
                enumerable: false
            }
        );

    }


    for (const nombre of alias) {

        const clave =
            registro.__indicesFTTH[
                normalizarTextoFTTH(nombre)
            ];

        if (clave !== undefined) {

            return registro[clave] ?? "";

        }

    }

    return "";

}


/* =========================================================
   EXTRAER REGISTROS DE LA RESPUESTA API
   ADMITE DIFERENTES FORMATOS JSON
========================================================= */

function extraerRegistrosFTTH(respuesta) {

    if (Array.isArray(respuesta)) {

        return respuesta;

    }

    if (!respuesta || typeof respuesta !== "object") {

        return [];

    }

    const posiblesPropiedades = [

        "registros",
        "datos",
        "data",
        "informacion",
        "resultados",
        "rows"

    ];

    for (const propiedad of posiblesPropiedades) {

        if (Array.isArray(respuesta[propiedad])) {

            return respuesta[propiedad];

        }

    }

    return [];

}


/* =========================================================
   GENERAR FIRMA DE DATOS
   EVITA VOLVER A DIBUJAR SI NO HAY CAMBIOS
========================================================= */

function generarFirmaFTTH(registros) {

    const valores = [];

    for (const registro of registros) {

        for (const columna of columnasFTTH) {

            valores.push(
                obtenerValorFTTH(registro, columna)
            );

        }

    }

    return JSON.stringify(valores);

}


/* =========================================================
   MOSTRAR TABLA FTTH
   RENDERIZADO CON DOCUMENTFRAGMENT
========================================================= */

function mostrarTablaFTTH(registros = []) {

    const cuerpo =
        document.getElementById("cuerpoTablaFTTH");

    const tabla =
        document.getElementById("tablaFTTH");

    const contador =
        document.getElementById("totalRegistrosFTTH");

    if (!cuerpo || !tabla) return;


    const fragmento =
        document.createDocumentFragment();


    if (
        !Array.isArray(registros) ||
        registros.length === 0
    ) {

        const fila =
            document.createElement("tr");

        const celda =
            document.createElement("td");

        celda.colSpan = columnasFTTH.length;

        celda.textContent =
            "No hay registros disponibles";

        celda.classList.add(
            "sin-registros-ftth"
        );

        fila.appendChild(celda);

        fragmento.appendChild(fila);

        cuerpo.replaceChildren(fragmento);

        if (contador) {

            contador.textContent =
                "Registros: 0";

        }

        return;

    }


    for (const registro of registros) {

        const fila =
            document.createElement("tr");

        fila.classList.add(
            "elemento-buscable"
        );


        const valoresFila = [];


        for (const columna of columnasFTTH) {

            const valor =
                obtenerValorFTTH(
                    registro,
                    columna
                );


            const celda =
                document.createElement("td");


            celda.textContent =
                valor === null || valor === undefined
                    ? ""
                    : String(valor);


            valoresFila.push(
                normalizarTextoFTTH(valor)
            );


            fila.appendChild(celda);

        }


        // Se utiliza para el buscador
        // sin recorrer las celdas otra vez

        fila.dataset.busqueda =
            valoresFila.join(" ");


        fragmento.appendChild(fila);

    }


    // Una sola operación para actualizar el DOM
    cuerpo.replaceChildren(fragmento);


    if (contador) {

        contador.textContent =
            "Registros: " + registros.length;

    }


    // Conservar búsqueda activa
    const campo =
        document.getElementById("buscar");


    if (
        campo &&
        campo.value.trim() !== ""
    ) {

        buscar();

    }

}


/* =========================================================
   PROCESAR INFORMACION DEL PORTAL
========================================================= */

function procesarDatosFTTH(respuesta) {

    const registros =
        extraerRegistrosFTTH(respuesta);


    if (!Array.isArray(registros)) {

        return;

    }


    const nuevaFirma =
        generarFirmaFTTH(registros);


    // No reconstruir si la información es idéntica
    if (
        !primeraCargaFTTH &&
        nuevaFirma === firmaDatosFTTH
    ) {

        return;

    }


    registrosFTTH = registros;

    firmaDatosFTTH = nuevaFirma;

    primeraCargaFTTH = false;


    mostrarTablaFTTH(registrosFTTH);

}


/* =========================================================
   CARGAR DATOS FTTH
   CONSULTA LA INFORMACION DEL PORTAL
========================================================= */

async function cargarDatosFTTH() {

    if (cargandoFTTH) return;

    cargandoFTTH = true;

    try {

        const respuesta = await fetch(
            API_FTTH,
            {
                method: "GET",
                cache: "no-store",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                }
            }
        );


        const datos =
            await respuesta.json().catch(() => ({}));


        if (!respuesta.ok) {

            throw new Error(
                datos.mensaje ||
                "Error HTTP " + respuesta.status
            );

        }


        procesarDatosFTTH(datos);


    } catch (error) {

        console.error(
            "Error al actualizar información FTTH:",
            error
        );

        // No borrar los datos que ya estaban cargados.
        // Se intentará nuevamente en la siguiente actualización.

    } finally {

        cargandoFTTH = false;

    }

}


/* =========================================================
   ACTUALIZACION AUTOMATICA FTTH
   CADA 30 SEGUNDOS
========================================================= */

function iniciarActualizacionAutomaticaFTTH() {

    detenerActualizacionFTTH();


    // Primera consulta
    cargarDatosFTTH();


    function programarSiguienteActualizacion() {

        temporizadorFTTH = setTimeout(
            async function() {

                await cargarDatosFTTH();

                programarSiguienteActualizacion();

            },
            INTERVALO_ACTUALIZACION_FTTH
        );

    }


    programarSiguienteActualizacion();

}


/* =========================================================
   DETENER ACTUALIZACION AUTOMATICA
========================================================= */

function detenerActualizacionFTTH() {

    if (temporizadorFTTH !== null) {

        clearTimeout(temporizadorFTTH);

        temporizadorFTTH = null;

    }

}


/* =========================================================
   INICIALIZAR TABLA FTTH
========================================================= */

function inicializarTablaFTTH() {

    const tabla =
        document.getElementById("tablaFTTH");

    const cuerpo =
        document.getElementById("cuerpoTablaFTTH");


    if (!tabla || !cuerpo) return;


    mostrarTablaFTTH([]);

    iniciarActualizacionAutomaticaFTTH();

}


/* =========================================================
   INICIALIZACION GENERAL DEL MODULO
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    function() {

        cargarUsuarioPortal();

        configurarUsuario();

        configurarCerrarSesion();

        marcarPaginaActual();

        configurarAnimacionMenu();

        animacionEntradaMenu();

        inicializarTablaFTTH();
    }
);
window.addEventListener(
    "pagehide",
    detenerActualizacionFTTH
);
async function actualizarTablaFTTH() {
    const boton = document.getElementById("btnActualizarFTTH");

    const estado = document.getElementById("estadoActualizacionFTTH");

    if (cargandoFTTH) return;

    if (boton) {
        boton.disabled = true;
        boton.textContent = "⏳ Actualizando...";
    }

    if (estado) {
        estado.textContent = "Consultando información del portal...";
    }

    try {

        await cargarDatosFTTH();

        if (estado) {
            estado.textContent = "Última consulta: " +
                new Date().toLocaleTimeString("es-MX");
        }

    } finally {

        if (boton) {
            boton.disabled = false;
            boton.textContent = "🔄 Actualizar tabla";
        }

    }

}
