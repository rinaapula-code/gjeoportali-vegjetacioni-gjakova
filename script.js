
// =============================================
// GJEOPORTALI I VEGJETACIONIT - GJAKOVE
// Autore: Rina Shllaku
// =============================================

const $ = id => document.getElementById(id);

const workspace = "vegjetacioni_gjakova";

let wmsURL =
    "http://localhost:8080/geoserver/vegjetacioni_gjakova/wms";

$("endpoint").value = wmsURL;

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

const allDefinitions = groups.flatMap(g => g.layers);

function createSource(name) {

    if (location.hostname === "rinaapula-code.github.io" &&
        name === "Gjakova_2016_NDVI") {

        return new ol.source.ImageStatic({
            url: "./NDVI_2016.png",
            projection: "EPSG:3857",
            imageExtent: [
                2244765.1220,
                5198423.2956,
                2294377.3433,
                5245278.7933
            ],
            interpolate: false
        });
    }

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

function createLayer(name) {
    return new ol.layer.Image({
        source: createSource(name),
        visible: name === "Gjakova_2016_NDVI",
        opacity: 0.85
    });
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

        section.appendChild(label);
    });

    $("layerList").appendChild(section);
});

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

$("home").onclick = function () {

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

if (window.innerWidth <= 700) {
    $("sidebar").hidden = true;
    map.updateSize();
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

let currentTool = null;
let draw = null;

function activateTool(tool) {

    if (draw) {
        map.removeInteraction(draw);
        draw = null;
    }

    currentTool = tool;

    ["identify", "distance", "area"].forEach(function (id) {
        $(id).classList.toggle("active", id === tool);
    });

    $("mapHint").textContent =
        tool === "identify" ? "Kliko mbi hartë për identifikim." :
        tool === "distance" ? "Vizato vijën. Klik i dyfishtë për përfundim." :
        tool === "area" ? "Vizato poligonin. Klik i dyfishtë për përfundim." :
        "Zgjidh një vegël ose navigo në hartë.";
}

// IDENTIFIKIMI I VLERAVE NDVI

$("identify").onclick = function () {

    activateTool(
        currentTool === "identify" ? null : "identify"
    );
};

map.on("singleclick", async function (event) {

    if (currentTool !== "identify") return;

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

    if (typeof layers[selected].getSource().getFeatureInfoUrl !== "function") {

        showResult(
            "Identifikimi",
            "Kjo shtresë është publikuar si imazh PNG."
        );

        return;
    }

    const url = layers[selected].getSource()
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

        const layer = new ol.layer.Image({
            source: createSource(name),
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

    if (window.innerWidth <= 700) {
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

$("connect").onclick = function () {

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
