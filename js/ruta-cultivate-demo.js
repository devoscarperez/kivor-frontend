/* Ruta Cultívate — demo autoejecutable, independiente de ruta-cultivate.js.
   Copia deliberada (no una reutilización) de las piezas puramente visuales que
   necesita (entrega de sticker, lluvia de flores): no toca IndexedDB, QR ni
   códigos de autorización, y no debe compartir código con el archivo real
   para que ajustar uno no pueda romper el otro por accidente. */

(function () {
  "use strict";

  var FLOWER_COLORS = ["#E7486E", "#EAAF22", "#F2A6C2", "#8FBF6B", "#C98FD1", "#F6D25C"];

  // Mismas posiciones y orden de forma que las 3 primeras estaciones reales
  // (ver STATIONS/FORMAS en js/ruta-cultivate.js). La estación 3 es de premio.
  var STATIONS = [
    { numero: 1, x: 13.6, y: 10.3, premio: false, forma: "petalo" },
    { numero: 2, x: 22.7, y: 25.1, premio: false, forma: "loto" },
    { numero: 3, x: 44.1, y: 17.3, premio: true, forma: "peonia" }
  ];

  var els = {};

  function cacheEls() {
    els.card = document.getElementById("cvCard");
    els.stickers = document.getElementById("cvStickers");
    els.festejo = document.getElementById("cvFestejo");
    els.canvas = document.getElementById("cvCanvasFlores");
  }

  function esperar(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  // ---------- Giro inicial: 5s, muy rápido al empezar, desacelerando hasta detenerse ----------
  function girarInicio() {
    return new Promise(function (resolve) {
      els.card.classList.add("cv-demo-giro-inicial");
      // Dos rAF: el primero deja pintar el estado inicial sin transición: el
      // segundo recién cambia a la clase con transición, para que el navegador
      // anime desde el ángulo "enrollado" y no salte directo al final.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          els.card.classList.remove("cv-demo-giro-inicial");
          els.card.classList.add("cv-demo-girando");

          function alCompletar(e) {
            if (e.propertyName !== "transform") return;
            els.card.removeEventListener("transitionend", alCompletar);
            // La placa reaparece con un fundido suave (en vez de golpe) justo
            // al detenerse el giro; se quita la clase después de que el
            // fundido termina para no interferir con el flip real posterior.
            els.card.classList.add("cv-demo-overlay-entrando");
            els.card.classList.remove("cv-demo-girando");
            setTimeout(function () { els.card.classList.remove("cv-demo-overlay-entrando"); }, 450);
            resolve();
          }
          els.card.addEventListener("transitionend", alCompletar);
        });
      });
    });
  }

  function flipearARuta() {
    return new Promise(function (resolve) {
      function alCompletar(e) {
        if (e.propertyName !== "transform") return;
        els.card.removeEventListener("transitionend", alCompletar);
        resolve();
      }
      els.card.addEventListener("transitionend", alCompletar);
      els.card.classList.add("is-flipped");
    });
  }

  // ---------- Entrega de un sticker (misma animación que la tarjeta real) ----------
  function entregarSticker(idx) {
    var pos = STATIONS[idx];

    var anchor = document.createElement("div");
    anchor.className = "cv-sticker" + (pos.premio ? " cv-sticker--premio" : "");
    anchor.style.left = (100 - pos.x) + "%";
    anchor.style.top = (100 - pos.y) + "%";

    var flota = document.createElement("div");
    flota.className = "cv-sticker-float";
    flota.style.animationDelay = (idx % 5 * 0.4) + "s";

    var img = document.createElement("img");
    img.src = "assets/images/cultivate/sticker-" + pos.forma + ".png";
    img.alt = "Sticker estación " + pos.numero;

    flota.appendChild(img);
    anchor.appendChild(flota);
    els.stickers.appendChild(anchor);

    anchor.classList.add("cv-sticker--viajando");
    return new Promise(function (resolve) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          anchor.style.left = pos.x + "%";
          anchor.style.top = pos.y + "%";
          setTimeout(function () {
            anchor.classList.remove("cv-sticker--viajando");
            resolve();
          }, 950);
        });
      });
    });
  }

  // ---------- Festejo: lluvia de flores (Canvas 2D), copiado de ruta-cultivate.js ----------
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

  // ---------- Secuencia completa de la demo ----------
  function iniciarDemo() {
    girarInicio()
      .then(function () { return esperar(500); })
      .then(flipearARuta)
      .then(function () { return esperar(600); })
      .then(function () { return entregarSticker(0); })
      .then(function () { return esperar(700); })
      .then(function () { return entregarSticker(1); })
      .then(function () { return esperar(700); })
      .then(function () { return entregarSticker(2); })
      .then(function () { return esperar(650); })
      .then(function () { return lluviaDeFlores(10000); });
  }

  document.addEventListener("DOMContentLoaded", function () {
    cacheEls();
    iniciarDemo();
  });
})();
