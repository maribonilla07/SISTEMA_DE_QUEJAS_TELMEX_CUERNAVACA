let correoUsuario = "";
const btnEnviar = document.getElementById("btnEnviar");
const btnVerificar = document.getElementById("btnVerificar");
const mensajeFeedback = document.getElementById("mensajeFeedback");

async function solicitarToken() {
    const correoInput = document.getElementById("correo");
    correoUsuario = correoInput ? correoInput.value.trim() : "";

    if (!correoUsuario) {
        mostrarMensaje("Ingresa tu correo electrónico.", "red");
        if (correoInput) correoInput.focus();
        return;
    }

    if (btnEnviar) {
        btnEnviar.disabled = true;
        btnEnviar.textContent = "Enviando token...";
    }
    limpiarMensaje();

    try {
        const respuesta = await fetch("/api/solicitar-token", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                correo: correoUsuario
            })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok || !datos.ok) {
            mostrarMensaje(datos.mensaje || "No se pudo generar el token.", "red");
            return;
        }

        // Transición visual al Paso 2 (Validar Token y Nueva Contraseña)
        const paso1 = document.getElementById("paso1");
        const paso2 = document.getElementById("paso2");
        const tituloFormulario = document.getElementById("tituloFormulario");
        const iconoHeader = document.getElementById("iconoHeader");

        if (paso1) paso1.classList.add("oculto");
        if (paso2) paso2.classList.remove("oculto");
        if (tituloFormulario) tituloFormulario.textContent = "Validar Token";
        if (iconoHeader) iconoHeader.textContent = "🔑";

        mostrarMensaje("¡Token enviado con éxito a tu correo!", "green");

    } catch (error) {
        console.error("ERROR DE CONEXIÓN:", error);
        mostrarMensaje("No se pudo conectar con el servidor Flask.", "red");
    } finally {
        if (btnEnviar) {
            btnEnviar.disabled = false;
            btnEnviar.textContent = "Enviar token";
        }
    }
}


// ============================================================
// PASO 2: VALIDAR TOKEN Y CAMBIAR CONTRASEÑA
// ============================================================

async function validarTokenYCambiar() {
    const tokenInput = document.getElementById("tokenVerificacion");
    const passwordInput = document.getElementById("nuevaPassword");

    const token = tokenInput ? tokenInput.value.trim() : "";
    const nuevaPassword = passwordInput ? passwordInput.value : "";

    if (!token || token.length !== 6) {
        mostrarMensaje("El token debe tener exactamente 6 dígitos.", "red");
        if (tokenInput) tokenInput.focus();
        return;
    }

    if (!nuevaPassword) {
        mostrarMensaje("Ingresa tu nueva contraseña.", "red");
        if (passwordInput) passwordInput.focus();
        return;
    }

    if (btnVerificar) {
        btnVerificar.disabled = true;
        btnVerificar.textContent = "Validando token...";
    }
    limpiarMensaje();

    try {
        const respuesta = await fetch("/api/validar-token", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                correo: correoUsuario,
                token: token,
                nueva_password: nuevaPassword
            })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok || !datos.ok) {
            mostrarMensaje(datos.mensaje || "Token inválido o expirado.", "red");
            return;
        }

        mostrarMensaje("¡Contraseña actualizada correctamente! Redirigiendo...", "green");

        // Redirigir al login después de 2 segundos
        setTimeout(() => {
            window.location.href = "login.html";
        }, 2000);

    } catch (error) {
        console.error("ERROR DE CONEXIÓN:", error);
        mostrarMensaje("No se pudo conectar con el servidor Flask.", "red");
    } finally {
        if (btnVerificar) {
            btnVerificar.disabled = false;
            btnVerificar.textContent = "Validar y cambiar contraseña";
        }
    }
}
function regresarPaso1() {
    const paso1 = document.getElementById("paso1");
    const paso2 = document.getElementById("paso2");
    const tituloFormulario = document.getElementById("tituloFormulario");
    const iconoHeader = document.getElementById("iconoHeader");

    if (paso2) paso2.classList.add("oculto");
    if (paso1) paso1.classList.remove("oculto");
    if (tituloFormulario) tituloFormulario.textContent = "Recuperación de contraseña";
    if (iconoHeader) iconoHeader.textContent = "✉";
    
    limpiarMensaje();

    if (btnEnviar) {
        btnEnviar.disabled = false;
        btnEnviar.textContent = "Enviar token";
    }
}

function mostrarMensaje(texto, color) {
    if (mensajeFeedback) {
        mensajeFeedback.textContent = texto;
        mensajeFeedback.style.color = color;
    }
}

function limpiarMensaje() {
    if (mensajeFeedback) {
        mensajeFeedback.textContent = "";
        mensajeFeedback.style.color = "";
    }
}