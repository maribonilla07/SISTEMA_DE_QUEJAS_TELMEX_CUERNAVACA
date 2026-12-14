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
const API_QUEJAS = "/api/quejas";
const API_COLUMNAS_QUEJAS = "/api/quejas/columnas";
const API_COMENTARIOS_QUEJAS = "/api/quejas/comentario";
const API_VALORES_QUEJAS = "/api/quejas/valores-personalizados";

let registrosQuejas = [];
let columnasPersonalizadas = [];
let paginaQuejas = 1;
let totalPaginasQuejas = 1;
let busquedaQuejas = "";

const LIMITE_POR_PAGINA = 50;


/* =========================================================
   UTILIDADES
========================================================= */

function escaparHTML(valor) {
    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}


function mostrarMensajeQuejas(mensaje, tipo = "info") {
    const elemento =
        document.getElementById("mensajeQuejas");

    if (!elemento) {
        console.log(mensaje);
        return;
    }

    elemento.textContent = mensaje;
    elemento.dataset.tipo = tipo;
}


function obtenerFolio(registro) {
    if (!registro || typeof registro !== "object") {
        return "";
    }

    if (registro._folio_clave !== undefined) {
        return String(registro._folio_clave ?? "");
    }

    const posibles = [
        "folio",
        "FOLIO",
        "numfolio",
        "numero_folio",
        "queja_folio",
        "id_queja"
    ];

    for (const nombre of posibles) {
        if (registro[nombre] !== undefined &&
            registro[nombre] !== null) {
            return String(registro[nombre]);
        }
    }

    const clave = Object.keys(registro).find(
        nombre => posibles.includes(nombre.toLowerCase())
    );

    return clave ? String(registro[clave] ?? "") : "";
}


function obtenerValorRegistro(registro, nombres) {
    if (!registro || typeof registro !== "object") {
        return "";
    }

    for (const nombre of nombres) {
        if (
            registro[nombre] !== undefined &&
            registro[nombre] !== null
        ) {
            return registro[nombre];
        }
    }

    const claves = Object.keys(registro);

    for (const nombre of nombres) {
        const encontrada = claves.find(
            clave => clave.toLowerCase() === nombre.toLowerCase()
        );

        if (encontrada) {
            return registro[encontrada] ?? "";
        }
    }

    return "";
}


async function respuestaJSON(respuesta) {
    const contenido = await respuesta.text();

    let datos;

    try {
        datos = contenido ? JSON.parse(contenido) : {};
    } catch {
        throw new Error(
            "El servidor no devolvió JSON válido. Comprueba la ruta Flask."
        );
    }

    if (!respuesta.ok) {
        throw new Error(
            datos.error ||
            datos.mensaje ||
            `Error HTTP ${respuesta.status}`
        );
    }

    if (datos.ok === false) {
        throw new Error(
            datos.error || datos.mensaje || "La operación no se completó."
        );
    }

    return datos;
}


/* =========================================================
   CARGAR USUARIO
========================================================= */

function cargarUsuarioPortal() {
    const usuarioGuardado =
        localStorage.getItem("usuarioActivo");

    if (usuarioGuardado) {
        try {
            const usuario = JSON.parse(usuarioGuardado);

            if (nombreUsuarioPortal && usuario.nombre) {
                nombreUsuarioPortal.textContent = usuario.nombre;
            }

            if (rolUsuarioPortal && usuario.rol) {
                rolUsuarioPortal.textContent = usuario.rol;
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

    if (elemento) {
        elemento.classList.add("activo");
    }
}


/* =========================================================
   MARCAR PAGINA ACTUAL
========================================================= */

function marcarPaginaActual() {
    const paginaActual =
        decodeURIComponent(window.location.pathname)
            .split("/")
            .pop()
            .toLowerCase()
            .trim();

    document
        .querySelectorAll(".item-menu")
        .forEach(item => {
            const href = item.getAttribute("href");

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

    botonesMenu.forEach(boton => {
        boton.addEventListener("mouseenter", function() {
            this.style.transform = "translateX(5px)";
            this.style.boxShadow =
                "0 2px 6px rgba(0, 0, 0, 0.12)";
        });

        boton.addEventListener("mouseleave", function() {
            this.style.transform = "";
            this.style.boxShadow = "";
        });

        boton.addEventListener("mousedown", function() {
            this.style.transform =
                "translateX(3px) scale(0.98)";
        });

        boton.addEventListener("mouseup", function() {
            this.style.transform = "translateX(5px)";
        });

        boton.addEventListener("click", function() {
            seleccionarMenu(this);
        });
    });
}


/* =========================================================
   ABRIR MENU USUARIO
========================================================= */

function configurarUsuario() {
    if (!logoUsuario || !menuUsuario) {
        return;
    }

    logoUsuario.addEventListener("click", function(event) {
        event.stopPropagation();
        menuUsuario.classList.toggle("visible");
    });

    menuUsuario.addEventListener("click", function(event) {
        event.stopPropagation();
    });

    document.addEventListener("click", function() {
        menuUsuario.classList.remove("visible");
    });
}


/* =========================================================
   CERRAR SESION
========================================================= */

function configurarCerrarSesion() {
    if (!btnCerrarSesionPortal) {
        return;
    }

    btnCerrarSesionPortal.addEventListener("click", function() {
        sessionStorage.clear();
        localStorage.removeItem("usuarioActivo");

        window.location.href = "login.html";
    });
}


/* =========================================================
   BUSCADOR ORIGINAL DEL MENU
   Se conserva para páginas sin tabla de quejas.
========================================================= */

function buscarMenu() {
    const campo = document.getElementById("buscar");

    if (!campo) {
        return;
    }

    const texto = campo.value.toLowerCase().trim();

    document
        .querySelectorAll(".item-menu")
        .forEach(elemento => {
            const contenido =
                elemento.textContent.toLowerCase();

            elemento.style.display =
                contenido.includes(texto) ? "flex" : "none";
        });
}


/* =========================================================
   CARGAR QUEJAS DESDE FLASK
========================================================= */

async function cargarQuejas(opciones = {}) {
    const cuerpo =
        document.getElementById("cuerpoTablaQuejas");

    if (!cuerpo) {
        return;
    }

    if (opciones.reiniciarPagina) {
        paginaQuejas = 1;
    }

    mostrarMensajeQuejas("Consultando quejas...", "info");

    cuerpo.innerHTML = `
        <tr>
            <td colspan="20">Cargando información...</td>
        </tr>
    `;

    try {
        const parametros = new URLSearchParams({
            pagina: String(paginaQuejas),
            limite: String(LIMITE_POR_PAGINA),
            buscar: busquedaQuejas
        });

        const respuesta = await fetch(
            `${API_QUEJAS}?${parametros.toString()}`,
            {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                }
            }
        );

        const datos = await respuestaJSON(respuesta);

        const lista = Array.isArray(datos)
            ? datos
            : (
                datos.registros ||
                datos.quejas ||
                datos.resultados ||
                []
            );

        registrosQuejas = lista;

        if (Number.isFinite(Number(datos.total))) {
            const total = Number(datos.total);

            totalPaginasQuejas = Math.max(
                1,
                Math.ceil(total / LIMITE_POR_PAGINA)
            );

            actualizarPaginacion(total);
        } else {
            totalPaginasQuejas = 1;
            actualizarPaginacion(lista.length);
        }

        await cargarColumnasPersonalizadas(false);

        renderizarTablaQuejas();

        mostrarMensajeQuejas(
            `Se cargaron ${lista.length} registros en esta página.`,
            "correcto"
        );

    } catch (error) {
        console.error("Error al cargar quejas:", error);

        cuerpo.innerHTML = `
            <tr>
                <td colspan="20">
                    No se pudieron cargar las quejas.
                    Comprueba que Flask tenga activa la ruta
                    GET /api/quejas.
                </td>
            </tr>
        `;

        mostrarMensajeQuejas(error.message, "error");
    }
}


/* =========================================================
   COLUMNAS PERSONALIZADAS
========================================================= */

async function cargarColumnasPersonalizadas(recargarTabla = true) {
    try {
        const respuesta = await fetch(
            API_COLUMNAS_QUEJAS,
            {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                }
            }
        );

        if (!respuesta.ok) {
            throw new Error("No se pudieron consultar las columnas.");
        }

        const datos = await respuestaJSON(respuesta);

        columnasPersonalizadas = Array.isArray(datos)
            ? datos
            : (datos.columnas || []);

        if (recargarTabla) {
            renderizarTablaQuejas();
        }

    } catch (error) {
        console.warn(
            "No se pudieron cargar las columnas personalizadas:",
            error.message
        );

        columnasPersonalizadas = [];
    }
}


/* =========================================================
   RENDERIZAR TABLA DE QUEJAS
========================================================= */

function renderizarTablaQuejas() {
    const encabezado =
        document.getElementById("encabezadoTablaQuejas");

    const cuerpo =
        document.getElementById("cuerpoTablaQuejas");

    if (!encabezado || !cuerpo) {
        return;
    }

    const columnasBase = [
        {
            clave: "_folio_clave",
            titulo: "Folio",
            tipo: "base"
        },
        {
            clave: "telefono",
            titulo: "Teléfono",
            posibles: [
                "telefono",
                "teléfono",
                "telefono_cliente",
                "numtelefono",
                "numero_telefonico",
                "tel"
            ],
            tipo: "base"
        },
        {
            clave: "empresa",
            titulo: "Empresa",
            posibles: [
                "empresa",
                "nombre_empresa",
                "razon_social",
                "cliente"
            ],
            tipo: "base"
        },
        {
            clave: "cope",
            titulo: "COPE",
            posibles: [
                "cope",
                "nombre_cope",
                "id_cope"
            ],
            tipo: "base"
        },
        {
            clave: "estado",
            titulo: "Estado",
            posibles: [
                "estado",
                "plexestado",
                "estatus",
                "status"
            ],
            tipo: "base"
        }
    ];

    const columnasExtras = columnasPersonalizadas
        .filter(columna => columna.activa !== false)
        .sort((a, b) =>
            Number(a.posicion || 0) - Number(b.posicion || 0)
        );

    encabezado.innerHTML = `
        <tr>
            ${columnasBase.map(columna => `
                <th>${escaparHTML(columna.titulo)}</th>
            `).join("")}

            <th>Comentario</th>

            ${columnasExtras.map(columna => `
                <th>${escaparHTML(
                    columna.nombre_visual || columna.nombre_columna
                )}</th>
            `).join("")}

            <th>Acciones</th>
        </tr>
    `;

    if (!registrosQuejas.length) {
        cuerpo.innerHTML = `
            <tr>
                <td colspan="${columnasBase.length + columnasExtras.length + 2}">
                    No se encontraron quejas.
                </td>
            </tr>
        `;
        return;
    }
    cuerpo.innerHTML = registrosQuejas.map((registro, indice) => {
        const folio = obtenerFolio(registro);

        const comentario =
            registro._comentario ??
            registro.comentario ??
            "";

        const valores =
            registro._personalizados || {};

        const celdasBase = columnasBase.map(columna => {
            let valor = "";

            if (columna.clave === "_folio_clave") {
                valor = folio;
            } else {
                valor = obtenerValorRegistro(
                    registro,
                    columna.posibles || [columna.clave]
                );
            }

            return `
                <td>${escaparHTML(valor)}</td>
            `;
        }).join("");

        const celdasPersonalizadas = columnasExtras.map(columna => {
            const clave =
                columna.clave_columna ||
                columna.nombre_columna ||
                "";

            const valor = valores[clave] ?? "";

            return `
                <td>
                    <input
                        type="text"
                        class="campo-personalizado-queja"
                        data-indice="${indice}"
                        data-folio="${escaparHTML(folio)}"
                        data-clave="${escaparHTML(clave)}"
                        value="${escaparHTML(valor)}"
                        aria-label="${escaparHTML(
                            columna.nombre_visual || clave
                        )}">
                </td>
            `;
        }).join("");

        return `
            <tr data-folio="${escaparHTML(folio)}">
                ${celdasBase}

                <td>
                    <textarea
                        class="campo-comentario-queja"
                        data-folio="${escaparHTML(folio)}"
                        rows="2"
                        aria-label="Comentario para folio ${escaparHTML(folio)}"
                    >${escaparHTML(comentario)}</textarea>
                </td>

                ${celdasPersonalizadas}

                <td>
                    <button
                        type="button"
                        class="btn-tabla btn-guardar-fila"
                        data-folio="${escaparHTML(folio)}">
                        💾 Guardar
                    </button>
                </td>
            </tr>
        `;
    }).join("");

    configurarGuardadoDeFilas();
}


/* =========================================================
   GUARDAR COMENTARIOS Y VALORES PERSONALIZADOS
========================================================= */

function configurarGuardadoDeFilas() {
    document
        .querySelectorAll(".btn-guardar-fila")
        .forEach(boton => {
            boton.addEventListener("click", async function() {
                const fila = this.closest("tr");

                if (!fila) {
                    return;
                }

                const folio = this.dataset.folio;

                if (!folio) {
                    mostrarMensajeQuejas(
                        "No se pudo identificar el folio de esta queja.",
                        "error"
                    );
                    return;
                }

                const campoComentario =
                    fila.querySelector(".campo-comentario-queja");

                const comentario =
                    campoComentario ? campoComentario.value : "";

                const valores = {};

                fila.querySelectorAll(
                    ".campo-personalizado-queja"
                ).forEach(campo => {
                    valores[campo.dataset.clave] = campo.value;
                });

                this.disabled = true;
                this.textContent = "Guardando...";

                try {
                    const respuestaComentario = await fetch(
                        API_COMENTARIOS_QUEJAS,
                        {
                            method: "POST",
                            credentials: "same-origin",
                            headers: {
                                "Content-Type": "application/json",
                                "Accept": "application/json"
                            },
                            body: JSON.stringify({
                                folio: folio,
                                comentario: comentario
                            })
                        }
                    );

                    await respuestaJSON(respuestaComentario);

                    if (Object.keys(valores).length > 0) {
                        const respuestaValores = await fetch(
                            API_VALORES_QUEJAS,
                            {
                                method: "PUT",
                                credentials: "same-origin",
                                headers: {
                                    "Content-Type": "application/json",
                                    "Accept": "application/json"
                                },
                                body: JSON.stringify({
                                    folio: folio,
                                    datos: valores
                                })
                            }
                        );

                        await respuestaJSON(respuestaValores);
                    }

                    mostrarMensajeQuejas(
                        `Se guardaron los cambios de la queja ${folio}.`,
                        "correcto"
                    );

                } catch (error) {
                    console.error("Error al guardar fila:", error);

                    mostrarMensajeQuejas(
                        `No se pudieron guardar los cambios: ${error.message}`,
                        "error"
                    );

                } finally {
                    this.disabled = false;
                    this.textContent = "💾 Guardar";
                }
            });
        });
}


/* =========================================================
   AGREGAR COLUMNA PERSONALIZADA
========================================================= */

function configurarModalColumnas() {
    const botonAgregar =
        document.getElementById("btnAgregarColumnaQueja");

    const modal =
        document.getElementById("modalColumnaQueja");

    const formulario =
        document.getElementById("formColumnaQueja");

    const botonCerrar =
        document.getElementById("btnCerrarModalColumna");

    const botonCancelar =
        document.getElementById("btnCancelarColumnaQueja");

    if (!modal || !formulario) {
        return;
    }

    function cerrarModal() {
        modal.classList.remove("visible");
        modal.setAttribute("aria-hidden", "true");
    }

    if (botonAgregar) {
        botonAgregar.addEventListener("click", function() {
            modal.classList.add("visible");
            modal.setAttribute("aria-hidden", "false");

            const campo =
                document.getElementById("nombreColumnaQueja");

            if (campo) {
                campo.focus();
            }
        });
    }

    if (botonCerrar) {
        botonCerrar.addEventListener("click", cerrarModal);
    }

    if (botonCancelar) {
        botonCancelar.addEventListener("click", cerrarModal);
    }

    modal.addEventListener("click", function(event) {
        if (event.target === modal) {
            cerrarModal();
        }
    });

    formulario.addEventListener("submit", async function(event) {
        event.preventDefault();

        const campoNombre =
            document.getElementById("nombreColumnaQueja");

        const campoTipo =
            document.getElementById("tipoColumnaQueja");

        const nombre = campoNombre.value.trim();
        const tipo = campoTipo.value;

        if (!nombre) {
            mostrarMensajeQuejas(
                "Escribe el nombre de la columna.",
                "error"
            );
            return;
        }

        try {
            const respuesta = await fetch(
                API_COLUMNAS_QUEJAS,
                {
                    method: "POST",
                    credentials: "same-origin",
                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json"
                    },
                    body: JSON.stringify({
                        nombre_visual: nombre,
                        nombre_columna: nombre,
                        tipo_dato: tipo
                    })
                }
            );

            await respuestaJSON(respuesta);

            formulario.reset();
            cerrarModal();

            await cargarColumnasPersonalizadas(false);
            renderizarTablaQuejas();

            mostrarMensajeQuejas(
                "La columna se guardó en el servidor.",
                "correcto"
            );

        } catch (error) {
            console.error("Error al agregar columna:", error);

            mostrarMensajeQuejas(
                `No se pudo agregar la columna: ${error.message}`,
                "error"
            );
        }
    });
}


/* =========================================================
   CONFIGURAR BUSCADOR
========================================================= */

function configurarBuscador() {
    const campo = document.getElementById("buscar");
    const boton = document.getElementById("btnBuscar");

    const existeTablaQuejas =
        document.getElementById("cuerpoTablaQuejas") !== null;

    if (!campo) {
        return;
    }

    if (existeTablaQuejas) {
        campo.placeholder =
            "Buscar por folio, teléfono, empresa, COPE o estado...";

        const ejecutarBusqueda = function() {
            busquedaQuejas = campo.value.trim();
            paginaQuejas = 1;
            cargarQuejas();
        };

        let temporizadorBusqueda;

        campo.addEventListener("input", function() {
            clearTimeout(temporizadorBusqueda);

            temporizadorBusqueda = setTimeout(
                ejecutarBusqueda,
                350
            );
        });

        campo.addEventListener("keydown", function(event) {
            if (event.key === "Enter") {
                event.preventDefault();
                ejecutarBusqueda();
            }
        });

        if (boton) {
            boton.addEventListener("click", ejecutarBusqueda);
        }

    } else {
        // Conserva la búsqueda original del menú en otras páginas.
        campo.addEventListener("input", buscarMenu);

        campo.addEventListener("keydown", function(event) {
            if (event.key === "Enter") {
                buscarMenu();
            }
        });

        if (boton) {
            boton.addEventListener("click", buscarMenu);
        }
    }
}


/* =========================================================
   PAGINACIÓN
========================================================= */

function actualizarPaginacion(total) {
    const elementoTotal =
        document.getElementById("totalQuejas");

    const elementoPagina =
        document.getElementById("paginaActual");

    const botonAnterior =
        document.getElementById("btnPaginaAnterior");

    const botonSiguiente =
        document.getElementById("btnPaginaSiguiente");

    if (elementoTotal) {
        elementoTotal.textContent =
            `Registros: ${Number(total) || 0}`;
    }

    if (elementoPagina) {
        elementoPagina.textContent =
            `Página ${paginaQuejas} de ${totalPaginasQuejas}`;
    }

    if (botonAnterior) {
        botonAnterior.disabled = paginaQuejas <= 1;
    }

    if (botonSiguiente) {
        botonSiguiente.disabled =
            paginaQuejas >= totalPaginasQuejas;
    }
}


function configurarPaginacion() {
    const botonAnterior =
        document.getElementById("btnPaginaAnterior");

    const botonSiguiente =
        document.getElementById("btnPaginaSiguiente");

    if (botonAnterior) {
        botonAnterior.addEventListener("click", function() {
            if (paginaQuejas > 1) {
                paginaQuejas--;
                cargarQuejas();
            }
        });
    }

    if (botonSiguiente) {
        botonSiguiente.addEventListener("click", function() {
            if (paginaQuejas < totalPaginasQuejas) {
                paginaQuejas++;
                cargarQuejas();
            }
        });
    }
}


/* =========================================================
   BOTÓN ACTUALIZAR
========================================================= */

function configurarActualizarQuejas() {
    const boton =
        document.getElementById("btnActualizarQuejas");

    if (!boton) {
        return;
    }

    boton.addEventListener("click", async function() {
        this.disabled = true;

        try {
            await cargarQuejas();
        } finally {
            this.disabled = false;
        }
    });
}


/* =========================================================
   INICIALIZACION
========================================================= */

document.addEventListener("DOMContentLoaded", function() {
    // Funciones originales.
    cargarUsuarioPortal();

    configurarUsuario();
    configurarCerrarSesion();

    marcarPaginaActual();

    configurarAnimacionMenu();

    configurarBuscador();

    // Funciones de la tabla de quejas.
    configurarModalColumnas();
    configurarPaginacion();
    configurarActualizarQuejas();

    if (document.getElementById("cuerpoTablaQuejas")) {
        cargarQuejas({ reiniciarPagina: true });
    }
});
