const nombre = document.getElementById("nombre");

const correo = document.getElementById("correo");

const codigo = document.getElementById("codigo");

const nuevaPassword =
    document.getElementById("nuevaPassword");

const confirmarPassword =
    document.getElementById("confirmarPassword");

const mensaje =
    document.getElementById("mensaje");

const btnConfirmar =
    document.getElementById("btnConfirmar");

const btnAtras =
    document.getElementById("btnAtras");


/* ============================================================
   VARIABLES DEL SISTEMA
============================================================ */

let correoVerificado = false;

let codigoVerificado = false;


/* ============================================================
   OCULTAR ELEMENTOS AL INICIAR
============================================================ */

if (codigo) {

    codigo.style.display = "none";

}

if (nuevaPassword) {

    nuevaPassword.style.display = "none";

}

if (confirmarPassword) {

    confirmarPassword.style.display = "none";

}


/* ============================================================
   FUNCIÓN MOSTRAR MENSAJE
============================================================ */

function mostrarMensaje(texto, tipo = "error") {

    if (!mensaje) {

        return;

    }

    mensaje.textContent = texto;

    mensaje.className = "";

    mensaje.classList.add(tipo);

}


/* ============================================================
   VALIDAR CORREO
============================================================ */

function correoValido(valor) {

    const regex =
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    return regex.test(valor);

}


/* ============================================================
   MOSTRAR CAMPO CÓDIGO
============================================================ */

function mostrarCampoCodigo() {

    if (!codigo) {

        return;

    }

    codigo.style.display = "block";

    codigo.focus();

}


/* ============================================================
   MOSTRAR CAMPOS DE CONTRASEÑA
============================================================ */

function mostrarCamposPassword() {

    if (nuevaPassword) {

        nuevaPassword.style.display = "block";

    }

    if (confirmarPassword) {

        confirmarPassword.style.display = "block";

    }

}


/* ============================================================
   DESHABILITAR / HABILITAR BOTÓN
============================================================ */

function cambiarEstadoBoton(estado) {

    if (!btnConfirmar) {

        return;

    }

    btnConfirmar.disabled = estado;

}


/* ============================================================
   SOLICITAR CÓDIGO
============================================================ */

async function solicitarCodigo() {

    const correoIngresado =
        correo.value.trim().toLowerCase();


    /* --------------------------------------------------------
       VALIDAR CORREO VACÍO
    -------------------------------------------------------- */

    if (!correoIngresado) {

        mostrarMensaje(
            "Ingresa tu correo electrónico",
            "error"
        );

        correo.focus();

        return;

    }


    /* --------------------------------------------------------
       VALIDAR FORMATO
    -------------------------------------------------------- */

    if (!correoValido(correoIngresado)) {

        mostrarMensaje(
            "Ingresa un correo electrónico válido",
            "error"
        );

        correo.focus();

        return;

    }


    /* --------------------------------------------------------
       DESHABILITAR BOTÓN
    -------------------------------------------------------- */

    cambiarEstadoBoton(true);

    mostrarMensaje(
        "Verificando correo...",
        "info"
    );


    try {

        /* ----------------------------------------------------
           ENVIAR CORREO AL SERVIDOR
        ---------------------------------------------------- */

        const respuesta = await fetch(
            "/api/recuperar/verificar",
            {

                method: "POST",

                headers: {

                    "Content-Type":
                        "application/json"

                },

                body: JSON.stringify({

                    correo:
                        correoIngresado

                })

            }
        );


        const resultado =
            await respuesta.json();


        /* ----------------------------------------------------
           ERROR
        ---------------------------------------------------- */

        if (!respuesta.ok || !resultado.ok) {

            mostrarMensaje(
                resultado.mensaje ||
                "No se pudo enviar el código",
                "error"
            );

            cambiarEstadoBoton(false);

            return;

        }


        /* ----------------------------------------------------
           CORREO CORRECTO
        ---------------------------------------------------- */

        correoVerificado = true;


        mostrarMensaje(
            "Se envió un código de 6 dígitos a tu correo.",
            "exito"
        );


        mostrarCampoCodigo();


        /* ----------------------------------------------------
           CAMBIAR TEXTO DEL BOTÓN
        ---------------------------------------------------- */

        if (btnConfirmar) {

            btnConfirmar.textContent =
                "Verificar código";

        }


        cambiarEstadoBoton(false);


    } catch (error) {

        console.error(
            "Error:",
            error
        );

        mostrarMensaje(
            "No se pudo conectar con el servidor.",
            "error"
        );

        cambiarEstadoBoton(false);

    }

}


/* ============================================================
   VERIFICAR CÓDIGO
============================================================ */

async function verificarCodigo() {

    const correoIngresado =
        correo.value.trim().toLowerCase();

    const codigoIngresado =
        codigo.value.trim();


    /* --------------------------------------------------------
       VALIDAR CÓDIGO
    -------------------------------------------------------- */

    if (!codigoIngresado) {

        mostrarMensaje(
            "Ingresa el código que recibiste por correo.",
            "error"
        );

        codigo.focus();

        return;

    }


    if (
        !/^\d{6}$/.test(codigoIngresado)
    ) {

        mostrarMensaje(
            "El código debe tener exactamente 6 dígitos.",
            "error"
        );

        codigo.focus();

        return;

    }


    /* --------------------------------------------------------
       DESHABILITAR BOTÓN
    -------------------------------------------------------- */

    cambiarEstadoBoton(true);

    mostrarMensaje(
        "Verificando código...",
        "info"
    );


    try {

        const respuesta = await fetch(
            "/api/recuperar/verificar-codigo",
            {

                method: "POST",

                headers: {

                    "Content-Type":
                        "application/json"

                },

                body: JSON.stringify({

                    correo:
                        correoIngresado,

                    codigo:
                        codigoIngresado

                })

            }
        );


        const resultado =
            await respuesta.json();


        /* ----------------------------------------------------
           CÓDIGO INCORRECTO
        ---------------------------------------------------- */

        if (!respuesta.ok || !resultado.ok) {

            mostrarMensaje(
                resultado.mensaje ||
                "El código no es válido.",
                "error"
            );

            cambiarEstadoBoton(false);

            return;

        }


        /* ----------------------------------------------------
           CÓDIGO CORRECTO
        ---------------------------------------------------- */

        codigoVerificado = true;


        mostrarMensaje(
            "Código correcto. Ahora puedes cambiar tu contraseña.",
            "exito"
        );


        mostrarCamposPassword();


        /* ----------------------------------------------------
           CAMBIAR TEXTO DEL BOTÓN
        ---------------------------------------------------- */

        if (btnConfirmar) {

            btnConfirmar.textContent =
                "Cambiar contraseña";

        }


        cambiarEstadoBoton(false);


    } catch (error) {

        console.error(
            "Error:",
            error
        );

        mostrarMensaje(
            "No se pudo conectar con el servidor.",
            "error"
        );

        cambiarEstadoBoton(false);

    }

}


/* ============================================================
   CAMBIAR CONTRASEÑA
============================================================ */

async function cambiarPassword() {

    const correoIngresado =
        correo.value.trim().toLowerCase();

    const codigoIngresado =
        codigo.value.trim();

    const passwordNueva =
        nuevaPassword.value.trim();

    const passwordConfirmada =
        confirmarPassword.value.trim();


    /* --------------------------------------------------------
       VALIDAR CONTRASEÑA
    -------------------------------------------------------- */

    if (!passwordNueva) {

        mostrarMensaje(
            "Ingresa una nueva contraseña.",
            "error"
        );

        nuevaPassword.focus();

        return;

    }


    /* --------------------------------------------------------
       LONGITUD
    -------------------------------------------------------- */

    if (passwordNueva.length < 6) {

        mostrarMensaje(
            "La contraseña debe tener al menos 6 caracteres.",
            "error"
        );

        nuevaPassword.focus();

        return;

    }


    /* --------------------------------------------------------
       CONFIRMAR
    -------------------------------------------------------- */

    if (!passwordConfirmada) {

        mostrarMensaje(
            "Confirma tu nueva contraseña.",
            "error"
        );

        confirmarPassword.focus();

        return;

    }


    /* --------------------------------------------------------
       COMPARAR
    -------------------------------------------------------- */

    if (
        passwordNueva !==
        passwordConfirmada
    ) {

        mostrarMensaje(
            "Las contraseñas no coinciden.",
            "error"
        );

        confirmarPassword.focus();

        return;

    }


    /* --------------------------------------------------------
       DESHABILITAR BOTÓN
    -------------------------------------------------------- */

    cambiarEstadoBoton(true);

    mostrarMensaje(
        "Actualizando contraseña...",
        "info"
    );


    try {

        const respuesta = await fetch(
            "/api/recuperar/cambiar",
            {

                method: "POST",

                headers: {

                    "Content-Type":
                        "application/json"

                },

                body: JSON.stringify({

                    correo:
                        correoIngresado,

                    codigo:
                        codigoIngresado,

                    nuevaPassword:
                        passwordNueva,

                    confirmarPassword:
                        passwordConfirmada

                })

            }
        );


        const resultado =
            await respuesta.json();


        /* ----------------------------------------------------
           ERROR
        ---------------------------------------------------- */

        if (!respuesta.ok || !resultado.ok) {

            mostrarMensaje(
                resultado.mensaje ||
                "No se pudo cambiar la contraseña.",
                "error"
            );

            cambiarEstadoBoton(false);

            return;

        }


        /* ----------------------------------------------------
           CAMBIO CORRECTO
        ---------------------------------------------------- */

        mostrarMensaje(
            "Contraseña actualizada correctamente. Regresando al inicio de sesión...",
            "exito"
        );


        /* ----------------------------------------------------
           DESHABILITAR CAMPOS
        ---------------------------------------------------- */

        correo.disabled = true;

        codigo.disabled = true;

        nuevaPassword.disabled = true;

        confirmarPassword.disabled = true;

        cambiarEstadoBoton(true);


        /* ----------------------------------------------------
           REGRESAR AL LOGIN
        ---------------------------------------------------- */

        setTimeout(() => {

            window.location.href =
                "login.html";

        }, 2500);


    } catch (error) {

        console.error(
            "Error:",
            error
        );

        mostrarMensaje(
            "No se pudo conectar con el servidor.",
            "error"
        );

        cambiarEstadoBoton(false);

    }

}


/* ============================================================
   BOTÓN PRINCIPAL
============================================================ */

if (btnConfirmar) {

    btnConfirmar.addEventListener(
        "click",
        async function () {

            /* -----------------------------------------------
               PASO 1: ENVIAR CÓDIGO
            ------------------------------------------------ */

            if (!correoVerificado) {

                await solicitarCodigo();

                return;

            }


            /* -----------------------------------------------
               PASO 2: VERIFICAR CÓDIGO
            ------------------------------------------------ */

            if (
                correoVerificado &&
                !codigoVerificado
            ) {

                await verificarCodigo();

                return;

            }


            /* -----------------------------------------------
               PASO 3: CAMBIAR CONTRASEÑA
            ------------------------------------------------ */

            if (
                correoVerificado &&
                codigoVerificado
            ) {

                await cambiarPassword();

            }

        }
    );

}


/* ============================================================
   BOTÓN ATRÁS
============================================================ */

if (btnAtras) {

    btnAtras.addEventListener(
        "click",
        function () {

            window.location.href =
                "login.html";

        }
    );

}


/* ============================================================
   SOLO PERMITIR NÚMEROS EN EL CÓDIGO
============================================================ */

if (codigo) {

    codigo.addEventListener(
        "input",
        function () {

            this.value =
                this.value.replace(
                    /\D/g,
                    ""
                );

        }
    );

}
fetch("/api/usuarios/registrar", {
    method: "POST",
    headers: {
        "Content-Type": "application/json"
    },
    body: JSON.stringify({
        nombre: nombreUsuario,
        usuario: nombreLogin,
        correo: correoUsuario,
        password: password,
        rol: rolUsuario
    })
})
.then(respuesta => respuesta.json())
.then(data => {
    if (!data.ok) {
        mensaje.textContent = data.mensaje;
        mensaje.style.color = "red";
        btnCrearCuenta.disabled = false;
        btnCrearCuenta.textContent = "Confirmar";
        return;
    }

    mensaje.textContent = "✓ ¡Registro exitoso! Revisa tu correo electrónico para confirmar y activar tu cuenta.";
    mensaje.style.color = "green";
    
    // Opcional: limpiar formulario o deshabilitar botón
    btnCrearCuenta.textContent = "Correo enviado";
})