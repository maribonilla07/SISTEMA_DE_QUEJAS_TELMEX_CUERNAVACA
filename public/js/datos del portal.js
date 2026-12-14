
let ultimaActualizacionPortal = "";

let cantidadRegistrosPortal = 0;

let cargandoDatosPortal = false;

const ARCHIVO_DATOS_PORTAL =
    "datos_portal.json";

const INTERVALO_ACTUALIZACION =
    60000;


/* ============================================================
   FUNCIÓN PARA LEER DATOS_PORTAL.JSON
============================================================ */

async function cargarDatosPortal() {

    /*
        Evitar que se hagan dos cargas
        simultáneamente.
    */

    if (cargandoDatosPortal) {

        console.log(
            "[INFO] Ya existe una actualización en proceso."
        );

        return false;

    }


    cargandoDatosPortal = true;


    try {

        console.log(
            "[INFO] Leyendo:",
            ARCHIVO_DATOS_PORTAL
        );


        /* ====================================================
           SOLICITAR JSON A PYTHON
        ==================================================== */

        const respuesta =
            await fetch(
                ARCHIVO_DATOS_PORTAL +
                "?t=" +
                Date.now(),
                {
                    cache: "no-store"
                }
            );


        /* ====================================================
           VERIFICAR RESPUESTA
        ==================================================== */

        if (!respuesta.ok) {

            throw new Error(
                "No se pudo cargar " +
                ARCHIVO_DATOS_PORTAL +
                ". Código HTTP: " +
                respuesta.status
            );

        }


        /* ====================================================
           CONVERTIR RESPUESTA A JSON
        ==================================================== */

        const resultado =
            await respuesta.json();


        console.log(
            "[INFO] JSON recibido correctamente."
        );


        /* ====================================================
           OBTENER DATOS
        ==================================================== */

        const datos =
            Array.isArray(resultado.datos)
                ? resultado.datos
                : [];


        /* ====================================================
           BUSCAR TABLA
        ==================================================== */

        const tabla =
            document.getElementById(
                "tablaDatos"
            );


        if (!tabla) {

            console.error(
                "[ERROR] No existe el elemento #tablaDatos."
            );

            return false;

        }


        /* ====================================================
           BUSCAR TBODY
        ==================================================== */

        const tbody =
            tabla.querySelector(
                "tbody"
            );


        if (!tbody) {

            console.error(
                "[ERROR] No existe <tbody> dentro de #tablaDatos."
            );

            return false;

        }


        /* ====================================================
           LIMPIAR TABLA
        ==================================================== */

        tbody.innerHTML = "";


        /* ====================================================
           OBTENER COLUMNAS DEL THEAD
        ==================================================== */

        const columnas =
            Array.from(
                tabla.querySelectorAll(
                    "thead th"
                )
            ).map(
                function(th) {

                    return normalizarTexto(
                        th.textContent
                    );

                }
            );


        console.log(
            "[INFO] Columnas encontradas en HTML:",
            columnas.length
        );


        /* ====================================================
           CREAR FILAS
        ==================================================== */

        datos.forEach(
            function(fila) {

                const tr =
                    document.createElement(
                        "tr"
                    );


                columnas.forEach(
                    function(columna) {

                        const td =
                            document.createElement(
                                "td"
                            );


                        /*
                            Buscar el valor correspondiente
                            a la columna.
                        */

                        let valor =
                            obtenerValorColumna(
                                fila,
                                columna
                            );


                        /*
                            Convertir valores especiales
                            a texto.
                        */

                        valor =
                            formatearValor(
                                valor
                            );


                        /*
                            Insertar valor.
                        */

                        td.textContent =
                            valor;


                        /*
                            Agregar celda.
                        */

                        tr.appendChild(
                            td
                        );

                    }
                );


                /*
                    Agregar fila a la tabla.
                */

                tbody.appendChild(
                    tr
                );

            }
        );


        /* ====================================================
           GUARDAR CANTIDAD
        ==================================================== */

        cantidadRegistrosPortal =
            datos.length;


        /* ====================================================
           ACTUALIZAR CANTIDAD EN PANTALLA
        ==================================================== */

        actualizarCantidadRegistros(
            datos.length
        );


        /* ====================================================
           ACTUALIZAR HORA
        ==================================================== */

        actualizarHoraPortal(
            resultado.actualizado
        );


        /* ====================================================
           GUARDAR ÚLTIMA ACTUALIZACIÓN
        ==================================================== */

        ultimaActualizacionPortal =
            resultado.actualizado || "";


        /* ====================================================
           INFORMACIÓN EN CONSOLA
        ==================================================== */

        console.log(
            "========================================"
        );

        console.log(
            "[OK] DATOS DEL PORTAL CARGADOS"
        );

        console.log(
            "[OK] Registros:",
            datos.length
        );

        console.log(
            "[OK] Actualizado:",
            resultado.actualizado
        );

        console.log(
            "========================================"
        );


        return true;


    }
    catch (error) {

        console.error(
            "========================================"
        );

        console.error(
            "[ERROR] NO SE PUDIERON CARGAR LOS DATOS"
        );

        console.error(
            error
        );

        console.error(
            "========================================"
        );


        mostrarErrorCarga();


        return false;


    }
    finally {

        cargandoDatosPortal = false;

    }

}


/* ============================================================
   NORMALIZAR TEXTO
============================================================ */

function normalizarTexto(texto) {

    return String(
        texto ?? ""
    )
    .trim()
    .toLowerCase()
    .replace(
        /\s+/g,
        " "
    );

}


/* ============================================================
   OBTENER VALOR DE UNA COLUMNA
============================================================ */

function obtenerValorColumna(
    fila,
    columnaBuscada
) {

    /*
        Primero intentar encontrar coincidencia
        exacta ignorando mayúsculas/minúsculas.
    */

    const claves =
        Object.keys(
            fila
        );


    for (
        let i = 0;
        i < claves.length;
        i++
    ) {

        const clave =
            claves[i];


        if (
            normalizarTexto(
                clave
            )
            ===
            normalizarTexto(
                columnaBuscada
            )
        ) {

            return fila[clave];

        }

    }


    /*
        Si no se encontró:
        devolver vacío.
    */

    return "";

}


/* ============================================================
   FORMATEAR VALORES
============================================================ */

function formatearValor(
    valor
) {

    /*
        Valores nulos.
    */

    if (
        valor === null ||
        valor === undefined
    ) {

        return "";

    }


    /*
        Fechas ISO generadas por Python.

        Ejemplo:

        2026-09-04T11:41:15
    */

    if (
        typeof valor === "string" &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(
            valor
        )
    ) {

        const fecha =
            new Date(
                valor
            );


        if (
            !isNaN(
                fecha.getTime()
            )
        ) {

            return fecha.toLocaleString(
                "es-MX"
            );

        }

    }


    /*
        Números.
    */

    if (
        typeof valor === "number"
    ) {

        return valor.toLocaleString(
            "es-MX"
        );

    }


    /*
        Todo lo demás.
    */

    return String(
        valor
    );

}


/* ============================================================
   ACTUALIZAR CANTIDAD DE REGISTROS
============================================================ */

function actualizarCantidadRegistros(
    cantidad
) {

    const elemento =
        document.getElementById(
            "cantidadRegistros"
        );


    if (!elemento) {

        console.warn(
            "[ADVERTENCIA] No existe #cantidadRegistros."
        );

        return;

    }


    elemento.textContent =
        cantidad +
        (
            cantidad === 1
                ? " registro"
                : " registros"
        );

}


/* ============================================================
   ACTUALIZAR HORA DEL PORTAL
============================================================ */

function actualizarHoraPortal(
    fechaActualizacion
) {

    const elemento =
        document.getElementById(
            "horaActualizacion"
        );


    if (!elemento) {

        console.warn(
            "[ADVERTENCIA] No existe #horaActualizacion."
        );

        return;

    }


    if (
        !fechaActualizacion
    ) {

        elemento.textContent =
            "Sin información";

        return;

    }


    const fecha =
        new Date(
            fechaActualizacion
        );


    if (
        isNaN(
            fecha.getTime()
        )
    ) {

        elemento.textContent =
            fechaActualizacion;

        return;

    }


    elemento.textContent =
        fecha.toLocaleString(
            "es-MX",
            {
                day:
                    "2-digit",

                month:
                    "2-digit",

                year:
                    "numeric",

                hour:
                    "2-digit",

                minute:
                    "2-digit",

                second:
                    "2-digit"
            }
        );

}


/* ============================================================
   MOSTRAR ERROR DE CARGA
============================================================ */

function mostrarErrorCarga() {

    const cantidad =
        document.getElementById(
            "cantidadRegistros"
        );


    if (
        cantidad &&
        cantidadRegistrosPortal === 0
    ) {

        cantidad.textContent =
            "No se pudieron cargar los datos";

    }

}


/* ============================================================
   BOTÓN "ACTUALIZAR TABLA"
============================================================ */

async function actualizarTabla() {

    const boton =
        document.querySelector(
            ".btn-actualizar"
        );


    /*
        Si no existe botón,
        todavía podemos actualizar.
    */

    if (!boton) {

        console.warn(
            "[ADVERTENCIA] No existe .btn-actualizar."
        );

        await cargarDatosPortal();

        return;

    }


    /*
        Guardar texto original.
    */

    const textoOriginal =
        boton.innerHTML;


    /*
        Desactivar botón.
    */

    boton.disabled = true;


    boton.innerHTML =
        '<span class="icono-actualizar">↻</span> Actualizando...';


    /*
        Leer nuevamente el JSON.
    */

    const actualizado =
        await cargarDatosPortal();


    /*
        Mostrar resultado.
    */

    if (
        actualizado
    ) {

        boton.innerHTML =
            '<span class="icono-actualizar">✓</span> Tabla actualizada';

    }
    else {

        boton.innerHTML =
            '<span class="icono-actualizar">!</span> Error';

    }


    /*
        Restaurar botón.
    */

    setTimeout(
        function() {

            boton.innerHTML =
                textoOriginal;


            boton.disabled =
                false;

        },
        1500
    );

}


/* ============================================================
   CARGAR DATOS AL ABRIR LA PÁGINA
============================================================ */

document.addEventListener(
    "DOMContentLoaded",
    function() {

        console.log(
            "[INFO] Página cargada."
        );


        console.log(
            "[INFO] Cargando datos del portal..."
        );


        cargarDatosPortal();

    }
);


/* ============================================================
   COMPROBAR DATOS NUEVOS
============================================================

   Esto NO descarga desde el portal.

   Solamente revisa nuevamente:

       datos_portal.json

   Si Python ya generó un JSON nuevo,
   la tabla mostrará los datos nuevos.

============================================================ */

setInterval(
    function() {

        console.log(
            "[INFO] Comprobando información nueva..."
        );


        cargarDatosPortal();

    },
    INTERVALO_ACTUALIZACION
);


/* ============================================================
   MOSTRAR INFORMACIÓN EN CONSOLA
============================================================ */

console.log(
    "========================================"
);

console.log(
    " SISTEMA DE INFORMACIÓN DEL PORTAL"
);

console.log(
    "========================================"
);

console.log(
    "Archivo de datos:",
    ARCHIVO_DATOS_PORTAL
);

console.log(
    "Actualización automática:",
    INTERVALO_ACTUALIZACION / 1000,
    "segundos"
);

console.log(
    "========================================"
);

