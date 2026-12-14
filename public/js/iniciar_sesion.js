
// ============================================================
// INICIO DE SESIÓN
// Conexión con Flask + PostgreSQL
// ============================================================

const formularioLogin = document.getElementById("formularioLogin");
const mensaje = document.getElementById("mensaje");
const btnAtras = document.getElementById("btnAtras");


// ============================================================
// NORMALIZAR ROLES
// ============================================================

function normalizarRol(rol) {

    return String(rol || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

}


// ============================================================
// BOTÓN ATRÁS
// ============================================================

if (btnAtras) {

    btnAtras.addEventListener("click", function () {

        window.location.href = "login.html";

    });

}


// ============================================================
// INICIO DE SESIÓN
// ============================================================

if (formularioLogin) {

    formularioLogin.addEventListener("submit", async function (evento) {

        evento.preventDefault();

        const usuarioElemento = document.getElementById("usuario");
        const passwordElemento = document.getElementById("password");
        const rolElemento = document.getElementById("rol");

        // --------------------------------------------------------
        // COMPROBAR ELEMENTOS
        // --------------------------------------------------------

        if (!usuarioElemento || !passwordElemento || !rolElemento) {

            mensaje.textContent =
                "Error: no se encontraron todos los campos del formulario.";

            mensaje.style.color = "red";

            return;

        }

        // --------------------------------------------------------
        // OBTENER VALORES
        // --------------------------------------------------------

        const usuario = usuarioElemento.value.trim();
        const password = passwordElemento.value;
        const rolSeleccionado = normalizarRol(rolElemento.value);

        // --------------------------------------------------------
        // LIMPIAR MENSAJE
        // --------------------------------------------------------

        if (mensaje) {

            mensaje.textContent = "";
            mensaje.style.color = "";

        }

        // --------------------------------------------------------
        // VALIDAR CAMPOS
        // --------------------------------------------------------

        if (!usuario) {

            mensaje.textContent = "Ingresa tu usuario.";
            mensaje.style.color = "red";
            usuarioElemento.focus();

            return;

        }

        if (!password) {

            mensaje.textContent = "Ingresa tu contraseña.";
            mensaje.style.color = "red";
            passwordElemento.focus();

            return;

        }

        if (!rolSeleccionado) {

            mensaje.textContent = "Selecciona un rol.";
            mensaje.style.color = "red";
            rolElemento.focus();

            return;

        }

        // --------------------------------------------------------
        // BOTÓN CONFIRMAR
        // --------------------------------------------------------

        const botonConfirmar =
            formularioLogin.querySelector('button[type="submit"]');

        if (botonConfirmar) {

            botonConfirmar.disabled = true;
            botonConfirmar.textContent = "Verificando...";

        }

        try {

            // ----------------------------------------------------
            // ENVIAR DATOS A FLASK
            // ----------------------------------------------------

            const respuesta = await fetch("/api/login", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                credentials: "same-origin",

                body: JSON.stringify({

                    usuario: usuario,
                    password: password

                })

            });

            const datos = await respuesta.json();

            // ----------------------------------------------------
            // VALIDAR USUARIO Y CONTRASEÑA
            // ----------------------------------------------------

            if (!respuesta.ok || !datos.ok) {

                mensaje.textContent =
                    datos.mensaje || "Usuario o contraseña incorrectos.";

                mensaje.style.color = "red";

                return;

            }

            // ----------------------------------------------------
            // VALIDAR DATOS DEL USUARIO
            // ----------------------------------------------------

            if (
                !datos.id_usuario ||
                !datos.usuario ||
                !datos.rol
            ) {

                mensaje.textContent =
                    "El servidor no devolvió todos los datos del usuario.";

                mensaje.style.color = "red";

                return;

            }

            // ----------------------------------------------------
            // NORMALIZAR ROLES
            // ----------------------------------------------------

            const rolRegistrado = normalizarRol(datos.rol);

            const rolSolicitado = normalizarRol(rolSeleccionado);

            const rolesPermitidos = [
                "administrador",
                "operador",
                "visitante"
            ];

            // ----------------------------------------------------
            // VALIDAR QUE EL ROL REGISTRADO SEA VÁLIDO
            // ----------------------------------------------------

            if (!rolesPermitidos.includes(rolRegistrado)) {

                mensaje.textContent =
                    "El usuario tiene un rol no reconocido.";

                mensaje.style.color = "red";

                return;

            }

            // ----------------------------------------------------
            // VALIDAR QUE EL ROL SELECCIONADO SEA VÁLIDO
            // ----------------------------------------------------

            if (!rolesPermitidos.includes(rolSolicitado)) {

                mensaje.textContent =
                    "Selecciona un rol válido.";

                mensaje.style.color = "red";

                return;

            }

            // ----------------------------------------------------
            // COMPARAR ROL SELECCIONADO CONTRA ROL REGISTRADO
            // ----------------------------------------------------

            if (rolRegistrado !== rolSolicitado) {

                mensaje.textContent =
                    "Acceso denegado. El rol seleccionado no coincide con el rol registrado para este usuario.";

                mensaje.style.color = "red";

                // Eliminar cualquier sesión anterior.
                localStorage.removeItem("usuarioActivo");
                sessionStorage.removeItem("usuarioActivo");
                sessionStorage.removeItem("usuario");

                return;

            }

            // ----------------------------------------------------
            // CONSTRUIR OBJETO DEL USUARIO ACTIVO
            // ----------------------------------------------------

            const usuarioActivo = {

                id_usuario: datos.id_usuario,

                nombre: datos.nombre || "",

                usuario: datos.usuario,

                rol: rolRegistrado,

                correo: datos.correo || ""

            };

            // ----------------------------------------------------
            // LIMPIAR SESIONES ANTERIORES
            // ----------------------------------------------------

            localStorage.removeItem("usuarioActivo");

            sessionStorage.removeItem("usuarioActivo");

            sessionStorage.removeItem("usuario");

            // ----------------------------------------------------
            // GUARDAR USUARIO ACTIVO
            // ----------------------------------------------------

            localStorage.setItem(
                "usuarioActivo",
                JSON.stringify(usuarioActivo)
            );

            // ----------------------------------------------------
            // LOGIN CORRECTO
            // ----------------------------------------------------

            mensaje.textContent =
                "Inicio de sesión correcto.";

            mensaje.style.color = "green";

            console.log("==============================");
            console.log("USUARIO ACTIVO:", usuarioActivo);
            console.log("ID:", usuarioActivo.id_usuario);
            console.log("NOMBRE:", usuarioActivo.nombre);
            console.log("ROL:", usuarioActivo.rol);
            console.log("==============================");

            // ----------------------------------------------------
            // REDIRIGIR AL MENÚ PRINCIPAL
            // ----------------------------------------------------

            setTimeout(function () {

                window.location.href = "menuprincipal.html";

            }, 800);

        } catch (error) {

            console.error("ERROR DE CONEXIÓN:", error);

            mensaje.textContent =
                "No se pudo conectar con el servidor Flask.";

            mensaje.style.color = "red";

        } finally {

            if (botonConfirmar) {

                botonConfirmar.disabled = false;
                botonConfirmar.textContent = "Confirmar";

            }

        }

    });

}
