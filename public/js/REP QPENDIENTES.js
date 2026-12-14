/* =========================================================
   USUARIO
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
   CARGAR USUARIO
========================================================= */

function cargarUsuarioPortal() {

    const usuarioGuardado =
        localStorage.getItem("usuarioActivo");

    if (usuarioGuardado) {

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
        )
        .split("/")
        .pop()
        .toLowerCase()
        .trim();


    document
        .querySelectorAll(".item-menu")
        .forEach(item => {

            const href =
                item.getAttribute("href");

            if (!href) {
                return;
            }


            const enlace =
                decodeURIComponent(href)
                    .split("/")
                    .pop()
                    .toLowerCase()
                    .trim();


            if (enlace === paginaActual) {

                item.classList.add("activo");

            } else {

                item.classList.remove("activo");

            }

        });
}


/* =========================================================
   ANIMACION DEL MENU
========================================================= */

function configurarAnimacionMenu() {

    const botonesMenu =
        document.querySelectorAll(
            ".panel-menu .item-menu"
        );


    botonesMenu.forEach(
        boton => {

            boton.addEventListener(
                "mouseenter",
                function() {

                    this.style.transform =
                        "translateX(5px)";

                    this.style.boxShadow =
                        "0 2px 6px rgba(0, 0, 0, 0.12)";

                }
            );


            boton.addEventListener(
                "mouseleave",
                function() {

                    this.style.transform = "";

                    this.style.boxShadow = "";

                }
            );


            boton.addEventListener(
                "mousedown",
                function() {

                    this.style.transform =
                        "translateX(3px) scale(0.98)";

                }
            );


            boton.addEventListener(
                "mouseup",
                function() {

                    this.style.transform =
                        "translateX(5px)";

                }
            );


            boton.addEventListener(
                "click",
                function() {

                    seleccionarMenu(this);

                }
            );

        }
    );
}


/* =========================================================
   ABRIR MENU USUARIO
========================================================= */

function configurarUsuario() {

    if (!logoUsuario || !menuUsuario) {

        return;
    }


    logoUsuario.addEventListener(
        "click",
        function(event) {

            event.stopPropagation();

            menuUsuario.classList.toggle(
                "visible"
            );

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

    if (!btnCerrarSesionPortal) {

        return;
    }


    btnCerrarSesionPortal.addEventListener(
        "click",
        function() {

            sessionStorage.clear();

            localStorage.removeItem(
                "usuarioActivo"
            );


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
        document.getElementById("buscar");


    if (!campo) {

        return;
    }


    const texto =
        campo.value
            .toLowerCase()
            .trim();


    const elementos =
        document.querySelectorAll(
            ".item-menu"
        );


    elementos.forEach(
        elemento => {

            const contenido =
                elemento.textContent
                    .toLowerCase();


            if (
                contenido.includes(texto)
            ) {

                elemento.style.display =
                    "flex";

            } else {

                elemento.style.display =
                    "none";

            }

        }
    );

}


/* =========================================================
   CONFIGURAR BUSCADOR
========================================================= */

function configurarBuscador() {

    const campo =
        document.getElementById("buscar");


    const boton =
        document.getElementById("btnBuscar");


    if (campo) {

        campo.addEventListener(
            "input",
            function() {

                buscar();

            }
        );


        campo.addEventListener(
            "keydown",
            function(event) {

                if (
                    event.key === "Enter"
                ) {

                    buscar();

                }

            }
        );

    }


    if (boton) {

        boton.addEventListener(
            "click",
            function() {

                buscar();

            }
        );

    }

}


/* =========================================================
   TABLERO DE QUEJAS PENDIENTES
========================================================= */

const TablerosQuejas = (function () {

    const IDS = [
        "tblLiquidadas", "tblResumen", "tblHibernacion", "tblDesagregacion",
        "tblTotales", "tblComerciales", "tblResidenciales",
        "tblCase", "tblEscalacion"
    ];

    function num(texto) {
        const n = parseFloat(String(texto).replace(/,/g, ""));
        return isNaN(n) ? 0 : n;
    }

    function pintar(celda, valor) {
        celda.textContent =
            (valor === null || valor === undefined || valor === "")
                ? "" : valor;

        if (celda.classList.contains("tq-lvr")) {
            const n = num(celda.textContent);
            celda.classList.toggle("tq-neg", n < 0);
            celda.classList.toggle("tq-pos", n > 0);
        }
    }

    function buscarFila(tbody, nombre) {
        return Array.from(tbody.querySelectorAll("tr[data-fila]"))
            .find(tr => tr.dataset.fila === nombre) || null;
    }

    function crearFila(tabla, nombre) {

        const clases = JSON.parse(tabla.dataset.clases || "[]");
        const hayTotal = tabla.dataset.total === "1";
        const n = parseInt(tabla.dataset.cols, 10) || 0;

        const tr = document.createElement("tr");
        tr.dataset.fila = nombre;
        tr.dataset.dinamica = "1";

        const th = document.createElement("th");
        th.className = "tq-ct";
        th.textContent = nombre;
        tr.appendChild(th);

        const columnas = n === 0 ? 1 : n + (hayTotal ? 1 : 0);

        for (let i = 0; i < columnas; i++) {
            const td = document.createElement("td");
            if (i < n && clases[i]) td.className = clases[i];
            if (hayTotal && i === n) td.className = "tq-tot";
            tr.appendChild(td);
        }
        return tr;
    }

    function recalcularTotales(tabla) {

        const tbody = tabla.tBodies[0];
        const filas = Array.from(tbody.querySelectorAll("tr[data-fila]"));
        const grupo = tbody.querySelector("tr[data-grupo]");
        const pie = tabla.tFoot ? tabla.tFoot.rows[0] : null;

        if (!filas.length) return;

        const columnas = filas[0].querySelectorAll("td").length;
        const sumas = new Array(columnas).fill(0);

        filas.forEach(tr => {
            tr.querySelectorAll("td").forEach((td, i) => {
                sumas[i] += num(td.textContent);
            });
        });

        [grupo, pie].forEach(tr => {
            if (!tr) return;
            tr.querySelectorAll("td").forEach((td, i) => {
                if (i < columnas) pintar(td, sumas[i]);
            });
        });
    }

    function llenar(id, datos, opciones) {

        const tabla = document.getElementById(id);
        if (!tabla) return;

        const opc = opciones || {};
        const tbody = tabla.tBodies[0];
        const n = parseInt(tabla.dataset.cols, 10) || 0;
        const hayTotal = tabla.dataset.total === "1";

        Object.keys(datos).forEach(nombre => {

            let tr = buscarFila(tbody, nombre);

            if (!tr) {
                tr = crearFila(tabla, nombre);
                tbody.appendChild(tr);
            }

            let valores = datos[nombre].slice();

            if (id === "tblResumen" && valores.length === 3) {
                valores.push(num(valores[1]) - num(valores[0]));
            } else if (hayTotal && valores.length === n) {
                valores.push(valores.reduce((a, v) => a + num(v), 0));
            } else if (n === 0 && valores.length === 0) {
                valores = [""];
            }

            tr.querySelectorAll("td").forEach((td, i) => {
                pintar(td, valores[i]);
            });
        });

        if (opc.totales !== false) recalcularTotales(tabla);
    }

    function limpiar(id) {

        const tabla = document.getElementById(id);
        if (!tabla) return;

        tabla.tBodies[0]
            .querySelectorAll("tr[data-dinamica]")
            .forEach(tr => tr.remove());

        tabla.querySelectorAll("tbody td, tfoot td").forEach(td => {
            td.textContent = "";
            td.classList.remove("tq-neg", "tq-pos");
        });
    }

    function limpiarTodo() {
        IDS.forEach(limpiar);
    }

    function filtro(id, nombre, valor) {

        const tabla = document.getElementById(id);
        if (!tabla) return;

        const bloque = tabla.closest(".tq-bloque");
        if (!bloque) return;

        const celda = Array.from(bloque.querySelectorAll("[data-filtro]"))
            .find(c => c.dataset.filtro === nombre);

        if (celda && celda.firstElementChild) {
            celda.firstElementChild.textContent = valor;
        }
    }

    function ponerFecha() {

        const celda = document.getElementById("tqFecha");
        if (!celda) return;

        celda.textContent = new Date().toLocaleDateString("es-MX", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }

    return { llenar, limpiar, limpiarTodo, filtro, ponerFecha };

})();


/* =========================================================
   CARGA DE DATOS DESDE LA API (/api/rep-qpendientes)
========================================================= */

let cargandoQP = false;
let ultimaActualizacionQP = null;

function pintarFechaCorteQP(iso) {

    const celda = document.getElementById("tqFecha");

    if (!celda || !iso) return;

    const [a, m, d] = iso.split("-").map(Number);

    celda.textContent = new Date(a, m - 1, d).toLocaleDateString("es-MX", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

function setEstadoRefrescoQP(mensaje, tipo = "info") {
    const estadoEl = document.getElementById("estadoActualizacionQP");
    if (!estadoEl) return;

    estadoEl.textContent = mensaje;
    estadoEl.dataset.estado = tipo;
}

function setBotonRefrescarCargando(cargando) {
    const btn = document.getElementById("btnRefrescarTablas");
    if (!btn) return;

    btn.disabled = cargando;
    btn.classList.toggle("cargando", cargando);

    const texto = btn.querySelector(".texto-refrescar");
    if (texto) {
        texto.textContent = cargando ? "Actualizando..." : "Actualizar tablas";
    }
}

async function cargarTableroQuejas(forzar = false) {

    if (cargandoQP) return;

    cargandoQP = true;
    setBotonRefrescarCargando(true);

    if (forzar) {
        setEstadoRefrescoQP("Consultando datos...", "cargando");
    }

    try {

        const respuesta = await fetch(
            "/api/rep-qpendientes" + (forzar ? "?forzar=1" : ""),
            {
                cache: "no-store",
                headers: { "Accept": "application/json" }
            }
        );

        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const datos = await respuesta.json();

        if (!datos.ok) {
            throw new Error(datos.mensaje || "Error del servidor");
        }

        if (!forzar && datos.actualizado === ultimaActualizacionQP) {
            return;
        }

        ultimaActualizacionQP = datos.actualizado;

        TablerosQuejas.limpiarTodo();

        Object.entries(datos.tablas).forEach(([id, filas]) => {
            TablerosQuejas.llenar(id, filas);
        });

        pintarFechaCorteQP(datos.fecha_corte);

        const hora = new Date().toLocaleTimeString("es-MX", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
        });
        setEstadoRefrescoQP(`Actualizado a las ${hora}`, "ok");

    } catch (error) {

        console.error("Error al cargar REP QPENDIENTES:", error);
        setEstadoRefrescoQP("Error al actualizar tablas", "error");

    } finally {

        cargandoQP = false;
        setBotonRefrescarCargando(false);
    }
}

function configurarBotonRefrescarTablas() {
    const btn = document.getElementById("btnRefrescarTablas");
    if (!btn) return;

    btn.addEventListener("click", function () {
        cargarTableroQuejas(true);
    });
}
document.addEventListener("DOMContentLoaded", function () {

    cargarUsuarioPortal();
    configurarUsuario();
    configurarCerrarSesion();
    marcarPaginaActual();
    configurarAnimacionMenu();
    configurarBuscador();
    TablerosQuejas.ponerFecha();
    configurarBotonRefrescarTablas();
    cargarTableroQuejas();

    setInterval(function () {
        if (!document.hidden) cargarTableroQuejas();
    }, 5 * 60 * 1000);

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) cargarTableroQuejas();
    });
});