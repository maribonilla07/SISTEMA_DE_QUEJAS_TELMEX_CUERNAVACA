async function iniciarSesion() {

    const usuario = document.getElementById("usuario").value.trim();
    const password = document.getElementById("password").value;

    if (!usuario || !password) {
        alert("Ingresa tu usuario y contraseña.");
        return;
    }

    try {

        const respuesta = await fetch("/api/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ usuario: usuario, password: password })
        });

        const datos = await respuesta.json();

        // Validar credenciales
        if (!respuesta.ok || !datos.ok) {
            alert(datos.mensaje || "Usuario o contraseña incorrectos.");
            return;
        }

        // Validar información del usuario
        if (!datos.id_usuario || !datos.usuario || !datos.rol) {
            alert("El servidor no devolvió todos los datos del usuario.");
            return;
        }

        // Normalizar y validar rol
        const rol = String(datos.rol).trim().toLowerCase();
        const rolesPermitidos = ["administrador", "operador", "visitante"];

        if (!rolesPermitidos.includes(rol)) {
            alert("El usuario tiene un rol no reconocido.");
            return;
        }

        // Guardar usuario activo
        localStorage.setItem("usuarioActivo", JSON.stringify({
            id_usuario: datos.id_usuario,
            nombre: datos.nombre || "",
            usuario: datos.usuario,
            rol: rol,
            correo: datos.correo || ""
        }));

        // Ir al menú principal (aquí aparece la ventana de credenciales)
        window.location.href = "menu-principal.html";

    } catch (error) {

        console.error("Error al iniciar sesión:", error);
        alert("No fue posible conectar con el servidor. Intenta nuevamente.");
    }
}


// Cerrar sesión: cierra también la sesión de Flask y el usuario activo de Selenium
async function cerrarSesionLocal() {

    try {
        await fetch("/api/logout", {
            method: "POST",
            credentials: "same-origin"
        });
    } catch (error) {
        console.error("Error al cerrar sesión en el servidor:", error);
    }

    localStorage.removeItem("usuarioActivo");

    window.location.href = "login.html";
}