// ============================================================
// HISTORIAL DE DESCARGAS
// ============================================================

"use strict";


// ============================================================
// CONFIGURACIÓN
// ============================================================

const API_HISTORIAL = "/api/historial-descargas";


// ============================================================
// VARIABLES
// ============================================================

let descargas = [];


// ============================================================
// INICIO
// ============================================================

document.addEventListener(
    "DOMContentLoaded",
    function () {

        inicializarHistorial();

    }
);


// ============================================================
// INICIALIZAR
// ============================================================

function inicializarHistorial() {

    configurarUsuario();

    configurarCerrarSesion();

    cargarHistorialDescargas();

}


// ============================================================
// CONFIGURAR USUARIO
// ============================================================

function configurarUsuario() {

    const logoUsuario =
        document.getElementById(
            "logoUsuario"
        );

    const menuUsuario =
        document.getElementById(
            "menuUsuario"
        );

    if (!logoUsuario || !menuUsuario) {
        return;
    }

    logoUsuario.addEventListener(
        "click",
        function (evento) {

            evento.stopPropagation();

            menuUsuario.classList.toggle(
                "mostrar"
            );

        }
    );

    document.addEventListener(
        "click",
        function () {

            menuUsuario.classList.remove(
                "mostrar"
            );

        }
    );

    menuUsuario.addEventListener(
        "click",
        function (evento) {

            evento.stopPropagation();

        }
    );

    const nombre =
        localStorage.getItem(
            "nombreUsuario"
        ) ||
        localStorage.getItem(
            "nombre_usuario"
        ) ||
        localStorage.getItem(
            "usuario"
        ) ||
        "Usuario";

    const rol =
        localStorage.getItem(
            "rolUsuario"
        ) ||
        localStorage.getItem(
            "rol_usuario"
        ) ||
        localStorage.getItem(
            "rol"
        ) ||
        "Usuario";

    const elementoNombre =
        document.getElementById(
            "nombreUsuarioPortal"
        );

    const elementoRol =
        document.getElementById(
            "rolUsuarioPortal"
        );

    if (elementoNombre) {

        elementoNombre.textContent =
            nombre;

    }

    if (elementoRol) {

        elementoRol.textContent =
            rol;

    }

}


// ============================================================
// CERRAR SESIÓN
// ============================================================

function configurarCerrarSesion() {

    const boton =
        document.getElementById(
            "btnCerrarSesionPortal"
        );

    if (!boton) {
        return;
    }

    boton.addEventListener(
        "click",
        function () {

            localStorage.removeItem(
                "nombreUsuario"
            );

            localStorage.removeItem(
                "nombre_usuario"
            );

            localStorage.removeItem(
                "usuario"
            );

            localStorage.removeItem(
                "rolUsuario"
            );

            localStorage.removeItem(
                "rol_usuario"
            );

            localStorage.removeItem(
                "rol"
            );

            localStorage.removeItem(
                "id_usuario"
            );

            window.location.href =
                "login.html";

        }
    );

}


// ============================================================
// CARGAR HISTORIAL
// ============================================================

async function cargarHistorialDescargas() {

    mostrarEstado(
        "Conectando con el historial...",
        "cargando"
    );

    const boton =
        document.getElementById(
            "btnActualizarHistorial"
        );

    if (boton) {

        boton.disabled = true;

        boton.classList.add(
            "girando"
        );

    }

    try {

        const respuesta =
            await fetch(
                API_HISTORIAL,
                {
                    method: "GET",
                    cache: "no-store"
                }
            );

        if (!respuesta.ok) {

            throw new Error(
                "HTTP " +
                respuesta.status
            );

        }

        const resultado =
            await respuesta.json();

        if (!resultado.ok) {

            throw new Error(
                resultado.mensaje ||
                "No fue posible obtener el historial."
            );

        }

        descargas =
            Array.isArray(
                resultado.descargas
            )
                ? resultado.descargas
                : [];

        mostrarDescargas();

        mostrarEstado(
            "Historial actualizado correctamente.",
            "correcto"
        );

    } catch (error) {

        console.error(
            "Error cargando historial:",
            error
        );

        descargas = [];

        limpiarTablas();

        actualizarContadores();

        actualizarPie();

        mostrarEstado(
            "No fue posible conectar con el historial.",
            "error"
        );

    } finally {

        if (boton) {

            boton.disabled = false;

            boton.classList.remove(
                "girando"
            );

        }

    }

}


// ============================================================
// MOSTRAR DESCARGAS
// ============================================================

function mostrarDescargas() {

    const hoy =
        obtenerFechaHoy();

    const descargasHoy =
        descargas.filter(
            function (descarga) {

                return esDeHoy(
                    descarga,
                    hoy
                );

            }
        );

    const descargasAnteriores =
        descargas.filter(
            function (descarga) {

                return !esDeHoy(
                    descarga,
                    hoy
                );

            }
        );

    renderizarDescargasHoy(
        descargasHoy
    );

    renderizarDescargasAnteriores(
        descargasAnteriores
    );

    actualizarContadores(
        descargasHoy.length,
        descargasAnteriores.length
    );

    actualizarPie(
        descargas.length
    );

    buscar();

}


// ============================================================
// FECHA ACTUAL
// ============================================================

function obtenerFechaHoy() {

    const ahora =
        new Date();

    return {
        dia: ahora.getDate(),
        mes: ahora.getMonth(),
        anio: ahora.getFullYear()
    };

}


// ============================================================
// COMPROBAR SI ES DE HOY
// ============================================================

function esDeHoy(
    descarga,
    hoy
) {

    if (!descarga) {
        return false;
    }

    if (descarga.timestamp) {

        const fecha =
            new Date(
                descarga.timestamp
            );

        if (!isNaN(fecha.getTime())) {

            return (
                fecha.getDate() === hoy.dia &&
                fecha.getMonth() === hoy.mes &&
                fecha.getFullYear() === hoy.anio
            );

        }

    }

    if (descarga.fecha) {

        const partes =
            String(
                descarga.fecha
            ).split("/");

        if (partes.length === 3) {

            const dia =
                parseInt(
                    partes[0],
                    10
                );

            const mes =
                parseInt(
                    partes[1],
                    10
                ) - 1;

            const anio =
                parseInt(
                    partes[2],
                    10
                );

            return (
                dia === hoy.dia &&
                mes === hoy.mes &&
                anio === hoy.anio
            );

        }

    }

    return false;

}


// ============================================================
// TABLA DE HOY
// ============================================================

function renderizarDescargasHoy(
    registros
) {

    const tbody =
        document.getElementById(
            "tablaDescargasHoy"
        );

    if (!tbody) {
        return;
    }

    tbody.innerHTML = "";

    if (!registros.length) {

        tbody.innerHTML = `
            <tr class="fila-vacia">
                <td colspan="6">
                    No hay descargas registradas el día de hoy.
                </td>
            </tr>
        `;

        return;

    }

    registros.forEach(
        function (descarga) {

            const fila =
                document.createElement(
                    "tr"
                );

            fila.dataset.busqueda =
                construirTextoBusqueda(
                    descarga
                );
            fila.innerHTML = `
                <td>
                    ${escaparHTML(
                        descarga.hora || "--"
                    )}
                </td>

                <td class="nombre-archivo">
                    ${escaparHTML(
                        descarga.archivo || "--"
                    )}
                </td>

                <td>
                    ${escaparHTML(
                        descarga.origen || "--"
                    )}
                </td>

                <td>
                    ${formatearTamano(
                        descarga.tamano_bytes
                    )}
                </td>

                <td>
                    ${crearEstado(
                        descarga.estado
                    )}
                </td>

                <td>
                    ${crearBotonDescarga(
                        descarga
                    )}
                </td>
            `;

            tbody.appendChild(
                fila
            );

        }
    );

}


// ============================================================
// TABLA ANTERIORES
// ============================================================

function renderizarDescargasAnteriores(
    registros
) {

    const tbody =
        document.getElementById(
            "tablaDescargasAnteriores"
        );

    if (!tbody) {
        return;
    }

    tbody.innerHTML = "";

    if (!registros.length) {

        tbody.innerHTML = `
            <tr class="fila-vacia">
                <td colspan="7">
                    No hay descargas anteriores.
                </td>
            </tr>
        `;

        return;

    }

    registros.forEach(
        function (descarga) {

            const fila =
                document.createElement(
                    "tr"
                );

            fila.dataset.busqueda =
                construirTextoBusqueda(
                    descarga
                );

            fila.innerHTML = `
                <td>
                    ${escaparHTML(
                        descarga.fecha || "--"
                    )}
                </td>

                <td>
                    ${escaparHTML(
                        descarga.hora || "--"
                    )}
                </td>

                <td class="nombre-archivo">
                    ${escaparHTML(
                        descarga.archivo || "--"
                    )}
                </td>

                <td>
                    ${escaparHTML(
                        descarga.origen || "--"
                    )}
                </td>

                <td>
                    ${formatearTamano(
                        descarga.tamano_bytes
                    )}
                </td>

                <td>
                    ${crearEstado(
                        descarga.estado
                    )}
                </td>

                <td>
                    ${crearBotonDescarga(
                        descarga
                    )}
                </td>
            `;

            tbody.appendChild(
                fila
            );

        }
    );

}


// ============================================================
// BOTÓN DESCARGAR
// ============================================================

function crearBotonDescarga(
    descarga
) {

    const archivo =
        descarga.archivo || "";

    if (!archivo) {

        return `
            <span class="sin-archivo">
                —
            </span>
        `;

    }

    const nombreSeguro =
        encodeURIComponent(
            archivo
        );

    const url =
        API_HISTORIAL +
        "/archivo/" +
        nombreSeguro;

    return `
        <button
            type="button"
            class="btn-descargar"
            title="Descargar archivo"
            onclick="descargarArchivo('${escaparAtributo(archivo)}')"
        >
            ↓ Descargar
        </button>
    `;

}


// ============================================================
// DESCARGAR ARCHIVO
// ============================================================

function descargarArchivo(
    nombreArchivo
) {

    if (!nombreArchivo) {
        return;
    }

    const url =
        API_HISTORIAL +
        "/archivo/" +
        encodeURIComponent(
            nombreArchivo
        );

    const enlace =
        document.createElement(
            "a"
        );

    enlace.href = url;

    enlace.download =
        nombreArchivo;

    enlace.style.display =
        "none";

    document.body.appendChild(
        enlace
    );

    enlace.click();

    document.body.removeChild(
        enlace
    );

}


// ============================================================
// CREAR ESTADO
// ============================================================

function crearEstado(
    estado
) {

    const texto =
        String(
            estado || "Sin estado"
        );

    const normalizado =
        texto
            .toLowerCase()
            .normalize("NFD")
            .replace(
                /[\u0300-\u036f]/g,
                ""
            );

    let clase =
        "estado-neutral";

    if (
        normalizado.includes(
            "complet"
        ) ||
        normalizado.includes(
            "correct"
        ) ||
        normalizado === "ok"
    ) {

        clase =
            "estado-completada";

    } else if (
        normalizado.includes(
            "error"
        ) ||
        normalizado.includes(
            "fall"
        )
    ) {

        clase =
            "estado-error";

    } else if (
        normalizado.includes(
            "pend"
        ) ||
        normalizado.includes(
            "proceso"
        )
    ) {

        clase =
            "estado-pendiente";

    }

    return `
        <span class="estado ${clase}">
            ${escaparHTML(texto)}
        </span>
    `;

}


// ============================================================
// FORMATEAR TAMAÑO
// ============================================================

function formatearTamano(
    bytes
) {

    const numero =
        Number(
            bytes
        );

    if (
        !Number.isFinite(numero) ||
        numero <= 0
    ) {

        return "0 KB";

    }

    if (numero < 1024) {

        return numero + " B";

    }

    if (numero < 1024 * 1024) {

        return (
            numero / 1024
        ).toFixed(1) + " KB";

    }

    if (
        numero <
        1024 * 1024 * 1024
    ) {

        return (
            numero /
            (1024 * 1024)
        ).toFixed(2) + " MB";

    }

    return (
        numero /
        (1024 * 1024 * 1024)
    ).toFixed(2) + " GB";

}


// ============================================================
// CONTADORES
// ============================================================

function actualizarContadores(
    cantidadHoy = 0,
    cantidadAnteriores = 0
) {

    const contadorHoy =
        document.getElementById(
            "contadorDescargasHoy"
        );

    const contadorAnteriores =
        document.getElementById(
            "contadorDescargasAnteriores"
        );

    if (contadorHoy) {

        contadorHoy.textContent =
            cantidadHoy;

    }

    if (contadorAnteriores) {

        contadorAnteriores.textContent =
            cantidadAnteriores;

    }

}


// ============================================================
// PIE DE TABLA
// ============================================================

function actualizarPie(
    total = 0
) {

    const pie =
        document.getElementById(
            "pieTablaDescargas"
        );

    if (!pie) {
        return;
    }

    if (total === 0) {

        pie.textContent =
            "No hay registros en el historial.";

        return;

    }

    pie.textContent =
        "Total de descargas registradas: " +
        total;

}


// ============================================================
// LIMPIAR TABLAS
// ============================================================

function limpiarTablas() {

    const hoy =
        document.getElementById(
            "tablaDescargasHoy"
        );

    const anteriores =
        document.getElementById(
            "tablaDescargasAnteriores"
        );

    if (hoy) {

        hoy.innerHTML = `
            <tr class="fila-vacia">
                <td colspan="6">
                    No hay información disponible.
                </td>
            </tr>
        `;

    }

    if (anteriores) {

        anteriores.innerHTML = `
            <tr class="fila-vacia">
                <td colspan="7">
                    No hay información disponible.
                </td>
            </tr>
        `;

    }

}


// ============================================================
// BÚSQUEDA
// ============================================================

function buscar() {

    const input =
        document.getElementById(
            "buscar"
        );

    const texto =
        input
            ? input.value
                .trim()
                .toLowerCase()
            : "";

    const filas =
        document.querySelectorAll(
            "#tablaDescargasHoy tr, #tablaDescargasAnteriores tr"
        );

    filas.forEach(
        function (fila) {

            if (
                fila.classList.contains(
                    "fila-vacia"
                )
            ) {

                return;

            }

            const contenido =
                (
                    fila.dataset.busqueda ||
                    fila.textContent ||
                    ""
                ).toLowerCase();

            if (
                !texto ||
                contenido.includes(texto)
            ) {

                fila.style.display =
                    "";

            } else {

                fila.style.display =
                    "none";

            }

        }
    );

}


// ============================================================
// TEXTO PARA BÚSQUEDA
// ============================================================

function construirTextoBusqueda(
    descarga
) {

    return [
        descarga.fecha,
        descarga.hora,
        descarga.archivo,
        descarga.origen,
        descarga.estado,
        descarga.observaciones,
        descarga.cantidad_registros
    ]
        .filter(
            function (valor) {
                return valor !== undefined &&
                       valor !== null;
            }
        )
        .join(" ");

}


// ============================================================
// ESTADO DE CONEXIÓN
// ============================================================

function mostrarEstado(
    mensaje,
    tipo
) {

    const texto =
        document.getElementById(
            "textoEstado"
        );

    const indicador =
        document.getElementById(
            "indicadorEstado"
        );

    if (texto) {

        texto.textContent =
            mensaje;

    }

    if (indicador) {

        indicador.className =
            "indicador-estado";

        if (tipo === "correcto") {

            indicador.classList.add(
                "estado-correcto"
            );

        } else if (tipo === "error") {

            indicador.classList.add(
                "estado-error"
            );

        } else {

            indicador.classList.add(
                "estado-cargando"
            );

        }

    }

}


// ============================================================
// ESCAPAR HTML
// ============================================================

function escaparHTML(
    texto
) {

    const div =
        document.createElement(
            "div"
        );

    div.textContent =
        texto === undefined ||
        texto === null
            ? ""
            : String(texto);

    return div.innerHTML;

}


// ============================================================
// ESCAPAR ATRIBUTO
// ============================================================

function escaparAtributo(
    texto
) {

    return String(
        texto || ""
    )
        .replace(
            /\\/g,
            "\\\\"
        )
        .replace(
            /'/g,
            "\\'"
        )
        .replace(
            /"/g,
            "&quot;"
        );

}


// ============================================================
// MENÚ
// ============================================================

function seleccionarMenu(
    elemento
) {

    const elementos =
        document.querySelectorAll(
            ".item-menu"
        );

    elementos.forEach(
        function (item) {

            item.classList.remove(
                "activo"
            );

        }
    );

    if (elemento) {

        elemento.classList.add(
            "activo"
        );

    }

}

window.cargarHistorialDescargas =
    cargarHistorialDescargas;

window.buscar =
   buscar;

window.descargarArchivo =
    descargarArchivo;

window.seleccionarMenu =
    seleccionarMenu;