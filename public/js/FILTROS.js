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


    /*
       En esta página se busca
       dentro de los botones del menú.
    */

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
   INICIALIZACION
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    function() {

        cargarUsuarioPortal();

        configurarUsuario();

        configurarCerrarSesion();

        marcarPaginaActual();

        configurarAnimacionMenu();

        configurarBuscador();

    }
);