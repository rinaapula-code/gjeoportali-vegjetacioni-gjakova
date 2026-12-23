
// =============================================
// GJEOPORTALI I VEGJETACIONIT - GJAKOVE
// Autore: Rina Shllaku
// =============================================

const $ = id => document.getElementById(id);

// I njejti prag responsive si ne CSS.
const mobileLayout = window.matchMedia("(max-width: 700px), (orientation: landscape) and (max-height: 500px) and (max-width: 1000px)");
const defaultStudyExtent = [2244765.1220, 5198423.2956, 2294377.3433, 5245278.7933];

const workspace = "vegjetacioni_gjakova";

let wmsURL =
    "http://localhost:8080/geoserver/vegjetacioni_gjakova/wms";

// GitHub Pages: rasterat publikohen si PNG + WLD, pa lidhje lokale.
const publicMode = location.hostname.endsWith(".github.io");

$("endpoint").value = publicMode
    ? new URL("./", location.href).href
    : wmsURL;

if (typeof ol === "undefined") {
    $("connectionStatus").textContent =
        "OpenLayers nuk u ngarkua. Kontrollo internetin.";
    throw new Error("OpenLayers unavailable");
}

// HARTAT BAZE

const osm = new ol.layer.Tile({
    source: new ol.source.XYZ({
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        attributions: "Tiles © Esri and contributors"
    }),
    visible: false
});
const satellite = new ol.layer.Tile({
    source: new ol.source.XYZ({
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        attributions: "Tiles © Esri and contributors"
    }),
    visible: true
});

document.querySelector('input[name="base"][value="sat"]').checked = true;

// SHTRESAT NGA GEOSERVER

const groups = [
    {
        title: "IMAZHET SATELITORE RGB",
        layers: [
            ["Gjakova_2016_RGB_Web", "RGB 2016"],
            ["Gjakova_2018_RGB_Web", "RGB 2018"],
            ["Gjakova_2026_RGB_Web", "RGB 2026"]
        ]
    },
    {
        title: "INDEKSI NDVI",
        layers: [
            ["Gjakova_2016_NDVI", "NDVI 2016"],
            ["Gjakova_2018_NDVI", "NDVI 2018"],
            ["Gjakova_2026_NDVI", "NDVI 2026"]
        ]
    },
    {
        title: "KRAHASIMI I VEGJETACIONIT",
        layers: [
            ["Gjakova_2016vs2018", "2016 - 2018"],
            ["Gjakova_2016vs2026", "2016 - 2026"],
            ["Gjakova_2018vs2026", "2018 - 2026"]
        ]
    }
];

const layers = {};
const checkboxes = {};
const layerRows = [];
const layerSections = [];

const allDefinitions = groups.flatMap(g => g.layers);

const rasterFiles = {
    Gjakova_2016_RGB_Web: "2016-RGB",
    Gjakova_2018_RGB_Web: "2018-RGB",
    Gjakova_2026_RGB_Web: "2026_RGB",
    Gjakova_2016_NDVI: "NDVI_2016",
    Gjakova_2018_NDVI: "NDVI_2018",
    Gjakova_2026_NDVI: "NDVI_2026",
    Gjakova_2016vs2018: "2016vs2018",
    Gjakova_2016vs2026: "2016vs2026",
    Gjakova_2018vs2026: "2018vs2026"
};

const metadataCache = new Map();

// WLD ruan koordinatat e qendres se pikselit te pare.
// Llogariten kufijte reale sipas permasave te secilit PNG.
function worldExtent(worldText, width, height) {
    const values = worldText.trim().split(/\s+/).map(Number);
    if (values.length !== 6 || !values.every(Number.isFinite)) {
        throw new Error("Skedari WLD nuk eshte i vlefshem.");
    }
    const [A, D, B, E, C, F] = values;
    if (A <= 0 || E >= 0 || Math.abs(D) > 1e-9 ||
        Math.abs(B) > 1e-9 || width <= 0 || height <= 0) {
        throw new Error("Gjeoreferencimi nuk mbeshtetet.");
    }
    const west = C - A / 2;
    const north = F - E / 2;
    return [west, north + height * E, west + width * A, north];
}

function loadRasterMetadata(name) {
    if (metadataCache.has(name)) return metadataCache.get(name);
    const base = rasterFiles[name];
    if (!base) return Promise.reject(new Error("Raster i panjohur."));
    const pngURL = "./" + base + ".png";
    const wldURL = "./" + base + ".wld";

    const dimensions = new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve([image.naturalWidth, image.naturalHeight]);
        image.onerror = () => reject(new Error("Nuk u gjet PNG: " + pngURL));
        image.src = pngURL;
    });

    const promise = Promise.all([
        fetch(wldURL).then(response => {
            if (!response.ok) throw new Error("Nuk u gjet WLD: " + wldURL);
            return response.text();
        }),
        dimensions
    ]).then(([worldText, size]) => ({
        url: pngURL,
        extent: worldExtent(worldText, size[0], size[1])
    })).catch(error => {
        metadataCache.delete(name);
        throw error;
    });

    metadataCache.set(name, promise);
    return promise;
}

function attachPublicSource(layer, name) {
    if (layer.getSource() || layer.get("loadingRaster")) return;
    layer.set("loadingRaster", true);
    const base = rasterFiles[name];
    $("connectionStatus").textContent = "Duke ngarkuar " + base + "...";

    loadRasterMetadata(name).then(meta => {
        const source = new ol.source.ImageStatic({
            url: meta.url,
            projection: "EPSG:3857",
            imageExtent: meta.extent,
            interpolate: name.includes("RGB")
        });
        source.on("imageloadend", () => {
            if (layer.getVisible()) {
                $("connectionStatus").textContent = "GitHub Pages: " + base + " u ngarkua.";
            }
        });
        source.on("imageloaderror", () => {
            metadataCache.delete(name);
            layer.setSource(null);
            $("connectionStatus").textContent = "Gabim gjatë ngarkimit: " + base + ".png";
        });
        layer.setSource(source);
    }).catch(error => {
        console.error(name, error);
        $("connectionStatus").textContent =
            "Nuk u ngarkua " + base + ". Kontrollo PNG dhe WLD në GitHub.";
    }).finally(() => {
        layer.set("loadingRaster", false);
    });
}

// Burimi WMS mbetet per perdorim lokal me GeoServer.
function createSource(name) {
    const source = new ol.source.ImageWMS({
        url: wmsURL,
        params: {
            LAYERS: workspace + ":" + name,
            FORMAT: "image/png",
            TRANSPARENT: true
        },
        serverType: "geoserver",
        ratio: 1
    });

    source.on("imageloadstart", function () {
        $("connectionStatus").textContent =
            "Duke ngarkuar shtresën...";
    });

    source.on("imageloadend", function () {
        $("connectionStatus").textContent =
            "GeoServer: harta u ngarkua.";
    });

    source.on("imageloaderror", function () {
        $("connectionStatus").textContent =
            "Gabim gjatë ngarkimit. Kontrollo GeoServer.";
    });

    return source;
}

function createLayer(name, options = {}) {
    const layer = new ol.layer.Image({
        source: publicMode ? null : createSource(name),
        visible: name === "Gjakova_2016_NDVI",
        opacity: 0.85,
        ...options
    });
    if (publicMode) {
        layer.on("change:visible", () => {
            if (layer.getVisible()) attachPublicSource(layer, name);
        });
        if (layer.getVisible()) attachPublicSource(layer, name);
    }
    return layer;
}

allDefinitions.forEach(function ([name, title]) {
    layers[name] = createLayer(name);
});

// SHTRESA PER MATJE

const measurementSource = new ol.source.Vector();

const measurementLayer = new ol.layer.Vector({
    source: measurementSource,
    zIndex: 100,
    style: new ol.style.Style({
        stroke: new ol.style.Stroke({
            color: "#ffff00",
            width: 3
        }),
        fill: new ol.style.Fill({
            color: "rgba(255,255,0,0.25)"
        }),
        image: new ol.style.Circle({
            radius: 5,
            fill: new ol.style.Fill({
                color: "#ffff00"
            })
        })
    })
});

// HARTA KRYESORE

const map = new ol.Map({
    target: "map",
    layers: [
        osm,
        satellite,
        ...Object.values(layers),
        measurementLayer
    ],
    view: new ol.View({
        center: ol.proj.fromLonLat([20.43, 42.40]),
        zoom: 10.5,
        minZoom: 5,
        maxZoom: 20
    })
});

map.addControl(new ol.control.ScaleLine({
    units: "metric"
}));

// PANELI I SHTRESAVE

groups.forEach(function (group) {

    const section = document.createElement("section");

    const heading = document.createElement("h2");
    heading.textContent = group.title;
    const entries = [];
    layerSections.push({ section, entries });

    section.appendChild(heading);

    group.layers.forEach(function ([name, title]) {

        const label = document.createElement("label");
        label.className = "choice";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = layers[name].getVisible();

        checkboxes[name] = checkbox;

        checkbox.addEventListener("change", function () {

            if (swipeActive) {
                stopSwipe();
            }

            layers[name].setVisible(checkbox.checked);
            updateLegend();
        });

        label.appendChild(checkbox);
        label.appendChild(document.createTextNode(title));

        const entry = { label, name, title, group: group.title };
        layerRows.push(entry);
        entries.push(entry);
        section.appendChild(label);
    });

    $("layerList").appendChild(section);
});

// KERKIMI DHE FILTRIMI I SHTRESAVE + KERKIMI ME KOORDINATA

const searchSection = document.createElement("section");
const searchHeading = document.createElement("h2");
searchHeading.textContent = "KËRKIMI";
searchSection.appendChild(searchHeading);

function addSearchLabel(text, id) {
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = text;
    Object.assign(label.style, { display: "block", fontSize: "13px", margin: "10px 0 5px" });
    searchSection.appendChild(label);
}

function addSearchInput(id, placeholder) {
    const input = document.createElement("input");
    input.id = id;
    input.type = "search";
    input.placeholder = placeholder;
    Object.assign(input.style, {
        width: "100%", boxSizing: "border-box", padding: "9px",
        border: "1px solid #b9c8bd", borderRadius: "5px", fontSize: "14px"
    });
    searchSection.appendChild(input);
    return input;
}

addSearchLabel("Filtro shtresat", "layerSearch");
const layerSearch = addSearchInput("layerSearch", "p.sh. NDVI 2018");
const filterStatus = document.createElement("div");
filterStatus.setAttribute("aria-live", "polite");
Object.assign(filterStatus.style, { fontSize: "12px", marginTop: "5px" });
searchSection.appendChild(filterStatus);

function normalizeSearch(text) {
    return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function filterLayers(value) {
    const terms = normalizeSearch(value).trim().split(/\s+/).filter(Boolean);
    let count = 0;
    layerRows.forEach(entry => {
        const haystack = normalizeSearch(entry.title + " " + entry.name + " " + entry.group);
        const match = terms.every(term => haystack.includes(term));
        entry.label.style.display = match ? "" : "none";
        entry.matches = match;
        if (match) count++;
    });
    layerSections.forEach(({section, entries}) => {
        section.style.display = entries.some(entry => entry.matches) ? "" : "none";
    });
    filterStatus.textContent = terms.length ? count + " nga 9 shtresa" : "9 shtresa";
}

layerSearch.addEventListener("input", () => filterLayers(layerSearch.value));
filterLayers("");

addSearchLabel("Koordinatat (Lon, Lat – WGS 84)", "coordinateSearch");
const coordinateSearch = addSearchInput("coordinateSearch", "20.43, 42.40");
const coordinateButton = document.createElement("button");
coordinateButton.type = "button";
coordinateButton.textContent = "Gjej në hartë";
Object.assign(coordinateButton.style, {
    width: "100%", padding: "8px", marginTop: "7px",
    color: "#fff", background: "#174b34", border: "0", borderRadius: "5px", cursor: "pointer"
});
searchSection.appendChild(coordinateButton);

function findCoordinates() {
    const match = coordinateSearch.value.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)$/);
    if (!match) {
        showResult("Kërkimi", "Shkruaj koordinatat si Lon, Lat, p.sh. 20.43, 42.40.");
        return;
    }
    const lon = Number(match[1]);
    const lat = Number(match[2]);
    if (Math.abs(lon) > 180 || Math.abs(lat) > 85.05112878) {
        showResult("Kërkimi", "Koordinatat janë jashtë kufijve të hartës.");
        return;
    }
    map.getView().animate({
        center: ol.proj.fromLonLat([lon, lat]),
        zoom: 14,
        duration: 500
    });
    $("coords").textContent = "Lon: " + lon.toFixed(5) + "° | Lat: " + lat.toFixed(5) + "°";
    showResult("Kërkimi sipas koordinatave", $("coords").textContent);
    if (mobileLayout.matches) {
        $("sidebar").hidden = true;
        setTimeout(() => map.updateSize(), 100);
    }
}
coordinateButton.onclick = findCoordinates;
coordinateSearch.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        findCoordinates();
    }
});

$("layerList").before(searchSection);

// NDRYSHIMI I HARTES BAZE

document.querySelectorAll("input[name='base']")
    .forEach(function (radio) {

        radio.addEventListener("change", function () {

            osm.setVisible(this.value === "osm");

            satellite.setVisible(this.value === "sat");
        });
    });

// LEGJENDAT E RASTEREVE
const ndviLegend = [
    ["#d7191c", "Pa vegjetacion / ujëra"],
    ["#fdae61", "Vegjetacion shumë i ulët"],
    ["#ffffbf", "Vegjetacion i ulët"],
    ["#abdda4", "Vegjetacion mesatar"],
    ["#2b83ba", "Vegjetacion i dendur"]
];
const comparisonLegend = [
    ["#30beee", "Pa vegjetacion / ujëra – Pa ndryshim"],
    ["#dc1010", "Pa vegjetacion → Shumë i ulët"],
    ["#33e633", "Pa vegjetacion → I ulët"],
    ["#ca6db3", "Pa vegjetacion → Mesatar"],
    ["#25eded", "Shumë i ulët → Pa vegjetacion"],
    ["#b268cb", "Shumë i ulët – Pa ndryshim"],
    ["#ef9e4d", "Shumë i ulët → I ulët"],
    ["#cece44", "Shumë i ulët → Mesatar"],
    ["#3ccf86", "Shumë i ulët → I dendur"],
    ["#cc2e58", "I ulët → Pa vegjetacion"],
    ["#ef1eef", "I ulët → Shumë i ulët"],
    ["#82b6eb", "I ulët – Pa ndryshim"],
    ["#de4613", "I ulët → Mesatar"],
    ["#d478a6", "I ulët → I dendur"],
    ["#73cdb6", "Mesatar → Pa vegjetacion"],
    ["#9147dc", "Mesatar → Shumë i ulët"],
    ["#bfea3f", "Mesatar → I ulët"],
    ["#e1c46e", "Mesatar – Pa ndryshim"],
    ["#768dd3", "Mesatar → I dendur"],
    ["#2121e0", "I dendur → Pa vegjetacion"],
    ["#aaef64", "I dendur → Shumë i ulët"],
    ["#7c62c9", "I dendur → I ulët"],
    ["#3dc960", "I dendur → Mesatar"],
    ["#66ca45", "I dendur – Pa ndryshim"]
];
function updateLegend() {
    const container = $("legends");
    container.replaceChildren();
    let activeLayers = allDefinitions.filter(([name]) => layers[name].getVisible());
    if (swipeActive) {
        activeLayers = allDefinitions.filter(([name]) =>
            name === $("leftLayer").value || name === $("rightLayer").value);
    }
    if (!activeLayers.length) {
        container.textContent = "Nuk ka shtresë aktive.";
        return;
    }
    activeLayers.forEach(([name, title]) => {
        const heading = document.createElement("h3");
        heading.textContent = title;
        Object.assign(heading.style, {fontSize:"13px", color:"#174b34", margin:"12px 0 8px", paddingBottom:"6px", borderBottom:"1px solid #dce5dd"});
        container.appendChild(heading);
        const rgbLegend = [
            ["#ff0000", "Red - B04"],
            ["#00aa00", "Green - B03"],
            ["#0000ff", "Blue - B02"]
        ];
        const legend = name.includes("RGB") ? rgbLegend :
            name.includes("vs") ? comparisonLegend : ndviLegend;
        legend.forEach(([color, label]) => {
            const row = document.createElement("div");
            Object.assign(row.style, {display:"flex", alignItems:"center", gap:"9px", marginBottom:"7px", fontSize:"11px", lineHeight:"1.4"});
            const symbol = document.createElement("span");
            Object.assign(symbol.style, {display:"inline-block", width:"24px", height:"17px", flexShrink:"0", backgroundColor:color, border:"1px solid rgba(0,0,0,.15)"});
            const text = document.createElement("span");
            text.textContent = label;
            row.append(symbol, text);
            container.appendChild(row);
        });
    });
}

// TRANSPARENCA

$("opacity").addEventListener("input", function () {

    const opacity = Number(this.value) / 100;

    $("opacityLabel").textContent = this.value + "%";

    Object.values(layers).forEach(function (layer) {
        layer.setOpacity(opacity);
    });

    swipeLayers.forEach(function (layer) {
        layer.setOpacity(opacity);
    });
});

// PAMJA FILLESTARE

function fitMobileStudyArea(duration = 0) {
    map.updateSize();
    const size = map.getSize();
    if (size && size[0] > 64 && size[1] > 80) {
        map.getView().fit(defaultStudyExtent, {
            size: size,
            padding: [24, 24, 36, 24],
            maxZoom: 12,
            duration: duration
        });
    }
}

$("home").onclick = function () {
    if (mobileLayout.matches) {
        $("sidebar").hidden = true;
        fitMobileStudyArea(500);
        return;
    }
    map.getView().animate({
        center: ol.proj.fromLonLat([20.43, 42.40]),
        zoom: 10.5,
        duration: 500
    });
};

// KOORDINATAT

map.on("pointermove", function (event) {

    const coordinates = ol.proj.toLonLat(event.coordinate);

    $("coords").textContent =
        "Lon: " + coordinates[0].toFixed(5) +
        "° | Lat: " + coordinates[1].toFixed(5) + "°";
});

// PANELI MAJTAS

$("togglePanel").onclick = function () {

    $("sidebar").hidden = !$("sidebar").hidden;

    setTimeout(function () {
        map.updateSize();
    }, 100);
};

if (mobileLayout.matches) {
    $("sidebar").hidden = true;
    requestAnimationFrame(() => fitMobileStudyArea());
}

mobileLayout.addEventListener("change", (event) => {
    $("sidebar").hidden = event.matches;
    requestAnimationFrame(() => {
        map.updateSize();
        if (event.matches) fitMobileStudyArea();
    });
});

window.addEventListener("resize", () => map.updateSize());

if (typeof ResizeObserver !== "undefined") {
    const mapSizeObserver = new ResizeObserver(() => map.updateSize());
    mapSizeObserver.observe($("mapArea"));
}

// PANELI I REZULTATEVE

function showResult(title, text) {

    $("resultTitle").textContent = title;
    $("resultText").textContent = text;
    $("result").hidden = false;
}

$("closeResult").onclick = function () {
    $("result").hidden = true;
};

// FUNKSIONET E HARTES

let identifyRequest = 0;
let currentTool = null;
let draw = null;

function activateTool(tool) {

    if (draw) {
        map.removeInteraction(draw);
        draw = null;
    }

    currentTool = tool;
    identifyRequest++;
    if (tool && mobileLayout.matches) {
        $("sidebar").hidden = true;
        map.updateSize();
    }

    ["identify", "distance", "area"].forEach(function (id) {
        $(id).classList.toggle("active", id === tool);
    });

    $("mapHint").textContent =
        tool === "identify" ? "Kliko mbi hartë për identifikim." :
        tool === "distance" ? "Vizato vijën. Klik i dyfishtë për përfundim." :
        tool === "area" ? "Vizato poligonin. Klik i dyfishtë për përfundim." :
        "Zgjidh një vegël ose navigo në hartë.";
}

// Leximi i ngjyres origjinale te PNG-se, jo i vleres numerike te NDVI.
function rasterPixel(meta, coordinate, image) {
    const [west, south, east, north] = meta.extent;
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const col = Math.floor((coordinate[0] - west) * width / (east - west));
    const row = Math.floor((north - coordinate[1]) * height / (north - south));
    if (col < 0 || row < 0 || col >= width || row >= height) return null;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, col, row, 1, 1, 0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data];
}

async function identifyPublicRaster(name, coordinate) {
    const meta = await loadRasterMetadata(name);
    const image = new Image();
    await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = meta.url;
    });
    const pixel = rasterPixel(meta, coordinate, image);
    if (!pixel || pixel[3] === 0) return "Jashtë mbulimit të rasterit ose pa të dhëna.";
    const [r, g, b] = pixel;
    const hex = "#" + [r,g,b].map(value => value.toString(16).padStart(2,"0")).join("");
    if (name.includes("RGB")) return "Ngjyra e imazhit RGB: " + r + ", " + g + ", " + b + ".";
    const legend = name.includes("vs") ? comparisonLegend : ndviLegend;
    const category = legend.find(([color]) => color.toLowerCase() === hex);
    return category
        ? "Klasa e paraqitur: " + category[1] + "."
        : "Ngjyra e pikselit: " + hex + ". Nuk përputhet saktësisht me një ngjyrë të legjendës.";
}

// IDENTIFIKIMI I VLERAVE NDVI

$("identify").onclick = function () {

    activateTool(
        currentTool === "identify" ? null : "identify"
    );
};

map.on("singleclick", async function (event) {

    if (currentTool !== "identify") return;
    const requestId = ++identifyRequest;

    let selected = Object.keys(layers).filter(
        name => layers[name].getVisible()
    ).pop();

    if (swipeActive) {
        selected =
            event.pixel[0] <
            map.getSize()[0] * Number($("swipe").value) / 100
            ? $("leftLayer").value
            : $("rightLayer").value;
    }

    if (!selected) {
        showResult("Identifikimi", "Aktivizo një shtresë.");
        return;
    }

    if (publicMode) {
        const [lon, lat] = ol.proj.toLonLat(event.coordinate);
        const title = allDefinitions.find(([name]) => name === selected)?.[1] || selected;
        const coords = "Lon: " + lon.toFixed(5) + "° | Lat: " + lat.toFixed(5) + "°. ";
        showResult("Identifikimi – " + title, coords + "Duke lexuar pikselin...");
        try {
            const info = await identifyPublicRaster(selected, event.coordinate);
            if (requestId !== identifyRequest || currentTool !== "identify") return;
            showResult("Identifikimi – " + title, coords + info +
                " PNG i renderuar; jo vlera origjinale numerike e rasterit.");
        } catch (error) {
            if (requestId !== identifyRequest || currentTool !== "identify") return;
            showResult("Identifikimi – " + title, coords +
                "Ngjyra nuk mund të lexohej. Vlerat origjinale kërkojnë GeoServer.");
        }
        return;
    }

    const selectedSource = layers[selected].getSource();
    if (!selectedSource || typeof selectedSource.getFeatureInfoUrl !== "function") {
        showResult("Identifikimi", "Burimi i shtresës nuk është i disponueshëm.");
        return;
    }

    const url = selectedSource
        .getFeatureInfoUrl(
            event.coordinate,
            map.getView().getResolution(),
            map.getView().getProjection(),
            {
                INFO_FORMAT: "text/plain",
                FEATURE_COUNT: 5
            }
        );

    if (!url) return;

    showResult("Identifikimi", "Duke kërkuar vlerën...");

    try {

        const response = await fetch(url);

        if (!response.ok) throw new Error();

        const text = await response.text();

        showResult(selected, text);

    } catch {

        showResult(
            "Identifikimi",
            "Përgjigjja WMS nuk mund të lexohet direkt."
        );

        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = "Hap rezultatin në GeoServer";

        $("resultText").appendChild(
            document.createElement("br")
        );

        $("resultText").appendChild(link);
    }
});

// MATJA E DISTANCES

$("distance").onclick = function () {

    if (currentTool === "distance") {
        activateTool(null);
        return;
    }

    activateTool("distance");

    draw = new ol.interaction.Draw({
        source: measurementSource,
        type: "LineString"
    });

    map.addInteraction(draw);

    draw.on("drawend", function (event) {

        const length = ol.sphere.getLength(
            event.feature.getGeometry()
        );

        const value = length >= 1000
            ? (length / 1000).toFixed(2) + " km"
            : length.toFixed(2) + " m";

        showResult("Distanca", value);
    });
};

// MATJA E SIPERFAQES

$("area").onclick = function () {

    if (currentTool === "area") {
        activateTool(null);
        return;
    }

    activateTool("area");

    draw = new ol.interaction.Draw({
        source: measurementSource,
        type: "Polygon"
    });

    map.addInteraction(draw);

    draw.on("drawend", function (event) {

        const area = ol.sphere.getArea(
            event.feature.getGeometry()
        );

        const value = area >= 1000000
            ? (area / 1000000).toFixed(2) + " km²"
            : area.toFixed(2) + " m²";

        showResult("Sipërfaqja", value);
    });
};

// KRAHASIMI INTERAKTIV - SWIPE

let swipeActive = false;
let swipeLayers = [];

allDefinitions.forEach(function ([name, title]) {

    if (name.includes("vs")) return;

    ["leftLayer", "rightLayer"].forEach(function (id) {

        const option = document.createElement("option");

        option.value = name;
        option.textContent = title;

        $(id).appendChild(option);
    });
});

$("leftLayer").value = "Gjakova_2016_NDVI";
$("rightLayer").value = "Gjakova_2026_NDVI";

function buildSwipe() {

    if (!swipeActive) return;

    swipeLayers.forEach(layer => map.removeLayer(layer));

    swipeLayers = [];

    [
        $("leftLayer").value,
        $("rightLayer").value
    ].forEach(function (name, index) {

        const layer = createLayer(name, {
            visible: true,
            opacity: Number($("opacity").value) / 100,
            zIndex: 10 + index
        });

        layer.on("prerender", function (event) {

            const context = event.context;
            const size = map.getSize();

            const split = size[0] *
                Number($("swipe").value) / 100;

            const points = index === 0
                ? [[0, 0], [split, 0],
                   [split, size[1]], [0, size[1]]]
                : [[split, 0], [size[0], 0],
                   [size[0], size[1]], [split, size[1]]];

            const pixels = points.map(
                point => ol.render.getRenderPixel(event, point)
            );

            context.save();
            context.beginPath();

            pixels.forEach(function (point, i) {

                if (i === 0) {
                    context.moveTo(point[0], point[1]);
                } else {
                    context.lineTo(point[0], point[1]);
                }
            });

            context.closePath();
            context.clip();
        });

        layer.on("postrender", function (event) {
            event.context.restore();
        });

        swipeLayers.push(layer);
        map.addLayer(layer);
    });

    updateSwipe();
    updateLegend();
}

function updateSwipe() {

    $("swipeLine").style.left =
        $("swipe").value + "%";

    map.render();
}

function stopSwipe() {

    swipeActive = false;

    swipeLayers.forEach(layer => map.removeLayer(layer));

    swipeLayers = [];

    Object.keys(layers).forEach(function (name) {

        layers[name].setVisible(
            checkboxes[name].checked
        );
    });

    $("swipePanel").hidden = true;
    $("swipeLine").hidden = true;
    $("compare").classList.remove("active");

    updateLegend();
}

$("compare").onclick = function () {

    if (swipeActive) {
        stopSwipe();
        return;
    }

    swipeActive = true;

    Object.values(layers).forEach(
        layer => layer.setVisible(false)
    );

    $("swipePanel").hidden = false;
    $("swipeLine").hidden = false;
    $("compare").classList.add("active");

    if (mobileLayout.matches) {
        $("sidebar").hidden = true;
        map.updateSize();
    }

    buildSwipe();
};

$("closeSwipe").onclick = stopSwipe;
$("leftLayer").onchange = buildSwipe;
$("rightLayer").onchange = buildSwipe;
$("swipe").oninput = updateSwipe;

// PASTRIMI

$("clear").onclick = function () {

    measurementSource.clear();

    $("result").hidden = true;

    activateTool(null);

    if (swipeActive) {
        stopSwipe();
    }
};

// PRINTIMI

$("print").onclick = function () {
    window.print();
};

// LIDHJA ME GEOSERVER

if (publicMode) {
    $("endpoint").readOnly = true;
    $("connect").disabled = true;
    $("connect").title = "Versioni publik përdor PNG dhe WLD, pa GeoServer lokal.";
    $("connectionStatus").textContent =
        "Versioni publik – rasterat nga GitHub Pages.";
}

$("connect").onclick = function () {

    if (publicMode) return;

    try {

        const address = new URL($("endpoint").value.trim());

        if (!["http:", "https:"].includes(address.protocol)) {
            throw new Error();
        }

        if (swipeActive) stopSwipe();

        wmsURL = address.href;

        Object.keys(layers).forEach(function (name) {

            layers[name].setSource(
                createSource(name)
            );
        });

        updateLegend();

        $("connectionStatus").textContent =
            "Adresa WMS u përditësua.";

    } catch {

        $("connectionStatus").textContent =
            "Adresa e GeoServer nuk është e vlefshme.";
    }
};

// STARTIMI I GJEOPORTALIT

updateLegend();
