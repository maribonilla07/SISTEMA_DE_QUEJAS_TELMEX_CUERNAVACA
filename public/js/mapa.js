const ZOOM_DETALLE = 11;          // menor a esto: un total por COPE
const DIAS_ALARMANTES = 9;
const COPES = {
    CUAUTLA: { nombre: "CT CUAUTLA", lat: 18.810, lng: -98.955, color: "#1685D9" },
    DIANA:   { nombre: "CT DIANA", lat: 18.921, lng: -99.210, color: "#8B62CF" },
    ZEPEDA:  { nombre: "CT ABRAHAM ZEPEDA", lat: 18.915, lng: -98.960, color: "#E69B24" },
    JOJUTLA: { nombre: "CT JOJUTLA", lat: 18.615, lng: -99.180, color: "#19A477" }
};
const CLASES = {
    alarmante: ["Alarmante", "#E5393F"],
    seguimiento: ["En seguimiento", "#F2A20B"],
    resuelta: ["Resuelta", "#25A968"],
    "sin-fecha": ["Sin fecha", "#87929C"]
};

const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const norm = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
const dato = (r, ...campos) => {
    for (const c of campos) if (String(r[c] ?? "").trim()) return String(r[c]).trim();
    return "";
};
const claveCope = nombre => Object.keys(COPES).find(k => norm(nombre).includes(k)) || null;

let mapa, capaTotales, quejas = [], firma = "", cargando = false;
const grupos = {};
const capasKMZ = new Map();

async function api(url, opciones = {}) {
    const r = await fetch(url, { credentials: "same-origin", cache: "no-store", ...opciones });
    if (r.status === 401) {
        localStorage.removeItem("usuarioActivo");
        location.href = "login.html";
    }
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(datos.mensaje || `Error HTTP ${r.status}`);
    return datos;
}

/* ---------- Índice de ubicaciones tomado del KMZ ---------- */
const indice = new Map();   // nombre normalizado -> [[lat, lng], ...]
const llave = v => norm(v).replace(/^(TERMINAL|TERM|DISTRITO|DTTO|COLONIA|COL|CABLE)\b/, "").replace(/[^A-Z0-9]/g, "");

function puntos(g) {
    if (!g) return [];
    if (g.type === "GeometryCollection") return g.geometries.flatMap(puntos);
    const lista = [];
    (function recorre(c) {
        typeof c[0] === "number" ? lista.push([c[1], c[0]]) : c.forEach(recorre);
    })(g.coordinates);
    return lista;
}

function indexarKMZ(geojson) {
    for (const f of geojson.features || []) {
        const k = llave(f.properties?.name), p = puntos(f.geometry);
        if (!k || !p.length) continue;
        const centro = [0, 1].map(i => p.reduce((t, x) => t + x[i], 0) / p.length);
        if (!indice.has(k)) indice.set(k, []);
        indice.get(k).push(centro);
    }
}

function ubicarEnKMZ(r, cope) {
    const d = llave(dato(r, "distrito")), t = llave(dato(r, "terminal"));
    const pruebas = [
        ["distrito y terminal", d && t ? d + t : "", false],
        ["terminal", t, true],
        ["distrito", d, false],
        ["colonia", llave(dato(r, "colonia")), false],
        ["cable principal", llave(dato(r, "cableprin")), true]
    ];
    const lejos = p => Math.hypot(p[0] - cope.lat, p[1] - cope.lng);
    for (const [nivel, k, soloUnico] of pruebas) {
        const hallados = k && indice.get(k);
        // nombres cortos repetidos son ambiguos: no se adivina
        if (!hallados || (soloUnico && hallados.length > 1)) continue;
        const pos = [...hallados].sort((a, b) => lejos(a) - lejos(b))[0];
        if (lejos(pos) < 0.35) return { pos, nivel };
    }
    return null;
}

/* ---------- Quejas ---------- */
function clasificar(r) {
    const estado = norm(dato(r, "plexestado", "etapa", "tipoquejas", "estado"));
    if (dato(r, "f_cer") || /RESUELT|SOLUCIONAD|COMPLETAD|CERRAD|ATENDID|LIQUIDAD/.test(estado)) return "resuelta";
    const texto = dato(r, "quejafecha", "f_gen", "fecha");
    const mx = texto.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    const f = mx ? new Date(mx[3], mx[2] - 1, mx[1]) : new Date(texto);
    if (!texto || isNaN(f)) return "sin-fecha";
    return (Date.now() - f) / 864e5 >= DIAS_ALARMANTES ? "alarmante" : "seguimiento";
}

function ficha(q) {
    const r = q.r;
    const filas = [
        ["COPE", q.cope ? COPES[q.cope].nombre : "Sin COPE"], ["Clasificación", CLASES[q.clase][0]],
        ["Fecha", dato(r, "quejafecha", "f_gen", "fecha")], ["Hora", dato(r, "hora")],
        ["Estado", dato(r, "estado", "plexestado", "tipoquejas")], ["Teléfono", dato(r, "telefono")],
        ["Central", dato(r, "central")], ["Zona", dato(r, "zona")], ["Distrito", dato(r, "distrito")],
        ["Colonia", dato(r, "colonia")], ["Terminal", dato(r, "terminal")],
        ["Cable principal", dato(r, "cableprin")], ["Centro de trabajo", dato(r, "cen_trab")],
        ["Descripción", dato(r, "descripcion", "leyenda")]
    ];
    return `<h3>Folio ${esc(q.folio)}</h3>` + filas.map(([n, v]) =>
        `<div><strong>${n}:</strong> ${esc(v || "No disponible")}</div>`).join("") +
        `<em>${q.nota}</em>`;
}

async function cargarQuejas() {
    const [filas, catalogo] = await Promise.all([api("/api/informacion-portal"), api("/api/mapa/copes")]);
    const nueva = JSON.stringify(filas);
    if (nueva === firma) return;
    const porId = new Map(catalogo.copes.map(c => [String(c.id_cope), claveCope(c.nombre)]));

    quejas = filas.map(r => ({
        r,
        folio: dato(r, "folio", "plexfolio", "id_queja"),
        cope: porId.get(String(r.id_cope)) || claveCope(r.cope),
        clase: clasificar(r)
    }));
    dibujar();
    firma = nueva;
    if (!$("resultadosBusqueda").classList.contains("oculto")) buscar();
}

function dibujar() {
    Object.values(grupos).forEach(g => g.clearLayers());
    capaTotales.clearLayers();

    for (const [clave, cope] of Object.entries(COPES)) {
        const lista = quejas.filter(q => q.cope === clave).sort((a, b) =>
            ["central", "colonia", "terminal"].map(c => dato(a.r, c)).join("|")
                .localeCompare(["central", "colonia", "terminal"].map(c => dato(b.r, c)).join("|")));

        const repetidas = new Map();
        grupos[clave].addLayers(lista.map((q, i) => {
            const lat = Number(dato(q.r, "latitud", "lat"));
            const lng = Number(dato(q.r, "longitud", "lng", "lon"));
            const gps = lat > 14 && lat < 33 && lng > -120 && lng < -85;
            const kmz = gps ? null : ubicarEnKMZ(q.r, cope);
            const base = gps ? [lat, lng] : kmz ? kmz.pos : [cope.lat, cope.lng];
            const n = gps || kmz ? repetidas.get(String(base)) || 0 : i;
            repetidas.set(String(base), n + 1);
            // separa en espiral las quejas que caen en el mismo punto
            const radio = (kmz ? 0.00004 : gps ? 0.00002 : 0.0005) * Math.sqrt(n), ang = n * 2.399963;
            const pos = [base[0] + Math.sin(ang) * radio, base[1] + Math.cos(ang) * radio];
            q.enKMZ = Boolean(kmz);
            q.nota = gps ? "Ubicación por coordenadas"
                : kmz ? "Ubicada en el KMZ por " + kmz.nivel
                : "Sin coincidencia en el KMZ: ubicación aproximada";
            q.marcador = L.circleMarker(pos, {
                radius: 8, color: "#fff", weight: 2, fillColor: CLASES[q.clase][1], fillOpacity: 1
            }).bindPopup(() => ficha(q), { maxHeight: 280 });
            return q.marcador;
        }));

        L.marker([cope.lat, cope.lng], { icon: burbuja(lista.length, cope.color, 58, clave) })
            .on("click", () => verCope(clave))
            .addTo(capaTotales);
    }

    const sin = quejas.filter(q => !q.cope).length;
    $("totalQuejasMapa").textContent = `${quejas.length} quejas` + `, ${quejas.filter(q => q.enKMZ).length} ubicadas con KMZ` +
        (sin ? ` (${sin} sin COPE)` : "");
    listarCopes();
}

function burbuja(total, color, t, texto = "") {
    return L.divIcon({
        className: "", iconSize: [t, t],
        html: `<div class="burbuja" style="background:${color};width:${t}px;height:${t}px">
               <b>${total}</b><small>${texto}</small></div>`
    });
}

function alternarNivel() {
    const detalle = mapa.getZoom() >= ZOOM_DETALLE;
    Object.values(grupos).forEach(g => detalle ? mapa.addLayer(g) : mapa.removeLayer(g));
    detalle ? mapa.removeLayer(capaTotales) : mapa.addLayer(capaTotales);
    $("tituloResumenMapa").textContent = detalle ? "Detalle de quejas" : "Total por COPE";
}

/* ---------- Panel de COPES: central, colonia, terminal, cable ---------- */
function listarCopes() {
    const abiertos = [...document.querySelectorAll("#listaCopes details[open]")].map(d => d.dataset.id);
    $("listaCopes").innerHTML = Object.entries(COPES).map(([clave, c]) => {
        const lista = quejas.filter(q => q.cope === clave);
        const tablas = [["central", "Centrales"], ["colonia", "Colonias"],
            ["terminal", "Terminales"], ["cableprin", "Cables principales"]].map(([campo, titulo]) => {
            const n = new Map();
            lista.forEach(q => {
                const v = dato(q.r, campo);
                if (v) n.set(v, (n.get(v) || 0) + 1);
            });
            const filas = [...n].sort((a, b) => b[1] - a[1])
                .map(([v, t]) => `<div class="fila"><span>${esc(v)}</span><b>${t}</b></div>`).join("");
            return `<details data-id="${clave}-${campo}"><summary>${titulo}: ${n.size}</summary>${filas}</details>`;
        }).join("");
        return `<div class="bloque-cope"><button type="button" data-cope="${clave}">
                ${c.nombre}: ${lista.length} quejas</button>${tablas}</div>`;
    }).join("");
    abiertos.forEach(id => document.querySelector(`details[data-id="${id}"]`)?.setAttribute("open", ""));
}

function verCope(clave) {
    mapa.setView([COPES[clave].lat, COPES[clave].lng], 13);
}

/* ---------- Búsqueda ---------- */
let filtro = "", espera;

function buscar() {
    const palabras = norm($("buscar").value).split(/\s+/).filter(Boolean);
    $("resultadosBusqueda").classList.toggle("oculto", !palabras.length);
    $("limpiarBusqueda").classList.toggle("oculto", !palabras.length);
    if (!palabras.length) return;

    const hallados = quejas.map((q, i) => [q, i]).filter(([q]) => {
        q.texto ||= norm([q.cope, ...Object.values(q.r)].join(" "));
        return palabras.every(p => q.texto.includes(p));
    });
    const orden = Object.keys(CLASES);
    $("filtrosBusqueda").innerHTML = [["", ["Todas", "#1e90ff"]], ...Object.entries(CLASES)].map(([k, [n, color]]) =>
        `<button type="button" data-clase="${k}" aria-pressed="${filtro === k}" style="--c:${color}">
         ${n}: ${k ? hallados.filter(([q]) => q.clase === k).length : hallados.length}</button>`).join("");

    const res = hallados.filter(([q]) => !filtro || q.clase === filtro)
        .sort((a, b) => orden.indexOf(a[0].clase) - orden.indexOf(b[0].clase));
    $("cantidadResultados").textContent = res.length > 100
        ? `Mostrando 100 de ${res.length}` : `${res.length} resultados`;

    $("listaResultadosBusqueda").innerHTML = res.slice(0, 100).map(([q, i]) =>
        `<button type="button" class="resultado-item" data-i="${i}" style="--c:${CLASES[q.clase][1]}">
         <div><strong>Folio ${esc(q.folio)}</strong><small>${CLASES[q.clase][0]}</small></div>
         <div><span>${esc(dato(q.r, "colonia") || "Sin colonia")}, terminal ${esc(dato(q.r, "terminal") || "sin dato")}</span>
         <span>${esc(dato(q.r, "telefono"))}</span></div>
         <small>${q.cope ? COPES[q.cope].nombre : "Sin COPE"}, ${esc(dato(q.r, "estado"))}</small></button>`
    ).join("") || '<p class="aviso">Sin coincidencias. Prueba con menos palabras o elige "Todas".</p>';
}

function irAQueja(q) {
    if (!q?.cope) return alert("Esta queja no tiene COPE asignado.");
    $("resultadosBusqueda").classList.add("oculto");
    mapa.setView(q.marcador.getLatLng(), 16, { animate: false });
    grupos[q.cope].zoomToShowLayer(q.marcador, () => q.marcador.openPopup());
}

/* ---------- KMZ / KML ---------- */
function dibujarKMZ(id, nombre, geojson) {
    const capa = L.geoJSON(geojson, {
        style: { color: "#d6006c", weight: 3, fillOpacity: 0.2 },
        pointToLayer: (f, pos) => L.circleMarker(pos, { radius: 5, color: "#d6006c" }),
        onEachFeature: (f, l) => l.bindPopup(
            `<strong>${esc(f.properties?.name || nombre)}</strong>`)
    }).addTo(mapa);
    capasKMZ.set(String(id), { nombre, capa });
    indexarKMZ(geojson);
}

function listarKMZ() {
    $("listaKMZ").innerHTML = [...capasKMZ].map(([id, k]) =>
        `<div class="item-kmz"><label><input type="checkbox" data-id="${id}"
         ${mapa.hasLayer(k.capa) ? "checked" : ""}> ${esc(k.nombre)}</label>
         <button type="button" data-ver="${id}">Ver</button></div>`
    ).join("") || "<p>No hay archivos KMZ activos.</p>";
    const ej = quejas[0]?.r || {};
    $("listaKMZ").insertAdjacentHTML("beforeend",
        `<p><b>Nombres en el KMZ:</b> ${esc([...indice.keys()].slice(0, 15).join(", "))}</p>
         <p><b>Ejemplo de queja:</b> distrito ${esc(dato(ej, "distrito"))}, terminal ${esc(dato(ej, "terminal"))},
         colonia ${esc(dato(ej, "colonia"))}, cable ${esc(dato(ej, "cableprin"))}</p>`);
}

function enfocar(id) {
    const capa = capasKMZ.get(String(id))?.capa;
    if (capa?.getBounds().isValid()) mapa.fitBounds(capa.getBounds(), { padding: [30, 30] });
}

async function cargarKMZ() {
    const lista = await api("/api/kmz");
    lista.filter(k => !capasKMZ.has(String(k.id)))
        .forEach(k => dibujarKMZ(k.id, k.nombre, k.geojson));
    listarKMZ();
}

async function subirKMZ(archivo) {
    let zip, kmz = archivo;
    if (/\.kml$/i.test(archivo.name)) {
        zip = new JSZip().file("doc.kml", await archivo.text());
        kmz = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
    } else {
        zip = await JSZip.loadAsync(archivo);
    }
    const features = [];
    for (const f of zip.file(/\.kml$/i)) {
        const xml = new DOMParser().parseFromString(await f.async("text"), "text/xml");
        features.push(...toGeoJSON.kml(xml).features.filter(x => x.geometry));
    }
    if (!features.length) throw new Error("El archivo no contiene puntos, líneas ni polígonos.");

    const geojson = { type: "FeatureCollection", features };
    const form = new FormData();
    form.append("archivo", kmz, archivo.name.replace(/\.kml$/i, ".kmz"));
    form.append("nombre", archivo.name);
    form.append("geojson", JSON.stringify(geojson));

    const { id } = await api("/api/kmz", { method: "POST", body: form });
    dibujarKMZ(id, archivo.name, geojson);
    listarKMZ();
    firma = "";
    await actualizar();
    enfocar(id);
}

/* ---------- Inicio ---------- */
async function actualizar() {
    if (cargando) return;
    cargando = true;
    try {
        await cargarQuejas();
        $("estadoMapa").textContent = "Actualizado: " + new Date().toLocaleTimeString("es-MX");
    } catch (e) {
        console.error(e);
        $("estadoMapa").textContent = "No se pudo actualizar: " + e.message;
    }
    cargando = false;
}

document.addEventListener("DOMContentLoaded", async () => {
    mapa = L.map("mapa", { preferCanvas: true }).setView([18.75, -99.05], 9);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(mapa);
    capaTotales = L.layerGroup();
    for (const [clave, c] of Object.entries(COPES)) {
        grupos[clave] = L.markerClusterGroup({
            maxClusterRadius: 50, showCoverageOnHover: false,
            iconCreateFunction: g => burbuja(g.getChildCount(), c.color, 40)
        });
    }
    mapa.on("zoomend", alternarNivel);
    alternarNivel();

    const clic = (id, fn) => $(id).addEventListener("click", fn);
    clic("btnCopes", () => { $("panelKMZ").classList.add("oculto"); $("panelCopes").classList.toggle("oculto"); });
    clic("btnListaKMZ", () => { $("panelCopes").classList.add("oculto"); $("panelKMZ").classList.toggle("oculto"); });
    clic("cerrarCopes", () => $("panelCopes").classList.add("oculto"));
    clic("cerrarKMZ", () => $("panelKMZ").classList.add("oculto"));
    clic("listaCopes", e => e.target.dataset.cope && verCope(e.target.dataset.cope));
    clic("listaKMZ", e => {
        const { id, ver } = e.target.dataset;
        if (ver) enfocar(ver);
        if (id) e.target.checked ? capasKMZ.get(id).capa.addTo(mapa) : mapa.removeLayer(capasKMZ.get(id).capa);
    });
    clic("btnAgregarKMZ", () => $("archivoKMZ").click());
    $("archivoKMZ").addEventListener("change", async e => {
        const archivo = e.target.files[0];
        if (!archivo) return;
        try { await subirKMZ(archivo); }
        catch (err) { alert("No se pudo subir: " + err.message); }
        e.target.value = "";
    });
    clic("btnActualizarMapa", actualizar);
    clic("btnBuscar", buscar);
    $("buscar").addEventListener("input", () => {
        clearTimeout(espera);
        espera = setTimeout(buscar, 250);
    });
    $("buscar").addEventListener("focus", buscar);
    $("buscar").addEventListener("keydown", e => {
        if (e.key === "Escape") $("resultadosBusqueda").classList.add("oculto");
        if (e.key !== "Enter") return;
        clearTimeout(espera);
        buscar();
        document.querySelector("#listaResultadosBusqueda [data-i]")?.click();
    });
    clic("filtrosBusqueda", e => {
        const b = e.target.closest("[data-clase]");
        if (b) { filtro = b.dataset.clase; buscar(); }
    });
    document.addEventListener("pointerdown", e => {
        if (!e.target.closest(".buscador-mapa")) $("resultadosBusqueda").classList.add("oculto");
    });
    clic("limpiarBusqueda", () => { $("buscar").value = ""; buscar(); });
    clic("listaResultadosBusqueda", e => {
        const b = e.target.closest("[data-i]");
        if (b) irAQueja(quejas[b.dataset.i]);
    });

    const menu = oculto => {
        $("panelMenu").classList.toggle("oculto", oculto);
        $("btnMostrarMenu").classList.toggle("visible", oculto);
        setTimeout(() => mapa.invalidateSize(), 350);
    };
    clic("btnOcultarMenu", () => menu(true));
    clic("btnMostrarMenu", () => menu(false));
    clic("logoUsuario", () => $("menuUsuario").classList.toggle("visible"));
    clic("btnCerrarSesionPortal", async () => {
        await fetch("/api/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
        localStorage.removeItem("usuarioActivo");
        location.href = "login.html";
    });
    try {
        const u = JSON.parse(localStorage.getItem("usuarioActivo")) || {};
        if (u.nombre) $("nombreUsuarioPortal").textContent = u.nombre;
        if (u.rol) $("rolUsuarioPortal").textContent = u.rol;
    } catch {}

    await cargarKMZ().catch(e => console.error("KMZ:", e));   // primero la base
    await actualizar();
    listarKMZ();
    setInterval(() => document.hidden || actualizar(), 30000);
});
