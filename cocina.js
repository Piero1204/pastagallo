/* Pasta Gallo · pantalla de COCINA por áreas (rol "cocina" del personal). La carga mozo.js cuando el equipo vinculado tiene rol cocina.
   Expone window.PG_APP_COCINA.iniciar(ctx), con ctx = { api, token, mozo, contenedor, h, toast, salir, cfg }.
   - Tres áreas (Pizzas / Pastas, lasagnas y parrillas / Bebidas y ensaladas). Si la persona tiene áreas asignadas (👥 Personal) solo ve esas;
     si no tiene ninguna ve todas con pestañas.
   - DOS columnas: Pendiente y Listo (Piero, 3-dic). Tarjetas por pedido y área; cada PLATO se toca para marcarlo listo (servidor v80:
     accion 'linea'). Cuando todos los platos del área están listos, la tarjeta pasa a Listo; el servidor actualiza el pedido solo.
     Lo que el mozo o el local marcan entregado (ent) sale de la pantalla. Botón «Historial» con lo completado hoy.
   - Tiempo transcurrido con color (verde / ámbar / rojo según tiempo_tarde_min), hora programada destacada, observaciones y opciones.
   - Un aviso sonoro por pedido nuevo (se puede silenciar; se recuerda), pantalla siempre encendida (Wake Lock), modo oscuro / claro.
   - Tolera mala señal: los cambios de estado se guardan en el equipo y se reintentan solos (el servidor los acepta de forma idempotente).
   Las funciones puras viven en PG_COCINA_LIB (se prueban aparte). */
(function (root) {
  "use strict";

  /* =========================== LÓGICA PURA =========================== */
  var L = {};
  var ORDEN_EST = ["Pendiente", "Listo"];
  /** Color del tiempo: verde (menos del 60 % del límite), ámbar (hasta el límite), rojo (pasado). */
  L.color = function (min, tarde) { tarde = tarde > 0 ? tarde : 30; return min >= tarde ? "rojo" : (min >= tarde * 0.6 ? "ambar" : "verde"); };
  /** Color de un pedido programado: según los minutos que faltan para su hora. */
  L.colorProg = function (faltanMin) { return faltanMin < 0 ? "rojo" : (faltanMin <= 15 ? "ambar" : "verde"); };
  L.minutos = function (desde, ahora) { return desde ? Math.max(0, Math.floor((ahora - desde) / 60000)) : 0; };
  L.tiempoTxt = function (min) { return min < 60 ? min + " min" : Math.floor(min / 60) + " h " + ("0" + (min % 60)).slice(-2) + " min"; };
  L.etiqueta = function (p) {
    if (p.canal === "mesa") return "MESA " + p.mesa;
    if (p.canal === "recojo") return (p.origen === "barra" ? "BARRA" : "RECOJO") + " #" + p.nd;
    return "DELIVERY #" + p.nd;
  };
  /** Platos visibles de un área: los que no se entregaron todavía. Con servidor antiguo (sin «ok») se usa el estado del área. */
  L.platos = function (x) { return (x.it || []).filter(function (it) { return !it.ent; }); };
  L.areaLista = function (x) { var ps = L.platos(x); if (!ps.length) return false; if (ps.some(function (it) { return it.ok == null; })) return x.e === "Listo"; return ps.every(function (it) { return it.ok; }); };
  /** Tarjetas (una por pedido y área) en dos columnas, lo más viejo / urgente primero en Pendiente y lo último terminado primero en Listo. */
  L.tarjetas = function (pedidos, tab) {
    var cols = { "Pendiente": [], "Listo": [] };
    (pedidos || []).forEach(function (p) {
      Object.keys(p.areas || {}).forEach(function (a) {
        if (tab !== "todas" && tab !== a) return;
        var x = p.areas[a];
        if (!L.platos(x).length) return;   // todo entregado: sale de la pantalla
        cols[L.areaLista(x) ? "Listo" : "Pendiente"].push({ key: p.n + "|" + a, p: p, area: a, x: x });
      });
    });
    cols.Pendiente.sort(function (a, b) { return (a.p.progMs || a.x.r || a.p.ts) - (b.p.progMs || b.x.r || b.p.ts); });
    cols.Listo.sort(function (a, b) { return (b.x.l || 0) - (a.x.l || 0); });
    return cols;
  };
  /** Pedidos nuevos (aún no vistos) con algún plato pendiente. vistos = { pedido: ts }. */
  L.nuevos = function (pedidos, vistos) {
    var n = [];
    (pedidos || []).forEach(function (p) {
      if (vistos[p.n]) return;
      var hay = Object.keys(p.areas || {}).some(function (a) { return !L.areaLista(p.areas[a]) && L.platos(p.areas[a]).length; });
      if (hay) n.push(p.n);
    });
    return n;
  };
  /* Voz por área y día operativo (Lima, corte a las 10:00): [martes a jueves, viernes a domingo]. El lunes se usa la columna de semana. */
  L.VOZ = { bebidas: ["Señora Edit", "Señorita Mirna"], pastas: ["Señora Edit", "Jenny"], pizzas: ["Santa Casilda", "Santa Casilda"] };
  L.finDeSemana = function (ms) { var d = new Date(ms - 15 * 3600000).getUTCDay(); return d === 5 || d === 6 || d === 0; };
  L.destinatario = function (area, ms, voz) { var v = (voz || L.VOZ)[area]; return v ? (typeof v === "string" ? v : v[L.finDeSemana(ms) ? 1 : 0]) : ""; };
  /** Áreas de pedidos con platos pendientes que aún no se anunciaron. vistos = { "pedido|area": ts }. */
  L.nuevosVoz = function (pedidos, vistos, verArea) {
    var n = [];
    (pedidos || []).forEach(function (p) {
      Object.keys(p.areas || {}).forEach(function (a) {
        var k = p.n + "|" + a;
        if (vistos[k] || (verArea && !verArea(a)) || L.areaLista(p.areas[a]) || !L.platos(p.areas[a]).length) return;
        n.push({ p: p, area: a, key: k });
      });
    });
    return n;
  };
  var NUMV = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];
  /** Plural sencillo para la voz: «limonada helada» → «limonadas heladas»; respeta nombres italianos (penne, ravioli) y lo que va tras «de/con/al». */
  L.plural = function (nom) {
    if (/cola$/.test(nom)) return nom;   // marcas: coca cola, inka cola
    var corte = false;
    return nom.split(" ").map(function (w, i) {
      if (corte || /^(de|del|con|al|a|en|y|sin|la|el)$/.test(w)) { corte = true; return w; }
      if (i > 0 && !/(ada|ado|ida|ido)$/.test(w)) return w;
      if (/[sx]$|[ie]$|\d$/.test(w)) return w;
      return /z$/.test(w) ? w.slice(0, -1) + "ces" : /[aoáéóè]$/.test(w) ? w + "s" : w + "es";
    }).join(" ");
  };
  /** «Señorita Mirna, tiene pedido. Mesa 3. Una limonada helada, dos chichas.» (agrupa platos iguales). */
  L.frase = function (nombre, p, areas) {
    var cuenta = {}, orden = [];
    areas.forEach(function (a) {
      L.platos(p.areas[a]).forEach(function (it) {
        if (it.ok) return;
        // promociones: el servidor manda el primer producto en «n» y los demás como «• …» (nunca el nombre de la promo)
        var comps = (it.d || []).filter(function (t) { return /^•\s*/.test(t); }).map(function (t) { return String(t).replace(/^•\s*/, ""); });
        var nom = (String(it.n || "") + (comps.length ? " con " + comps.join(", ") : "")).replace(/\(.*?\)/g, "").replace(/\s+/g, " ").replace(/\s+,/g, ",").trim().toLowerCase();
        if (!nom) return;
        if (!(nom in cuenta)) { cuenta[nom] = 0; orden.push(nom); }
        cuenta[nom] += Number(it.c) || 1;
      });
    });
    if (!orden.length) return "";
    var et = L.etiqueta(p).toLowerCase().replace("#", "número ");
    var hp = /^(\d{1,2}):(\d{2})/.exec(String(p.prog || "")), ph = hp ? " Para las " + Number(hp[1]) + ":" + hp[2] + "." : "";
    return (nombre ? nombre + ", tiene pedido. " : "Pedido nuevo. ") + et + "." + ph + " " + orden.map(function (nom) { var c = cuenta[nom]; return (NUMV[c] || String(c)) + " " + (c > 1 ? L.plural(nom) : nom); }).join(", ") + ".";
  };
  /** Aplica encima de los datos del servidor las marcas de platos que aún no se confirmaron. pend = { "pedido|i": {valor} } */
  L.conPendientes = function (pedidos, pend) {
    (pedidos || []).forEach(function (p) {
      Object.keys(p.areas || {}).forEach(function (a) {
        (p.areas[a].it || []).forEach(function (it) { var op = pend[p.n + "|" + it.i]; if (op) it.ok = op.valor; });
      });
    });
    return pedidos;
  };
  root.PG_COCINA_LIB = L;
  root.PG_APP_COCINA = { iniciar: function (ctx) { iniciar(ctx); }, _lib: L };
  if (typeof document === "undefined") return;

  /* =========================== APP =========================== */
  var CSS = [
    ".ck{--bg:#faf6ec;--panel:#fff;--tx:#2a1b17;--tx2:#6f5f57;--ln:#dccdb0;--vino:#4a1519;--oro:#a9803f;--verde:#2f7a3a;--ambar:#c46a12;--rojo:#b6232a;--azul:#2d5f8a;position:fixed;inset:0;display:flex;flex-direction:column;background:var(--bg);color:var(--tx);font:16px/1.3 var(--sans,system-ui,sans-serif);z-index:5}",
    ".ck.oscuro{--bg:#15100e;--panel:#241c19;--tx:#f3ebdb;--tx2:#b3a393;--ln:#3b2f2a;--vino:#7a2b32;--oro:#d9b062;--verde:#4fb860;--ambar:#f0a040;--rojo:#ef5b61;--azul:#6aa5d8}",
    ".ck-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;padding-top:max(8px,env(safe-area-inset-top));background:var(--vino);color:#efe6d3}",
    ".ck-top b{font-size:18px;margin-right:6px}",
    ".ck-tab,.ck-ic{min-height:44px;min-width:44px;padding:0 14px;border-radius:10px;background:rgba(255,255,255,.12);color:#efe6d3;font-weight:700;font-size:15px}",
    ".ck-tab.on{background:#efe6d3;color:#4a1519}",
    ".ck-esp{flex:1}",
    ".ck-est{font-size:13px;font-weight:700;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.14);white-space:nowrap}",
    ".ck-est.mal{background:var(--rojo);color:#fff}",
    ".ck-aviso{padding:10px 14px;font-weight:700;background:var(--ambar);color:#fff;text-align:center}",
    ".ck-aviso button{margin-left:10px;min-height:40px;padding:0 14px;border-radius:8px;background:#fff;color:#4a1519;font-weight:800}",
    ".ck-cols{flex:1;min-height:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:10px;overflow:hidden}",
    ".ck-col{display:flex;flex-direction:column;min-height:0;background:rgba(127,100,60,.08);border-radius:12px}",
    ".ck-col>h2{font-size:17px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center}",
    ".ck-col>h2 span{background:var(--vino);color:#efe6d3;border-radius:999px;padding:2px 11px;font-size:15px}",
    ".ck-lista{flex:1;overflow-y:auto;padding:0 8px 10px;display:grid;gap:10px;align-content:start;-webkit-overflow-scrolling:touch}",
    ".ck-vacio{padding:20px 10px;text-align:center;color:var(--tx2)}",
    ".oculto{display:none!important}",
    ".ck-card{background:var(--panel);border:1px solid var(--ln);border-left:8px solid var(--verde);border-radius:12px;padding:10px 12px;display:grid;gap:7px;box-shadow:0 1px 3px rgba(0,0,0,.12)}",
    ".ck-card.ambar{border-left-color:var(--ambar)}.ck-card.rojo{border-left-color:var(--rojo)}.ck-card.listo{border-left-color:var(--verde);opacity:.85}",
    ".ck-card.nuevo{animation:ckn 1s 6}@keyframes ckn{50%{box-shadow:0 0 0 5px var(--oro)}}",
    ".ck-cab{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}",
    ".ck-cab b{font-size:22px;font-weight:800}.ck-cab small{color:var(--tx2);font-size:14px}",
    ".ck-area{font-size:12px;font-weight:800;padding:2px 8px;border-radius:999px;background:var(--oro);color:#fff}",
    ".ck-t{margin-left:auto;font-weight:800;font-size:17px;padding:3px 10px;border-radius:8px;background:var(--verde);color:#fff;white-space:nowrap}",
    ".ck-t.ambar{background:var(--ambar)}.ck-t.rojo{background:var(--rojo)}.ck-t.listo{background:var(--tx2)}",
    ".ck-prog{font-size:19px;font-weight:800;padding:6px 10px;border-radius:8px;border:3px solid var(--verde);text-align:center}",
    ".ck-prog.ambar{border-color:var(--ambar)}.ck-prog.rojo{border-color:var(--rojo);color:var(--rojo)}",
    ".ck-it{font-size:19px;font-weight:700}.ck-it span{color:var(--oro);margin-right:6px}",
    ".ck-d{font-size:16px;color:var(--tx2);margin:1px 0 0 22px}.ck-d.nota{color:var(--rojo);font-weight:800}",
    ".ck-obs{padding:8px 10px;border-radius:8px;background:rgba(196,106,18,.15);border:1px dashed var(--ambar);font-weight:700;font-size:16px}",
    ".ck-otras{font-size:14px;color:var(--tx2);display:flex;gap:6px;flex-wrap:wrap}",
    ".ck-otras span{padding:2px 8px;border-radius:999px;border:1px solid var(--ln)}.ck-otras span.ok{background:var(--verde);color:#fff;border-color:var(--verde)}",
    ".ck-acc{display:flex;gap:8px}",
    ".ck-go{flex:1;min-height:56px;border-radius:12px;font-size:19px;font-weight:800;color:#fff;background:var(--azul)}",
    ".ck-go.listo{background:var(--verde)}",
    ".ck-mini{min-height:56px;min-width:56px;padding:0 14px;border-radius:12px;background:rgba(127,100,60,.15);color:var(--tx);font-size:15px;font-weight:700}",
    ".ck-pend{font-size:12px;color:var(--ambar);font-weight:700}",
    ".ck-cols{grid-template-columns:repeat(2,minmax(0,1fr))}",
    ".ck-pl{display:grid;grid-template-columns:34px 1fr;gap:2px 10px;align-items:center;text-align:left;width:100%;padding:8px 10px;border-radius:10px;border:2px solid var(--ln);background:transparent;color:var(--tx);cursor:pointer}",
    ".ck-pl i{width:30px;height:30px;border-radius:8px;border:3px solid var(--ln);font-style:normal;font-weight:900;display:flex;align-items:center;justify-content:center;color:#fff}",
    ".ck-pl.ok{opacity:.6;text-decoration:line-through}.ck-pl.ok i{background:var(--verde);border-color:var(--verde)}",
    ".ck-pl .ck-it{font-size:19px}.ck-pl .ck-d{grid-column:2;margin:0}",
    ".ck-hist{display:grid;gap:8px;max-height:70vh;overflow:auto}.ck-hist div{padding:8px 10px;border:1px solid var(--ln);border-radius:10px;background:var(--panel)}",
    ".ck-modal{position:fixed;inset:0;z-index:20;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px}.ck-modal>div{background:var(--bg);color:var(--tx);border-radius:14px;padding:14px;width:min(640px,100%);display:grid;gap:10px}",
    "@media (max-width:820px){.ck-cols{grid-template-columns:1fr;overflow-y:auto}.ck-col{min-height:auto}.ck-lista{overflow:visible}}"
  ].join("\n");

  function iniciar(ctx) {
    var h = ctx.h || function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    var app = ctx.contenedor, toast = ctx.toast || function () {};
    function btn(txt, cls, fn) { var b = h("button", cls, txt); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
    function leer(k, d) { if (ctx.almacen) return ctx.almacen.leer(k, d); try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
    function guardar(k, v) { if (ctx.almacen) return ctx.almacen.guardar(k, v); try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    var K = { tema: "pg-coc-tema", mute: "pg-coc-mute", vistos: "pg-coc-vistos", pend: "pg-coc-pend2", dato: "pg-coc-dato", tab: "pg-coc-tab", voz: "pg-coc-voz" };
    var KVOZ = "pg-coc-voz-vistos";   // siempre en localStorage (también embebido en el admin): un anuncio por pedido y área en este equipo
    function vozVistos() { try { return JSON.parse(localStorage.getItem(KVOZ) || "{}") || {}; } catch (e) { return {}; } }
    function vozGuardar(v) { try { localStorage.setItem(KVOZ, JSON.stringify(v)); } catch (e) {} }
    var S = { d: leer(K.dato, null), tab: leer(K.tab, "todas"), oscuro: leer(K.tema, "oscuro") === "oscuro", mute: leer(K.mute, false) === true, voz: leer(K.voz, true) !== false,
      vistos: leer(K.vistos, {}), pend: leer(K.pend, {}), offline: false, ultimo: 0, skew: 0, primera: true, primeraVoz: true, nuevos: {}, wake: null, audioOk: true, enVuelo: false, esperaMs: 6000 };
    var salido = false, tPoll = null, tTick = null, tFlush = null, ac = null;

    if (!document.getElementById("pg-coc-css")) { var st = document.createElement("style"); st.id = "pg-coc-css"; st.textContent = CSS; document.head.appendChild(st); }
    var raiz = h("div", "ck"), top = h("div", "ck-top"), aviso = h("div", "ck-aviso oculto"), cols = h("div", "ck-cols");
    app.innerHTML = ""; raiz.appendChild(top); raiz.appendChild(aviso); raiz.appendChild(cols); app.appendChild(raiz);
    var estadoEl = h("span", "ck-est", "Conectando…");
    var avisoSonido = h("div", "ck-aviso oculto");
    avisoSonido.appendChild(h("span", "", "Toca para activar el sonido y la voz de pedidos nuevos"));
    avisoSonido.appendChild(btn("Activar", "", function () { desbloquearAudio(); desbloquearVoz(true); sonar(true); }));
    raiz.insertBefore(avisoSonido, cols);

    function ahora() { return Date.now() + S.skew; }
    function vivo() { return !salido && raiz.isConnected; }

    /* ---------- sonido ---------- */
    function desbloquearAudio() {
      try {
        var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
        if (!ac) ac = new AC();
        if (ac.state === "suspended") ac.resume();
        S.audioOk = ac.state !== "suspended";
        mostrarAvisoSonido();
      } catch (e) {}
    }
    function sonar(prueba) {
      if (S.mute && !prueba) return;
      try {
        if (!ac) desbloquearAudio();
        if (!ac) return;
        var t0 = ac.currentTime;
        [[880, 0], [1175, 0.22], [880, 0.44]].forEach(function (n) {
          var o = ac.createOscillator(), g = ac.createGain();
          o.type = "sine"; o.frequency.value = n[0]; o.connect(g); g.connect(ac.destination);
          g.gain.setValueAtTime(0.0001, t0 + n[1]); g.gain.exponentialRampToValueAtTime(0.5, t0 + n[1] + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + 0.2);
          o.start(t0 + n[1]); o.stop(t0 + n[1] + 0.22);
        });
        if (navigator.vibrate) navigator.vibrate(180);
        setTimeout(function () { S.audioOk = ac.state === "running"; mostrarAvisoSonido(); }, 300);
      } catch (e) {}
    }
    ["click", "touchstart", "keydown"].forEach(function (ev) { document.addEventListener(ev, function f() { desbloquearAudio(); desbloquearVoz(false); if (ac && ac.state === "running" && S.vozOk) document.removeEventListener(ev, f); }, { passive: true }); });

    /* ---------- voz (raíz del fallo, 13-dic) ----------
       1) Chrome/Android solo deja hablar después de un gesto del usuario: se «desbloquea» hablando un enunciado mudo en ese gesto
          (cualquier toque en la pantalla o el botón Activar). Sin gesto, el aviso «Activar» queda visible.
       2) Las voces cargan tarde (onvoiceschanged): se eligen al hablar, con preferencia es-PE > es-419 > es-US > es-MX > es-*.
       3) Antes se marcaba el pedido como anunciado ANTES de hablar: si la voz fallaba se perdía para siempre. Ahora se reserva
          (≤20 s) y se confirma en onstart; si falla, se omite o no arranca, se libera y el siguiente sondeo lo reintenta.
       4) Chrome se queda «en pausa» o corta la cola: resume() antes de hablar; los enunciados se guardan para que no se pierdan. */
    var VOCES = [];
    function cargarVoces() { try { VOCES = (root.speechSynthesis && speechSynthesis.getVoices()) || []; } catch (e) { VOCES = []; } }
    if (root.speechSynthesis) { cargarVoces(); try { speechSynthesis.addEventListener ? speechSynthesis.addEventListener("voiceschanged", cargarVoces) : (speechSynthesis.onvoiceschanged = cargarVoces); } catch (e) {} }
    function vozEs() {
      if (!VOCES.length) cargarVoces();
      var es = VOCES.filter(function (v) { return /^es([-_]|$)/i.test(v.lang); });
      var pref = ["es-PE", "es-419", "es-US", "es-MX", "es-CO", "es-AR", "es-CL", "es-ES"];
      for (var i = 0; i < pref.length; i++) {
        var k = pref[i].toLowerCase(), v = es.filter(function (x) { return String(x.lang).replace("_", "-").toLowerCase() === k; });
        if (v.length) return v.filter(function (x) { return x.localService; })[0] || v[0];
      }
      return es[0] || null;
    }
    S.vozOk = !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
    function desbloquearVoz(prueba) {
      if (!root.speechSynthesis || !root.SpeechSynthesisUtterance) return;
      try {
        if (speechSynthesis.paused) speechSynthesis.resume();
        if (!S.vozOk || prueba) {
          var u = new SpeechSynthesisUtterance(prueba && S.voz && !S.mute ? "Voz de cocina activada" : " ");
          u.lang = "es-PE"; u.volume = prueba && S.voz && !S.mute ? 1 : 0;
          var v = vozEs(); if (v) { u.voice = v; u.lang = v.lang; }
          speechSynthesis.speak(u);
        }
        S.vozOk = true;
        mostrarAvisoSonido();
      } catch (e) {}
    }
    function mostrarAvisoSonido() {
      var falta = (!S.audioOk && !S.mute) || (!S.vozOk && S.voz && !S.mute && !!root.speechSynthesis);
      avisoSonido.classList.toggle("oculto", !falta);
    }

    /* ---------- pantalla siempre encendida ---------- */
    function pedirWake() {
      try {
        if (!navigator.wakeLock || document.visibilityState !== "visible") return;
        navigator.wakeLock.request("screen").then(function (w) { S.wake = w; w.addEventListener("release", function () { S.wake = null; }); }).catch(function () {});
      } catch (e) {}
    }

    /* ---------- servidor ---------- */
    function llamar(o) { o.ext = "cocina"; o.t = ctx.token; return ctx.api(o); }
    function conectado(ok) {
      S.offline = !ok;
      estadoEl.className = "ck-est" + (ok ? "" : " mal");
      var np = Object.keys(S.pend).length;
      estadoEl.textContent = ok ? (np ? "Enviando " + np + "…" : "● En línea") : ("Sin conexión" + (np ? " · " + np + " por enviar" : "") + (S.ultimo ? " · datos de hace " + Math.max(1, Math.round((Date.now() - S.ultimo) / 60000)) + " min" : ""));
    }
    function recibir(r) {
      if (!r || !r.ok || !r.pedidos) return false;
      S.skew = r.ahora ? r.ahora - Date.now() : S.skew;
      S.ultimo = Date.now(); S.d = r;
      L.conPendientes(S.d.pedidos, S.pend);
      guardar(K.dato, r);
      var ids = (r.areas || []).map(function (a) { return a.id; });
      if (S.tab !== "todas" && ids.indexOf(S.tab) < 0) S.tab = "todas";
      if (ids.length === 1) S.tab = ids[0];
      avisarNuevos();
      return true;
    }
    function avisarNuevos() {
      var nuevos = L.nuevos(S.d.pedidos, S.vistos), n0 = ahora(), suena = false;
      nuevos.forEach(function (n) {
        S.vistos[n] = n0;
        var p = S.d.pedidos.filter(function (x) { return x.n === n; })[0];
        var reciente = p && n0 - (p.ts || n0) < 3 * 60000;
        if (!S.primera || reciente || !S.d.pedidos.length) { S.nuevos[n] = n0; suena = true; }
      });
      Object.keys(S.vistos).forEach(function (k) { if (n0 - S.vistos[k] > 86400000) delete S.vistos[k]; });
      guardar(K.vistos, S.vistos);
      S.primera = false;
      if (suena && nuevos.length) sonar(false);
      anunciar(n0);
    }
    /** Voz: cada área nueva de un pedido se anuncia una sola vez, a la persona que la prepara ese día. */
    function anunciar(n0) {
      // Web Locks: dos pestañas del mismo equipo no anuncian el mismo pedido
      if (root.navigator && navigator.locks && navigator.locks.request) {
        navigator.locks.request(KVOZ, function () { anunciarYa(n0); }).catch(function () { anunciarYa(n0); });
      } else anunciarYa(n0);
    }
    var VOZ_RESERVA_MS = 65000, VOZ_VIEJO_MS = 15 * 60000;
    function anunciarYa(n0) {
      var vv = vozVistos();   // se relee aquí: otra pestaña de este equipo pudo anunciarlo ya
      Object.keys(vv).forEach(function (k) { if (vv[k] < 0 && n0 + vv[k] > VOZ_RESERVA_MS) delete vv[k]; });   // reservas vencidas: se reintentan
      var verArea = function (a) { return S.tab === "todas" || S.tab === a; };
      var nuevos = L.nuevosVoz(S.d.pedidos, vv, verArea), grupos = {}, orden = [], sello = -(n0 + Math.random());   // sello propio de esta reserva
      var callar = S.mute || !S.voz || !root.speechSynthesis || !root.SpeechSynthesisUtterance;
      nuevos.forEach(function (x) {
        var desde = x.p.progMs || x.p.ts || n0;   // programados: cuenta desde su hora
        // al abrir el panel no se leen pedidos viejos; con la voz apagada tampoco se guardan para leerlos después
        if ((S.primeraVoz && n0 - desde >= 3 * 60000) || n0 - desde > VOZ_VIEJO_MS || callar) { vv[x.key] = n0; return; }
        var nombre = L.destinatario(x.area, n0, S.d.voz), g = x.p.n + "|" + nombre;
        if (!grupos[g]) { grupos[g] = { p: x.p, nombre: nombre, areas: [], keys: [] }; orden.push(g); }
        grupos[g].areas.push(x.area); grupos[g].keys.push(x.key);
        vv[x.key] = sello;   // reservado: se confirma al empezar a hablar
      });
      var vivos = {}; (S.d.pedidos || []).forEach(function (p) { vivos[p.n] = 1; });
      Object.keys(vv).forEach(function (k) { if (!vivos[k.split("|")[0]] && n0 - Math.abs(vv[k]) > 86400000) delete vv[k]; });
      vozGuardar(vv);
      S.primeraVoz = false;
      orden.forEach(function (g) {
        var texto = L.frase(grupos[g].nombre, grupos[g].p, grupos[g].areas);
        if (!texto) return vozConfirmar(grupos[g].keys, true, sello);
        hablar(texto, grupos[g].keys, sello);
      });
    }
    /** ok = true: queda anunciado; false: se libera la reserva y el próximo sondeo lo reintenta. */
    function vozConfirmar(keys, ok, sello) {
      var vv = vozVistos(), t = Date.now();   // cada anuncio toca solo SU reserva (otra pestaña pudo reservar la misma clave)
      keys.forEach(function (k) { if (ok) { if (vv[k] === sello || vv[k] == null) vv[k] = t; } else if (vv[k] === sello) delete vv[k]; });
      vozGuardar(vv);
    }
    /* ---------- voz: «Jenny, tiene pedido. Mesa 3. Una lasagna, dos fettuccine.» ---------- */
    function hablarPrueba() { desbloquearVoz(true); }
    S.uts = [];   // referencias vivas: Chrome pierde onend/onstart si el enunciado se recolecta
    function hablar(texto, keys, sello) {
      var u = new SpeechSynthesisUtterance(texto), hecho = false;
      u.rate = 0.95; u.lang = "es-PE";
      var v = vozEs(); if (v) { u.voice = v; u.lang = v.lang; }
      function fin(ok) { if (hecho) return; hecho = true; clearTimeout(tLimite); S.uts = S.uts.filter(function (x) { return x !== u; }); vozConfirmar(keys, ok, sello); }
      u.onstart = function () { fin(true); };
      u.onerror = function (e) { fin(false); if (e && e.error === "not-allowed") { S.vozOk = false; mostrarAvisoSonido(); } };
      // si no arranca: con la cola ocupada (otro anuncio hablando) se espera más; si el sintetizador quedó mudo, se libera para reintentar
      var vueltas = 0, tLimite = null;
      function vigilar() { tLimite = setTimeout(function () { if (hecho) return; var ocupado = false; try { ocupado = speechSynthesis.speaking || speechSynthesis.pending; } catch (e) {} if (ocupado && ++vueltas < 4) vigilar(); else fin(false); }, 15000); }
      vigilar();
      setTimeout(function () {   // después del timbre; si en ese momento se apagó la voz o el panel está oculto, se reintenta luego
        var marco = null; try { marco = root.frameElement; } catch (e) {}
        if (!vivo() || S.mute || !S.voz || (marco && marco.closest && marco.closest("[hidden]"))) { fin(false); return; }
        try {
          if (speechSynthesis.paused) speechSynthesis.resume();
          S.uts.push(u);
          speechSynthesis.speak(u);
        } catch (e) { fin(false); }
      }, 900);
    }
    function sondear() {
      if (!vivo()) return;
      clearTimeout(tPoll);
      if (S.enVuelo) { tPoll = setTimeout(sondear, 1000); return; }
      S.enVuelo = true;
      llamar({ accion: "cola" }).then(function (r) {
        S.enVuelo = false;
        if (!vivo()) return;
        if (r && r.ok === false) { conectado(false); estadoEl.textContent = r.error || "Error"; S.esperaMs = 15000; }
        else { recibir(r); conectado(true); S.esperaMs = 6000; pintar(); }
        tPoll = setTimeout(sondear, S.esperaMs);
      }).catch(function () {
        S.enVuelo = false;
        if (!vivo()) return;
        conectado(false); S.esperaMs = Math.min(30000, S.esperaMs * 1.6); pintar();
        tPoll = setTimeout(sondear, S.esperaMs);
      });
    }

    /* ---------- platos listos (cola local con reintentos; solo cocina, no toca dinero ni impresión) ---------- */
    function marcar(p, its, valor) {
      its.forEach(function (it) { S.pend[p.n + "|" + it.i] = { pedido: p.n, i: it.i, valor: valor, t: Date.now() }; it.ok = valor; });
      guardar(K.pend, S.pend);
      delete S.nuevos[p.n];
      pintar(); conectado(!S.offline);
      vaciar();
    }
    function vaciar() {
      if (!vivo()) return;
      clearTimeout(tFlush);
      var ks = Object.keys(S.pend);
      if (!ks.length || S.enviando) return;
      var op = S.pend[ks[0]], mismo = ks.map(function (k) { return S.pend[k]; }).filter(function (o) { return o.pedido === op.pedido && o.valor === op.valor; });
      S.enviando = true;
      llamar({ accion: "linea", pedido: op.pedido, lineas: mismo.map(function (o) { return o.i; }), valor: op.valor }).then(function (r) {
        S.enviando = false;
        if (!vivo()) return;
        mismo.forEach(function (o) { var k = o.pedido + "|" + o.i; if (S.pend[k] && S.pend[k].valor === o.valor) delete S.pend[k]; });
        guardar(K.pend, S.pend);
        if (r && r.ok === false) { toast(r.error || "No se pudo marcar.", "mal"); sondear(); }
        else if (r && r.ok) { recibir(r); conectado(true); pintar(); }
        if (Object.keys(S.pend).length) vaciar();
      }).catch(function () {
        S.enviando = false;
        if (!vivo()) return;
        conectado(false); pintar();
        tFlush = setTimeout(vaciar, 4000);   // sin señal: se reintenta solo
      });
    }
    /* historial de lo completado hoy (servidor v80: accion 'historial') */
    function historial() {
      var m = h("div", "ck-modal"), box = h("div"), lista = h("div", "ck-hist");
      box.appendChild(h("h2", "", "Completados hoy")); box.appendChild(lista); box.appendChild(btn("Cerrar", "ck-go", function () { m.remove(); }));
      m.appendChild(box); m.addEventListener("click", function (e) { if (e.target === m) m.remove(); }); raiz.appendChild(m);
      lista.appendChild(PG_SPINNER(h("p", "ck-vacio")));
      llamar({ accion: "historial" }).then(function (r) {
        lista.innerHTML = "";
        var cs = (r && r.completados) || [];
        if (!cs.length) { lista.appendChild(h("p", "ck-vacio", "Todavía nada completado hoy.")); return; }
        cs.forEach(function (c) {
          var d = h("div"); d.appendChild(h("b", "", (c.canal === "mesa" ? "MESA " + c.mesa : String(c.canal || "").toUpperCase() + " #" + c.nd) + " · " + (c.listo || "") + (c.min != null ? " · " + c.min + " min" : "")));
          (c.it || []).forEach(function (it) { d.appendChild(h("div", "ck-d", it.c + "× " + it.n)); });
          lista.appendChild(d);
        });
      }).catch(function () { lista.innerHTML = ""; lista.appendChild(h("p", "ck-vacio", "Sin conexión.")); });
    }

    /* ---------- pantalla ---------- */
    function areasVisibles() { return S.d && S.d.areas ? S.d.areas : []; }
    function nombreArea(id) { var t = (S.d && S.d.todas || []).filter(function (a) { return a.id === id; })[0]; return t ? t.nombre : id; }
    function pintarTop() {
      top.innerHTML = "";
      if (!ctx.almacen) top.appendChild(h("b", "", "Cocina"));
      var as = areasVisibles();
      if (as.length > 1) {
        [{ id: "todas", nombre: "Todas" }].concat(as).forEach(function (a) {
          top.appendChild(btn(a.id === "todas" ? "Todas" : a.nombre, "ck-tab" + (S.tab === a.id ? " on" : ""), function () { S.tab = a.id; guardar(K.tab, S.tab); pintar(); }));
        });
      } else if (as.length === 1) top.appendChild(h("span", "ck-est", as[0].nombre));
      top.appendChild(h("span", "ck-esp"));
      top.appendChild(estadoEl);
      top.appendChild(btn("Historial", "ck-ic", historial));
      top.appendChild(btn(S.voz ? "Voz" : "Voz apagada", "ck-ic", function () { S.voz = !S.voz; guardar(K.voz, S.voz); toast(S.voz ? "Voz activada: se leen los pedidos nuevos" : "Voz apagada", "ok"); if (S.voz) hablarPrueba(); pintarTop(); }));
      top.appendChild(btn(S.mute ? "Silencio" : "Sonido", "ck-ic", function () {
        S.mute = !S.mute; guardar(K.mute, S.mute);
        if (!S.mute) { desbloquearAudio(); desbloquearVoz(false); sonar(true); }
        mostrarAvisoSonido();
        pintarTop();
      }));
      top.appendChild(btn(S.oscuro ? "Claro" : "Oscuro", "ck-ic", function () { S.oscuro = !S.oscuro; guardar(K.tema, S.oscuro ? "oscuro" : "claro"); raiz.classList.toggle("oscuro", S.oscuro); pintarTop(); }));
      if (!ctx.almacen) top.appendChild(btn("Salir", "ck-ic", function () { if (root.confirm("¿Salir de la pantalla de cocina en este equipo?")) { salido = true; clearTimeout(tPoll); clearTimeout(tTick); ctx.salir(); } }));
    }
    function tarjeta(c, e) {
      var p = c.p, x = c.x, a = c.area, listo = e === "Listo", n = ahora();
      var card = h("div", "ck-card" + (listo ? " listo" : "") + (S.nuevos[p.n] ? " nuevo" : ""));
      card.setAttribute("data-r", String((listo ? x.l : x.r) || p.ts || 0)); card.setAttribute("data-e", e);
      if (p.progMs) { card.setAttribute("data-prog", String(p.progMs)); card.setAttribute("data-progtxt", p.prog || ""); }
      var cab = h("div", "ck-cab");
      cab.appendChild(h("b", "", L.etiqueta(p)));
      if (p.canal !== "mesa" && p.nombre) cab.appendChild(h("small", "", p.nombre));
      else if (p.canal === "mesa" && p.mozo) cab.appendChild(h("small", "", "Atiende " + p.mozo));
      if (S.tab === "todas" && areasVisibles().length > 1) cab.appendChild(h("span", "ck-area", nombreArea(a)));
      var t = h("span", "ck-t"); t.setAttribute("data-t", "1"); cab.appendChild(t);
      card.appendChild(cab);
      if (p.prog) { var pr = h("div", "ck-prog"); pr.setAttribute("data-pr", "1"); card.appendChild(pr); }
      var platos = L.platos(x);
      platos.forEach(function (it) {
        var b = btn("", "ck-pl" + (it.ok ? " ok" : ""), function () { if (it.i == null) return; marcar(p, [it], !it.ok); });
        b.title = it.ok ? "Listo: tocar para deshacer" : "Tocar cuando esté listo";
        b.appendChild(h("i", "", it.ok ? "✓" : ""));
        var d = h("div", "ck-it"); d.appendChild(h("span", "", it.c + "×")); d.appendChild(document.createTextNode(it.n)); b.appendChild(d);
        (it.d || []).forEach(function (t2) { b.appendChild(h("div", "ck-d" + (/^Nota:/i.test(t2) ? " nota" : ""), t2)); });
        if (S.pend[p.n + "|" + it.i]) b.appendChild(h("div", "ck-pend", "Por enviar…"));
        card.appendChild(b);
      });
      if (p.notas) card.appendChild(h("div", "ck-obs", "Nota: " + p.notas));
      var otras = (p.orden || []).filter(function (o) { return o !== a; });
      if (otras.length) {
        var o = h("div", "ck-otras"); o.appendChild(document.createTextNode("Otras áreas:"));
        otras.forEach(function (id) { var ok = p.areas[id] ? L.areaLista(p.areas[id]) : p.estados[id] === "Listo"; o.appendChild(h("span", ok ? "ok" : "", (ok ? "✓ " : "falta ") + nombreArea(id).split(",")[0].split(" y ")[0])); });
        card.appendChild(o);
      }
      var acc = h("div", "ck-acc"), faltan = platos.filter(function (it) { return !it.ok && it.i != null; });
      if (!listo && faltan.length > 1) acc.appendChild(btn("✓ TODO LISTO", "ck-go listo", function () { marcar(p, faltan, true); }));
      acc.appendChild(btn("Imprimir", "ck-mini", function () { reimprimir(p, a); }));
      card.appendChild(acc);
      return card;
    }
    function reimprimir(p, a) {
      if (!root.confirm("¿Reimprimir la comanda de " + nombreArea(a) + " del pedido " + L.etiqueta(p) + "?")) return;
      llamar({ accion: "reimprimir", pedido: p.n, area: a }).then(function (r) {
        toast(r && r.ok ? (r.viva === false ? "Enviada a la cola: la impresora está apagada." : "Comanda enviada a imprimir.") : ((r && r.error) || "No se pudo reimprimir."), r && r.ok ? "ok" : "mal");
      }).catch(function () { toast("Sin conexión. Intenta de nuevo.", "mal"); });
    }
    function pintar() {
      if (!vivo()) return;
      raiz.classList.toggle("oscuro", S.oscuro);
      pintarTop();
      cols.innerHTML = "";
      if (!S.d) { cols.appendChild(S.offline ? h("p", "ck-vacio", "Sin conexión") : PG_SPINNER(h("p", "ck-vacio"))); return; }
      var reservas = (S.d.reservas || []).filter(function (r) { return S.tab === "todas" || S.tab === r.area; });
      if (reservas.length) {
        var prev = h("div", "ck-col"); prev.appendChild(h("h2", "", "Preparación reservada"));
        reservas.forEach(function (r) {
          var aviso = h("article", "ck-card");
          var hora = new Date(r.empezar).toLocaleTimeString("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit" });
          aviso.appendChild(h("h3", "", nombreArea(r.area) + " · " + (r.empezarAhora ? "Empezar ahora" : "Empezar a las " + hora)));
          r.platos.forEach(function (plato) { aviso.appendChild(h("p", "ck-d", plato)); });
          prev.appendChild(aviso);
        });
        cols.appendChild(prev);
      }
      var cs = L.tarjetas(S.d.pedidos, S.tab);
      ORDEN_EST.forEach(function (e) {
        var col = h("div", "ck-col"), hd = h("h2", "", e); hd.appendChild(h("span", "", String(cs[e].length)));
        var lista = h("div", "ck-lista");
        if (!cs[e].length) lista.appendChild(h("p", "ck-vacio", e === "Pendiente" ? "Sin pedidos pendientes" : "—"));
        cs[e].forEach(function (c) { lista.appendChild(tarjeta(c, e)); });
        col.appendChild(hd); col.appendChild(lista); cols.appendChild(col);
      });
      tick();
    }
    /* los tiempos se refrescan cada 15 s sin volver a pedir datos */
    function tick() {
      if (!vivo()) return;
      var n = ahora(), tarde = S.d && S.d.tarde || 30;
      Array.prototype.forEach.call(cols.querySelectorAll(".ck-card"), function (card) {
        var e = card.getAttribute("data-e"), r = Number(card.getAttribute("data-r")) || 0, t = card.querySelector("[data-t]"), prog = Number(card.getAttribute("data-prog")) || 0;
        var min = L.minutos(r, n), col = e === "Listo" ? "listo" : (prog ? L.colorProg(Math.round((prog - n) / 60000)) : L.color(min, tarde));
        if (t) { t.textContent = e === "Listo" ? "hace " + L.tiempoTxt(min) : L.tiempoTxt(min); t.className = "ck-t" + (col === "verde" ? "" : " " + col); }
        if (e !== "Listo") card.className = card.className.replace(/\b(ambar|rojo)\b/g, "").trim() + (col === "verde" ? "" : " " + col);
        var pr = card.querySelector("[data-pr]");
        if (pr && prog) {
          var f = Math.round((prog - n) / 60000), cp = L.colorProg(f);
          pr.textContent = "PARA LAS " + card.getAttribute("data-progtxt") + (e === "Listo" ? "" : (f < 0 ? " · atrasado " + L.tiempoTxt(-f) : " · faltan " + L.tiempoTxt(f)));
          pr.className = "ck-prog" + (cp === "verde" ? "" : " " + cp);
        }
      });
      clearTimeout(tTick); tTick = setTimeout(tick, 15000);
    }

    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") { pedirWake(); sondear(); vaciar(); } });
    root.addEventListener("online", function () { sondear(); vaciar(); });
    pintar(); conectado(true); estadoEl.textContent = S.d ? "Datos guardados…" : "Conectando…";
    mostrarAvisoSonido();
    pedirWake(); sondear(); vaciar();
  }
})(typeof window !== "undefined" ? window : this);
