
document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    /* =================================================
       ELEMENTOS Y VARIABLES
    ================================================= */

    const $ = id => document.getElementById(id);

    const btnMenu = $("btnMenu");
    const menuLateral = $("menuLateral");
    const btnActualizar = $("btnActualizar");
    const btnCope = $("btnCope");
    const menuCope = $("menuCope");
    const btnEditar = $("btnEditar");
    const btnUsuario = $("btnUsuario");
    const menuUsuario = $("menuUsuario");
    const buscar = $("buscar");
    const contenedorTablas = $("contenedorTablas");
    const notificacion = $("notificacion");
    const estadoFiltro = $("estadoFiltro");
    const nombreUsuario = $("nombreUsuario");
    const rolUsuario = $("rolUsuario");
    const btnCerrarSesion = $("btnCerrarSesion");

    const menuOpcionesEdicion = $("menuOpcionesEdicion");
    const btnEditarTexto = $("btnEditarTexto");
    const btnEditarColores = $("btnEditarColores");
    const btnAgregarColumna = $("btnAgregarColumna");
    const btnAdministrarTablas = $("btnAdministrarTablas");
    const btnGuardarEdicion = $("btnGuardarEdicion");
    const btnCancelarEdicion = $("btnCancelarEdicion");

    const API_BASE = "http://127.0.0.1:5000";

    const FUENTES = [
        "Arial", "Verdana", "Tahoma", "Trebuchet MS", "Georgia",
        "Times New Roman", "Courier New", "Segoe UI", "Calibri",
        "Comic Sans MS"
    ];

    const ALINEACIONES = [
        ["left", "Izquierda"],
        ["center", "Centro"],
        ["right", "Derecha"]
    ];

    let modoEdicion = false;
    let tablaArrastrada = null;
    let copeSeleccionado = "TODOS";
    let tablaEditando = null;

    /* =================================================
       NOTIFICACIONES
    ================================================= */

    function mostrarNotificacion(mensaje) {
        if (!notificacion) return;

        notificacion.textContent = mensaje;
        notificacion.classList.add("mostrar");

        if (notificacion._temporizador) {
            clearTimeout(notificacion._temporizador);
        }

        notificacion._temporizador = setTimeout(function () {
            notificacion.classList.remove("mostrar");
        }, 3000);
    }

    /* =================================================
       MENÚ SUPERIOR DE EDICIÓN
    ================================================= */

    function mostrarMenuOpcionesEdicion() {
        if (menuOpcionesEdicion) {
            menuOpcionesEdicion.hidden = false;
        }
    }

    function ocultarMenuOpcionesEdicion() {
        if (menuOpcionesEdicion) {
            menuOpcionesEdicion.hidden = true;
        }
    }

    /* =================================================
       API FLASK
    ================================================= */

    function slug(texto) {
        const t = (texto || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "");

        return t || "col";
    }

    function claveCol(th) {
        return th.dataset.columna || slug(th.textContent);
    }

    async function api(ruta, opciones) {
        const configuracion = Object.assign(
            {
                credentials: "include",
                headers: {}
            },
            opciones || {}
        );

        if (
            configuracion.body &&
            typeof configuracion.body !== "string"
        ) {
            configuracion.body = JSON.stringify(configuracion.body);
            configuracion.headers["Content-Type"] = "application/json";
        }

        const respuesta = await fetch(API_BASE + ruta, configuracion);

        let datos;

        try {
            datos = await respuesta.json();
        } catch (error) {
            throw new Error(
                "Flask no devolvió JSON. HTTP " + respuesta.status
            );
        }

        if (!respuesta.ok) {
            throw new Error(
                (datos && (datos.error || datos.mensaje)) ||
                "Error HTTP " + respuesta.status
            );
        }

        return datos;
    }

    function enviarJSON(metodo, cuerpo) {
        return {
            method: metodo,
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(cuerpo)
        };
    }

    /* =================================================
       ESTILOS DEL PANEL DE OPCIONES POR TABLA
    ================================================= */

    (function agregarEstilosPanel() {
        if ($("estilosPanelOpcionesTabla")) return;

        const estilo = document.createElement("style");
        estilo.id = "estilosPanelOpcionesTabla";

        estilo.textContent = `
            .btn-opciones-tabla {
                display:inline-flex;
                align-items:center;
                justify-content:center;
                flex-shrink:0;
                width:28px;
                height:28px;
                min-width:28px;
                margin-left:0;
                padding:0;
                border:none;
                border-radius:5px;
                background:rgba(255,255,255,.18);
                color:#fff;
                font-size:23px;
                line-height:1;
                cursor:pointer;
            }

            .btn-opciones-tabla:hover {
                background:#fff;
                color:#1269b0;
            }

            .btn-opciones-tabla:focus-visible {
                outline:2px solid #fff;
                outline-offset:2px;
            }

            .panel-opciones-tabla {
                display:none;
                position:fixed;
                z-index:10000;
                box-sizing:border-box;
                max-width:calc(100vw - 16px);
                max-height:calc(100vh - 16px);
                overflow-y:auto;
                padding:15px;
                background:#fff;
                border:1px solid #1e90ff;
                border-radius:10px;
                box-shadow:0 6px 22px rgba(0,0,0,.22);
            }

            .panel-opciones-tabla.abierto {
                display:block;
            }

            .panel-opciones-tabla h4 {
                margin:0 0 12px;
                color:#0f5fbf;
                font-size:16px;
            }

            .controles-opciones-tabla {
                display:grid;
                grid-template-columns:1fr 1fr;
                gap:10px;
            }

            .control-opcion-tabla {
                display:flex;
                flex-direction:column;
                gap:4px;
                font-size:12px;
                color:#333;
            }

            .control-opcion-tabla input,
            .control-opcion-tabla select {
                box-sizing:border-box;
                width:100%;
                min-width:0;
                padding:5px;
                border:1px solid #d9e1e8;
                border-radius:4px;
            }

            .control-opcion-tabla input[type="color"] {
                height:32px;
                padding:2px;
            }

            .acciones-opciones-tabla {
                display:flex;
                justify-content:flex-end;
                gap:8px;
                margin-top:14px;
            }

            .acciones-opciones-tabla button {
                cursor:pointer;
                padding:7px 10px;
                border:1px solid #1e90ff;
                border-radius:5px;
                background:#1e90ff;
                color:#fff;
            }

            .acciones-opciones-tabla button:first-child {
                background:#fff;
                color:#1e90ff;
            }

            @media(max-width:420px) {
                .controles-opciones-tabla {
                    grid-template-columns:1fr;
                }
            }
        `;

        document.head.appendChild(estilo);
    })();

    /* =================================================
       MENÚ LATERAL
    ================================================= */

    if (btnMenu && menuLateral) {
        btnMenu.addEventListener("click", function (event) {
            event.stopPropagation();
            menuLateral.classList.toggle("activo");
        });
    }

    /* =================================================
       FILTRO COPE
    ================================================= */

    if (btnCope && menuCope) {
        btnCope.addEventListener("click", function (event) {
            event.stopPropagation();

            menuCope.classList.toggle("activo");

            if (menuUsuario) menuUsuario.classList.remove("activo");
        });

        document.querySelectorAll(".opcion-cope").forEach(function (opcion) {
            opcion.addEventListener("click", function (event) {
                event.stopPropagation();

                copeSeleccionado =
                    (this.dataset.cope || "TODOS").toUpperCase();

                btnCope.textContent = copeSeleccionado + " ▾";
                menuCope.classList.remove("activo");

                aplicarFiltro();

                document.dispatchEvent(
                    new CustomEvent("copeSeleccionado", {
                        detail: { cope: copeSeleccionado }
                    })
                );
            });
        });
    }

    /* =================================================
       FILTRO COPE + BUSCADOR
    ================================================= */

    function aplicarFiltro(silencioso) {
        const texto = buscar
            ? buscar.value.toLowerCase().trim()
            : "";

        document.querySelectorAll(".tarjeta-tabla").forEach(function (tarjeta) {
            const ths = Array.from(
                tarjeta.querySelectorAll("thead th:not(.col-accion)")
            );

            const idxCope = ths.findIndex(function (th) {
                return claveCol(th) === "cope";
            });

            const titulo =
                (tarjeta.querySelector("h3") || {}).textContent || "";

            const coincideTitulo =
                texto !== "" && titulo.toLowerCase().includes(texto);

            let visibles = 0;

            tarjeta.querySelectorAll("tbody tr").forEach(function (tr) {
                const celdas = tr.querySelectorAll("td:not(.col-accion)");
                let ok = true;

                if (copeSeleccionado !== "TODOS" && idxCope >= 0) {
                    const valor = celdas[idxCope]
                        ? celdas[idxCope].textContent.toUpperCase()
                        : "";

                    ok = valor.includes(copeSeleccionado);
                }

                if (ok && texto !== "" && !coincideTitulo) {
                    ok = tr.textContent.toLowerCase().includes(texto);
                }

                tr.style.display = ok ? "" : "none";

                if (ok) visibles++;
            });

            tarjeta.style.display =
                texto !== "" && !coincideTitulo && visibles === 0
                    ? "none"
                    : "";
        });

        if (estadoFiltro) {
            estadoFiltro.textContent =
                copeSeleccionado === "TODOS"
                    ? "Mostrando información de todos los COPE"
                    : "Mostrando información del COPE: " + copeSeleccionado;
        }

        if (!silencioso) {
            mostrarNotificacion(
                copeSeleccionado === "TODOS"
                    ? "Mostrando todos los COPE"
                    : "Filtro aplicado: " + copeSeleccionado
            );
        }
    }

    if (buscar) {
        buscar.addEventListener("input", function () {
            aplicarFiltro(true);
        });
    }

    /* =================================================
       APLICAR ESTILOS A UNA TABLA
    ================================================= */

    function aplicarEstilos(tarjeta, e) {
        if (!tarjeta || !e) return;

        const tabla = tarjeta.querySelector("table");
        if (!tabla) return;

        tabla.style.fontFamily = e.tipo_letra || "";
        tabla.style.fontSize = (e.tamano_letra || 14) + "px";
        tabla.style.color = e.color_texto || "";
        tabla.style.background = e.color_fondo || "";

        tabla.querySelectorAll("th").forEach(function (th) {
            th.style.background = e.color_encabezado || "";
            th.style.color = e.color_texto_encabezado || "";
            th.style.fontSize = (e.tamano_encabezado || 14) + "px";
            th.style.textAlign = e.alineacion || "left";
        });

        tabla.querySelectorAll("tbody tr").forEach(function (tr, i) {
            tr.style.background =
                (i % 2 ? e.color_fila_alterna : e.color_filas) || "";

            tr.style.height = (e.alto_fila || 40) + "px";
        });

        tabla.querySelectorAll("tbody td").forEach(function (td) {
            td.style.textAlign = e.alineacion || "left";
            td.style.border = e.bordes === false
                ? "none"
                : "1px solid " + (e.color_borde || "#ccc");
        });

        tarjeta._estilos = e;
    }

    /* =================================================
       BOTÓN DE TRES PUNTOS
    ================================================= */

    function asegurarBotonOpcionesTabla(tarjeta) {
        const encabezado = tarjeta.querySelector(".encabezado-tabla");
        if (!encabezado) return;

        let boton = encabezado.querySelector(".btn-opciones-tabla");

        if (!boton) {
            boton = document.createElement("button");
            boton.type = "button";
            boton.className = "btn-opciones-tabla";
            boton.textContent = "⋮";
            boton.title = "Opciones de esta tabla";
            boton.setAttribute("aria-label", "Opciones de esta tabla");

            const minimizar = encabezado.querySelector(".btn-minimizar");

            if (minimizar) {
                encabezado.insertBefore(boton, minimizar);
            } else {
                encabezado.appendChild(boton);
            }
        }

        if (boton.dataset.eventoOpciones === "1") return;
        boton.dataset.eventoOpciones = "1";

        boton.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();

            tablaEditando = tarjeta.dataset.id;

            const panel = crearPanelOpcionesTabla(tarjeta);
            const estabaAbierto = panel.classList.contains("abierto");

            document.querySelectorAll(".panel-opciones-tabla").forEach(
                function (otroPanel) {
                    otroPanel.classList.remove("abierto");
                }
            );

            if (estabaAbierto) return;

            const titulo = panel.querySelector("h4");
            if (titulo) {
                titulo.textContent = "Opciones: " +
                    ((tarjeta.querySelector("h3") || {}).textContent || "Tabla");
            }

            panel.classList.add("abierto");

            // Medir el panel después de mostrarlo.
            panel.style.left = "8px";
            panel.style.top = "8px";
            panel.style.width =
                Math.min(320, window.innerWidth - 16) + "px";

            const rect = boton.getBoundingClientRect();
            const ancho = panel.offsetWidth;
            const alto = panel.offsetHeight;

            const izquierda = Math.max(
                8,
                Math.min(rect.right - ancho, window.innerWidth - ancho - 8)
            );

            let arriba = rect.bottom + 6;

            if (arriba + alto > window.innerHeight - 8) {
                arriba = rect.top - alto - 6;
            }

            arriba = Math.max(
                8,
                Math.min(arriba, window.innerHeight - alto - 8)
            );

            panel.style.left = izquierda + "px";
            panel.style.top = arriba + "px";
        });
    }

    /* =================================================
       PANEL DE DISEÑO POR TABLA
    ================================================= */

    function crearPanelOpcionesTabla(tarjeta) {
        if (tarjeta._panelOpciones) {
            return tarjeta._panelOpciones;
        }

        const panel = document.createElement("div");
        panel.className = "panel-opciones-tabla";

        const titulo = document.createElement("h4");
        titulo.textContent = "Opciones de la tabla";
        panel.appendChild(titulo);

        const controles = document.createElement("div");
        controles.className = "controles-opciones-tabla";
        panel.appendChild(controles);

        function agregarControl(etiqueta, campo, tipo, defecto, opciones) {
            const label = document.createElement("label");
            label.className = "control-opcion-tabla";
            label.appendChild(document.createTextNode(etiqueta));

            let input;

            if (tipo === "select") {
                input = document.createElement("select");

                opciones.forEach(function (opcion) {
                    const elemento = document.createElement("option");
                    elemento.value = Array.isArray(opcion)
                        ? opcion[0]
                        : opcion;
                    elemento.textContent = Array.isArray(opcion)
                        ? opcion[1]
                        : opcion;
                    input.appendChild(elemento);
                });
            } else {
                input = document.createElement("input");
                input.type = tipo;

                if (tipo === "number") {
                    input.min = campo === "alto_fila" ? 15 : 8;
                    input.max = 80;
                }
            }

            const estilos = tarjeta._estilos || {};
            const valor = estilos[campo];

            input.value =
                valor !== undefined && valor !== null && valor !== ""
                    ? valor
                    : defecto;

            function actualizar() {
                let valorNuevo = input.value;

                if (tipo === "number") {
                    valorNuevo = Number(valorNuevo);

                    if (!Number.isFinite(valorNuevo) || valorNuevo <= 0) {
                        return;
                    }
                }

                tarjeta._estilos = Object.assign(
                    {},
                    tarjeta._estilos || {},
                    { [campo]: valorNuevo }
                );

                aplicarEstilos(tarjeta, tarjeta._estilos);
                tarjeta.dataset.estilosModificados = "1";
            }

            input.addEventListener(
                tipo === "select" || tipo === "number"
                    ? "change"
                    : "input",
                actualizar
            );

            label.appendChild(input);
            controles.appendChild(label);
        }

        agregarControl("Tipo de letra", "tipo_letra", "select", "Arial", FUENTES);
        agregarControl("Tamaño de letra", "tamano_letra", "number", 14);
        agregarControl("Color del texto", "color_texto", "color", "#000000");
        agregarControl("Alineación", "alineacion", "select", "center", ALINEACIONES);
        agregarControl("Fondo del encabezado", "color_encabezado", "color", "#1e90ff");
        agregarControl("Texto del encabezado", "color_texto_encabezado", "color", "#ffffff");
        agregarControl("Tamaño del encabezado", "tamano_encabezado", "number", 14);
        agregarControl("Fondo de tabla", "color_fondo", "color", "#ffffff");
        agregarControl("Color de filas", "color_filas", "color", "#ffffff");
        agregarControl("Filas alternas", "color_fila_alterna", "color", "#f5f5f5");
        agregarControl("Color de bordes", "color_borde", "color", "#cccccc");
        agregarControl("Alto de fila", "alto_fila", "number", 35);

        const labelBordes = document.createElement("label");
        labelBordes.className = "control-opcion-tabla";

        const checkboxBordes = document.createElement("input");
        checkboxBordes.type = "checkbox";
        checkboxBordes.checked =
            !tarjeta._estilos || tarjeta._estilos.bordes !== false;

        checkboxBordes.addEventListener("change", function () {
            tarjeta._estilos = Object.assign(
                {},
                tarjeta._estilos || {},
                { bordes: checkboxBordes.checked }
            );

            aplicarEstilos(tarjeta, tarjeta._estilos);
            tarjeta.dataset.estilosModificados = "1";
        });

        labelBordes.appendChild(checkboxBordes);
        labelBordes.appendChild(
            document.createTextNode(" Mostrar bordes")
        );
        controles.appendChild(labelBordes);

        const acciones = document.createElement("div");
        acciones.className = "acciones-opciones-tabla";

        const btnCerrar = document.createElement("button");
        btnCerrar.type = "button";
        btnCerrar.textContent = "Cerrar";
        btnCerrar.addEventListener("click", function () {
            panel.classList.remove("abierto");
        });

        const btnGuardar = document.createElement("button");
        btnGuardar.type = "button";
        btnGuardar.textContent = "Guardar diseño";

        btnGuardar.addEventListener("click", async function () {
            if (!tarjeta._estilos) return;

            btnGuardar.disabled = true;

            try {
                await api(
                    "/api/tablas/" +
                    encodeURIComponent(tarjeta.dataset.id) +
                    "/estilos",
                    enviarJSON("PUT", tarjeta._estilos)
                );

                tarjeta.dataset.estilosModificados = "";
                mostrarNotificacion("Diseño guardado en PostgreSQL");
                panel.classList.remove("abierto");
            } catch (error) {
                console.error("Error guardando diseño:", error);
                mostrarNotificacion(
                    "No se pudo guardar el diseño: " + error.message
                );
            } finally {
                btnGuardar.disabled = false;
            }
        });

        acciones.appendChild(btnCerrar);
        acciones.appendChild(btnGuardar);
        panel.appendChild(acciones);

        document.body.appendChild(panel);
        tarjeta._panelOpciones = panel;

        return panel;
    }

    /* Cerrar menús al pulsar fuera */
    document.addEventListener("click", function (event) {
        if (
            menuLateral &&
            btnMenu &&
            !menuLateral.contains(event.target) &&
            !btnMenu.contains(event.target)
        ) {
            menuLateral.classList.remove("activo");
        }

        if (menuCope && !menuCope.contains(event.target) &&
            event.target !== btnCope) {
            menuCope.classList.remove("activo");
        }

        if (menuUsuario && !menuUsuario.contains(event.target) &&
            event.target !== btnUsuario) {
            menuUsuario.classList.remove("activo");
        }

        if (!event.target.closest(".panel-opciones-tabla") &&
            !event.target.closest(".btn-opciones-tabla")) {
            document.querySelectorAll(".panel-opciones-tabla").forEach(
                function (panel) {
                    panel.classList.remove("abierto");
                }
            );
        }
    });

    /* =================================================
       CREAR TARJETA NUEVA
    ================================================= */

    function crearTarjeta(tb) {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-tabla";
        tarjeta.dataset.id = tb.identificador;

        tarjeta.innerHTML =
            '<div class="encabezado-tabla">' +
                '<span class="control-arrastre" draggable="true" ' +
                    'title="Arrastrar tabla">⋮⋮</span>' +
                '<h3></h3>' +
                '<button type="button" class="btn-minimizar">−</button>' +
            '</div>' +
            '<div class="contenido-tabla">' +
                '<table><thead></thead><tbody></tbody></table>' +
            '</div>';

        tarjeta.querySelector("h3").textContent =
            tb.nombre_tabla || tb.identificador;

        asegurarBotonOpcionesTabla(tarjeta);
        activarTarjeta(tarjeta);

        return tarjeta;
    }

    /* =================================================
       LEER REGISTROS DE POSTGRESQL
    ================================================= */

    function valorRegistro(registro, th) {
        if (!registro || typeof registro !== "object") return "";

        const clave = claveCol(th);

        if (registro[clave] !== undefined) return registro[clave];

        const texto = th.textContent.trim();
        if (registro[texto] !== undefined) return registro[texto];

        const encontrada = Object.keys(registro).find(function (k) {
            return slug(k) === clave;
        });

        return encontrada !== undefined ? registro[encontrada] : "";
    }

    /* =================================================
       RENDERIZAR TABLA
    ================================================= */

    function renderizarTabla(tablaBD) {
        let tarjeta = Array.from(
            document.querySelectorAll(".tarjeta-tabla")
        ).find(function (elemento) {
            return elemento.dataset.id === tablaBD.identificador;
        });

        if (!tarjeta) {
            tarjeta = crearTarjeta(tablaBD);

            if (!contenedorTablas) {
                throw new Error("No existe el contenedor de tablas");
            }

            contenedorTablas.appendChild(tarjeta);
        }

        asegurarBotonOpcionesTabla(tarjeta);

        const h3 = tarjeta.querySelector("h3");

        if (h3 && tablaBD.nombre_tabla) {
            h3.textContent = tablaBD.nombre_tabla;
        }

        const tabla = tarjeta.querySelector("table");
        if (!tabla) return;

        const thead = tabla.tHead || tabla.createTHead();
        const tbody = tabla.tBodies[0] || tabla.createTBody();

        const columnas = (tablaBD.columnas || []).slice().sort(function (a, b) {
            return (a.posicion || 0) - (b.posicion || 0);
        });

        if (columnas.length > 0) {
            thead.innerHTML = "";

            const tr = document.createElement("tr");

            columnas.forEach(function (columna) {
                const th = document.createElement("th");

                th.textContent =
                    columna.nombre_visual || columna.nombre_columna || "";

                th.dataset.columna =
                    columna.nombre_columna || slug(th.textContent);

                if (columna.ancho) {
                    th.style.width = columna.ancho + "px";
                }

                tr.appendChild(th);
            });

            thead.appendChild(tr);
        } else {
            thead.querySelectorAll("th").forEach(function (th) {
                th.dataset.columna = slug(th.textContent);
            });
        }

        const ths = Array.from(thead.querySelectorAll("th"));
        tbody.innerHTML = "";

        (tablaBD.registros || []).forEach(function (registro) {
            const tr = document.createElement("tr");

            ths.forEach(function (th) {
                const td = document.createElement("td");
                const valor = valorRegistro(registro, th);

                td.textContent =
                    valor === null || valor === undefined ? "" : valor;

                tr.appendChild(td);
            });

            tbody.appendChild(tr);
        });

        tarjeta._estilos = tablaBD.estilos || null;
        aplicarEstilos(tarjeta, tarjeta._estilos);

        tarjeta.dataset.modificada = "";
        tarjeta.dataset.estilosModificados = "";
        tarjeta.dataset.tituloModificado = "";

        if (modoEdicion) {
            decorarEdicion(tarjeta, true);
        } else {
            decorarEdicion(tarjeta, false);
        }

        asegurarBotonOpcionesTabla(tarjeta);
    }

    /* =================================================
       CARGAR TABLAS DESDE POSTGRESQL
    ================================================= */

    async function cargarDatosPostgreSQL() {
        const resultado = await api(
            "/api/tablas/qj-cuautla",
            { method: "GET" }
        );

        if (!resultado || !Array.isArray(resultado.tablas)) {
            throw new Error("Flask no devolvió la propiedad 'tablas'");
        }

        const idsActivos = new Set(
            resultado.tablas.map(function (tabla) {
                return tabla.identificador;
            })
        );

        document.querySelectorAll(".tarjeta-tabla").forEach(function (tarjeta) {
            if (!idsActivos.has(tarjeta.dataset.id)) {
                if (tarjeta._panelOpciones) {
                    tarjeta._panelOpciones.remove();
                }

                tarjeta.remove();
            }
        });

        resultado.tablas.forEach(renderizarTabla);

        if (resultado.tablas.length === 0) {
            mostrarNotificacion("La BD no tiene tablas configuradas");
        }

        aplicarFiltro(true);
        return resultado;
    }

    /* =================================================
       ACTUALIZAR TABLAS
    ================================================= */

    if (btnActualizar) {
        btnActualizar.addEventListener("click", async function () {
            btnActualizar.disabled = true;
            const textoOriginal = btnActualizar.textContent;
            btnActualizar.textContent = "↻ Actualizando...";

            try {
                const sincronizacion = await api(
                    "/api/tablas/qj-cuautla/sincronizar",
                    { method: "POST" }
                );

                if (sincronizacion.ok === false) {
                    const errores = Object.entries(
                        sincronizacion.errores || {}
                    ).map(function (par) {
                        return par[0] + ": " + par[1];
                    }).join(" | ");

                    throw new Error(
                        errores || "Flask no pudo sincronizar las tablas"
                    );
                }

                await cargarDatosPostgreSQL();
                mostrarNotificacion("Las tablas fueron actualizadas");
            } catch (error) {
                console.error("Error al actualizar tablas:", error);
                mostrarNotificacion(
                    "Error al actualizar: " + error.message
                );
            } finally {
                btnActualizar.disabled = false;
                btnActualizar.textContent = textoOriginal || "↻ Actualizar";
            }
        });
    }

    /* =================================================
       LEER COLUMNAS Y REGISTROS
    ================================================= */

    function leerColumnas(tarjeta) {
        return Array.from(
            tarjeta.querySelectorAll("thead th:not(.col-accion)")
        ).map(function (th, indice) {
            return {
                posicion: indice,
                nombre_columna: claveCol(th),
                nombre_visual: th.textContent.trim(),
                ancho: th.offsetWidth
            };
        });
    }

    function leerTarjeta(tarjeta) {
        const columnas = leerColumnas(tarjeta);
        const registros = [];

        tarjeta.querySelectorAll("tbody tr").forEach(function (tr) {
            const celdas = Array.from(
                tr.querySelectorAll("td:not(.col-accion)")
            );

            const datos = {};
            let hayDatos = false;

            columnas.forEach(function (columna, indice) {
                const valor = celdas[indice]
                    ? celdas[indice].textContent.trim()
                    : "";

                datos[columna.nombre_columna] = valor;

                if (valor !== "") hayDatos = true;
            });

            if (hayDatos) registros.push(datos);
        });

        return { columnas: columnas, registros: registros };
    }

    /* =================================================
       GUARDAR CAMBIOS EN POSTGRESQL
    ================================================= */

    async function guardarDatosPostgreSQL() {
        let todoOk = true;

        for (const tarjeta of document.querySelectorAll(".tarjeta-tabla")) {
            const id = tarjeta.dataset.id;

            const huboDatos = tarjeta.dataset.modificada === "1";
            const huboEstilos = tarjeta.dataset.estilosModificados === "1";
            const huboTitulo = tarjeta.dataset.tituloModificado === "1";

            if (!id || (!huboDatos && !huboEstilos && !huboTitulo)) {
                continue;
            }

            const base = "/api/tablas/" + encodeURIComponent(id);

            try {
                if (huboTitulo) {
                    const nombre = (
                        (tarjeta.querySelector("h3") || {}).textContent || ""
                    ).trim();

                    if (!nombre) {
                        throw new Error("El nombre de la tabla no puede quedar vacío");
                    }

                    await api(
                        base + "/nombre",
                        enviarJSON("PUT", { nombre: nombre })
                    );

                    tarjeta.dataset.tituloModificado = "";
                }

                if (huboDatos) {
                    const datosTabla = leerTarjeta(tarjeta);

                    await api(
                        base + "/columnas",
                        enviarJSON("PUT", {
                            columnas: datosTabla.columnas
                        })
                    );

                    await api(
                        base + "/guardar",
                        enviarJSON("POST", {
                            registros: datosTabla.registros
                        })
                    );

                    tarjeta.dataset.modificada = "";
                }

                if (huboEstilos && tarjeta._estilos) {
                    await api(
                        base + "/estilos",
                        enviarJSON("PUT", tarjeta._estilos)
                    );

                    tarjeta.dataset.estilosModificados = "";
                }
            } catch (error) {
                console.error("Error guardando " + id + ":", error);

                mostrarNotificacion(
                    "Error al guardar '" + id + "': " + error.message
                );

                todoOk = false;
            }
        }

        return todoOk;
    }

    /* =================================================
       FUNCIONES DE EDICIÓN
    ================================================= */

    function marcarModificada(tarjeta) {
        if (tarjeta) tarjeta.dataset.modificada = "1";
    }

    function hacerEditable(celda, activo) {
        if (!celda) return;

        if (activo) {
            celda.setAttribute("contenteditable", "true");
            celda.classList.add("celda-editable");
        } else {
            celda.removeAttribute("contenteditable");
            celda.classList.remove("celda-editable");
        }
    }

    function agregarCeldaAccion(tr, tarjeta) {
        const td = document.createElement("td");
        td.className = "col-accion";
        td.textContent = "✕";
        td.title = "Eliminar fila";
        td.setAttribute("role", "button");
        td.setAttribute("tabindex", "0");

        function eliminarFila() {
            tr.remove();
            marcarModificada(tarjeta);
            aplicarEstilos(tarjeta, tarjeta._estilos);
        }

        td.addEventListener("click", eliminarFila);

        td.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                eliminarFila();
            }
        });

        tr.appendChild(td);
    }

    /* =================================================
       AGREGAR Y ELIMINAR COLUMNAS
    ================================================= */

    function anadirColumna(tarjeta, nombre) {
        const tabla = tarjeta && tarjeta.querySelector("table");

        if (!tabla || !nombre) return false;

        const clave = slug(nombre);

        const existe = Array.from(
            tabla.querySelectorAll("thead th:not(.col-accion)")
        ).some(function (th) {
            return claveCol(th) === clave;
        });

        if (existe) {
            mostrarNotificacion("Ya existe una columna con ese nombre");
            return false;
        }

        const thead = tabla.tHead || tabla.createTHead();
        const trH = thead.rows[0] || thead.insertRow();
        const tbody = tabla.tBodies[0] || tabla.createTBody();

        const th = document.createElement("th");
        th.textContent = nombre;
        th.dataset.columna = clave;

        if (modoEdicion) hacerEditable(th, true);

        const accionH = trH.querySelector(".col-accion");

        if (accionH) {
            trH.insertBefore(th, accionH);
        } else {
            trH.appendChild(th);
        }

        tbody.querySelectorAll("tr").forEach(function (tr) {
            const td = document.createElement("td");

            if (modoEdicion) hacerEditable(td, true);

            const accion = tr.querySelector(".col-accion");

            if (accion) {
                tr.insertBefore(td, accion);
            } else {
                tr.appendChild(td);
            }
        });

        marcarModificada(tarjeta);
        aplicarEstilos(tarjeta, tarjeta._estilos);

        return true;
    }

    function quitarColumna(tarjeta, indice) {
        const tabla = tarjeta && tarjeta.querySelector("table");
        if (!tabla) return false;

        const ths = tabla.querySelectorAll("thead th:not(.col-accion)");

        if (ths.length <= 1) {
            mostrarNotificacion(
                "La tabla debe conservar al menos una columna"
            );
            return false;
        }

        tabla.querySelectorAll("tr").forEach(function (tr) {
            const celdas = tr.querySelectorAll(
                "th:not(.col-accion), td:not(.col-accion)"
            );

            if (celdas[indice]) celdas[indice].remove();
        });

        marcarModificada(tarjeta);
        aplicarEstilos(tarjeta, tarjeta._estilos);

        return true;
    }

    /* =================================================
       ELIMINAR TABLA
    ================================================= */

    async function eliminarTabla(tarjeta) {
        const id = tarjeta.dataset.id;
        const nombre = (
            (tarjeta.querySelector("h3") || {}).textContent || id
        ).trim();

        if (!confirm("¿Eliminar la tabla '" + nombre + "'?")) return;

        try {
            await api(
                "/api/tablas/" + encodeURIComponent(id),
                { method: "DELETE" }
            );

            if (tarjeta._panelOpciones) {
                tarjeta._panelOpciones.remove();
            }

            tarjeta.remove();
            guardarPosiciones();

            mostrarNotificacion("Tabla eliminada");
        } catch (error) {
            console.error("Error eliminando tabla:", error);
            mostrarNotificacion("Error al eliminar: " + error.message);
        }
    }

    /* =================================================
       CREAR NUEVA TABLA
    ================================================= */

    async function crearNuevaTabla() {
        const nombre = (prompt("Nombre de la nueva tabla:") || "").trim();
        if (!nombre) return;

        const cols = (
            prompt(
                "Nombres de las columnas separados por coma:",
                "COPE, Total"
            ) || ""
        )
            .split(",")
            .map(function (columna) {
                return columna.trim();
            })
            .filter(Boolean);

        if (cols.length === 0) {
            mostrarNotificacion("Debes indicar al menos una columna");
            return;
        }

        try {
            const resultado = await api(
                "/api/tablas/qj-cuautla/crear",
                enviarJSON("POST", {
                    nombre: nombre,
                    columnas: cols
                })
            );

            if (!resultado.tabla) {
                throw new Error("Flask no devolvió la tabla creada");
            }

            renderizarTabla(resultado.tabla);
            guardarPosiciones();
            aplicarFiltro(true);

            const tarjeta = Array.from(
                document.querySelectorAll(".tarjeta-tabla")
            ).find(function (elemento) {
                return elemento.dataset.id === resultado.tabla.identificador;
            });

            if (tarjeta) {
                tarjeta.scrollIntoView({
                    behavior: "smooth",
                    block: "center"
                });
            }

            mostrarNotificacion("Tabla creada");
        } catch (error) {
            console.error("Error creando tabla:", error);
            mostrarNotificacion(
                "Error al crear la tabla: " + error.message
            );
        }
    }

    /* =================================================
       DECORAR TABLA EN MODO EDICIÓN
    ================================================= */

    function decorarEdicion(tarjeta, activo) {
        const tabla = tarjeta.querySelector("table");
        if (!tabla || !tabla.tHead) return;

        tabla.querySelectorAll(".col-accion").forEach(function (elemento) {
            elemento.remove();
        });

        const barraAnterior = tarjeta.querySelector(".barra-edicion");
        if (barraAnterior) barraAnterior.remove();

        const botonEliminarAnterior =
            tarjeta.querySelector(".btn-eliminar-tabla");

        if (botonEliminarAnterior) botonEliminarAnterior.remove();

        tabla.querySelectorAll("thead th, tbody td").forEach(function (celda) {
            hacerEditable(celda, activo);
        });

        const h3 = tarjeta.querySelector("h3");

        if (h3) {
            hacerEditable(h3, activo);

            h3.onkeydown = activo
                ? function (event) {
                    if (event.key === "Enter") event.preventDefault();
                }
                : null;
        }

        if (!activo) return;

        const encabezado = tarjeta.querySelector(".encabezado-tabla");

        if (encabezado) {
            const botonEliminar = document.createElement("button");
            botonEliminar.type = "button";
            botonEliminar.className = "btn-eliminar-tabla";
            botonEliminar.title = "Eliminar tabla";
            botonEliminar.textContent = "🗑";

            botonEliminar.addEventListener("click", function () {
                eliminarTabla(tarjeta);
            });

            encabezado.appendChild(botonEliminar);
        }

        const trH = tabla.tHead.rows[0];

        if (trH) {
            const thAccion = document.createElement("th");
            thAccion.className = "col-accion";
            thAccion.textContent = "Acción";
            trH.appendChild(thAccion);
        }

        if (tabla.tBodies[0]) {
            tabla.tBodies[0].querySelectorAll("tr").forEach(function (tr) {
                agregarCeldaAccion(tr, tarjeta);
            });
        }

        const barra = document.createElement("div");
        barra.className = "barra-edicion";

        function separador() {
            const elemento = document.createElement("span");
            elemento.className = "separador";
            barra.appendChild(elemento);
        }

        function boton(texto, callback) {
            const elemento = document.createElement("button");
            elemento.type = "button";
            elemento.textContent = texto;
            elemento.addEventListener("click", callback);
            barra.appendChild(elemento);
        }

        boton("+ Fila", function () {
            const tr = document.createElement("tr");

            tabla.querySelectorAll("thead th:not(.col-accion)").forEach(
                function () {
                    const td = document.createElement("td");
                    hacerEditable(td, true);
                    tr.appendChild(td);
                }
            );

            agregarCeldaAccion(tr, tarjeta);

            (tabla.tBodies[0] || tabla.createTBody()).appendChild(tr);

            marcarModificada(tarjeta);
            aplicarEstilos(tarjeta, tarjeta._estilos);
        });

        boton("+ Columna", function () {
            const nombre = (
                prompt("Nombre de la nueva columna:") || ""
            ).trim();

            if (nombre) anadirColumna(tarjeta, nombre);
        });

        boton("− Columna", function () {
            const ths = Array.from(
                tabla.querySelectorAll("thead th:not(.col-accion)")
            );

            const lista = ths.map(function (th, indice) {
                return (indice + 1) + ". " + th.textContent.trim();
            }).join("\n");

            const entrada = (
                prompt(
                    "Columna a eliminar (número o nombre):\n\n" + lista
                ) || ""
            ).trim();

            if (!entrada) return;

            let indice = -1;

            if (/^\d+$/.test(entrada)) {
                indice = parseInt(entrada, 10) - 1;
            } else {
                indice = ths.findIndex(function (th) {
                    return th.textContent.trim().toLowerCase() ===
                        entrada.toLowerCase();
                });
            }

            if (indice < 0 || indice >= ths.length) {
                mostrarNotificacion("No encontré esa columna");
                return;
            }

            if (confirm(
                "¿Eliminar la columna '" +
                ths[indice].textContent.trim() +
                "' y todos sus datos?"
            )) {
                quitarColumna(tarjeta, indice);
            }
        });

        separador();

        function control(etiqueta, campo, tipo, defecto, opciones) {
            const label = document.createElement("label");
            label.className = "control-edicion";
            label.appendChild(document.createTextNode(etiqueta + " "));

            let input;

            if (tipo === "select") {
                input = document.createElement("select");

                opciones.forEach(function (opcion) {
                    const elemento = document.createElement("option");

                    elemento.value = Array.isArray(opcion)
                        ? opcion[0]
                        : opcion;

                    elemento.textContent = Array.isArray(opcion)
                        ? opcion[1]
                        : opcion;

                    input.appendChild(elemento);
                });
            } else {
                input = document.createElement("input");
                input.type = tipo;

                if (tipo === "number") {
                    input.min = campo === "alto_fila" ? 15 : 8;
                    input.max = 80;
                    input.style.width = "56px";
                }
            }

            const actual = tarjeta._estilos &&
                tarjeta._estilos[campo];

            input.value =
                actual !== undefined && actual !== null && actual !== ""
                    ? actual
                    : defecto;

            input.addEventListener(
                tipo === "select" || tipo === "number"
                    ? "change"
                    : "input",
                function () {
                    let valor = input.value;

                    if (tipo === "number") {
                        valor = Number(valor);

                        if (!Number.isFinite(valor) || valor <= 0) return;
                    }

                    tarjeta._estilos = Object.assign(
                        {},
                        tarjeta._estilos || {},
                        { [campo]: valor }
                    );

                    aplicarEstilos(tarjeta, tarjeta._estilos);
                    tarjeta.dataset.estilosModificados = "1";
                }
            );

            label.appendChild(input);
            barra.appendChild(label);
        }

        control("Letra", "tipo_letra", "select", "Arial", FUENTES);
        control("Tamaño", "tamano_letra", "number", 14);
        control("Color texto", "color_texto", "color", "#000000");
        control("Alinear", "alineacion", "select", "center", ALINEACIONES);

        separador();

        control("Encabezado", "color_encabezado", "color", "#1e90ff");
        control("Texto enc.", "color_texto_encabezado", "color", "#ffffff");
        control("Tamaño enc.", "tamano_encabezado", "number", 14);

        separador();

        control("Fondo", "color_fondo", "color", "#ffffff");
        control("Filas", "color_filas", "color", "#ffffff");
        control("Fila alterna", "color_fila_alterna", "color", "#f5f5f5");
        control("Bordes", "color_borde", "color", "#cccccc");
        control("Alto fila", "alto_fila", "number", 35);

        const contenido = tarjeta.querySelector(".contenido-tabla");

        if (contenido) {
            contenido.prepend(barra);
            barra.style.display = "none";
        }
    }

    function aplicarModoEdicion(activo) {
        document.querySelectorAll(".tarjeta-tabla").forEach(function (tarjeta) {
            decorarEdicion(tarjeta, activo);
        });
    }

    /* =================================================
       DETECTAR CAMBIOS EN CELDAS Y TÍTULOS
    ================================================= */

    if (contenedorTablas) {
        contenedorTablas.addEventListener("input", function (event) {
            if (!modoEdicion) return;

            const tarjeta = event.target.closest(".tarjeta-tabla");
            if (!tarjeta) return;

            if (event.target.tagName === "H3") {
                tarjeta.dataset.tituloModificado = "1";
            } else if (
                event.target.tagName !== "INPUT" &&
                event.target.tagName !== "SELECT"
            ) {
                marcarModificada(tarjeta);
            }
        });
    }

    /* =================================================
       BOTÓN NUEVA TABLA
    ================================================= */

    const btnNuevaTabla = document.createElement("button");
    btnNuevaTabla.id = "btnNuevaTabla";
    btnNuevaTabla.type = "button";
    btnNuevaTabla.className =
        btnEditar ? btnEditar.className : "boton-editar";
    btnNuevaTabla.textContent = "+ Nueva tabla";
    btnNuevaTabla.style.display = "none";

    if (btnEditar && btnEditar.parentNode) {
        btnEditar.parentNode.insertBefore(btnNuevaTabla, btnEditar);
    }

    btnNuevaTabla.addEventListener("click", crearNuevaTabla);

    /* =================================================
       ACTIVAR / DESACTIVAR EDICIÓN
    ================================================= */

    function entrarModoEdicion() {
        modoEdicion = true;

        aplicarModoEdicion(true);
        mostrarMenuOpcionesEdicion();

        btnNuevaTabla.style.display = "";

        if (btnEditar) {
            btnEditar.textContent = "💾 Guardar";
            btnEditar.classList.add("modo-guardar");
        }

        mostrarNotificacion("Modo edición activado");
    }

    async function guardarEdicionCompleta() {
        if (!modoEdicion) return;

        if (btnGuardarEdicion) btnGuardarEdicion.disabled = true;
        if (btnEditar) btnEditar.disabled = true;

        try {
            const ok = await guardarDatosPostgreSQL();

            if (!ok) {
                mostrarNotificacion(
                    "Algunos cambios no se guardaron. Revisa la consola."
                );
                return;
            }

            modoEdicion = false;
            aplicarModoEdicion(false);
            ocultarMenuOpcionesEdicion();

            btnNuevaTabla.style.display = "none";

            if (btnEditar) {
                btnEditar.textContent = "✏️ Editar";
                btnEditar.classList.remove("modo-guardar");
            }

            mostrarNotificacion("Cambios guardados correctamente");
        } catch (error) {
            console.error("Error al guardar:", error);
            mostrarNotificacion("Error al guardar: " + error.message);
        } finally {
            if (btnGuardarEdicion) btnGuardarEdicion.disabled = false;
            if (btnEditar) btnEditar.disabled = false;
        }
    }

    async function cancelarEdicionCompleta() {
        if (!confirm(
            "¿Cancelar la edición y descartar los cambios locales pendientes?"
        )) {
            return;
        }

        try {
            await cargarDatosPostgreSQL();

            modoEdicion = false;
            aplicarModoEdicion(false);
            ocultarMenuOpcionesEdicion();

            btnNuevaTabla.style.display = "none";

            if (btnEditar) {
                btnEditar.textContent = "✏️ Editar";
                btnEditar.classList.remove("modo-guardar");
            }

            mostrarNotificacion("Se recargaron los datos de PostgreSQL");
        } catch (error) {
            console.error("Error al cancelar:", error);
            mostrarNotificacion(
                "No se pudo restaurar la información: " + error.message
            );
        }
    }

    /* Un solo evento para el botón principal */
    if (btnEditar) {
        btnEditar.addEventListener("click", async function () {
            if (!modoEdicion) {
                entrarModoEdicion();
                return;
            }

            await guardarEdicionCompleta();
        });
    }

    /* =================================================
       OPCIONES DEL MENÚ SUPERIOR
    ================================================= */

    function obtenerTablaSeleccionada() {
        if (tablaEditando) {
            const tarjeta = Array.from(
                document.querySelectorAll(".tarjeta-tabla")
            ).find(function (elemento) {
                return elemento.dataset.id === tablaEditando;
            });

            if (tarjeta) return tarjeta;
        }

        return null;
    }

    if (btnEditarTexto) {
        btnEditarTexto.addEventListener("click", function () {
            if (!modoEdicion) entrarModoEdicion();

            const tarjeta = obtenerTablaSeleccionada();
            const celda = tarjeta
                ? tarjeta.querySelector("tbody td:not(.col-accion)")
                : document.querySelector(
                    ".tarjeta-tabla tbody td:not(.col-accion)"
                );

            if (celda) {
                celda.focus();

                mostrarNotificacion(
                    "edita el contenido de la celda y pulsa Enter para guardar los cambios"
                );
            } else {
                mostrarNotificacion("No hay celdas disponibles para editar");
            }

        });
    }

    if (btnEditarColores) {
        btnEditarColores.addEventListener("click", function () {
            if (!modoEdicion) entrarModoEdicion();

            const tarjeta =
                obtenerTablaSeleccionada() ||
                document.querySelector(".tarjeta-tabla");

            if (!tarjeta) {
                mostrarNotificacion("No hay tablas disponibles");
                return;
            }

            tablaEditando = tarjeta.dataset.id;

            const panel = crearPanelOpcionesTabla(tarjeta);

            document.querySelectorAll(".panel-opciones-tabla").forEach(
                function (otroPanel) {
                    otroPanel.classList.remove("abierto");
                }
            );

            panel.classList.add("abierto");
            panel.style.left = "8px";
            panel.style.top = "8px";
            panel.style.width =
                Math.min(320, window.innerWidth - 16) + "px";

            const titulo = panel.querySelector("h4");
            if (titulo) {
                titulo.textContent = "Diseño: " +
                    ((tarjeta.querySelector("h3") || {}).textContent || "Tabla");
            }
        });
    }

    if (btnAgregarColumna) {
        btnAgregarColumna.addEventListener("click", function () {
            if (!modoEdicion) entrarModoEdicion();

            const tarjeta =
                obtenerTablaSeleccionada() ||
                document.querySelector(".tarjeta-tabla");

            if (!tarjeta) {
                mostrarNotificacion("No hay tablas disponibles");
                return;
            }

            tablaEditando = tarjeta.dataset.id;

            const nombre = (prompt("Nombre de la nueva columna:") || "").trim();

            if (nombre && anadirColumna(tarjeta, nombre)) {
                mostrarNotificacion(
                    "Columna agregada. Pulsa Guardar para conservarla."
                );
            }
        });
    }

    if (btnAdministrarTablas) {
        btnAdministrarTablas.addEventListener("click", function () {
            if (!modoEdicion) entrarModoEdicion();

            const tarjeta =
                obtenerTablaSeleccionada() ||
                document.querySelector(".tarjeta-tabla");

            if (!tarjeta) {
                mostrarNotificacion("No hay tablas disponibles");
                return;
            }

            tablaEditando = tarjeta.dataset.id;

            const columnas = leerColumnas(tarjeta);

            const lista = columnas.map(function (columna, indice) {
                return (indice + 1) + ". " + columna.nombre_visual;
            }).join("\n");

            const entrada = prompt(
                "ADMINISTRAR COLUMNAS\n\n" +
                "Escribe A para agregar una columna o E para eliminarla.\n\n" +
                lista,
                "A"
            );

            if (!entrada) return;

            if (entrada.trim().toUpperCase() === "A") {
                const nombre = (
                    prompt("Nombre de la nueva columna:") || ""
                ).trim();

                if (nombre && anadirColumna(tarjeta, nombre)) {
                    mostrarNotificacion(
                        "Columna agregada. Pulsa Guardar para conservarla."
                    );
                }

                return;
            }

            if (entrada.trim().toUpperCase() === "E") {
                const numero = prompt(
                    "Número de la columna que deseas eliminar:\n\n" + lista
                );

                if (!numero || !/^\d+$/.test(numero.trim())) return;

                const indice = Number(numero) - 1;

                if (indice < 0 || indice >= columnas.length) {
                    mostrarNotificacion("Número de columna inválido");
                    return;
                }

                if (confirm(
                    "¿Eliminar la columna '" +
                    columnas[indice].nombre_visual +
                    "' y sus datos?"
                )) {
                    quitarColumna(tarjeta, indice);

                    mostrarNotificacion(
                        "Columna eliminada. Pulsa Guardar para conservarla."
                    );
                }
            }
        });
    }

    if (btnGuardarEdicion) {
        btnGuardarEdicion.addEventListener(
            "click",
            guardarEdicionCompleta
        );
    }

    if (btnCancelarEdicion) {
        btnCancelarEdicion.addEventListener(
            "click",
            cancelarEdicionCompleta
        );
    }

    /* =================================================
       MINIMIZAR Y ARRASTRAR TABLAS
    ================================================= */

    function activarTarjeta(tarjeta) {
        if (tarjeta.dataset.eventosTarjeta === "1") return;
        tarjeta.dataset.eventosTarjeta = "1";

        const btnMin = tarjeta.querySelector(".btn-minimizar");

        if (btnMin) {
            btnMin.addEventListener("click", function () {
                const contenido = tarjeta.querySelector(".contenido-tabla");
                if (!contenido) return;

                if (contenido.style.display === "none") {
                    contenido.style.display = "";
                    btnMin.textContent = "−";
                } else {
                    contenido.style.display = "none";
                    btnMin.textContent = "+";
                }
            });
        }

        const control = tarjeta.querySelector(".control-arrastre");
        if (!control || !contenedorTablas) return;

        control.setAttribute("draggable", "true");

        control.addEventListener("dragstart", function (event) {
            tablaArrastrada = tarjeta;
            tarjeta.classList.add("arrastrando");

            if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", tarjeta.dataset.id);
            }
        });

        control.addEventListener("dragend", function () {
            if (tablaArrastrada) {
                tablaArrastrada.classList.remove("arrastrando");
            }

            tablaArrastrada = null;

            document.querySelectorAll(".zona-soltar").forEach(function (elemento) {
                elemento.classList.remove("zona-soltar");
            });
        });

        tarjeta.addEventListener("dragover", function (event) {
            event.preventDefault();

            if (tablaArrastrada && tablaArrastrada !== tarjeta) {
                tarjeta.classList.add("zona-soltar");
            }
        });

        tarjeta.addEventListener("dragleave", function () {
            tarjeta.classList.remove("zona-soltar");
        });

        tarjeta.addEventListener("drop", function (event) {
            event.preventDefault();
            tarjeta.classList.remove("zona-soltar");

            if (!tablaArrastrada || tablaArrastrada === tarjeta) return;

            const actuales = Array.from(contenedorTablas.children);
            const origen = actuales.indexOf(tablaArrastrada);
            const destino = actuales.indexOf(tarjeta);

            if (origen < destino) {
                contenedorTablas.insertBefore(
                    tablaArrastrada,
                    tarjeta.nextSibling
                );
            } else {
                contenedorTablas.insertBefore(tablaArrastrada, tarjeta);
            }

            guardarPosiciones();
            mostrarNotificacion("Posición de tabla actualizada");
        });
    }

    /* =================================================
       MENÚ DE USUARIO
    ================================================= */

    if (btnUsuario && menuUsuario) {
        btnUsuario.addEventListener("click", function (event) {
            event.stopPropagation();
            menuUsuario.classList.toggle("activo");

            if (menuCope) menuCope.classList.remove("activo");
        });

        menuUsuario.addEventListener("click", function (event) {
            event.stopPropagation();
        });
    }

    /* =================================================
       USUARIO DESDE FLASK / BASE DE DATOS
    ================================================= */

    async function cargarUsuarioDesdeBD() {
        // Primero mostramos el usuario guardado como respaldo.
        const usuarioGuardado = localStorage.getItem("usuarioActivo");

        if (usuarioGuardado) {
            try {
                const usuarioLocal = JSON.parse(usuarioGuardado);

                if (nombreUsuario && usuarioLocal.nombre) {
                    nombreUsuario.textContent = usuarioLocal.nombre;
                }

                if (rolUsuario && usuarioLocal.rol) {
                    rolUsuario.textContent = usuarioLocal.rol;
                }
            } catch (error) {
                console.warn("No se pudo leer el usuario guardado:", error);
            }
        }

        try {
            // Flask debe devolver los datos del usuario autenticado.
            const respuesta = await api(
                "/api/selenium/usuario-activo",
                { method: "GET" }
            );

            // Admite tanto una respuesta directa como una propiedad usuario.
            const usuario = respuesta.usuario || respuesta;

            if (
                !usuario ||
                respuesta.ok === false ||
                respuesta.autenticado === false
            ) {
                throw new Error("No se encontró un usuario autenticado");
            }

            const nombre =
                usuario.nombre ||
                usuario.nombre_completo ||
                usuario.nombre_usuario ||
                usuario.usuario ||
                usuario.correo;

            const rol = usuario.rol || usuario.tipo_usuario || "";

            if (!nombre) {
                throw new Error(
                    "Flask no devolvió el nombre del usuario"
                );
            }

            // Mostrar el nombre y rol en el menú de usuario.
            if (nombreUsuario) {
                nombreUsuario.textContent = nombre;
            }

            if (rolUsuario) {
                rolUsuario.textContent = rol;
            }

            // Actualizar el respaldo local con los datos recibidos.
            const usuarioActualizado = {
                ...usuario,
                nombre: nombre,
                rol: rol
            };

            localStorage.setItem(
                "usuarioActivo",
                JSON.stringify(usuarioActualizado)
            );

        } catch (error) {
            console.error(
                "No se pudo obtener el usuario desde Flask:",
                error
            );

            // Si tampoco existe información local, mostrar un aviso.
            if (
                nombreUsuario &&
                !nombreUsuario.textContent.trim()
            ) {
                nombreUsuario.textContent = "Usuario no disponible";
            }

            if (
                rolUsuario &&
                !rolUsuario.textContent.trim()
            ) {
                rolUsuario.textContent = "Sin rol";
            }
        }
    }

    // Consultar el usuario al abrir la página.
    cargarUsuarioDesdeBD();

    /* =================================================
       CERRAR SESIÓN
    ================================================= */

    if (btnCerrarSesion) {
        btnCerrarSesion.addEventListener("click", async function () {
            btnCerrarSesion.disabled = true;

            try {
                // Intentar cerrar la sesión del servidor.
                await api("/api/logout", {
                    method: "POST"
                });
            } catch (error) {
                console.warn(
                    "No se pudo confirmar el cierre de sesión en Flask:",
                    error
                );
            } finally {
                sessionStorage.clear();
                localStorage.removeItem("usuarioActivo");
                window.location.href = "login.html";
            }
        });
    }

    /* =================================================
       NAVEGACIÓN
    ================================================= */

    document.querySelectorAll(".item-menu").forEach(function (item) {
        item.addEventListener("click", function () {
            const pagina = this.getAttribute("data-pagina");

            document.querySelectorAll(".item-menu").forEach(function (elemento) {
                elemento.classList.remove("activo");
            });

            this.classList.add("activo");

            if (pagina) window.location.href = pagina;
        });
    });

    const btnAtras = $("btnAtras");

    if (btnAtras) {
        btnAtras.addEventListener("click", function () {
            window.location.href = "login.html";
        });
    }

    const btnPerfil = $("btnPerfil");

    if (btnPerfil) {
        btnPerfil.addEventListener("click", function () {
            window.location.href = "perfil.html";
        });
    }

    /* =================================================
       POSICIONES DE TABLAS
    ================================================= */

    function guardarPosiciones() {
        const posiciones = [];

        document.querySelectorAll(".tarjeta-tabla").forEach(function (tarjeta) {
            posiciones.push(tarjeta.dataset.id);
        });

        localStorage.setItem(
            "posicionTablasQJ",
            JSON.stringify(posiciones)
        );
    }

    function cargarPosiciones() {
        const datos = localStorage.getItem("posicionTablasQJ");

        if (!datos || !contenedorTablas) return;

        try {
            const posiciones = JSON.parse(datos);

            posiciones.forEach(function (id) {
                const tarjeta = Array.from(
                    document.querySelectorAll(".tarjeta-tabla")
                ).find(function (elemento) {
                    return elemento.dataset.id === id;
                });

                if (tarjeta) contenedorTablas.appendChild(tarjeta);
            });

            const ya = new Set(posiciones);

            Array.from(contenedorTablas.children).forEach(function (tarjeta) {
                if (
                    tarjeta.dataset &&
                    tarjeta.dataset.id &&
                    !ya.has(tarjeta.dataset.id)
                ) {
                    contenedorTablas.appendChild(tarjeta);
                }
            });
        } catch (error) {
            console.error("Error al cargar posiciones:", error);
        }
    }

    /* =================================================
       FUNCIONES GLOBALES DE COMPATIBILIDAD
    ================================================= */

    async function guardarColumnasPostgreSQL(idTabla, columnas) {
        try {
            await api(
                "/api/tablas/" + encodeURIComponent(idTabla) + "/columnas",
                enviarJSON("PUT", { columnas: columnas })
            );

            return true;
        } catch (error) {
            console.error("Error guardando columnas:", error);
            mostrarNotificacion(
                "Error al guardar columnas: " + error.message
            );

            return false;
        }
    }

    async function guardarEstilosPostgreSQL(idTabla, estilos) {
        try {
            await api(
                "/api/tablas/" + encodeURIComponent(idTabla) + "/estilos",
                enviarJSON("PUT", estilos)
            );

            return true;
        } catch (error) {
            console.error("Error guardando estilos:", error);
            mostrarNotificacion(
                "Error al guardar estilos: " + error.message
            );

            return false;
        }
    }

    window.seleccionarTablaParaEditar = function (idTabla) {
        tablaEditando = idTabla;
    };

    window.agregarNuevaColumna = async function (nombreColumna) {
        const tarjeta = obtenerTablaSeleccionada();

        if (!tarjeta) {
            mostrarNotificacion("Primero selecciona una tabla con ⋮");
            return;
        }

        if (!nombreColumna || !nombreColumna.trim()) {
            mostrarNotificacion("Escribe el nombre de la columna");
            return;
        }

        if (!anadirColumna(tarjeta, nombreColumna.trim())) return;

        if (
            await guardarColumnasPostgreSQL(
                tablaEditando,
                leerColumnas(tarjeta)
            )
        ) {
            tarjeta.dataset.modificada = "";
            mostrarNotificacion("Columna guardada en PostgreSQL");
        }
    };

    window.eliminarColumna = async function (indiceColumna) {
        const tarjeta = obtenerTablaSeleccionada();

        if (!tarjeta) {
            mostrarNotificacion("Primero selecciona una tabla con ⋮");
            return;
        }

        if (!quitarColumna(tarjeta, indiceColumna)) return;

        if (
            await guardarColumnasPostgreSQL(
                tablaEditando,
                leerColumnas(tarjeta)
            )
        ) {
            tarjeta.dataset.modificada = "";
            mostrarNotificacion("Columnas guardadas en PostgreSQL");
        }
    };

    window.guardarEstilosTabla = async function (estilos) {
        if (!tablaEditando) {
            mostrarNotificacion("Primero selecciona una tabla con ⋮");
            return;
        }

        if (await guardarEstilosPostgreSQL(tablaEditando, estilos)) {
            mostrarNotificacion("Diseño guardado correctamente");
        }
    };

    /* =================================================
       INICIALIZACIÓN
    ================================================= */

    if (contenedorTablas) {
        contenedorTablas.querySelectorAll(".tarjeta-tabla").forEach(
            function (tarjeta) {
                activarTarjeta(tarjeta);
                asegurarBotonOpcionesTabla(tarjeta);
            }
        );
    }

    // El menú superior comienza oculto.
    ocultarMenuOpcionesEdicion();

    cargarDatosPostgreSQL()
        .then(function () {
            cargarPosiciones();
            aplicarFiltro(true);
        })
        .catch(function (error) {
            console.error("No se pudieron cargar las tablas:", error);

            mostrarNotificacion(
                "No se pudo cargar: " + error.message
            );
        });
});
