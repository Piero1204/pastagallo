/* Panel de administración · vistas nativas de Configuración (12-dic-2026)
   PGA_V.comercio  Local y horarios      (comercioLeer, comercioGuardarConfig, comercioGuardarVentanas, comercioQrBarra)
   PGA_V.mesas     Mesas y QR + plano    (listarMesas, nuevaMesa, sillasMesa, cambiarCodigoMesa, activarMesa, desactivarQrViejos, guardarPlano)
   PGA_V.ajustes   Ajustes generales     (leerAjustes, guardarAjustes, subirQrPago, guardarTokenGithub, decolectaTokenGuardar, documentoConsultar,
                                          listarComprobantes→sunat, guardarSunatConfig, cambiarClavePanel, dispositivosListar, dispositivoQuitar, panelInicio)
   PGA_V.hojas     Datos (hojas)         (hojasLista, hojasLeer, hojasGuardar; HOJAS_SOLO_VER_ lo manda el servidor como soloVer)
   Mismas acciones de servidor que las secciones antiguas. Los secretos (tokens, clave SOL, contraseñas) nunca se muestran ni se rellenan:
   solo «configurado» y un campo vacío para reemplazar. Cada vista: PGA_V[id] = function (zona, cabecera, C). */
(function () {
  "use strict";
  var V = window.PGA_V = window.PGA_V || {};

  /* ---------- estilos propios (una vez) ---------- */
  function estilos() {
    if (document.getElementById("pgcfg-css")) return;
    var s = document.createElement("style"); s.id = "pgcfg-css";
    s.textContent = [
      ".cfg .campo select,.cfg .campo textarea{width:100%;border:1px solid var(--linea2);border-radius:var(--r2);padding:0 14px;font:500 16px var(--sans);background:var(--sup);color:var(--txt)}",
      ".cfg .campo select{height:46px}",
      ".cfg .campo textarea{height:auto;min-height:88px;padding:10px 14px;resize:vertical}",
      ".cfg .campo small{display:block;color:var(--txt3);font-size:.78rem;margin-top:5px}",
      ".cfg-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 18px}",
      ".cfg-form .ancho{grid-column:1/-1}",
      ".cfg-tabs{margin-bottom:14px;overflow-x:auto;max-width:100%}",
      ".cfg-pie{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:6px}",
      ".cfg-barra{position:sticky;bottom:0;z-index:5;display:flex;gap:12px;align-items:center;justify-content:flex-end;background:var(--sup);border:1px solid var(--linea);border-radius:var(--r);padding:10px 14px;margin-top:12px;box-shadow:var(--sombra)}",
      ".cfg-barra span{margin-right:auto;font-size:.85rem;color:var(--txt2)}",
      ".cfg-tarj{margin-bottom:12px}",
      ".cfg [hidden]{display:none!important}",
      ".cfg-tarj h3{margin:16px 0 0;font-size:.95rem}",
      ".cfg-qr{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}",
      ".cfg-qr__i{border:1px solid var(--linea);border-radius:var(--r2);padding:12px;display:flex;flex-direction:column;gap:8px;align-items:flex-start;background:var(--sup2)}",
      ".cfg-qr__i img{width:132px;height:132px;object-fit:contain;background:#fff;border:1px solid var(--linea);border-radius:8px}",
      ".cfg-mesas{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}",
      ".cfg-mesa{border:1px solid var(--linea);border-radius:var(--r);padding:14px;background:var(--sup);display:flex;flex-direction:column;gap:10px;align-items:center;text-align:center}",
      ".cfg-mesa.off{opacity:.55}",
      ".cfg-mesa h3{font-size:1rem}",
      ".cfg-mesa__qr{width:150px;height:150px;background:#fff;border:1px solid var(--linea);border-radius:8px;display:grid;place-items:center;font-size:.8rem;color:var(--txt3)}",
      ".cfg-mesa__qr img{width:100%;height:100%}",
      ".cfg-mesa__acc{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}",
      ".cfg-mesa__sil{display:flex;gap:8px;align-items:center;font-size:.85rem;color:var(--txt2)}",
      ".cfg-mesa__sil input{width:64px;height:34px;border:1px solid var(--linea2);border-radius:8px;padding:0 8px;font:500 .9rem var(--sans);background:var(--sup)}",
      ".cfg-plano{position:relative;width:100%;aspect-ratio:16/10;min-height:260px;background:var(--sup2);border:1px dashed var(--linea2);border-radius:var(--r);touch-action:none;overflow:hidden}",
      ".cfg-plano.edit{border-color:var(--oro);background:var(--oro-s)}",
      ".cfg-pm{position:absolute;transform:translate(-50%,-50%);display:grid;place-items:center;min-width:48px;min-height:48px;border:1px solid var(--linea2);background:var(--sup);font-weight:700;font-size:.9rem;user-select:none;-webkit-user-select:none}",
      ".cfg-pm.ocup{background:var(--oro-s);border-color:var(--oro);color:var(--vino)}",
      ".cfg-plano.edit .cfg-pm{cursor:grab}",
      ".cfg-pm.f-cuadrada{width:56px;height:56px;border-radius:10px}",
      ".cfg-pm.f-redonda{width:56px;height:56px;border-radius:50%}",
      ".cfg-pm.f-larga{width:104px;height:46px;border-radius:10px}",
      ".cfg-pm.f-vertical{width:46px;height:104px;border-radius:10px}",
      ".cfg-pm.f-barra{width:150px;height:34px;border-radius:6px}",
      ".cfg-hj{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}",
      ".cfg-hj select,.cfg-hj input[type=search]{height:40px;border:1px solid var(--linea2);border-radius:var(--r2);padding:0 12px;font:500 .9rem var(--sans);background:var(--sup);color:var(--txt)}",
      ".cfg-hj__pag{margin-left:auto;display:flex;gap:8px;align-items:center;font-size:.85rem;color:var(--txt2)}",
      ".cfg-hj__t{overflow:auto;max-height:calc(100dvh - 300px);min-height:200px;border:1px solid var(--linea);border-radius:var(--r);background:var(--sup)}",
      ".cfg-hj__t table{border-collapse:separate;border-spacing:0;font-size:.85rem;min-width:100%}",
      ".cfg-hj__t th{position:sticky;top:0;background:var(--sup2);z-index:2;font-size:.74rem;color:var(--txt3);padding:9px 10px;text-align:left;white-space:nowrap;border-bottom:1px solid var(--linea)}",
      ".cfg-hj__t th.n,.cfg-hj__t td.n{position:sticky;left:0;background:var(--sup2);color:var(--txt3);font-size:.74rem;text-align:right;padding:0 8px;z-index:3}",
      ".cfg-hj__t td{border-bottom:1px solid var(--linea);padding:0;vertical-align:top}",
      ".cfg-hj__t td input{width:100%;min-width:120px;max-width:340px;border:0;padding:9px 10px;font:inherit;background:transparent;color:var(--txt)}",
      ".cfg-hj__t td input:focus{outline:2px solid var(--oro);outline-offset:-2px;background:var(--oro-s)}",
      ".cfg-hj__t td input.ok{background:var(--ok-s)}.cfg-hj__t td input.mal{background:var(--mal-s)}",
      ".cfg-hj__t td input[readonly]{color:var(--txt2)}",
      ".cfg-eq{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--linea)}",
      ".cfg-eq:first-of-type{border-top:0}",
      ".cfg-eq small{display:block;color:var(--txt3)}",
      ".cfg-vent{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr);gap:8px 12px;align-items:center}",
      ".cfg-vent input{width:100%;height:38px;border:1px solid var(--linea2);border-radius:8px;padding:0 10px;font:500 .9rem var(--sans);background:var(--sup);color:var(--txt)}",
      ".cfg-vent__h{font-size:.76rem;color:var(--txt3);font-weight:700}",
      ".cfg-vent__q{max-height:440px;overflow:auto;padding-right:4px}",
      "@media (max-width:700px){.cfg-form{grid-template-columns:minmax(0,1fr)}.cfg-vent{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.cfg-vent__n{grid-column:1/-1}.cfg-vent__h{display:none}.cfg-hj__pag{margin-left:0;width:100%}}"
    ].join("\n");
    document.head.appendChild(s);
  }

  /* ---------- piezas ---------- */
  function Aux(C) {
    var h = C.h, A = {};
    A.boton = function (txt, cls, fn) { var b = h("button", cls || "btn"); b.type = "button"; b.appendChild(h("span", null, txt)); b.addEventListener("click", fn); return b; };
    A.tarj = function (titulo, extra) {
      var c = h("section", "tarj cfg-tarj"), hd = h("div", "tarj__c"); hd.appendChild(h("h2", null, titulo));
      if (extra != null) hd.appendChild(typeof extra === "string" ? h("span", "tarj__n", extra) : extra);
      c.appendChild(hd); return c;
    };
    A.nota = function (t) { return h("p", "nota", t); };
    A.err = function () { var e = h("p", "err"); e.setAttribute("role", "alert"); return e; };
    A.chip = function (t, cls) { return h("span", "chip" + (cls ? " " + cls : ""), t); };
    /* campo con etiqueta: {w, i}. tipo: text|number|password|url|tel|area|select (ops=[[valor,texto]]) */
    A.campo = function (et, tipo, val, op) {
      op = op || {};
      var l = h("label", "campo" + (op.ancho ? " ancho" : "")), i;
      l.appendChild(h("span", null, et));
      if (tipo === "area") { i = h("textarea"); i.rows = op.filas || 3; }
      else if (tipo === "select") { i = h("select"); (op.ops || []).forEach(function (o) { var x = h("option", null, o[1]); x.value = o[0]; i.appendChild(x); }); }
      else { i = h("input"); i.type = tipo || "text"; }
      if (op.ph) i.placeholder = op.ph;
      if (op.min != null) i.min = op.min;
      if (op.max != null) i.max = op.max;
      if (op.paso != null) i.step = op.paso;
      if (tipo === "password") { i.autocomplete = "new-password"; i.spellcheck = false; i.setAttribute("autocapitalize", "off"); }
      else if (op.noauto !== false) i.autocomplete = "off";
      if (val != null) i.value = val;
      l.appendChild(i);
      if (op.ayuda) l.appendChild(h("small", null, op.ayuda));
      return { w: l, i: i };
    };
    A.inter = function (t, on, ayuda) {
      var w = h("div"), l = h("label", "inter"), i = h("input");
      i.type = "checkbox"; i.checked = !!on; i.setAttribute("role", "switch");
      l.appendChild(i); l.appendChild(h("i")); l.appendChild(h("span", null, t)); w.appendChild(l);
      if (ayuda) w.appendChild(h("p", "nota", ayuda));
      return { w: w, i: i };
    };
    A.seg = function (ops, val, fn) {
      var g = h("div", "seg cfg-tabs"), bs = {};
      ops.forEach(function (o) {
        var b = h("button", o[0] === val ? "on" : "", o[1]); b.type = "button";
        b.addEventListener("click", function () { Object.keys(bs).forEach(function (k) { bs[k].classList.toggle("on", k === o[0]); }); fn(o[0]); });
        bs[o[0]] = b; g.appendChild(b);
      });
      return g;
    };
    /* ejecuta fn deshabilitando el botón; el error se ve en «err» */
    A.correr = function (b, err, fn) {
      b.disabled = true; if (err) err.textContent = "";
      return Promise.resolve().then(fn).catch(function (e) { var m = String(e && e.message || e); if (err) err.textContent = m; else C.toast(m); })
        .then(function () { b.disabled = false; });
    };
    A.falla = function (caja, e, reintentar) {
      caja.textContent = "";
      var p = h("div", "aviso-err"); p.appendChild(h("p", null, String(e && e.message || e)));
      if (reintentar) p.appendChild(A.boton("Reintentar", "btn", reintentar));
      caja.appendChild(p);
    };
    A.espera = function (caja) { caja.textContent = ""; if (window.PG_SPINNER) caja.appendChild(window.PG_SPINNER(h("div", "vacio pg-espera-inicial"))); else caja.appendChild(h("p", "vacio", "Cargando…")); };
    A.copiar = function (t, msg) {
      if (!t) return;
      var ok = function () { C.toast(msg || "Copiado"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { window.prompt("Copia:", t); });
      else window.prompt("Copia:", t);
    };
    return A;
  }
  function cargarScript(src) {
    return new Promise(function (ok, ko) {
      var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error("No se pudo cargar " + src.split("/").pop() + ".")); };
      document.head.appendChild(s);
    });
  }
  function textoSi(v, porDefectoSi) { var t = String(v == null ? "" : v).trim(); if (t === "") return porDefectoSi ? "SI" : "NO"; return t.toUpperCase() === "SI" ? "SI" : "NO"; }
  function imagenDeSvg(svg) { return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); }
  function imprimirEn(titulo, estiloCss, cuerpoFn, C) {
    var f = document.createElement("iframe"); f.setAttribute("aria-hidden", "true"); f.style.cssText = "position:fixed;width:0;height:0;border:0";
    document.body.appendChild(f);
    var d = f.contentDocument; d.open(); d.write("<!DOCTYPE html><html lang=\"es\"><head><meta charset=\"utf-8\"><title></title><style>" + estiloCss + "</style></head><body></body></html>"); d.close();
    d.title = titulo; cuerpoFn(d, d.body);
    setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { C.toast("No se pudo abrir la impresión."); } setTimeout(function () { f.remove(); }, 2000); }, 350);
  }

  /* =========================================================================================
     LOCAL Y HORARIOS — comercioLeer / comercioGuardarConfig / comercioGuardarVentanas / comercioQrBarra
     ========================================================================================= */
  V.comercio = function (zona, cab, C) {
    estilos(); var A = Aux(C), h = C.h;
    var raiz = h("div", "cfg"); zona.appendChild(raiz);
    function norm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
    function cargar() {
      A.espera(raiz);
      C.llamar("comercioLeer", []).then(pintar).catch(function (e) { A.falla(raiz, e, cargar); });
    }
    function guardarCfg(o) { return C.llamar("comercioGuardarConfig", [o]); }
    function pintar(D) {
      raiz.textContent = "";
      var cfg = D.cfg || {};
      /* ---- pedido programado ---- */
      var t1 = A.tarj("Pedido programado");
      t1.appendChild(A.nota("El cliente elige la hora de recojo o entrega dentro del horario del local. El servidor revisa la hora otra vez al recibir el pedido."));
      var prog = A.inter("Permitir elegir la hora", textoSi(cfg.comercio_programado, true) === "SI");
      var inter = A.campo("Cada cuántos minutos hay horas (5 a 120)", "number", cfg.comercio_prog_intervalo_min || "", { ph: "15", min: 5, max: 120, paso: 1 });
      var antic = A.campo("Anticipación mínima en minutos (0 a 720)", "number", cfg.comercio_prog_anticipacion_min || "", { ph: "30", min: 0, max: 720, paso: 1, ayuda: "Desde el momento del pedido." });
      var cupo = A.campo("Máximo de pedidos por hora (1 a 500)", "number", cfg.comercio_prog_cupo || "", { min: 1, max: 500, paso: 1, ayuda: "Vacío = sin límite." });
      var f1 = h("div", "cfg-form"); f1.appendChild(inter.w); f1.appendChild(antic.w); f1.appendChild(cupo.w);
      var e1 = A.err();
      var g1 = A.boton("Guardar pedido programado", "btn btn--p", function () {
        A.correr(g1, e1, function () {
          function rango(v, a, b, msg) { v = String(v).trim(); if (v !== "" && !(Number(v) >= a && Number(v) <= b)) throw new Error(msg); return v; }
          var o = { comercio_programado: prog.i.checked ? "SI" : "NO",
            comercio_prog_intervalo_min: rango(inter.i.value, 5, 120, "El intervalo de horas va de 5 a 120 minutos."),
            comercio_prog_anticipacion_min: rango(antic.i.value, 0, 720, "La anticipación mínima va de 0 a 720 minutos."),
            comercio_prog_cupo: rango(cupo.i.value, 1, 500, "El cupo por franja va de 1 a 500 pedidos (vacío = sin límite).") };
          return guardarCfg(o).then(function () { C.toast("Pedido programado guardado."); });
        });
      });
      t1.appendChild(prog.w); t1.appendChild(f1); t1.appendChild(e1); t1.appendChild(g1);
      raiz.appendChild(t1);

      /* ---- catálogo por horario ---- */
      var t2 = A.tarj("Catálogo por horario");
      t2.appendChild(A.nota("Escribe la ventana en que se puede pedir un producto o una categoría entera (ej. 12:00-16:00; varias separadas por coma; puede cruzar la medianoche, ej. 22:00-02:00). Los días son opcionales (ej. lun, mar, vie). Vacío = siempre disponible. El cliente solo ve lo que se puede pedir ahora."));
      var vent = A.inter("Aplicar horarios a la carta", textoSi(cfg.comercio_ventanas, true) === "SI");
      var buscar = A.campo("Buscar producto o categoría", "search", "", { ph: "Buscar…" });
      var tabla = h("div", "cfg-vent__q");
      var filas = (D.filas || []).map(function (f) { return { f: f, h: f.horas || "", d: f.dias || "", h0: f.horas || "", d0: f.dias || "" }; });
      function pintarTabla() {
        var q = norm(buscar.i.value); tabla.textContent = "";
        var g = h("div", "cfg-vent");
        ["Qué", "Horas", "Días"].forEach(function (x) { g.appendChild(h("span", "cfg-vent__h", x)); });
        var n = 0;
        filas.forEach(function (r) {
          var f = r.f;
          if (q && norm(f.nombre + " " + (f.seccion || "")).indexOf(q) === -1) return;
          n++;
          var c = h("div", "cfg-vent__n");
          c.appendChild(h(f.tipo === "seccion" ? "b" : "span", null, f.tipo === "seccion" ? "Categoría: " + f.nombre : f.nombre));
          if (f.seccion) c.appendChild(h("p", "nota", f.seccion));
          if (f.otras) c.appendChild(h("p", "nota", "Otras franjas (se editan en la hoja Horarios): " + f.otras));
          var hi = h("input"); hi.placeholder = "12:00-16:00"; hi.value = r.h; hi.autocomplete = "off"; hi.setAttribute("aria-label", "Horas de " + f.nombre);
          var di = h("input"); di.placeholder = "lun, mar"; di.value = r.d; di.autocomplete = "off"; di.setAttribute("aria-label", "Días de " + f.nombre);
          hi.addEventListener("input", function () { r.h = hi.value; }); di.addEventListener("input", function () { r.d = di.value; });
          g.appendChild(c); g.appendChild(hi); g.appendChild(di);
        });
        if (!n) tabla.appendChild(h("p", "vacio", "Nada coincide con la búsqueda.")); else tabla.appendChild(g);
      }
      buscar.i.addEventListener("input", pintarTabla);
      var e2 = A.err();
      var g2 = A.boton("Guardar horarios", "btn btn--p", function () {
        A.correr(g2, e2, function () {
          var cambios = filas.filter(function (r) { return r.h !== r.h0 || r.d !== r.d0; })
            .map(function (r) { return { tipo: r.f.tipo, id: r.f.id, horas: r.h, dias: r.d }; });
          var cambioToggle = (vent.i.checked ? "SI" : "NO") !== textoSi(cfg.comercio_ventanas, true);
          if (!cambios.length && !cambioToggle) { C.toast("No hay cambios."); return; }
          var p = Promise.resolve();
          if (cambioToggle) p = p.then(function () { return guardarCfg({ comercio_ventanas: vent.i.checked ? "SI" : "NO" }); });
          if (cambios.length) p = p.then(function () { return C.llamar("comercioGuardarVentanas", [cambios]); });
          return p.then(function () { C.toast("Horarios guardados."); cargar(); });
        });
      });
      t2.appendChild(vent.w); t2.appendChild(buscar.w); t2.appendChild(tabla); t2.appendChild(e2); t2.appendChild(g2);
      pintarTabla();
      raiz.appendChild(t2);

      /* ---- QR de barra ---- */
      var t3 = A.tarj("QR de barra y mostrador");
      t3.appendChild(A.nota("Imprime este QR y ponlo en la barra: el pedido llega marcado como «barra» y se pide para recoger en el local (necesita que el recojo esté activo en Ajustes generales)."));
      var barra = A.inter("Aceptar pedidos del QR de barra", textoSi(cfg.comercio_barra, true) === "SI");
      var salida = h("div"); salida.style.cssText = "margin-top:12px;text-align:center";
      var e3 = A.err();
      var g3 = A.boton("Guardar", "btn btn--p", function () {
        A.correr(g3, e3, function () { return guardarCfg({ comercio_barra: barra.i.checked ? "SI" : "NO" }).then(function () { C.toast("Guardado."); }); });
      });
      var gq = A.boton("Generar QR de barra", "btn", function () {
        A.correr(gq, e3, function () {
          return C.llamar("comercioQrBarra", []).then(function (r) {
            salida.textContent = "";
            var img = h("img"); img.alt = "QR de barra"; img.width = 220; img.height = 220; img.src = imagenDeSvg(String(r.svg || ""));
            salida.appendChild(img);
            salida.appendChild(A.boton("Imprimir", "btn", function () {
              imprimirEn("QR de barra", "body{text-align:center;font-family:Georgia,serif;margin:20mm}img{width:90mm;height:90mm}",
                function (d, b) { var t = d.createElement("h1"); t.textContent = "Pide desde tu celular"; b.appendChild(t); var i = d.createElement("img"); i.src = img.src; b.appendChild(i); var p = d.createElement("p"); p.textContent = "Escanea y recoge tu pedido en la barra"; b.appendChild(p); }, C);
            }));
          });
        });
      });
      var acc3 = h("div", "cfg-pie"); acc3.appendChild(g3); acc3.appendChild(gq);
      t3.appendChild(barra.w); t3.appendChild(acc3); t3.appendChild(e3); t3.appendChild(salida);
      raiz.appendChild(t3);

      /* ---- reseña y avisos ---- */
      var t4 = A.tarj("Reseña y avisos");
      var res = A.campo("Enlace de reseña de Google (https://…)", "url", cfg.resena_url || "", { ancho: true, ayuda: "Vacío = no se muestra el botón «Déjanos tu reseña»." });
      var aviso = A.campo("Avisar que la cocina cierra (minutos antes, 1 a 180)", "number", cfg.comercio_aviso_cocina_min || "", { ph: "30", min: 1, max: 180, paso: 1, ayuda: "Vacío = sin aviso." });
      var rev = A.inter("Rechazar pedidos de una mesa ya cobrada", textoSi(cfg.comercio_mesa_revocar, true) === "SI", "Si la cuenta se cerró después de abrir el QR, se pide escanear de nuevo.");
      var f4 = h("div", "cfg-form"); f4.appendChild(res.w); f4.appendChild(aviso.w);
      var e4 = A.err();
      var g4 = A.boton("Guardar reseña y avisos", "btn btn--p", function () {
        A.correr(g4, e4, function () {
          var u = res.i.value.trim(); if (u && !/^https:\/\//i.test(u)) throw new Error("El enlace de reseña debe empezar con https://");
          var a = aviso.i.value.trim(); if (a !== "" && !(Number(a) >= 1 && Number(a) <= 180)) throw new Error("El aviso de cierre va de 1 a 180 minutos (vacío = sin aviso).");
          return guardarCfg({ resena_url: u, comercio_aviso_cocina_min: a, comercio_mesa_revocar: rev.i.checked ? "SI" : "NO" }).then(function () { C.toast("Guardado."); });
        });
      });
      t4.appendChild(f4); t4.appendChild(rev.w); t4.appendChild(e4); t4.appendChild(g4);
      raiz.appendChild(t4);
    }
    cargar();
  };

  /* =========================================================================================
     MESAS Y QR — listarMesas, nuevaMesa, sillasMesa, cambiarCodigoMesa, activarMesa, desactivarQrViejos, guardarPlano
     ========================================================================================= */
  V.mesas = function (zona, cab, C) {
    estilos(); var A = Aux(C), h = C.h;
    var tabs = h("div"), cuerpo = h("div", "cfg"), vista = "mesas";
    zona.appendChild(tabs); zona.appendChild(cuerpo);
    var MESAS = [], PLANO = null;
    function pintarTabs() {
      tabs.textContent = "";
      tabs.appendChild(A.seg([["mesas", "Mesas y QR"], ["plano", "Plano del salón"], ["wifi", "Wi-Fi"]], vista, function (v) { vista = v; pintarTabs(); abrir(); }));
    }
    function abrir() { if (vista === "mesas") cargarMesas(); else if (vista === "plano") cargarPlano(); else pintarWifi(); }

    /* ---- mesas y QR ---- */
    function cargarMesas() { A.espera(cuerpo); C.llamar("listarMesas", []).then(function (m) { MESAS = m || []; pintarMesas(); }).catch(function (e) { A.falla(cuerpo, e, cargarMesas); }); }
    function nuevaLista(m) { MESAS = m || []; pintarMesas(); }
    var CODIGOS = null;
    function codigos() { if (window.PG_CODIGOS) return Promise.resolve(window.PG_CODIGOS); if (!CODIGOS) CODIGOS = cargarScript("/tienda-codigos.js").then(function () { return window.PG_CODIGOS; }); return CODIGOS; }
    function qrDe(link) { return codigos().then(function (G) { return imagenDeSvg(G.qrSvg(link, { px: 300, margen: 2, ecc: "M" })); }); }
    function pintarMesas() {
      cuerpo.textContent = "";
      var activas = MESAS.filter(function (m) { return m.activa; });
      var asientos = activas.reduce(function (a, m) { return a + (m.sillas || 0); }, 0), sinSillas = activas.filter(function (m) { return !m.sillas; }).length;
      var k = h("section", "kpis kpis--3");
      [["Mesas activas", String(activas.length), "de " + MESAS.length], ["Asientos", String(asientos), sinSillas ? "faltan sillas en " + sinSillas + " mesa(s)" : "capacidad del local"], ["QR", MESAS.some(function (m) { return m.viejoActivo; }) ? "Viejos activos" : "Solo nuevos", ""]].forEach(function (x) {
        var c = h("div", "kpi"); c.appendChild(h("div", "kpi__e", x[0])); c.appendChild(h("div", "kpi__v", x[1])); if (x[2]) c.appendChild(h("div", "kpi__d", x[2])); k.appendChild(c);
      });
      cuerpo.appendChild(k);
      var t = A.tarj("Mesas");
      t.appendChild(A.nota("Cada mesa tiene un código secreto en su QR. Si alguien lo copia y hace pedidos falsos, pulsa «Cambiar código» y reimprime solo ese QR."));
      if (sinSillas) t.appendChild(A.nota("Faltan sillas por configurar en " + sinSillas + " mesa(s): los reportes de ocupación de asientos las necesitan."));
      if (MESAS.some(function (m) { return !m.link; })) { var av = h("p", "aviso-err"); av.appendChild(h("p", null, "Falta el «Link público de la carta» en Ajustes generales › Conexiones. Sin él no se pueden generar los QR.")); t.appendChild(av); }
      var e = A.err();
      var acc = h("div", "cfg-pie");
      var bn = A.boton("Agregar mesa", "btn btn--p", function () {
        A.correr(bn, e, function () { return C.llamar("nuevaMesa", [""]).then(function (m) { nuevaLista(m); C.toast("Mesa " + m[m.length - 1].mesa + " agregada"); }); });
      });
      var bi = A.boton("Imprimir QR", "btn", function () { A.correr(bi, e, imprimirQr); });
      acc.appendChild(bn); acc.appendChild(bi);
      if (MESAS.some(function (m) { return m.viejoActivo; })) {
        var bv = A.boton("Ya puse los QR nuevos: desactivar los viejos", "btn", function () {
          if (!window.confirm("¿Ya están colocados los QR nuevos en todas las mesas?\n\nLos QR viejos dejarán de funcionar al instante.")) return;
          A.correr(bv, e, function () { return C.llamar("desactivarQrViejos", []).then(function (m) { nuevaLista(m); C.toast("QR viejos desactivados"); }); });
        });
        t.appendChild(A.nota("Las mesas ya tienen QR nuevos (enlace de 20 caracteres al azar). Los QR impresos antes siguen funcionando para no cortar la atención. Cuando tengas los nuevos colocados, desactiva los viejos."));
        acc.appendChild(bv);
      }
      t.appendChild(acc); t.appendChild(e);
      cuerpo.appendChild(t);
      var rej = h("div", "cfg-mesas"); cuerpo.appendChild(rej);
      if (!MESAS.length) rej.appendChild(h("p", "vacio", "Todavía no hay mesas."));
      MESAS.forEach(function (m) {
        var c = h("div", "cfg-mesa" + (m.activa ? "" : " off"));
        c.appendChild(h("h3", null, "Mesa " + m.mesa + (m.activa ? "" : " · inactiva")));
        var qr = h("div", "cfg-mesa__qr"); c.appendChild(qr);
        if (m.link) qrDe(m.link).then(function (src) { var i = h("img"); i.alt = "QR de la mesa " + m.mesa; i.src = src; qr.textContent = ""; qr.appendChild(i); m._qr = src; }).catch(function () { qr.textContent = "QR no disponible"; });
        else qr.textContent = "Sin link";
        var sl = h("label", "cfg-mesa__sil"); sl.appendChild(h("span", null, "Sillas"));
        var si = h("input"); si.type = "number"; si.min = 0; si.max = 40; si.step = 1; si.value = m.sillas || ""; si.setAttribute("aria-label", "Sillas de la mesa " + m.mesa);
        si.addEventListener("change", function () {
          var n = Math.floor(Number(si.value) || 0); if (n < 0 || n > 40) { C.toast("Sillas: un número entre 0 y 40."); si.value = m.sillas || ""; return; }
          si.disabled = true;
          C.llamar("sillasMesa", [m.mesa, n]).then(function (x) { nuevaLista(x); C.toast("Sillas guardadas"); }).catch(function (er) { si.disabled = false; C.toast(String(er && er.message || er)); });
        });
        sl.appendChild(si); c.appendChild(sl);
        var ac = h("div", "cfg-mesa__acc");
        ac.appendChild(A.boton("Copiar link", "btn btn--chico", function () { A.copiar(m.link, "Link copiado"); }));
        var bc = A.boton("Cambiar código", "btn btn--chico", function () {
          if (!window.confirm("El QR impreso de la mesa " + m.mesa + " dejará de funcionar. ¿Continuar?")) return;
          A.correr(bc, null, function () { return C.llamar("cambiarCodigoMesa", [m.mesa]).then(function (x) { nuevaLista(x); C.toast("Código cambiado: reimprime este QR"); }); });
        });
        var ba = A.boton(m.activa ? "Desactivar" : "Activar", "btn btn--chico", function () {
          A.correr(ba, null, function () { return C.llamar("activarMesa", [m.mesa, !m.activa]).then(nuevaLista); });
        });
        ac.appendChild(bc); ac.appendChild(ba); c.appendChild(ac);
        rej.appendChild(c);
      });
    }
    function imprimirQr() {
      var activas = MESAS.filter(function (m) { return m.activa && m.link; });
      if (!activas.length) throw new Error("No hay mesas activas con link.");
      return Promise.all(activas.map(function (m) { return m._qr ? m._qr : qrDe(m.link); })).then(function (srcs) {
        imprimirEn("QR de las mesas", "@page{size:A4;margin:10mm}body{font-family:Georgia,serif;margin:0}.g{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.c{border:1px solid #a9803f;padding:8mm;text-align:center;page-break-inside:avoid}.c h2{margin:0 0 4mm;color:#4a1519;font-size:24px}.c p{margin:3mm 0 0;font-size:13px;color:#555}.c img{width:52mm;height:52mm}",
          function (d, b) {
            var g = d.createElement("div"); g.className = "g"; b.appendChild(g);
            activas.forEach(function (m, i) {
              var c = d.createElement("div"); c.className = "c";
              var t = d.createElement("h2"); t.textContent = "Mesa " + m.mesa; c.appendChild(t);
              var im = d.createElement("img"); im.src = srcs[i]; c.appendChild(im);
              var p = d.createElement("p"); p.textContent = "Escanea para ver la carta y hacer tu pedido · Scan to see the menu and order"; c.appendChild(p);
              g.appendChild(c);
            });
          }, C);
      });
    }

    /* ---- plano del salón ---- */
    var FORMAS = ["cuadrada", "redonda", "larga", "vertical", "barra"];
    function posDefecto(i) { return { x: 7 + (i % 8) * 12.3, y: 14 + Math.floor(i / 8) * 26 }; }
    function cargarPlano() {
      A.espera(cuerpo);
      C.llamar("listarPedidos", ["activos"]).then(function (r) {
        if (!r || !r.salon) throw new Error("El plano no está disponible en este momento.");
        PLANO = { mesas: (r.salon.mesas || []).filter(function (m) { return m.activa && !m.llevar; }), edit: false };
        pintarPlano();
      }).catch(function (e) { A.falla(cuerpo, e, cargarPlano); });
    }
    function pintarPlano() {
      cuerpo.textContent = "";
      var t = A.tarj("Plano del salón");
      t.appendChild(A.nota("Pulsa «Editar plano» para arrastrar cada mesa a su lugar; un toque sobre una mesa cambia su forma. Cada cambio se guarda al soltar."));
      var e = A.err();
      var p = h("div", "cfg-plano" + (PLANO.edit ? " edit" : "")); p.setAttribute("role", "group"); p.setAttribute("aria-label", "Plano de mesas");
      var be = A.boton(PLANO.edit ? "Terminar edición" : "Editar plano", PLANO.edit ? "btn btn--p" : "btn", function () {
        if (!PLANO.edit) {
          var faltan = PLANO.mesas.some(function (m) { return m.x == null || m.y == null; });
          PLANO.mesas.forEach(function (m, i) { if (m.x == null || m.y == null) { var d = posDefecto(i); m.x = d.x; m.y = d.y; } });
          if (faltan) { A.correr(be, e, function () { return C.llamar("guardarPlano", [PLANO.mesas.map(function (m) { return { mesa: m.mesa, x: m.x, y: m.y, forma: m.forma || "" }; })]).then(function () { PLANO.edit = true; pintarPlano(); }); }); return; }
        }
        PLANO.edit = !PLANO.edit; pintarPlano();
      });
      t.appendChild(be); t.appendChild(e);
      PLANO.mesas.forEach(function (m, i) {
        var x = m.x, y = m.y; if (x == null || y == null) { var d = posDefecto(i); x = d.x; y = d.y; }
        var n = h("div", "cfg-pm f-" + (FORMAS.indexOf(m.forma) >= 0 ? m.forma : "cuadrada") + (m.estado && m.estado !== "libre" ? " ocup" : ""), String(m.mesa));
        n.style.left = x + "%"; n.style.top = y + "%"; n.title = "Mesa " + m.mesa;
        if (PLANO.edit) n.setAttribute("role", "button");
        n.addEventListener("pointerdown", function (ev) {
          if (!PLANO.edit) return;
          ev.preventDefault(); try { n.setPointerCapture(ev.pointerId); } catch (x2) {}
          var r = p.getBoundingClientRect(), movido = false, x0 = ev.clientX, y0 = ev.clientY;
          function mover(e2) {
            if (Math.abs(e2.clientX - x0) + Math.abs(e2.clientY - y0) > 5) movido = true;
            if (!movido) return;
            m.x = Math.round(Math.max(3, Math.min(97, (e2.clientX - r.left) / r.width * 100)));
            m.y = Math.round(Math.max(4, Math.min(96, (e2.clientY - r.top) / r.height * 100)));
            n.style.left = m.x + "%"; n.style.top = m.y + "%";
          }
          function soltar() {
            n.removeEventListener("pointermove", mover); n.removeEventListener("pointerup", soltar); n.removeEventListener("pointercancel", soltar);
            if (m.x == null) { m.x = x; m.y = y; }
            if (!movido) { var nf = FORMAS[(FORMAS.indexOf(m.forma || "cuadrada") + 1) % FORMAS.length]; n.classList.remove("f-" + (m.forma || "cuadrada")); m.forma = nf; n.classList.add("f-" + nf); }
            C.llamar("guardarPlano", [[{ mesa: m.mesa, x: m.x, y: m.y, forma: m.forma || "" }]]).catch(function (er) { e.textContent = String(er && er.message || er); });
          }
          n.addEventListener("pointermove", mover); n.addEventListener("pointerup", soltar); n.addEventListener("pointercancel", soltar);
        });
        p.appendChild(n);
      });
      if (!PLANO.mesas.length) p.appendChild(h("p", "vacio", "No hay mesas activas para mostrar."));
      t.appendChild(p);
      cuerpo.appendChild(t);
    }

    /* ---- Wi-Fi ---- */
    function pintarWifi() {
      cuerpo.textContent = "";
      var t = A.tarj("Wi-Fi para la mesa");
      t.appendChild(A.nota("La red y la clave del Wi-Fi se guardan en la hoja Config (wifi_red, wifi_clave y, si el router tiene una red por zona, wifi_mesas con el formato «1-5=Red A|clave A; 6-12=Red B|clave B»). Solo se muestran al cliente que escanea el QR válido de su mesa; no se publican en la carta. Sin wifi_red no se muestra nada."));
      var f = C.h("div", "form"), campos = {}, base = {};
      [["wifi_red", "Red (nombre del Wi-Fi)"], ["wifi_clave", "Clave"], ["wifi_mesas", "Por zona (opcional): 1-5=Red A|clave A; 6-12=Red B|clave B"]].forEach(function (x) {
        var l = C.h("label", "campo"), i = C.h("input"), secreto = x[0] !== "wifi_red";
        l.appendChild(C.h("span", null, x[1]));
        i.type = secreto ? "password" : "text"; i.maxLength = 300; i.autocomplete = secreto ? "new-password" : "off";
        i.disabled = true; campos[x[0]] = i; l.appendChild(i); f.appendChild(l);
        if (secreto) {
          var mostrar = A.boton("Mostrar", "btn btn--chico", function () {
            var visible = i.type === "password";
            i.type = visible ? "text" : "password";
            mostrar.textContent = visible ? "Ocultar" : "Mostrar";
            mostrar.setAttribute("aria-label", mostrar.textContent + " " + x[1]);
          });
          mostrar.setAttribute("aria-label", "Mostrar " + x[1]); f.appendChild(mostrar);
        }
      });
      var msg = C.h("p", "nota"), g = A.boton("Guardar Wi-Fi", "btn btn--p", function () {
        var o = {};
        Object.keys(campos).forEach(function (k) { var v = campos[k].value.trim(); if (v !== base[k]) o[k] = v; });
        if (!Object.keys(o).length) return;
        A.correr(g, msg, function () {
          return C.llamar("guardarAjustes", [o]).then(function () {
            Object.assign(base, o); C.toast("Wi-Fi guardado");
          });
        });
      });
      g.disabled = true;
      f.appendChild(g); f.appendChild(msg); t.appendChild(f); cuerpo.appendChild(t);
      C.llamar("leerAjustes", []).then(function (a) {
        Object.keys(campos).forEach(function (k) {
          campos[k].value = (a && a[k]) || ""; base[k] = campos[k].value.trim(); campos[k].disabled = false;
        });
        g.disabled = false;
      }).catch(function (e) { msg.textContent = (e && e.message) || "No se pudo leer."; });
    }
    pintarTabs(); abrir();
  };

  /* =========================================================================================
     AJUSTES GENERALES
     ========================================================================================= */
  var GRUPOS_AJ = [
    ["Cobros (Yape, Plin y transferencia)", [["yape_numero", "Número de Yape"], ["yape_titular", "Nombre que aparece en Yape"], ["plin_numero", "Número de Plin"], ["plin_titular", "Nombre que aparece en Plin"], ["banco_nombre", "Banco (ej.: Interbank)"], ["banco_moneda", "Moneda (ej.: PEN)"], ["banco_cuenta", "N.° de cuenta (solo dígitos)"], ["banco_cci", "CCI (20 dígitos)"], ["banco_titular", "Titular de la cuenta"], ["banco_texto", "Instrucciones adicionales para la transferencia (opcional)", "area"]],
      "Los datos de la cuenta se muestran al cliente con un botón de copiar para la cuenta y otro para el CCI. Cada cambio queda en la hoja Auditoría. El cliente de delivery o recojo ve estos datos al elegir cómo pagar y puede subir la captura. El pedido llega como «PAGO POR VERIFICAR»: el ticket sale igual en la impresora, marcado «POR CONFIRMAR PAGO» (con el monto a cobrar), y al tocar «Pago recibido» solo cambia el estado (no se reimprime).", "pedidos"],
    ["Pedidos", [["minutos_alerta", "Minutos para marcar un pedido como atrasado (tarjeta roja parpadeante y sonido)"], ["pedidos_activos", "Recibir pedidos por la web", "si"], ["pedidos_mesa_activos", "Pedidos desde la mesa (QR)", "si"], ["recojo_activo", "Permitir recojo en local", "si"], ["cocina_extra_llevar_min", "Minutos extra tras el cierre para recibir SOLO llevar y delivery (ej. 15 = hasta las 23:15 si cierras a las 23:00; vacío o 0 = sin extra; el salón no cambia)"], ["pedidos_fuera_de_horario", "Aceptar pedidos programados estando cerrado", "si"], ["descuento_max_pct", "Descuento máximo permitido por pedido, en % (vacío = sin tope)"], ["descuento_sin_limite", "Quiénes pueden dar más descuento que el tope: correos o nombres de usuario separados por coma"], ["pago_obligatorio", "Exigir que el cliente elija un método de pago (si lo apagas, puede pedir sin elegir y coordinan el pago después)", "si"], ["metodos_pago", "Métodos de pago para DELIVERY y RECOJO (pago anticipado, sin efectivo). Ej.: Yape, Plin, Transferencia"], ["metodos_pago_mesa", "Métodos de pago en el SALÓN (al pedir la cuenta). Ej.: Efectivo, Yape, Plin, Tarjeta (en el salón no se ofrece transferencia)"], ["comprobantes", "Comprobantes que puede pedir el cliente: Boleta, Factura (en Nuevo RUS solo Boleta; vacío = no se ofrece)"], ["texto_delivery", "Texto sobre el costo de delivery", "area"]], null, "pedidos"],
    ["Horario", [["horario_texto", "Texto del horario para el cliente"], ["cerrado_texto", "Texto de días cerrados"], ["horario_lunes", "Lunes"], ["horario_martes", "Martes"], ["horario_miercoles", "Miércoles"], ["horario_jueves", "Jueves"], ["horario_viernes", "Viernes"], ["horario_sabado", "Sábado"], ["horario_domingo", "Domingo"]], "Formato 18:00-23:00 o la palabra cerrado. La web detecta sola si está abierto.", "negocio"],
    ["Negocio", [["nombre", "Nombre"], ["desde", "Texto bajo el logo"], ["direccion", "Dirección"], ["telefono", "Teléfono visible"], ["whatsapp", "WhatsApp (51 + número, sin espacios)"], ["mensaje_whatsapp", "Mensaje inicial de WhatsApp"], ["instagram", "Instagram (sin @)"], ["tiktok", "TikTok (sin @)"], ["facebook_url", "Link de Facebook"]], null, "negocio"],
    ["Nuestra historia", [["historia_eyebrow", "Título pequeño"], ["historia_titulo", "Título"], ["historia_texto", "Texto (párrafos separados por una línea en blanco)", "area"]], null, "negocio"],
    ["Inglés", [["horario_texto_en", "Horario en inglés"], ["cerrado_texto_en", "Días cerrados en inglés"], ["texto_delivery_en", "Texto de delivery en inglés", "area"], ["historia_eyebrow_en", "Título pequeño de la historia"], ["historia_titulo_en", "Título de la historia"], ["historia_texto_en", "Historia en inglés", "area"]], "Lo que ve un cliente que cambia la carta a inglés.", "negocio"],
    ["Conexiones", [["sitio_url", "Link público de la carta (ej.: https://pastagallo.pages.dev)"], ["api_url", "URL de la aplicación web de Apps Script (termina en /exec)"], ["github_repo", "Repositorio de GitHub (usuario/repositorio)"], ["github_rama", "Rama de GitHub"], ["admins", "Correos extra con acceso al panel (separados por comas)"]], "Quien sea editor de este Google Sheets también puede usar el panel.", "conexiones"]
  ];
  var TABS_AJ = [["negocio", "Negocio"], ["pedidos", "Pedidos y cobros"], ["conexiones", "Conexiones"], ["sunat", "Facturación SUNAT"], ["acceso", "Acceso al panel"]];

  V.ajustes = function (zona, cab, C) {
    estilos(); var A = Aux(C), h = C.h;
    var tabs = h("div"), panes = {}, activo = "negocio", cuerpo = h("div", "cfg");
    zona.appendChild(tabs); zona.appendChild(cuerpo);
    TABS_AJ.forEach(function (t) { var p = h("div"); p.hidden = t[0] !== activo; panes[t[0]] = p; cuerpo.appendChild(p); });
    var INFO = {}, CAMPOS = {}, BASE = {}, cargadoSunat = false, cargadoAcceso = false;
    var barra = h("div", "cfg-barra"), barraTxt = h("span", null, "Sin cambios"), barraErr = A.err();
    function pintarTabs() {
      tabs.textContent = "";
      tabs.appendChild(A.seg(TABS_AJ, activo, function (t) {
        activo = t; Object.keys(panes).forEach(function (k) { panes[k].hidden = k !== t; });
        barra.hidden = !(t === "negocio" || t === "pedidos" || t === "conexiones");
        if (t === "sunat" && !cargadoSunat) { cargadoSunat = true; cargarSunat(); }
        if (t === "acceso" && !cargadoAcceso) { cargadoAcceso = true; pintarAcceso(); }
      }));
    }
    function valorCampo(clave) { var c = CAMPOS[clave]; return c.i.type === "checkbox" ? (c.i.checked ? "SI" : "NO") : c.i.value; }
    function cambios() {
      var o = {}; Object.keys(CAMPOS).forEach(function (k) { if (valorCampo(k) !== BASE[k]) o[k] = valorCampo(k); }); return o;
    }
    function marcar() { var n = Object.keys(cambios()).length; barraTxt.textContent = n ? n + (n === 1 ? " cambio sin guardar" : " cambios sin guardar") : "Sin cambios"; bg.disabled = !n; }
    var bg = A.boton("Guardar ajustes", "btn btn--p", function () {
      var o = cambios(); if (!Object.keys(o).length) return;
      A.correr(bg, barraErr, function () {
        return C.llamar("guardarAjustes", [o]).then(function () {
          Object.keys(o).forEach(function (k) { BASE[k] = o[k]; });
          marcar(); C.toast("Ajustes guardados y publicados.");
        });
      });
    });
    barra.appendChild(barraTxt); barra.appendChild(bg);
    var barraWrap = h("div"); barraWrap.appendChild(barraErr);

    A.espera(panes.negocio);
    C.llamar("leerAjustes", []).then(function (a) {
      Object.keys(panes).forEach(function (k) { panes[k].textContent = ""; });
      GRUPOS_AJ.forEach(function (g) {
        var t = A.tarj(g[0]); if (g[2]) t.appendChild(A.nota(g[2]));
        var f = h("div", "cfg-form");
        g[1].forEach(function (c) {
          var clave = c[0], tipo = c[2], val = a[clave], o;
          if (tipo === "si" || tipo === "si1") {
            var on = textoSi(val, tipo === "si1") === "SI"; o = A.inter(c[1], on); o.w.classList.add("ancho");
            BASE[clave] = on ? "SI" : "NO";
          } else {
            var esMin = clave === "minutos_alerta", v = esMin ? (val || 45) : (val == null ? "" : val);
            o = A.campo(c[1], tipo === "area" ? "area" : (esMin ? "number" : "text"), v, { ancho: tipo === "area" || /^(metodos_pago|metodos_pago_mesa|comprobantes|cocina_extra_llevar_min|descuento_sin_limite|minutos_alerta)/.test(clave), min: esMin ? 5 : null, max: esMin ? 240 : null });
            BASE[clave] = String(v);
          }
          CAMPOS[clave] = o; o.i.addEventListener("input", marcar); o.i.addEventListener("change", marcar);
          f.appendChild(o.w);
        });
        t.appendChild(f); panes[g[3]].appendChild(t);
        if (/^Cobros/.test(g[0])) panes.pedidos.appendChild(tarjetaQr(a));
      });
      /* conexiones: tokens (nunca se muestran) */
      panes.conexiones.appendChild(tarjetaGithub());
      panes.conexiones.appendChild(tarjetaDecolecta());
      marcar(); cuerpo.appendChild(barraWrap); cuerpo.appendChild(barra);
      C.llamar("panelInicio", []).then(function (i) { INFO = i || {}; estadoGithub(); }).catch(function () {});
    }).catch(function (e) { A.falla(panes.negocio, e, function () { C.ir("config", false, "ajustes"); }); });
    pintarTabs();

    /* ---- QR de pago ---- */
    function reducir(file, max, calidad) {
      return new Promise(function (ok, ko) {
        var r = new FileReader();
        r.onerror = function () { ko(new Error("No se pudo leer la imagen.")); };
        r.onload = function () {
          var img = new Image();
          img.onerror = function () { ko(new Error("El archivo no es una imagen válida.")); };
          img.onload = function () {
            var esc = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
            c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
            var cx = c.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(img, 0, 0, c.width, c.height);
            ok(c.toDataURL("image/jpeg", calidad));
          };
          img.src = r.result;
        };
        r.readAsDataURL(file);
      });
    }
    function urlFoto(ruta) {
      if (!ruta) return "";
      if (/^(https?:|data:)/.test(ruta)) return ruta;
      if (INFO.repo) return "https://raw.githubusercontent.com/" + INFO.repo + "/" + (INFO.rama || "main") + "/" + ruta;
      return "";
    }
    function tarjetaQr(a) {
      var t = A.tarj("QR de pago");
      t.appendChild(A.nota("Sube el QR de cada aplicación. Al elegir Yape o Plin se muestra el QR y el número de ese método. Son públicos a propósito: el cliente los escanea."));
      var g = h("div", "cfg-qr");
      [["plin", "Plin"], ["yape", "Yape"], ["transferencia", "transferencia (opcional)"]].forEach(function (m) {
        var it = h("div", "cfg-qr__i"), ruta = a[m[0] + "_qr"];
        it.appendChild(h("b", null, "QR de " + m[1]));
        var img = h("img"); img.alt = "QR de " + m[1]; var vacio = h("span", "nota", "Sin QR");
        function mostrar(src) { if (src) { img.src = src; img.hidden = false; vacio.hidden = true; } else { img.hidden = true; vacio.hidden = false; } }
        mostrar(urlFoto(ruta));
        var inp = h("input"); inp.type = "file"; inp.accept = "image/*"; inp.setAttribute("aria-label", "Subir QR de " + m[1]);
        var err = A.err();
        inp.addEventListener("change", function () {
          var file = inp.files && inp.files[0]; if (!file) return;
          err.textContent = ""; C.toast("Subiendo el QR de " + m[1] + "…");
          reducir(file, 900, 0.92).then(function (d) { mostrar(d); return C.llamar("subirQrPago", [m[0], d]); })
            .then(function () { C.toast("QR de " + m[1] + " guardado. La web se actualiza en 1 a 2 minutos."); })
            .catch(function (e) { err.textContent = String(e && e.message || e); }).then(function () { inp.value = ""; });
        });
        var q = A.boton("Quitar", "btn btn--chico", function () {
          if (!window.confirm("¿Quitar el QR de " + m[1] + " de la web?")) return;
          A.correr(q, err, function () { return C.llamar("subirQrPago", [m[0], ""]).then(function () { mostrar(""); C.toast("QR quitado"); }); });
        });
        it.appendChild(img); it.appendChild(vacio); it.appendChild(inp); it.appendChild(q); it.appendChild(err); g.appendChild(it);
      });
      t.appendChild(g); return t;
    }

    /* ---- GitHub ---- */
    var estGh = h("span");
    function estadoGithub() { estGh.textContent = ""; estGh.appendChild(A.chip(INFO.tokenListo ? "GitHub conectado" : "GitHub sin conectar", INFO.tokenListo ? "ok" : "aviso")); }
    function tarjetaGithub() {
      var t = A.tarj("Conexión con GitHub", estGh); estadoGithub();
      t.appendChild(A.nota("Sirve para publicar la carta y subir fotos. El token empieza con github_pat_… y necesita permiso «Contents: Read and write» sobre el repositorio. Se guarda en el servidor y no se vuelve a mostrar."));
      var tk = A.campo("Token de GitHub", "password", "", { ph: "Pega aquí el token. No se vuelve a mostrar." });
      var e = A.err();
      var b = A.boton("Guardar y verificar token", "btn btn--p", function () {
        var v = tk.i.value.trim(); if (!v) { e.textContent = "Pega el token primero."; return; }
        A.correr(b, e, function () { return C.llamar("guardarTokenGithub", [v]).then(function (r) { tk.i.value = ""; INFO.tokenListo = true; estadoGithub(); C.toast(r && r.mensaje || "Token guardado y verificado."); }); });
      });
      var q = A.boton("Desconectar GitHub", "btn btn--mal", function () {
        if (!window.confirm("Se borra el token de GitHub: no se podrá publicar la carta ni subir fotos hasta pegar otro. ¿Continuar?")) return;
        A.correr(q, e, function () { return C.llamar("guardarTokenGithub", [""]).then(function () { INFO.tokenListo = false; estadoGithub(); C.toast("Token borrado."); }); });
      });
      var p = h("div", "cfg-pie"); p.appendChild(b); p.appendChild(q);
      t.appendChild(tk.w); t.appendChild(p); t.appendChild(e); return t;
    }

    /* ---- Decolecta (DNI / RUC) ---- */
    function tarjetaDecolecta() {
      var t = A.tarj("Búsqueda automática de DNI y RUC");
      t.appendChild(A.nota("Al escribir un DNI sale el nombre y con un RUC la razón social y la dirección, en el panel local, el mozo y la tienda. Usa Decolecta (gratis hasta 1 000 consultas al mes): crea tu cuenta en decolecta.com, copia el token y pégalo aquí. Lo ya consultado se guarda y no gasta consultas. El token no se vuelve a mostrar."));
      var tk = A.campo("Token de Decolecta", "password", "", { ph: "Pega aquí el token. No se vuelve a mostrar." });
      var e = A.err();
      var b = A.boton("Guardar token", "btn btn--p", function () {
        var v = tk.i.value.trim(); if (!v) { e.textContent = "Pega el token primero."; return; }
        A.correr(b, e, function () { return C.llamar("decolectaTokenGuardar", [v]).then(function (r) { if (r && r.ok === false) throw new Error(r.error || "Ingresa un token válido."); tk.i.value = ""; C.toast("Token guardado. Prueba con un DNI."); }); });
      });
      var pr = A.campo("Probar con un DNI (8 dígitos) o RUC (11)", "text", "", { ph: "DNI o RUC" }), res = h("p", "nota");
      var tm = 0;
      pr.i.addEventListener("input", function () {
        var n = pr.i.value.replace(/\D/g, ""); clearTimeout(tm);
        if (n.length !== 8 && n.length !== 11) { res.textContent = ""; return; }
        res.textContent = "Consultando…";
        tm = setTimeout(function () {
          C.llamar("documentoConsultar", [n]).then(function (r) { res.textContent = r && r.ok ? (r.razon || r.nombre || "Encontrado") + (r.direccion ? " · " + r.direccion : "") : (r && r.error) || "No encontrado"; })
            .catch(function (x) { res.textContent = String(x && x.message || x); });
        }, 300);
      });
      t.appendChild(tk.w); t.appendChild(b); t.appendChild(e); t.appendChild(pr.w); t.appendChild(res); return t;
    }

    /* ---- SUNAT ---- */
    function cargarForge() {
      if (window.forge) return Promise.resolve(window.forge);
      return cargarScript("https://cdnjs.cloudflare.com/ajax/libs/forge/1.3.1/forge.min.js").then(function () { if (!window.forge) throw new Error("No se pudo cargar el lector de certificados."); return window.forge; });
    }
    function leerP12(inp, pass) {
      var file = inp.files && inp.files[0];
      if (!file) return Promise.resolve(null);
      if (!pass.value) return Promise.reject(new Error("Escribe la contraseña del certificado."));
      return Promise.all([cargarForge(), new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { ko(new Error("No se pudo leer el archivo.")); }; r.readAsArrayBuffer(file); })]).then(function (x) {
        var forge = x[0], bytes = new Uint8Array(x[1]), bin = "";
        for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        var p12;
        try { p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(bin), false, pass.value); }
        catch (e) { throw new Error(/mac|password|invalid/i.test(String(e && e.message)) ? "La contraseña del certificado no es correcta." : "No se pudo abrir el certificado: " + (e && e.message || e)); }
        var O = forge.pki.oids, bags = (p12.getBags({ bagType: O.pkcs8ShroudedKeyBag })[O.pkcs8ShroudedKeyBag] || []).concat(p12.getBags({ bagType: O.keyBag })[O.keyBag] || []);
        var key = bags.length ? bags[0].key : null;
        if (!key || !key.n) throw new Error("El archivo no trae la llave privada (descárgalo de nuevo de SUNAT como .p12 o .pfx).");
        var certs = (p12.getBags({ bagType: O.certBag })[O.certBag] || []).map(function (b) { return b.cert; }).filter(Boolean);
        var cert = certs.filter(function (c) { return c.publicKey && c.publicKey.n && c.publicKey.n.equals(key.n); })[0];
        if (!cert) throw new Error("El certificado no corresponde a la llave del archivo.");
        if (cert.validity.notAfter < new Date()) throw new Error("El certificado está vencido.");
        var pem = forge.pki.privateKeyInfoToPem(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(key))).replace(/\r/g, "");
        var b64 = forge.util.encode64(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes());
        var cn = cert.subject.getField("CN"), venc = cert.validity.notAfter;
        return { key: pem, cert: b64, info: (cn ? cn.value : "certificado") + " · vence " + ("0" + venc.getDate()).slice(-2) + "/" + ("0" + (venc.getMonth() + 1)).slice(-2) + "/" + venc.getFullYear() };
      });
    }
    function cargarSunat() {
      var P = panes.sunat; A.espera(P);
      C.llamar("listarComprobantes", []).then(function (r) { pintarSunat((r && r.sunat) || {}); }).catch(function (e) { cargadoSunat = false; A.falla(P, e, function () { cargadoSunat = true; cargarSunat(); }); });
    }
    function pintarSunat(S) {
      var P = panes.sunat; P.textContent = "";
      var t = A.tarj("Facturación electrónica (SUNAT)", A.chip({ apagado: "Apagado", beta: "Pruebas", produccion: "Real" }[S.modo] || "Apagado", S.modo === "produccion" ? "ok" : S.modo === "beta" ? "aviso" : ""));
      t.appendChild(A.nota("APAGADO: se emite en SOL y aquí solo se registra. PRUEBAS: envía al ambiente de pruebas de SUNAT (sin validez). REAL: comprobantes válidos; necesita el certificado digital y el usuario secundario SOL."));
      var F = {}, f = h("div", "cfg-form");
      function c(clave, et, tipo, op) { var o = A.campo(et, tipo || "text", S[clave] == null ? "" : S[clave], op); F[clave] = o; f.appendChild(o.w); return o; }
      var modo = A.campo("Modo", "select", S.modo || "apagado", { ops: [["apagado", "Apagado (emitir en SOL)"], ["beta", "PRUEBAS (ambiente de pruebas de SUNAT)"], ["produccion", "REAL (producción)"]] });
      modo.i.value = S.modo || "apagado"; F.modo = modo; f.appendChild(modo.w);
      c("ruc", "RUC"); c("razon", "Razón social (como en SUNAT)"); c("comercial", "Nombre comercial");
      c("direccion", "Dirección fiscal", "text", { ancho: true }); c("ubigeo", "Ubigeo", "text", { ayuda: "Trujillo = 130101" });
      c("distrito", "Distrito"); c("provincia", "Provincia"); c("departamento", "Departamento");
      c("serieBoleta", "Serie de boletas (panel)", "text", { ayuda: "Distinta a la de SOL (EB01). Ej.: B001" });
      c("serieFactura", "Serie de facturas (panel)", "text", { ayuda: "Distinta a la de SOL (E001). Ej.: F001" });
      t.appendChild(f);
      t.appendChild(A.nota("IGV automático: mesa (restaurante) " + (S.tasaRestaurante != null ? S.tasaRestaurante : "—") + "% este año · Tienda, llevar, delivery y factura 18%. Si la mesa tiene productos de Tienda se emiten 2 boletas. Siguiente boleta: " + (S.siguienteBoleta != null ? S.siguienteBoleta : "—") + " · siguiente factura: " + (S.siguienteFactura != null ? S.siguienteFactura : "—") + "."));
      t.appendChild(h("h3", null, "Solo para modo REAL"));
      var f2 = h("div", "cfg-form"); f2.style.marginTop = "10px";
      var usu = A.campo("Usuario secundario SOL (sin el RUC)", "text", S.usuario || ""); F.usuario = usu; f2.appendChild(usu.w);
      var cla = A.campo("Clave del usuario secundario", "password", "", { ph: S.tieneClave ? "Configurada · escribe solo para reemplazarla" : "Todavía no hay clave guardada", ayuda: S.tieneClave ? "Ya guardada. Déjala vacía para no cambiarla." : "Todavía no hay clave guardada." }); F.clave = cla; f2.appendChild(cla.w);
      t.appendChild(f2);
      var estCert = h("p", "nota", "Certificado digital: " + (S.tieneCert ? "cargado " + (S.certInfo || "") : "todavía no cargado"));
      var arch = A.campo((S.tieneCert ? "Reemplazar certificado" : "Subir certificado") + " (archivo .p12 o .pfx)", "text", ""); arch.i.type = "file"; arch.i.accept = ".p12,.pfx";
      var pass = A.campo("Contraseña del certificado", "password", "", { ph: "Solo se usa en este equipo para abrir el archivo", ayuda: "No se guarda ni se envía: el archivo se abre en este equipo y solo viaja la llave y el certificado." });
      var f3 = h("div", "cfg-form"); f3.appendChild(arch.w); f3.appendChild(pass.w);
      var e = A.err();
      var g = A.boton("Guardar configuración SUNAT", "btn btn--p", function () {
        A.correr(g, e, function () {
          return leerP12(arch.i, pass.i).then(function (cc) {
            var o = {}; Object.keys(F).forEach(function (k) { o[k] = F[k].i.value; });
            if (!o.clave) delete o.clave;
            if (cc) { o.key = cc.key; o.cert = cc.cert; o.certInfo = cc.info; }
            return C.llamar("guardarSunatConfig", [o]);
          }).then(function (s) {
            if (C.olvidar) try { C.olvidar("listarComprobantes"); } catch (x) {}
            pass.i.value = ""; arch.i.value = ""; C.toast(s && s.tieneCert ? "SUNAT guardado · certificado " + (s.certInfo || "cargado") : "Configuración de SUNAT guardada");
            pintarSunat(s || S);
          });
        });
      });
      t.appendChild(estCert); t.appendChild(f3); t.appendChild(e); t.appendChild(g);
      P.appendChild(t);
    }

    /* ---- acceso al panel ---- */
    function pintarAcceso() {
      var P = panes.acceso; P.textContent = "";
      var te = A.tarj("Equipos vinculados"); te.appendChild(A.nota("Estos equipos entran sin contraseña. Quita los que ya no uses."));
      var lista = h("div"); te.appendChild(lista); P.appendChild(te);
      function pintarLista(l) {
        lista.textContent = "";
        if (!l || !l.length) { lista.appendChild(h("p", "vacio", "Ningún equipo vinculado todavía.")); return; }
        l.forEach(function (d) {
          var r = h("div", "cfg-eq"), x = h("div"); x.appendChild(h("b", null, d.nombre || "Equipo"));
          x.appendChild(h("small", null, (d.equipo || "equipo") + " · vinculado " + (d.creado || "—") + " · último uso " + (d.usado || "—")));
          var q = A.boton("Quitar", "btn btn--chico", function () {
            if (!window.confirm("¿Quitar este equipo? Tendrá que volver a vincularse.")) return;
            A.correr(q, null, function () { return C.llamar("dispositivoQuitar", [d.id]).then(pintarLista); });
          });
          r.appendChild(x); r.appendChild(q); lista.appendChild(r);
        });
      }
      A.espera(lista);
      C.llamar("dispositivosListar", []).then(pintarLista).catch(function (e) { A.falla(lista, e); });
      te.appendChild(A.nota("Para vincular otro equipo usa «Vincular otro dispositivo» en el menú lateral."));

      var tc = A.tarj("Contraseña del panel");
      tc.appendChild(A.nota((INFO.claveLista ? "Hay una contraseña configurada. " : "") + "Mínimo 10 caracteres. Al cambiarla se cierran todas las sesiones abiertas y los equipos vinculados dejan de funcionar: habrá que vincularlos de nuevo."));
      var n1 = A.campo("Nueva contraseña del panel (mínimo 10 caracteres)", "password", ""), n2 = A.campo("Repite la contraseña", "password", "");
      var f = h("div", "cfg-form"); f.appendChild(n1.w); f.appendChild(n2.w);
      var e = A.err();
      var b = A.boton("Guardar contraseña", "btn btn--p", function () {
        if (n1.i.value !== n2.i.value) { e.textContent = "Las contraseñas no coinciden."; return; }
        if (n1.i.value.length < 10) { e.textContent = "La contraseña debe tener al menos 10 caracteres."; return; }
        if (!window.confirm("Se cerrarán todas las sesiones y los equipos vinculados (incluido este) dejarán de funcionar hasta volver a vincularlos. ¿Continuar?")) return;
        A.correr(b, e, function () { return C.llamar("cambiarClavePanel", [n1.i.value]).then(function (r) { n1.i.value = ""; n2.i.value = ""; C.toast(r && r.mensaje || "Contraseña guardada."); }); });
      });
      tc.appendChild(f); tc.appendChild(e); tc.appendChild(b); P.appendChild(tc);
    }
  };

  /* =========================================================================================
     DATOS (HOJAS) — hojasLista / hojasLeer / hojasGuardar. Las hojas en HOJAS_SOLO_VER_ llegan con soloVer.
     ========================================================================================= */
  V.hojas = function (zona, cab, C) {
    estilos(); var A = Aux(C), h = C.h;
    var raiz = h("div", "cfg"); zona.appendChild(raiz);
    var H = { lista: null, hoja: "", pag: 0, datos: null, req: 0 };
    var barra = h("div", "cfg-hj"), tabla = h("div", "cfg-hj__t"), aviso = h("p", "nota");
    var sel = h("select"); sel.setAttribute("aria-label", "Hoja");
    var q = h("input"); q.type = "search"; q.placeholder = "Buscar en la hoja…"; q.setAttribute("aria-label", "Buscar en la hoja"); q.autocomplete = "off";
    var li = h("label", "inter"), desc = h("input"); desc.type = "checkbox"; desc.checked = true; desc.setAttribute("role", "switch");
    li.appendChild(desc); li.appendChild(h("i")); li.appendChild(h("span", null, "Últimas primero")); li.style.margin = "0";
    var rec = A.boton("Recargar", "btn", function () { leer(); });
    var pag = h("div", "cfg-hj__pag"), ant = A.boton("Anterior", "btn btn--chico", function () { if (H.datos && H.pag > 0) { H.pag--; leer(); } }),
      sig = A.boton("Siguiente", "btn btn--chico", function () { if (H.datos && H.datos.paginas - 1 > H.pag) { H.pag++; leer(); } }), pt = h("span");
    pag.appendChild(ant); pag.appendChild(pt); pag.appendChild(sig);
    barra.appendChild(sel); barra.appendChild(q); barra.appendChild(li); barra.appendChild(rec);
    var fin = h("a", "btn", "Finanzas"); fin.href = "/finanzas.html"; fin.target = "_blank"; fin.rel = "noopener"; barra.appendChild(fin); barra.appendChild(pag);
    aviso.textContent = "Todo el Google Sheets, editable desde aquí. Cada cambio se guarda al salir de la celda y queda en la bitácora. Las hojas marcadas «solo ver» no se editan. Los campos de claves y tokens se muestran ocultos (doble clic para verlos).";
    raiz.appendChild(aviso); raiz.appendChild(barra); raiz.appendChild(tabla);
    function cargarLista() {
      A.espera(tabla);
      C.llamar("hojasLista", []).then(function (l) {
        H.lista = l || []; sel.textContent = "";
        H.lista.forEach(function (x) { var o = h("option", null, x.n + " (" + x.filas + ")" + (x.soloVer ? " · solo ver" : "")); o.value = x.n; sel.appendChild(o); });
        if (!H.hoja && H.lista.length) H.hoja = (H.lista.filter(function (x) { return x.n === "Productos"; })[0] || H.lista[0]).n;
        sel.value = H.hoja; leer();
      }).catch(function (e) { A.falla(tabla, e, cargarLista); });
    }
    function leer() {
      if (!H.hoja) return;
      A.espera(tabla);
      var mi = ++H.req;
      C.llamar("hojasLeer", [H.hoja, H.pag, q.value, desc.checked]).then(function (d) { if (mi !== H.req) return; H.datos = d; H.pag = d.pagina; pintar(); })
        .catch(function (e) { if (mi === H.req) A.falla(tabla, e, leer); });
    }
    var SENS = /(^wifi_|clave|contrase|token|secret|password|passwd)/i;
    function pintar() {
      var d = H.datos; tabla.textContent = "";
      pt.textContent = d.paginas ? d.total + " filas · pág. " + (d.pagina + 1) + " de " + d.paginas : "Hoja vacía";
      ant.disabled = !(d.paginas && d.pagina > 0); sig.disabled = !(d.paginas && d.pagina < d.paginas - 1);
      if (d.soloVer) tabla.appendChild(h("p", "nota", "Esta hoja es solo para ver.")).style.padding = "10px 12px 0";
      if (!d.cab.length) { tabla.appendChild(h("p", "vacio", "Hoja vacía.")); return; }
      var t = h("table"), tr = h("tr"), th = h("thead");
      tr.appendChild(h("th", "n", "#")); d.cab.forEach(function (c) { tr.appendChild(h("th", null, c)); }); th.appendChild(tr); t.appendChild(th);
      var tb = h("tbody");
      d.filas.forEach(function (f) {
        var r = h("tr"); r.appendChild(h("td", "n", String(f.r)));
        var filaSens = SENS.test(String(f.v[0] || ""));   // hoja tipo clave/valor (Config): la clave dice si el valor es secreto
        f.v.forEach(function (v, i) {
          var td = h("td"), inp = h("input");
          inp.value = v; inp.title = d.cab[i] + " · fila " + f.r; inp.setAttribute("aria-label", d.cab[i] + ", fila " + f.r); inp.autocomplete = "off";
          if (i > 0 && (SENS.test(String(d.cab[i])) || filaSens) && v !== "") { inp.type = "password"; inp.autocomplete = "new-password"; inp.title += " · doble clic para ver"; inp.addEventListener("dblclick", function () { inp.type = inp.type === "password" ? "text" : "password"; }); }
          if (d.soloVer) inp.readOnly = true;
          inp.dataset.antes = v;
          inp.addEventListener("change", function () {
            var nuevo = inp.value; inp.classList.remove("ok", "mal"); inp.disabled = true;
            C.llamar("hojasGuardar", [d.hoja, f.r, i + 1, nuevo, inp.dataset.antes]).then(function (x) {
              inp.value = x.valor; inp.dataset.antes = x.valor; inp.classList.add("ok"); f.v[i] = x.valor;
            }).catch(function (e) { inp.classList.add("mal"); C.toast(String(e && e.message || e)); }).then(function () { inp.disabled = false; });
          });
          inp.addEventListener("keydown", function (e) { if (e.key === "Enter") inp.blur(); if (e.key === "Escape") { inp.value = inp.dataset.antes; inp.blur(); } });
          td.appendChild(inp); r.appendChild(td);
        });
        tb.appendChild(r);
      });
      t.appendChild(tb); tabla.appendChild(t);
    }
    sel.addEventListener("change", function () { H.hoja = sel.value; H.pag = 0; leer(); });
    var tq; q.addEventListener("input", function () { clearTimeout(tq); tq = setTimeout(function () { H.pag = 0; leer(); }, 400); });
    desc.addEventListener("change", function () { H.pag = 0; leer(); });
    cargarLista();
  };
})();
