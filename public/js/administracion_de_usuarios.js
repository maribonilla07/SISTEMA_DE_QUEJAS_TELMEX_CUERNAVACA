/* ============================================================
   ADMINISTRACIÓN DE USUARIOS
   Backend: Python Flask + PostgreSQL
============================================================ */

const API_USUARIOS = "/api/usuarios";

let usuariosRegistrados = [];
let modoEdicion = false;

/* ============================================================
   ELEMENTOS
============================================================ */

const tablaUsuarios = document.getElementById("tablaUsuarios");
const buscarUsuario = document.getElementById("buscarUsuario");
const mensajeActualizacion = document.getElementById("mensajeActualizacion");

const modalUsuario = document.getElementById("modalUsuario");
const formUsuario = document.getElementById("formUsuario");

const campoId = document.getElementById("id_usuario");
const campoNombre = document.getElementById("nombre");
const campoUsuario = document.getElementById("usuario");
const campoCorreo = document.getElementById("correo");
const campoRol = document.getElementById("rol");
const campoPassword = document.getElementById("password");

const mensajeFormulario = document.getElementById("mensajeFormulario");
const btnGuardar = document.getElementById("btnGuardar");
const btnActualizar = document.getElementById("btnActualizar");

/* ============================================================
   PETICIONES A FLASK
============================================================ */

async function solicitarAPI(url, opciones = {}) {
    const respuesta = await fetch(url, {
        credentials: "same-origin",
        ...opciones,
        headers: {
            "Content-Type": "application/json",
            ...(opciones.headers || {})
        }
    });

    const tipo = respuesta.headers.get("content-type") || "";
    let datos = {};

    if (tipo.includes("application/json")) {
        datos = await respuesta.json();
    } else {
        throw new Error("El servidor devolvió una respuesta no válida.");
    }

    if (respuesta.status === 401) {
        throw new Error("Tu sesión ha expirado. Inicia sesión nuevamente.");
    }

    if (respuesta.status === 403) {
        throw new Error(datos.mensaje || datos.error || "No tienes permisos de administrador.");
    }

    if (!respuesta.ok || datos.ok === false) {
        throw new Error(datos.mensaje || datos.error || "No se pudo completar la operación.");
    }

    return datos;
}

/* ============================================================
   ESCAPAR TEXTO HTML
============================================================ */

function escaparHTML(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[caracter]);
}

/* ============================================================
   FORMATEAR FECHAS
============================================================ */

function formatearFecha(valor) {
    if (!valor) return "Sin registro";

    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) {
        return "Sin registro";
    }

    return fecha.toLocaleString("es-MX", {
        dateStyle: "short",
        timeStyle: "short"
    });
}

/* ============================================================
   CARGAR USUARIOS
============================================================ */

async function cargarUsuarios() {
    if (btnActualizar.disabled) return;

    try {
        btnActualizar.disabled = true;
        btnActualizar.textContent = "Actualizando...";
        mensajeActualizacion.textContent = "Consultando usuarios en PostgreSQL...";

        const datos = await solicitarAPI(API_USUARIOS, {
            method: "GET"
        });

        if (!Array.isArray(datos.usuarios)) {
            throw new Error("La respuesta no contiene la lista de usuarios.");
        }

        usuariosRegistrados = datos.usuarios;

        mostrarUsuarios(usuariosRegistrados);
        actualizarEstadisticas(usuariosRegistrados);

        mensajeActualizacion.textContent = `Usuarios actualizados correctamente: ${new Date().toLocaleTimeString("es-MX")}`;

    } catch (error) {
        console.error("[ADMINISTRACIÓN USUARIOS]", error);

        tablaUsuarios.innerHTML = `
            <tr>
                <td colspan="8" style="text-align:center; color:red;">${escaparHTML(error.message)}</td>
            </tr>
        `;

        mensajeActualizacion.textContent = error.message;

    } finally {
        btnActualizar.disabled = false;
        btnActualizar.textContent = "↻ Actualizar";
    }
}

/* ============================================================
   MOSTRAR USUARIOS
============================================================ */

function mostrarUsuarios(lista) {
    if (!lista.length) {
        tablaUsuarios.innerHTML = `
            <tr>
                <td colspan="8" style="text-align:center;">No hay usuarios registrados.</td>
            </tr>
        `;
        return;
    }

    tablaUsuarios.innerHTML = lista.map(usuario => {
        const id = Number(usuario.id_usuario);

        return `
            <tr>
                <td>${escaparHTML(id)}</td>
                <td>${escaparHTML(usuario.nombre)}</td>
                <td>${escaparHTML(usuario.usuario)}</td>
                <td>${escaparHTML(usuario.correo || "Sin correo")}</td>
                <td>${escaparHTML(usuario.rol)}</td>
                <td>${escaparHTML(formatearFecha(usuario.fecha_registro))}</td>
                <td>${escaparHTML(formatearFecha(usuario.ultimo_acceso))}</td>
                <td>
                    <button type="button" onclick="editarUsuario(${id})" style="padding:4px 8px; margin-right:4px; cursor:pointer;">
                        Editar
                    </button>
                    <button type="button" onclick="eliminarUsuario(${id})" style="padding:4px 8px; background:#dc3545; color:white; border:none; border-radius:4px; cursor:pointer;">
                        Eliminar
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

/* ============================================================
   ESTADÍSTICAS
============================================================ */

function actualizarEstadisticas(lista) {
    const total = lista.length;

    const administradores = lista.filter(
        u => String(u.rol).toLowerCase() === "administrador"
    ).length;

    const operadores = lista.filter(
        u => String(u.rol).toLowerCase() === "operador"
    ).length;

    const visitantes = lista.filter(
        u => String(u.rol).toLowerCase() === "visitante"
    ).length;

    document.getElementById("totalUsuarios").textContent = total;
    document.getElementById("totalAdmins").textContent = administradores;
    document.getElementById("totalOperadores").textContent = operadores;
    document.getElementById("totalVisitantes").textContent = visitantes;
}

/* ============================================================
   BUSCADOR
============================================================ */

function filtrarUsuarios() {
    const texto = buscarUsuario.value.trim().toLowerCase();

    const filtrados = usuariosRegistrados.filter(usuario => {
        const contenido = [
            usuario.nombre,
            usuario.usuario,
            usuario.correo,
            usuario.rol
        ].join(" ").toLowerCase();

        return contenido.includes(texto);
    });

    mostrarUsuarios(filtrados);
}

/* ============================================================
   ABRIR MODAL NUEVO USUARIO
============================================================ */

function abrirNuevoUsuario() {
    modoEdicion = false;
    formUsuario.reset();

    campoId.value = "";
    campoPassword.required = true;
    campoPassword.value = "";

    document.getElementById("tituloModal").textContent = "Registrar nuevo usuario";
    document.getElementById("labelPassword").textContent = "Contraseña";
    document.getElementById("ayudaPassword").textContent = "La contraseña debe tener al menos 8 caracteres.";
    btnGuardar.textContent = "Registrar usuario";
    mensajeFormulario.textContent = "";

    modalUsuario.style.display = "flex";
    modalUsuario.setAttribute("aria-hidden", "false");
    campoNombre.focus();
}

/* ============================================================
   EDITAR USUARIO
============================================================ */

function editarUsuario(id) {
    const usuario = usuariosRegistrados.find(
        u => Number(u.id_usuario) === Number(id)
    );

    if (!usuario) {
        alert("No se encontró el usuario seleccionado.");
        return;
    }

    modoEdicion = true;

    campoId.value = usuario.id_usuario;
    campoNombre.value = usuario.nombre || "";
    campoUsuario.value = usuario.usuario || "";
    campoCorreo.value = usuario.correo || "";
    campoRol.value = usuario.rol || "visitante";

    campoPassword.value = "";
    campoPassword.required = false;

    document.getElementById("tituloModal").textContent = "Editar usuario";
    document.getElementById("labelPassword").textContent = "Nueva contraseña";
    document.getElementById("ayudaPassword").textContent = "Deja este campo vacío para conservar la contraseña actual.";
    btnGuardar.textContent = "Guardar cambios";
    mensajeFormulario.textContent = "";

    modalUsuario.style.display = "flex";
    modalUsuario.setAttribute("aria-hidden", "false");
}

/* ============================================================
   CERRAR MODAL
============================================================ */

function cerrarModal() {
    modalUsuario.style.display = "none";
    modalUsuario.setAttribute("aria-hidden", "true");
    formUsuario.reset();
    campoId.value = "";
    mensajeFormulario.textContent = "";
}

window.editarUsuario = editarUsuario;

/* ============================================================
   GUARDAR USUARIO (CREAR / ACTUALIZAR)
============================================================ */

async function guardarUsuario(evento) {
    evento.preventDefault();
    if (btnGuardar.disabled) return;

    const id = campoId.value;

    const datos = {
        nombre: campoNombre.value.trim(),
        usuario: campoUsuario.value.trim(),
        correo: campoCorreo.value.trim(),
        rol: campoRol.value,
        password: campoPassword.value
    };

    if (!datos.nombre || !datos.usuario) {
        mensajeFormulario.textContent = "El nombre y el usuario son obligatorios.";
        return;
    }

    if (!modoEdicion && datos.password.length < 8) {
        mensajeFormulario.textContent = "La contraseña debe tener al menos 8 caracteres.";
        return;
    }

    if (modoEdicion && datos.password && datos.password.length < 8) {
        mensajeFormulario.textContent = "La nueva contraseña debe tener al menos 8 caracteres.";
        return;
    }

    if (modoEdicion && !datos.password) {
        delete datos.password;
    }

    const url = modoEdicion ? `${API_USUARIOS}/${encodeURIComponent(id)}` : API_USUARIOS;
    const metodo = modoEdicion ? "PUT" : "POST";

    try {
        btnGuardar.disabled = true;
        btnGuardar.textContent = "Guardando...";
        mensajeFormulario.textContent = "Guardando información...";

        const resultado = await solicitarAPI(url, {
            method: metodo,
            body: JSON.stringify(datos)
        });

        alert(resultado.mensaje || (modoEdicion ? "Usuario actualizado correctamente." : "Usuario registrado correctamente."));

        cerrarModal();
        await cargarUsuarios();

    } catch (error) {
        console.error("[GUARDAR USUARIO]", error);
        mensajeFormulario.textContent = error.message;

    } finally {
        btnGuardar.disabled = false;
        btnGuardar.textContent = modoEdicion ? "Guardar cambios" : "Registrar usuario";
    }
}

/* ============================================================
   ELIMINAR USUARIO
============================================================ */

async function eliminarUsuario(id) {
    const usuario = usuariosRegistrados.find(
        u => Number(u.id_usuario) === Number(id)
    );

    if (!usuario) {
        alert("No se encontró el usuario seleccionado.");
        return;
    }

    const confirmar = confirm(`¿Deseas eliminar la cuenta de "${usuario.nombre}"?\n\nEsta acción no se puede deshacer.`);
    if (!confirmar) return;

    try {
        const resultado = await solicitarAPI(`${API_USUARIOS}/${encodeURIComponent(id)}`, {
            method: "DELETE"
        });

        alert(resultado.mensaje || "Usuario eliminado correctamente.");
        await cargarUsuarios();

    } catch (error) {
        console.error("[ELIMINAR USUARIO]", error);
        alert(error.message);
    }
}

window.eliminarUsuario = eliminarUsuario;

/* ============================================================
   EVENTOS INICIALES
============================================================ */

document.addEventListener("DOMContentLoaded", () => {
    btnActualizar.addEventListener("click", cargarUsuarios);

    document.getElementById("btnNuevoUsuario")
        .addEventListener("click", abrirNuevoUsuario);

    document.getElementById("btnCerrarModal")
        .addEventListener("click", cerrarModal);

    document.getElementById("btnCancelar")
        .addEventListener("click", cerrarModal);

    buscarUsuario.addEventListener("input", filtrarUsuarios);
    formUsuario.addEventListener("submit", guardarUsuario);

    modalUsuario.addEventListener("click", evento => {
        if (evento.target === modalUsuario) {
            cerrarModal();
        }
    });

    cargarUsuarios();
});