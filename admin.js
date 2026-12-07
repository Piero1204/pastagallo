/* Panel de administración · Pasta Gallo (6-dic-2026)
   App estática local-first sobre el puente {ext:'admin', k, fn, args:[sesion, …]} (clasp/codigo/Hojas.js).
   - La llave privada de 45 caracteres llega en el fragmento del enlace; se guarda en este equipo y se borra de la barra de direcciones.
   - La sesión del panel vive en sessionStorage («pg-sesion»), la misma que usa el panel anterior (/g), así se pasa de uno a otro sin volver a entrar.
   - Inicio: adminInicio (una sola llamada, con versión). Se pinta al instante con la última copia y se actualiza en segundo plano.
   - Los módulos que aún no tienen pantalla propia abren su sección del panel anterior (pg-ir). */
(function () {
  "use strict";
  var API = ((window.CARTA || {}).pedidos || {}).api || "";
  var LS = window.localStorage, SS = window.sessionStorage;
  function lee(st, k) { try { return st.getItem(k) || ""; } catch (e) { return ""; } }
  function pon(st, k, v) { try { if (v == null || v === "") st.removeItem(k); else st.setItem(k, v); } catch (e) {} }

  /* ---------- llave privada ---------- */
  var K = "";
  (function () {
    var h = ""; try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) {}
    if (h.length === 45) { K = h; pon(LS, "pg-adm-k", K); try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
    else K = lee(LS, "pg-adm-k");
  })();

  var S = { gen: 0, sesion: lee(SS, "pg-sesion"), nombre: lee(LS, "pg-nombre"), vista: "inicio", ini: null, ver: "", act: 0, cargando: false, error: "" };
  try { S.ini = JSON.parse(lee(SS, "pga:inicio") || "null"); S.ver = S.ini && S.ini.version || ""; } catch (e) { S.ini = null; }

  /* ---------- utilidades ---------- */
  function h(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function ico(n) { return ICO(n); }
  var app = document.getElementById("app");
  function soles(n) { return n == null || !isFinite(n) ? "—" : "S/ " + Number(n).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function entero(n) { return n == null || !isFinite(n) ? "—" : String(Math.round(n)); }
  function horaLima(ms) { try { return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Lima", hour: "2-digit", hour12: false }).format(new Date(ms || Date.now()))); } catch (e) { return new Date().getHours(); } }
  function hhmm(ms) { try { return new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ms)); } catch (e) { return ""; } }
  var toastT = null;
  function toast(m) { var t = document.querySelector(".toast"); if (!t) { t = h("div", "toast"); t.setAttribute("role", "status"); document.body.appendChild(t); } t.textContent = m; clearTimeout(toastT); toastT = setTimeout(function () { t.remove(); }, 3200); }

  /* ---------- íconos de línea (24×24, trazo 1.75) ---------- */
  var IP = {
    inicio: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    pedidos: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v2h6V3"/><path d="M9 11h6"/><path d="M9 15h4"/>',
    caja: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><path d="M16 15h2"/>',
    finanzas: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M3 20h18"/>',
    carta: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z"/><path d="M4 19V5"/><path d="M9 8h6"/><path d="M9 12h6"/>',
    almacen: '<path d="m21 8-9-5-9 5v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
    marketing: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
    equipo: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    config: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    derecha: '<path d="m9 18 6-6-6-6"/>',
    izquierda: '<path d="m15 18-6-6 6-6"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    mesa: '<path d="M3 9h18"/><path d="M5 9v10"/><path d="M19 9v10"/><path d="M8 9V6h8v3"/>',
    moto: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6l-2-6H9"/><path d="M15 6h3l3 5"/><path d="m13 11 2-5"/>',
    tienda: '<path d="M4 9 5.5 4h13L20 9"/><path d="M4 9h16v11H4Z"/><path d="M9 20v-5h6v5"/>',
    cocina: '<path d="M6 13.9V20h12v-6.1"/><path d="M6 14a4 4 0 0 1-.6-7.9A5 5 0 0 1 12 3a5 5 0 0 1 6.6 3.1A4 4 0 0 1 18 14Z"/><path d="M6 17h12"/>',
    recibo: '<path d="M5 3v18l2-1 2 1 2-1 2 1 2-1 2 1 2-1V3l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M9 8h6"/><path d="M9 12h6"/>',
    mapa: '<path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2Z"/><path d="M9 4v14"/><path d="M15 6v14"/>',
    luna: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
    lista: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    etiqueta: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M8 3v4"/><path d="M16 3v4"/>',
    persona: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    estrella: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01Z"/>',
    impresora: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6Z"/>',
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/>',
    tabla: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M9 4v16"/>',
    regalo: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M5 12v9h14v-9"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    salir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    externo: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    mas: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    wa: '<path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21"/><path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    cerrar: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
  };
  function ICO(n) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ico"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "1.75"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = IP[n] || ""; return s;
  }

  /* ---------- módulos ----------
     Cada subpanel: [nombre, ícono, destino]. destino.v/a/x = sección del panel anterior (mientras no tenga pantalla propia). */
  var MODS = [
    { id: "operaciones", n: "Operaciones y pedidos", ic: "pedidos", subs: [
      ["Pedidos", "lista", { nat: "pedidos" }], ["Repartidores", "moto", { nat: "repartidores" }],
      ["Salón", "mesa", { v: "pedidos", a: "salon" }], ["Mapa y zonas", "mapa", { v: "delivery" }],
      ["Tienda", "tienda", { v: "tienda", x: { tab: "🛒 Vender" } }], ["Cocina", "cocina", { v: "cocina" }]] },
    { id: "caja", n: "Caja y cobros", ic: "caja", subs: [
      ["Caja del día", "caja", { nat: "caja" }], ["Cuentas", "recibo", { nat: "cuentas" }], ["Comprobantes", "recibo", { nat: "comprobantes" }],
      ["Gastos de caja", "lista", { nat: "gastos" }], ["Propinas", "persona", { nat: "propinas" }], ["Pagos a repartidores", "moto", { nat: "pagosReparto" }], ["Hacer el cierre", "luna", { v: "cierre" }],
      ["Conciliación", "tabla", { v: "caja", x: { tab: "Conciliación" } }], ["Historial de caja", "reloj", { v: "caja", x: { tab: "Historial" } }]] },
    { id: "finanzas", n: "Finanzas y estadísticas", ic: "finanzas", subs: [
      ["Dashboard", "finanzas", { nat: "dashboard" }], ["Resultados, gastos y planilla", "tabla", { v: "finanzas" }]] },
    { id: "carta", n: "Carta y productos", ic: "carta", subs: [
      ["Catálogo", "carta", { nat: "catalogo" }], ["Armar promoción", "etiqueta", { nat: "promo" }],
      ["Opciones y adicionales", "lista", { v: "opciones" }],
      ["Catálogo de tienda", "tienda", { v: "tienda", x: { tab: "Catálogo" } }], ["Ver la carta", "web", { url: "/" }]] },
    { id: "almacen", n: "Almacén e inventario", ic: "almacen", subs: [
      ["Insumos", "almacen", { v: "inventario", x: { tab: "Insumos" } }], ["Kardex", "tabla", { v: "inventario", x: { tab: "Movimientos" } }],
      ["Recetas", "lista", { v: "inventario", x: { tab: "Recetas" } }], ["Compras", "recibo", { v: "inventario", x: { tab: "Compras" } }]] },
    { id: "marketing", n: "Marketing y clientes", ic: "marketing", subs: [
      ["Calendario", "calendario", { nat: "calendario" }], ["Cupones", "etiqueta", { nat: "cupones" }], ["Clientes", "persona", { nat: "clientes" }],
      ["Editar promociones", "etiqueta", { v: "promos" }], ["Opiniones", "estrella", { v: "clientes", x: { tab: "Opiniones" } }], ["Fidelidad", "regalo", { v: "clientes", x: { tab: "Fidelidad" } }]] },
    { id: "equipo", n: "Equipo", ic: "equipo", subs: [
      ["Personal", "equipo", { v: "personal", x: { sel: "#persVolverBtn" } }], ["Turnos", "calendario", { v: "personal", x: { sel: '[data-s="turnos"]' } }],
      ["Rendimiento y propinas", "finanzas", { v: "personal", x: { sel: '[data-s="rend"]' } }], ["Historial de cambios", "reloj", { v: "personal", x: { sel: '[data-s="hist"]' } }]] },
    { id: "config", n: "Configuración", ic: "config", grupos: true, subs: [
      ["Local y horarios", "reloj", { v: "comercio" }, "Operación"], ["Pedido web y delivery", "web", { v: "comercio" }, "Operación"], ["Mesas y QR", "mesa", { v: "mesas" }, "Operación"],
      ["Reglas del salón", "lista", { v: "personal", x: { sel: '[data-s="reglas"]' } }, "Operación"],
      ["Computadora e impresora", "impresora", { v: "personal", x: { sel: '[data-s="local"]' } }, "Equipos"],
      ["Ajustes generales", "config", { v: "ajustes" }, "Sistema"], ["Datos (hojas)", "tabla", { v: "hojas" }, "Sistema"]] }
  ];
  function modPorId(id) { return MODS.filter(function (m) { return m.id === id; })[0]; }
  function subNat(M, id) { return M && M.subs.filter(function (x) { return x[2].nat === id; })[0]; }

  /* ---------- servidor ---------- */
  function llamar(fn, args) {
    if (!API || !K) return Promise.reject(new Error("Enlace no válido."));
    var a = (args || []).slice(); if (fn !== "iniciarSesion") a.unshift(S.sesion);
    return fetch(API, { method: "POST", body: JSON.stringify({ ext: "admin", k: K, fn: fn, args: a }) })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (r && r.ok) return r.r;
        var m = (r && r.error) || "No se pudo completar.";
        if (/SESION_VENCIDA/.test(m)) { salir(true); throw new Error("Tu sesión terminó."); }
        throw new Error(m);
      });
  }

  /* ---------- acceso ---------- */
  function pantallaAcceso(msg) {
    app.textContent = "";
    var w = h("main", "acceso"), c = h("div", "acceso__c");
    c.appendChild(h("div", "acceso__logo", "PG"));
    c.appendChild(h("h1", null, "Administración"));
    var f = h("form"); f.noValidate = true;
    var disp = lee(LS, "pg-disp");
    var lN = null;
    if (!disp) { lN = campo("Tu nombre", "text", "name"); f.appendChild(lN.w); }
    var lC = campo("Contraseña", "password", "current-password"); f.appendChild(lC.w);
    var b = h("button", "btn btn--p btn--ancho", "Entrar"); b.type = "submit"; f.appendChild(b);
    var err = h("p", "err", msg || ""); f.appendChild(err);
    f.addEventListener("submit", function (e) {
      e.preventDefault(); if (!lC.i.value) { lC.i.focus(); return; }
      b.disabled = true; err.textContent = "";
      llamar("iniciarSesion", [lC.i.value, lN ? lN.i.value : "", disp, (navigator.platform || "") + " · admin"]).then(function (r) {
        S.sesion = r.sesion; pon(SS, "pg-sesion", r.sesion); if (r.nombre) { S.nombre = r.nombre; pon(LS, "pg-nombre", r.nombre); } if (r.disp) pon(LS, "pg-disp", r.disp);
        iniciar();
      }).catch(function (x) {
        b.disabled = false; err.textContent = String(x && x.message || x);
        if (/Escribe tu nombre/.test(err.textContent)) { pon(LS, "pg-disp", ""); pantallaAcceso(err.textContent); }
      });
    });
    c.appendChild(f); w.appendChild(c); app.appendChild(w);
    setTimeout(function () { (lN ? lN.i : lC.i).focus(); }, 30);
  }
  function campo(t, tipo, auto) { var w = h("label", "campo"); w.appendChild(h("span", null, t)); var i = h("input"); i.type = tipo; i.autocomplete = auto; w.appendChild(i); return { w: w, i: i }; }
  function salir(vencida) {
    if (!vencida && S.sesion) llamar("cerrarSesion", []).catch(function () {});
    S.sesion = ""; pon(SS, "pg-sesion", ""); pon(LS, "pga:inicio", ""); S.ini = null; S.ver = ""; S.gen++;
    try { Object.keys(SS).forEach(function (k) { if (k.indexOf("pga:") === 0) SS.removeItem(k); }); } catch (e) {}   // datos de caja, clientes y filtros de esta sesión
    pantallaAcceso(vencida ? "Tu sesión terminó. Vuelve a entrar." : "");
  }

  /* ---------- estructura ---------- */
  var cont = null, lat = null, barraM = null;
  function marco() {
    app.textContent = "";
    var m = h("div", "marco");
    lat = h("nav", "lat"); lat.setAttribute("aria-label", "Módulos");
    var mc = h("div", "lat__marca"); mc.appendChild(h("i", null, "PG")); mc.appendChild(h("span", null, "Pasta Gallo")); lat.appendChild(mc);
    cont = h("main", "cont");
    barraM = h("nav", "barra-m"); barraM.setAttribute("aria-label", "Navegación");
    m.appendChild(lat); m.appendChild(cont); app.appendChild(m); app.appendChild(barraM);
    pintarNav();
  }
  function pintarNav() {
    if (!lat || !barraM) return;
    lat.querySelectorAll(".lat__it").forEach(function (x) { x.remove(); });
    [{ id: "inicio", n: "Inicio", ic: "inicio" }].concat(MODS).forEach(function (M) {
      var b = h("button", "lat__it" + (S.vista === M.id ? " on" : "")); b.type = "button";
      b.appendChild(ico(M.ic)); b.appendChild(h("span", null, M.n));
      if (M.id === "operaciones" && S.ini && S.ini.activos && S.ini.activos.porAceptar > 0) b.appendChild(h("i", "pto"));
      b.addEventListener("click", function () { ir(M.id); });
      lat.appendChild(b);
    });
    var bs = h("button", "lat__it"); bs.type = "button"; bs.style.marginTop = "auto"; bs.appendChild(ico("salir")); bs.appendChild(h("span", null, "Cerrar sesión"));
    bs.addEventListener("click", function () { salir(false); }); lat.appendChild(bs);
    barraM.textContent = "";
    [{ id: "inicio", n: "Inicio", ic: "inicio" }, modPorId("operaciones"), modPorId("caja"), modPorId("finanzas"), { id: "mas", n: "Más", ic: "lista" }].forEach(function (M) {
      var on = S.vista === M.id || (M.id === "mas" && S.vista === "mas");
      var b = h("button", on ? "on" : ""); b.type = "button"; b.appendChild(ico(M.ic)); b.appendChild(h("span", null, M.id === "operaciones" ? "Pedidos" : M.id === "finanzas" ? "Finanzas" : M.id === "caja" ? "Caja" : M.n));
      b.addEventListener("click", function () { ir(M.id); }); barraM.appendChild(b);
    });
  }
  function ir(v, sinHistorial, sub) {
    if (!cont) return;
    S.vista = v; S.sub = sub || ""; pintarNav();
    if (!sinHistorial) try { history.pushState({ v: v, s: S.sub }, "", v === "inicio" ? location.pathname : location.pathname + "?m=" + v + (S.sub ? "&s=" + S.sub : "")); } catch (e) {}
    pintar(); window.scrollTo(0, 0);
  }
  window.addEventListener("popstate", function (e) { var v = (e.state && e.state.v) || "inicio"; ir(v, true, e.state && e.state.s); });

  function pintar() {
    if (!cont) return;
    cont.textContent = "";
    if (S.vista === "inicio") pintarInicio();
    else if (S.vista === "mas") pintarMas();
    else pintarModulo(modPorId(S.vista));
  }

  /* ---------- abrir una sección del panel anterior ---------- */
  function abrirAnterior(d) {
    if (d.url) { window.open(d.url, "_blank", "noopener"); return; }
    pon(SS, "pg-ir", JSON.stringify({ v: d.v, a: d.a || "", x: d.x || null }));
    location.href = "/g#" + encodeURIComponent(K);
  }

  /* ---------- módulos ---------- */
  function pintarModulo(M) {
    if (!M) { ir("inicio"); return; }
    var sn = S.sub && subNat(M, S.sub), V = sn && (window.PGA_V || {})[S.sub];
    var vb = h("button", "volver"); vb.type = "button"; vb.appendChild(ico("izquierda")); vb.appendChild(h("span", null, sn ? M.n : "Inicio"));
    vb.addEventListener("click", function () { sn ? ir(M.id) : ir("inicio"); }); cont.appendChild(vb);
    S.gen++;
    if (sn && V) {
      var nat = M.subs.filter(function (x) { return x[2].nat; });
      if (nat.length > 1) {
        var tabs = h("nav", "pest"); tabs.setAttribute("aria-label", M.n);
        nat.forEach(function (x) { var b = h("button", x[2].nat === S.sub ? "on" : "", x[0]); b.type = "button"; if (x[2].nat === S.sub) b.setAttribute("aria-current", "page"); b.addEventListener("click", function () { if (x[2].nat !== S.sub) ir(M.id, false, x[2].nat); }); tabs.appendChild(b); });
        cont.appendChild(tabs);
      }
      var cab0 = h("header", "cab"); cab0.appendChild(h("h1", null, sn[0])); cont.appendChild(cab0);
      var zona = h("div", "vista"); cont.appendChild(zona);
      try { V(zona, cab0, CTX); } catch (e) { console.error(e); zona.appendChild(h("p", "vacio", "No se pudo mostrar esta sección.")); }
      return;
    }
    var cab = h("header", "cab"); cab.appendChild(h("h1", null, M.n)); cont.appendChild(cab);
    var grupoAct = null, g = null;
    M.subs.forEach(function (s) {
      if (!g || (M.grupos && s[3] !== grupoAct)) { if (M.grupos) { grupoAct = s[3]; cont.appendChild(h("h2", "sec-t", s[3])); } g = h("div", "subs"); cont.appendChild(g); }
      var b = h("button", "sub" + (s[2].nat ? " sub--nat" : "")); b.type = "button"; b.appendChild(ico(s[1])); b.appendChild(h("span", "sub__n", s[0]));
      var ir_ = ico(s[2].nat ? "derecha" : "externo"); ir_.classList.add("ir"); b.appendChild(ir_);
      if (!s[2].nat) b.title = "Abre la sección del panel completo";
      b.addEventListener("click", function () { if (s[2].nat) ir(M.id, false, s[2].nat); else abrirAnterior(s[2]); });
      g.appendChild(b);
    });
  }
  function pintarMas() {
    var cab = h("header", "cab"); cab.appendChild(h("h1", null, "Módulos")); cont.appendChild(cab);
    cont.appendChild(rejillaModulos());
    var bs = h("button", "btn"); bs.type = "button"; bs.style.marginTop = "24px"; bs.appendChild(ico("salir")); bs.appendChild(h("span", null, "Cerrar sesión"));
    bs.addEventListener("click", function () { salir(false); }); cont.appendChild(bs);
  }
  function rejillaModulos() {
    var g = h("div", "mods");
    MODS.forEach(function (M) {
      var b = h("button", "mod"); b.type = "button";
      var i = h("span", "mod__i"); i.appendChild(ico(M.ic)); b.appendChild(i); b.appendChild(h("span", "mod__n", M.n));
      b.addEventListener("click", function () { ir(M.id); }); g.appendChild(b);
    });
    return g;
  }

  /* ---------- inicio ---------- */
  function saludo() { var x = horaLima(); return x >= 5 && x < 12 ? "Buenos días" : x >= 12 && x < 19 ? "Buenas tardes" : "Buenas noches"; }
  function finDelDia(I) { var x = horaLima(I && I.ahora); return x >= 22 || x < 5; }

  function pintarInicio() {
    var I = S.ini;
    var cab = h("header", "cab"), t = h("div");
    var nom = (I && I.nombre) || String(S.nombre || "").split(" ")[0];
    t.appendChild(h("h1", null, saludo() + (nom ? ", " + nom : "")));
    var sub = h("p", "cab__sub act"); sub.id = "actTxt"; t.appendChild(sub); actTxt(sub);
    cab.appendChild(t); cab.appendChild(botonEstado(I)); cont.appendChild(cab);

    if (I && finDelDia(I)) cont.appendChild(tarjetaCierre(I));

    var k = h("section", "kpis"); k.setAttribute("aria-label", "Indicadores de hoy");
    var v = I && I.ventas;
    k.appendChild(kpi("Ventas de hoy", v ? soles(v.total) : null, v && v.porCanal ? canalTxt(v.porCanal) : ""));
    k.appendChild(kpi("Pedidos", v ? entero(v.pedidos) : null, I && I.activos ? I.activos.total + " en curso" : ""));
    k.appendChild(kpi("Ticket promedio", v ? soles(v.ticket) : null, ""));
    k.appendChild(kpi("Efectivo en caja", I && I.caja ? soles(I.caja.efectivo) : null, I && I.caja ? (I.caja.abierta ? "Caja en curso" : "Día cerrado") : ""));
    cont.appendChild(k);

    var r = h("section", "rejilla");
    r.appendChild(tarjetaActivos(I));
    r.appendChild(tarjetaLista("Programados para hoy", I && I.programadosHoy, function (p) {
      return [p.hora || "", (p.cliente || "Cliente") + " · " + canalNombre(p.canal), soles(p.total)];
    }, "Sin pedidos programados", function () { ir("operaciones", false, "pedidos"); }));
    r.appendChild(tarjetaAlertas(I));
    r.appendChild(tarjetaLista("Mesas que piden atención", I && I.mesasAtencion, function (m) {
      return [m.desde ? hhmm(m.desde) : "", "Mesa " + m.mesa + (m.motivo ? " · " + m.motivo : ""), ""];
    }, "Ninguna mesa llamando", function () { abrirAnterior({ v: "pedidos", a: "salon" }); }));
    r.appendChild(tarjetaNum("Comprobantes por emitir", I ? I.comprobantesPendientes : null, "recibo", function () { ir("caja", false, "comprobantes"); }));
    r.appendChild(tarjetaLista("Insumos por reponer", I && I.reponer, function (x) {
      return ["", x.nombre, (x.stock == null ? "—" : x.stock) + (x.unidad ? " " + x.unidad : "")];
    }, "Todo con stock", function () { abrirAnterior({ v: "inventario", x: { tab: "Insumos" } }); }));
    cont.appendChild(r);

    if (I && !finDelDia(I)) cont.appendChild(tarjetaCierre(I));

    cont.appendChild(h("h2", "sec-t", "Módulos"));
    cont.appendChild(rejillaModulos());
  }
  function canalTxt(pc) {
    var p = [["Salón", pc.salon], ["Llevar", pc.llevar], ["Delivery", pc.delivery], ["Tienda", pc.tienda]].filter(function (x) { return x[1] > 0; });
    return p.map(function (x) { return x[0] + " " + soles(x[1]).replace("S/ ", ""); }).join(" · ");
  }
  function canalNombre(c) { return { mesa: "Salón", recojo: "Recojo", delivery: "Delivery", tienda: "Tienda", llevar: "Para llevar" }[c] || c || ""; }
  function actTxt(el) {
    if (S.error && !S.ini) { el.textContent = S.error; return; }
    if (!S.act) { el.textContent = S.ini ? "Actualizando…" : "Cargando…"; return; }
    el.textContent = "Actualizado " + hhmm(S.act);
  }
  function kpi(e, v, d) {
    var c = h("div", "kpi"); c.appendChild(h("div", "kpi__e", e));
    if (v == null) { var s = h("span", "sk sk--v"); c.appendChild(s); }
    else { c.appendChild(h("div", "kpi__v", v)); if (d) c.appendChild(h("div", "kpi__d", d)); }
    return c;
  }
  function tarjeta(titulo, n, onclick) {
    var c = h("article", "tarj"); var hd = h("div", "tarj__c"); hd.appendChild(h("h2", null, titulo));
    if (n != null) hd.appendChild(h("span", "tarj__n", String(n)));
    c.appendChild(hd);
    if (onclick) { c.style.cursor = "pointer"; c.tabIndex = 0; c.setAttribute("role", "button"); c.addEventListener("click", onclick); c.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onclick(); } }); }
    return c;
  }
  function esqueleto(c, n) { for (var i = 0; i < (n || 3); i++) { var s = h("span", "sk sk--l"); s.style.width = (90 - i * 15) + "%"; c.appendChild(s); } }
  function tarjetaLista(titulo, arr, fila, vacio, onclick) {
    var c = tarjeta(titulo, arr && arr.length ? arr.length : null, onclick);
    if (!arr) { esqueleto(c); return c; }
    if (!arr.length) { c.appendChild(h("p", "vacio", vacio)); return c; }
    var ul = h("ul", "lista");
    arr.slice(0, 6).forEach(function (x) { var f = fila(x), li = h("li"); if (f[0]) li.appendChild(h("span", "h", f[0])); li.appendChild(h("span", "t", f[1])); if (f[2]) li.appendChild(h("span", "m", f[2])); ul.appendChild(li); });
    c.appendChild(ul); return c;
  }
  function tarjetaNum(titulo, n, ic, onclick) {
    var c = tarjeta(titulo, null, onclick);
    if (n == null) { var s = h("span", "sk sk--v"); c.appendChild(s); return c; }
    c.appendChild(h("div", "kpi__v", String(n)));
    c.appendChild(h("div", "kpi__d", n ? "Pendientes" : "Al día"));
    return c;
  }
  function tarjetaActivos(I) {
    var a = I && I.activos;
    var c = tarjeta("Pedidos en curso", a ? a.total : null, function () { ir("operaciones", false, "pedidos"); });
    if (!a) { esqueleto(c, 2); return c; }
    if (a.porAceptar > 0) c.classList.add("tarj--alerta");
    var ch = h("div", "chips");
    [["Por aceptar", a.porAceptar], ["En cocina", a.enCocina], ["Listos", a.listos], ["En camino", a.enCamino]].forEach(function (x) {
      var s = h("span", "chip"); s.appendChild(document.createTextNode(x[0] + " ")); s.appendChild(h("b", null, String(x[1] == null ? "—" : x[1]))); ch.appendChild(s);
    });
    c.appendChild(ch); return c;
  }
  function tarjetaAlertas(I) {
    var al = I && I.alertas;
    var c = tarjeta("Alertas", al && al.length ? al.length : null);
    if (!al) { esqueleto(c, 2); return c; }
    if (!al.length) { c.appendChild(h("p", "vacio", "Sin alertas")); return c; }
    al.slice(0, 5).forEach(function (x) { var d = h("div", "alerta" + (x.nivel === "alta" ? " alerta--alta" : "")); d.appendChild(ico("alerta")); d.appendChild(h("span", null, x.texto)); c.appendChild(d); });
    return c;
  }
  function tarjetaCierre(I) {
    var ci = I && I.cierre || {};
    var c = h("section", "tarj tarj--prio" + (finDelDia(I) ? "" : ""));
    c.style.marginBottom = "12px";
    var hd = h("div", "tarj__c"); hd.appendChild(h("h2", null, "Cierre del día")); c.appendChild(hd);
    var g = h("div", "cierre");
    g.appendChild(kpi("Propinas por entregar", I ? soles(ci.propinasPorEntregar) : null, ""));
    g.appendChild(kpi("Por pagar a repartidores", I ? soles(ci.repartoPorPagar) : null, ""));
    g.appendChild(kpi("Cobros pendientes", I ? entero(ci.cobrosPendientes) : null, ""));
    var b = h("button", "btn btn--p"); b.type = "button"; b.appendChild(ico("luna")); b.appendChild(h("span", null, "Hacer el cierre"));
    b.addEventListener("click", function () { abrirAnterior({ v: "cierre" }); });
    var bv = h("button", "btn"); bv.type = "button"; bv.appendChild(h("span", null, "Ver caja del día"));
    bv.addEventListener("click", function () { ir("caja", false, "caja"); });
    var acc = h("div", "cierre__acc"); acc.appendChild(b); acc.appendChild(bv);
    g.appendChild(acc); c.appendChild(g);
    g.querySelectorAll(".kpi").forEach(function (k) { k.style.border = "0"; k.style.boxShadow = "none"; k.style.padding = "0"; k.style.minHeight = "0"; });
    var pp = (ci.propinasPorPersona || []).filter(function (x) { return x.pendiente > 0; });
    if (pp.length) {
      var ul = h("ul", "lista lista--prop"); pp.slice(0, 5).forEach(function (x) { var li = h("li"); li.appendChild(h("span", "t", x.nombre)); li.appendChild(h("span", "m", soles(x.pendiente))); ul.appendChild(li); });
      c.appendChild(h("p", "nota", "Propinas electrónicas por entregar")); c.appendChild(ul);
    }
    return c;
  }

  /* estado del local: tocar para abrir/cerrar a mano */
  function botonEstado(I) {
    var L = I && I.local;
    var b = h("button", "estado" + (L ? (L.abierto ? " abierto" : " cerrado") : "")); b.type = "button";
    b.setAttribute("aria-haspopup", "menu");
    b.appendChild(h("i"));
    b.appendChild(h("span", null, L ? (L.abierto ? "Abierto" : "Cerrado") : "…"));
    if (L) b.appendChild(h("small", null, L.manual ? "manual" : (L.horarioHoy || "")));
    b.addEventListener("click", function (e) {
      e.stopPropagation(); if (!L) return;
      var viejo = document.querySelector(".menu"); if (viejo) { viejo.remove(); return; }
      var m = h("div", "menu"); m.setAttribute("role", "menu");
      [["abierto", "Abrir ahora"], ["cerrado", "Cerrar ahora"], ["auto", "Seguir el horario"]].forEach(function (o) {
        var x = h("button", (L.manual || "auto") === o[0] ? "on" : "", o[1]); x.type = "button"; x.setAttribute("role", "menuitem");
        x.addEventListener("click", function () {
          m.remove(); b.disabled = true;
          llamar("adminLocalEstado", [o[0]]).then(function (r) {
            if (S.ini && r && r.local) { S.ini.local = r.local; guardarIni(); }
            toast(o[0] === "auto" ? "Sigue el horario" : o[0] === "abierto" ? "Local abierto" : "Local cerrado");
            if (S.vista === "inicio") pintar(); sincronizar(true);
          }).catch(function (x) { b.disabled = false; toast(String(x.message || x)); });
        });
        m.appendChild(x);
      });
      var rc = b.getBoundingClientRect();
      m.style.top = (rc.bottom + window.scrollY + 6) + "px"; m.style.left = Math.max(12, Math.min(rc.left, window.innerWidth - 240)) + "px";
      document.body.appendChild(m);
      var cerrar = function () { m.remove(); document.removeEventListener("click", cerrar); document.removeEventListener("keydown", tecla); b.focus(); };
      var tecla = function (ev) { if (ev.key === "Escape") cerrar(); };
      setTimeout(function () { document.addEventListener("click", cerrar); document.addEventListener("keydown", tecla); var f0 = m.querySelector("button"); if (f0) f0.focus(); }, 0);
    });
    return b;
  }

  /* ---------- sincronización ---------- */
  function guardarIni() { try { SS.setItem("pga:inicio", JSON.stringify(S.ini)); } catch (e) {} }
  var sincT = null;
  function sincronizar(forzar) {
    if (S.cargando || !S.sesion) return;
    S.cargando = true;
    var ses = S.sesion;
    llamar("adminInicio", [{ version: forzar ? "" : S.ver }]).then(function (r) {
      S.cargando = false; if (ses !== S.sesion) return;   // se cerró la sesión mientras llegaba
      S.error = ""; S.act = Date.now();
      if (r && !r.sinCambios) { S.ini = r; S.ver = r.version || ""; guardarIni(); if (S.vista === "inicio") pintar(); pintarNav(); }
      else { var e = document.getElementById("actTxt"); if (e) actTxt(e); }
    }).catch(function (x) {
      S.cargando = false; S.error = String(x && x.message || x);
      var e = document.getElementById("actTxt"); if (e) e.textContent = S.ini ? "Sin conexión · mostrando lo último" : S.error;
    });
  }
  function programar() {
    clearInterval(sincT);
    sincT = setInterval(function () { if (!document.hidden) sincronizar(false); }, 30000);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && S.sesion) sincronizar(false); });

  /* contexto para las vistas nativas (admin-vistas.js) */
  var CTX = { h: h, ico: ico, soles: soles, entero: entero, hhmm: hhmm, llamar: llamar, toast: toast, abrirAnterior: abrirAnterior,
    ir: ir, sesion: function () { return S.sesion; }, vigente: function (tok) { return S.sesion === tok.ses && S.gen === tok.gen && cont && cont.isConnected && S.sub === tok.sub; },
    token: function () { return { ses: S.sesion, sub: S.sub, gen: S.gen }; }, inicio: function () { return S.ini; } };
  function iniciar() {
    marco();
    var m = new URLSearchParams(location.search).get("m");
    S.vista = m && (modPorId(m) || m === "mas") ? m : "inicio";
    var s0 = new URLSearchParams(location.search).get("s") || "";
    S.sub = s0 && subNat(modPorId(S.vista), s0) ? s0 : "";
    try { history.replaceState({ v: S.vista, s: S.sub }, "", location.pathname + location.search); } catch (e) {}
    pintarNav(); pintar();
    sincronizar(!S.ini); programar();
  }

  if (!API || !K) { app.textContent = ""; var c = h("main", "acceso"); c.appendChild(h("p", "vacio", "Página no encontrada.")); app.appendChild(c); return; }
  if (S.sesion) iniciar(); else pantallaAcceso("");
})();
