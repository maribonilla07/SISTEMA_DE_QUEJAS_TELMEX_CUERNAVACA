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

    /*
       IMPORTANTE:
       No usamos preventDefault().
       Por lo tanto el enlace href
       continúa funcionando normalmente.
    */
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

            const enlace =
                item
                    .getAttribute("href")
                    .split("/")
                    .pop()
                    .toLowerCase();

            if (enlace === paginaActual) {

                item.classList.add("activo");

            } else {

                item.classList.remove("activo");

            }

        });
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
            ".elemento-buscable"
        );

    if (elementos.length === 0) {
        return;
    }

    elementos.forEach(
        elemento => {

            const contenido =
                elemento.textContent
                    .toLowerCase();

            if (
                contenido.includes(texto)
            ) {

                elemento.style.display = "";

            } else {

                elemento.style.display =
                    "none";

            }

        }
    );
}

document.addEventListener(
    "DOMContentLoaded",
    function() {
        cargarUsuarioPortal();

        configurarUsuario();

        configurarCerrarSesion();

        marcarPaginaActual();

    }
);