/* Panel de administración · vistas nativas (6-dic-2026)
   Cada vista: PGA_V[id] = function (zona, cabecera, C). C = contexto de admin.js (h, ico, soles, llamar, toast, abrirAnterior…).
   Local-first: cada consulta se guarda en sessionStorage por función y filtros; se pinta al instante y se actualiza en segundo plano.
   Nunca se muestra un vacío o un 0 inventado: si el servidor manda null se ve «—» o «Sin datos». */
(function () {
  "use strict";
  var V = window.PGA_V = {};
  var SS = window.sessionStorage, LS = window.localStorage;
  var LIMA = 5 * 3600000, CORTE = 10 * 3600000;   // Lima UTC-5 sin horario de verano; día operativo de 10:00 a 10:00

  /* ---------- fechas ---------- */
  function hoyOp() { return new Date(Date.now() - LIMA - CORTE).toISOString().slice(0, 10); }
  function sumarDias(iso, n) { return new Date(Date.parse(iso + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10); }
  function ddmm(iso) { return iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : ""; }
  var DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"], MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];
  function diaSem(iso) { return DIAS[new Date(iso + "T12:00:00Z").getUTCDay()]; }
  function fechaLarga(iso) { var d = new Date(iso + "T12:00:00Z"); return diaSem(iso) + " " + d.getUTCDate() + " de " + MESES[d.getUTCMonth()]; }
  function inicioMes(iso) { return iso.slice(0, 8) + "01"; }
  function lunes(iso) { var d = new Date(iso + "T12:00:00Z").getUTCDay(); return sumarDias(iso, d === 0 ? -6 : 1 - d); }

  /* ---------- carga local-first ---------- */
  function clave(fn, args) { return "pga:" + fn + ":" + JSON.stringify(args || []); }
  function leerCache(k) { try { return JSON.parse(SS.getItem(k) || "null"); } catch (e) { return null; } }
  function ponerCache(k, v) { try { SS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function leerConsulta(k, persistente) {
    var v = leerCache(k);
    if (!v && persistente) try { v = JSON.parse(LS.getItem(k) || "null"); } catch (e) {}
    if (v && !v.formato) return { datos: v, ts: 0 };
    return v && v.formato === 1 ? v : null;
  }
  /* pinta en «caja» lo guardado y luego lo fresco. pintarFn(datos, deCache). Devuelve una promesa. */
  function cargar(C, caja, fn, args, pintarFn, opts) {
    opts = opts || {};
    var k = clave(fn, args), persistente = fn === "adminCatalogo" || fn === "stockLocalListar";
    var entrada = leerConsulta(k, persistente), c = entrada && entrada.datos;
    var tok = C.token(), sec = caja._sec = (caja._sec || 0) + 1;
    function vigente() { return C.vigente(tok) && caja._sec === sec; }
    if (c) pintarFn(c, true); else if (!opts.sinEsqueleto) esqueleto(C, caja, opts.filas || 5);
    var nota = opts.nota;
    if (nota) {
      if (entrada && entrada.ts) nota.textContent = "Actualizado " + C.hhmm(entrada.ts);
      else PG_SPINNER(nota);
    }
    return C.llamar(fn, args || []).then(function (r) {
      if (!vigente()) return;
      var copia = { formato: 1, ts: Date.now(), datos: r };
      ponerCache(k, copia);
      if (persistente) try { LS.setItem(k, JSON.stringify(copia)); } catch (e) {}
      if (nota) nota.textContent = "Actualizado " + C.hhmm(Date.now());
      if (!c || JSON.stringify(c) !== JSON.stringify(r)) pintarFn(r, false);
    }).catch(function (e) {
      if (!vigente()) return;
      var m = String(e && e.message || e);
      if (nota) nota.textContent = c ? "Sin conexión · mostrando lo último" : "";
      if (!c) { caja.textContent = ""; var p = C.h("div", "aviso-err"); p.appendChild(C.h("p", null, m)); var b = boton(C, "Reintentar", "btn", function () { cargar(C, caja, fn, args, pintarFn, opts); }); p.appendChild(b); caja.appendChild(p); }
    });
  }
  function olvidar(fn) {
    [SS, LS].forEach(function (st) {
      try { Object.keys(st).forEach(function (k) { if (k.indexOf("pga:" + fn + ":") === 0) st.removeItem(k); }); } catch (e) {}
    });
  }
  function esqueleto(C, caja) {
    caja.replaceChildren(PG_SPINNER(C.h("div", "vacio pg-espera-inicial")));
  }

  /* ---------- piezas ---------- */
  function boton(C, txt, cls, fn, ic) { var b = C.h("button", cls || "btn"); b.type = "button"; if (ic) b.appendChild(C.ico(ic)); b.appendChild(C.h("span", null, txt)); b.addEventListener("click", fn); return b; }
  function kpi(C, e, v, d, cls) { var c = C.h("div", "kpi" + (cls ? " " + cls : "")); c.appendChild(C.h("div", "kpi__e", e)); c.appendChild(C.h("div", "kpi__v", v == null ? "—" : v)); if (d) c.appendChild(C.h("div", "kpi__d", d)); return c; }
  function tarj(C, titulo, extra) { var c = C.h("section", "tarj"); var hd = C.h("div", "tarj__c"); hd.appendChild(C.h("h2", null, titulo)); if (extra != null) hd.appendChild(typeof extra === "string" ? C.h("span", "tarj__n", extra) : extra); c.appendChild(hd); return c; }
  function filaKV(C, k, v, cls) { var f = C.h("div", "kv" + (cls ? " " + cls : "")); f.appendChild(C.h("span", null, k)); f.appendChild(C.h("b", null, v)); return f; }
  function vacio(C, t) { return C.h("p", "vacio", t); }
  function chip(C, t, cls) { return C.h("span", "chip" + (cls ? " " + cls : ""), t); }
  function sol(C, n) { return n == null ? "—" : C.soles(n); }
  function pct(n) { return n == null || !isFinite(n) ? "—" : (Math.round(n * 10) / 10).toLocaleString("es-PE") + "%"; }
  function fechaCorta(v) {
    if (v == null || v === "") return "—";
    if (typeof v === "number" || /^\d{10,}$/.test(String(v))) { try { return new Date(Number(v)).toLocaleDateString("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit" }); } catch (e) { return "—"; } }
    return ddmm(String(v).slice(0, 10));
  }
  function canalN(c) { return { salon: "Salón", mesa: "Salón", llevar: "Para llevar", recojo: "Para llevar", delivery: "Delivery", tienda: "Tienda" }[c] || c || ""; }

  /* selector de un valor (chips) */
  function segmentos(C, ops, val, onCambio, etiqueta) {
    var g = C.h("div", "seg"); g.setAttribute("role", "radiogroup"); if (etiqueta) g.setAttribute("aria-label", etiqueta);
    ops.forEach(function (o) {
      var b = C.h("button", o[0] === val ? "on" : "", o[1]); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", o[0] === val ? "true" : "false");
      b.addEventListener("click", function () { if (o[0] !== val) onCambio(o[0]); }); g.appendChild(b);
    });
    return g;
  }
  /* selector múltiple (chips que se encienden). sel = objeto {clave:true} */
  function multi(C, ops, sel, onCambio, etiqueta) {
    var g = C.h("div", "seg seg--multi"); g.setAttribute("role", "group"); if (etiqueta) g.setAttribute("aria-label", etiqueta);
    ops.forEach(function (o) {
      var b = C.h("button", sel[o[0]] ? "on" : "", o[1]); b.type = "button"; b.setAttribute("aria-pressed", sel[o[0]] ? "true" : "false");
      b.addEventListener("click", function () { var n = {}; Object.keys(sel).forEach(function (k) { n[k] = sel[k]; }); if (n[o[0]]) delete n[o[0]]; else n[o[0]] = true; onCambio(n); });
      g.appendChild(b);
    });
    return g;
  }
  function selClaves(sel) { return Object.keys(sel).filter(function (k) { return sel[k]; }); }
  /* rango de fechas: atajos + dos fechas */
  function rango(C, R, onCambio, conHoy) {
    var w = C.h("div", "rango"), hoy = hoyOp();
    var ops = [["hoy", "Hoy"], ["ayer", "Ayer"], ["7", "7 días"], ["30", "30 días"], ["mes", "Este mes"]];
    if (conHoy === false) ops = ops.slice(2);
    w.appendChild(segmentos(C, ops, R.atajo, function (a) {
      var d = hoy, h = hoy;
      if (a === "ayer") d = h = sumarDias(hoy, -1);
      else if (a === "7") d = sumarDias(hoy, -6);
      else if (a === "30") d = sumarDias(hoy, -29);
      else if (a === "mes") d = inicioMes(hoy);
      onCambio({ atajo: a, desde: d, hasta: h });
    }, "Periodo"));
    var f = C.h("div", "rango__f");
    var a = C.h("input", "fecha"); a.type = "date"; a.value = R.desde; a.max = hoy; a.setAttribute("aria-label", "Desde");
    var b = C.h("input", "fecha"); b.type = "date"; b.value = R.hasta; b.max = hoy; b.setAttribute("aria-label", "Hasta");
    function cambio() { if (!a.value || !b.value) return; var d = a.value, h = b.value; if (d > h) { var t = d; d = h; h = t; } onCambio({ atajo: "", desde: d, hasta: h }); }
    a.addEventListener("change", cambio); b.addEventListener("change", cambio);
    f.appendChild(a); f.appendChild(C.h("span", null, "a")); f.appendChild(b); w.appendChild(f);
    return w;
  }
  function selectorDia(C, dia, onCambio) {
    var hoy = hoyOp(), w = C.h("div", "rango");
    w.appendChild(segmentos(C, [[hoy, "Hoy"], [sumarDias(hoy, -1), "Ayer"]], dia, onCambio, "Día"));
    var f = C.h("input", "fecha"); f.type = "date"; f.value = dia; f.max = hoy; f.setAttribute("aria-label", "Día");
    f.addEventListener("change", function () { if (f.value) onCambio(f.value); });
    w.appendChild(f); return w;
  }
  /* estado de filtros por vista, recordado en la pestaña */
  function estado(id, def) { var k = "pga:f:" + id, v = leerCache(k); var o = {}; Object.keys(def).forEach(function (x) { o[x] = v && v[x] !== undefined ? v[x] : def[x]; }); o.guardar = function () { var c = {}; Object.keys(def).forEach(function (x) { c[x] = o[x]; }); ponerCache(k, c); }; return o; }

  /* ventana (diálogo) */
  function ventana(C, titulo, nodos, botones, ancho) {
    var fondo = C.h("div", "vent__fondo"), d = C.h("div", "vent" + (ancho ? " vent--ancha" : "")); d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", titulo);
    var hd = C.h("div", "vent__c"); hd.appendChild(C.h("h2", null, titulo));
    var x = C.h("button", "vent__x"); x.type = "button"; x.setAttribute("aria-label", "Cerrar"); x.appendChild(C.ico("cerrar")); hd.appendChild(x); d.appendChild(hd);
    var cu = C.h("div", "vent__b"); (nodos || []).forEach(function (n) { if (n) cu.appendChild(n); }); d.appendChild(cu);
    if (botones && botones.length) { var p = C.h("div", "vent__p"); botones.forEach(function (b) { p.appendChild(b); }); d.appendChild(p); }
    fondo.appendChild(d); document.body.appendChild(fondo);
    var previo = document.activeElement;
    function cerrar() { fondo.remove(); document.removeEventListener("keydown", tecla); if (previo && previo.focus) previo.focus(); }
    function tecla(e) {
      if (e.key !== "Escape") return;
      var todos = document.querySelectorAll(".vent__fondo"); if (todos[todos.length - 1] === fondo) { e.stopImmediatePropagation(); cerrar(); }
    }
    // el foco no sale de la ventana con Tab
    d.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var f = d.querySelectorAll("button:not([disabled]),a[href],input:not([disabled]),select,textarea"); if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    x.addEventListener("click", cerrar); fondo.addEventListener("click", function (e) { if (e.target === fondo) cerrar(); });
    document.addEventListener("keydown", tecla);
    setTimeout(function () { var f = d.querySelector("input,select,textarea,button:not(.vent__x)"); (f || x).focus(); }, 30);
    return { cerrar: cerrar, cuerpo: cu, d: d };
  }
  function campo(C, t, el, ayuda) { var l = C.h("label", "campo"); l.appendChild(C.h("span", null, t)); l.appendChild(el); if (ayuda) l.appendChild(C.h("small", null, ayuda)); return l; }
  function grupoCampo(C, t, el) { var d = C.h("div", "campo"); var e = C.h("span", null, t); d.appendChild(e); d.appendChild(el); return d; }
  function entrada(C, tipo, val, attrs) { var i = C.h("input"); i.type = tipo || "text"; if (val != null) i.value = val; Object.keys(attrs || {}).forEach(function (k) { i.setAttribute(k, attrs[k]); }); return i; }
  function lista(C, ops, val) { var s = C.h("select"); ops.forEach(function (o) { var x = C.h("option", null, o[1]); x.value = o[0]; if (String(o[0]) === String(val)) x.selected = true; s.appendChild(x); }); return s; }
  function interruptor(C, t, on) { var l = C.h("label", "inter"); var i = C.h("input"); i.type = "checkbox"; i.checked = !!on; i.setAttribute("role", "switch"); l.appendChild(i); l.appendChild(C.h("i")); l.appendChild(C.h("span", null, t)); return { w: l, i: i }; }
  function num(v) { var n = Number(String(v == null ? "" : v).replace(",", ".")); return isFinite(n) ? n : NaN; }
  function solicitud() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function abrirWa(tel, texto, ventanaPrevia) {
    var url = "https://wa.me/" + String(tel || "").replace(/\D/g, "") + (texto ? "?text=" + encodeURIComponent(texto) : "");
    if (ventanaPrevia) ventanaPrevia.location.href = url; else window.open(url, "_blank", "noopener");
  }

  /* barras horizontales simples (sin librerías) */
  function barras(C, filas, fmt) {
    var max = Math.max.apply(null, filas.map(function (f) { return f[1] || 0; }).concat([0]));
    var w = C.h("div", "barras");
    filas.forEach(function (f) {
      var r = C.h("div", "barras__f"); r.appendChild(C.h("span", "barras__e", f[0]));
      var t = C.h("span", "barras__t"), b = C.h("i"); b.style.width = (max > 0 ? Math.max(2, (f[1] || 0) / max * 100) : 0) + "%"; t.appendChild(b); r.appendChild(t);
      r.appendChild(C.h("b", null, fmt ? fmt(f[1]) : String(f[1]))); w.appendChild(r);
    });
    return w;
  }
  /* columnas verticales (serie diaria u horaria) */
  function columnas(C, filas, fmt, etiq) {
    var max = Math.max.apply(null, filas.map(function (f) { return f[1] || 0; }).concat([0]));
    var w = C.h("div", "cols"); w.setAttribute("role", "img");
    w.setAttribute("aria-label", filas.map(function (f) { return f[0] + ": " + (fmt ? fmt(f[1]) : f[1]); }).join(", "));
    filas.forEach(function (f, i) {
      var c = C.h("div", "cols__c"); c.title = f[0] + " · " + (fmt ? fmt(f[1]) : f[1]);
      var b = C.h("i"); b.style.height = (max > 0 ? Math.max(f[1] > 0 ? 3 : 0, (f[1] || 0) / max * 100) : 0) + "%"; c.appendChild(b);
      var lab = etiq ? etiq(f, i, filas.length) : f[0]; c.appendChild(C.h("small", null, lab || "")); w.appendChild(c);
    });
    return w;
  }

  /* =========================================================================================
     CAJA DEL DÍA — adminCajaDia
     ========================================================================================= */
  V.caja = function (zona, cab, C) {
    var F = estado("caja", { dia: "" }); if (!F.dia || F.dia > hoyOp()) F.dia = hoyOp();
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pintarFiltros() { filtros.textContent = ""; filtros.appendChild(selectorDia(C, F.dia, function (d) { F.dia = d; F.guardar(); pintarFiltros(); pedir(); })); }
    function pedir() { cargar(C, cuerpo, "adminCajaDia", [F.dia], pintarCaja, { nota: nota }); }
    function pintarCaja(d) {
      cuerpo.textContent = "";
      var est = { abierta: ["Caja abierta", "ok"], cerrada: ["Día cerrado", ""], sin_abrir: ["Día sin cierre", "aviso"] }[d.estado] || [d.estado || "", ""];
      var top = C.h("div", "fila-est"); top.appendChild(chip(C, est[0], est[1])); top.appendChild(C.h("span", "cab__sub", fechaLarga(d.dia)));
      if (d.actual && d.estado !== "cerrada") top.appendChild(boton(C, "Hacer el cierre", "btn btn--p", function () { C.abrirAnterior({ v: "cierre" }); }, "luna"));
      cuerpo.appendChild(top);
      var v = d.ventas || {}, ef = d.efectivo || {}, g = d.gastos || {};
      var k = C.h("section", "kpis");
      k.appendChild(kpi(C, "Vendido", sol(C, v.total), (v.pedidos == null ? "" : v.pedidos + " pedidos") + (v.ticket ? " · ticket " + C.soles(v.ticket) : "")));
      k.appendChild(kpi(C, "Cobrado", sol(C, d.cobros && d.cobros.total), "todos los métodos"));
      k.appendChild(kpi(C, "Efectivo en caja", sol(C, ef.esperado), ef.contado != null ? "Contado " + C.soles(ef.contado) : "lo que debe haber"));
      k.appendChild(kpi(C, "Gastos de caja", sol(C, g.total), (g.items || []).filter(function (x) { return !x.anulado; }).length + " registrados"));
      cuerpo.appendChild(k);
      var av = [];
      if (d.pendientesCobro) av.push(d.pendientesCobro + (d.pendientesCobro === 1 ? " pedido sin cobrar" : " pedidos sin cobrar"));
      if (d.cpe && d.cpe.pendientes) av.push(d.cpe.pendientes + (d.cpe.pendientes === 1 ? " comprobante por emitir" : " comprobantes por emitir"));
      if (ef.diferencia != null && Math.abs(ef.diferencia) >= 0.5) av.push("Diferencia en el conteo: " + C.soles(ef.diferencia));
      if (av.length) { var a = C.h("div", "avisos"); av.forEach(function (t) { var x = C.h("div", "alerta"); x.appendChild(C.ico("alerta")); x.appendChild(C.h("span", null, t)); a.appendChild(x); }); cuerpo.appendChild(a); }

      var r = C.h("div", "rejilla");
      var t1 = tarj(C, "Por método de pago");
      var pm = (d.cobros && d.cobros.porMetodo) || [];
      if (!pm.length) t1.appendChild(vacio(C, "Sin cobros"));
      pm.forEach(function (m) { t1.appendChild(filaKV(C, (m.etiqueta || m.metodo) + (m.n ? " · " + m.n : ""), C.soles(m.total))); });
      r.appendChild(t1);
      var t2 = tarj(C, "Por canal"), pc = v.porCanal || {};
      t2.appendChild(barras(C, [["Salón", pc.salon], ["Para llevar", pc.llevar], ["Delivery", pc.delivery], ["Tienda", pc.tienda]], function (x) { return sol(C, x); }));
      r.appendChild(t2);
      var t3 = tarj(C, "Efectivo");
      t3.appendChild(filaKV(C, "Fondo inicial", sol(C, ef.fondo)));
      t3.appendChild(filaKV(C, "Ventas en efectivo", sol(C, ef.ventas)));
      t3.appendChild(filaKV(C, "Gastos", ef.gastos == null ? "—" : "− " + C.soles(ef.gastos)));
      t3.appendChild(filaKV(C, "Debe haber", sol(C, ef.esperado), "kv--tot"));
      if (ef.contado != null) { t3.appendChild(filaKV(C, "Contado", C.soles(ef.contado))); t3.appendChild(filaKV(C, "Diferencia", sol(C, ef.diferencia), ef.diferencia < 0 ? "kv--mal" : "")); }
      r.appendChild(t3);

      var p = d.propinas || {}, t4 = tarj(C, "Propinas");
      t4.appendChild(filaKV(C, "En efectivo (ya entregadas)", sol(C, p.efectivoEntregado)));
      t4.appendChild(filaKV(C, "Electrónicas por entregar", sol(C, p.pendiente), "kv--tot"));
      t4.appendChild(boton(C, "Entregar propinas", "btn btn--chico", function () { C.ir("caja", false, "propinas"); }));
      (p.porPersona || []).filter(function (x) { return x.pendiente > 0; }).forEach(function (x) { t4.appendChild(filaKV(C, x.nombre, C.soles(x.pendiente), "kv--sub")); });
      if (p.sinAsignar) t4.appendChild(filaKV(C, "Sin persona asignada", C.soles(p.sinAsignar), "kv--sub"));
      r.appendChild(t4);
      var rp = d.reparto || {}, t5 = tarj(C, "Repartidores");
      if (rp.pendiente == null) t5.appendChild(vacio(C, "Aún sin liquidaciones registradas"));
      else {
        t5.appendChild(filaKV(C, "Por pagar", C.soles(rp.pendiente), "kv--tot"));
        (rp.porRepartidor || []).forEach(function (x) { t5.appendChild(filaKV(C, x.nombre + (x.servicios ? " · " + x.servicios + (x.servicios === 1 ? " servicio" : " servicios") : ""), sol(C, x.monto), "kv--sub")); });
      }
      t5.appendChild(boton(C, "Pagar a repartidores", "btn btn--chico", function () { C.ir("caja", false, "pagosReparto"); }));
      r.appendChild(t5);
      var t6 = tarj(C, "Más vendidos");
      var top5 = (d.top || []).slice(0, 6);
      if (!top5.length) t6.appendChild(vacio(C, "Sin ventas"));
      top5.forEach(function (x) { t6.appendChild(filaKV(C, x.cant + " · " + x.nombre, C.soles(x.total))); });
      var nc = d.noComercial && d.noComercial.cortesias;
      if (nc && nc.n) t6.appendChild(C.h("p", "nota", "Cortesías aparte: " + nc.n + (nc.monto ? " · " + C.soles(nc.monto) : "")));
      r.appendChild(t6);
      cuerpo.appendChild(r);

      var gs = (g.items || []);
      var t7 = tarj(C, "Gastos de caja", gs.length ? String(gs.length) : null);
      if (!gs.length) t7.appendChild(vacio(C, "Sin gastos"));
      gs.forEach(function (x) { var f = filaKV(C, (x.hora ? x.hora + " · " : "") + (x.concepto || "") + (x.etiquetaCategoria ? " · " + x.etiquetaCategoria : ""), (x.anulado ? "Anulado · " : "") + C.soles(x.monto), x.anulado ? "kv--anul" : ""); t7.appendChild(f); });
      t7.appendChild(boton(C, "Gestionar gastos", "btn btn--chico", function () { C.ir("caja", false, "gastos"); }));
      cuerpo.appendChild(t7);
      if (d.cierre) { var t8 = tarj(C, "Cierre guardado"); t8.appendChild(filaKV(C, "Hora", d.cierre.ts ? C.hhmm(d.cierre.ts) : "—")); t8.appendChild(filaKV(C, "Esperado", sol(C, d.cierre.esperado))); t8.appendChild(filaKV(C, "Contado", sol(C, d.cierre.contado))); t8.appendChild(filaKV(C, "Diferencia", sol(C, d.cierre.diferencia))); if (d.cierre.quien) t8.appendChild(filaKV(C, "Por", d.cierre.quien)); cuerpo.appendChild(t8); }
    }
    pintarFiltros(); pedir();
  };

  /* =========================================================================================
     GASTOS DE CAJA — adminCajaDia (lista) + adminGastoGuardar / adminGastoAnular
     ========================================================================================= */
  var CATS_GASTO = [["gasto_menor", "Gasto menor"], ["insumos", "Insumos"], ["pago_proveedor", "Pago a proveedor"], ["movilidad", "Movilidad"], ["limpieza", "Limpieza"], ["mantenimiento", "Mantenimiento"], ["otro", "Otro"]];
  function formGasto(C, g, alGuardar) {
    var mo = entrada(C, "number", g ? g.monto : "", { inputmode: "decimal", min: "0", step: "0.10" });
    var co = entrada(C, "text", g ? g.concepto : "", { maxlength: "120", placeholder: "Ej. hielo, gas, movilidad" });
    var ca = lista(C, CATS_GASTO, g ? g.categoria : "gasto_menor");
    var err = C.h("p", "err"), sid = solicitud();
    var ok = boton(C, g ? "Guardar cambios" : "Registrar gasto", "btn btn--p", function () {
      var m = num(mo.value);
      if (!(m > 0)) { err.textContent = "Escribe el importe."; mo.focus(); return; }
      if (!co.value.trim()) { err.textContent = "Escribe el concepto."; co.focus(); return; }
      w.cerrar();
      C.enviar("adminGastoGuardar", [{ id: g ? g.id : "", solicitudId: sid, monto: m, concepto: co.value.trim(), categoria: ca.value }], { invalidar: ["adminCajaDia", "adminInicio"], alListo: function () { C.toast(g ? "Gasto actualizado" : "Gasto registrado"); alGuardar(); }, alFallar: alGuardar });
    });
    var w = ventana(C, g ? "Editar gasto" : "Nuevo gasto", [campo(C, "Importe (S/)", mo), campo(C, "Concepto", co), campo(C, "Categoría", ca), C.h("p", "nota", "Sale del efectivo de la caja y entra al cierre del día."), err], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), ok]);
  }
  V.gastos = function (zona, cab, C) {
    var F = estado("gastos", { dia: "" }); if (!F.dia || F.dia > hoyOp()) F.dia = hoyOp();
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var nuevo = boton(C, "Nuevo gasto", "btn btn--p", function () { formGasto(C, null, pedir); }, "mas"); cab.appendChild(nuevo);
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pintarFiltros() { filtros.textContent = ""; filtros.appendChild(selectorDia(C, F.dia, function (d) { F.dia = d; F.guardar(); pintarFiltros(); pedir(); })); nuevo.disabled = F.dia !== hoyOp(); }
    function pedir() { cargar(C, cuerpo, "adminCajaDia", [F.dia], pintarG, { nota: nota, filas: 4 }); }
    function pintarG(d) {
      cuerpo.textContent = "";
      var g = d.gastos || {}, items = g.items || [], vig = items.filter(function (x) { return !x.anulado; });
      var k = C.h("section", "kpis kpis--3");
      k.appendChild(kpi(C, "Gastos del día", sol(C, g.total), vig.length + (vig.length === 1 ? " gasto" : " gastos")));
      k.appendChild(kpi(C, "Efectivo en caja", sol(C, d.efectivo && d.efectivo.esperado), "después de los gastos"));
      var porCat = {}; vig.forEach(function (x) { var c = x.etiquetaCategoria || x.categoria || "Otro"; porCat[c] = (porCat[c] || 0) + (x.monto || 0); });
      var mayor = Object.keys(porCat).sort(function (a, b) { return porCat[b] - porCat[a]; })[0];
      k.appendChild(kpi(C, "Mayor categoría", mayor || "—", mayor ? C.soles(porCat[mayor]) : ""));
      cuerpo.appendChild(k);
      var t = tarj(C, "Movimientos");
      if (!items.length) t.appendChild(vacio(C, "Sin gastos registrados"));
      var ul = C.h("ul", "lista lista--acc");
      items.forEach(function (x) {
        var li = C.h("li", x.anulado ? "anul" : "");
        li.appendChild(C.h("span", "h", x.hora || ""));
        var tt = C.h("span", "t"); tt.appendChild(C.h("b", null, x.concepto || "Gasto")); tt.appendChild(C.h("small", null, (x.etiquetaCategoria || x.categoria || "") + (x.quien ? " · " + x.quien : "") + (x.anulado ? " · anulado" : ""))); li.appendChild(tt);
        li.appendChild(C.h("span", "m", C.soles(x.monto)));
        if (!x.anulado && d.actual && d.estado === "abierta") {
          li.appendChild(boton(C, "Editar", "btn btn--chico", function () { formGasto(C, x, pedir); }));
          li.appendChild(boton(C, "Anular", "btn btn--chico btn--mal", function () {
            var mot = entrada(C, "text", "", { maxlength: "120", placeholder: "Motivo" }), ok;
            ok = boton(C, "Anular gasto", "btn btn--p", function () {
              if (!mot.value.trim()) { mot.focus(); return; }
              w.cerrar(); li.classList.add("anul");
              C.enviar("adminGastoAnular", [{ id: x.id, motivo: mot.value.trim() }], { invalidar: ["adminCajaDia"], alListo: function () { C.toast("Gasto anulado"); pedir(); }, alFallar: pedir });
            });
            var w = ventana(C, "Anular " + C.soles(x.monto) + " · " + (x.concepto || ""), [campo(C, "Motivo", mot)], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), ok]);
          }));
        }
        ul.appendChild(li);
      });
      t.appendChild(ul); cuerpo.appendChild(t);
    }
    pintarFiltros(); pedir();
  };

  /* =========================================================================================
     CUENTAS — adminCuentas (cronológico, filtros múltiples)
     ========================================================================================= */
  var CANALES = [["salon", "Salón"], ["llevar", "Para llevar"], ["delivery", "Delivery"], ["tienda", "Tienda"]];
  var EST_CTA = [["abierta", "Abiertas"], ["cobrada", "Cobradas"], ["pendiente", "Por cobrar"], ["anulada", "Anuladas"]];
  V.cuentas = function (zona, cab, C) {
    var F = estado("cuentas", { atajo: "hoy", desde: hoyOp(), hasta: hoyOp(), canales: {}, estados: {}, q: "" });
    if (F.atajo === "hoy") F.desde = F.hasta = hoyOp();
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    var datos = null;
    function pintarFiltros() {
      filtros.textContent = "";
      filtros.appendChild(rango(C, F, function (r) { F.atajo = r.atajo; F.desde = r.desde; F.hasta = r.hasta; F.guardar(); pintarFiltros(); pedir(); }));
      var f2 = C.h("div", "filtros__f");
      f2.appendChild(multi(C, CANALES, F.canales, function (n) { F.canales = n; F.guardar(); pintarFiltros(); pedir(); }, "Canal"));
      f2.appendChild(multi(C, EST_CTA, F.estados, function (n) { F.estados = n; F.guardar(); pintarFiltros(); pedir(); }, "Estado"));
      var bq = C.h("label", "buscador"); bq.appendChild(C.ico("buscar")); var q = entrada(C, "search", F.q, { placeholder: "Buscar cliente, mesa o número", "aria-label": "Buscar" }); bq.appendChild(q);
      var tq = null; q.addEventListener("input", function () { clearTimeout(tq); tq = setTimeout(function () { F.q = q.value.trim(); F.guardar(); if (datos) pintarC(datos); }, 200); });
      f2.appendChild(bq); filtros.appendChild(f2);
    }
    function args() { return [{ desde: F.desde, hasta: F.hasta, canales: selClaves(F.canales), estados: selClaves(F.estados) }]; }
    function pedir() { cargar(C, cuerpo, "adminCuentas", args(), function (d) { datos = d; pintarC(d); }, { nota: nota }); }
    function pintarC(d) {
      cuerpo.textContent = "";
      var q = (F.q || "").toLowerCase();
      var items = (d.items || []).filter(function (x) { return !q || [x.titulo, x.cliente, x.mozo, x.id, x.cpe && x.cpe.numero].join(" ").toLowerCase().indexOf(q) >= 0; });
      var tot = 0, deuda = 0, desconocido = false; items.forEach(function (x) { if (x.estado === "anulada") return; if (x.total == null) desconocido = true; else tot += x.total; if (x.saldo != null) deuda += Math.max(0, x.saldo); });
      var k = C.h("section", "kpis kpis--3");
      k.appendChild(kpi(C, "Cuentas", String(items.length), d.truncado ? "Mostrando las más recientes" : ""));
      k.appendChild(kpi(C, "Total", C.soles(tot), desconocido ? "Hay cuentas sin importe" : ""));
      k.appendChild(kpi(C, "Por cobrar", C.soles(deuda), ""));
      cuerpo.appendChild(k);
      if (!items.length) { cuerpo.appendChild(vacio(C, "Sin cuentas con estos filtros")); return; }
      var diaAct = "";
      var g = null;
      items.forEach(function (x) {
        if (x.dia !== diaAct) { diaAct = x.dia; cuerpo.appendChild(C.h("h2", "sec-t", fechaLarga(x.dia))); g = C.h("div", "cuentas"); cuerpo.appendChild(g); }
        g.appendChild(tarjCuenta(C, x));
      });
    }
    pintarFiltros(); pedir();
  };
  var EST_TXT = { abierta: ["Abierta", "aviso"], cobrada: ["Cobrada", "ok"], pendiente: ["Por cobrar", "mal"], anulada: ["Anulada", ""] };
  function tarjCuenta(C, x) {
    var c = C.h("article", "cta" + (x.estado === "anulada" ? " cta--anul" : ""));
    var a = C.h("div", "cta__a");
    a.appendChild(C.h("span", "cta__h", x.hora || ""));
    var t = C.h("div", "cta__t"); t.appendChild(C.h("b", null, x.titulo || x.id)); var sub = [canalN(x.canal), x.cliente, x.mozo].filter(Boolean).join(" · "); t.appendChild(C.h("small", null, sub)); a.appendChild(t);
    var e = EST_TXT[x.estado] || [x.estado, ""]; a.appendChild(chip(C, e[0], e[1]));
    a.appendChild(C.h("b", "cta__m", C.soles(x.total)));
    c.appendChild(a);
    var b = C.h("div", "cta__b");
    if ((x.metodos || []).length) b.appendChild(C.h("span", null, x.metodos.join(" · ")));
    if (x.saldo > 0.009 && x.estado !== "anulada") b.appendChild(C.h("span", "mal", "Saldo " + C.soles(x.saldo)));
    if (x.cpe) b.appendChild(C.h("span", null, (x.cpe.tipo ? x.cpe.tipo.charAt(0).toUpperCase() + x.cpe.tipo.slice(1) + " " : "") + (x.cpe.numero || "") + (x.cpe.estado ? " · " + x.cpe.estado : "")));
    if (b.childNodes.length) c.appendChild(b);
    var det = C.h("div", "cta__d"); det.hidden = true;
    (x.lineas || []).forEach(function (l) { det.appendChild(C.h("div", null, l.cant + " × " + l.nombre)); });
    if (x.ref) det.appendChild(boton(C, "Ver cuenta", "btn btn--chico", function () { C.abrirAnterior(x.ref); }, "derecha"));
    c.appendChild(det);
    c.tabIndex = 0; c.setAttribute("role", "button"); c.setAttribute("aria-expanded", "false");
    function alternar(ev) { if (ev && ev.target && ev.target.closest && ev.target.closest(".btn")) return; det.hidden = !det.hidden; c.setAttribute("aria-expanded", det.hidden ? "false" : "true"); }
    c.addEventListener("click", alternar);
    c.addEventListener("keydown", function (ev) { if (ev.target === c && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); alternar(); } });
    return c;
  }

  /* =========================================================================================
     COMPROBANTES — adminComprobantes
     ========================================================================================= */
  V.comprobantes = function (zona, cab, C) {
    var F = estado("comp", { atajo: "7", desde: sumarDias(hoyOp(), -6), hasta: hoyOp(), estados: {}, tipos: {} });
    if (F.atajo === "hoy") F.desde = F.hasta = hoyOp(); else if (F.atajo === "7") { F.desde = sumarDias(hoyOp(), -6); F.hasta = hoyOp(); }
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    cab.appendChild(boton(C, "Emitir o corregir", "btn", function () { C.abrirAnterior({ v: "comp" }); }, "recibo"));
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pintarFiltros() {
      filtros.textContent = "";
      filtros.appendChild(rango(C, F, function (r) { F.atajo = r.atajo; F.desde = r.desde; F.hasta = r.hasta; F.guardar(); pintarFiltros(); pedir(); }));
      var f2 = C.h("div", "filtros__f");
      f2.appendChild(multi(C, [["boleta", "Boletas"], ["factura", "Facturas"], ["nota", "Notas"], ["ticket", "Tickets"]], F.tipos, function (n) { F.tipos = n; F.guardar(); pintarFiltros(); pedir(); }, "Tipo"));
      f2.appendChild(multi(C, [["emitido", "Emitidos"], ["pendiente", "Pendientes"], ["anulado", "Anulados"], ["rechazado", "Rechazados"]], F.estados, function (n) { F.estados = n; F.guardar(); pintarFiltros(); pedir(); }, "Estado"));
      filtros.appendChild(f2);
    }
    function pedir() { cargar(C, cuerpo, "adminComprobantes", [{ desde: F.desde, hasta: F.hasta, estados: selClaves(F.estados), tipos: selClaves(F.tipos) }], pintarCp, { nota: nota }); }
    function pintarCp(d) {
      cuerpo.textContent = "";
      var r = d.resumen || {}, k = C.h("section", "kpis");
      k.appendChild(kpi(C, "Emitidos", r.emitidos == null ? null : String(r.emitidos)));
      k.appendChild(kpi(C, "Pendientes", r.pendientes == null ? null : String(r.pendientes), "", r.pendientes ? "kpi--aviso" : ""));
      k.appendChild(kpi(C, "Anulados", r.anulados == null ? null : String(r.anulados)));
      k.appendChild(kpi(C, "Rechazados", r.rechazados == null ? null : String(r.rechazados), "", r.rechazados ? "kpi--mal" : ""));
      cuerpo.appendChild(k);
      var items = d.items || [];
      if (!items.length) { cuerpo.appendChild(vacio(C, "Sin comprobantes con estos filtros")); return; }
      var t = C.h("div", "tarj tarj--tabla"), tb = C.h("table", "tabla"), th = C.h("thead"), tr = C.h("tr");
      ["Fecha", "Tipo", "Número", "Cliente", "Total", "Estado"].forEach(function (x, i) { var c = C.h("th", i === 4 ? "num" : "", x); c.scope = "col"; tr.appendChild(c); });
      th.appendChild(tr); tb.appendChild(th); var bd = C.h("tbody");
      items.forEach(function (x) {
        var f = C.h("tr");
        f.appendChild(C.h("td", null, ddmm(x.dia) + (x.ts ? " " + C.hhmm(x.ts) : "")));
        f.appendChild(C.h("td", null, x.tipo ? x.tipo.charAt(0).toUpperCase() + x.tipo.slice(1) : ""));
        f.appendChild(C.h("td", "mono", [x.serie, x.numero].filter(Boolean).join("-")));
        f.appendChild(C.h("td", null, x.cliente || ""));
        f.appendChild(C.h("td", "num", C.soles(x.total)));
        var e = C.h("td"); var es = String(x.estado || ""); e.appendChild(chip(C, es, /rechaz|error/i.test(es) ? "mal" : /pend/i.test(es) ? "aviso" : /anul/i.test(es) ? "" : "ok")); if (x.ambiente && !/prod/i.test(x.ambiente)) e.appendChild(C.h("small", "nota", " " + x.ambiente)); f.appendChild(e);
        bd.appendChild(f);
      });
      tb.appendChild(bd); t.appendChild(tb); cuerpo.appendChild(t);
    }
    pintarFiltros(); pedir();
  };

  /* =========================================================================================
     DASHBOARD — adminDashboard
     ========================================================================================= */
  V.dashboard = function (zona, cab, C) {
    var F = estado("dash", { atajo: "7", desde: sumarDias(hoyOp(), -6), hasta: hoyOp(), canal: "todos" });
    var hoy = hoyOp();
    if (F.atajo === "hoy") F.desde = F.hasta = hoy; else if (F.atajo === "7") { F.desde = sumarDias(hoy, -6); F.hasta = hoy; } else if (F.atajo === "30") { F.desde = sumarDias(hoy, -29); F.hasta = hoy; } else if (F.atajo === "mes") { F.desde = inicioMes(hoy); F.hasta = hoy; }
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pintarFiltros() {
      filtros.textContent = "";
      filtros.appendChild(rango(C, F, function (r) { F.atajo = r.atajo; F.desde = r.desde; F.hasta = r.hasta; F.guardar(); pintarFiltros(); pedir(); }));
      filtros.appendChild(segmentos(C, [["todos", "Todo"]].concat(CANALES), F.canal, function (c) { F.canal = c; F.guardar(); pintarFiltros(); pedir(); }, "Canal"));
    }
    function pedir() { cargar(C, cuerpo, "adminDashboard", [{ desde: F.desde, hasta: F.hasta, canal: F.canal }], pintarD, { nota: nota, filas: 8 }); }
    function delta(a, b) { if (a == null || b == null || !b) return ""; var p = (a - b) / b * 100; return (p >= 0 ? "+" : "") + pct(p) + " vs. periodo anterior"; }
    function pintarD(d) {
      cuerpo.textContent = "";
      var k = d.kpis || {}, cp = d.comparado || {};
      var g = C.h("section", "kpis");
      g.appendChild(kpi(C, "Ventas", sol(C, k.ventas), delta(k.ventas, cp.ventas)));
      g.appendChild(kpi(C, "Pedidos", k.pedidos == null ? null : String(k.pedidos), delta(k.pedidos, cp.pedidos)));
      g.appendChild(kpi(C, "Ticket promedio", sol(C, k.ticket)));
      g.appendChild(kpi(C, k.resultado != null ? "Resultado" : "Margen bruto", k.resultado != null ? C.soles(k.resultado) : k.margen != null ? C.soles(k.margen) : null, k.gastos != null ? "Gastos " + C.soles(k.gastos) : F.canal !== "todos" ? "Resultado disponible en «Todo»" : "Faltan costos o gastos del periodo"));
      cuerpo.appendChild(g);
      var serie = d.serie || [];
      if (serie.length > 1) {
        var t0 = tarj(C, "Ventas por día");
        t0.appendChild(columnas(C, serie.map(function (x) { return [x.dia, x.ventas]; }), function (n) { return sol(C, n); }, function (f, i, n) { return n <= 14 || i % Math.ceil(n / 10) === 0 ? (n <= 7 ? diaSem(f[0]) + " " : "") + ddmm(f[0]).slice(0, 2) : ""; }));
        cuerpo.appendChild(t0);
      }
      var r = C.h("div", "rejilla");
      var pc = d.porCanal || {}, t1 = tarj(C, "Por canal");
      t1.appendChild(barras(C, [["Salón", pc.salon], ["Para llevar", pc.llevar], ["Delivery", pc.delivery], ["Tienda", pc.tienda]], function (x) { return sol(C, x); }));
      r.appendChild(t1);
      var t2 = tarj(C, "Por método de pago");
      if (!(d.porMetodo || []).length) t2.appendChild(vacio(C, "Sin datos"));
      else t2.appendChild(barras(C, d.porMetodo.map(function (m) { return [m.metodo, m.total]; }), function (x) { return sol(C, x); }));
      r.appendChild(t2);
      var t3 = tarj(C, "Horas de más venta");
      var ph = (d.porHora || []).filter(function (x) { return x.ventas > 0; });
      if (!ph.length) t3.appendChild(vacio(C, "Sin datos"));
      else t3.appendChild(columnas(C, d.porHora.map(function (x) { return [String(x.h).padStart(2, "0") + ":00", x.ventas]; }), function (n) { return sol(C, n); }, function (f) { return f[0].slice(0, 2); }));
      r.appendChild(t3);
      cuerpo.appendChild(r);
      var r2 = C.h("div", "rejilla rejilla--2");
      var t4 = tarj(C, "Más vendidos");
      if (!(d.ranking || []).length) t4.appendChild(vacio(C, "Sin ventas"));
      (d.ranking || []).slice(0, 10).forEach(function (x, i) { t4.appendChild(filaKV(C, (i + 1) + ". " + x.nombre + " · " + x.cant, C.soles(x.total))); });
      r2.appendChild(t4);
      var t5 = tarj(C, "Menos vendidos");
      if (!(d.menosVendidos || []).length) t5.appendChild(vacio(C, "Sin datos"));
      (d.menosVendidos || []).slice(0, 10).forEach(function (x) { t5.appendChild(filaKV(C, x.nombre + " · " + x.cant, C.soles(x.total))); });
      r2.appendChild(t5);
      cuerpo.appendChild(r2);
      var nc = d.noComercial || {};
      var partes = [];
      if (nc.cortesias && nc.cortesias.n) partes.push("Cortesías: " + nc.cortesias.n + (nc.cortesias.monto ? " (" + C.soles(nc.cortesias.monto) + ")" : ""));
      if (nc.interno && nc.interno.n) partes.push("Consumo interno: " + nc.interno.n + (nc.interno.monto ? " (" + C.soles(nc.interno.monto) + ")" : ""));
      if (partes.length) cuerpo.appendChild(C.h("p", "nota", partes.join(" · ") + ". No cuentan como venta."));
      cuerpo.appendChild(boton(C, "Ganancias del mes", "btn", function () { C.ir("reportes", false, "resultados"); }, "tabla"));
    }
    pintarFiltros(); pedir();
  };

  /* =========================================================================================
     PEDIDOS (operaciones) — adminOperaciones · se actualiza cada 20 s mientras está abierta
     ========================================================================================= */
  var COLS_OP = [["por_aceptar", "Por aceptar"], ["preparacion", "En preparación"], ["listo", "Listos"], ["en_curso", "En camino"]];
  var REPS = { d: null, ts: 0 };
  function repartidores(C) {
    if (REPS.d && Date.now() - REPS.ts < 60000) return Promise.resolve(REPS.d);
    return C.llamar("adminRepartidores", []).then(function (r) { REPS.d = r; REPS.ts = Date.now(); return r; });
  }
  function enviarRepartidor(C, p, alTerminar) {
    repartidores(C).then(function (r) {
      var act = (r.items || []).filter(function (x) { return x.activo !== false && x.whatsapp; }).sort(function (a, b) { return (b.preferido ? 1 : 0) - (a.preferido ? 1 : 0) || (a.prioridad || 9) - (b.prioridad || 9); });
      var c = C.h("div", "elige");
      if (!act.length) c.appendChild(vacio(C, "No hay repartidores con WhatsApp. Agrégalos en Repartidores."));
      act.forEach(function (x) {
        var b = C.h("button", "elige__b"); b.type = "button";
        b.appendChild(C.h("b", null, x.nombre)); b.appendChild(C.h("small", null, [x.preferido ? "Preferido" : "", x.calificacion != null ? x.calificacion.toFixed(1) + " / 5" : "", x.deuda ? "Deuda " + C.soles(x.deuda) : ""].filter(Boolean).join(" · ") || x.whatsapp));
        b.addEventListener("click", function () {
          var v = null; try { v = window.open("", "_blank"); } catch (e) { v = null; }
          c.querySelectorAll("button").forEach(function (y) { y.disabled = true; });
          C.llamar("adminWhatsappReparto", [{ numero: p.numero, repartidorId: x.id }]).then(function (m) {
            olvidar("adminOperaciones"); if (alTerminar) alTerminar();
            var url = "https://wa.me/" + String(m.telefono || "").replace(/\D/g, "") + "?text=" + encodeURIComponent(m.texto || "");
            if (v && !v.closed) { v.location.href = url; w.cerrar(); C.toast("Asignado a " + x.nombre); return; }
            // el navegador bloqueó la ventana: queda el enlace para abrirlo con un toque
            c.textContent = ""; c.appendChild(C.h("p", null, "Asignado a " + x.nombre + "."));
            var a = C.h("a", "btn btn--p", "Abrir WhatsApp"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.addEventListener("click", function () { w.cerrar(); }); c.appendChild(a); a.focus();
          }).catch(function (e) { if (v) v.close(); C.toast(String(e.message || e)); c.querySelectorAll("button").forEach(function (y) { y.disabled = false; }); });
        });
        c.appendChild(b);
      });
      var w = ventana(C, "Enviar a repartidor · #" + (p.nro || p.numero), [c], [boton(C, "Cerrar", "btn", function () { w.cerrar(); })]);
    }).catch(function (e) { C.toast(String(e.message || e)); });
  }
  V.pedidos = function (zona, cab, C) {
    var F = estado("ops", { atajo: "hoy", desde: hoyOp(), hasta: hoyOp(), canales: {}, terminados: false });
    if (F.atajo === "hoy") F.desde = F.hasta = hoyOp();
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    cab.appendChild(boton(C, "Nuevo pedido", "btn btn--p", function () { C.ir("operaciones", false, "p-local-salon"); }, "mas"));
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    var tok = C.token(), timer = null;
    function pintarFiltros() {
      filtros.textContent = "";
      filtros.appendChild(rango(C, F, function (r) { F.atajo = r.atajo; F.desde = r.desde; F.hasta = r.hasta; F.guardar(); pintarFiltros(); pedir(); }));
      filtros.appendChild(multi(C, [["salon", "Salón"], ["llevar", "Para llevar"], ["delivery", "Delivery"], ["tienda", "Tienda"]], F.canales, function (n) { F.canales = n; F.guardar(); pintarFiltros(); pedir(); }, "Canal"));
    }
    function pedir() { cargar(C, cuerpo, "adminOperaciones", [{ desde: F.desde, hasta: F.hasta, canales: selClaves(F.canales) }], pintarO, { nota: nota, sinEsqueleto: !!cuerpo.firstChild }); }
    function pintarO(d) {
      cuerpo.textContent = "";
      var items = d.items || [], cn = d.conteo || {};
      var tab = C.h("div", "tablero");
      COLS_OP.forEach(function (col) {
        var lst = items.filter(function (x) { return x.estado === col[0]; });
        var s = C.h("section", "tablero__c" + (col[0] === "por_aceptar" && lst.length ? " alerta" : ""));
        var hd = C.h("div", "tablero__t"); hd.appendChild(C.h("h2", null, col[1])); hd.appendChild(C.h("span", "tarj__n", String(cn[col[0]] != null ? cn[col[0]] : lst.length))); s.appendChild(hd);
        if (!lst.length) s.appendChild(vacio(C, "Ninguno"));
        lst.forEach(function (p) { s.appendChild(tarjPedido(C, p, pedir)); });
        tab.appendChild(s);
      });
      cuerpo.appendChild(tab);
      var term = items.filter(function (x) { return x.estado === "entregado" || x.estado === "cancelado"; });
      if (term.length) {
        var b = boton(C, (F.terminados ? "Ocultar" : "Ver") + " terminados (" + term.length + ")", "btn btn--chico", function () { F.terminados = !F.terminados; F.guardar(); pintarO(d); });
        cuerpo.appendChild(b);
        if (F.terminados) { var g = C.h("div", "cuentas"); term.forEach(function (p) { g.appendChild(tarjPedido(C, p, pedir)); }); cuerpo.appendChild(g); }
      }
    }
    pintarFiltros(); pedir();
    if (!C.precarga) timer = setInterval(function () { if (!C.vigente(tok)) { clearInterval(timer); return; } if (!document.hidden && F.hasta === hoyOp()) pedir(); }, 20000);
  };
  function tarjPedido(C, p, recargar) {
    var c = C.h("article", "ped" + (p.estado === "cancelado" ? " cta--anul" : ""));
    var a = C.h("div", "ped__a");
    a.appendChild(C.h("b", null, "#" + (p.nro || p.numero)));
    a.appendChild(C.h("span", "ped__h", p.hora || ""));
    a.appendChild(chip(C, canalN(p.canal)));
    if (p.programado) a.appendChild(chip(C, "Para las " + p.programado, "aviso"));
    a.appendChild(C.h("b", "ped__m", C.soles(p.total)));
    c.appendChild(a);
    c.appendChild(C.h("div", "ped__cli", [p.cliente, p.telefono].filter(Boolean).join(" · ")));
    if (p.direccion) c.appendChild(C.h("div", "ped__dir", p.direccion + (p.referencia ? " · " + p.referencia : "")));
    var l = (p.lineas || []).map(function (x) { return x.cant + " × " + x.nombre; }).join(", ");
    if (l) c.appendChild(C.h("div", "ped__l", l));
    var pie = C.h("div", "ped__p");
    var pg = p.pago || {};
    if (pg.metodo || pg.estado) pie.appendChild(chip(C, [pg.metodo, pg.estado].filter(Boolean).join(" · "), /verificar|pendiente/i.test(pg.estado || "") ? "aviso" : /pagado|confirmado/i.test(pg.estado || "") ? "ok" : ""));
    if (p.repartidor) pie.appendChild(chip(C, p.repartidor.nombre));
    if (p.canal === "delivery" && /^(por_aceptar|preparacion|listo)$/.test(p.estado)) pie.appendChild(boton(C, p.repartidor ? "Reenviar" : "Repartidor", "btn btn--chico", function () { enviarRepartidor(C, p, recargar); }, "wa"));
    if (p.maps) { var m = C.h("a", "btn btn--chico", "Mapa"); m.href = p.maps; m.target = "_blank"; m.rel = "noopener"; pie.appendChild(m); }
    pie.appendChild(boton(C, "Abrir", "btn btn--chico", function () { C.abrirAnterior({ v: "pedidos", a: "todos" }); }));
    c.appendChild(pie);
    return c;
  }

  /* =========================================================================================
     REPARTIDORES — adminRepartidores / adminRepartidorGuardar
     ========================================================================================= */
  function formRepartidor(C, x, alGuardar) {
    var no = entrada(C, "text", x ? x.nombre : "", { maxlength: "60", autocomplete: "off" });
    var wa = entrada(C, "tel", x ? x.whatsapp : "", { inputmode: "tel", placeholder: "9xx xxx xxx" });
    var pr = entrada(C, "number", x && x.prioridad >= 1 ? x.prioridad : "", { min: "1", step: "1", inputmode: "numeric" });
    var ta = entrada(C, "number", x && x.tarifa_base != null ? x.tarifa_base : "", { inputmode: "decimal", min: "0", step: "0.50", placeholder: "Ej. 6" });
    var ac = interruptor(C, "Activo", x ? x.activo !== false : true);
    var pf = interruptor(C, "Preferido (se sugiere primero)", x ? x.preferido : false);
    var err = C.h("p", "err");
    var ok = boton(C, "Guardar", "btn btn--p", function () {
      var t = wa.value.replace(/\D/g, "");
      if (!no.value.trim()) { err.textContent = "Escribe el nombre."; no.focus(); return; }
      if (t.length < 9) { err.textContent = "Revisa el número de WhatsApp."; wa.focus(); return; }
      if (pr.value && (!Number.isInteger(Number(pr.value)) || Number(pr.value) < 1)) {
        err.textContent = "Indica una prioridad entera desde 1."; pr.focus(); return;
      }
      ok.disabled = true;
      C.llamar("adminRepartidorGuardar", [{ id: x ? x.id : "", nombre: no.value.trim(), whatsapp: t, prioridad: pr.value === "" ? null : Number(pr.value), tarifa_base: num(ta.value) >= 0 && ta.value !== "" ? num(ta.value) : null, activo: ac.i.checked, preferido: pf.i.checked }]).then(function () {
        w.cerrar(); REPS.d = null; olvidar("adminRepartidores"); C.toast("Guardado"); alGuardar();
      }).catch(function (e) { ok.disabled = false; err.textContent = String(e.message || e); });
    });
    var w = ventana(C, x ? "Editar repartidor" : "Nuevo repartidor", [campo(C, "Nombre", no), campo(C, "WhatsApp", wa), campo(C, "Prioridad", pr, "1 es la más alta"), campo(C, "Pago por servicio (S/)", ta, "Se usa si el pedido no tiene su propia tarifa"), ac.w, pf.w, err], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), ok]);
  }
  V.repartidores = function (zona, cab, C) {
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    cab.appendChild(boton(C, "Nuevo repartidor", "btn btn--p", function () { formRepartidor(C, null, pedir); }, "mas"));
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pedir() { cargar(C, cuerpo, "adminRepartidores", [], pintarR, { nota: nota, filas: 4 }); }
    function pintarR(d) {
      REPS.d = d; REPS.ts = Date.now();
      cuerpo.textContent = "";
      var it = d.items || [];
      if (!it.length) { cuerpo.appendChild(vacio(C, "Sin repartidores. Agrega el primero con su WhatsApp.")); return; }
      var g = C.h("div", "rejilla");
      cuerpo.appendChild(C.h("h2", "", "Saldo de repartidores"));
      it.forEach(function (x) {
        var t = tarj(C, x.nombre, x.activo === false ? chip(C, "Inactivo") : x.preferido ? chip(C, "Preferido", "ok") : null);
        t.appendChild(filaKV(C, "WhatsApp", x.whatsapp || "—"));
        t.appendChild(filaKV(C, "Prioridad", x.prioridad >= 1 ? String(x.prioridad) : "—"));
        t.appendChild(filaKV(C, "Pago por servicio", x.tarifa_base == null ? "—" : C.soles(x.tarifa_base)));
        t.appendChild(filaKV(C, "Calificación", x.calificacion == null ? "—" : x.calificacion.toFixed(1) + " / 5"));
        t.appendChild(filaKV(C, "Servicios (30 días)", x.servicios30 == null ? "—" : String(x.servicios30)));
        if (x.saldo) {
          t.appendChild(filaKV(C, "Pedidos asignados", String(x.saldo.asignados)));
          t.appendChild(filaKV(C, "Efectivo cobrado", C.soles(x.saldo.cobrado)));
          t.appendChild(filaKV(C, "Efectivo liquidado", C.soles(x.saldo.liquidado)));
          t.appendChild(filaKV(C, "Efectivo por entregar", C.soles(x.saldo.pendiente), x.saldo.pendiente > 0 ? "kv--tot" : ""));
        }
        t.appendChild(filaKV(C, "Servicios por pagar", x.deuda == null ? "—" : C.soles(x.deuda), x.deuda > 0 ? "kv--tot" : ""));
        var p = C.h("div", "acc");
        if (x.whatsapp) p.appendChild(boton(C, "Escribir", "btn btn--chico", function () { abrirWa(x.whatsapp.length === 9 ? "51" + x.whatsapp : x.whatsapp, ""); }, "wa"));
        p.appendChild(boton(C, "Editar", "btn btn--chico", function () { formRepartidor(C, x, pedir); }));
        t.appendChild(p); g.appendChild(t);
      });
      cuerpo.appendChild(g);
    }
    pedir();
  };

  /* =========================================================================================
     CATÁLOGO — adminCatalogo (un solo catálogo: restaurante y tienda)
     ========================================================================================= */
  var CAT = {};
  /* margen en % calculado aquí: el servidor manda margen en soles */
  function margenPct(x) { var p = (x.tamanos || []).length ? x.tamanos[0].precio : x.precio; return x.costo != null && p > 0 ? (p - x.costo) / p * 100 : null; }
  function catalogo(C) {
    var c = leerConsulta(clave("adminCatalogo", []), true);
    return c ? Promise.resolve(c.datos) : C.llamar("adminCatalogo", []);
  }
  V.catalogo = function (zona, cab, C) {
    var F = estado("cat", { sec: "", q: "", tipo: "todo" });
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var acc0 = C.h("div", "acc acc--cab"); acc0.appendChild(botonPublicar(C));
    acc0.appendChild(boton(C, "Nuevo producto", "btn", function () { editorProducto(C, ""); }, "mas")); cab.appendChild(acc0);
    // 10-dic: aplicar una vez las fotos nuevas y las opciones de pastas con lomo
    try { var hecho = localStorage.getItem("pga:mejoras-10dic") === "1"; } catch (e) { hecho = false; }
    if (!hecho) {
      var mj = C.h("section", "tarj tarj--alerta mejoras");
      mj.appendChild(C.h("h2", null, "Mejoras listas para la carta"));
      mj.appendChild(C.h("p", "nota", "6 fotos nuevas que coinciden con su plato y las opciones de Fettuccine Alfredo con lomo y Spaghetti a la huancaína con lomo."));
      var bm = boton(C, "Aplicar mejoras de la carta", "btn btn--p", function () {
        bm.disabled = true;
        C.llamar("aplicarMejorasCarta", []).then(function (r) {
          if (r && r.ok === false) { bm.disabled = false; C.toast(r.error || "No se pudo aplicar."); return; }
          try { localStorage.setItem("pga:mejoras-10dic", "1"); } catch (e) {}
          C.toast("Listo: " + ((r && r.fotos) || []).length + " fotos" + (r && r.publicada ? " · carta publicada" : ""));
          mj.remove();
        }).catch(function (x) { bm.disabled = false; C.toast(String(x && x.message || x)); });
      });
      mj.appendChild(bm); zona.appendChild(mj);
    }
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    var datos = null;
    if (!C.precarga) CAT.recargar = function () { if (zona.isConnected) pedir(); };
    function pintarFiltros() {
      filtros.textContent = "";
      var f = C.h("div", "filtros__f");
      var bq = C.h("label", "buscador"); bq.appendChild(C.ico("buscar")); var q = entrada(C, "search", F.q, { placeholder: "Buscar producto", "aria-label": "Buscar producto" }); bq.appendChild(q);
      var tq = null; q.addEventListener("input", function () { clearTimeout(tq); tq = setTimeout(function () { F.q = q.value.trim(); F.guardar(); if (datos) pintarK(datos); }, 150); });
      f.appendChild(bq);
      f.appendChild(segmentos(C, [["todo", "Todo"], ["rest", "Restaurante"], ["tienda", "Tienda"]], F.tipo, function (t) { F.tipo = t; F.guardar(); pintarFiltros(); if (datos) pintarK(datos); }, "Tipo"));
      if (datos && (datos.secciones || []).length) {
        var s = lista(C, [["", "Todas las categorías"]].concat(datos.secciones.map(function (x) { return [x.id, x.titulo]; })), F.sec);
        s.setAttribute("aria-label", "Categoría"); s.className = "sel";
        s.addEventListener("change", function () { F.sec = s.value; F.guardar(); pintarK(datos); }); f.appendChild(s);
      }
      filtros.appendChild(f);
    }
    function pedir() { cargar(C, cuerpo, "adminCatalogo", [], function (d) { datos = d; pintarFiltros(); pintarK(d); }, { nota: nota, filas: 8 }); }
    function pintarK(d) {
      cuerpo.textContent = "";
      var q = (F.q || "").toLowerCase(), secs = {}; (d.secciones || []).forEach(function (s) { secs[s.id] = s.titulo; });
      var it = (d.items || []).filter(function (x) {
        if (F.sec && x.seccion !== F.sec) return false;
        if (F.tipo === "tienda" && !x.tienda) return false;
        if (F.tipo === "rest" && x.tienda && !x.cocina) return false;
        return !q || [x.nombre, x.nombreInterno, x.descripcion].join(" ").toLowerCase().indexOf(q) >= 0;
      });
      var conCosto = it.filter(function (x) { return x.costo != null && margenPct(x) != null; });
      var k = C.h("section", "kpis kpis--3");
      k.appendChild(kpi(C, "Productos", String(it.length), it.filter(function (x) { return x.disponible === false; }).length + " no disponibles"));
      k.appendChild(kpi(C, "Con costo", String(conCosto.length), it.length ? pct(conCosto.length / it.length * 100) + " del total" : ""));
      var mp = conCosto.length ? conCosto.reduce(function (a, x) { return a + margenPct(x); }, 0) / conCosto.length : null;
      k.appendChild(kpi(C, "Margen promedio", mp == null ? null : pct(mp), "de los productos con costo"));
      cuerpo.appendChild(k);
      if (!it.length) { cuerpo.appendChild(vacio(C, "Sin productos con estos filtros")); return; }
      var porSec = {}, orden = [];
      it.forEach(function (x) { var s = x.seccion || ""; if (!porSec[s]) { porSec[s] = []; orden.push(s); } porSec[s].push(x); });
      var ordSec = {}; (d.secciones || []).forEach(function (s, i) { ordSec[s.id] = s.orden != null ? s.orden : i; });
      orden.sort(function (a, b) { return (ordSec[a] != null ? ordSec[a] : 999) - (ordSec[b] != null ? ordSec[b] : 999); });
      orden.forEach(function (s) {
        cuerpo.appendChild(C.h("h2", "sec-t", secs[s] || s || "Sin categoría"));
        var g = C.h("div", "prods");
        porSec[s].forEach(function (x) {
          var b = C.h("button", "prod" + (x.disponible === false ? " prod--off" : "")); b.type = "button";
          var f = C.h("span", "prod__f"); if (x.foto) { var im = C.h("img"); im.src = x.foto; im.alt = ""; im.loading = "lazy"; f.appendChild(im); } b.appendChild(f);
          var t = C.h("span", "prod__t"); t.appendChild(C.h("b", null, x.nombre));
          if (x.nombreInterno && x.nombreInterno !== x.nombre) t.appendChild(C.h("small", null, "Cocina: " + x.nombreInterno));
          var pr = (x.tamanos || []).length ? x.tamanos.map(function (z) { return (z.etiqueta || z.clave) + " " + C.soles(z.precio).replace("S/ ", ""); }).join(" · ") : sol(C, x.precio);
          t.appendChild(C.h("small", "prod__p", pr)); b.appendChild(t);
          var mg = margenPct(x);
          if (mg != null) b.appendChild(chip(C, pct(mg), mg < 55 ? "aviso" : "ok"));
          else if (x.disponible === false) b.appendChild(chip(C, "No disponible"));
          b.addEventListener("click", function () { fichaProducto(C, x, secs); });
          g.appendChild(b);
        });
        cuerpo.appendChild(g);
      });
    }
    pedir();
  };
  function fichaProducto(C, x, secs) {
    var n = [];
    if (x.foto) { var im = C.h("img", "ficha__img"); im.src = x.foto; im.alt = x.nombre; n.push(im); }
    var t = C.h("div", "ficha");
    t.appendChild(filaKV(C, "Nombre para el cliente", x.nombre));
    t.appendChild(filaKV(C, "Nombre interno", x.nombreInterno || x.nombre));
    t.appendChild(filaKV(C, "Categoría", secs[x.seccion] || x.seccion || "—"));
    if ((x.tamanos || []).length) x.tamanos.forEach(function (z) { t.appendChild(filaKV(C, "Tamaño " + (z.etiqueta || z.clave), C.soles(z.precio))); });
    else t.appendChild(filaKV(C, "Precio", sol(C, x.precio)));
    t.appendChild(filaKV(C, "Costo", sol(C, x.costo)));
    var mg = margenPct(x);
    t.appendChild(filaKV(C, "Margen", mg == null ? "Falta la receta o el costo" : pct(mg) + (x.margen != null ? " · " + C.soles(x.margen) : "")));
    t.appendChild(filaKV(C, "Disponible", x.disponible === false ? "No" : "Sí"));
    if (x.canales) t.appendChild(filaKV(C, "Se vende en", Array.isArray(x.canales) ? x.canales.map(canalN).join(", ") : String(x.canales)));
    t.appendChild(filaKV(C, "Tipo", [x.cocina ? "Cocina" : "", x.tienda ? "Tienda" : ""].filter(Boolean).join(" y ") || "—"));
    if ((x.grupos || []).length) t.appendChild(filaKV(C, "Opciones", x.grupos.length + (x.grupos.length === 1 ? " grupo" : " grupos")));
    n.push(t);
    if (x.descripcion) n.push(C.h("p", "nota", x.descripcion));
    var w = ventana(C, x.nombre, n, [boton(C, "Cerrar", "btn", function () { w.cerrar(); }), boton(C, "Editar", "btn btn--p", function () { w.cerrar(); editorProducto(C, x.id); })]);
  }

  /* ---------- editor de producto (nombre comercial, interno, descripción, categoría, precio o tamaños, disponibilidad, canales, opciones) ---------- */
  var ETQ_TAM = { personale: "Personal", personal: "Personal", media: "Mediana", mediana: "Mediana", famiglia: "Familiar", familiar: "Familiar" };
  var INTENTOS = new Map();
  function hayPublicar(C) { CAT.revision = (CAT.revision || 0) + 1; CAT.pendiente = true; olvidar("adminCatalogo"); var b = document.getElementById("pga-publicar"); if (b) b.hidden = false; }
  /* Componentes de stock: qué productos descuenta este producto al venderse (fijos y elegidos por el cliente). */
  function editorComponentes(C, id) {
    var w = C.h("section", "comp");
    w.appendChild(C.h("h3", "sec-t", "Componentes de stock"));
    var ayuda = C.h("p", "nota", "Si este producto es un pack, combo o promoción, indica qué productos descuenta del stock al venderse. Así no lleva stock propio.");
    w.appendChild(ayuda);
    var cuerpo = C.h("div", "comp__c"); w.appendChild(cuerpo);
    cuerpo.appendChild(PG_SPINNER(C.h("div", "vacio")));
    var D = null, receta = [];
    C.llamar("productoComponentes", [id]).then(function (r) {
      D = r || {}; receta = (D.receta || []).map(function (x) { return Object.assign({}, x); }); pintar();
    }).catch(function (e) { cuerpo.textContent = ""; cuerpo.appendChild(C.h("p", "nota", /Acción no válida/.test(String(e && e.message)) ? "Disponible cuando se actualice el servidor." : String(e && e.message || e))); });
    function prod(idp) { return (D.productos || []).filter(function (x) { return x.id === idp; })[0]; }
    function pintar() {
      cuerpo.textContent = "";
      if (D.origen === "defecto") cuerpo.appendChild(C.h("p", "comp__origen", "Receta sugerida automáticamente. Puedes ajustarla."));
      var ul = C.h("div", "comp__lista");
      if (!receta.length) ul.appendChild(C.h("p", "nota", "Sin componentes: el producto lleva su propio stock (si no pasa por cocina)."));
      receta.forEach(function (x, i) {
        var f = C.h("div", "comp__f");
        var cant = C.h("input"); cant.type = "number"; cant.min = "1"; cant.max = "50"; cant.step = "1"; cant.value = x.cantidad || 1; cant.className = "comp__cant"; cant.setAttribute("aria-label", "Cantidad");
        cant.addEventListener("input", function () { x.cantidad = Math.max(1, Math.min(50, Math.floor(Number(cant.value) || 1))); });
        cant.addEventListener("blur", function () { cant.value = x.cantidad || 1; });   // muestra lo que se guardará (entero 1–50)
        f.appendChild(cant);
        if (x.grupo) {
          var g = C.h("div", "comp__t"); g.appendChild(C.h("b", null, "Elige el cliente: " + (x.nombreGrupo || x.grupo)));
          var ops = (x.opciones || []).map(function (o) { return o.nombre + (o.productoId ? "" : " (sin vincular)"); });
          if (ops.length) g.appendChild(C.h("small", null, ops.join(" · ")));
          f.appendChild(g);
        } else {
          var pr = prod(x.productoId), sel = C.h("select", "comp__prod"); sel.setAttribute("aria-label", "Producto");
          (D.productos || []).forEach(function (q) { var o = C.h("option", null, q.nombre); o.value = q.id; if (q.id === x.productoId) o.selected = true; sel.appendChild(o); });
          if (!pr && x.productoId) { var o0 = C.h("option", null, x.nombre || x.productoId); o0.value = x.productoId; o0.selected = true; sel.insertBefore(o0, sel.firstChild); }
          var st = C.h("select", "comp__tam"); st.setAttribute("aria-label", "Tamaño");
          function tamOpc() {
            st.textContent = ""; var pq = prod(x.productoId), tt = (pq || {}).tamanos || [];
            if (!pq && x.tam) { var oo = C.h("option", null, x.tam); oo.value = x.tam; oo.selected = true; st.appendChild(oo); st.hidden = false; return; }   // producto fuera de la lista: conserva su tamaño
            st.hidden = !tt.length; tt.forEach(function (tn) { var nm = typeof tn === "string" ? tn : (tn.clave || tn.nombre || tn.etiqueta); var o = C.h("option", null, (tn && tn.etiqueta) || nm); o.value = nm; if (nm === x.tam) o.selected = true; st.appendChild(o); });
            if (tt.length && !tt.some(function (tn) { return (typeof tn === "string" ? tn : (tn.clave || tn.nombre || tn.etiqueta)) === x.tam; })) x.tam = st.value; if (!tt.length) x.tam = "";
          }
          sel.addEventListener("change", function () { x.productoId = sel.value; x.tam = ""; tamOpc(); });
          st.addEventListener("change", function () { x.tam = st.value; });
          tamOpc();
          f.appendChild(sel); f.appendChild(st);
        }
        var q = boton(C, "", "btn btn--chico btn--ic", function () { receta.splice(i, 1); pintar(); }, "cerrar"); q.setAttribute("aria-label", "Quitar componente"); f.appendChild(q);
        ul.appendChild(f);
      });
      cuerpo.appendChild(ul);
      var acc = C.h("div", "acc");
      if ((D.productos || []).length) acc.appendChild(boton(C, "Agregar producto", "btn btn--chico", function () { var p0 = D.productos[0]; receta.push({ productoId: p0.id, tam: "", cantidad: 1 }); pintar(); }, "mas"));
      (D.grupos || []).forEach(function (g) {
        if (receta.some(function (x) { return x.grupo === g.id; })) return;
        acc.appendChild(boton(C, "Agregar elección: " + g.nombre, "btn btn--chico", function () { receta.push({ grupo: g.id, nombreGrupo: g.nombre, cantidad: 1 }); pintar(); }, "mas"));
      });
      var msg = C.h("p", "err");
      var gb = boton(C, "Guardar componentes", "btn btn--p btn--chico", function () {
        gb.disabled = true; msg.textContent = "";
        Array.prototype.forEach.call(cuerpo.querySelectorAll("input,select,button"), function (el) { el.disabled = true; });   // sin cambios mientras guarda
        var envio = receta.map(function (x) { return x.grupo ? { grupo: x.grupo, cantidad: x.cantidad || 1 } : { productoId: x.productoId, tam: x.tam || "", cantidad: x.cantidad || 1 }; });
        C.llamar("productoComponentesGuardar", [id, envio]).then(function (r) {
          if (!r || !Array.isArray(r.receta)) { pintar(); msg.textContent = "El servidor no confirmó la receta. Vuelve a abrir el producto."; return; }
          D = r; receta = r.receta.map(function (x) { return Object.assign({}, x); }); pintar();
          C.toast(!envio.length && r.origen === "defecto" ? "Se restauró la receta sugerida" : "Componentes guardados");
          if (C.olvidar) C.olvidar("stockLocalListar");
        }).catch(function (e) { pintar(); var m2 = cuerpo.querySelector(".err"); if (m2) m2.textContent = String(e && e.message || e); });
      });
      acc.appendChild(gb);
      cuerpo.appendChild(acc); cuerpo.appendChild(msg);
    }
    return w;
  }
  function editorProducto(C, id) {
    var cu = C.h("div", "editor"); esqueleto(C, cu, 6);
    var guardar = boton(C, "Guardar", "btn btn--p", function () {}); guardar.disabled = true;
    var w = ventana(C, id ? "Editar producto" : "Nuevo producto", [cu], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), guardar], true);
    C.llamar("adminProducto", [id || ""]).then(function (p) {
      cu.textContent = "";
      var no = entrada(C, "text", p.nombre || "", { maxlength: "80" });
      var ni = entrada(C, "text", p.nombreInterno || "", { maxlength: "40", placeholder: "Como lo llama la cocina" });
      var de = C.h("textarea"); de.rows = 3; de.maxLength = 300; de.value = p.descripcion || "";
      var secs = (p.secciones || []).map(function (x) { return [x.id, x.titulo]; }).concat([["__nueva", "Nueva categoría…"]]);
      var se = lista(C, secs, p.seccion || (secs[0] && secs[0][0]));
      var sn = entrada(C, "text", "", { maxlength: "40", placeholder: "Nombre de la categoría" }); var snW = campo(C, "Nueva categoría", sn); snW.hidden = se.value !== "__nueva";
      se.addEventListener("change", function () { snW.hidden = se.value !== "__nueva"; if (!snW.hidden) sn.focus(); });
      var f1 = C.h("div", "campos2"); f1.appendChild(campo(C, "Nombre para el cliente", no)); f1.appendChild(campo(C, "Nombre interno", ni));
      cu.appendChild(f1); cu.appendChild(campo(C, "Descripción", de));
      var f2 = C.h("div", "campos2"); f2.appendChild(campo(C, "Categoría", se)); f2.appendChild(snW); cu.appendChild(f2);
      // precio o tamaños
      var tams = (p.tamanos || []).map(function (t) { return { clave: t.clave, etiqueta: t.etiqueta || ETQ_TAM[String(t.clave).toLowerCase()] || t.clave, precio: t.precio }; });
      var conTam = interruptor(C, "Tiene tamaños", tams.length > 0);
      var pr = entrada(C, "number", p.precio != null ? p.precio : "", { inputmode: "decimal", min: "0", step: "0.50" });
      var prW = campo(C, "Precio (S/)", pr);
      var tW = C.h("div", "tams");
      function pintarTams() {
        tW.textContent = "";
        tams.forEach(function (t, i) {
          var f = C.h("div", "tams__f");
          f.appendChild(C.h("b", null, t.etiqueta));
          var ip = entrada(C, "number", t.precio != null ? t.precio : "", { inputmode: "decimal", min: "0", step: "0.50", "aria-label": "Precio " + t.etiqueta });
          ip.addEventListener("input", function () { t.precio = ip.value === "" ? null : num(ip.value); }); f.appendChild(ip);
          if (!t.existente) { var q = boton(C, "", "btn btn--chico btn--ic", function () { tams.splice(i, 1); pintarTams(); }, "cerrar"); q.setAttribute("aria-label", "Quitar " + t.etiqueta); f.appendChild(q); }
          tW.appendChild(f);
        });
        var faltan = [["Personale", "Personal"], ["Media", "Mediana"], ["Famiglia", "Familiar"]].filter(function (x) { return !tams.some(function (t) { return ETQ_TAM[String(t.clave).toLowerCase()] === x[1]; }); });
        if (faltan.length) { var ag = C.h("div", "acc"); faltan.forEach(function (x) { ag.appendChild(boton(C, "Agregar " + x[1], "btn btn--chico", function () { tams.push({ clave: x[0], etiqueta: x[1], precio: null }); pintarTams(); }, "mas")); }); tW.appendChild(ag); }
      }
      tams.forEach(function (t) { t.existente = true; });
      function modoPrecio() { prW.hidden = conTam.i.checked; tW.hidden = !conTam.i.checked; if (conTam.i.checked && !tams.length) tams.push({ clave: "Personale", etiqueta: "Personal", precio: pr.value === "" ? null : num(pr.value) }); pintarTams(); }
      conTam.i.addEventListener("change", modoPrecio);
      cu.appendChild(C.h("h3", "sec-t", "Precio"));
      cu.appendChild(conTam.w); cu.appendChild(prW); cu.appendChild(tW); modoPrecio();
      if (p.costo != null) cu.appendChild(C.h("p", "nota", "Costo de la receta: " + C.soles(p.costo)));
      // disponibilidad y canales
      cu.appendChild(C.h("h3", "sec-t", "Venta"));
      var di = interruptor(C, "Disponible", p.disponible !== false); cu.appendChild(di.w);
      var can = {}; (p.canales || []).forEach(function (c) { can[c] = true; });
      var canW = C.h("div");
      function pintarCan() { canW.textContent = ""; canW.appendChild(multi(C, [["salon", "Salón"], ["llevar", "Para llevar"], ["delivery", "Delivery"], ["tienda", "Tienda"]], can, function (n) { can = n; pintarCan(); }, "Dónde se vende")); }
      pintarCan(); cu.appendChild(grupoCampo(C, "Se vende en", canW));
      var tc = C.h("div", "campos2"); var co = interruptor(C, "Pasa por cocina", p.cocina !== false), ti = interruptor(C, "Producto de tienda", !!p.tienda); tc.appendChild(co.w); tc.appendChild(ti.w); cu.appendChild(tc);
      // opciones
      var gs = {}; (p.grupos || []).forEach(function (g) { gs[g.id || g] = true; });
      var disp = p.gruposDisponibles || [];
      if (disp.length) {
        cu.appendChild(C.h("h3", "sec-t", "Opciones y adicionales"));
        var gW = C.h("div");
        var pintarG = function () { gW.textContent = ""; gW.appendChild(multi(C, disp.map(function (g) { return [g.id, g.nombre + (g.opciones ? " · " + g.opciones : "")]; }), gs, function (n) { gs = n; pintarG(); }, "Opciones")); };
        pintarG(); cu.appendChild(gW);
      }
      // 10-dic: packs, combos y promos descuentan sus productos (no tienen stock propio)
      if (p.id) cu.appendChild(editorComponentes(C, p.id));
      var err = C.h("p", "err"); cu.appendChild(err);
      guardar.disabled = false;
      var sid = solicitud();
      guardar.onclick = function () {
        err.textContent = "";
        if (!no.value.trim()) { err.textContent = "Escribe el nombre."; no.focus(); return; }
        if (se.value === "__nueva" && !sn.value.trim()) { err.textContent = "Escribe el nombre de la categoría."; sn.focus(); return; }
        var body = { id: p.id || "", solicitudId: sid, version: p.version != null ? p.version : (p.campos && p.campos.version), nombre: no.value.trim(), nombreInterno: ni.value.trim(), descripcion: de.value.trim(),
          seccion: se.value === "__nueva" ? "" : se.value, seccionNueva: se.value === "__nueva" ? { titulo: sn.value.trim() } : null,
          disponible: di.i.checked, canales: selClaves(can), grupos: selClaves(gs), cocina: co.i.checked, tienda: ti.i.checked };
        if (conTam.i.checked) {
          if (!tams.length || tams.some(function (t) { return t.precio == null || !(t.precio >= 0); })) { err.textContent = "Pon el precio de cada tamaño."; return; }
          body.tamanos = tams.map(function (t) { return { clave: t.clave, etiqueta: t.etiqueta, precio: t.precio }; }); body.precio = tams[0].precio;
        } else {
          if (pr.value === "" || !(num(pr.value) >= 0)) { err.textContent = "Escribe el precio."; pr.focus(); return; }
          body.precio = num(pr.value); body.tamanos = [];
        }
        guardar.disabled = true;
        C.llamar("adminProductoGuardar", [body]).then(function () { w.cerrar(); C.toast("Guardado. Publica para que se vea en la carta."); hayPublicar(C); if (CAT.recargar) CAT.recargar(); })
          .catch(function (e) { guardar.disabled = false; err.textContent = String(e.message || e); });
      };
    }).catch(function (e) { cu.textContent = ""; cu.appendChild(vacio(C, String(e.message || e))); });
  }
  function botonPublicar(C) {
    var b = boton(C, "Publicar cambios", "btn btn--p", function () {
      b.disabled = true; var revision = CAT.revision = (CAT.revision || 0) + 1;
      C.llamar("publicarCarta", []).then(function (r) { if (CAT.revision === revision) CAT.pendiente = false; var a = document.getElementById("pga-publicar") || b; a.hidden = !CAT.pendiente; b.disabled = false; C.toast((r && r.mensaje) || "Carta publicada"); })
        .catch(function (e) { b.disabled = false; C.toast(String(e.message || e)); });
    }, "web");
    b.id = "pga-publicar"; b.hidden = !CAT.pendiente;
    var revision = CAT.revision;
    C.llamar("panelInicio", []).then(function (r) { if (CAT.revision !== revision || !r) return; CAT.pendiente = !!r.pendientes; var a = document.getElementById("pga-publicar"); if (a) a.hidden = !CAT.pendiente; }).catch(function () {});
    return b;
  }

  /* =========================================================================================
     ARMAR PROMOCIÓN — adminPromoCotizar (productos reales, precio, descuento, costo y margen)
     ========================================================================================= */
  V.promo = function (zona, cab, C) {
    var P = estado("promo", { comps: [], precio: "" });
    var cuerpo = C.h("div", "promo"); zona.appendChild(cuerpo);
    var res = C.h("section", "tarj promo__res");
    var tok = C.token(), tCot = null;
    catalogo(C).then(function (d) { if (C.vigente(tok)) pintarP(d); }).catch(function (e) { cuerpo.appendChild(vacio(C, String(e.message || e))); });
    function pintarP(d) {
      cuerpo.textContent = "";
      var por = {}; (d.items || []).forEach(function (x) { por[x.id] = x; });
      var izq = C.h("section", "tarj");
      izq.appendChild(C.h("h2", null, "Productos de la promoción"));
      var bq = C.h("label", "buscador"); bq.appendChild(C.ico("buscar")); var q = entrada(C, "search", "", { placeholder: "Agregar producto", "aria-label": "Agregar producto" }); bq.appendChild(q); izq.appendChild(bq);
      var sug = C.h("div", "sug"); izq.appendChild(sug);
      q.addEventListener("input", function () {
        sug.textContent = ""; var t = q.value.trim().toLowerCase(); if (t.length < 2) return;
        (d.items || []).filter(function (x) { return x.nombre.toLowerCase().indexOf(t) >= 0; }).slice(0, 8).forEach(function (x) {
          var b = C.h("button", "sug__b", x.nombre); b.type = "button";
          b.addEventListener("click", function () { P.comps.push({ productoId: x.id, tam: (x.tamanos || [])[0] ? x.tamanos[0].clave : "", cantidad: 1 }); P.guardar(); q.value = ""; sug.textContent = ""; pintarP(d); });
          sug.appendChild(b);
        });
      });
      var ul = C.h("div", "promo__l");
      if (!P.comps.length) ul.appendChild(vacio(C, "Busca y agrega los productos que incluye"));
      P.comps.forEach(function (c, i) {
        var x = por[c.productoId]; if (!x) return;
        var f = C.h("div", "promo__f");
        f.appendChild(C.h("b", null, x.nombre));
        if ((x.tamanos || []).length) { var s = lista(C, x.tamanos.map(function (z) { return [z.clave, z.etiqueta || z.clave]; }), c.tam); s.setAttribute("aria-label", "Tamaño"); s.addEventListener("change", function () { c.tam = s.value; P.guardar(); cotizar(); }); f.appendChild(s); }
        var st = C.h("div", "paso");
        var m = boton(C, "−", "btn btn--chico", function () { if (c.cantidad > 1) { c.cantidad--; P.guardar(); pintarP(d); } }); m.setAttribute("aria-label", "Quitar uno");
        var mas = boton(C, "+", "btn btn--chico", function () { c.cantidad++; P.guardar(); pintarP(d); }); mas.setAttribute("aria-label", "Agregar uno");
        st.appendChild(m); st.appendChild(C.h("span", null, String(c.cantidad))); st.appendChild(mas); f.appendChild(st);
        var qx = boton(C, "", "btn btn--chico btn--ic", function () { P.comps.splice(i, 1); P.guardar(); pintarP(d); }, "cerrar"); qx.setAttribute("aria-label", "Quitar " + x.nombre); f.appendChild(qx);
        ul.appendChild(f);
      });
      izq.appendChild(ul);
      var pr = entrada(C, "number", P.precio, { inputmode: "decimal", min: "0", step: "0.50" });
      pr.addEventListener("input", function () { P.precio = pr.value; P.guardar(); res.textContent = ""; clearTimeout(tCot); tCot = setTimeout(cotizar, 300); });
      izq.appendChild(campo(C, "Precio de la promoción (S/)", pr));
      var g = C.h("div", "rejilla rejilla--2"); g.appendChild(izq); g.appendChild(res); cuerpo.appendChild(g);
      cotizar();
    }
    function cotizar() {
      res.textContent = ""; res.appendChild(C.h("h2", null, "Resultado"));
      if (!P.comps.length) { res.appendChild(vacio(C, "Agrega productos para calcular")); return; }
      var s = C.h("span", "sk sk--l"); res.appendChild(s);
      var args = [{ componentes: JSON.parse(JSON.stringify(P.comps)), precio: num(P.precio) > 0 ? num(P.precio) : null }], firma = JSON.stringify(args);
      var sec = res._sec = (res._sec || 0) + 1;
      C.llamar("adminPromoCotizar", args).then(function (r) {
        if (!C.vigente(tok) || res._sec !== sec || firma !== JSON.stringify([{ componentes: P.comps, precio: num(P.precio) > 0 ? num(P.precio) : null }])) return;
        res.textContent = ""; res.appendChild(C.h("h2", null, "Resultado"));
        res.appendChild(filaKV(C, "Precio normal", sol(C, r.original)));
        res.appendChild(filaKV(C, "Precio promoción", sol(C, r.precio), "kv--tot"));
        res.appendChild(filaKV(C, "Descuento", r.descuento == null ? "—" : C.soles(r.descuento) + " (" + pct(r.descuentoPct) + ")"));
        res.appendChild(filaKV(C, "Costo", sol(C, r.costo)));
        res.appendChild(filaKV(C, "Margen", r.margen == null ? "—" : C.soles(r.margen) + " (" + pct(r.margenPct) + ")", r.margenPct != null && r.margenPct < 40 ? "kv--mal" : ""));
        if ((r.faltantes || []).length) res.appendChild(C.h("p", "nota", "Sin costo: " + r.faltantes.join(", ") + ". El margen no los incluye."));
        res.appendChild(boton(C, "Guardar como promoción", "btn btn--p", function () { formPromo(C, r, JSON.parse(JSON.stringify(P.comps))); }, "etiqueta"));
      }).catch(function (e) { if (res._sec !== sec) return; res.textContent = ""; res.appendChild(C.h("h2", null, "Resultado")); res.appendChild(vacio(C, String(e.message || e))); });
    }
  };

  var DIAS_SEM = [["lun", "Lun"], ["mar", "Mar"], ["mie", "Mié"], ["jue", "Jue"], ["vie", "Vie"], ["sab", "Sáb"], ["dom", "Dom"]];
  function formPromo(C, cot, componentes) {
    var P = estado("promo", { comps: [], precio: "" });
    var no = entrada(C, "text", "", { maxlength: "60", placeholder: "Ej. Combo pareja" });
    var de = entrada(C, "text", "", { maxlength: "160", placeholder: "Lo que verá el cliente" });
    var dias = { mar: true, mie: true, jue: true, vie: true, sab: true, dom: true }, dW = C.h("div");
    function pintarD() { dW.textContent = ""; dW.appendChild(multi(C, DIAS_SEM, dias, function (n) { dias = n; pintarD(); }, "Días")); }
    pintarD();
    var hd = entrada(C, "time", ""), hh = entrada(C, "time", "");
    var vd = entrada(C, "date", hoyOp()), vh = entrada(C, "date", "");
    var f1 = C.h("div", "campos2"); f1.appendChild(campo(C, "Desde la hora", hd, "Vacío = todo el horario")); f1.appendChild(campo(C, "Hasta la hora", hh));
    var f2 = C.h("div", "campos2"); f2.appendChild(campo(C, "Empieza", vd)); f2.appendChild(campo(C, "Termina", vh, "Vacío = sin fin"));
    var err = C.h("p", "err"), sid = solicitud();
    var ok = boton(C, "Guardar promoción", "btn btn--p", function () {
      if (!no.value.trim()) { err.textContent = "Ponle nombre."; no.focus(); return; }
      if (!selClaves(dias).length) { err.textContent = "Elige al menos un día."; return; }
      if (!(cot.precio > 0)) { err.textContent = "Falta el precio de la promoción."; return; }
      if (vh.value && vh.value < vd.value) { err.textContent = "La fecha final es antes de la inicial."; return; }
      ok.disabled = true; err.textContent = "";
      var cuerpoPromo = [{ solicitudId: sid, nombre: no.value.trim(), descripcion: de.value.trim(), componentes: componentes, precio: cot.precio,
        dias: DIAS_SEM.map(function (x) { return x[0]; }).filter(function (k) { return dias[k]; }), desde: hd.value || null, hasta: hh.value || null, vigenciaDesde: vd.value || null, vigenciaHasta: vh.value || null }];
      w.cerrar(); P.comps = []; P.precio = ""; P.guardar(); hayPublicar(C);
      C.ir("carta", false, "catalogo");
      C.enviar("adminPromoGuardar", cuerpoPromo, { invalidar: ["adminCalendario", "adminCatalogo"], alListo: function () { C.toast("Promoción guardada. Publica la carta para que se vea."); hayPublicar(C); if (CAT.recargar) CAT.recargar(); } });
    });
    var w = ventana(C, "Guardar promoción · " + C.soles(cot.precio), [campo(C, "Nombre", no), campo(C, "Descripción", de), grupoCampo(C, "Días", dW), f1, f2, err], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), ok]);
  }

  /* =========================================================================================
     PROPINAS — adminPropinasPendientes / adminPropinasPagar
     ========================================================================================= */
  V.propinas = function (zona, cab, C) {
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pedir() { cargar(C, cuerpo, "adminPropinasPendientes", [], pintarP, { nota: nota, filas: 4 }); }
    function pintarP(d) {
      cuerpo.textContent = "";
      var k = C.h("section", "kpis kpis--3");
      k.appendChild(kpi(C, "Por entregar", sol(C, d.total), "propinas electrónicas"));
      k.appendChild(kpi(C, "Personas", String((d.items || []).length)));
      cuerpo.appendChild(k);
      if (!(d.items || []).length) { cuerpo.appendChild(vacio(C, "No hay propinas pendientes")); return; }
      var g = C.h("div", "rejilla rejilla--2");
      d.items.forEach(function (x) {
        var t = tarj(C, x.nombre || "Sin nombre", chip(C, C.soles(x.pendiente), "aviso"));
        var sel = {}; (x.cobros || []).forEach(function (c) { sel[c.id] = true; });
        var tot = C.h("b");
        var pagando = false;
        function elegidos() { return (x.cobros || []).filter(function (c) { return sel[c.id]; }).map(function (c) { return c.id; }); }
        function suma() { var s = 0; (x.cobros || []).forEach(function (c) { if (sel[c.id]) s += c.propina || 0; }); tot.textContent = C.soles(s); pagar.disabled = pagando || !elegidos().length; return s; }
        (x.cobros || []).forEach(function (c) {
          var l = C.h("label", "chk"); var i = C.h("input"); i.type = "checkbox"; i.checked = true;
          i.addEventListener("change", function () { sel[c.id] = i.checked; suma(); });
          l.appendChild(i); l.appendChild(C.h("span", null, ddmm(c.dia) + (c.ts ? " " + C.hhmm(c.ts) : "") + " · " + (c.metodo || "") + (c.ref ? " · " + c.ref : ""))); l.appendChild(C.h("b", null, C.soles(c.propina) + (c.comision > 0 ? " neto (descuento " + C.soles(c.comision) + ")" : "")));
          t.appendChild(l);
        });
        var me = lista(C, [["efectivo", "Efectivo de la caja"], ["yape", "Yape"], ["transferencia", "Transferencia"]], "efectivo"); me.className = "sel"; me.setAttribute("aria-label", "Cómo se paga");
        var pagar = boton(C, "Entregar", "btn btn--p", function () {
          var s = suma(); if (pagando || !elegidos().length) return;
          var body = { personaId: x.id, cobroIds: elegidos(), medio: me.value }, firma = JSON.stringify(body);
          if (!INTENTOS.has(firma)) INTENTOS.set(firma, solicitud());
          body.solicitudId = INTENTOS.get(firma); pagando = true; pagar.disabled = true; t.classList.add("tarj--env");
          C.enviar("adminPropinasPagar", [body], { invalidar: ["adminPropinasPendientes", "adminCajaDia"], alListo: function () { C.toast("Entregado " + C.soles(s) + " a " + (x.nombre || "")); pedir(); },
            alFallar: function () { pagando = false; t.classList.remove("tarj--env"); suma(); } });
        });
        var pie = C.h("div", "pago"); pie.appendChild(C.h("span", null, "Total")); pie.appendChild(tot); pie.appendChild(me); pie.appendChild(pagar);
        t.appendChild(pie); suma(); g.appendChild(t);
      });
      cuerpo.appendChild(g);
    }
    pedir();
  };

  /* =========================================================================================
     PAGOS A REPARTIDORES — adminRepartoPendiente / adminRepartoLiquidar
     ========================================================================================= */
  V.pagosReparto = function (zona, cab, C) {
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pedir() { cargar(C, cuerpo, "adminRepartoPendiente", [{}], pintarR, { nota: nota, filas: 4 }); }
    function pintarR(d) {
      cuerpo.textContent = "";
      var k = C.h("section", "kpis kpis--3");
      k.appendChild(kpi(C, "Por pagar", sol(C, d.total), d.total == null ? "Falta la tarifa de algún repartidor" : ""));
      k.appendChild(kpi(C, "Repartidores", String((d.items || []).length)));
      cuerpo.appendChild(k);
      if (!(d.items || []).length) { cuerpo.appendChild(vacio(C, "No hay servicios por pagar")); return; }
      var g = C.h("div", "rejilla rejilla--2");
      d.items.forEach(function (x) {
        var t = tarj(C, x.nombre, chip(C, x.total == null ? "Sin tarifa" : C.soles(x.total), x.total == null ? "mal" : "aviso"));
        var sel = {}; (x.servicios || []).forEach(function (s) { sel[s.numero] = true; });
        var tot = C.h("b");
        var pagando = false;
        function elegidos() { return (x.servicios || []).filter(function (v) { return sel[v.numero]; }).map(function (v) { return v.numero; }); }
        function suma() { var s = 0, falta = false; (x.servicios || []).forEach(function (v) { if (!sel[v.numero]) return; if (v.tarifa == null) falta = true; else s += v.tarifa; }); tot.textContent = falta ? "—" : C.soles(s); pagar.disabled = pagando || falta || !elegidos().length; return falta ? null : s; }
        (x.servicios || []).forEach(function (v) {
          var l = C.h("label", "chk"); var i = C.h("input"); i.type = "checkbox"; i.checked = true;
          i.addEventListener("change", function () { sel[v.numero] = i.checked; suma(); });
          l.appendChild(i); l.appendChild(C.h("span", null, ddmm(v.dia) + " · #" + (v.nro || v.numero) + (v.cliente ? " · " + v.cliente : ""))); l.appendChild(C.h("b", null, v.tarifa == null ? "Sin tarifa" : C.soles(v.tarifa)));
          t.appendChild(l);
        });
        if (x.total == null) t.appendChild(boton(C, "Poner tarifa", "btn btn--chico", function () { C.ir("operaciones", false, "repartidores"); }));
        var me = lista(C, [["efectivo", "Efectivo de la caja"], ["yape", "Yape"], ["transferencia", "Transferencia"]], "efectivo"); me.className = "sel"; me.setAttribute("aria-label", "Cómo se paga");
        var pagar = boton(C, "Pagar", "btn btn--p", function () {
          var s = suma(); if (pagando || s == null || !elegidos().length) return;
          var body = { repartidorId: x.repartidorId, numeros: elegidos(), medio: me.value }, firma = JSON.stringify(body);
          if (!INTENTOS.has(firma)) INTENTOS.set(firma, solicitud());
          body.solicitudId = INTENTOS.get(firma); pagando = true; pagar.disabled = true; t.classList.add("tarj--env");
          C.enviar("adminRepartoLiquidar", [body], { invalidar: ["adminRepartoPendiente", "adminCajaDia", "adminRepartidores"], alListo: function () { C.toast("Pagado " + C.soles(s) + " a " + x.nombre); pedir(); },
            alFallar: function () { pagando = false; t.classList.remove("tarj--env"); suma(); } });
        });
        var pie = C.h("div", "pago"); pie.appendChild(C.h("span", null, "Total")); pie.appendChild(tot); pie.appendChild(me); pie.appendChild(pagar);
        t.appendChild(pie); suma(); g.appendChild(t);
      });
      cuerpo.appendChild(g);
    }
    pedir();
  };

  /* =========================================================================================
     CALENDARIO — adminCalendario (semana o mes)
     ========================================================================================= */
  V.calendario = function (zona, cab, C) {
    var F = estado("cal", { modo: "semana", ref: hoyOp() });
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    cab.appendChild(boton(C, "Editar promociones", "btn", function () { C.ir("carta", false, "promos"); }, "calendario"));
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function rangoAct() {
      if (F.modo === "semana") { var l = lunes(F.ref); return { desde: l, hasta: sumarDias(l, 6) }; }
      var ini = inicioMes(F.ref), d = new Date(ini + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0);
      return { desde: lunes(ini), hasta: sumarDias(lunes(d.toISOString().slice(0, 10)), 6) };
    }
    function titulo() { if (F.modo === "semana") { var r = rangoAct(); return ddmm(r.desde) + " al " + ddmm(r.hasta); } var d = new Date(F.ref + "T12:00:00Z"); return MESES[d.getUTCMonth()].replace(/^./, function (c) { return c.toUpperCase(); }) + " " + d.getUTCFullYear(); }
    function mover(n) { if (F.modo === "semana") F.ref = sumarDias(F.ref, 7 * n); else { var d = new Date(inicioMes(F.ref) + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); F.ref = d.toISOString().slice(0, 10); } F.guardar(); pintarFiltros(); pedir(); }
    function pintarFiltros() {
      filtros.textContent = "";
      filtros.appendChild(segmentos(C, [["semana", "Semana"], ["mes", "Mes"]], F.modo, function (m) { F.modo = m; F.guardar(); pintarFiltros(); pedir(); }, "Vista"));
      var nav = C.h("div", "calnav");
      var a = boton(C, "", "btn btn--chico btn--ic", function () { mover(-1); }, "izquierda"); a.setAttribute("aria-label", "Anterior");
      var b = boton(C, "", "btn btn--chico btn--ic", function () { mover(1); }, "derecha"); b.setAttribute("aria-label", "Siguiente");
      nav.appendChild(a); nav.appendChild(C.h("b", null, titulo())); nav.appendChild(b);
      nav.appendChild(boton(C, "Hoy", "btn btn--chico", function () { F.ref = hoyOp(); F.guardar(); pintarFiltros(); pedir(); }));
      filtros.appendChild(nav);
    }
    function pedir() { var r = rangoAct(); cargar(C, cuerpo, "adminCalendario", [r], pintarCal, { nota: nota }); }
    function pintarCal(d) {
      cuerpo.textContent = "";
      var r = rangoAct(), porDia = {};
      (d.eventos || []).forEach(function (e) { (porDia[e.dia] = porDia[e.dia] || []).push(e); });
      var g = C.h("div", "cal cal--" + F.modo);
      ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].forEach(function (x) { g.appendChild(C.h("div", "cal__dn", x)); });
      var mesRef = F.ref.slice(0, 7), hoy = hoyOp();
      for (var dia = r.desde; dia <= r.hasta; dia = sumarDias(dia, 1)) {
        var c = C.h("div", "cal__d" + (dia === hoy ? " hoy" : "") + (F.modo === "mes" && dia.slice(0, 7) !== mesRef ? " fuera" : ""));
        c.appendChild(C.h("span", "cal__n", String(Number(dia.slice(8, 10)))));
        (porDia[dia] || []).forEach(function (e) {
          var b = C.h("button", "cal__e" + (e.tipo ? " t-" + e.tipo : "")); b.type = "button";
          b.appendChild(C.h("b", null, e.nombre)); if (e.desde || e.hasta) b.appendChild(C.h("small", null, [e.desde, e.hasta].filter(Boolean).join("–")));
          b.title = e.nombre + (e.desde ? " · " + e.desde + "–" + (e.hasta || "") : "");
          b.addEventListener("click", function () { C.ir("carta", false, "promos"); });
          c.appendChild(b);
        });
        g.appendChild(c);
      }
      cuerpo.appendChild(g);
      if (!(d.eventos || []).length) cuerpo.appendChild(vacio(C, "Sin promociones en estas fechas"));
    }
    pintarFiltros(); pedir();
  };

  /* =========================================================================================
     CUPONES — adminCupones / adminCuponCrear / adminCuponActivo
     ========================================================================================= */
  function formCupon(C, pre, alGuardar) {
    pre = pre || {};
    var co = entrada(C, "text", pre.codigo || "", { maxlength: "20", autocapitalize: "characters", autocomplete: "off", placeholder: "VERANO10" });
    co.addEventListener("input", function () { var p = co.selectionStart; co.value = co.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); try { co.setSelectionRange(p, p); } catch (e) {} });
    var ti = lista(C, [["porcentaje", "Porcentaje"], ["monto", "Monto fijo (S/)"]], pre.tipo || "porcentaje");
    var va = entrada(C, "number", pre.valor || "", { inputmode: "decimal", min: "0", step: "1" });
    var mi = entrada(C, "number", pre.minimo || "", { inputmode: "decimal", min: "0", step: "1", placeholder: "Sin mínimo" });
    var de = entrada(C, "date", pre.desde || hoyOp()), ha = entrada(C, "date", pre.hasta || "");
    var us = entrada(C, "number", pre.usosMax || "", { inputmode: "numeric", min: "1", step: "1", placeholder: "Sin límite" });
    var ds = entrada(C, "text", pre.descripcion || "", { maxlength: "120", placeholder: "Para qué es (solo lo ves tú)" });
    var err = C.h("p", "err");
    var fila = C.h("div", "campos2"); fila.appendChild(campo(C, "Tipo", ti)); fila.appendChild(campo(C, "Descuento", va));
    var fila2 = C.h("div", "campos2"); fila2.appendChild(campo(C, "Desde", de)); fila2.appendChild(campo(C, "Hasta", ha, "Vacío = sin fin"));
    var fila3 = C.h("div", "campos2"); fila3.appendChild(campo(C, "Compra mínima (S/)", mi)); fila3.appendChild(campo(C, "Usos máximos", us));
    var ok = boton(C, "Crear cupón", "btn btn--p", function () {
      var v = num(va.value);
      if (co.value.length < 3) { err.textContent = "El código debe tener al menos 3 letras o números."; co.focus(); return; }
      if (!(v > 0) || (ti.value === "porcentaje" && v > 100)) { err.textContent = "Revisa el descuento."; va.focus(); return; }
      if (mi.value && !(num(mi.value) >= 0)) { err.textContent = "Revisa la compra mínima."; mi.focus(); return; }
      if (us.value && !(num(us.value) >= 1 && Math.round(num(us.value)) === num(us.value))) { err.textContent = "Los usos máximos deben ser un número entero."; us.focus(); return; }
      if (ha.value && ha.value < de.value) { err.textContent = "La fecha final es antes de la inicial."; ha.focus(); return; }
      ok.disabled = true; err.textContent = "";
      C.llamar("adminCuponCrear", [{ codigo: co.value, tipo: ti.value, valor: v, minimo: num(mi.value) > 0 ? num(mi.value) : null, desde: de.value || null, hasta: ha.value || null, usosMax: num(us.value) > 0 ? Math.round(num(us.value)) : null, activo: true, descripcion: ds.value.trim() }]).then(function (r) {
        w.cerrar(); C.toast("Cupón " + (r && r.codigo || co.value) + " creado"); olvidar("adminCupones"); if (alGuardar) alGuardar(r);
      }).catch(function (e) { ok.disabled = false; err.textContent = String(e.message || e); });
    });
    var w = ventana(C, "Nuevo cupón", [campo(C, "Código", co), fila, fila2, fila3, campo(C, "Descripción", ds), err], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), ok]);
  }
  V.cupones = function (zona, cab, C) {
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    cab.appendChild(boton(C, "Nuevo cupón", "btn btn--p", function () { formCupon(C, null, pedir); }, "mas"));
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pedir() { cargar(C, cuerpo, "adminCupones", [], pintarCu, { nota: nota, filas: 4 }); }
    function pintarCu(d) {
      cuerpo.textContent = "";
      var it = d.items || [];
      if (!it.length) { cuerpo.appendChild(vacio(C, "Sin cupones todavía")); return; }
      var hoy = hoyOp();
      var g = C.h("div", "rejilla");
      it.forEach(function (x) {
        var vencido = x.hasta && x.hasta < hoy, agotado = x.usosMax && x.usos >= x.usosMax, futuro = x.desde && x.desde > hoy;
        var t = tarj(C, x.codigo, chip(C, !x.activo ? "Pausado" : vencido ? "Vencido" : agotado ? "Agotado" : futuro ? "Programado" : "Activo", x.activo && !vencido && !agotado && !futuro ? "ok" : ""));
        t.appendChild(C.h("div", "kpi__v", x.valor == null ? "—" : x.tipo === "monto" ? C.soles(x.valor) : (x.valor + "%")));
        if (x.descripcion) t.appendChild(C.h("p", "nota", x.descripcion));
        t.appendChild(filaKV(C, "Vigencia", (x.desde ? ddmm(x.desde) : "Desde siempre") + " – " + (x.hasta ? ddmm(x.hasta) : "sin fin")));
        t.appendChild(filaKV(C, "Usos", (x.usos || 0) + (x.usosMax ? " de " + x.usosMax : "")));
        if (x.minimo) t.appendChild(filaKV(C, "Compra mínima", C.soles(x.minimo)));
        var sw = interruptor(C, "Activo", x.activo);
        sw.i.addEventListener("change", function () {
          sw.i.disabled = true;
          C.llamar("adminCuponActivo", [x.codigo, sw.i.checked]).then(function () { olvidar("adminCupones"); C.toast(sw.i.checked ? "Cupón activo" : "Cupón pausado"); pedir(); })
            .catch(function (e) { sw.i.checked = !sw.i.checked; sw.i.disabled = false; C.toast(String(e.message || e)); });
        });
        t.appendChild(sw.w); g.appendChild(t);
      });
      cuerpo.appendChild(g);
    }
    pedir();
  };

  /* =========================================================================================
     CLIENTES (CRM) — adminClientes / adminClienteFicha
     ========================================================================================= */
  V.clientes = function (zona, cab, C) {
    var F = estado("cli", { q: "", orden: "reciente" });
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    var tq = null;
    function pintarFiltros() {
      filtros.textContent = "";
      var f = C.h("div", "filtros__f");
      var bq = C.h("label", "buscador"); bq.appendChild(C.ico("buscar")); var q = entrada(C, "search", F.q, { placeholder: "Nombre o celular", "aria-label": "Buscar cliente" }); bq.appendChild(q);
      q.addEventListener("input", function () { clearTimeout(tq); tq = setTimeout(function () { F.q = q.value.trim(); F.guardar(); pedir(); }, 350); });
      f.appendChild(bq);
      f.appendChild(segmentos(C, [["reciente", "Recientes"], ["gasto", "Más gasto"], ["frecuencia", "Más frecuentes"]], F.orden, function (o) { F.orden = o; F.guardar(); pintarFiltros(); pedir(); }, "Orden"));
      var actualizar = boton(C, "Actualizar directorio", "btn", function () {
        actualizar.disabled = true;
        C.llamar("clientesActualizar", [false]).then(function (r) {
          C.toast("Directorio actualizado · " + r.clientes + " clientes"); pedir();
        }).catch(function (e) { C.toast(e.message); }).finally(function () { actualizar.disabled = false; });
      });
      f.appendChild(actualizar); filtros.appendChild(f);
    }
    function pedir() { cargar(C, cuerpo, "adminClientes", [{ q: F.q, orden: F.orden, limite: 120 }], pintarCl, { nota: nota }); }
    function pintarCl(d) {
      cuerpo.textContent = "";
      var it = d.items || [];
      if (!it.length) { cuerpo.appendChild(vacio(C, F.q ? "Sin resultados" : "Sin clientes registrados")); return; }
      var t = C.h("div", "tarj tarj--tabla"), tb = C.h("table", "tabla"), th = C.h("thead"), tr = C.h("tr");
      ["Cliente", "Pedidos", "Gasto", "Ticket", "Último", "Cada"].forEach(function (x, i) { var c = C.h("th", i > 0 && i < 4 ? "num" : "", x); c.scope = "col"; tr.appendChild(c); });
      th.appendChild(tr); tb.appendChild(th); var bd = C.h("tbody");
      it.forEach(function (x) {
        var f = C.h("tr", "clic"); f.tabIndex = 0;
        var c0 = C.h("td"); c0.appendChild(C.h("b", null, x.nombre || "Sin nombre")); c0.appendChild(C.h("small", "bloque", [x.telefono, x.favorito].filter(Boolean).join(" · "))); f.appendChild(c0);
        f.appendChild(C.h("td", "num", x.pedidos == null ? "—" : String(x.pedidos)));
        f.appendChild(C.h("td", "num", sol(C, x.gasto)));
        f.appendChild(C.h("td", "num", sol(C, x.ticket)));
        f.appendChild(C.h("td", null, fechaCorta(x.ultimo)));
        f.appendChild(C.h("td", null, x.diasEntre ? Math.round(x.diasEntre) + " días" : "—"));
        f.addEventListener("click", function () { fichaCliente(C, x, pedir); });
        f.addEventListener("keydown", function (e) { if (e.key === "Enter") fichaCliente(C, x, pedir); });
        bd.appendChild(f);
      });
      tb.appendChild(bd); t.appendChild(tb); cuerpo.appendChild(t);
    }
    pintarFiltros(); pedir();
  };
  function fichaCliente(C, x, refrescar) {
    var cu = C.h("div", "ficha"); esqueleto(C, cu, 4);
    var w = ventana(C, x.nombre || x.telefono || "Cliente", [cu], null, true);
    C.llamar("adminClienteFicha", [x.id]).then(function (f) {
      cu.textContent = "";
      var k = C.h("section", "kpis");
      k.appendChild(kpi(C, "Gasto total", sol(C, f.gasto)));
      k.appendChild(kpi(C, "Pedidos", f.pedidos ? String(f.pedidos.length) : null));
      k.appendChild(kpi(C, "Ticket", sol(C, f.ticket)));
      k.appendChild(kpi(C, "Frecuencia", f.frecuenciaDias ? "Cada " + Math.round(f.frecuenciaDias) + " días" : "—", f.puntos != null ? f.puntos + " puntos" : ""));
      cu.appendChild(k);
      var acc = C.h("div", "acc");
      if (f.telefono) acc.appendChild(boton(C, "WhatsApp", "btn btn--chico", function () { var t = String(f.telefono).replace(/\D/g, ""); abrirWa(t.length === 9 ? "51" + t : t, "Hola " + String(f.nombre || "").split(" ")[0] + ", "); }, "wa"));
      acc.appendChild(boton(C, "Crear cupón de un uso", "btn btn--chico", function () {
        var base = String(f.nombre || "CLIENTE").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 8) || "CLIENTE";
        formCupon(C, { codigo: base + "10", tipo: "porcentaje", valor: 10, usosMax: 1, descripcion: "Un uso, para " + (f.nombre || f.telefono || "") });
      }, "etiqueta"));
      cu.appendChild(acc);
      var r = C.h("div", "rejilla rejilla--2");
      var t1 = tarj(C, "Favoritos");
      if (!(f.favoritos || []).length) t1.appendChild(vacio(C, "Sin datos"));
      (f.favoritos || []).slice(0, 6).forEach(function (z) { t1.appendChild(filaKV(C, z.nombre, String(z.cant))); });
      r.appendChild(t1);
      var t2 = tarj(C, "Pedidos por mes");
      if (!(f.porMes || []).length) t2.appendChild(vacio(C, "Sin datos"));
      else t2.appendChild(columnas(C, f.porMes.slice().sort(function (a, b) { return a.mes < b.mes ? -1 : 1; }).slice(-12).map(function (m) { return [m.mes, m.n]; }), String, function (q) { return q[0].slice(5, 7); }));
      r.appendChild(t2);
      cu.appendChild(r);
      if ((f.direcciones || []).length) { var t3 = tarj(C, "Direcciones"); f.direcciones.forEach(function (dd) { t3.appendChild(C.h("div", "kv", typeof dd === "string" ? dd : [dd.direccion, dd.referencia].filter(Boolean).join(" · "))); }); cu.appendChild(t3); }
      var t4 = tarj(C, "Historial");
      if (!(f.pedidos || []).length) t4.appendChild(vacio(C, "Sin pedidos"));
      (f.pedidos || []).slice(0, 15).forEach(function (p) {
        t4.appendChild(filaKV(C, (p.ts ? new Date(p.ts).toLocaleDateString("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "2-digit" }) + " · " : "") + canalN(p.canal) + ((p.lineas || []).length ? " · " + p.lineas.map(function (l) { return l.cant + " " + l.nombre; }).join(", ") : ""), C.soles(p.total)));
      });
      cu.appendChild(t4);
      if ((f.opiniones || []).length) { var t5 = tarj(C, "Opiniones"); f.opiniones.forEach(function (o) { t5.appendChild(filaKV(C, (o.comentario || "Sin comentario"), o.estrellas + " / 5")); }); cu.appendChild(t5); }
      if (f.telefono) {
        var datos = tarj(C, "Datos del cliente"), notas = C.h("textarea");
        notas.rows = 3; notas.maxLength = 500; notas.value = f.notas || "";
        var etiquetas = entrada(C, "text", f.etiquetas || "", { placeholder: "Separadas por coma" });
        datos.append(campo(C, "Notas internas", notas), campo(C, "Etiquetas", etiquetas));
        var acciones = C.h("div", "acc");
        function accion(texto, cls, fn) {
          acciones.appendChild(boton(C, texto, cls, async function () {
            var botones = acciones.querySelectorAll("button");
            botones.forEach(function (b) { b.disabled = true; });
            try { await fn(); }
            catch (e) { C.toast(e.message); }
            finally { botones.forEach(function (b) { b.disabled = false; }); }
          }));
        }
        accion("Guardar notas y etiquetas", "btn btn--p", async function () {
          await C.llamar("clientesGuardarNota", [f.telefono, notas.value, etiquetas.value]);
          C.toast("Notas y etiquetas guardadas"); refrescar();
        });
        accion("Exportar datos (CSV)", "btn", async function () {
          var r = await C.llamar("clientesExportarCsv", [f.telefono]);
          var a = C.h("a"), url = URL.createObjectURL(new Blob([r.csv], { type: "text/csv;charset=utf-8" }));
          a.href = url; a.download = r.nombre; a.click();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        });
        accion("Anonimizar cliente", "btn btn--mal", async function () {
          if (!window.confirm("¿Anonimizar a " + (f.nombre || f.telefono) + "? Se borrarán los datos personales de sus pedidos y sus notas. Las ventas se conservan. Esta acción es irreversible.")) return;
          var r = await C.llamar("clientesOlvidar", [f.telefono, true]);
          w.cerrar(); C.toast("Cliente anonimizado · " + r.pedidos + " pedidos"); refrescar();
        });
        datos.appendChild(acciones); cu.appendChild(datos);
      } else if (f.notas) cu.appendChild(C.h("p", "nota", f.notas));
    }).catch(function (e) { cu.textContent = ""; cu.appendChild(vacio(C, String(e.message || e))); });
    return w;
  }

  /* =========================================================================================
     GANANCIAS DEL MES — finanzasPanel {accion:'inicio', mes} (P&L, gastos y planilla, dentro del panel)
     Reemplaza el panel de Finanzas aparte. Altas de gasto por la cola (idempotentes por cid).
     ========================================================================================= */
  function mesSuma(m, n) { var y = +m.slice(0, 4), mm = +m.slice(5, 7) - 1 + n; y += Math.floor(mm / 12); mm = ((mm % 12) + 12) % 12; return y + "-" + ("0" + (mm + 1)).slice(-2); }
  function mesNombre(m) { return MESES[+m.slice(5, 7) - 1].replace(/^./, function (c) { return c.toUpperCase(); }) + " " + m.slice(0, 4); }
  function siNo(v) { return v === true || String(v).toUpperCase() === "SI"; }
  function noPagado(v) { return v === false || String(v).toUpperCase() === "NO"; }
  function formGastoMes(C, d, g, alGuardar) {
    var cats = (d.catalogos && d.catalogos.categorias) || { Otros: ["Otros"] }, metodos = (d.catalogos && d.catalogos.metodos) || ["Efectivo"];
    var lineas = ((d.catalogos && d.catalogos.lineas) || ["general"]).map(function (k) { return [k, (d.catalogos.lineaNombre || {})[k] || k]; });
    var hoy = d.hoy || hoyOp();
    var fe = entrada(C, "date", g ? g.fecha : hoy), mo = entrada(C, "number", g ? g.monto : "", { inputmode: "decimal", min: "0", step: "0.10" });
    var ca = lista(C, Object.keys(cats).map(function (k) { return [k, k]; }), g ? g.categoria : "Operación");
    var su = C.h("select");
    function subs() { su.textContent = ""; (cats[ca.value] || []).forEach(function (x) { var o = C.h("option", null, x); o.value = x; if (g && g.subcategoria === x) o.selected = true; su.appendChild(o); }); }
    ca.addEventListener("change", subs); subs();
    var me = lista(C, metodos.map(function (x) { return [x, x]; }), g ? g.metodo : "Efectivo");
    var li = lista(C, lineas, g ? g.linea : "general");
    var pv = entrada(C, "text", g ? g.proveedor || "" : "", { maxlength: "60" });
    var pa = interruptor(C, "Ya está pagado", g ? !noPagado(g.pagado) : true);
    var re = interruptor(C, "Se repite cada mes", g ? siNo(g.recurrente) : false);
    var err = C.h("p", "err"), cid = solicitud();
    var ok = boton(C, g ? "Guardar cambios" : "Registrar gasto", "btn btn--p", function () {
      var m = num(mo.value);
      if (!(m > 0)) { err.textContent = "Escribe el monto."; mo.focus(); return; }
      if (!fe.value) { err.textContent = "Elige la fecha."; fe.focus(); return; }
      var cuerpo = { accion: "gastoGuardar", gasto: { id: g ? g.id : "", cid: g ? "" : cid, fecha: fe.value, categoria: ca.value, subcategoria: su.value, linea: li.value, monto: m, metodo: me.value, pagado: pa.i.checked, recurrente: re.i.checked, proveedor: pv.value.trim() } };
      if (g) ["tipo", "vence", "comprobante", "notas"].forEach(function (k) { if (g[k] != null) cuerpo.gasto[k] = g[k]; });
      w.cerrar();
      C.enviar("finanzasPanel", [cuerpo], { invalidar: ["finanzasPanel", "adminDashboard"], alListo: function () { C.toast(g ? "Gasto actualizado" : "Gasto registrado"); alGuardar(); }, alFallar: alGuardar });
    });
    var f1 = C.h("div", "fila2"); f1.appendChild(campo(C, "Monto (S/)", mo)); f1.appendChild(campo(C, "Fecha", fe));
    var f2 = C.h("div", "fila2"); f2.appendChild(campo(C, "Categoría", ca)); f2.appendChild(campo(C, "Detalle", su));
    var f3 = C.h("div", "fila2"); f3.appendChild(campo(C, "Cómo se pagó", me)); f3.appendChild(campo(C, "Negocio", li));
    var w = ventana(C, g ? "Editar gasto" : "Nuevo gasto del mes", [f1, f2, f3, campo(C, "Proveedor", pv), pa.w, re.w, err], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), ok]);
  }
  function finDetalle(C, r) {
    var d = C.h("details", "fin-rubro");
    var s = C.h("summary");
    s.appendChild(filaKV(C, r.nombre, sol(C, r.monto)));
    d.appendChild(s);
    if (r.nota) d.appendChild(C.h("p", "nota", r.nota));
    // Crea las filas al abrir para mantener ágil el estado de resultados.
    d.addEventListener("toggle", function pintar() {
      if (!d.open) return;
      d.removeEventListener("toggle", pintar);
      (r.grupos || []).forEach(function (g) { d.appendChild(finDetalle(C, g)); });
      (r.detalle || []).forEach(function (x) {
        d.appendChild(filaKV(C, [ddmm(x.dia), x.concepto].filter(Boolean).join(" · "), sol(C, x.monto)));
      });
      if (!(r.detalle || []).length && !(r.grupos || []).length && !r.nota) d.appendChild(C.h("p", "nota", "Sin movimientos"));
    });
    return d;
  }

  function finCampoConfig(C, clave, etiqueta, valor, opciones, alGuardar) {
    var form = C.h("form", "fin-config");
    var input = C.h(opciones ? "select" : "input");
    if (opciones) {
      opciones.forEach(function (x) {
        var op = C.h("option", null, x[1]); op.value = x[0]; input.appendChild(op);
      });
    } else {
      input.type = "number"; input.step = "any"; input.min = "0"; input.required = true;
    }
    input.value = valor == null ? "" : valor;
    form.appendChild(campo(C, etiqueta, input));
    var guardar = boton(C, "Guardar", "btn", function () {});
    guardar.type = "submit";
    form.appendChild(guardar);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      guardar.disabled = true;
      var tok = C.token();
      C.enviar("finanzasPanel", [{ accion: "supuestoGuardar", clave: clave, valor: input.value }], {
        invalidar: ["finanzasPanel"],
        alListo: function () { if (C.vigente(tok)) { C.toast("Configuración guardada"); alGuardar(); } },
        alFallar: function () { guardar.disabled = false; }
      });
    });
    return form;
  }

  function finConfig(C, configuracion, pl, alGuardar) {
    var d = C.h("details", "fin-rubro");
    d.appendChild(C.h("summary", null, "Configuración de resultados"));
    var valores = Object.create(null);
    (configuracion || []).forEach(function (x) { valores[x.clave] = x.valor; });
    var anio = (pl.mes || hoyOp()).slice(0, 4);
    [["comision_tarjeta_pct", "Comisión POS (%)"], ["comision_banco_pct", "Comisión del banco (%)"],
      ["comision_tarjeta_modo", "Cálculo del banco", [["sucesiva", "Sobre el saldo después del POS"], ["bruto", "Sobre el bruto"]]],
      ["depreciacion_mes", "Depreciación y amortización mensual (S/)"], ["equilibrio_dias", "Días efectivos (0 usa días con ventas)"],
      ["uit:" + anio, "UIT de " + anio + " (S/)"], ["renta_tramo_pct", "Tasa hasta 15 UIT (%)"], ["renta_exceso_pct", "Tasa sobre el exceso (%)"]]
      .forEach(function (x) {
        d.appendChild(finCampoConfig(C, x[0], x[1], x[0] === "uit:" + anio ? pl.uit : valores[x[0]], x[2], alGuardar));
      });
    return d;
  }

  function finTarjetasVista(C, tarjetas) {
    var t = tarj(C, "Cobros con tarjeta");
    [["venta", "Ventas"], ["propina", "Propinas del personal"]].forEach(function (x) {
      var k = x[0], a = tarjetas[k];
      var d = finDetalle(C, { nombre: x[1] + " · neto", monto: a.neto,
        nota: k === "propina" ? "Neto calculado con las tasas vigentes. La liquidación del panel descuenta la comisión de la propina." : "",
        detalle: [["Bruto", a.bruto], ["Comisión POS", a.pos], ["Comisión bancaria", a.banco], ["Comisión total", a.total], ["Neto", a.neto]]
          .map(function (v) { return { concepto: v[0], monto: v[1] }; }) });
      var movs = tarjetas.movimientos.filter(function (m) { return m[k].bruto > 0; });
      var porOperacion = C.h("details", "fin-rubro");
      porOperacion.appendChild(C.h("summary", null, "Por operación (" + movs.length + ")"));
      porOperacion.addEventListener("toggle", function pintar() {
        if (!porOperacion.open) return;
        porOperacion.removeEventListener("toggle", pintar);
        movs.forEach(function (m) {
          var v = m[k];
          porOperacion.appendChild(finDetalle(C, { nombre: ddmm(m.dia) + " · " + m.ref, monto: v.neto,
            detalle: [["Bruto", v.bruto], ["POS", v.pos], ["Banco", v.banco], ["Comisión total", v.total], ["Neto", v.neto]]
              .map(function (f) { return { concepto: f[0], monto: f[1] }; }) }));
        });
      });
      t.appendChild(d); t.appendChild(porOperacion);
    });
    return t;
  }

  function finEquilibrioVista(C, e) {
    var t = tarj(C, "Punto de equilibrio");
    [["Costos fijos del mes", sol(C, e.fijos)], ["Costos variables del período", sol(C, e.variables)],
      ["Margen de contribución", pct(e.mcPct)], ["Días efectivos", e.diasEfectivos == null ? "—" : String(e.diasEfectivos)],
      ["Ventas netas necesarias al mes", sol(C, e.ventasNetas)], ["Por semana", sol(C, e.semanal)], ["Por día", sol(C, e.diario)],
      ["Falta vender", sol(C, e.falta)], ["Posición", e.estado ? e.estado + " · " + C.soles(Math.abs(e.diferencia)) : "Sin margen positivo"]]
      .forEach(function (x) { t.appendChild(filaKV(C, x[0], x[1])); });
    return t;
  }

  function finMetasVista(C, cuerpo, nota) {
    function pedir() {
      cargar(C, cuerpo, "finanzasPanel", [{ accion: "metas" }], function (d) {
        cuerpo.textContent = "";
        if (!d.diaria || !d.semanal) { cuerpo.appendChild(vacio(C, "Metas no disponibles")); return; }
        var g = C.h("div", "rejilla rejilla--2"), p = d.porcentajes || {};
        [["Meta diaria", d.diaria, p.avanceDiarioPct, "meta_dia:" + d.dia],
          ["Meta semanal", d.semanal, p.avanceSemanalPct, "meta_semana:" + d.lunes]].forEach(function (x) {
          var a = x[1], t = tarj(C, x[0], pct(x[2]));
          [["Objetivo", a.objetivo], ["Alcanzado", a.alcanzado], ["Restante", a.restante]]
            .forEach(function (f) { t.appendChild(filaKV(C, f[0], sol(C, f[1]))); });
          t.appendChild(finCampoConfig(C, x[3], "Meta manual (S/, 0 usa la automática)", a.manual, null, pedir));
          g.appendChild(t);
        });
        cuerpo.appendChild(g);
        var comp = tarj(C, "Comparaciones", ddmm(d.dia));
        [["Ayer a la misma hora", d.ayerMismaHora, p.vsAyerMismaHoraPct],
          ["Mismo día de la semana pasada a la misma hora", d.mismoDiaSemanaPasadaMismaHora, p.vsSemanaPasadaMismaHoraPct],
          ["Semana pasada al mismo corte", d.semanaPasadaEquivalente, d.vsSemanaEquivalentePct]]
          .forEach(function (x) { comp.appendChild(filaKV(C, x[0], sol(C, x[1]) + " · " + pct(x[2]))); });
        cuerpo.appendChild(comp);
        var ev = tarj(C, "Evolución semanal");
        (d.evolucion || []).forEach(function (x) { ev.appendChild(filaKV(C, diaSem(x.dia) + " " + ddmm(x.dia), sol(C, x.alcanzado) + " de " + sol(C, x.objetivo))); });
        cuerpo.appendChild(ev);
        var cfg = C.h("details", "fin-rubro");
        cfg.appendChild(C.h("summary", null, "Configuración de metas automáticas"));
        cfg.appendChild(C.h("p", "nota", "Promedio del mismo día de la semana en el historial de pedidos del restaurante."));
        cfg.appendChild(finCampoConfig(C, "meta_semanas", "Semanas de historial (4 a 8)", d.semanas, null, pedir));
        cfg.appendChild(finCampoConfig(C, "meta_crecimiento_pct", "Incremento (%)", d.crecimientoPct, null, pedir));
        cuerpo.appendChild(cfg);
      }, { nota: nota });
    }
    pedir();
  }

  V.remuneraciones = function (zona, cab, C) {
    var nombres = { pago: "Pago de sueldo", adelanto: "Adelanto", bonificacion: "Bonificación", descuento: "Descuento" };
    var mes = entrada(C, "month", hoyOp().slice(0, 7), { "aria-label": "Mes", max: hoyOp().slice(0, 7) });
    var cuerpo = C.h("div"), filtros = C.h("div", "rango"), datos, sec = 0;
    var F = estado("remuneraciones", { vista: "saldos" });
    var token = C.token();
    function pintarFiltros() {
      filtros.replaceChildren(mes, segmentos(C, [["saldos", "Saldos"], ["equipo", "Trabajadores y sueldos"], ["historial", "Historial"]], F.vista,
        function (v) { F.vista = v; F.guardar(); pintarFiltros(); if (datos) pintar(); }, "Remuneraciones"));
    }
    pintarFiltros();
    zona.appendChild(filtros); zona.appendChild(cuerpo);
    mes.addEventListener("change", pedir);
    function pedir() {
      if (!mes.value || !C.vigente(token)) return;
      var n = ++sec;
      datos = null; esqueleto(C, cuerpo, 3);
      C.llamar("adminRemuneraciones", [mes.value]).then(function (r) {
        if (n !== sec || !C.vigente(token)) return;
        datos = r; mes.max = r.hoy.slice(0, 7); pintar();
      }).catch(function (e) {
        if (n !== sec || !C.vigente(token)) return;
        cuerpo.textContent = "";
        cuerpo.appendChild(C.h("p", "err", e.message));
        cuerpo.appendChild(boton(C, "Reintentar", "btn", pedir));
      });
    }
    function guardar(o, b, err, w) {
      b.disabled = true; err.textContent = "";
      C.llamar("adminRemuneracionGuardar", [o]).then(function () {
        if (w) w.cerrar();
        olvidar("finanzasPanel"); olvidar("adminDashboard"); olvidar("adminCajaDia"); olvidar("cajaEstado");
        C.toast("Guardado"); pedir();
      }).catch(function (e) {
        b.disabled = false; err.textContent = e.message;
      });
    }
    function dialogo(titulo, campos, armar) {
      var err = C.h("p", "err"); err.setAttribute("role", "alert");
      var b = boton(C, "Guardar", "btn btn--p", function () {
        var o = armar();
        if (o) guardar(o, b, err, w);
        else err.textContent = "Revisa los campos.";
      });
      var w = ventana(C, titulo, campos.concat(err), [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), b]);
    }
    function ficha(p, trabajador) {
      p = p || {};
      var cat = datos.catalogos;
      var trabajadores = [["", "Sin vínculo"]].concat(datos.equipo.map(function (m) { return [m.id, m.nombre]; }));
      var vinculo = lista(C, trabajadores, p.persona_id || (trabajador && trabajador.id) || "");
      var nombre = entrada(C, "text", p.persona || (trabajador && trabajador.nombre) || "", { maxlength: "60" });
      var cargo = entrada(C, "text", p.cargo || (trabajador && trabajador.rol) || "", { maxlength: "40" });
      vinculo.addEventListener("change", function () {
        var m = datos.equipo.find(function (x) { return x.id === vinculo.value; });
        if (m) { nombre.value = m.nombre; cargo.value = m.rol; }
      });
      var linea = lista(C, Object.keys(cat.lineas).map(function (k) { return [k, cat.lineas[k]]; }), p.linea || "general");
      var modalidad = lista(C, cat.modalidades.map(function (m) { return [m, m === "hora" ? "Por hora" : m]; }),
        p.modalidad || (trabajador && trabajador.pagoHora > 0 ? "hora" : "mensual"));
      var monto = entrada(C, "number", p.monto == null ? (trabajador && trabajador.pagoHora) : p.monto, { min: "0", step: "0.01" });
      var beneficios = entrada(C, "number", p.beneficios_pct, { min: "0", max: "100", step: "0.01" });
      var horas = entrada(C, "number", p.horas_mes, { min: "0", max: "400", step: "0.01" });
      var dias = entrada(C, "number", p.dias_mes, { min: "0", max: "31", step: "0.01" });
      var desde = entrada(C, "date", p.id ? p.desde : datos.hoy), hasta = entrada(C, "date", p.hasta);
      var notas = entrada(C, "text", p.notas, { maxlength: "120" });
      dialogo(p.id ? "Editar sueldo" : "Configurar sueldo", [
        campo(C, "Trabajador vinculado", vinculo), campo(C, "Nombre", nombre), campo(C, "Cargo", cargo), campo(C, "Negocio", linea),
        campo(C, "Modalidad", modalidad), campo(C, "Tarifa (S/)", monto), campo(C, "Beneficios (%)", beneficios, "Vacío usa el porcentaje de Finanzas."),
        campo(C, "Horas estimadas al mes", horas), campo(C, "Días estimados al mes", dias),
        campo(C, "Desde", desde), campo(C, "Hasta", hasta), campo(C, "Notas", notas)
      ], function () {
        if (!nombre.value.trim() || monto.value === "" || !monto.checkValidity()) return null;
        return { tipo: "sueldo", persona: { id: p.id, persona_id: vinculo.value, persona: nombre.value, cargo: cargo.value,
          linea: linea.value, modalidad: modalidad.value, monto: monto.value, beneficios_pct: beneficios.value,
          horas_mes: horas.value, dias_mes: dias.value, desde: desde.value, hasta: hasta.value, notas: notas.value } };
      });
    }
    function movimiento(p, inicial, retiro) {
      var d = datos, cid = solicitud();
      var tipos = inicial === "pago" ? ["pago"] : ["adelanto", "bonificacion", "descuento"];
      var tipo = lista(C, tipos.map(function (k) { return [k, nombres[k]]; }), inicial);
      var importe = entrada(C, "number", inicial === "pago" ? p.saldo : "", { min: "0.01", step: "0.01" });
      var metodo = lista(C, d.catalogos.metodos.map(function (m) { return [m, m]; }), "Transferencia");
      var caja = lista(C, [["", "Fuera de caja"], ["chica", "Caja chica"], ["grande", "Caja grande"]], "");
      var fecha = entrada(C, "date", d.hoy, { max: d.hoy });
      var nota = entrada(C, "text", "", { maxlength: "120" });
      var persona = retiro && lista(C, [["", "Seleccionar"]].concat(d.personas.filter(function (x) {
        return !x.enProceso;
      }).map(function (x) { return [x.id, x.persona]; })), "");
      var fm = campo(C, "Método", metodo), fc = campo(C, "Origen", caja), ff = campo(C, "Fecha de salida", fecha);
      function mostrar() {
        var egreso = tipo.value === "pago" || tipo.value === "adelanto";
        fm.style.display = egreso ? "" : "none"; fc.hidden = !egreso || metodo.value !== "Efectivo";
        fc.style.display = fc.hidden ? "none" : "";
        if (fc.hidden) caja.value = "";
        ff.hidden = !egreso || !!caja.value; ff.style.display = ff.hidden ? "none" : "";
        if (caja.value) fecha.value = d.hoy;
      }
      [tipo, metodo, caja].forEach(function (x) { x.addEventListener("change", mostrar); }); mostrar();
      dialogo(retiro ? "Vincular adelanto" : (inicial === "pago" ? "Registrar pago de sueldo" : "Registrar movimiento"),
        retiro ? [C.h("p", null, retiro.retiro + " · " + sol(C, retiro.monto) + " · " + retiro.nota), campo(C, "Trabajador", persona)] :
          [C.h("p", null, p.persona + " · " + mesNombre(d.mes)), tipos.length > 1 && campo(C, "Tipo", tipo),
            campo(C, "Monto (S/)", importe), fm, fc, ff, campo(C, "Nota", nota)],
        function () {
          var x = retiro ? d.personas.find(function (a) { return a.id === persona.value; }) : p;
          if (!x || (!retiro && (!importe.value || !importe.checkValidity() || (!ff.hidden && (!fecha.value || !fecha.checkValidity()))))) return null;
          return { tipo: retiro ? "vincular" : tipo.value, solicitudId: cid, sueldoId: x.id, revision: x.revision, mes: d.mes,
            retiro: retiro ? retiro.retiro : "", monto: importe.value, metodo: metodo.value, caja: caja.value, fecha: fecha.value, nota: nota.value };
        });
    }
    function pintar() {
      var d = datos;
      cuerpo.textContent = "";
      if (F.vista === "equipo") {
        var t = tarj(C, "Sueldos", boton(C, "Configurar sueldo", "btn btn--chico", function () { ficha(); }));
        d.fichas.forEach(function (p) {
          var f = filaKV(C, p.persona + (p.cargo ? " · " + p.cargo : ""), sol(C, p.monto) + " · " + p.modalidad +
            (!noPagado(p.activo) ? (p.hasta ? " · Hasta " + p.hasta : "") : " · Inactivo"));
          f.appendChild(boton(C, "Editar sueldo", "btn btn--chico", function () { ficha(p); })); t.appendChild(f);
        });
        d.equipo.filter(function (m) {
          return !d.fichas.some(function (p) { return p.persona_id === m.id; });
        }).forEach(function (m) {
          var f = filaKV(C, m.nombre + " · " + m.rol, m.pagoHora > 0 ? sol(C, m.pagoHora) + " por hora" : "Sin sueldo configurado");
          f.appendChild(boton(C, "Configurar sueldo", "btn btn--chico", function () { ficha(null, m); })); t.appendChild(f);
        });
        t.appendChild(boton(C, "Gestionar personal", "btn btn--chico", function () { C.ir("equipo", false, "personal"); }));
        cuerpo.appendChild(t); return;
      }
      var pendientes = d.movimientos.filter(function (m) { return m.tipo === "adelanto" && !m.sueldoId && m.estado === "Registrado"; });
      if (pendientes.length) {
        var a = tarj(C, "Adelantos de caja por vincular");
        pendientes.forEach(function (m) {
          var f = filaKV(C, m.fecha + " · " + m.retiro + " · " + m.nota, sol(C, m.monto));
          if (d.personas.length) f.appendChild(boton(C, "Vincular al mes", "btn btn--chico", function () { movimiento(null, "", m); }));
          a.appendChild(f);
        });
        cuerpo.appendChild(a);
      }
      if (F.vista === "historial") {
        var exportar = boton(C, "Exportar CSV", "btn btn--chico", function () {
          exportar.disabled = true;
          C.llamar("finanzasPanel", [{ accion: "exportar", tabla: "remuneraciones", mes: d.mes }]).then(function (r) {
            var a = C.h("a"), url = URL.createObjectURL(new Blob([r.csv], { type: "text/csv;charset=utf-8" }));
            a.href = url; a.download = r.nombre; a.click();
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          }).catch(function (e) { C.toast(e.message, true); }).finally(function () { exportar.disabled = false; });
        });
        var h = tarj(C, "Historial del mes", exportar);
        d.movimientos.filter(function (m) { return m.mes === d.mes && pendientes.indexOf(m) < 0; }).forEach(function (m) {
          var f = filaKV(C, [m.fecha, m.persona, nombres[m.tipo], m.metodo, m.retiro, m.nota].filter(Boolean).join(" · "),
            sol(C, m.monto) + (m.estado === "Registrado" ? "" : " · " + m.estado));
          if (m.estado === "En proceso") {
            var err = C.h("p", "err");
            var b = boton(C, "Reanudar", "btn btn--chico", function () { guardar({ solicitudId: m.id.slice(4) }, b, err); });
            f.appendChild(b); h.appendChild(f); h.appendChild(err);
          } else h.appendChild(f);
        });
        if (h.children.length === 1) h.appendChild(vacio(C, "Sin movimientos registrados"));
        cuerpo.appendChild(h); return;
      }
      var k = C.h("div", "kpis kpis--3");
      [["Pendiente", "saldo"], ["Sueldos pagados", "pagado"], ["Adelantos aplicados", "adelantos"]].forEach(function (x) {
        k.appendChild(kpi(C, x[0], sol(C, d.personas.reduce(function (s, p) { return s + Math.max(0, p[x[1]]); }, 0))));
      });
      cuerpo.appendChild(k);
      if (!d.personas.length) cuerpo.appendChild(vacio(C, "Sin sueldos para este mes"));
      d.personas.forEach(function (p) {
        var t = tarj(C, p.persona, p.cargo || "");
        [["Sueldo devengado", p.base], ["Bonificaciones", p.bonos], ["Descuentos", p.descuentos],
          ["Adelantos", p.adelantos], ["Pagado", p.pagado], [p.saldo < 0 ? "A favor del negocio" : "Pendiente", Math.abs(p.saldo)]].forEach(function (x) {
          t.appendChild(filaKV(C, x[0], sol(C, x[1])));
        });
        if (p.enProceso) t.appendChild(C.h("p", "nota", "Hay un retiro por completar. Puedes reanudarlo desde Historial."));
        else {
          var acc = C.h("div", "rango");
          if (p.saldo > 0) acc.appendChild(boton(C, "Registrar pago", "btn btn--p", function () { movimiento(p, "pago"); }));
          acc.appendChild(boton(C, "Adelanto, bono o descuento", "btn btn--chico", function () { movimiento(p, "adelanto"); }));
          t.appendChild(acc);
        }
        cuerpo.appendChild(t);
      });
    }
    pedir();
  };

  V.resultados = function (zona, cab, C) {
    var F = estado("resultados", { mes: "", vista: "pl" }); if (!F.mes) F.mes = hoyOp().slice(0, 7);
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var datos = null;
    var nuevo = boton(C, "Nuevo gasto", "btn btn--p", function () { if (datos) formGastoMes(C, datos, null, pedir); }, "mas"); cab.appendChild(nuevo);
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pintarFiltros() {
      filtros.textContent = "";
      var sm = C.h("div", "selmes");
      var a = boton(C, "", "btn btn--ico", function () { F.mes = mesSuma(F.mes, -1); F.guardar(); pintarFiltros(); pedir(); }, "izquierda"); a.setAttribute("aria-label", "Mes anterior");
      var b = boton(C, "", "btn btn--ico", function () { F.mes = mesSuma(F.mes, 1); F.guardar(); pintarFiltros(); pedir(); }, "derecha"); b.setAttribute("aria-label", "Mes siguiente");
      b.disabled = F.mes >= hoyOp().slice(0, 7);
      sm.appendChild(a); sm.appendChild(C.h("b", null, mesNombre(F.mes))); sm.appendChild(b); filtros.appendChild(sm);
      filtros.appendChild(segmentos(C, [["pl", "Resultado"], ["metas", "Metas"], ["gastos", "Gastos"], ["planilla", "Planilla"]], F.vista, function (v) { F.vista = v; F.guardar(); pintarFiltros(); pedir(); }, "Vista"));
    }
    function pedir() {
      nuevo.hidden = F.vista === "metas";
      if (F.vista === "metas") { finMetasVista(C, cuerpo, nota); return; }
      cargar(C, cuerpo, "finanzasPanel", [{ accion: "inicio", mes: F.mes, periodo: "mes" }],
        function (d) { datos = d; pintarR(d); }, { nota: nota, filas: 8 });
    }
    function pintarR(d) {
      cuerpo.textContent = "";
      var pl = d.pl || {}, T = pl.total || {}, prev = (d.plAnterior && d.plAnterior.total) || {};
      function va(a, b) { return a != null && b ? (a >= b ? "+" : "") + pct((a - b) / Math.abs(b) * 100) + " vs mes anterior" : ""; }
      var k = C.h("section", "kpis");
      k.appendChild(kpi(C, "Ventas sin IGV", sol(C, T.ingresos), va(T.ingresos, prev.ingresos)));
      k.appendChild(kpi(C, "Costo de insumos", sol(C, T.costo), T.costoPct != null ? pct(T.costoPct) + " de las ventas" + (T.costoEstimado ? " · estimado" : "") : ""));
      k.appendChild(kpi(C, "Planilla y gastos", sol(C, T.gastos), T.planilla != null ? "Planilla " + C.soles(T.planilla) : ""));
      var utilidad = T.utilidadNeta === undefined ? T.resultado : T.utilidadNeta;
      k.appendChild(kpi(C, "Utilidad neta", sol(C, utilidad), "", utilidad < 0 ? "kpi--mal" : "kpi--ok"));
      cuerpo.appendChild(k);
      if (pl.enCurso && pl.proyeccion) {
        var pr = C.h("div", "aviso-info");
        pr.appendChild(C.h("span", null, "Resultado antes de impuestos proyectado: "));
        pr.appendChild(C.h("b", null, C.soles(pl.proyeccion.resultado)));
        pr.appendChild(C.h("span", null, " sobre " + C.soles(pl.proyeccion.ingresos) + " de ventas. Día " + pl.diasTranscurridos + " de " + pl.diasMes + "."));
        cuerpo.appendChild(pr);
      }
      if (F.vista === "pl") {
        var g = C.h("div", "rejilla rejilla--2");
        var t1 = tarj(C, "Estado de resultados");
        var rubros = pl.estadoResultados || [
          { nombre: "Ventas netas", monto: T.ingresos }, { nombre: "Costo de ventas", monto: -T.costo },
          { nombre: "Gastos financieros", monto: -T.comisiones }, { nombre: "Resultado antes de impuestos", monto: T.resultado }
        ];
        rubros.forEach(function (r) { t1.appendChild(finDetalle(C, r)); });
        g.appendChild(t1);
        var der = C.h("div", "fin-lateral");
        if (pl.tarjetas) der.appendChild(finTarjetasVista(C, pl.tarjetas));
        if (pl.equilibrio) der.appendChild(finEquilibrioVista(C, pl.equilibrio));
        if (d.supuestos) der.appendChild(finConfig(C, d.supuestos, pl, pedir));
        var ls = (pl.lineas || []).filter(function (l) { return l.ingresos || l.resultado; });
        if (ls.length) {
          var negocios = tarj(C, "Resultado antes de impuestos por negocio");
          ls.forEach(function (l) {
            negocios.appendChild(filaKV(C, ((d.catalogos && d.catalogos.lineaNombre) || {})[l.linea] || l.nombre || l.linea, sol(C, l.resultado)));
          });
          der.appendChild(negocios);
        }
        g.appendChild(der); cuerpo.appendChild(g);
        var se = (d.serie12 || []).filter(function (x) { return x.ventas != null; });
        if (se.length > 1) {
          var t3 = tarj(C, "Resultado antes de impuestos por mes");
          t3.appendChild(columnas(C, se.map(function (x) { return [mesNombre(x.mes), Math.max(0, x.resultado || 0)]; }), function (n) { return C.soles(n); }, function (f) { return f[0].slice(0, 3); }));
          var neg = se.filter(function (x) { return x.resultado < 0; });
          if (neg.length) t3.appendChild(C.h("p", "nota", "Meses en pérdida: " + neg.map(function (x) { return mesNombre(x.mes) + " (" + C.soles(x.resultado) + ")"; }).join(", ")));
          cuerpo.appendChild(t3);
        }
        (d.alertas || []).slice(0, 4).forEach(function (a) { var al = C.h("div", "alerta" + (a.nivel === "alta" ? " alerta--alta" : "")); al.appendChild(C.ico("alerta")); al.appendChild(C.h("span", null, a.texto || a.mensaje || String(a))); cuerpo.appendChild(al); });
      } else if (F.vista === "gastos") {
        var G = d.gastos || {}, tt = G.totales || {};
        var g2 = C.h("div", "rejilla rejilla--2");
        var tc = tarj(C, "Por categoría", C.soles(tt.total));
        if ((G.porCategoria || []).length) tc.appendChild(barras(C, G.porCategoria.map(function (x) { return [x.k, x.monto]; }), function (n) { return C.soles(n); }));
        else tc.appendChild(vacio(C, "Sin gastos este mes"));
        if (tt.porPagar > 0) tc.appendChild(filaKV(C, "Por pagar", C.soles(tt.porPagar), "kv--aviso"));
        g2.appendChild(tc);
        var tr = tarj(C, "Se repiten cada mes", String((G.recurrentes || []).length));
        if (!(G.recurrentes || []).length) tr.appendChild(vacio(C, "Ninguno"));
        (G.recurrentes || []).forEach(function (x) { tr.appendChild(filaKV(C, (x.subcategoria || x.categoria) + " · día " + x.dia, C.soles(x.monto))); });
        g2.appendChild(tr); cuerpo.appendChild(g2);
        var tl = tarj(C, "Gastos del mes", String((G.lista || []).length));
        var ul = C.h("ul", "lista lista--acc");
        (G.lista || []).forEach(function (x) {
          var li = C.h("li");
          li.appendChild(C.h("span", "h", ddmm(x.fecha)));
          var t = C.h("span", "t"); t.appendChild(C.h("b", null, x.subcategoria || x.categoria)); t.appendChild(C.h("small", null, x.categoria + (x.proveedor ? " · " + x.proveedor : "") + " · " + (x.metodo || "") + (noPagado(x.pagado) ? " · por pagar" : ""))); li.appendChild(t);
          li.appendChild(C.h("span", "m", C.soles(x.monto)));
          li.appendChild(boton(C, "Editar", "btn btn--chico", function () { formGastoMes(C, d, x, pedir); }));
          if (noPagado(x.pagado)) li.appendChild(boton(C, "Pagado", "btn btn--chico", function () {
            li.classList.add("anul"); C.enviar("finanzasPanel", [{ accion: "gastoPagado", id: x.id, pagado: true }], { invalidar: ["finanzasPanel"], alListo: pedir, alFallar: pedir });
          }));
          li.appendChild(boton(C, "Quitar", "btn btn--chico btn--mal", function () {
            var w = ventana(C, "Quitar " + C.soles(x.monto) + " · " + (x.subcategoria || x.categoria), [C.h("p", null, siNo(x.recurrente) ? "También deja de repetirse cada mes." : "Se quita de los gastos del mes.")],
              [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), boton(C, "Quitar gasto", "btn btn--p", function () { w.cerrar(); li.remove(); C.enviar("finanzasPanel", [{ accion: "gastoEliminar", id: x.id }], { invalidar: ["finanzasPanel"], alListo: pedir, alFallar: pedir }); })]);
          }));
          ul.appendChild(li);
        });
        if (!(G.lista || []).length) tl.appendChild(vacio(C, "Sin gastos este mes"));
        tl.appendChild(ul); cuerpo.appendChild(tl);
      } else {
        var P = d.personal || {};
        var tp = tarj(C, "Planilla del mes", C.soles(P.total));
        var up = C.h("ul", "lista");
        (P.personas || []).forEach(function (x) {
          var li = C.h("li"); var t = C.h("span", "t"); t.appendChild(C.h("b", null, x.persona || x.nombre || "")); t.appendChild(C.h("small", null, [x.cargo, x.modalidad, x.fuente === "turnos" ? "por turnos" : ""].filter(Boolean).join(" · "))); li.appendChild(t);
          li.appendChild(C.h("span", "m", C.soles(x.total))); up.appendChild(li);
        });
        if (!(P.personas || []).length) tp.appendChild(vacio(C, "Sin personas en planilla"));
        tp.appendChild(up);
        tp.appendChild(boton(C, "Editar personal y sueldos", "btn btn--chico", function () {
          var r = estado("remuneraciones", { vista: "saldos" });
          r.vista = "equipo"; r.guardar();
          C.ir("equipo", false, "remuneraciones");
        }, "equipo"));
        cuerpo.appendChild(tp);
      }
    }
    pintarFiltros(); pedir();
  };


  /* ---------- Telegram (10-dic): Piero pega aquí el token del bot y la clave de Gemini. Nunca se muestran de vuelta. ---------- */
  V.telegram = function (zona, cab, C) {
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function campoT(et, tipo, ph, val) { var l = C.h("label", "campo"); l.appendChild(C.h("span", null, et)); var i = C.h("input"); i.type = tipo; i.placeholder = ph || ""; i.autocomplete = "off"; i.spellcheck = false; if (val) i.value = val; l.appendChild(i); return { w: l, i: i }; }
    function pintarT(st) {
      cuerpo.textContent = "";
      var k = C.h("section", "kpis kpis--3");
      k.appendChild(kpi(C, "Bot", st && st.configurado ? "Conectado" : "Sin configurar", st && st.webhook && st.webhook.url ? (st.webhook.ultimoError ? "Webhook con error" : "Webhook registrado") : ""));
      k.appendChild(kpi(C, "Chats autorizados", String(st && st.chats ? st.chats.length : 0), ""));
      k.appendChild(kpi(C, "IA (Gemini)", st && st.gemini ? "Activa" : "Sin clave", ""));
      cuerpo.appendChild(k);
      var t = tarj(C, "Conexión");
      t.appendChild(C.h("p", "nota", "Pega el token de @Pastagallobot (de BotFather) y tu clave de Gemini (aistudio.google.com). Se guardan en el servidor (no en la web) y no se vuelven a mostrar. Deja vacío lo que no quieras cambiar."));
      var tk = campoT("Token del bot", "password", st && st.configurado ? "Guardado · escribe solo para cambiarlo" : "1234567890:AA…");
      var ch = campoT("Chat autorizado (ID)", "text", "9007780196", st && st.chats && st.chats.length ? st.chats.join(", ") : "9007780196");
      var gk = campoT("Clave de Gemini", "password", st && st.gemini ? "Guardada · escribe solo para cambiarla" : "AIza…");
      [tk, ch, gk].forEach(function (x) { t.appendChild(x.w); });
      var err = C.h("p", "err"); err.setAttribute("role", "alert");
      var res = C.h("div", "tg__res");
      var g = boton(C, "Guardar y conectar", "btn btn--p", function () {
        var o = {}; if (tk.i.value.trim()) o.token = tk.i.value.trim(); if (gk.i.value.trim()) o.geminiKey = gk.i.value.trim();
        var ids = ch.i.value.split(/[\s,;]+/).filter(function (x) { return /^-?\d{5,20}$/.test(x); }); if (ids.length) o.chatIds = ids;
        if (!o.token && !(st && st.configurado)) { err.textContent = "Falta el token del bot."; return; }
        g.disabled = true; err.textContent = "";
        C.llamar("telegramConfigurar", [o]).then(function (r) {
          g.disabled = false;
          tk.i.value = ""; gk.i.value = "";
          mostrarClaves(r);   // aunque algo más falle, las claves se muestran (solo llegan una vez)
          if (r && r.ok === false) { err.textContent = r.error || (r.webhook && r.webhook.error ? "Guardado, pero Telegram no aceptó el webhook: " + r.webhook.error : "Guardado con errores."); }
          else C.toast("Telegram guardado");
          C.llamar("telegramEstado", []).then(function (s) { st = s; }).catch(function () {});
        }).catch(function (x) { g.disabled = false; err.textContent = String(x && x.message || x); });
      });
      function mostrarClaves(r) {
          res.textContent = "";
          if (r && (r.secretParaCloudflare || r.firmaParaCloudflare)) {
            var a = C.h("div", "tg__cf");
            a.appendChild(C.h("b", null, "Último paso (una sola vez): en Cloudflare › pastagallo › Settings › Variables and Secrets agrega dos «Secret»:"));
            [["TG_SECRET", r.secretParaCloudflare], ["TG_FIRMA", r.firmaParaCloudflare]].forEach(function (x) {
              var f = C.h("div", "tg__var"); f.appendChild(C.h("code", null, x[0])); var v = C.h("input"); v.readOnly = true; v.value = x[1] || ""; f.appendChild(v);
              f.appendChild(boton(C, "Copiar", "btn btn--chico", function () { try { navigator.clipboard.writeText(v.value); C.toast("Copiado"); } catch (e) { v.select(); } }));
              a.appendChild(f);
            });
            a.appendChild(C.h("p", "nota", "Luego en Deployments › Retry deployment. Estos valores no se vuelven a mostrar."));
            res.appendChild(a);
          }
      }
      var acc = C.h("div", "acciones");
      acc.appendChild(g);
      acc.appendChild(boton(C, "Enviar prueba", "btn", function () { C.llamar("telegramProbar", []).then(function (r) { if (r && r.ok === false) { err.textContent = r.error || "No se pudo enviar."; return; } var malos = ((r && r.resultados) || []).filter(function (x) { return x && x.ok === false; }); if (malos.length) err.textContent = "No llegó a " + malos.length + " chat(s). Revisa el ID y que hayas escrito /start al bot."; else C.toast("Mensaje enviado"); }).catch(function (x) { err.textContent = String(x && x.message || x); }); }));
      var bClaves = boton(C, "Generar claves para Cloudflare", "btn", function () {
        if (!confirm("Se generan claves NUEVAS para Cloudflare y las anteriores dejan de servir. ¿Continuar?")) return;
        bClaves.disabled = true; err.textContent = "";
        C.llamar("telegramClavesCloudflare", []).then(function (r) {
          bClaves.disabled = false; mostrarClaves(r);
          if (r && r.webhook && r.webhook.ok === false) err.textContent = "Claves generadas, pero Telegram no aceptó el webhook: " + (r.webhook.error || "");
        }).catch(function (x) { bClaves.disabled = false; err.textContent = String(x && x.message || x); });
      });
      acc.appendChild(bClaves);
      acc.appendChild(boton(C, "Activar avisos automáticos", "btn", function () { C.llamar("telegramInstalar", []).then(function (r) { if (r && r.ok === false) { err.textContent = r.error || "No se pudieron activar."; return; } C.toast("Avisos activados"); }).catch(function (x) { err.textContent = String(x && x.message || x); }); }));
      t.appendChild(acc); t.appendChild(err); t.appendChild(res);
      cuerpo.appendChild(t);
    }
    cargar(C, cuerpo, "telegramEstado", [], pintarT, { filas: 3 });
  };

  /* ---------- Stock de productos (10-dic): productos de la carta que no pasan por cocina (sin tienda) ----------
     Conteo rápido con pasos +/−, cambios en lote con una barra fija para guardar, filtros por estado y sección. */
  V.stock = function (zona, cab, C) {
    var F = estado("stock", { q: "", est: "todos", sec: "" });
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var cuerpo = C.h("div", "stk"); zona.appendChild(cuerpo);
    var D = null, cambios = {}, guardando = false;
    var barra = C.h("div", "stk__barra"); barra.hidden = true; zona.appendChild(barra);
    var acc0 = C.h("div", "acc acc--cab");
    acc0.appendChild(boton(C, "Actualizar", "btn", function () { pedir(); }, "reloj")); cab.appendChild(acc0);
    function urlFoto(f) { f = String(f || ""); return !f ? "" : /^(https?:|data:)/.test(f) ? f : "/" + f.replace(/^\//, ""); }
    function estadoDe(p) {
      if (p.estado) return p.estado;
      if (p.stock == null) return "sin_conteo";
      if (p.stock <= 0) return "agotado";
      return p.bajo ? "bajo" : "ok";
    }
    var ETQ = { sin_conteo: "Sin conteo", agotado: "Agotado", bajo: "Por reponer", ok: "Con stock" };
    function pedir() { cargar(C, cuerpo, "stockLocalListar", [], pintar, { nota: nota, filas: 6 }); }
    function pintar(d) {
      D = d; cuerpo.textContent = "";
      var l = (d && d.productos) || [];
      var cnt = { sin_conteo: 0, agotado: 0, bajo: 0, ok: 0 }; l.forEach(function (p) { cnt[estadoDe(p)]++; });
      var k = C.h("section", "kpis stk__kpis");
      k.appendChild(kpi(C, "Productos", String(l.length), "sin cocina · sin tienda"));
      k.appendChild(kpi(C, "Por reponer", String(cnt.bajo), "bajo el mínimo", cnt.bajo ? "kpi--aviso" : ""));
      k.appendChild(kpi(C, "Agotados", String(cnt.agotado), "en cero", cnt.agotado ? "kpi--mal" : ""));
      k.appendChild(kpi(C, "Sin conteo", String(cnt.sin_conteo), cnt.sin_conteo ? "cuenta para empezar" : "todo contado"));
      cuerpo.appendChild(k);
      // filtros
      var fl = C.h("div", "stk__filtros");
      var bus = C.h("input", "stk__bus"); bus.type = "search"; bus.placeholder = "Buscar producto"; bus.value = F.q; bus.setAttribute("aria-label", "Buscar producto");
      bus.addEventListener("input", function () { F.q = bus.value; F.guardar(); lista(); });
      fl.appendChild(bus);
      var ce = C.h("div", "stk__chips");
      [["todos", "Todos", l.length], ["bajo", "Por reponer", cnt.bajo], ["agotado", "Agotados", cnt.agotado], ["sin_conteo", "Sin conteo", cnt.sin_conteo], ["ok", "Con stock", cnt.ok]].forEach(function (x) {
        var b = C.h("button", "stk__chip" + (F.est === x[0] ? " on" : "")); b.type = "button"; b.setAttribute("aria-pressed", F.est === x[0] ? "true" : "false");
        b.appendChild(C.h("span", null, x[1])); b.appendChild(C.h("b", null, String(x[2])));
        b.addEventListener("click", function () { F.est = x[0]; F.guardar(); pintar(D); });
        ce.appendChild(b);
      });
      fl.appendChild(ce);
      var secs = []; l.forEach(function (p) { var s = p.seccionNombre || p.seccion || ""; if (s && secs.indexOf(s) < 0) secs.push(s); });
      if (secs.length > 1) {
        var sel = C.h("select", "stk__sec"); sel.setAttribute("aria-label", "Sección");
        [""].concat(secs).forEach(function (s) { var o = C.h("option", null, s || "Todas las secciones"); o.value = s; if (s === F.sec) o.selected = true; sel.appendChild(o); });
        sel.addEventListener("change", function () { F.sec = sel.value; F.guardar(); lista(); });
        fl.appendChild(sel);
      }
      cuerpo.appendChild(fl);
      var grid = C.h("div", "stk__grid"); cuerpo.appendChild(grid);
      function lista() {
        grid.textContent = "";
        var q = String(F.q || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
        var orden = { agotado: 0, bajo: 1, sin_conteo: 2, ok: 3 };
        var v = l.filter(function (p) {
          var n = String((p.nombre || "") + " " + (p.tam || "")).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
          return (!q || n.indexOf(q) >= 0) && (F.est === "todos" || estadoDe(p) === F.est) && (!F.sec || (p.seccionNombre || p.seccion) === F.sec);
        }).sort(function (a, b) { return orden[estadoDe(a)] - orden[estadoDe(b)] || String(a.nombre).localeCompare(String(b.nombre), "es") || String(a.tam || "").localeCompare(String(b.tam || ""), "es"); });
        if (!v.length) { grid.appendChild(vacio(C, l.length ? "Nada con este filtro" : "No hay productos sin cocina en la carta")); return; }
        v.forEach(function (p) { grid.appendChild(tarjeta(p)); });
      }
      lista();
      pintarBarra();
    }
    function tarjeta(p) {
      var e = estadoDe(p), ch = cambios[p.id];
      var c = C.h("article", "stk__p stk__p--" + e + (ch ? " stk__p--cambio" : ""));
      c._id = p.id;
      var top = C.h("div", "stk__top");
      var fw = C.h("div", "stk__foto"); var u = urlFoto(p.foto);
      if (u) { var im = C.h("img"); im.src = u; im.alt = ""; im.loading = "lazy"; im.onerror = function () { im.remove(); fw.classList.add("stk__foto--vacia"); fw.textContent = String(p.nombre || "?").charAt(0); }; fw.appendChild(im); }
      else { fw.classList.add("stk__foto--vacia"); fw.textContent = String(p.nombre || "?").charAt(0); }
      top.appendChild(fw);
      var tx = C.h("div", "stk__tx");
      tx.appendChild(C.h("b", "stk__n", p.nombre));
      if (p.tam) tx.appendChild(C.h("span", "stk__tam", p.tam));   // cada tamaño lleva su propio stock
      tx.appendChild(C.h("span", "stk__s", (p.seccionNombre || "") + (p.precio != null ? (p.seccionNombre ? " · " : "") + C.soles(p.precio) : "")));
      tx.appendChild(C.h("span", "stk__etq stk__etq--" + e, ETQ[e]));
      top.appendChild(tx);
      var big = C.h("div", "stk__big"); big.appendChild(C.h("strong", null, p.stock == null ? "—" : String(p.stock))); big.appendChild(C.h("small", null, "unid."));
      top.appendChild(big);
      c.appendChild(top);
      // indicadores
      var ind = C.h("div", "stk__ind");
      if (p.vendidoHoy != null) ind.appendChild(C.h("span", null, "Hoy " + p.vendidoHoy));
      if (p.vendido7 != null) ind.appendChild(C.h("span", null, "7 días " + p.vendido7));
      if (p.cobertura != null) ind.appendChild(C.h("span", "stk__cob", p.cobertura < 1 ? "Menos de 1 día" : "~" + Math.round(p.cobertura) + " días"));
      if (p.ultimoConteo && p.ultimoConteo.fecha) { var f = new Date(Number(p.ultimoConteo.fecha)); if (!isNaN(f)) ind.appendChild(C.h("span", "stk__ult", "Contado " + f.toLocaleString("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }))); }
      if (ind.childNodes.length) c.appendChild(ind);
      if (p.minimo && p.stock != null) { var bar = C.h("div", "stk__bar"), r = Math.max(0, Math.min(1, p.stock / (p.minimo * 2))); var i = C.h("i"); i.style.width = Math.round(r * 100) + "%"; bar.appendChild(i); c.appendChild(bar); }
      // pasos
      var ed = C.h("div", "stk__ed");
      var nomA = p.nombre + (p.tam ? " " + p.tam : "");
      ed.appendChild(paso("Hay ahora", ch ? ch.cantidad : p.stock, function (v) { marcar(p, "cantidad", v); }, nomA));
      ed.appendChild(paso("Mínimo", ch ? ch.minimo : p.minimo, function (v) { marcar(p, "minimo", v); }, nomA));
      c.appendChild(ed);
      return c;
    }
    function paso(et, valor, cambiar, prod) {
      var w = C.h("div", "stk__paso"); w.appendChild(C.h("span", null, et));
      var f = C.h("div", "stk__ctl");
      var i = C.h("input"); i.type = "number"; i.inputMode = "numeric"; i.min = "0"; i.step = "1"; i.placeholder = "0"; if (valor != null) i.value = valor; i.setAttribute("aria-label", et + " · " + (prod || ""));
      function fijar(v) { v = Math.max(0, Math.floor(Number(v) || 0)); i.value = v; cambiar(v); }
      var m = C.h("button", "stk__b", "−"); m.type = "button"; m.setAttribute("aria-label", (prod || "") + " · " + et + ": restar uno"); m.addEventListener("click", function (ev) { ev.preventDefault(); fijar((Number(i.value) || 0) - 1); });
      var s = C.h("button", "stk__b", "+"); s.type = "button"; s.setAttribute("aria-label", (prod || "") + " · " + et + ": sumar uno"); s.addEventListener("click", function (ev) { ev.preventDefault(); fijar((Number(i.value) || 0) + 1); });
      i.addEventListener("input", function () { if (i.value === "") return; fijar(i.value); });
      i.addEventListener("focus", function () { i.select(); });
      f.appendChild(m); f.appendChild(i); f.appendChild(s); w.appendChild(f); return w;
    }
    function marcar(p, campo, v) {
      var ch = cambios[p.id] || { id: p.id, cantidad: p.stock, minimo: p.minimo || 0 };   // sin conteo: la cantidad queda vacía hasta que se escriba
      ch[campo] = v;
      if (ch.cantidad === p.stock && ch.minimo === (p.minimo || 0)) delete cambios[p.id]; else cambios[p.id] = ch;
      var art = null; Array.prototype.some.call(cuerpo.querySelectorAll(".stk__p"), function (a) { if (a._id === p.id) { art = a; return true; } return false; });
      if (art) art.classList.toggle("stk__p--cambio", !!cambios[p.id]);
      pintarBarra();
    }
    function pintarBarra() {
      var n = Object.keys(cambios).length;
      barra.hidden = !n; barra.textContent = "";
      if (!n) return;
      barra.appendChild(C.h("span", null, n === 1 ? "1 cambio" : n + " cambios"));
      barra.appendChild(boton(C, "Descartar", "btn", function () { cambios = {}; pintar(D); }));
      var g = boton(C, guardando ? "Guardando" : "Guardar", "btn btn--p", guardar); g.disabled = guardando; barra.appendChild(g);
    }
    function guardar() {
      var filas = Object.keys(cambios).map(function (k) { return cambios[k]; });
      if (!filas.length || guardando) return;
      var vacias = filas.filter(function (f) { return f.cantidad == null; });
      if (vacias.length) { var pv = (D.productos || []).filter(function (p) { return p.id === vacias[0].id; })[0]; C.toast("Falta cuánto hay de " + (pv ? pv.nombre + (pv.tam ? " · " + pv.tam : "") : "un producto") + "."); return; }
      guardando = true;
      // al instante: se aplica en pantalla y se confirma con el servidor
      var porId = {}; (D.productos || []).forEach(function (p) { porId[p.id] = p; });
      filas.forEach(function (f) { var p = porId[f.id]; if (!p) return; p.stock = f.cantidad; p.minimo = f.minimo; p.bajo = f.cantidad <= 0 || f.cantidad < f.minimo; p.estado = f.cantidad <= 0 ? "agotado" : p.bajo ? "bajo" : "ok"; p.ultimoConteo = { fecha: Date.now(), cantidad: f.cantidad, usuario: "Ahora" }; p.cobertura = p.promedioDia ? f.cantidad / p.promedioDia : p.cobertura; });
      var enviados = cambios; cambios = {}; pintar(D); C.toast("Conteo guardado");
      C.llamar("stockLocalContarVarios", [filas]).catch(function (e) {
        // servidor anterior: uno por uno
        if (!/Acción no válida|no (existe|encontrad)|desconocid|No disponible/i.test(String(e && e.message))) throw e;
        return Promise.all(filas.map(function (f) { return C.llamar("stockLocalContar", [f]); })).then(function () { return { ok: true }; });
      }).then(function (r) {
        guardando = false;
        var errs = (r && r.errores) || [];
        if (errs.length) { errs.forEach(function (x) { if (enviados[x.id]) cambios[x.id] = enviados[x.id]; }); C.toast(errs.length + " producto(s) no se guardaron. Revisa y vuelve a guardar."); }
        if (C.olvidar) C.olvidar("stockLocalListar");
        pedir();
      }).catch(function (e) {
        guardando = false; cambios = enviados; pintar(D);
        C.toast("No se guardó el conteo: " + String(e && e.message || e));
      });
    }
    pedir();
  };

  /* ---------- Tienda y producción (11-dic) ----------
     Stock de productos de tienda (granel en kg + paquetes por presentación), receta estándar de costos por producto
     (materia prima + mano de obra en horas × tarifa + CIF por kg), producciones con estándar vs real, y previsión. */
  V.tiendaProd = function (zona, cab, C) {
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var acc0 = C.h("div", "acc acc--cab");
    acc0.appendChild(boton(C, "Costos generales", "btn", function () { ventanaConfig(); }, "config"));
    acc0.appendChild(boton(C, "Actualizar", "btn", function () { pedir(); }, "reloj"));
    cab.appendChild(acc0);
    var cuerpo = C.h("div", "tp"); zona.appendChild(cuerpo);
    var D = null;
    function kg(n) { return n == null || !isFinite(n) ? "—" : (Math.round(n * 100) / 100).toLocaleString("es-PE", { maximumFractionDigits: 2 }) + " kg"; }
    function num(v) { var n = Number(String(v).replace(",", ".")); return isFinite(n) ? n : NaN; }
    function campoN(et, val, paso, ayuda) {
      var l = C.h("label", "campo"); l.appendChild(C.h("span", null, et));
      var i = C.h("input"); i.type = "number"; i.inputMode = "decimal"; i.min = "0"; i.step = paso || "0.01"; if (val != null && val !== "") i.value = val; l.appendChild(i);
      if (ayuda) l.appendChild(C.h("small", "tp__ay", ayuda));
      return { w: l, i: i };
    }
    var ETQ = { sin_conteo: "Sin conteo", negativo: "Revisar stock", sin_historial: "Sin historial", producir: "Producir pronto", ok: "Al día" };
    function pedir() { cargar(C, cuerpo, "tiendaProdListar", [], pintar, { nota: nota, filas: 5 }); }
    function pintar(d) {
      D = d || {}; cuerpo.textContent = "";
      var l = D.productos || [];
      var prod = l.filter(function (p) { return p.estado === "producir"; }).length;
      var sinC = l.filter(function (p) { return p.estado === "sin_conteo"; }).length;
      var valor = l.reduce(function (a, p) { return a + (p.kgTotales > 0 && p.costoEstandarKg ? p.kgTotales * p.costoEstandarKg : 0); }, 0);
      var totalKg = l.reduce(function (a, p) { return a + (p.kgTotales > 0 ? p.kgTotales : 0); }, 0);
      var k = C.h("section", "kpis stk__kpis");
      k.appendChild(kpi(C, "Productos", String(l.length), "de tienda"));
      k.appendChild(kpi(C, "Producir pronto", String(prod), "según ventas y consumo", prod ? "kpi--aviso" : ""));
      k.appendChild(kpi(C, "Stock total", kg(totalKg), sinC ? sinC + " sin conteo" : "todo contado"));
      k.appendChild(kpi(C, "Valor del stock", C.soles(valor), "a costo estándar"));
      cuerpo.appendChild(k);
      var cfg = D.config || {};
      cuerpo.appendChild(C.h("p", "nota tp__cfg", "Mano de obra " + C.soles(cfg.moTarifa) + " por hora · Costos indirectos " + C.soles(cfg.cifKg) + " por kg · Plazo de producción " + (cfg.plazoDias || 0) + " día(s)"));
      if (!l.length) { cuerpo.appendChild(vacio(C, "No hay productos de tienda en la carta")); return; }
      var orden = { producir: 0, negativo: 1, sin_conteo: 2, sin_historial: 3, ok: 4 };
      var grid = C.h("div", "tp__grid");
      l.slice().sort(function (a, b) { return (orden[a.estado] || 9) - (orden[b.estado] || 9) || String(a.nombre).localeCompare(String(b.nombre), "es"); })
        .forEach(function (p) { grid.appendChild(tarjeta(p)); });
      cuerpo.appendChild(grid);
    }
    function tarjeta(p) {
      var c = C.h("article", "tp__p tp__p--" + p.estado);
      var top = C.h("div", "tp__top");
      var tx = C.h("div"); tx.appendChild(C.h("b", "tp__n", p.nombre)); tx.appendChild(C.h("span", "stk__etq tp__etq--" + p.estado, ETQ[p.estado] || p.estado)); top.appendChild(tx);
      var big = C.h("div", "stk__big"); big.appendChild(C.h("strong", null, p.kgTotales == null ? "—" : (Math.round(p.kgTotales * 10) / 10).toLocaleString("es-PE"))); big.appendChild(C.h("small", null, "kg en total")); top.appendChild(big);
      c.appendChild(top);
      var pres = C.h("div", "tp__pres");
      (p.presentaciones || []).forEach(function (x) { var s = C.h("span", "tp__chip"); s.appendChild(C.h("b", null, x.cantidad == null ? "—" : String(x.cantidad))); s.appendChild(document.createTextNode(" × " + x.presentacion)); pres.appendChild(s); });
      var g = C.h("span", "tp__chip tp__chip--granel"); g.appendChild(C.h("b", null, kg(p.granelKg))); g.appendChild(document.createTextNode(" a granel")); pres.appendChild(g);
      c.appendChild(pres);
      var ind = C.h("div", "stk__ind");
      if (p.costoEstandarKg) ind.appendChild(C.h("span", "stk__cob", "Estándar " + C.soles(p.costoEstandarKg) + "/kg"));
      if (p.ultimoCostoRealKg) ind.appendChild(C.h("span", null, "Último real " + C.soles(p.ultimoCostoRealKg) + "/kg"));
      if (p.lotePromedioKg) ind.appendChild(C.h("span", null, "Lote prom. " + kg(p.lotePromedioKg)));
      if (p.demandaDiariaKg) ind.appendChild(C.h("span", null, kg(p.demandaDiariaKg) + "/día"));
      if (p.pendientesKg) ind.appendChild(C.h("span", null, "Encargos " + kg(p.pendientesKg)));
      c.appendChild(ind);
      if (p.costoEstandarKg && (p.presentaciones || []).length) {
        var cp = C.h("div", "tp__costos");
        p.presentaciones.forEach(function (x) { if (x.costoEstandar != null) cp.appendChild(C.h("span", null, x.presentacion + ": " + C.soles(x.costoEstandar))); });
        c.appendChild(cp);
      }
      var pr = C.h("p", "tp__prev");
      if (p.diasHastaProducir != null) pr.textContent = p.diasHastaProducir <= 0 ? "Conviene producir ya" : "Producir en ~" + Math.ceil(p.diasHastaProducir) + " día(s)" + (p.fechaSugerida ? " · " + String(p.fechaSugerida).split("-").reverse().slice(0, 2).join("/") : "");
      else pr.textContent = p.estado === "sin_conteo" ? "Cuenta el stock para estimar" : "Falta historial de ventas para estimar";
      c.appendChild(pr);
      var acc = C.h("div", "tp__acc");
      acc.appendChild(boton(C, "Registrar producción", "btn btn--p btn--chico", function () { ventanaProduccion(p); }));
      acc.appendChild(boton(C, "Ajustar stock", "btn btn--chico", function () { ventanaAjuste(p); }));
      acc.appendChild(boton(C, "Receta de costos", "btn btn--chico", function () { ventanaReceta(p); }));
      acc.appendChild(boton(C, "Historial", "btn btn--chico", function () { ventanaHistorial(p); }));
      c.appendChild(acc);
      return c;
    }
    /* ajuste de stock (conteo absoluto) */
    function ventanaAjuste(p) {
      var f = C.h("div", "tp__form");
      f.appendChild(C.h("p", "nota", "Escribe lo que hay ahora. Reemplaza el stock actual (conteo)."));
      var campos = {};
      (p.presentaciones || []).forEach(function (x) { var c2 = campoN("Paquetes de " + x.presentacion, x.cantidad, "1"); campos[x.presentacion] = c2.i; f.appendChild(c2.w); });
      var gr = campoN("A granel (kg)", p.granelKg, "0.01"); f.appendChild(gr.w);
      var mo = C.h("label", "campo"); mo.appendChild(C.h("span", null, "Motivo")); var moi = C.h("input"); moi.type = "text"; moi.maxLength = 120; moi.value = p.estado === "sin_conteo" ? "Conteo inicial" : "Conteo"; mo.appendChild(moi); f.appendChild(mo);
      var err = C.h("p", "err"); err.setAttribute("role", "alert"); f.appendChild(err);
      var w; var g = boton(C, "Guardar", "btn btn--p", function () {
        var paq = {}, mal = false;
        Object.keys(campos).forEach(function (k) { var v = campos[k].value === "" ? 0 : num(campos[k].value); if (!(v >= 0) || Math.floor(v) !== v) mal = true; paq[k] = v; });
        var gk = gr.i.value === "" ? 0 : num(gr.i.value); if (!(gk >= 0)) mal = true;
        if (mal) { err.textContent = "Revisa las cantidades (paquetes enteros, kg con decimales)."; return; }
        g.disabled = true;
        C.llamar("tiendaStockAjustar", [{ productoId: p.productoId, granelKg: gk, paquetes: paq, motivo: moi.value.trim() || "Conteo" }]).then(function () { w.cerrar(); C.toast("Stock guardado"); pedir(); })
          .catch(function (e) { g.disabled = false; err.textContent = String(e && e.message || e); });
      });
      w = ventana(C, "Stock · " + p.nombre, [f], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), g]);
    }
    /* receta estándar de costos */
    function ventanaReceta(p) {
      var f = C.h("div", "tp__form"); f.appendChild(PG_SPINNER(C.h("div", "vacio")));
      var g = boton(C, "Guardar receta", "btn btn--p", function () {}); g.disabled = true;
      var w = ventana(C, "Receta de costos · " + p.nombre, [f], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), g], true);
      C.llamar("tiendaRecetaLeer", [p.productoId]).then(function (r) {
        f.textContent = "";
        var R = r.receta || { rendimientoKg: null, horas: null, moTarifa: null, cifKg: null, lineas: [] }, ins = r.insumos || [], cfg = r.config || {};
        var porId = {}; ins.forEach(function (x) { porId[x.id] = x; });
        f.appendChild(C.h("p", "nota", "Receta de UN lote estándar. El costo por kg se reparte a cada presentación según su peso."));
        var fila1 = C.h("div", "campos2");
        var rend = campoN("Rendimiento del lote (kg)", R.rendimientoKg, "0.1", "Kg de producto terminado que salen"); fila1.appendChild(rend.w);
        var hor = campoN("Horas de mano de obra", R.horas, "0.25"); fila1.appendChild(hor.w);
        f.appendChild(fila1);
        var fila2 = C.h("div", "campos2");
        var tar = campoN("Tarifa por hora (S/)", R.moTarifa, "0.5", "Vacío = general " + C.soles(cfg.moTarifa)); fila2.appendChild(tar.w);
        var cif = campoN("Costos indirectos por kg (S/)", R.cifKg, "0.1", "Vacío = general " + C.soles(cfg.cifKg)); fila2.appendChild(cif.w);
        f.appendChild(fila2);
        f.appendChild(C.h("h3", "sec-t", "Materia prima"));
        var lw = C.h("div", "tp__lineas"); f.appendChild(lw);
        var lineas = (R.lineas || []).map(function (x) { return { insumoId: x.insumoId, cantidad: x.cantidad }; });
        var res = C.h("div", "tp__res"); 
        function calcular() {
          var mp = lineas.reduce(function (a, x) { var i = porId[x.insumoId]; return a + (i && i.costo ? i.costo * (Number(x.cantidad) || 0) : 0); }, 0);
          var h = num(hor.i.value) || 0, tf = tar.i.value === "" ? cfg.moTarifa : num(tar.i.value), ck = cif.i.value === "" ? cfg.cifKg : num(cif.i.value), rk = num(rend.i.value) || 0;
          var mo = h * (tf || 0), ci = rk * (ck || 0), tot = mp + mo + ci;
          res.textContent = "";
          [["Materia prima", mp], ["Mano de obra", mo], ["Costos indirectos", ci], ["Costo del lote", tot]].forEach(function (x, i) { var s = C.h("div", i === 3 ? "tp__res-t" : ""); s.appendChild(C.h("span", null, x[0])); s.appendChild(C.h("b", null, C.soles(x[1]))); res.appendChild(s); });
          var ck2 = C.h("div", "tp__res-t"); ck2.appendChild(C.h("span", null, "Costo por kg")); ck2.appendChild(C.h("b", null, rk > 0 ? C.soles(tot / rk) : "—")); res.appendChild(ck2);
          (p.presentaciones || []).forEach(function (x) { var s = C.h("div"); s.appendChild(C.h("span", null, "Paquete " + x.presentacion)); s.appendChild(C.h("b", null, rk > 0 && x.kg ? C.soles(tot / rk * x.kg) : "—")); res.appendChild(s); });
        }
        function pintarL() {
          lw.textContent = "";
          lineas.forEach(function (x, i) {
            var fl = C.h("div", "comp__f");
            var s = C.h("select", "comp__prod"); s.setAttribute("aria-label", "Insumo");
            ins.forEach(function (q) { var o = C.h("option", null, q.nombre + (q.unidad ? " (" + q.unidad + ")" : "") + (q.costo ? " · " + C.soles(q.costo) : " · sin costo")); o.value = q.id; if (q.id === x.insumoId) o.selected = true; s.appendChild(o); });
            s.addEventListener("change", function () { x.insumoId = s.value; calcular(); });
            var c2 = C.h("input", "comp__cant"); c2.type = "number"; c2.step = "0.001"; c2.min = "0"; c2.value = x.cantidad == null ? "" : x.cantidad; c2.setAttribute("aria-label", "Cantidad");
            c2.addEventListener("input", function () { x.cantidad = num(c2.value) || 0; calcular(); });
            var u = C.h("span", "tp__u", (porId[x.insumoId] || {}).unidad || "");
            s.addEventListener("change", function () { u.textContent = (porId[x.insumoId] || {}).unidad || ""; });
            var q2 = boton(C, "", "btn btn--chico btn--ic", function () { lineas.splice(i, 1); pintarL(); calcular(); }, "cerrar"); q2.setAttribute("aria-label", "Quitar insumo");
            fl.appendChild(s); fl.appendChild(c2); fl.appendChild(u); fl.appendChild(q2); lw.appendChild(fl);
          });
          if (ins.length) lw.appendChild(boton(C, "Agregar insumo", "btn btn--chico", function () { lineas.push({ insumoId: ins[0].id, cantidad: 0 }); pintarL(); calcular(); }, "mas"));
          else lw.appendChild(C.h("p", "nota", "No hay insumos en Almacén › Insumos. Créalos primero con su costo."));
        }
        pintarL();
        [rend, hor, tar, cif].forEach(function (x) { x.i.addEventListener("input", calcular); });
        f.appendChild(C.h("h3", "sec-t", "Costo estándar"));
        f.appendChild(res); calcular();
        if (r.estandar && (r.estandar.insumosSinCosto || []).length) f.appendChild(C.h("p", "err", "Insumos sin costo: " + r.estandar.insumosSinCosto.join(", ") + ". Regístrales una compra o un costo."));
        var err = C.h("p", "err"); err.setAttribute("role", "alert"); f.appendChild(err);
        g.disabled = false;
        g.onclick = function () {
          var rk = num(rend.i.value);
          if (!(rk > 0)) { err.textContent = "Escribe el rendimiento del lote en kg."; rend.i.focus(); return; }
          var envio = { rendimientoKg: rk, horas: num(hor.i.value) || 0, moTarifa: tar.i.value === "" ? null : num(tar.i.value), cifKg: cif.i.value === "" ? null : num(cif.i.value),
            lineas: lineas.filter(function (x) { return x.insumoId && x.cantidad > 0; }) };
          g.disabled = true;
          C.llamar("tiendaRecetaGuardar", [p.productoId, envio]).then(function () { w.cerrar(); C.toast("Receta guardada"); pedir(); })
            .catch(function (e) { g.disabled = false; err.textContent = String(e && e.message || e); });
        };
      }).catch(function (e) { f.textContent = ""; f.appendChild(C.h("p", "err", String(e && e.message || e))); });
    }
    /* registrar producción: precarga el estándar; los ajustes valen solo para este lote */
    function ventanaProduccion(p) {
      var f = C.h("div", "tp__form"); f.appendChild(PG_SPINNER(C.h("div", "vacio")));
      var g = boton(C, "Registrar producción", "btn btn--p", function () {}); g.disabled = true;
      var w = ventana(C, "Producción · " + p.nombre, [f], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), g], true);
      var cid = "lote-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      C.llamar("tiendaProduccionPreparar", [p.productoId]).then(function (B) {
        f.textContent = "";
        var E = B.estandar || {};
        if (!E.costoKg) f.appendChild(C.h("p", "comp__origen", "Este producto aún no tiene receta de costos: el lote se registra igual, pero sin costo estándar."));
        var fila1 = C.h("div", "campos2");
        var fe = C.h("label", "campo"); fe.appendChild(C.h("span", null, "Fecha")); var fei = C.h("input"); fei.type = "date"; fei.value = B.fecha || ""; fe.appendChild(fei); fila1.appendChild(fe);
        var kgp = campoN("Kg producidos", B.kgProducidos, "0.1"); fila1.appendChild(kgp.w);
        f.appendChild(fila1);
        f.appendChild(C.h("h3", "sec-t", "Cómo se envasó"));
        var paqW = C.h("div", "campos2"), paqI = {};
        (p.presentaciones || []).forEach(function (x) { var c2 = campoN("Paquetes de " + x.presentacion, (B.paquetes || {})[x.presentacion] || "", "1"); paqI[x.presentacion] = { i: c2.i, kg: x.kg }; paqW.appendChild(c2.w); });
        f.appendChild(paqW);
        var granel = C.h("p", "tp__granel"); f.appendChild(granel);
        f.appendChild(C.h("h3", "sec-t", "Costos de este lote"));
        f.appendChild(C.h("p", "nota", "Vienen de la receta. Si cambias algo, solo afecta a este lote."));
        var fila2 = C.h("div", "campos2");
        var hor = campoN("Horas de mano de obra", B.horas, "0.25"); fila2.appendChild(hor.w);
        var tar = campoN("Tarifa por hora (S/)", B.moTarifa, "0.5"); fila2.appendChild(tar.w);
        var cif = campoN("Costos indirectos por kg (S/)", B.cifKg, "0.1"); fila2.appendChild(cif.w);
        f.appendChild(fila2);
        var mpW = C.h("div", "tp__lineas"), mp = (B.mp || []).map(function (x) { return Object.assign({ base: x.cantidad, aMano: false }, x); });
        var kgBase = Number(B.kgProducidos) || 0, horasBase = Number(B.horas) || 0, horasAMano = false;
        var nombres = {}; ((E.receta && E.receta.lineas) || []).forEach(function (x) { if (x.nombre) nombres[x.insumoId] = x.nombre; });
        mp.forEach(function (x) {
          var fl = C.h("div", "comp__f"); fl.appendChild(C.h("span", "comp__t", x.nombre || nombres[x.insumoId] || x.insumoId));
          var c2 = C.h("input", "comp__cant"); c2.type = "number"; c2.step = "0.001"; c2.min = "0"; c2.value = x.cantidad; c2.setAttribute("aria-label", "Cantidad usada");
          c2.setAttribute("aria-label", "Cantidad usada de " + (x.nombre || x.insumoId) + (x.unidad ? " en " + x.unidad : ""));
          x.input = c2;
          c2.addEventListener("input", function () { x.cantidad = num(c2.value) || 0; x.aMano = true; }); fl.appendChild(c2);
          if (x.unidad) fl.appendChild(C.h("span", "tp__u", x.unidad));
          mpW.appendChild(fl);
        });
        if (mp.length) { f.appendChild(C.h("h3", "sec-t", "Materia prima usada")); f.appendChild(mpW); }
        var cmp = C.h("div", "tp__res"); f.appendChild(cmp);
        var nuevo = interruptor(C, "Usar estos costos como nuevo estándar", false); f.appendChild(nuevo.w);
        var err = C.h("p", "err"); err.setAttribute("role", "alert"); f.appendChild(err);
        function recalcular() {
          var k = num(kgp.i.value) || 0, env = 0;
          Object.keys(paqI).forEach(function (pr2) { env += (num(paqI[pr2].i.value) || 0) * (paqI[pr2].kg || 0); });
          var gr = Math.round((k - env) * 10000) / 10000; if (Math.abs(gr) < 0.005) gr = 0;   // tolerancia de redondeo
          granel.textContent = gr < -0.001 ? "Los paquetes suman " + kg(env) + ", más que lo producido." : "Quedan " + kg(gr) + " a granel.";
          granel.className = "tp__granel" + (gr < -0.001 ? " mal" : "");
          cmp.textContent = "";
          if (E.costoKg) { var s = C.h("div"); s.appendChild(C.h("span", null, "Costo estándar de " + kg(k))); s.appendChild(C.h("b", null, C.soles(E.costoKg * k))); cmp.appendChild(s); }
          var s2 = C.h("div"); s2.appendChild(C.h("span", null, "Mano de obra de este lote")); s2.appendChild(C.h("b", null, C.soles((num(hor.i.value) || 0) * (num(tar.i.value) || 0)))); cmp.appendChild(s2);
          var s3 = C.h("div"); s3.appendChild(C.h("span", null, "Costos indirectos de este lote")); s3.appendChild(C.h("b", null, C.soles(k * (num(cif.i.value) || 0)))); cmp.appendChild(s3);
          cmp.appendChild(C.h("p", "nota", "La materia prima se valoriza al registrar, con el costo real de lo comprado."));
          return gr;
        }
        [kgp, hor, tar, cif].forEach(function (x) { x.i.addEventListener("input", recalcular); });
        hor.i.addEventListener("input", function () { horasAMano = true; });
        // si cambian los kg, la materia prima y las horas precargadas se reescalan (lo escrito a mano se respeta)
        kgp.i.addEventListener("change", function () {
          var k = num(kgp.i.value); if (!(k > 0) || !(kgBase > 0)) return; var fct = k / kgBase;
          mp.forEach(function (x) { if (!x.aMano && x.input) { x.cantidad = Math.round(x.base * fct * 1000) / 1000; x.input.value = x.cantidad; } });
          if (!horasAMano) hor.i.value = Math.round(horasBase * fct * 100) / 100;
          recalcular();
        });
        Object.keys(paqI).forEach(function (k2) { paqI[k2].i.addEventListener("input", recalcular); });
        recalcular();
        g.disabled = false;
        g.onclick = function () {
          var k = num(kgp.i.value), gr = recalcular();
          if (!(k > 0)) { err.textContent = "Escribe los kg producidos."; kgp.i.focus(); return; }
          if (gr < -0.001) { err.textContent = "Los paquetes no pueden sumar más que lo producido."; return; }
          var paq = {}; Object.keys(paqI).forEach(function (k2) { var v = num(paqI[k2].i.value) || 0; if (v) paq[k2] = v; });
          var lote = Object.assign({}, B, { fecha: fei.value || B.fecha, kgProducidos: k, paquetes: paq, granelKg: Math.max(0, gr), horas: num(hor.i.value) || 0,
            moTarifa: num(tar.i.value) || 0, cifKg: num(cif.i.value) || 0, mp: mp.map(function (x) { return { insumoId: x.insumoId, cantidad: x.cantidad }; }), cid: cid, usarComoNuevoEstandar: !!nuevo.i.checked });
          g.disabled = true; PG_SPINNER(g, "Registrando");
          C.llamar("tiendaProduccionRegistrar", [lote]).then(function (r) {
            w.cerrar(); var pr = r && r.produccion, v = pr && pr.variacion;
            C.toast("Producción registrada" + (pr && pr.real && pr.real.costoKg ? " · " + C.soles(pr.real.costoKg) + "/kg" : "") + (v ? (v > 0 ? " · " + C.soles(v) + " sobre el estándar" : " · " + C.soles(-v) + " bajo el estándar") : ""));
            pedir();
          }).catch(function (e) { g.disabled = false; g.textContent = "Registrar producción"; err.textContent = String(e && e.message || e); });
        };
      }).catch(function (e) { f.textContent = ""; f.appendChild(C.h("p", "err", String(e && e.message || e))); });
    }
    function ventanaHistorial(p) {
      var f = C.h("div"); f.appendChild(PG_SPINNER(C.h("div", "vacio")));
      var w = ventana(C, "Producciones · " + p.nombre, [f], [boton(C, "Cerrar", "btn", function () { w.cerrar(); })], true);
      C.llamar("tiendaProducciones", [{ productoId: p.productoId }]).then(function (r) {
        f.textContent = ""; var l = (r && r.producciones) || [];
        if (!l.length) { f.appendChild(vacio(C, "Aún no hay producciones registradas")); return; }
        var tb = C.h("table", "tp__tabla"), th = C.h("tr");
        ["Fecha", "Kg", "Estándar/kg", "Real/kg", "Variación", "Por"].forEach(function (x) { th.appendChild(C.h("th", null, x)); }); tb.appendChild(th);
        l.forEach(function (x) {
          var tr = C.h("tr");
          tr.appendChild(C.h("td", null, String(x.fecha || "").slice(0, 10).split("-").reverse().join("/")));
          tr.appendChild(C.h("td", null, kg(x.kgProducidos)));
          tr.appendChild(C.h("td", null, x.estandar && x.estandar.costoKg ? C.soles(x.estandar.costoKg) : "—"));
          tr.appendChild(C.h("td", null, x.real && x.real.costoKg ? C.soles(x.real.costoKg) : "—"));
          var v = C.h("td", x.variacion > 0 ? "mal" : x.variacion < 0 ? "ok" : "", x.variacion ? (x.variacion > 0 ? "+" : "−") + C.soles(Math.abs(x.variacion)) : "—"); tr.appendChild(v);
          tr.appendChild(C.h("td", null, x.usuario || ""));
          tb.appendChild(tr);
        });
        var wrap = C.h("div", "tp__tw"); wrap.appendChild(tb); f.appendChild(wrap);
      }).catch(function (e) { f.textContent = ""; f.appendChild(C.h("p", "err", String(e && e.message || e))); });
    }
    function ventanaConfig() {
      var cfg = (D && D.config) || {};
      var f = C.h("div", "tp__form");
      f.appendChild(C.h("p", "nota", "Valores generales. Cada receta puede tener los suyos."));
      var t1 = campoN("Tarifa de mano de obra por hora (S/)", cfg.moTarifa, "0.5"), t2 = campoN("Costos indirectos por kg producido (S/)", cfg.cifKg, "0.1", "Gas, luz, agua, envases, alquiler"), t3 = campoN("Plazo de producción (días)", cfg.plazoDias, "1");
      [t1, t2, t3].forEach(function (x) { f.appendChild(x.w); });
      var err = C.h("p", "err"); err.setAttribute("role", "alert"); f.appendChild(err);
      var w; var g = boton(C, "Guardar", "btn btn--p", function () {
        var c = { moTarifa: num(t1.i.value), cifKg: num(t2.i.value), plazoDias: num(t3.i.value) };
        if (!(c.moTarifa >= 0) || !(c.cifKg >= 0) || !(c.plazoDias >= 0)) { err.textContent = "Revisa los valores."; return; }
        g.disabled = true;
        C.llamar("tiendaCostosConfig", [c]).then(function () { w.cerrar(); C.toast("Costos generales guardados"); pedir(); }).catch(function (e) { g.disabled = false; err.textContent = String(e && e.message || e); });
      });
      w = ventana(C, "Costos generales", [f], [boton(C, "Cancelar", "btn", function () { w.cerrar(); }), g]);
    }
    pedir();
  };

  /* ---------- IGV del mes (11-dic): débito (ventas) − crédito (compras con factura) − percepciones, con saldo a favor arrastrado ---------- */
  V.igv = function (zona, cab, C) {
    var F = estado("igv", { mes: "" });
    var hoy = new Date(), mesHoy = hoy.getFullYear() + "-" + ("0" + (hoy.getMonth() + 1)).slice(-2);
    if (!F.mes) F.mes = mesHoy;
    var nota = C.h("p", "cab__sub act"); cab.firstChild.after(nota);
    var filtros = C.h("div", "filtros"); zona.appendChild(filtros);
    var cuerpo = C.h("div"); zona.appendChild(cuerpo);
    function pintarF() {
      filtros.textContent = "";
      var f = C.h("div", "filtros__f");
      var m = C.h("input"); m.type = "month"; m.value = F.mes; m.max = mesHoy; m.setAttribute("aria-label", "Mes"); m.className = "stk__sec";
      m.addEventListener("change", function () { if (!m.value) return; F.mes = m.value; F.guardar(); pedir(); });
      f.appendChild(m); filtros.appendChild(f);
    }
    function pedir() { cargar(C, cuerpo, "igvMes", [F.mes], pintar, { nota: nota, filas: 4 }); }
    function pintar(d) {
      cuerpo.textContent = ""; d = d || {};
      var aPagar = Number(d.igvAPagar) || 0, aFavor = Number(d.saldoAFavor) || 0;
      var k = C.h("section", "kpis stk__kpis");
      k.appendChild(kpi(C, "IGV de ventas", C.soles(d.debitoFiscal), "débito fiscal"));
      k.appendChild(kpi(C, "IGV de compras", C.soles(d.creditoFiscal), "crédito fiscal"));
      k.appendChild(kpi(C, "Percepciones", C.soles(d.percepciones), "se aplican al IGV"));
      k.appendChild(aPagar > 0 ? kpi(C, "IGV a pagar", C.soles(aPagar), "a SUNAT este mes", "kpi--aviso") : kpi(C, "Saldo a favor", C.soles(aFavor), "pasa al mes siguiente"));
      cuerpo.appendChild(k);
      var t = tarj(C, "Cómo se calcula");
      var ul = C.h("div", "tp__res");
      [["IGV de ventas", d.debitoFiscal], ["− IGV de compras", d.creditoFiscal], ["− Percepciones", d.percepciones], ["Resultado del mes", d.resultadoMes], ["− Saldo a favor del mes anterior", d.saldoArrastrado], [aPagar > 0 ? "IGV a pagar" : "Saldo a favor", aPagar > 0 ? aPagar : aFavor]].forEach(function (x, i) {
        var r = C.h("div", i === 3 || i === 5 ? "tp__res-t" : ""); r.appendChild(C.h("span", null, x[0])); r.appendChild(C.h("b", null, C.soles(x[1] || 0))); ul.appendChild(r);
      });
      t.appendChild(ul);
      t.appendChild(C.h("p", "nota", "Referencial para tu declaración mensual. Las ventas salen de los comprobantes emitidos y las compras de las facturas registradas."));
      cuerpo.appendChild(t);
      function lista(titulo, filas, col) {
        var tt = tarj(C, titulo);
        if (!filas || !filas.length) { tt.appendChild(vacio(C, "Sin registros")); return tt; }
        var tb = C.h("table", "tp__tabla"), th = C.h("tr"); ["Fecha", "Comprobante", col, "Total", "IGV"].forEach(function (x) { th.appendChild(C.h("th", null, x)); }); tb.appendChild(th);
        filas.forEach(function (x) {
          var tr = C.h("tr");
          tr.appendChild(C.h("td", null, String(x.fecha || "").slice(0, 10).split("-").reverse().join("/")));
          tr.appendChild(C.h("td", null, x.comprobante || ((x.serie || "") + (x.numero ? "-" + x.numero : ""))));
          tr.appendChild(C.h("td", null, x.cliente || x.proveedor || x.nombre || ""));
          tr.appendChild(C.h("td", null, C.soles(x.total)));
          tr.appendChild(C.h("td", null, C.soles(x.igv)));
          tb.appendChild(tr);
        });
        var w = C.h("div", "tp__tw"); w.appendChild(tb); tt.appendChild(w); return tt;
      }
      var g = C.h("div", "igv__g");
      g.appendChild(lista("Ventas del mes" + (d.totalVentas != null ? " · " + C.soles(d.totalVentas) : ""), d.ventas, "Cliente"));
      g.appendChild(lista("Compras con factura" + (d.totalCompras != null ? " · " + C.soles(d.totalCompras) : ""), d.compras, "Proveedor"));
      cuerpo.appendChild(g);
    }
    pintarF(); pedir();
  };
})();
