/* Panel de administración · Pasta Gallo (6-dic-2026, unificado 7-dic)
   Vive en /g#<código> (el enlace de siempre). Todo pasa dentro de este panel:
   - Vistas nativas (admin-vistas.js) y vistas del panel completo (panel-base, en un iframe persistente que nunca se recarga).
   - Paneles del equipo (mozo, local, cocina, tienda, repartidor) en iframes con un permiso temporal de administrador.
   - Lecturas al instante desde la copia local; escrituras idempotentes en una cola que se envía en segundo plano. */
(function () {
  "use strict";
  var API = ((window.CARTA || {}).pedidos || {}).api || "";
  var LS = window.localStorage, SS = window.sessionStorage;
  function lee(st, k) { try { return st.getItem(k) || ""; } catch (e) { return ""; } }
  function pon(st, k, v) { try { if (v == null || v === "") st.removeItem(k); else st.setItem(k, v); } catch (e) {} }

  /* ---------- llave privada ---------- */
  var K = "";
  function codigoAcceso(valor) {
    var codigo = valor.trim();
    if (/^[A-Za-z0-9_-]{45}$/.test(codigo)) return codigo;
    try {
      var url = new URL(codigo);
      if (!/^https?:$/.test(url.protocol) || !/^\/g(?:\.html|\/)?$/.test(url.pathname)) return "";
      codigo = decodeURIComponent(url.hash.slice(1));
      return /^[A-Za-z0-9_-]{45}$/.test(codigo) ? codigo : "";
    } catch (e) { return ""; }
  }
  function guardarAcceso(codigo) {
    K = codigo;
    pon(LS, "pg-adm-k", K);
    if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
  }
  /* 10-dic: dispositivo vinculado (token de 48 hex). Si existe, las llamadas usan el token y no la clave compartida. */
  function dispActual() { var d = lee(LS, "pg-disp"); return /^[a-f0-9]{48}$/.test(d) ? d : ""; }
  function accesoEmb() { return dispActual() ? "d:" + dispActual() : K; }
  var enlace = codigoAcceso(location.href);
  if (enlace) guardarAcceso(enlace);
  else K = codigoAcceso(lee(LS, "pg-adm-k"));

  var S = { gen: 0, sesion: lee(SS, "pg-sesion"), nombre: lee(LS, "pg-nombre"), vista: "inicio", ini: null, ver: "", act: 0, cargando: false, error: "" };
  function recuperarIni() {
    try {
      var enSesion = lee(SS, "pga:inicio");
      var copia = JSON.parse(enSesion || lee(LS, "pga:inicio") || "null");
      if (copia && copia.formato === 1) { S.ini = copia.datos; S.act = copia.ts; }
      else S.ini = copia;
      // La copia persistente trae solo indicadores. Pedir siempre el inicio completo.
      if (enSesion && S.ini) S.ver = S.ini.version || "";
    } catch (e) { S.ini = null; }
  }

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
    cerrar: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    pantallas: '<rect x="2" y="4" width="14" height="10" rx="2"/><path d="M6 18h6"/><path d="M9 14v4"/><rect x="17" y="8" width="5" height="12" rx="1.5"/>',
    nube: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18Z"/>',
    menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
    recargar: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>'
  };
  function ICO(n) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ico"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "1.75"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = IP[n] || ""; return s;
  }

  /* ---------- módulos ----------
     Cada subpanel: [nombre, ícono, destino, grupo]. destino:
       {nat:"id"}            vista propia (admin-vistas.js)
       {id:"x", v, a, x}     sección del panel completo, mostrada aquí dentro
       {panel:"rol", tab}    panel del local (en la pestaña tab) o pantalla de cocina, aquí dentro
       {url:"/"}             página pública (pestaña nueva) */
  var MODS = [
    { id: "operaciones", n: "Operaciones", ic: "pedidos", subs: [
      ["Todos", "lista", { panel: "local", tab: "todos" }], ["Recojo y delivery", "moto", { panel: "local", tab: "llevar" }],
      ["Salón", "mesa", { panel: "local", tab: "salon" }], ["Cobros", "recibo", { panel: "local", tab: "cobros" }],
      ["Tienda", "tienda", { panel: "local", tab: "tienda" }], ["Clientes", "persona", { panel: "local", tab: "clientes" }],
      ["Por cobrar", "recibo", { panel: "local", tab: "creditos" }], ["Gastos", "lista", { panel: "local", tab: "gastos" }], ["Stock", "almacen", { panel: "local", tab: "stock" }],
      ["Reservas", "calendario", { panel: "local", tab: "reservas" }],
      ["Pantalla de cocina", "pantallas", { panel: "cocina" }], ["Historial de pedidos", "lista", { nat: "pedidos" }],
      ["Delivery y zonas", "mapa", { id: "delivery", v: "delivery" }], ["Repartidores", "moto", { nat: "repartidores" }],
      ["Ajustes de cocina", "cocina", { id: "cocinaCfg", v: "cocina" }], ["Cierre", "luna", { panel: "local", tab: "cierre" }]] },
    { id: "caja", n: "Caja y cobros", ic: "caja", subs: [
      ["Caja del día", "caja", { nat: "caja" }], ["Historial de cuentas", "recibo", { nat: "cuentas" }], ["Comprobantes", "recibo", { nat: "comprobantes" }],
      ["Historial de gastos", "lista", { nat: "gastos" }], ["Propinas", "persona", { nat: "propinas" }], ["Pagos a repartidores", "moto", { nat: "pagosReparto" }],
      ["Hacer el cierre", "luna", { id: "cierre", v: "cierre", oculto: true }], ["Emitir comprobantes", "recibo", { id: "emitir", v: "comp", oculto: true }],
      ["Conciliación", "tabla", { id: "conciliacion", v: "caja", x: { tab: "Conciliación" } }], ["Historial de caja", "reloj", { id: "histCaja", v: "caja", x: { tab: "Historial" } }]] },
    { id: "reportes", n: "Resultados", ic: "finanzas", subs: [
      ["Resumen de ventas", "finanzas", { nat: "dashboard" }], ["Ganancias del mes", "tabla", { nat: "resultados" }], ["IGV del mes", "recibo", { nat: "igv" }]] },
    { id: "carta", n: "Carta y productos", ic: "carta", subs: [
      ["Catálogo", "carta", { nat: "catalogo" }], ["Armar promoción", "etiqueta", { nat: "promo" }],
      ["Opciones y adicionales", "lista", { id: "opciones", v: "opciones" }], ["Promociones y horarios", "calendario", { id: "promos", v: "promos" }],
      ["Catálogo de tienda", "tienda", { id: "tiendaCat", v: "tienda", x: { tab: "Catálogo" } }], ["Ver la carta", "web", { url: "/" }]] },
    { id: "almacen", n: "Almacén", ic: "almacen", subs: [
      ["Stock de productos", "almacen", { nat: "stock" }], ["Tienda y producción", "almacen", { nat: "tiendaProd" }], ["Insumos", "almacen", { id: "insumos", v: "inventario", x: { tab: "Insumos" } }], ["Kardex", "tabla", { id: "kardex", v: "inventario", x: { tab: "Movimientos" } }],
      ["Recetas", "lista", { id: "recetas", v: "inventario", x: { tab: "Recetas" } }], ["Compras", "recibo", { id: "compras", v: "inventario", x: { tab: "Compras" } }]] },
    { id: "marketing", n: "Clientes y marketing", ic: "marketing", subs: [
      ["Directorio de clientes", "persona", { nat: "clientes" }], ["Calendario", "calendario", { nat: "calendario" }], ["Cupones", "etiqueta", { nat: "cupones" }],
      ["Opiniones", "estrella", { id: "opiniones", v: "clientes", x: { tab: "Opiniones" } }], ["Fidelidad", "regalo", { id: "fidelidad", v: "clientes", x: { tab: "Fidelidad" } }]] },
    { id: "equipo", n: "Equipo", ic: "equipo", subs: [
      ["Personal y remuneraciones", "equipo", { nat: "remuneraciones" }], ["Personal", "equipo", { id: "personal", v: "personal", x: { sel: "#persVolverBtn" } }], ["Turnos", "calendario", { id: "turnos", v: "personal", x: { sel: '[data-s="turnos"]' } }],
      ["Rendimiento", "finanzas", { id: "rend", v: "personal", x: { sel: '[data-s="rend"]' } }], ["Historial de cambios", "reloj", { id: "histPers", v: "personal", x: { sel: '[data-s="hist"]' } }]] },
    { id: "config", n: "Configuración", ic: "config", grupos: true, subs: [
      ["Local y horarios", "reloj", { id: "comercio", v: "comercio" }, "Operación"], ["Mesas y QR", "mesa", { id: "mesas", v: "mesas" }, "Operación"],
      ["Reglas del salón", "lista", { id: "reglas", v: "personal", x: { sel: '[data-s="reglas"]' } }, "Operación"],
      ["Computadora e impresora", "impresora", { id: "impresora", v: "personal", x: { sel: '[data-s="local"]' } }, "Equipos"],
      ["Ajustes generales", "config", { id: "ajustes", v: "ajustes" }, "Sistema"], ["Telegram", "config", { nat: "telegram" }, "Sistema"], ["Datos (hojas)", "tabla", { id: "hojas", v: "hojas" }, "Sistema"]] }
  ];
  function visible(x) { return !x[2].oculto; }
  function modPorId(id) { return MODS.filter(function (m) { return m.id === id; })[0]; }
  function subId(x) { var d = x[2]; return d.nat || d.id || (d.panel ? "p-" + d.panel + (d.tab ? "-" + d.tab : "") : ""); }
  function subPorId(M, id) { return M && id ? M.subs.filter(function (x) { return subId(x) === id; })[0] : null; }
  function subNat(M, id) { var x = subPorId(M, id); return x && x[2].nat ? x : null; }
  /* destino {v,a,x} del panel completo → [módulo, sub] para que los atajos de las vistas abran su lugar en el menú */
  function ubicarLegado(d) {
    var r = null;
    MODS.forEach(function (M) { M.subs.forEach(function (x) { var t = x[2]; if (!r && t.v === d.v && (t.a || "") === (d.a || "") && JSON.stringify(t.x || null) === JSON.stringify(d.x || null)) r = [M.id, subId(x)]; }); });
    if (!r) MODS.forEach(function (M) { M.subs.forEach(function (x) { if (!r && x[2].v === d.v) r = [M.id, subId(x)]; }); });
    return r;
  }

  /* ---------- servidor ---------- */
  function llamar(fn, args) {
    var D = dispActual();
    if (!API || (!K && !D)) return Promise.reject(new Error("Este equipo no está vinculado."));
    var a = (args || []).slice(), ses = S.sesion; if (fn !== "iniciarSesion") a.unshift(ses);
    var cuerpo = { ext: "admin", fn: fn, args: a };
    if (D && !(fn === "iniciarSesion" && a.length > 1)) cuerpo.disp = D; else cuerpo.k = K;
    return fetch(API, { method: "POST", body: JSON.stringify(cuerpo) })
      .then(function (r) { return r.json(); }, function (e) { var x = new Error("Sin conexión."); x.red = true; throw x; })
      .then(function (r) {
        if (r && r.ok) return r.r;
        var m = (r && r.error) || "No se pudo completar.";
        if (/SESION_VENCIDA/.test(m)) { if (ses && ses === S.sesion) salir(true); throw new Error("Tu sesión terminó."); }
        if (cuerpo.disp && /^No encontrado/.test(m) && fn !== "iniciarSesion") { pon(LS, "pg-disp", ""); S.sesion = ""; pon(SS, "pg-sesion", ""); pantallaAcceso("Este equipo fue desvinculado."); throw new Error("Este equipo fue desvinculado."); }
        throw new Error(m);
      });
  }

  /* ---------- acceso ---------- */
  function pantallaAcceso(msg) {
    app.textContent = "";
    var w = h("main", "acceso"), c = h("div", "acceso__c");
    c.appendChild(h("div", "acceso__logo", "PG"));
    c.appendChild(h("h1", null, "Pasta Gallo"));
    var f = h("form"); f.noValidate = true;
    var disp = dispActual(), err = h("p", "err", msg || ""); err.setAttribute("role", "alert");
    /* Sin token ni enlace: vincular este dispositivo con el código que se genera en un equipo ya vinculado. */
    if (!disp && !K) {
      c.appendChild(h("p", "acceso__sub", "Vincular este dispositivo"));
      var lCod = campo("Código de vinculación", "text", "one-time-code"); lCod.i.maxLength = 12; lCod.i.autocapitalize = "characters"; lCod.i.spellcheck = false; lCod.i.classList.add("acceso__codigo"); f.appendChild(lCod.w);
      var lEq = campo("Nombre de este equipo", "text", "off"); lEq.i.maxLength = 60; lEq.i.placeholder = "Celular de Piero"; f.appendChild(lEq.w);
      var bV = h("button", "btn btn--p btn--ancho", "Vincular"); bV.type = "submit"; f.appendChild(bV); f.appendChild(err);
      f.appendChild(h("p", "acceso__ayuda", "El código se genera en Administración › Vincular otro dispositivo, desde un equipo ya vinculado. Vence en 10 minutos."));
      var enl = h("button", "btn btn--ancho acceso__cambiar", "Tengo el enlace de acceso"); enl.type = "button";
      enl.onclick = function () { pantallaEnlace(""); }; f.appendChild(enl);
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var cod = String(lCod.i.value || "").trim().toUpperCase().replace(/[^0-9A-Z]/g, "");
        if (cod.length !== 8) { err.textContent = "El código tiene 8 caracteres."; lCod.i.focus(); return; }
        var eq = String(lEq.i.value || "").trim() || ((navigator.platform || "Equipo") + " · admin");
        bV.disabled = true; PG_SPINNER(bV, "Vinculando"); err.textContent = "";
        fetch(API, { method: "POST", body: JSON.stringify({ ext: "vinculoCanjear", codigo: cod, equipo: eq }) }).then(function (r) { return r.json(); }).then(function (r) {
          if (r && r.ok && r.disp) { pon(LS, "pg-disp", r.disp); S.sesion = ""; pon(SS, "pg-sesion", ""); pantallaAcceso(""); return; }
          var m = r && r.error;
          throw new Error(m === "VINCULO_LIMITE" ? "Demasiados intentos. Genera un código nuevo." : m === "EQUIPO_REQUERIDO" ? "Escribe el nombre del equipo." : "Código inválido o vencido.");
        }).catch(function (x) { bV.disabled = false; bV.textContent = "Vincular"; err.textContent = x && x.red !== undefined ? "Sin conexión." : String(x && x.message || "Sin conexión."); });
      });
      c.appendChild(f); w.appendChild(c); app.appendChild(w);
      setTimeout(function () { lCod.i.focus(); }, 30);
      return;
    }
    var lN = null;
    if (K && !disp) { lN = campo("Tu nombre", "text", "name"); f.appendChild(lN.w); }
    var lC = campo("Contraseña", "password", "current-password");
    lC.i.spellcheck = false; lC.i.autocapitalize = "none"; f.appendChild(lC.w);
    var b = h("button", "btn btn--p btn--ancho", "Entrar"); b.type = "submit"; f.appendChild(b);
    f.appendChild(err);
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!lC.i.value) { lC.i.focus(); return; }
      b.disabled = true; PG_SPINNER(b, "Ingresando"); err.textContent = "";
      var args = disp ? [lC.i.value] : [lC.i.value, lN ? lN.i.value : "", "", (navigator.platform || "") + " · admin"];
      llamar("iniciarSesion", args).then(function (r) {
        S.sesion = r.sesion; pon(SS, "pg-sesion", r.sesion); if (r.nombre) { S.nombre = r.nombre; pon(LS, "pg-nombre", r.nombre); } if (r.disp) pon(LS, "pg-disp", r.disp);
        iniciar();
      }).catch(function (x) {
        b.disabled = false; b.textContent = "Entrar"; err.textContent = String(x && x.message || x);
        if (disp && /No encontrado/.test(err.textContent)) { pon(LS, "pg-disp", ""); pantallaAcceso(K ? "Este equipo fue desvinculado. Entra con tu nombre y contraseña." : "Este equipo fue desvinculado. Vincúlalo de nuevo."); return; }
        if (/Escribe tu nombre/.test(err.textContent)) { pon(LS, "pg-disp", ""); pantallaAcceso(err.textContent); }
      });
    });
    c.appendChild(f); w.appendChild(c); app.appendChild(w);
    setTimeout(function () { (lN ? lN.i : lC.i).focus(); }, 30);
  }
  /* Arranque con el enlace privado (solo para el primer equipo o si se pierden todos los vinculados). */
  function pantallaEnlace(msg) {
    app.textContent = "";
    var w = h("main", "acceso"), c = h("div", "acceso__c");
    c.appendChild(h("div", "acceso__logo", "PG")); c.appendChild(h("h1", null, "Pasta Gallo"));
    var f = h("form"); f.noValidate = true;
    var lC = campo("Enlace o código de acceso", "password", "off"); lC.i.spellcheck = false; lC.i.autocapitalize = "none"; f.appendChild(lC.w);
    var b = h("button", "btn btn--p btn--ancho", "Continuar"); b.type = "submit"; f.appendChild(b);
    var err = h("p", "err", msg || ""); err.setAttribute("role", "alert"); f.appendChild(err);
    var vol = h("button", "btn btn--ancho acceso__cambiar", "Volver"); vol.type = "button"; vol.onclick = function () { pantallaAcceso(""); }; f.appendChild(vol);
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var codigo = codigoAcceso(lC.i.value);
      if (!codigo) { err.textContent = "Enlace o código inválido."; lC.i.focus(); return; }
      guardarAcceso(codigo); S.sesion = ""; pon(SS, "pg-sesion", ""); pantallaAcceso("");
    });
    c.appendChild(f); w.appendChild(c); app.appendChild(w);
    setTimeout(function () { lC.i.focus(); }, 30);
  }
  /* Genera un código de un solo uso para vincular otro equipo (pide la contraseña). */
  function vincularOtro() {
    var fondo = h("div", "vent__fondo"), v = h("div", "vent vinc"); v.setAttribute("role", "dialog"); v.setAttribute("aria-label", "Vincular otro dispositivo");
    v.appendChild(h("h2", null, "Vincular otro dispositivo"));
    var cuerpo = h("div", "vinc__c"); v.appendChild(cuerpo);
    function cerrar() { clearInterval(v._t); fondo.remove(); }
    fondo.addEventListener("click", function (e) { if (e.target === fondo) cerrar(); });
    function pedir(msg) {
      cuerpo.textContent = "";
      var f = h("form"); f.noValidate = true;
      f.appendChild(h("p", "vinc__ayuda", "Confirma tu contraseña para generar un código de un solo uso. Vence en 10 minutos."));
      var lC = campo("Contraseña", "password", "current-password"); f.appendChild(lC.w);
      var err = h("p", "err", msg || ""); err.setAttribute("role", "alert");
      var b = h("button", "btn btn--p btn--ancho", "Generar código"); b.type = "submit"; f.appendChild(b); f.appendChild(err);
      var c2 = h("button", "btn btn--ancho acceso__cambiar", "Cancelar"); c2.type = "button"; c2.onclick = cerrar; f.appendChild(c2);
      f.addEventListener("submit", function (e) {
        e.preventDefault(); if (!lC.i.value) { lC.i.focus(); return; }
        b.disabled = true; PG_SPINNER(b, "Generando"); err.textContent = "";
        llamar("vinculoCrear", [lC.i.value]).then(mostrar).catch(function (x) {
          var m = String(x && x.message || x);
          if (/DISPOSITIVO_REQUERIDO/.test(m)) m = "Este equipo entró con el enlace. Cierra sesión y vuelve a entrar para vincularlo primero.";
          pedir(m);
        });
      });
      cuerpo.appendChild(f); setTimeout(function () { lC.i.focus(); }, 30);
    }
    function mostrar(r) {
      cuerpo.textContent = "";
      cuerpo.appendChild(h("p", "vinc__ayuda", "En el equipo nuevo abre pastagallo.pages.dev/g y escribe este código:"));
      cuerpo.appendChild(h("div", "vinc__codigo", String(r.codigo || "").replace(/(.{4})/, "$1 ")));
      var rel = h("p", "vinc__vence"); cuerpo.appendChild(rel);
      function tic() { var s = Math.max(0, Math.round((Number(r.vence) - Date.now()) / 1000)); rel.textContent = s ? "Vence en " + Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2) : "Venció. Genera otro."; if (!s) clearInterval(v._t); }
      tic(); v._t = setInterval(tic, 1000);
      var ok = h("button", "btn btn--p btn--ancho", "Listo"); ok.type = "button"; ok.onclick = cerrar; cuerpo.appendChild(ok);
    }
    pedir("");
    fondo.appendChild(v); document.body.appendChild(fondo);
  }
  function campo(t, tipo, auto) { var w = h("label", "campo"); w.appendChild(h("span", null, t)); var i = h("input"); i.type = tipo; i.autocomplete = auto; w.appendChild(i); return { w: w, i: i }; }
  function salir(vencida) {
    if (!vencida && S.sesion) llamar("cerrarSesion", []).catch(function () {});
    S.sesion = ""; pon(SS, "pg-sesion", ""); pon(LS, "pga:inicio", ""); S.ini = null; S.ver = ""; S.act = 0; S.error = ""; S.cargando = false; S.gen++;
    pon(LS, "pga:adminCatalogo:[]", "");
    cerrarEmbebidos(); COLA = []; colaCb = {}; colaFallos = 0; colaEnVuelo = false; clearTimeout(colaT); guardarCola();
    document.body.classList.remove("modo-emb", "modo-equipo", "lat-abierta");
    document.querySelectorAll(".pal,.vent__fondo,.menu,.toast").forEach(function (n) { n.remove(); });
    [SS, LS].forEach(function (st) {
      try { Object.keys(st).forEach(function (k) { if (k.indexOf("pgc:") === 0) st.removeItem(k); }); } catch (e) {}
    });
    try { Object.keys(SS).forEach(function (k) { if (k.indexOf("pga:") === 0) SS.removeItem(k); }); } catch (e) {}   // datos de caja, clientes y filtros de esta sesión
    pantallaAcceso(vencida ? "Tu sesión terminó. Vuelve a entrar." : "");
  }

  /* ---------- estructura ----------
     marco = barra lateral + columna derecha (barra superior, contenido nativo y zona embebida).
     La zona embebida nunca se quita del DOM: así sus iframes no se recargan al cambiar de sección. */
  var cont = null, lat = null, barraM = null, sup = null, emb = null, sinc = null;
  function marco() {
    app.textContent = "";
    var m = h("div", "marco");
    lat = h("nav", "lat"); lat.setAttribute("aria-label", "Módulos");
    var der = h("div", "der");
    sup = h("header", "sup");
    var bmenu = h("button", "sup__menu"); bmenu.type = "button"; bmenu.setAttribute("aria-label", "Menú"); bmenu.appendChild(ico("menu"));
    bmenu.addEventListener("click", function () { abrirLat(!document.body.classList.contains("lat-abierta")); });
    var bus = h("button", "sup__bus"); bus.type = "button"; bus.appendChild(ico("buscar")); bus.appendChild(h("span", null, "Buscar en el panel")); bus.appendChild(h("kbd", null, /Mac/.test(navigator.platform) ? "⌘K" : "Ctrl K"));
    bus.addEventListener("click", paleta);
    sinc = h("span", "sinc"); sinc.setAttribute("role", "status");
    sup.appendChild(bmenu); sup.appendChild(bus); sup.appendChild(sinc);
    cont = h("main", "cont");
    emb = h("div", "emb"); emb.hidden = true;
    der.appendChild(sup); der.appendChild(cont); der.appendChild(emb);
    barraM = h("nav", "barra-m"); barraM.setAttribute("aria-label", "Navegación");
    var velo = h("div", "velo"); velo.addEventListener("click", function () { abrirLat(false); });
    m.appendChild(lat); m.appendChild(der); app.appendChild(m); app.appendChild(velo); app.appendChild(barraM);
    pintarNav(); pintarSinc(); abrirLat(false);
  }
  var movil = window.matchMedia("(max-width:820px)");
  function abrirLat(si) {
    document.body.classList.toggle("lat-abierta", !!si);
    if (lat) { lat.inert = movil.matches && !si; if (si) { var f = lat.querySelector(".lat__it.on") || lat.querySelector("button"); if (f) f.focus(); } }
  }
  if (movil.addEventListener) movil.addEventListener("change", function () { abrirLat(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("lat-abierta")) abrirLat(false); });
  function pintarNav() {
    if (!lat || !barraM) return;
    lat.textContent = "";
    var mc = h("div", "lat__marca"); mc.appendChild(h("i", null, "PG")); var mt = h("div"); mt.appendChild(h("b", null, "Pasta Gallo")); mt.appendChild(h("small", null, "Administración")); mc.appendChild(mt); lat.appendChild(mc);
    [{ id: "inicio", n: "Inicio", ic: "inicio", subs: [] }].concat(MODS).forEach(function (M) {
      var on = S.vista === M.id;
      var b = h("button", "lat__it" + (on ? " on" : "")); b.type = "button";
      b.appendChild(ico(M.ic)); b.appendChild(h("span", null, M.n));
      if (M.id === "operaciones" && S.ini && S.ini.activos && S.ini.activos.porAceptar > 0) b.appendChild(h("i", "pto"));
      if (on) b.setAttribute("aria-current", "page");
      b.addEventListener("click", function () { ir(M.id); });
      lat.appendChild(b);
      if (on && M.subs.length) {
        var ul = h("div", "lat__subs");
        M.subs.filter(visible).forEach(function (x) {
          var id = subId(x), sb = h("button", "lat__sub" + (S.sub === id ? " on" : ""), x[0]); sb.type = "button";
          sb.addEventListener("click", function () { abrirSub(M, x); });
          ul.appendChild(sb);
        });
        lat.appendChild(ul);
      }
    });
    var pie = h("div", "lat__pie");
    var who = h("div", "lat__yo"); who.appendChild(h("span", "av", String(S.nombre || "A").charAt(0).toUpperCase())); who.appendChild(h("span", null, String(S.nombre || "Administración").split(" ")[0]));
    var bs = h("button", "lat__salir"); bs.type = "button"; bs.setAttribute("aria-label", "Cerrar sesión"); bs.title = "Cerrar sesión"; bs.appendChild(ico("salir"));
    bs.addEventListener("click", function () { salir(false); }); who.appendChild(bs);
    var bv = h("button", "lat__vinc"); bv.type = "button"; bv.appendChild(h("span", null, "Vincular otro dispositivo")); bv.addEventListener("click", vincularOtro);
    pie.appendChild(bv); pie.appendChild(who); lat.appendChild(pie);
    barraM.textContent = "";
    [{ id: "inicio", n: "Inicio", ic: "inicio" }, { id: "operaciones", n: "Todos", s: "p-local-todos", ic: "pedidos" }, { id: "caja", n: "Caja", ic: "caja" }, { id: "operaciones", s: "p-local-salon", n: "Salón", ic: "mesa" }, { id: "mas", n: "Más", ic: "menu" }].forEach(function (M) {
      var on = (S.vista === M.id && (!M.s || S.sub === M.s)) ||
        (M.id === "mas" && !["inicio", "caja"].includes(S.vista) && !(S.vista === "operaciones" && ["p-local-todos", "p-local-salon"].includes(S.sub)));
      var b = h("button", on ? "on" : ""); b.type = "button"; b.appendChild(ico(M.ic)); b.appendChild(h("span", null, M.n));
      b.addEventListener("click", function () { if (M.id === "mas") abrirLat(true); else ir(M.id, false, M.s); }); barraM.appendChild(b);
    });
  }
  function urlDe(v, sub) { return location.pathname + (v === "inicio" ? "" : "?m=" + v + (sub ? "&s=" + encodeURIComponent(sub) : "")) + location.hash; }
  function ir(v, sinHistorial, sub) {
    if (!cont) return;
    abrirLat(false);
    S.vista = v; S.sub = sub || (v === "operaciones" ? "p-local-todos" : ""); pintarNav();
    if (!sinHistorial) try { history.pushState({ v: v, s: S.sub }, "", urlDe(v, S.sub)); } catch (e) {}
    pintar(); window.scrollTo(0, 0); cont.scrollTop = 0;
    animarVista();
  }
  /* Entrada suave de cada sección (10-dic): solo al navegar, no en los refrescos de datos. */
  function animarVista() {
    if (!cont || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    cont.classList.remove("vista-entra"); void cont.offsetWidth; cont.classList.add("vista-entra");
    clearTimeout(animarVista.t); animarVista.t = setTimeout(function () { cont.classList.remove("vista-entra"); }, 700);
  }
  window.addEventListener("popstate", function (e) { var v = (e.state && e.state.v) || "inicio"; ir(v, true, e.state && e.state.s); });
  function abrirSub(M, x) {
    var d = x[2];
    if (d.url) { window.open(d.url, "_blank", "noopener"); return; }
    ir(M.id, false, subId(x));
  }

  function pintar() {
    if (!cont) return;
    cont.textContent = ""; S.gen++;
    var M = modPorId(S.vista), x = M && subPorId(M, S.sub);
    if (M && S.sub === "detalle" && S.legExtra) x = ["Detalle", "lista", S.legExtra];
    var embebido = !!(x && (x[2].v || x[2].panel));
    document.body.classList.toggle("modo-emb", embebido);
    document.body.classList.toggle("modo-equipo", !!(x && x[2].panel));
    if (!embebido) mostrarEmb(null);
    if (S.vista === "inicio" || !M) { pintarInicio(); return; }
    pintarModulo(M, x);
  }

  /* ---------- zona embebida: panel completo y paneles del equipo ---------- */
  var EMB = { base: null, baseListo: false, baseCola: null, paneles: {} };
  function iframe(src, titulo) {
    var f = h("iframe", "emb__f"); f.title = titulo; f.src = src; f.setAttribute("allow", "clipboard-write; geolocation"); f.hidden = true; emb.appendChild(f); return f;
  }
  function cargando(f) { f._carga = emb.appendChild(PG_SPINNER(h("div", "emb__carga pg-espera-inicial"))); }
  function listo(f) { if (f && f._carga) { f._carga.remove(); f._carga = null; } }
  function mostrarEmb(f) {
    emb.hidden = !f;
    Array.prototype.forEach.call(emb.children, function (n) { if (n.tagName === "IFRAME") n.hidden = n !== f; else n.hidden = !f || !f._carga || n !== f._carga; });
  }
  /* abre una sección del panel completo dentro de este panel */
  function abrirLegado(d) {
    var dest = { v: d.v, a: d.a || "", x: d.x || null };
    if (!EMB.base) {
      pon(SS, "pg-ir", JSON.stringify(dest));
      EMB.base = iframe("/panel-base?embed=1#" + encodeURIComponent(accesoEmb()), "Panel completo");
      cargando(EMB.base);
      var esta = EMB.base;
      setTimeout(function () {
        if (EMB.base !== esta || EMB.baseListo || !esta._carga) return;
        esta._carga.classList.remove("pg-espera-inicial"); esta._carga.textContent = ""; esta._carga.appendChild(h("p", "vacio", "Está tardando más de lo normal."));
        var b = h("button", "btn", "Reintentar"); b.type = "button"; esta._carga.appendChild(b);
        b.addEventListener("click", function () { var dest = EMB.baseCola || dest0; if (esta._carga) esta._carga.remove(); esta.remove(); EMB.base = null; EMB.baseListo = false; EMB.baseCola = null; abrirLegado(dest); });
      }, 25000);
      var dest0 = dest;
    } else if (EMB.baseListo) enviarA(EMB.base, { tipo: "pg-ir", v: dest.v, a: dest.a, x: dest.x });
    else EMB.baseCola = dest;
    mostrarEmb(EMB.base);
  }
  /* precarga silenciosa del panel completo, así la primera sección abre al instante */
  function precargarBase() {
    if (EMB.base || !S.sesion) return;
    pon(SS, "pg-ir", "");
    EMB.base = iframe("/panel-base?embed=1#" + encodeURIComponent(accesoEmb()), "Panel completo");
    cargando(EMB.base);
  }
  function enviarA(f, msg) { try { f.contentWindow.postMessage(msg, location.origin); } catch (e) {} }
  function abrirPanel(rol, nombre, tab) {
    var P = EMB.paneles[rol];
    if (P && tab && P.tab !== tab) { P.tab = tab; if (P.listo) enviarA(P.f, { tipo: "pg-tab", tab: tab }); }
    if (!P) {
      P = EMB.paneles[rol] = { f: iframe("/panel-equipo?embed=1&rol=" + encodeURIComponent(rol) + (tab ? "&tab=" + encodeURIComponent(tab) : ""), nombre), cred: null, listo: false, tab: tab || "" };
      cargando(P.f);
      P.f.addEventListener("load", function () { entregar(P, rol); });
      setTimeout(function () {
        if (EMB.paneles[rol] === P && !P.listo && P.f._carga && P.f._carga.classList.contains("pg-espera-inicial")) {
          errorPanel(P, "No se pudo abrir el panel.");
        }
      }, 25000);
      llamar("adminPanelToken", [rol]).then(function (r) { P.cred = r; entregar(P, rol); })
        .catch(function (e) { errorPanel(P, String(e.message || e)); });
    }
    mostrarEmb(P.f);
  }
  function entregar(P, rol) { if (P.cred && P.f.contentWindow) enviarA(P.f, { tipo: "pg-equipo", rol: rol, token: P.cred.token, mozo: P.cred.mozo }); }
  function errorPanel(P, m) {
    if (!P.f._carga) { var c = h("div", "emb__carga"); emb.appendChild(c); P.f._carga = c; if (!P.f.hidden) mostrarEmb(P.f); }
    if (P.f._carga) { P.f._carga.classList.remove("pg-espera-inicial"); P.f._carga.textContent = ""; P.f._carga.appendChild(h("p", "vacio", m)); var b = h("button", "btn", "Reintentar"); b.type = "button"; P.f._carga.appendChild(b);
      b.addEventListener("click", function () { var rol = Object.keys(EMB.paneles).filter(function (k) { return EMB.paneles[k] === P; })[0]; P.f.remove(); if (P.f._carga) P.f._carga.remove(); delete EMB.paneles[rol]; pintar(); }); }
  }
  function cerrarEmbebidos() {
    if (emb) emb.textContent = "";
    EMB = { base: null, baseListo: false, baseCola: null, paneles: {} };
  }
  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin || !e.data || typeof e.data !== "object") return;
    var d = e.data, deBase = EMB.base && e.source === EMB.base.contentWindow;
    var P = null; Object.keys(EMB.paneles).forEach(function (k) { if (EMB.paneles[k].f.contentWindow === e.source) P = EMB.paneles[k]; });
    if (!deBase && !P) return;
    if (d.tipo === "pg-listo" && deBase) {
      EMB.baseListo = true; listo(EMB.base);
      if (EMB.baseCola) { var c = EMB.baseCola; EMB.baseCola = null; enviarA(EMB.base, { tipo: "pg-ir", v: c.v, a: c.a, x: c.x }); }
      if (!emb.hidden && !EMB.base.hidden) mostrarEmb(EMB.base);
    } else if (d.tipo === "pg-sesion-vencida") salir(true);
    else if (d.tipo === "pg-escritura") { olvidarTodo(); sincronizar(true); }
    else if (d.tipo === "pg-equipo-listo" && P) { P.listo = true; listo(P.f); if (P.tab) enviarA(P.f, { tipo: "pg-tab", tab: P.tab }); if (!emb.hidden && !P.f.hidden) mostrarEmb(P.f); }
    else if (d.tipo === "pg-tab-local" && P && P === EMB.paneles.local && !P.f.hidden) {
      var id = "p-local-" + d.tab;
      if (id !== S.sub && subPorId(modPorId("operaciones"), id)) {
        P.tab = d.tab;
        ir("operaciones", false, id);
      }
    }
    else if (d.tipo === "pg-equipo-error" && P) errorPanel(P, d.mensaje || "No se pudo abrir el panel.");
  });
  /* los atajos de las vistas («Hacer el cierre», «Emitir»…) llevan a su sección dentro de este panel */
  function abrirAnterior(d) {
    if (d.url) { window.open(d.url, "_blank", "noopener"); return; }
    if (d.v === "pedidos" && d.a === "salon") { ir("operaciones", false, "p-local-salon"); return; }
    if (d.v === "cierre" || d.v === "comp") {
      ir("operaciones", false, d.v === "cierre" ? "p-local-cierre" : "p-local-cobros"); return;
    }
    var u = ubicarLegado(d);
    S.legExtra = d;
    if (u) { ir(u[0], false, u[1]); return; }
    ir(S.vista === "inicio" ? "caja" : S.vista, false, "detalle");
  }

  /* ---------- módulos ---------- */
  function pintarModulo(M, x) {
    var cab = h("header", "cab");
    var t = h("div"); t.appendChild(h("p", "cab__mod", M.n)); t.appendChild(h("h1", null, x ? x[0] : M.n)); cab.appendChild(t);
    t.after = function (n) { t.appendChild(n); };   // las vistas ponen «Actualizado…» junto al título
    if (x) {
      var tabs = h("nav", "pest"); tabs.setAttribute("aria-label", M.n);
      M.subs.filter(function (y) { return visible(y) && !y[2].url; }).forEach(function (y) {
        var id = subId(y), b = h("button", id === S.sub ? "on" : "", y[0]); b.type = "button";
        if (id === S.sub) b.setAttribute("aria-current", "page");
        b.addEventListener("click", function () { if (id !== S.sub) abrirSub(M, y); }); tabs.appendChild(b);
      });
      cont.appendChild(cab); cont.appendChild(tabs);
      var actual = tabs.querySelector(".on");
      if (actual) tabs.scrollLeft = actual.offsetLeft - tabs.offsetLeft;
    } else cont.appendChild(cab);
    if (x && x[2].nat) {
      var V = (window.PGA_V || {})[x[2].nat], zona = h("div", "vista"); cont.appendChild(zona);
      try { V(zona, cab, CTX); } catch (e) { console.error(e); zona.appendChild(h("p", "vacio", "No se pudo mostrar esta sección.")); }
      return;
    }
    if (x && x[2].v) { var d = S.legExtra && S.legExtra.v === x[2].v ? S.legExtra : x[2]; S.legExtra = null; abrirLegado(d); return; }
    if (x && x[2].panel) { abrirPanel(x[2].panel, x[2].panel === "local" ? "Panel del local" : x[0], x[2].tab); return; }
    var grupoAct = null, g = null;
    M.subs.filter(visible).forEach(function (s) {
      if (!g || (M.grupos && s[3] !== grupoAct)) { if (M.grupos) { grupoAct = s[3]; cont.appendChild(h("h2", "sec-t", s[3])); } g = h("div", "subs"); cont.appendChild(g); }
      var b = h("button", "sub"); b.type = "button";
      var ic = h("span", "sub__i"); ic.appendChild(ico(s[1])); b.appendChild(ic); b.appendChild(h("span", "sub__n", s[0]));
      var ir_ = ico(s[2].url ? "externo" : "derecha"); ir_.classList.add("ir"); b.appendChild(ir_);
      b.addEventListener("click", function () { abrirSub(M, s); });
      g.appendChild(b);
    });
  }
  function rejillaModulos() {
    var g = h("div", "mods");
    MODS.forEach(function (M) {
      var b = h("button", "mod"); b.type = "button";
      var i = h("span", "mod__i"); i.appendChild(ico(M.ic)); b.appendChild(i);
      var tx = h("span", "mod__t"); tx.appendChild(h("span", "mod__n", M.n)); tx.appendChild(h("span", "mod__d", M.subs.slice(0, 3).map(function (x) { return x[0]; }).join(" · "))); b.appendChild(tx);
      b.addEventListener("click", function () { ir(M.id); }); g.appendChild(b);
    });
    return g;
  }

  /* ---------- buscador (⌘K): todo el panel a un toque ---------- */
  function norm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function paleta() {
    if (document.querySelector(".pal")) return;
    var todos = [{ n: "Inicio", d: "", ic: "inicio", f: function () { ir("inicio"); } }];
    MODS.forEach(function (M) {
      todos.push({ n: M.n, d: "Módulo", ic: M.ic, f: function () { ir(M.id); } });
      M.subs.filter(visible).forEach(function (x) { todos.push({ n: x[0], d: M.n, ic: x[1], f: function () { abrirSub(M, x); } }); });
    });
    var fondo = h("div", "pal"), caja = h("div", "pal__c"); caja.setAttribute("role", "dialog"); caja.setAttribute("aria-modal", "true"); caja.setAttribute("aria-label", "Buscar en el panel");
    var fila = h("div", "pal__in"); fila.appendChild(ico("buscar")); var inp = h("input"); inp.type = "search"; inp.placeholder = "Ir a… (caja, cierre, insumos, mozo)"; inp.setAttribute("aria-label", "Buscar"); fila.appendChild(inp); caja.appendChild(fila);
    var ul = h("div", "pal__l"); ul.setAttribute("role", "listbox"); caja.appendChild(ul); fondo.appendChild(caja); document.body.appendChild(fondo);
    var sel = 0, vis = [];
    function cerrar() { fondo.remove(); document.removeEventListener("keydown", tecla, true); }
    function pintarL() {
      var q = norm(inp.value).trim(); ul.textContent = "";
      vis = todos.filter(function (o) { return !q || norm(o.n + " " + o.d).indexOf(q) >= 0; }).slice(0, 12);
      if (sel >= vis.length) sel = 0;
      vis.forEach(function (o, i) {
        var b = h("button", "pal__it" + (i === sel ? " on" : "")); b.type = "button"; b.setAttribute("role", "option");
        b.appendChild(ico(o.ic)); b.appendChild(h("span", null, o.n)); if (o.d) b.appendChild(h("small", null, o.d));
        b.addEventListener("click", function () { cerrar(); o.f(); }); ul.appendChild(b);
      });
      if (!vis.length) ul.appendChild(h("p", "vacio", "Sin resultados"));
    }
    function tecla(e) {
      if (e.key === "Escape") { e.preventDefault(); cerrar(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(vis.length - 1, sel + 1); pintarL(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); pintarL(); }
      else if (e.key === "Enter" && vis[sel]) { e.preventDefault(); var o = vis[sel]; cerrar(); o.f(); }
    }
    fondo.addEventListener("click", function (e) { if (e.target === fondo) cerrar(); });
    inp.addEventListener("input", function () { sel = 0; pintarL(); });
    document.addEventListener("keydown", tecla, true);
    pintarL(); setTimeout(function () { inp.focus(); }, 0);
  }
  document.addEventListener("keydown", function (e) { if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K") && S.sesion && cont) { e.preventDefault(); paleta(); } });

  /* ---------- cola de escrituras en segundo plano ----------
     Solo para operaciones idempotentes (llevan solicitudId o id propio): se guardan en este equipo, se envían al momento
     y se reintentan si no hay conexión. La vista se actualiza sin esperar. */
  var COLA_K = "pga:cola", COLA = [];
  try { COLA = JSON.parse(lee(LS, COLA_K) || "[]") || []; } catch (e) { COLA = []; }
  var colaCb = {}, colaT = null, colaEnVuelo = false, colaFallos = 0;
  function quitarDeCola(id) { COLA = COLA.filter(function (x) { return x.id !== id; }); guardarCola(); }
  function guardarCola() { pon(LS, COLA_K, COLA.length ? JSON.stringify(COLA) : ""); pintarSinc(); }
  function enviar(fn, args, opts) {
    opts = opts || {};
    var it = { id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), fn: fn, args: args, t: Date.now(), ses: S.sesion, inv: opts.invalidar || [] };
    COLA.push(it); colaCb[it.id] = opts; guardarCola(); procesarCola();
    return it.id;
  }
  function procesarCola() {
    if (colaEnVuelo || !COLA.length || !S.sesion) return;
    var it = COLA[0];
    if (it.ses !== S.sesion || Date.now() - it.t > 20 * 60000) {
      quitarDeCola(it.id); var cb0 = colaCb[it.id]; delete colaCb[it.id];
      if (it.ses === S.sesion) { toast("No se pudo enviar un cambio. Revísalo y vuelve a intentarlo."); if (cb0 && cb0.alFallar) try { cb0.alFallar(new Error("vencido")); } catch (e) {} }
      procesarCola(); return;
    }
    colaEnVuelo = true; pintarSinc();
    var ses = S.sesion;
    llamar(it.fn, it.args).then(function (r) {
      if (ses !== S.sesion) return;
      if (it.fn === "adminLocalEstado" && (!r || !r.ok)) throw new Error(r && r.error || "No se pudo cambiar el estado.");
      colaEnVuelo = false; colaFallos = 0; quitarDeCola(it.id);
      (it.inv || []).forEach(function (f) { olvidar(f); });
      var cb = colaCb[it.id]; delete colaCb[it.id];
      if (cb && cb.alListo) try { cb.alListo(r); } catch (e) {}
      document.dispatchEvent(new CustomEvent("pga:guardado", { detail: { fn: it.fn } }));
      sincronizar(true); procesarCola();
    }).catch(function (e) {
      if (ses !== S.sesion) return;
      colaEnVuelo = false;
      if (e && e.red) { colaFallos++; pintarSinc(); clearTimeout(colaT); colaT = setTimeout(procesarCola, Math.min(60000, 2000 * Math.pow(2, colaFallos - 1)) + Math.random() * 800); return; }
      quitarDeCola(it.id);
      (it.inv || []).forEach(function (f) { olvidar(f); });
      var cb = colaCb[it.id]; delete colaCb[it.id];
      toast(String(e.message || e));
      if (cb && cb.alFallar) try { cb.alFallar(e); } catch (x) {}
      document.dispatchEvent(new CustomEvent("pga:guardado", { detail: { fn: it.fn, error: true } }));
      procesarCola();
    });
  }
  window.addEventListener("online", function () { colaFallos = 0; procesarCola(); });
  function pintarSinc() {
    if (!sinc) return;
    sinc.className = "sinc" + (COLA.length ? (colaFallos ? " sinc--mal" : " sinc--env") : "");
    sinc.textContent = ""; sinc.appendChild(ico("nube"));
    sinc.appendChild(h("span", null, COLA.length ? (colaFallos ? "Sin conexión · " + COLA.length + " por enviar" : "Guardando…") : "Al día"));
  }
  function olvidar(fn) {
    [SS, LS].forEach(function (st) {
      try { Object.keys(st).forEach(function (k) { if (k.indexOf("pga:" + fn + ":") === 0) st.removeItem(k); }); } catch (e) {}
    });
  }
  function olvidarTodo() {
    try { Object.keys(SS).forEach(function (k) {
      if (k.indexOf("pga:") === 0 && k.indexOf("pga:f:") !== 0 && k !== COLA_K) SS.removeItem(k);
    }); } catch (e) {}
    pon(LS, "pga:inicio", ""); olvidar("adminCatalogo");
  }

  /* ---------- precarga: cada vista propia se calcula en segundo plano tras entrar ---------- */
  function precargar() {
    var ids = ["pedidos", "caja", "cuentas", "comprobantes", "gastos", "propinas", "pagosReparto", "dashboard", "resultados", "catalogo", "repartidores", "clientes", "calendario", "cupones"];
    var V = window.PGA_V || {}, i = 0, gen = S.gen, ses = S.sesion, fin = false;
    setTimeout(function () { fin = true; }, 60000);
    var Cp = Object.assign({}, CTX, { toast: function () {}, ir: function () {}, abrirAnterior: function () {}, vigente: function () { return !fin && S.sesion === ses; }, token: function () { return {}; }, precarga: true });
    function sig() {
      if (i >= ids.length || S.sesion !== ses) return;
      var id = ids[i++]; if (!V[id]) { sig(); return; }
      var z = h("div"), c = h("header"); c.appendChild(h("h1"));
      try { V[id](z, c, Cp); } catch (e) {}
      setTimeout(sig, 700);
    }
    var arranque = function () { sig(); };
    if (window.requestIdleCallback) requestIdleCallback(arranque, { timeout: 2500 }); else setTimeout(arranque, 1200);
    void gen;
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
    if (!I && !S.error) { sub.classList.add("pg-espera-inicial"); return; }
    if (!I) {
      var retry = h("button", "btn", "Reintentar"); retry.type = "button";
      retry.onclick = function () { S.error = ""; pintar(); sincronizar(true); };
      cont.appendChild(retry);
    }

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
    if (!S.act) { PG_SPINNER(el); return; }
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
    var c = tarjeta("Pedidos en curso", a ? a.total : null, function () { ir("operaciones", false, "p-local-todos"); });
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
    var pendienteLocal = COLA.find(function (it) { return it.ses === S.sesion && it.fn === "adminLocalEstado"; });
    if (L && pendienteLocal) {
      var modo = pendienteLocal.args[0];
      L = Object.assign({}, L, { manual: modo === "auto" ? null : modo, abierto: modo === "auto" ? L.abierto : modo === "abierto" });
    }
    var b = h("button", "estado" + (L ? (L.abierto ? " abierto" : " cerrado") : "")); b.type = "button";
    b.setAttribute("aria-haspopup", "menu");
    b.appendChild(h("i"));
    b.appendChild(h("span", null, L ? (L.abierto ? "Abierto" : "Cerrado") : "…"));
    if (L) b.appendChild(h("small", null, pendienteLocal ? "Por sincronizar" : L.manual ? "manual" : (L.horarioHoy || "")));
    b.disabled = !!pendienteLocal;
    b.addEventListener("click", function (e) {
      e.stopPropagation(); if (!L) return;
      var viejo = document.querySelector(".menu"); if (viejo) { viejo.remove(); return; }
      var m = h("div", "menu"); m.setAttribute("role", "menu");
      [["abierto", "Abrir ahora"], ["cerrado", "Cerrar ahora"], ["auto", "Seguir el horario"]].forEach(function (o) {
        var x = h("button", (L.manual || "auto") === o[0] ? "on" : "", o[1]); x.type = "button"; x.setAttribute("role", "menuitem");
        x.addEventListener("click", function () {
          m.remove();
          enviar("adminLocalEstado", [o[0]], {
            alListo: function (r) {
              if (S.ini && r && r.local) { S.ini.local = r.local; guardarIni(); }
              if (S.vista === "inicio") pintar();
            },
            alFallar: function () { if (S.vista === "inicio") pintar(); }
          });
          if (S.vista === "inicio") pintar();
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
  function guardarIni() {
    var copia = { formato: 1, ts: S.act, datos: S.ini };
    pon(SS, "pga:inicio", JSON.stringify(copia));
    copia.datos = {
      version: S.ver, ventas: S.ini.ventas, caja: S.ini.caja,
      activos: S.ini.activos, comprobantesPendientes: S.ini.comprobantesPendientes,
      cierre: S.ini.cierre && {
        propinasPorEntregar: S.ini.cierre.propinasPorEntregar, repartoPorPagar: S.ini.cierre.repartoPorPagar,
        cobrosPendientes: S.ini.cierre.cobrosPendientes
      }
    };
    pon(LS, "pga:inicio", JSON.stringify(copia));
  }
  var sincT = null;
  function sincronizar(forzar) {
    if (S.cargando || !S.sesion) return;
    S.cargando = true;
    var ses = S.sesion;
    /* 10-dic: dos llamadas en paralelo. Lo esencial (local, caja, contadores) se pinta apenas llega; el detalle completa después. */
    function mezclar(r) {
      var base = S.ini || {}, cierre = Object.assign({}, base.cierre || {}, r.cierre || {});
      S.ini = Object.assign({}, base, r, { cierre: cierre });
    }
    llamar("adminInicioDetalle", [{ version: forzar ? "" : (S.verD || ""), forzar: !!forzar }]).then(function (r) {
      if (ses !== S.sesion || !r || r.sinCambios) return;
      S.verD = r.version || "";
      // del detalle solo se toma lo suyo: así no pisa ventas, caja ni contadores más recientes de la llamada esencial
      var propio = {}; ["programados", "programadosHoy", "mesasAtencion", "reponer", "alertas"].forEach(function (k) { if (r[k] !== undefined) propio[k] = r[k]; });
      var ci = r.cierre || {}; propio.cierre = { propinasPorEntregar: ci.propinasPorEntregar, repartoPorPagar: ci.repartoPorPagar };
      if (!S.ini) { mezclar(r); } else mezclar(propio);
      guardarIni(); if (S.vista === "inicio") pintar(); pintarNav();
    }).catch(function () {});
    llamar("adminInicio", [{ esencial: true, version: forzar ? "" : S.ver, forzar: !!forzar }]).then(function (r) {
      if (ses !== S.sesion) return; S.cargando = false;   // se cerró la sesión mientras llegaba
      S.error = ""; S.act = Date.now();
      if (r && !r.sinCambios) { mezclar(r); S.ver = r.version || ""; guardarIni(); if (S.vista === "inicio") pintar(); pintarNav(); }
      else { var e = document.getElementById("actTxt"); if (e) actTxt(e); }
    }).catch(function (x) {
      if (ses !== S.sesion) return;
      S.cargando = false; S.error = String(x && x.message || x);
      if (!S.ini && S.vista === "inicio") pintar();
      var e = document.getElementById("actTxt"); if (e) e.textContent = S.ini ? "Sin conexión · mostrando lo último" : S.error;
    });
  }
  function programar() {
    clearInterval(sincT);
    sincT = setInterval(function () { if (!document.hidden) sincronizar(false); }, 30000);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && S.sesion) sincronizar(false); });

  /* contexto para las vistas nativas (admin-vistas.js) */
  var CTX = { h: h, ico: ico, soles: soles, entero: entero, hhmm: hhmm, llamar: llamar, toast: toast, abrirAnterior: abrirAnterior, enviar: enviar, olvidar: olvidar,
    ir: ir, sesion: function () { return S.sesion; }, vigente: function (tok) { return S.sesion === tok.ses && S.gen === tok.gen && cont && cont.isConnected && S.sub === tok.sub; },
    token: function () { return { ses: S.sesion, sub: S.sub, gen: S.gen }; }, inicio: function () { return S.ini; } };
  function iniciar() {
    if (!S.ini) recuperarIni();
    marco();
    var m = new URLSearchParams(location.search).get("m");
    var s0 = new URLSearchParams(location.search).get("s") || "";
    if (m === "paneles") { m = "operaciones"; s0 = { "p-local": "p-local-salon", "p-mozo": "p-local-salon", "p-cajero": "p-local-tienda", "p-cocina": "p-cocina" }[s0] || ""; }   // enlaces guardados antes del 7-dic
    S.vista = m && modPorId(m) ? m : "inicio";
    S.sub = s0 && subPorId(modPorId(S.vista), s0) ? s0 : S.vista === "operaciones" ? "p-local-todos" : "";
    try { history.replaceState({ v: S.vista, s: S.sub }, "", urlDe(S.vista, S.sub)); } catch (e) {}
    pintarNav(); pintar();
    sincronizar(!S.ver); programar(); precargar(); procesarCola();
  }

  if ((K || dispActual()) && S.sesion) iniciar(); else pantallaAcceso(API ? "" : "Servicio no disponible.");
})();
