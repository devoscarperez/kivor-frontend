/* Ruta Cultívate — lógica de la tarjeta virtual (fase local, sin QR real, sin Google Sheets) */

(function () {
  "use strict";

  var DB_NAME = "kivor-cultivate";
  var DB_VERSION = 1;
  var STORE = "tarjeta";
  var RECORD_KEY = "actual";
  var TOTAL_ESTACIONES = 15;
  var ESTACIONES_PREMIO = [3, 6, 9, 12, 15];
  var AUTH_CODE_CREACION = "2964";

  // Posición (%) de cada estación sobre el arte del dorso (1100x1793, diciembre 2026),
  // extraída por detección de color de cada círculo y verificada visualmente contra el número impreso.
  var STATIONS = [
    { numero: 1, x: 13.6, y: 10.3, premio: false },
    { numero: 2, x: 22.7, y: 25.1, premio: false },
    { numero: 3, x: 44.1, y: 17.3, premio: true },
    { numero: 4, x: 66.5, y: 26.1, premio: false },
    { numero: 5, x: 83.5, y: 15.3, premio: false },
    { numero: 6, x: 13.4, y: 47.0, premio: true },
    { numero: 7, x: 33.4, y: 58.9, premio: false },
    { numero: 8, x: 44.6, y: 42.6, premio: false },
    { numero: 9, x: 66.6, y: 49.1, premio: true },
    { numero: 10, x: 87.8, y: 45.7, premio: false },
    { numero: 11, x: 11.4, y: 87.4, premio: false },
    { numero: 12, x: 29.9, y: 77.9, premio: true },
    { numero: 13, x: 49.7, y: 89.9, premio: false },
    { numero: 14, x: 63.1, y: 75.5, premio: false },
    { numero: 15, x: 89.4, y: 73.4, premio: true }
  ];

  // Racimos decorativos flotantes: calcados del arte del dorso de noviembre 2026.
  // El arte de diciembre 2026 ya trae sus propias enredaderas dibujadas directamente
  // en dorso.png, con otro estilo, así que esta capa queda vacía para no duplicar
  // decoración ni mezclar dos estilos de hoja distintos sobre la misma tarjeta.
  var HOJAS = [];

  // Las 3 formas originales del arte, una por una y sin repetir; al llegar
  // a la tercera se vuelve a empezar en el mismo orden (idx % 3).
  var FORMAS = ["petalo", "loto", "peonia"];

  // Lista de placeholder — reemplazar por la lista real cuando exista.
  var FRASES = [
    "Floreces a tu propio ritmo, y eso también es avanzar.",
    "Cada pequeño cuidado que te das, te acerca a tu mejor versión.",
    "Mereces el tiempo que te regalas hoy.",
    "Eres el jardín y la jardinera: cultiva con paciencia.",
    "Brillas más cuando te eliges a ti misma.",
    "El autocuidado no es un lujo, es raíz.",
    "Hoy floreciste un poco más.",
    "Tu belleza crece cuando te das espacio para respirar.",
    "Sigue cultivando tu propio esplendor.",
    "Cada visita es un paso más hacia florecer por completo.",
    "Eres digna de todo el cuidado que te das.",
    "Una flor no se apresura, y aun así florece.",
    "Permítete crecer despacio, pero crecer siempre.",
    "Lo que siembras en ti, hoy empieza a florecer.",
    "Gracias por seguir cultivándote para brillar."
  ];

  var FLOWER_COLORS = ["#E7486E", "#EAAF22", "#F2A6C2", "#8FBF6B", "#C98FD1", "#F6D25C"];

  // ---------- IndexedDB ----------

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function getTarjeta(db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, "readonly");
      var req = tx.objectStore(STORE).get(RECORD_KEY);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function saveTarjeta(db, data) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(data, RECORD_KEY);
      tx.oncomplete = function () { resolve(data); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function eliminarTarjetaDb(db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(RECORD_KEY);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  // ---------- Fechas ----------

  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  function hoyISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function mesActual() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1);
  }

  function timestampActual() {
    var d = new Date();
    return hoyISO() + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  function sumarUnAnio(mesISO) {
    var partes = mesISO.split("-");
    var anio = parseInt(partes[0], 10) + 1;
    return anio + "-" + partes[1];
  }

  function formatoMesAnio(mesISO) {
    var partes = mesISO.split("-");
    return partes[1] + "/" + partes[0];
  }

  // ---------- Modelo ----------

  function tarjetaNueva(alias, celular) {
    var inicioCompleto = hoyISO();
    var inicioMes = inicioCompleto.slice(0, 7);
    return {
      alias: alias || "",
      celular: celular || "",
      fechaInicioCompleta: inicioCompleto,
      fechaInicioMes: inicioMes,
      fechaCreacionTimestamp: timestampActual(),
      fechaTerminoMes: sumarUnAnio(inicioMes),
      estaciones: new Array(TOTAL_ESTACIONES).fill(null),
      fraseEntregadaPorEstacion: {},
      frasesUsadas: []
    };
  }

  function estaVigente(tarjeta) {
    return mesActual() <= tarjeta.fechaTerminoMes;
  }

  function rutaCompleta(tarjeta) {
    return tarjeta.estaciones.filter(Boolean).length >= TOTAL_ESTACIONES;
  }

  function siguienteEstacionLibre(tarjeta) {
    for (var i = 0; i < tarjeta.estaciones.length; i++) {
      if (!tarjeta.estaciones[i]) return i;
    }
    return -1;
  }

  function elegirFraseNueva(tarjeta) {
    var disponibles = [];
    for (var i = 0; i < FRASES.length; i++) {
      if (tarjeta.frasesUsadas.indexOf(i) === -1) disponibles.push(i);
    }
    if (disponibles.length === 0) disponibles = FRASES.map(function (_, i) { return i; });
    return disponibles[Math.floor(Math.random() * disponibles.length)];
  }

  // ---------- Render ----------

  var els = {};

  function cacheEls() {
    els.scene = document.getElementById("cvScene");
    els.card = document.getElementById("cvCard");
    els.stickers = document.getElementById("cvStickers");
    els.hojas = document.getElementById("cvHojas");
    els.vencida = document.getElementById("cvVencida");
    els.btnCrear = document.getElementById("btnCrearTarjeta");
    els.btnPremio = document.getElementById("btnAsignarPremio");
    els.btnReset = document.getElementById("btnReiniciar");
    els.festejo = document.getElementById("cvFestejo");
    els.canvas = document.getElementById("cvCanvasFlores");
    els.fraseRegalo = document.getElementById("cvFraseRegalo");
    els.festejoTextoPremio = document.getElementById("cvFestejoTextoPremio");
    els.festejoTextoRuta = document.getElementById("cvFestejoTextoRuta");
    els.festejoRutaSub = document.getElementById("cvFestejoRutaSub");
    els.estadoPlaca = document.getElementById("cvEstadoPlaca");
    els.placaAlias = document.getElementById("cvPlacaAlias");
    els.placaEstado = document.getElementById("cvPlacaEstado");
    els.placaVigencia = document.getElementById("cvPlacaVigencia");
    els.creacion = document.getElementById("cvCreacion");
    els.panelConfirmRecrear = document.getElementById("cvPanelConfirmRecrear");
    els.btnConfirmRecrearSi = document.getElementById("btnConfirmRecrearSi");
    els.btnConfirmRecrearNo = document.getElementById("btnConfirmRecrearNo");
    els.formDatos = document.getElementById("cvFormDatos");
    els.formAuth = document.getElementById("cvFormAuth");
    els.inputAlias = document.getElementById("cvInputAlias");
    els.inputCelular = document.getElementById("cvInputCelular");
    els.inputAuth = document.getElementById("cvInputAuth");
    els.authError = document.getElementById("cvAuthError");
    els.panelInstalar = document.getElementById("cvPanelInstalar");
    els.instalarTexto = document.getElementById("cvInstalarTexto");
    els.btnInstalarIcono = document.getElementById("btnInstalarIcono");
    els.btnInstalarListo = document.getElementById("btnInstalarListo");
    els.btnEliminar = document.getElementById("btnEliminarTarjeta");
    els.btnForzarVencida = document.getElementById("btnForzarVencida");
    els.eliminarOverlay = document.getElementById("cvEliminarOverlay");
    els.formEliminarAuth = document.getElementById("cvFormEliminarAuth");
    els.inputEliminarAuth = document.getElementById("cvInputEliminarAuth");
    els.eliminarAuthError = document.getElementById("cvEliminarAuthError");
    els.btnEliminarCancelar = document.getElementById("btnEliminarCancelar");
    els.metaOverlay = document.getElementById("cvMetaOverlay");
    els.formMetaAuth = document.getElementById("cvFormMetaAuth");
    els.inputMetaAuth = document.getElementById("cvInputMetaAuth");
    els.metaAuthError = document.getElementById("cvMetaAuthError");
    els.btnMetaAuthCancelar = document.getElementById("btnMetaAuthCancelar");
    els.panelMeta = document.getElementById("cvPanelMeta");
    els.metaLista = document.getElementById("cvMetaLista");
    els.btnMetaCerrar = document.getElementById("btnMetaCerrar");
    els.infoBtn = document.getElementById("cvInfoBtn");
    els.infoPopover = document.getElementById("cvInfoPopover");
    els.stickerOverlay = document.getElementById("cvStickerOverlay");
    els.panelStickerSinTarjeta = document.getElementById("cvPanelStickerSinTarjeta");
    els.btnStickerSinTarjetaCerrar = document.getElementById("btnStickerSinTarjetaCerrar");
    els.panelStickerVencida = document.getElementById("cvPanelStickerVencida");
    els.btnStickerVencidaCerrar = document.getElementById("btnStickerVencidaCerrar");
    els.formStickerAuth = document.getElementById("cvFormStickerAuth");
    els.inputStickerAuth = document.getElementById("cvInputStickerAuth");
    els.stickerAuthError = document.getElementById("cvStickerAuthError");
    els.btnStickerCancelar = document.getElementById("btnStickerCancelar");
    els.controles = document.getElementById("cvControles");
    els.adminOverlay = document.getElementById("cvAdminOverlay");
    els.formAdminAuth = document.getElementById("cvFormAdminAuth");
    els.inputAdminAuth = document.getElementById("cvInputAdminAuth");
    els.adminAuthError = document.getElementById("cvAdminAuthError");
    els.btnAdminAuthCancelar = document.getElementById("btnAdminAuthCancelar");
  }

  function renderHojas() {
    els.hojas.innerHTML = "";
    HOJAS.forEach(function (h, i) {
      var div = document.createElement("div");
      div.className = "cv-hoja";
      div.style.left = h.x + "%";
      div.style.top = h.y + "%";
      div.style.width = h.w + "%";
      div.style.animationDelay = (i * 0.8) + "s";
      div.style.animationDuration = (5 + i) + "s";
      var img = document.createElement("img");
      img.src = h.src;
      img.alt = "";
      div.appendChild(img);
      els.hojas.appendChild(div);
    });
  }

  // Pegarle a un sticker ganado: se aleja al tiro en una dirección al azar
  // y vuelve solo a su lugar con un rebote, como un monito porfiado.
  function golpearSticker(anchorEl) {
    if (anchorEl.dataset.golpeando === "1") return;
    anchorEl.dataset.golpeando = "1";

    var angulo = Math.random() * Math.PI * 2;
    var distancia = 75 + Math.random() * 70;
    var dx = Math.cos(angulo) * distancia;
    var dy = Math.sin(angulo) * distancia;
    var giro = Math.random() * 50 - 25;

    anchorEl.style.transition = "transform .2s ease-out";
    anchorEl.style.transform = "translate(-50%, -50%) translate(" + dx + "%, " + dy + "%) rotate(" + giro + "deg)";

    setTimeout(function () {
      anchorEl.style.transition = "transform .7s cubic-bezier(.34, 1.65, .64, 1)";
      anchorEl.style.transform = "translate(-50%, -50%)";
      setTimeout(function () { anchorEl.dataset.golpeando = "0"; }, 700);
    }, 200);
  }

  function renderStickers(tarjeta, nuevoIdx) {
    els.stickers.innerHTML = "";
    tarjeta.estaciones.forEach(function (dato, idx) {
      if (!dato) return;
      var pos = STATIONS[idx];
      var esNuevo = idx === nuevoIdx;

      var anchor = document.createElement("div");
      anchor.className = "cv-sticker" + (pos.premio ? " cv-sticker--premio" : "");

      if (esNuevo) {
        // llega viajando desde el punto más opuesto de la tarjeta
        anchor.style.left = (100 - pos.x) + "%";
        anchor.style.top = (100 - pos.y) + "%";
      } else {
        anchor.style.left = pos.x + "%";
        anchor.style.top = pos.y + "%";
      }

      anchor.addEventListener("click", function (e) {
        e.stopPropagation();
        golpearSticker(anchor);
      });

      var flota = document.createElement("div");
      flota.className = "cv-sticker-float";
      flota.style.animationDelay = (idx % 5 * 0.4) + "s";

      var img = document.createElement("img");
      img.src = "assets/images/cultivate/sticker-" + dato.forma + ".png";
      img.alt = "Sticker estación " + pos.numero;

      flota.appendChild(img);
      anchor.appendChild(flota);
      els.stickers.appendChild(anchor);

      if (esNuevo) {
        anchor.classList.add("cv-sticker--viajando");
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            anchor.style.left = pos.x + "%";
            anchor.style.top = pos.y + "%";
            setTimeout(function () { anchor.classList.remove("cv-sticker--viajando"); }, 950);
          });
        });
      }
    });
  }

  // ---------- DIAGNÓSTICO TEMPORAL — quitar una vez resuelto el bug de
  // la placa en blanco dentro del ícono de pantalla de inicio en iPhone.
  // Muestra datos crudos (no depende del CSS de la placa) y los estilos
  // computados reales de #cvEstadoPlaca, para distinguir un problema de
  // datos de uno de CSS sin necesitar Safari Web Inspector/Mac. ----------
  function actualizarDebugDiagnostico(tarjeta) {
    var panel = document.getElementById("cvDebugPanel");
    if (!panel) {
      panel = document.createElement("pre");
      panel.id = "cvDebugPanel";
      panel.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:999999;" +
        "background:#000;color:#0f0;font:10px/1.4 monospace;padding:6px 8px;" +
        "margin:0;white-space:pre-wrap;word-break:break-all;max-height:40vh;overflow:auto;";
      document.body.appendChild(panel);
    }

    var cs = window.getComputedStyle(els.estadoPlaca);
    var lineas = [
      "DEBUG cvEstadoPlaca",
      "tarjeta: " + (tarjeta ? "SI" : "NO/null"),
      tarjeta ? ("alias=\"" + tarjeta.alias + "\" vigencia=" + tarjeta.fechaTerminoMes) : "",
      "hidden(attr)=" + els.estadoPlaca.hidden,
      "display=" + cs.display + " visibility=" + cs.visibility + " opacity=" + cs.opacity,
      "background=" + cs.backgroundColor + " borderRadius=" + cs.borderRadius,
      "width=" + cs.width + " height=" + cs.height,
      "textContent alias=\"" + els.placaAlias.textContent + "\"",
      "standalone=" + (window.navigator.standalone === true) +
        " display-mode-standalone=" + window.matchMedia("(display-mode: standalone)").matches,
      "cssSheets=" + Array.prototype.map.call(document.styleSheets, function (s) { return s.href; }).join(" | ")
    ];
    panel.textContent = lineas.join("\n");
  }

  function renderEstado(tarjeta, nuevoIdx) {
    if (!tarjeta) {
      els.estadoPlaca.hidden = true;
      els.vencida.hidden = true;
      els.btnCrear.disabled = false; // siempre habilitado: crear con tarjeta existente ahora pregunta primero
      els.btnPremio.disabled = true;
      els.btnReset.disabled = true;
      els.btnEliminar.disabled = true;
      els.btnForzarVencida.disabled = true;
      els.stickers.innerHTML = "";
      actualizarDebugDiagnostico(tarjeta);
      return;
    }

    var ganadas = tarjeta.estaciones.filter(Boolean).length;
    var vigente = estaVigente(tarjeta);

    els.estadoPlaca.hidden = false;
    els.estadoPlaca.classList.toggle("cv-placa--inactiva", !vigente);
    els.placaAlias.textContent = tarjeta.alias || "";
    els.placaEstado.textContent = vigente ? "Tarjeta activa" : "Tarjeta vencida";
    els.placaVigencia.textContent = "Válida hasta " + formatoMesAnio(tarjeta.fechaTerminoMes);

    els.vencida.hidden = vigente;
    els.btnCrear.disabled = false;
    els.btnReset.disabled = false;
    els.btnEliminar.disabled = false;
    els.btnForzarVencida.disabled = false;
    els.btnPremio.disabled = !vigente || ganadas >= TOTAL_ESTACIONES;

    actualizarDebugDiagnostico(tarjeta);
    renderStickers(tarjeta, nuevoIdx);
  }

  // ---------- Festejo: lluvia de flores (Canvas 2D + requestAnimationFrame) ----------

  function dibujarFlor(ctx, x, y, r, color, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    for (var p = 0; p < 5; p++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(r * 0.65, 0, r * 0.65, r * 0.38, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.9;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = "#FFF6E0";
    ctx.globalAlpha = 1;
    ctx.fill();
    ctx.restore();
  }

  function lluviaDeFlores(duracionMs) {
    return new Promise(function (resolve) {
      els.festejo.hidden = false;
      var canvas = els.canvas;
      var ctx = canvas.getContext("2d");
      var dpr = window.devicePixelRatio || 1;

      function resize() {
        canvas.width = canvas.clientWidth * dpr;
        canvas.height = canvas.clientHeight * dpr;
      }
      resize();
      window.addEventListener("resize", resize);

      var particulas = [];
      var inicio = performance.now();
      var ultimoSpawn = 0;

      function spawnTanda() {
        var n = 5 + Math.floor(Math.random() * 3);
        for (var i = 0; i < n; i++) {
          particulas.push({
            x: Math.random() * canvas.width,
            y: -40 * dpr,
            r: (10 + Math.random() * 14) * dpr,
            vy: (40 + Math.random() * 50) * dpr / 1000,
            vx: (Math.random() - 0.5) * 40 * dpr / 1000,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 0.002,
            fase: Math.random() * Math.PI * 2,
            color: FLOWER_COLORS[Math.floor(Math.random() * FLOWER_COLORS.length)],
            nacida: performance.now()
          });
        }
      }

      function loop(t) {
        var transcurrido = t - inicio;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (transcurrido < duracionMs * 0.7 && t - ultimoSpawn > 180) {
          spawnTanda();
          ultimoSpawn = t;
        }

        particulas.forEach(function (p) {
          var dt = 16;
          p.y += p.vy * dt;
          p.x += p.vx * dt + Math.sin((t + p.fase * 1000) / 600) * 0.6 * dpr;
          p.rot += p.vrot * dt;
          var vidaRestante = duracionMs - transcurrido;
          var alpha = vidaRestante < 900 ? Math.max(0, vidaRestante / 900) : 1;
          ctx.globalAlpha = alpha;
          dibujarFlor(ctx, p.x, p.y, p.r, p.color, p.rot);
        });
        ctx.globalAlpha = 1;

        particulas = particulas.filter(function (p) { return p.y < canvas.height + 60 * dpr; });

        if (transcurrido < duracionMs) {
          requestAnimationFrame(loop);
        } else {
          window.removeEventListener("resize", resize);
          els.festejo.hidden = true;
          resolve();
        }
      }
      requestAnimationFrame(loop);
    });
  }

  // ---------- Flip ----------

  function toggleFlip() {
    if (els.card.classList.contains("is-locked")) return;
    els.card.classList.toggle("is-flipped");
    els.infoPopover.hidden = true;
  }

  function lockFlip(lock) {
    els.card.classList.toggle("is-locked", lock);
  }

  // Aviso de ruta completa: se muestra cada vez que abre la app o escanea el QR de
  // sticker con la tarjeta ya completa (15/15) y vigente. Usa la misma lluvia de
  // flores del festejo de premio, pero con su propio mensaje, y bloquea el giro
  // mientras dura para no dejarla "saltarse" el aviso y volver directo a la tarjeta.
  function mostrarFestejoRuta(subTexto) {
    els.festejoTextoPremio.hidden = true;
    els.festejoRutaSub.textContent = subTexto;
    els.festejoTextoRuta.hidden = false;
  }

  function ocultarFestejoRuta() {
    els.festejoTextoRuta.hidden = true;
    els.festejoTextoPremio.hidden = false;
  }

  function celebrarRutaCompleta() {
    mostrarFestejoRuta("Completaste tu tarjeta 😍");
    lockFlip(true);
    lluviaDeFlores(5000).then(function () {
      ocultarFestejoRuta();
      lockFlip(false);
      renderEstado(tarjetaActual);
    });
  }

  // ---------- Acciones ----------

  var db;
  var tarjetaActual = null;
  var datosCreacionTemp = null;
  var deferredInstallPrompt = null;

  function cargarYRenderizar() {
    return getTarjeta(db).then(function (t) {
      tarjetaActual = t;
      renderEstado(t);
    });
  }

  // ---------- Protocolo de creación (QR o botón de prueba) ----------

  function mostrarProtocoloCreacion() {
    els.formDatos.reset();
    els.formAuth.reset();
    els.panelConfirmRecrear.hidden = true;
    els.formAuth.hidden = true;
    els.panelInstalar.hidden = true;
    els.authError.hidden = true;
    els.formDatos.hidden = false;
    els.creacion.hidden = false;
  }

  function mostrarConfirmRecrear() {
    els.formDatos.hidden = true;
    els.formAuth.hidden = true;
    els.panelInstalar.hidden = true;
    els.panelConfirmRecrear.hidden = false;
    els.creacion.hidden = false;
  }

  // Decide si el QR (o el botón de prueba) de crear tarjeta puede ir directo al
  // protocolo de alta, o si primero hay que confirmar porque ya existe una
  // tarjeta activa que se perdería al crear una nueva. Una tarjeta vencida no
  // necesita confirmación: se trata igual que si no existiera ninguna.
  function manejarAccionCrear() {
    if (!tarjetaActual || !estaVigente(tarjetaActual)) {
      mostrarProtocoloCreacion();
    } else {
      mostrarConfirmRecrear();
    }
  }

  function onConfirmRecrearNo() {
    ocultarProtocoloCreacion();
    limpiarParametroCreacion();
  }

  // Paso final: invitar a agregar el icono a la pantalla de inicio.
  // En Android/Chrome, si el navegador ya capturo el evento nativo de instalacion,
  // se ofrece un boton directo; si no (o en iPhone/Safari, que no tiene API para esto),
  // se muestran instrucciones manuales para que la recepcionista guie a la clienta.
  function mostrarPanelInstalar() {
    els.formAuth.hidden = true;

    var esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.MSStream;
    var esAndroid = /Android/.test(navigator.userAgent);

    if (deferredInstallPrompt) {
      els.instalarTexto.textContent = "Toca el botón para agregar el ícono a tu pantalla de inicio.";
      els.btnInstalarIcono.hidden = false;
    } else if (esIOS) {
      els.instalarTexto.textContent = "Toca el ícono de compartir (el cuadrado con la flecha hacia arriba) en la barra de Safari y luego \"Agregar a pantalla de inicio\".";
      els.btnInstalarIcono.hidden = true;
    } else if (esAndroid) {
      els.instalarTexto.textContent = "Abre el menú (⋮) de Chrome y elige \"Agregar a pantalla de inicio\" o \"Instalar app\".";
      els.btnInstalarIcono.hidden = true;
    } else {
      els.instalarTexto.textContent = "Busca la opción \"Agregar a pantalla de inicio\" en el menú de tu navegador.";
      els.btnInstalarIcono.hidden = true;
    }

    els.panelInstalar.hidden = false;
  }

  function onClickInstalarIcono() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(function () {
      deferredInstallPrompt = null;
      els.btnInstalarIcono.hidden = true;
    });
  }

  function onFinalizarInstalacion() {
    els.panelInstalar.hidden = true;
    ocultarProtocoloCreacion();
    limpiarParametroCreacion();
    renderEstado(tarjetaActual);
  }

  function ocultarProtocoloCreacion() {
    els.creacion.hidden = true;
  }

  function limpiarParametroCreacion() {
    var url = new URL(window.location.href);
    if (url.searchParams.has("accion")) {
      url.searchParams.delete("accion");
      window.history.replaceState({}, "", url.pathname + (url.search ? "?" + url.searchParams.toString() : "") + url.hash);
    }
  }

  function onSubmitDatos(e) {
    e.preventDefault();
    datosCreacionTemp = {
      alias: els.inputAlias.value.trim(),
      celular: els.inputCelular.value.trim()
    };
    els.formDatos.hidden = true;
    els.authError.hidden = true;
    els.inputAuth.value = "";
    els.formAuth.hidden = false;
    els.inputAuth.focus();
  }

  function onSubmitAuth(e) {
    e.preventDefault();
    if (els.inputAuth.value !== AUTH_CODE_CREACION) {
      els.authError.hidden = false;
      els.inputAuth.value = "";
      els.inputAuth.focus();
      return;
    }

    tarjetaActual = tarjetaNueva(datosCreacionTemp.alias, datosCreacionTemp.celular);
    saveTarjeta(db, tarjetaActual).then(function () {
      mostrarPanelInstalar();
    });
  }

  function onAsignarPremio() {
    if (!tarjetaActual) return;
    if (!estaVigente(tarjetaActual)) { renderEstado(tarjetaActual); return; }

    var idx = siguienteEstacionLibre(tarjetaActual);
    if (idx === -1) { renderEstado(tarjetaActual); return; }

    var pos = STATIONS[idx];

    tarjetaActual.estaciones[idx] = {
      mes: mesActual(),
      forma: FORMAS[idx % FORMAS.length],
      timestamp: timestampActual(),
      estacion: pos.numero,
      premio: pos.premio
    };

    els.btnPremio.disabled = true;
    els.btnReset.disabled = true;

    saveTarjeta(db, tarjetaActual).then(function () {
      if (!pos.premio) {
        renderEstado(tarjetaActual, idx);
        return;
      }

      var yaEnDorso = els.card.classList.contains("is-flipped");
      if (!yaEnDorso) els.card.classList.add("is-flipped");
      lockFlip(true);
      var abrirRuta = yaEnDorso ? Promise.resolve() : new Promise(function (res) {
        setTimeout(res, 800);
      });

      abrirRuta.then(function () {
        // la ruta ya es visible: recien ahora el sticker nuevo viaja hasta su estación
        renderEstado(tarjetaActual, idx);

        // El último sticker de la ruta siempre es de premio: ese evento se celebra
        // una sola vez, con un único mensaje combinado, no con el festejo de premio
        // normal seguido del aviso de ruta completa.
        if (rutaCompleta(tarjetaActual)) {
          mostrarFestejoRuta("Tienes un premio sorpresa y completaste tu tarjeta 😍");
          return Promise.resolve();
        }

        var fraseIdx = elegirFraseNueva(tarjetaActual);
        tarjetaActual.fraseEntregadaPorEstacion[pos.numero] = fraseIdx;
        tarjetaActual.frasesUsadas.push(fraseIdx);
        els.fraseRegalo.textContent = FRASES[fraseIdx];
        return saveTarjeta(db, tarjetaActual);
      }).then(function () {
        return new Promise(function (res) { setTimeout(res, 650); });
      }).then(function () {
        return lluviaDeFlores(20000);
      }).then(function () {
        ocultarFestejoRuta();
        lockFlip(false);
        renderEstado(tarjetaActual);
      });
    });
  }

  function onReiniciar() {
    var alias = tarjetaActual ? tarjetaActual.alias : "";
    var celular = tarjetaActual ? tarjetaActual.celular : "";
    tarjetaActual = tarjetaNueva(alias, celular);
    saveTarjeta(db, tarjetaActual).then(function () {
      renderEstado(tarjetaActual);
    });
  }

  // Control de prueba: adelanta la fecha de termino para poder probar el
  // comportamiento de una tarjeta vencida (placa, aviso y bloqueo de stickers)
  // sin tener que esperar un año real.
  function onForzarVencida() {
    if (!tarjetaActual) return;
    tarjetaActual.fechaTerminoMes = "2026-05";
    saveTarjeta(db, tarjetaActual).then(function () {
      renderEstado(tarjetaActual);
    });
  }

  // ---------- Eliminar tarjeta (borrado completo, no solo reinicio) ----------

  function mostrarConfirmEliminar() {
    if (!tarjetaActual) return;
    els.formEliminarAuth.reset();
    els.eliminarAuthError.hidden = true;
    els.eliminarOverlay.hidden = false;
  }

  function ocultarConfirmEliminar() {
    els.eliminarOverlay.hidden = true;
  }

  function onSubmitEliminarAuth(e) {
    e.preventDefault();
    if (els.inputEliminarAuth.value !== AUTH_CODE_CREACION) {
      els.eliminarAuthError.hidden = false;
      els.inputEliminarAuth.value = "";
      els.inputEliminarAuth.focus();
      return;
    }

    eliminarTarjetaDb(db).then(function () {
      tarjetaActual = null;
      ocultarConfirmEliminar();
      renderEstado(null);
    });
  }

  // ---------- Otorgar sticker via QR ----------

  function mostrarFlujoSticker() {
    if (!tarjetaActual) {
      els.formStickerAuth.hidden = true;
      els.panelStickerVencida.hidden = true;
      els.panelStickerSinTarjeta.hidden = false;
      els.stickerOverlay.hidden = false;
      return;
    }

    if (!estaVigente(tarjetaActual)) {
      els.formStickerAuth.hidden = true;
      els.panelStickerSinTarjeta.hidden = true;
      els.panelStickerVencida.hidden = false;
      els.stickerOverlay.hidden = false;
      return;
    }

    els.panelStickerSinTarjeta.hidden = true;
    els.panelStickerVencida.hidden = true;
    els.formStickerAuth.reset();
    els.stickerAuthError.hidden = true;
    els.formStickerAuth.hidden = false;
    els.stickerOverlay.hidden = false;
  }

  function ocultarFlujoSticker() {
    els.stickerOverlay.hidden = true;
    limpiarParametroCreacion();
  }

  function onSubmitStickerAuth(e) {
    e.preventDefault();
    if (els.inputStickerAuth.value !== AUTH_CODE_CREACION) {
      els.stickerAuthError.hidden = false;
      els.inputStickerAuth.value = "";
      els.inputStickerAuth.focus();
      return;
    }

    ocultarFlujoSticker();
    onAsignarPremio();
  }

  // ---------- Visor de metadatos (doble tap sobre alias/vigencia) ----------

  function mostrarAuthMeta() {
    if (!tarjetaActual) return;
    els.formMetaAuth.reset();
    els.metaAuthError.hidden = true;
    els.panelMeta.hidden = true;
    els.formMetaAuth.hidden = false;
    els.metaOverlay.hidden = false;
  }

  function ocultarMeta() {
    els.metaOverlay.hidden = true;
  }

  function filaMeta(label, valor) {
    var fila = document.createElement("div");
    fila.className = "cv-meta-fila";
    var lbl = document.createElement("span");
    lbl.className = "cv-meta-label";
    lbl.textContent = label;
    var val = document.createElement("span");
    val.className = "cv-meta-valor";
    val.textContent = valor;
    fila.appendChild(lbl);
    fila.appendChild(val);
    return fila;
  }

  function mostrarPanelMeta() {
    var t = tarjetaActual;
    els.metaLista.innerHTML = "";

    els.metaLista.appendChild(filaMeta("Alias", t.alias || "(sin alias)"));
    els.metaLista.appendChild(filaMeta("Celular", t.celular || "(sin celular)"));
    els.metaLista.appendChild(filaMeta("Creación (mes)", t.fechaInicioMes));
    els.metaLista.appendChild(filaMeta("Vencimiento (mes)", t.fechaTerminoMes));
    els.metaLista.appendChild(filaMeta("Timestamp creación", t.fechaCreacionTimestamp || "(sin dato)"));

    var subtitulo = document.createElement("h3");
    subtitulo.className = "cv-meta-subtitulo";
    subtitulo.textContent = "Stickers entregados";
    els.metaLista.appendChild(subtitulo);

    var huboAlguno = false;
    t.estaciones.forEach(function (dato, idx) {
      if (!dato) return;
      huboAlguno = true;
      var estacionNum = dato.estacion || (idx + 1);
      var detalle = "Estación " + estacionNum + (dato.premio ? " · con premio" : " · sin premio") + " — " + (dato.timestamp || "(sin timestamp)");
      els.metaLista.appendChild(filaMeta("Sticker " + (idx + 1), detalle));
    });
    if (!huboAlguno) {
      els.metaLista.appendChild(filaMeta("Stickers", "Aún no se ha entregado ninguno"));
    }

    els.formMetaAuth.hidden = true;
    els.panelMeta.hidden = false;
  }

  function onSubmitMetaAuth(e) {
    e.preventDefault();
    if (els.inputMetaAuth.value !== AUTH_CODE_CREACION) {
      els.metaAuthError.hidden = false;
      els.inputMetaAuth.value = "";
      els.inputMetaAuth.focus();
      return;
    }
    mostrarPanelMeta();
  }

  // ---------- Presión larga reutilizable (gesto "ilógico" anti-accidental) ----------
  // Nadie sostiene el dedo quieto varios segundos sin saber que ahí pasa algo, a
  // diferencia de un tap o doble tap que sí puede ocurrir por explorar. Se cancela
  // si suelta antes de tiempo o si mueve el dedo más de la tolerancia.
  var PRESION_LARGA_MS = 3000;
  var PRESION_LARGA_TOLERANCIA = 10; // px

  function configurarPresionLarga(elementoEventos, objetivoValido, alCumplirse) {
    var timer = null;
    var inicio = null;

    function iniciar(e) {
      if (timer) return;
      if (objetivoValido && !objetivoValido(e.target)) return;
      var punto = e.touches ? e.touches[0] : e;
      inicio = { x: punto.clientX, y: punto.clientY };
      timer = setTimeout(function () {
        timer = null;
        alCumplirse();
      }, PRESION_LARGA_MS);
    }

    function mover(e) {
      if (!timer || !inicio) return;
      var punto = e.touches ? e.touches[0] : e;
      var dx = punto.clientX - inicio.x;
      var dy = punto.clientY - inicio.y;
      if (Math.sqrt(dx * dx + dy * dy) > PRESION_LARGA_TOLERANCIA) cancelar();
    }

    function cancelar() {
      if (timer) { clearTimeout(timer); timer = null; }
      inicio = null;
    }

    elementoEventos.addEventListener("mousedown", iniciar);
    elementoEventos.addEventListener("touchstart", iniciar, { passive: true });
    elementoEventos.addEventListener("mousemove", mover);
    elementoEventos.addEventListener("touchmove", mover, { passive: true });
    elementoEventos.addEventListener("mouseup", cancelar);
    elementoEventos.addEventListener("mouseleave", cancelar);
    elementoEventos.addEventListener("touchend", cancelar);
    elementoEventos.addEventListener("touchcancel", cancelar);
  }

  // ---------- Controles de administradora (mantener presionado el fondo ~3s) ----------
  // La zona es todo el fondo de la página: se excluye la tarjeta, los controles y
  // cualquier overlay/formulario abierto, para no interferir con su interacción normal.

  function esZonaAdminValida(target) {
    return !els.scene.contains(target) &&
      !els.controles.contains(target) &&
      !els.creacion.contains(target) &&
      !els.eliminarOverlay.contains(target) &&
      !els.stickerOverlay.contains(target) &&
      !els.metaOverlay.contains(target) &&
      !els.adminOverlay.contains(target) &&
      !els.festejo.contains(target);
  }

  function mostrarAuthAdmin() {
    els.formAdminAuth.reset();
    els.adminAuthError.hidden = true;
    els.adminOverlay.hidden = false;
  }

  function ocultarAuthAdmin() {
    els.adminOverlay.hidden = true;
  }

  function onSubmitAdminAuth(e) {
    e.preventDefault();
    if (els.inputAdminAuth.value !== AUTH_CODE_CREACION) {
      els.adminAuthError.hidden = false;
      els.inputAdminAuth.value = "";
      els.inputAdminAuth.focus();
      return;
    }
    ocultarAuthAdmin();
    els.controles.hidden = false;
  }

  function alCumplirsePresionAdmin() {
    // El mismo gesto funciona como interruptor: si los controles ya están
    // visibles, esconderlos de nuevo no requiere clave; solo mostrarlos la pide.
    if (els.controles.hidden) {
      mostrarAuthAdmin();
    } else {
      els.controles.hidden = true;
    }
  }

  // ---------- Boot ----------

  document.addEventListener("DOMContentLoaded", function () {
    cacheEls();
    renderHojas();

    els.scene.addEventListener("click", toggleFlip);
    els.scene.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleFlip(); }
    });
    els.btnCrear.addEventListener("click", function (e) { e.stopPropagation(); manejarAccionCrear(); });
    els.btnConfirmRecrearSi.addEventListener("click", function (e) { e.stopPropagation(); mostrarProtocoloCreacion(); });
    els.btnConfirmRecrearNo.addEventListener("click", function (e) { e.stopPropagation(); onConfirmRecrearNo(); });
    els.btnPremio.addEventListener("click", function (e) { e.stopPropagation(); onAsignarPremio(); });
    els.btnReset.addEventListener("click", function (e) { e.stopPropagation(); onReiniciar(); });
    els.btnEliminar.addEventListener("click", function (e) { e.stopPropagation(); mostrarConfirmEliminar(); });
    els.btnForzarVencida.addEventListener("click", function (e) { e.stopPropagation(); onForzarVencida(); });
    els.btnEliminarCancelar.addEventListener("click", function (e) { e.stopPropagation(); ocultarConfirmEliminar(); });
    els.formEliminarAuth.addEventListener("submit", onSubmitEliminarAuth);

    els.formStickerAuth.addEventListener("submit", onSubmitStickerAuth);
    els.btnStickerCancelar.addEventListener("click", function (e) { e.stopPropagation(); ocultarFlujoSticker(); });
    els.btnStickerSinTarjetaCerrar.addEventListener("click", function (e) { e.stopPropagation(); ocultarFlujoSticker(); });
    els.btnStickerVencidaCerrar.addEventListener("click", function (e) { e.stopPropagation(); ocultarFlujoSticker(); });

    els.formMetaAuth.addEventListener("submit", onSubmitMetaAuth);
    els.btnMetaAuthCancelar.addEventListener("click", function (e) { e.stopPropagation(); ocultarMeta(); });
    els.btnMetaCerrar.addEventListener("click", function (e) { e.stopPropagation(); ocultarMeta(); });

    configurarPresionLarga(document.body, esZonaAdminValida, alCumplirsePresionAdmin);
    els.formAdminAuth.addEventListener("submit", onSubmitAdminAuth);
    els.btnAdminAuthCancelar.addEventListener("click", function (e) { e.stopPropagation(); ocultarAuthAdmin(); });

    els.infoBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      els.infoPopover.hidden = !els.infoPopover.hidden;
    });

    els.estadoPlaca.addEventListener("click", function (e) { e.stopPropagation(); });
    els.estadoPlaca.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    // Equivalente por teclado al gesto de presión larga -ahora que es un
    // <div role="button">, no dispara nada con Enter/Espacio por sí solo.
    els.estadoPlaca.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      e.stopPropagation();
      mostrarAuthMeta();
    });
    configurarPresionLarga(els.estadoPlaca, null, mostrarAuthMeta);

    els.formDatos.addEventListener("submit", onSubmitDatos);
    els.formAuth.addEventListener("submit", onSubmitAuth);
    els.btnInstalarIcono.addEventListener("click", onClickInstalarIcono);
    els.btnInstalarListo.addEventListener("click", onFinalizarInstalacion);

    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;
    });

    openDb().then(function (database) {
      db = database;
      return cargarYRenderizar();
    }).then(function () {
      var params = new URLSearchParams(window.location.search);
      var accion = params.get("accion");

      if (accion === "crear") {
        manejarAccionCrear();
        return;
      }

      if (tarjetaActual && estaVigente(tarjetaActual) && rutaCompleta(tarjetaActual)) {
        celebrarRutaCompleta();
        return;
      }

      if (accion === "sticker") {
        mostrarFlujoSticker();
      }
    });
  });
})();
