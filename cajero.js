/* Pasta Gallo · caja / mostrador (rol "cajero" del personal). La carga mozo.js cuando el equipo vinculado tiene rol cajero.
   Expone window.PG_APP_CAJERO.iniciar(ctx), con ctx = { api, token, mozo, contenedor, h, toast, salir, cfg }.
   - Misma interfaz que el mozo: categorías, buscador por nombre, grilla de productos con foto y carrito. El servidor manda todos los productos de tienda
     (secciones tienda, dolci, caffe, vini, italia). Sin QR, SKU ni código de barras en pantalla (la lógica de L.* se conserva, sin uso en la interfaz).
   - Productos por peso (kg, g, lt): se escribe el peso y se calcula. Carrito, descuento con motivo.
   - Cobro como en una mesa: se elige el método (Efectivo, Yape, Plin, Tarjeta, Transferencia), sin montos ni vuelto, y en el mismo paso el comprobante
     (sin comprobante, boleta o factura). El servidor arma el pago y emite el comprobante.
   - Recibo para imprimir o compartir, historial del día (con anulación), entregas por recoger y cierre simple del día.
   El servidor recalcula TODO (precios, descuentos, pagos); lo que se ve aquí es solo una vista previa.
   Las funciones puras viven en PG_CAJERO_LIB (se prueban aparte). */
(function (root) {
  "use strict";

  /* =========================== LÓGICA PURA =========================== */
  var L = {};
  L.r2 = function (n) { return Math.round(Number(n) * 100) / 100; };
  L.soles = function (n) { return "S/ " + L.r2(n || 0).toFixed(2); };
  L.norm = function (s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim(); };
  L.sinCeros = function (s) { return String(s || "").replace(/^0+(?=.)/, ""); };

  /** Busca por nombre (todas las palabras), SKU o código de barras (exacto o por prefijo). Los exactos van primero. */
  L.buscar = function (lista, q, max) {
    var n = L.norm(q);
    if (!n) return (lista || []).slice(0, max || 80);
    var palabras = n.split(" "), digitos = /^\d+$/.test(n) ? L.sinCeros(n) : "", exactos = [], resto = [];
    (lista || []).forEach(function (p) {
      var sku = L.norm(p.sku), bar = L.sinCeros(p.barras || "");
      if ((sku && sku === n) || (digitos && bar && bar === digitos)) { exactos.push(p); return; }
      var txt = L.norm(p.nombre) + " " + sku + " " + (p.barras || "");
      if (palabras.every(function (w) { return txt.indexOf(w) >= 0; })) resto.push(p);
    });
    return exactos.concat(resto).slice(0, max || 80);
  };
  /** Producto cuyo SKU o código de barras es EXACTAMENTE lo escaneado (sin importar ceros a la izquierda en los códigos numéricos). */
  L.porCodigo = function (lista, codigo) {
    var c = String(codigo || "").replace(/\s+/g, ""), n = L.norm(c);
    if (!n) return null;
    var num = /^\d+$/.test(c) ? L.sinCeros(c) : "";
    for (var i = 0; i < (lista || []).length; i++) {
      var p = lista[i];
      if (p.sku && L.norm(p.sku) === n) return p;
      if (p.id && L.norm(p.id) === n) return p;   // código interno de etiqueta cuando el producto no tiene SKU ni barras
      if (num && p.barras && L.sinCeros(p.barras) === num) return p;
      if (!num && p.barras && L.norm(p.barras) === n) return p;
    }
    return null;
  };

  /** Texto de cantidad → cantidad en la unidad del producto. "350 g" en un producto en kg da 0.35. Devuelve null si no es válido.
      entrada = unidad elegida en pantalla (si el texto no trae su propia unidad). */
  L.parsearCantidad = function (txt, unidad, entrada) {
    var m = String(txt == null ? "" : txt).trim().toLowerCase().replace(",", ".").match(/^(\d*\.?\d+)\s*(kg|kilos?|g|gr|gramos?|lt|l|litros?|ml)?$/);
    if (!m) return null;
    var v = parseFloat(m[1]), u = m[2] || entrada || unidad;
    if (/^(kilos?)$/.test(u)) u = "kg";
    if (/^(gr|gramos?)$/.test(u)) u = "g";
    if (/^(l|litros?)$/.test(u)) u = "lt";
    if (!isFinite(v) || !(v > 0)) return null;
    var k = { kg: { kg: 1, g: 0.001 }, g: { g: 1, kg: 1000 }, lt: { lt: 1, ml: 0.001 }, unid: { unid: 1 } }[unidad];
    if (!k || k[u] == null) return null;
    v = v * k[u];
    v = unidad === "unid" ? Math.round(v) : unidad === "g" ? Math.round(v * 10) / 10 : Math.round(v * 1000) / 1000;
    return v > 0 ? v : null;
  };
  L.fmtCant = function (cant, unidad) {
    cant = Number(cant) || 0;
    if (unidad === "kg" && cant < 1) return Math.round(cant * 1000) + " g";
    if (unidad === "lt" && cant < 1) return Math.round(cant * 1000) + " ml";
    if (unidad === "unid") return String(cant);
    return String(Math.round(cant * 1000) / 1000).replace(".", ",") + " " + unidad;
  };
  L.subtotal = function (unit, cant) { return L.r2(Number(unit) * Number(cant)); };
  L.totalCarro = function (carro) { return L.r2((carro || []).reduce(function (a, l) { return a + L.subtotal(l.unit, l.cant); }, 0)); };

  /** Descuento (misma cuenta que el servidor). tipo: desc_pct | desc_monto | precio_final. Devuelve { ok, total, desc, error }. */
  L.descuento = function (sub, tipo, valor, maxPct) {
    sub = Number(sub) || 0;
    if (!tipo) return { ok: true, total: L.r2(sub), desc: 0 };
    var v = Number(String(valor).replace(",", "."));
    if (String(valor == null ? "" : valor).trim() === "" || !isFinite(v) || v < 0) return { ok: false, error: "Escribe el valor del descuento.", total: L.r2(sub), desc: 0 };
    var f;
    if (tipo === "desc_pct") { if (v <= 0 || v > 100) return { ok: false, error: "El porcentaje va de 1 a 100.", total: L.r2(sub), desc: 0 }; f = sub * (1 - v / 100); }
    else if (tipo === "desc_monto") { if (v <= 0 || v > sub) return { ok: false, error: "El descuento no puede pasar del total.", total: L.r2(sub), desc: 0 }; f = sub - v; }
    else if (tipo === "precio_final") { if (v > sub) return { ok: false, error: "El precio final no puede ser mayor que el total.", total: L.r2(sub), desc: 0 }; f = v; }
    else return { ok: false, error: "Tipo de descuento no válido.", total: L.r2(sub), desc: 0 };
    f = L.r2(f);
    var d = L.r2(sub - f);
    if (!(f > 0)) return { ok: false, error: "El total no puede quedar en cero.", total: L.r2(sub), desc: 0 };
    if (maxPct != null && sub > 0 && d / sub * 100 > maxPct + 0.0001) return { ok: false, error: "El descuento pasa del máximo permitido (" + maxPct + " %).", total: L.r2(sub), desc: 0 };
    return { ok: true, total: f, desc: d };
  };

  /** Pago mixto. pagos = { Efectivo: n, Yape: n, Plin: n, Tarjeta: n, Transferencia: n } (en efectivo va lo que entrega el cliente).
      Lo que no es efectivo debe ser exacto; el efectivo puede pasar y se da vuelto. */
  L.cobro = function (total, pagos) {
    total = L.r2(total);
    var ef = L.r2(Number(pagos.Efectivo) || 0), noEf = 0;
    Object.keys(pagos).forEach(function (k) { if (k !== "Efectivo") noEf += Number(pagos[k]) || 0; });
    noEf = L.r2(noEf);
    var resto = L.r2(total - noEf);
    var r = { total: total, noEfectivo: noEf, efectivo: ef, resto: Math.max(0, resto), falta: 0, vuelto: 0, ok: false, error: "" };
    if (resto < -0.004) { r.error = "Los pagos sin efectivo suman más que el total."; return r; }
    if (resto > 0.004) {
      if (ef < resto - 0.004) { r.falta = L.r2(resto - ef); r.error = "Falta cobrar " + L.soles(r.falta) + "."; return r; }
      r.vuelto = L.r2(ef - resto); r.ok = true; return r;
    }
    if (ef > 0) { r.error = "El total ya está cubierto sin efectivo."; return r; }
    r.ok = true; return r;
  };

  /** Kilos de una línea de venta: por kg o g directo; por presentación ("1 kg", "1/2 kg", "1/4 kg", "250 g") × cantidad. Si no se sabe, 0. */
  L.kilosDe = function (l) {
    var c = Number(l.cant) || 0;
    if (l.unidad === "kg") return L.r2(c * 1000) / 1000;
    if (l.unidad === "g") return L.r2(c) / 1000;
    var m = String(l.tam || "").toLowerCase().replace(",", ".").match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?\s*(kg|g|gr)\b/);
    if (!m) return 0;
    var v = parseFloat(m[1]); if (m[2]) v = v / parseFloat(m[2]);
    if (m[3] !== "kg") v = v / 1000;
    return Math.round(v * c * 1000) / 1000;
  };
  /** Código interno que lleva la etiqueta de un producto: SKU, si no código de barras, si no su id. */
  L.codigoInterno = function (p) { return String(p.sku || p.barras || p.id || ""); };
  /** Orden de la tienda: primero lo de la sección tienda, luego lo que no depende de cocina, al final el resto. */
  var SECCIONES = ["tienda", "dolci", "caffe", "vini", "italia"], NOMBRE_SEC = { tienda: "Tienda", dolci: "Dulces", caffe: "Bebidas", vini: "Vinos", italia: "Productos de Italia" };
  L.prioridad = function (seccion) { var i = SECCIONES.indexOf(seccion); return i >= 0 ? i : SECCIONES.length; };
  L.nombreSeccion = function (seccion) { return NOMBRE_SEC[seccion] || ""; };
  /** Foto de un producto: ruta relativa del sitio ("fotos/...") o URL https. Devuelve la URL absoluta o "". */
  L.urlFoto = function (f) {
    f = String(f || "").trim(); if (!f) return "";
    if (/^https:\/\//i.test(f)) return f;
    if (/^(http:|data:|javascript:)/i.test(f)) return "";
    return "https://pastagallo.pages.dev/" + f.replace(/^\/+/, "");
  };
  /** Valida el comprobante de la venta. c = { tipo: "" | Boleta | Factura, doc, razon, correo }. Devuelve { ok, error }. */
  L.validarComp = function (c, total) {
    var doc = String(c.doc || "").replace(/\D/g, ""), mail = String(c.correo || "").trim();
    if (!c.tipo) return { ok: true, error: "" };
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return { ok: false, error: "El correo no es válido." };
    if (c.tipo === "Factura") {
      if (!/^\d{11}$/.test(doc) || ["10", "15", "16", "17", "20"].indexOf(doc.slice(0, 2)) < 0) return { ok: false, error: "El RUC debe tener 11 dígitos y empezar con 10, 15, 16, 17 o 20." };
      if (String(c.razon || "").trim().length < 3) return { ok: false, error: "Escribe la razón social." };
      return { ok: true, error: "" };
    }
    if (doc && !/^\d{8}$/.test(doc)) return { ok: false, error: "El DNI debe tener 8 dígitos." };
    if (!doc && Number(total) > 700) return { ok: false, error: "Por encima de S/ 700 la boleta lleva DNI (8 dígitos)." };
    return { ok: true, error: "" };
  };

  L.nuevoCid = function () {
    var a = "abcdefghijklmnopqrstuvwxyz0123456789", s = "v", i;
    try { var b = new Uint8Array(14); root.crypto.getRandomValues(b); for (i = 0; i < b.length; i++) s += a.charAt(b[i] % a.length); }
    catch (e) { for (i = 0; i < 14; i++) s += a.charAt(Math.floor(Math.random() * a.length)); }
    return s + Date.now().toString(36);
  };

  /** Detector de lector USB: un lector "teclea" muy rápido y termina con Enter. feed(tecla, ms) devuelve el código cuando lo completa. */
  L.escaner = function (opc) {
    var gap = (opc && opc.gap) || 60, min = (opc && opc.min) || 3, buf = "", rapido = true, ultimo = 0;
    return {
      feed: function (tecla, t) {
        if (tecla === "Enter") { var c = buf, ok = c.length >= min && rapido; buf = ""; rapido = true; ultimo = 0; return ok ? c : null; }
        if (!tecla || tecla.length !== 1) return null;
        if (buf && t - ultimo > 300) { buf = ""; rapido = true; }
        if (buf && t - ultimo > gap) rapido = false;
        buf += tecla; ultimo = t;
        return null;
      },
      reset: function () { buf = ""; rapido = true; ultimo = 0; }
    };
  };

  /** Fecha de Lima (UTC-5, sin horario de verano) a partir de milisegundos. */
  L.fechaLima = function (ms) {
    var d = new Date(Number(ms) - 5 * 3600000), p = function (n) { return ("0" + n).slice(-2); };
    return p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
  };
  L.textoRecibo = function (v, neg) {
    neg = neg || {};
    var lin = [], raya = "------------------------------";
    lin.push(String(neg.nombre || "Pasta Gallo").toUpperCase());
    if (neg.direccion) lin.push(neg.direccion);
    if (neg.telefono) lin.push("Tel. " + neg.telefono);
    lin.push(raya, "Venta " + v.id, L.fechaLima(v.fecha) + (v.cajero ? " · " + v.cajero : ""));
    if (v.cliente) lin.push("Cliente: " + [v.cliente.nombre, v.cliente.empresa, v.cliente.celular].filter(Boolean).join(" · "));
    lin.push(raya);
    (v.lineas || []).forEach(function (l) {
      lin.push(l.nombre + (l.tam ? " (" + presTxt(l.tam) + ")" : ""));
      lin.push("   " + L.fmtCant(l.cant, l.unidad) + " x " + L.soles(l.unit) + (l.unidad !== "unid" ? "/" + l.unidad : "") + " = " + L.soles(l.subtotal));
    });
    lin.push(raya);
    if (v.descuento > 0) { lin.push("Subtotal: " + L.soles(v.subtotal), "Descuento: -" + L.soles(v.descuento) + (v.motivo ? " (" + v.motivo + ")" : "")); }
    lin.push("TOTAL: " + L.soles(v.total));
    (v.pagos || []).forEach(function (p) { lin.push(p.metodo + ": " + L.soles(p.monto)); });
    if (v.vuelto > 0) lin.push("Recibido: " + L.soles(v.recibido), "Vuelto: " + L.soles(v.vuelto));
    if (v.estado === "Anulada") lin.push("*** VENTA ANULADA ***");
    lin.push(raya, "Comprobante de venta interno.", "No es boleta ni factura electrónica.", "¡Grazie!");
    return lin.join("\n");
  };

  root.PG_CAJERO_LIB = L;
  root.PG_APP_CAJERO = { iniciar: function (ctx) { iniciar(ctx); }, _lib: L };

  /* =========================== APP (navegador) =========================== */
  function iniciar(ctx) {
    var doc = root.document, app = ctx.contenedor, api = ctx.api, TOKEN = ctx.token;
    var K = "pg-cajero-carro";
    function h(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function btn(txt, cls, fn) { var b = h("button", cls, txt); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
    function leer(k, d) { if (ctx.almacen) return ctx.almacen.leer(k, d); try { var v = JSON.parse(root.localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
    function guardar(k, v) { if (ctx.almacen) return ctx.almacen.guardar(k, v); try { root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    var tT;
    function toast(t, tipo) {
      var x = doc.querySelector(".toast") || doc.body.appendChild(h("div", "toast"));
      x.textContent = t; x.className = "toast on" + (tipo ? " " + tipo : "");
      clearTimeout(tT); tT = setTimeout(function () { x.className = "toast"; }, tipo === "mal" ? 6000 : 2400);
    }
    function pitar() { try { if (root.navigator.vibrate) root.navigator.vibrate(120); } catch (e) {} }
    /* Modo RESTRINGIDO (panel de la computadora del local, rol local): solo "Vender"; sin totales de caja, cierre, anulaciones, efectivo
       ni etiquetas; la venta pasa por ctx.llamarTienda (mz l_tienda, que el servidor limita a productos y venta). */
    var RESTR = !!ctx.restringido, LOCAL = !!ctx.cartaLocal;
    var K_FREQ = "pg-local-tienda-frecuentes";
    var frecuentes = LOCAL ? leer(K_FREQ, {}) : {};
    function llamar(o) { o.ext = "tienda"; o.t = TOKEN; return ctx.llamarTienda ? ctx.llamarTienda(o) : api(o); }

    var S = { prods: [], metodos: ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"], descMax: null, anularCajero: true, negocio: {}, q: "", vista: "vender",
      carro: leer(K, []), cliente: leer("pg-cajero-cliente", null), cat: "", clientes: null, pend: null, recoger: [], enCocina: 0, hist: null, cargado: false, error: "" };
    function guardarCarro() { guardar(K, S.carro); }
    /* nombres de la tienda SIEMPRE en español en la caja (la web muestra los suyos) */
    var NOMBRE_ES = { "tienda-ravioles-carne": "Ravioles de carne", "tienda-ravioles-queso": "Ravioles de queso", "tienda-fettuccini": "Fettuccine",
      "tienda-fettuccini-verde": "Fettuccine verde", "tienda-spaghetti": "Espagueti", "tienda-tortellini": "Tortellini", "tienda-masa-lasagna": "Masa de lasaña",
      "tienda-lasagna-carne": "Lasaña de carne", "tienda-lasagna-espinaca": "Lasaña de espinaca", "tienda-lasagna-champinones": "Lasaña de champiñones",
      "tienda-salsa-carne": "Salsa de carne", "tienda-salsa-tomate": "Salsa de tomate", "tienda-salsa-alfredo": "Salsa Alfredo", "tienda-salsa-amatriciana": "Salsa amatriciana",
      "tienda-salsa-pesto": "Salsa pesto", "tienda-salsa-champinones": "Salsa de champiñones" };
    function enEspanol(lista) { (lista || []).forEach(function (p) {
        if (NOMBRE_ES[p.id]) p.nombre = NOMBRE_ES[p.id];
        // pastas sin presentación: paquete de 500 g para poder escribir los kilos (el servidor cobra el precio del producto)
        if (p.seccion === "tienda" && p.unidad === "unid" && !(p.tam && p.tam.length) && p.precio != null && /ravio|fettu|espague|spaghe|tortell|masa/i.test(p.id + " " + p.nombre)) {
          p.tam = [["1/2 kg", p.precio]];
          if (LOCAL && p.stock && Object.hasOwn(p.stock, "")) p.stock["1/2 kg"] = p.stock[""];
        }
      }); S.carro.forEach(function (l) { if (NOMBRE_ES[l.id]) l.nombre = NOMBRE_ES[l.id]; }); return lista; }
    /* última lista de productos guardada en este equipo: se muestra al instante al abrir y se refresca por detrás */
    var K_PRODS = "pg-cajero-prods" + (LOCAL ? "-local-venta" : RESTR ? "-local" : "");
    S.cargando = false; S.cargaOk = false;
    (function () {
      var c = leer(K_PRODS, null);
      if (c && Array.isArray(c.prods) && c.prods.length) {
        S.prods = enEspanol(c.prods); S.metodos = c.metodos || S.metodos; S.descMax = c.descMax; S.anularCajero = c.anularCajero !== false; S.negocio = c.negocio || {}; S.cargado = true;
      }
    })();

    /* ---------- estilos ---------- */
    if (!doc.getElementById("cj-css")) {
      var st = h("style"); st.id = "cj-css";
      st.textContent = [
        ".cj,.cj-vel{--vino:#4b5a24;--vino-2:#5d6e2c;--rojo:#7c6a1f;--oro:#8a8a3a;--oro-claro:#b5b86a;--verde:#3f6b2b}",
        ".cj{min-height:100vh;min-height:100dvh;background:var(--crema,#efe6d3);color:var(--tinta,#2a1b17);padding-bottom:calc(210px + env(safe-area-inset-bottom))}",
        ".cj-top{position:sticky;top:0;z-index:20;background:var(--vino,#4a1519);color:var(--crema,#efe6d3);display:flex;align-items:center;gap:8px;padding:8px 10px;padding-top:calc(8px + env(safe-area-inset-top))}",
        ".cj-top b{flex:1;font-size:17px}.cj-top button{background:rgba(255,255,255,.14);border-radius:10px;padding:0 12px;height:42px;font-weight:700;color:inherit}",
        ".cj-tabs{display:flex;gap:6px;padding:8px 10px;background:var(--crema-2,#e6dac0)}.cj-tabs button{flex:1;height:46px;border-radius:10px;background:#fff;font-weight:800;border:2px solid transparent}",
        ".cj-tabs button.on{background:var(--vino,#4a1519);color:#fff}.cj-n{display:inline-block;min-width:20px;padding:0 6px;margin-left:4px;border-radius:10px;background:var(--vino-2,#5d6e2c);color:#fff;font-size:12px;line-height:20px}",
        ".cj-body{padding:10px;max-width:1100px;margin:0 auto}",
        ".cj-carta{display:grid;grid-template-columns:170px 1fr;gap:10px;align-items:start}.cj-carta:has(.cj-cats:empty),.cj-carta:not(:has(.cj-cats)){grid-template-columns:1fr}",
        ".cj-cats{position:sticky;top:8px;background:var(--papel,#faf6ec);border:1px solid var(--linea,#dccdb0);border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:2px;max-height:70vh;overflow-y:auto}",
        ".cj-cats button{text-align:left;padding:12px;border-radius:10px;font-weight:700;font-size:15px}.cj-cats button.on{background:var(--vino,#4b5a24);color:#fff}",
        ".cj-prods .prod.sin .ft{background-color:var(--crema-2,#e6dac0)}",
        ".cj-prods .prod.agot{opacity:.5;cursor:not-allowed}.cj-prods .prod .ag{color:#b6232a;font-weight:800;font-size:12px}",
        "@media(max-width:859px){.cj-carta{grid-template-columns:1fr}.cj-cats{position:sticky;top:0;z-index:5;flex-direction:row;overflow-x:auto;overflow-y:hidden;max-height:none;padding:8px;border-radius:0;margin:0 -10px 10px;border-left:0;border-right:0;scrollbar-width:none}.cj-cats button{flex:none;white-space:nowrap;background:#fff;border:1px solid var(--linea,#dccdb0);padding:10px 14px}.cj-cats button.on{border-color:var(--vino,#4b5a24)}}",
        ".cj-bus{display:flex;gap:8px;margin-bottom:10px}.cj-bus input{flex:1;height:50px;border-radius:12px;border:2px solid var(--linea,#dccdb0);padding:0 14px;font-size:17px;background:#fff}",
        ".cj-bus input:focus{outline:3px solid var(--oro-claro,#c9a45c)}.cj-bus button{width:54px;height:50px;border-radius:12px;background:var(--oro,#a9803f);color:#fff;font-size:22px}",
        ".cj-hint{font-size:13px;color:var(--gris,#6f5f57);margin:-4px 0 10px}",
        ".cj-cart{position:fixed;left:0;right:0;bottom:0;z-index:25;background:#fff;border-top:3px solid var(--oro,#a9803f);padding:8px 10px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -6px 20px rgba(0,0,0,.15)}",
        ".cj-lineas{max-height:30vh;overflow:auto;margin-bottom:6px}",
        ".cj-l{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #f1e8d6}.cj-l .t{flex:1;min-width:0}.cj-l .t b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".cj-l .t span{font-size:12px;color:var(--gris,#6f5f57)}.cj-l .s{font-weight:800;min-width:70px;text-align:right}",
        ".cj-l{flex-wrap:wrap}.cj-l .t{flex:1 1 100%}.cj-l .ed{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:1}",
        ".cj-l .ed output{min-width:44px;text-align:center;font-weight:800;font-size:15px}",
        ".cj-mic{flex:0 0 auto;height:52px;min-width:120px;padding:0 18px;border-radius:14px;background:#4a5d23;color:#fff;font-weight:800;font-size:17px;border:0;box-shadow:0 3px 10px rgba(74,93,35,.35)}.cj-mic.on{background:#b6232a;animation:cjp 1s infinite}@keyframes cjp{50%{opacity:.7}}.cj-bus{display:flex;gap:8px;align-items:center}.cj-bus input{flex:1}" +
        ".cj-imp2{height:54px;padding:0 16px;border-radius:12px;background:#fff;border:2px solid #d9480f;color:#d9480f;font-weight:700;font-size:15px}.cj-imp2:disabled{opacity:.6}" +
        ".cj-chk{display:flex;align-items:center;gap:10px;margin:12px 0 4px;font-size:16px;font-weight:600;cursor:pointer}.cj-chk input{width:22px;height:22px}" +
        ".cj-go.cj-imp{background:#d9480f;border-color:#d9480f;color:#fff;font-size:18px;box-shadow:0 4px 14px rgba(217,72,15,.35)}.cj-go.cj-imp:disabled{background:#9a5a3c;opacity:1}",
        ".cj-pres1{display:grid;grid-template-columns:1fr 1fr;gap:10px}.cj-pres1 button{height:72px;font-size:20px;border-radius:14px}",
        ".cj-del-b{height:44px;padding:0 12px;border-radius:10px;background:#fff;border:2px solid var(--vino,#4b5a24);color:var(--vino,#4b5a24);font-weight:800;font-size:14px}.cj-cli2{margin:4px 0}.cj-cli2 .bcli{margin-bottom:6px}",
        ".cj-l .t b.pt{white-space:normal}.cj-l .pk{display:inline;width:auto;height:auto;padding:0 4px;border-radius:6px;background:transparent;border-bottom:2px dashed var(--vino,#4b5a24);font:inherit;font-size:15px;font-weight:800;color:var(--vino,#4b5a24);cursor:text}",
        ".cj-l .pk-in{width:72px;height:32px;border-radius:8px;border:2px solid var(--vino,#4b5a24);padding:0 6px;font-size:15px;font-weight:800;text-align:right}.cj-l .pk-u{font-weight:800}",
        ".cj-l .pres{display:flex;gap:4px}.cj-l .pres button{width:auto;height:34px;padding:0 9px;font-size:13px;border:2px solid transparent}.cj-l .pres button.on{background:var(--vino,#4b5a24);color:#fff}",
        ".cj-l .kg{display:flex;align-items:center;gap:4px;font-size:13px;color:var(--gris,#6f5f57)}.cj-l .kg input{width:64px;height:36px;border-radius:9px;border:1px solid var(--linea,#dccdb0);padding:0 8px;font-size:15px;font-weight:700;text-align:right}",
        ".cj-l button{width:38px;height:38px;border-radius:9px;background:var(--crema,#efe6d3);font-weight:800;font-size:18px}.cj-l button.peso{width:auto;padding:0 10px;font-size:14px}",
        ".cj-tot{display:flex;align-items:center;gap:10px}.cj-tot .m{flex:1;font:800 24px var(--sans,sans-serif)}.cj-tot .m small{display:block;font-size:12px;font-weight:600;color:var(--gris,#6f5f57)}",
        ".cj-go{height:54px;padding:0 26px;border-radius:12px;background:var(--verde,#2f7a3a);color:#fff;font-weight:800;font-size:18px}.cj-go:disabled{opacity:.4}",
        ".cj-sec{background:#fff;border:1px solid var(--linea,#dccdb0);border-radius:12px;padding:12px;margin-bottom:10px}.cj-sec h3{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--gris,#6f5f57);margin-bottom:8px}",
        ".cj-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-bottom:10px}.cj-kpi{background:#fff;border:1px solid var(--linea,#dccdb0);border-radius:12px;padding:10px}",
        ".cj-kpi span{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--gris,#6f5f57);font-weight:700}.cj-kpi b{font-size:20px}",
        ".cj-row{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid var(--linea,#dccdb0);border-radius:12px;padding:10px;margin-bottom:6px;width:100%;text-align:left}",
        ".cj-row .t{flex:1;min-width:0}.cj-row .t span{display:block;font-size:12px;color:var(--gris,#6f5f57)}.cj-row.anulada{opacity:.55}.cj-row.anulada b{text-decoration:line-through}",
        ".cj-del{width:100%;height:48px;border-radius:12px;background:var(--rojo,#b6232a);color:#fff;font-weight:800;margin-top:6px}",
        ".cj-vacio{padding:30px;text-align:center;color:var(--gris,#6f5f57);font-style:italic}",
        ".cj-error{display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px}.cj-error small{color:var(--gris,#6f5f57)}",
        ".cj-carga{padding:6px 10px}.cj-carga__t{display:flex;align-items:center;justify-content:center;gap:10px;padding:14px;font-weight:700;color:#556b2f}",
        ".cj-spin{width:22px;height:22px;border-radius:50%;border:3px solid #dfe6cc;border-top-color:#556b2f;animation:cjgira .8s linear infinite}",
        ".cj-esq{border-radius:14px;background:#fff;padding:8px;display:flex;flex-direction:column;gap:8px;min-height:150px}",
        ".cj-esq i{display:block;border-radius:8px;background:linear-gradient(90deg,#ece7da 25%,#f6f2e8 50%,#ece7da 75%);background-size:200% 100%;animation:cjbrillo 1.2s ease-in-out infinite}",
        ".cj-esq .f{height:96px}.cj-esq .l{height:12px}.cj-esq .l.c{width:55%}",
        "@keyframes cjgira{to{transform:rotate(360deg)}}@keyframes cjbrillo{0%{background-position:200% 0}100%{background-position:-200% 0}}",
        "@media (prefers-reduced-motion:reduce){.cj-spin,.cj-esq i{animation:none}}",
        ".cj-vel{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}",
        ".cj-hoja{background:var(--papel,#faf6ec);width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:14px 14px calc(16px + env(safe-area-inset-bottom))}",
        "@media(min-width:700px){.cj-vel{align-items:center}.cj-hoja{border-radius:18px}}",
        ".cj-hoja h2{font-size:19px;color:var(--vino,#4a1519);margin-bottom:10px}.cj-hoja label{display:block;font-size:13px;font-weight:700;margin:8px 0 4px}",
        ".cj-hoja input,.cj-hoja select{width:100%;height:48px;border-radius:10px;border:2px solid var(--linea,#dccdb0);padding:0 12px;font-size:17px;background:#fff}",
        ".cj-acc{display:flex;gap:8px;margin-top:12px}.cj-acc button{flex:1;height:50px;border-radius:12px;font-weight:800;font-size:16px;background:var(--crema-2,#e6dac0)}",
        ".cj-acc .ok{background:var(--verde,#2f7a3a);color:#fff}.cj-acc .mal{background:var(--rojo,#b6232a);color:#fff}.cj-acc button:disabled{opacity:.4}",
        ".cj-pstep{display:flex;align-items:center;justify-content:center;gap:12px;margin:10px 0}.cj-pstep button{width:56px;height:56px;border-radius:14px;background:#fff;border:2px solid var(--linea,#dccdb0);font-size:26px;font-weight:800}.cj-pstep output{min-width:96px;text-align:center;font-size:24px;font-weight:800}",
        ".cj-pinfo{text-align:center;font-weight:700;margin:4px 0}.cj-pnota{display:block;text-align:center;font-size:12px;color:var(--gris,#6f5f57);margin:2px 0 6px}.cj-l .t small{display:block;font-size:11px;color:var(--gris,#6f5f57)}",
        ".cj-chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.cj-chips button{height:44px;padding:0 16px;border-radius:999px;background:#fff;border:2px solid var(--linea,#dccdb0);font-weight:700}.cj-chips button.on{background:var(--vino,#4a1519);color:#fff;border-color:var(--vino,#4a1519)}",
        ".cj-pago{display:flex;align-items:center;gap:8px;margin-bottom:6px}.cj-pago span{width:78px;font-weight:700}.cj-pago input{flex:1}.cj-pago button{height:48px;padding:0 12px;border-radius:10px;background:var(--crema-2,#e6dac0);font-weight:700}",
        ".cj-res{padding:10px;border-radius:10px;font-weight:800;text-align:center;margin-top:8px;background:#fff;border:2px solid var(--linea,#dccdb0)}.cj-res.ok{border-color:var(--verde,#2f7a3a);color:var(--verde,#2f7a3a)}.cj-res.mal{border-color:var(--rojo,#b6232a);color:var(--rojo,#b6232a)}",
        ".cj-metodos{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0}.cj-met{height:64px;border-radius:14px;background:#fff;border:2px solid var(--linea,#dccdb0);font-size:19px;font-weight:800}.cj-met.on{background:var(--vino,#4b5a24);border-color:var(--vino,#4b5a24);color:#fff}",
        ".cj-aviso{padding:10px 12px;border-radius:10px;font-weight:700;margin-bottom:8px;border:2px solid}.cj-aviso.ok{border-color:var(--verde,#3f6b2b);color:var(--verde,#3f6b2b);background:#fff}.cj-aviso.mal{border-color:var(--rojo,#b6232a);color:#7a1a1f;background:#fdeceb}",
        ".cj-err{color:var(--rojo,#b6232a);font-weight:700;min-height:20px;margin-top:6px}",
        ".cj-rec{font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;background:#fff;border:1px dashed var(--gris,#6f5f57);border-radius:8px;padding:12px;margin-bottom:6px;-webkit-user-select:text;user-select:text}",
        ".cj-video{width:100%;max-height:50vh;background:#000;border-radius:12px}",
        ".cj-cli{height:40px;padding:0 12px;border-radius:10px;background:var(--crema-2,#e6dac0);font-weight:700;max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".cj-chk{display:flex;align-items:center;gap:8px;padding:8px;background:#fff;border:1px solid var(--linea,#dccdb0);border-radius:10px;margin-bottom:6px}.cj-chk input[type=checkbox]{width:24px;height:24px;flex:none}.cj-chk .t{flex:1;min-width:0}.cj-chk input[type=number]{width:64px;height:40px;flex:none}",
        "@media(min-width:1000px){.cj.vende{padding-right:400px;padding-bottom:0}.cj.vende .cj-cart{left:auto;width:400px;top:62px;border-top:0;border-left:3px solid var(--oro,#a9803f);display:flex;flex-direction:column;padding-bottom:12px}.cj.vende .cj-lineas{max-height:none;flex:1}.cj-body{max-width:none}.cj-prods{grid-template-columns:repeat(auto-fill,minmax(190px,1fr))}}",
        "#cj-print{display:none}",
        "@media print{body>*{display:none!important}body>#cj-print{display:block!important;font:12px/1.3 monospace;white-space:pre-wrap;width:72mm;margin:0;color:#000}@page{margin:4mm}}"
      ].join("\n");
      doc.head.appendChild(st);
    }

    /* ---------- hojas inferiores (un solo nivel) ---------- */
    var hojaAct = null, onCerrar = null;
    function cerrarHoja() { if (hojaAct) { hojaAct.remove(); hojaAct = null; } if (onCerrar) { var f = onCerrar; onCerrar = null; f(); } }
    function abrirHoja(titulo, nodos, botones, alCerrar) {
      cerrarHoja();
      var v = h("div", "cj-vel" + (LOCAL ? " lc-tienda-dialog" : "")), c = h("div", "cj-hoja");
      v.addEventListener("click", function (e) { if (e.target === v) cerrarHoja(); });
      c.setAttribute("role", "dialog"); c.setAttribute("aria-label", titulo);
      c.appendChild(h("h2", "", titulo));
      nodos.forEach(function (n) { c.appendChild(n); });
      if (botones && botones.length) { var a = h("div", "cj-acc"); botones.forEach(function (b) { a.appendChild(b); }); c.appendChild(a); }
      v.appendChild(c); doc.body.appendChild(v); hojaAct = v; onCerrar = alCerrar || null;
      return c;
    }
    function campo(etq, input) { var d = h("div"); d.appendChild(h("label", "", etq)); d.appendChild(input); return d; }
    function entrada(tipo, ph) { var i = h("input"); i.type = tipo || "text"; if (ph) i.placeholder = ph; return i; }

    /* ---------- carga de datos ---------- */
    function cargar() {
      S.cargando = true;
      return llamar({ op: "productos" }).then(function (r) {
        if (!r || !r.ok) { S.error = (r && r.error) || "No se pudo cargar."; return; }
        var antes = JSON.stringify([S.prods, S.metodos]);
        var productos = r.productos || [];
        if (LOCAL) productos = productos.filter(function (p) {
          return p.cocina === false || (p.cocina == null && p.seccion === "tienda");
        });
        S.prods = enEspanol(productos); S.metodos = r.metodos || S.metodos; S.descMax = r.descuentoMax; S.anularCajero = r.anularCajero !== false;
        S.negocio = r.negocio || {}; S.cargado = true; S.cargaOk = true; S.error = "";
        S.sinCambio = antes === JSON.stringify([S.prods, S.metodos]);
        guardar(K_PRODS, { prods: S.prods, metodos: S.metodos, descMax: S.descMax, anularCajero: S.anularCajero, negocio: S.negocio, ts: Date.now() });
      }).catch(function (e) { S.error = "Sin conexión. " + (e && e.message ? e.message : ""); })
        .then(function () { S.cargando = false; });
    }
    function trasCarga() {
      if (S.sinCambio && S.prods.length && S.vista === "vender" && zonaProds && zonaProds.isConnected) { S.sinCambio = false; return; }   // lo mostrado (copia guardada) ya estaba al día
      var foco = inBus && doc.activeElement === inBus, pos = foco ? inBus.selectionStart : 0;
      pintar();
      if (foco && inBus) { inBus.focus(); try { inBus.setSelectionRange(pos, pos); } catch (e) {} }
    }
    function reintentar() { S.error = ""; var p = cargar(); pintar(); return p.then(pintar); }
    function cargarRecoger() {
      return llamar({ op: "recoger" }).then(function (r) { if (r.ok) { S.recoger = r.pedidos || []; S.enCocina = r.enCocina || 0; pintarTabs(); } }).catch(function () {});
    }
    function cargarHist() {
      return llamar({ op: "historial" }).then(function (r) { if (r.ok) S.hist = r; else toast(r.error || "No se pudo cargar.", "mal"); }).catch(function () { toast("Sin conexión.", "mal"); });
    }

    /* ---------- estructura ---------- */
    var raiz = h("div", "cj"), top = h("div", "cj-top"), tabs = h("div", "cj-tabs"), cuerpo = h("div", "cj-body"), carrito = h("div", "cj-cart");
    app.innerHTML = "";
    top.appendChild(h("b", "", "Caja · " + (ctx.mozo && ctx.mozo.nombre || "")));
    var bInst = btn("⬇ Instalar", "", function () {
      if (ctx.instalar && ctx.instalar.disponible()) ctx.instalar.pedir().then(function () { pintarInstalar(); });
      else toast("En iPhone/iPad: Compartir (□↑) → “Agregar a inicio”. En Chrome o Edge: menú ⋮ → “Instalar PG Tienda”.", "ok");
    });
    function pintarInstalar() { var inst = ctx.instalar || {}; bInst.style.display = inst.instalada || (!inst.disponible() && !inst.ios) ? "none" : ""; }
    pintarInstalar(); doc.addEventListener("pg-instalable", pintarInstalar);
    top.appendChild(bInst);
    top.appendChild(btn("Salir", "", function () { if (S.carro.length && !root.confirm("Hay una venta sin cobrar. ¿Salir igual?")) return; ctx.salir(); }));
    if (!RESTR) raiz.appendChild(top);
    var mapaHost = h("div"); raiz.appendChild(mapaHost);
    if (ctx.mapaSalon && !RESTR) ctx.mapaSalon(mapaHost, { onMesa: verMesa });   // mapa del salón desplegable (solo mira; el cobro de mesas lo hace el mozo)
    var categoriasLocal = LOCAL ? ctx.cartaLocal(raiz, cuerpo, carrito) : null;
    if (!LOCAL) { raiz.appendChild(tabs); raiz.appendChild(cuerpo); raiz.appendChild(carrito); }
    app.appendChild(raiz);

    function pintarTabs() {
      tabs.innerHTML = "";
      if (categoriasLocal) categoriasLocal.replaceChildren();
      raiz.className = "cj" + (S.vista === "vender" ? " vende" : "") + (RESTR ? " restr" : "");
      if (RESTR) { S.vista = "vender"; tabs.style.display = "none"; return; }
      [["vender", "Vender"], ["recoger", "Por recoger"], ["hoy", "Hoy"], ["clientes", "Clientes"]].forEach(function (t) {
        var b = btn(t[1], t[0] === S.vista ? "on" : "", function () { S.vista = t[0]; pintar(); if (t[0] === "hoy") cargarHist().then(pintar); if (t[0] === "recoger") cargarRecoger().then(pintar); if (t[0] === "clientes") cargarClientes().then(pintar); });
        if (t[0] === "recoger" && S.recoger.length) b.appendChild(h("span", "cj-n", String(S.recoger.length)));
        tabs.appendChild(b);
      });
    }
    function pintar() {
      pintarTabs(); cuerpo.innerHTML = "";
      carrito.style.display = S.vista === "vender" ? "" : "none";
      if (S.error && !S.prods.length && !S.cargando) {   // la carga falló y no hay copia guardada
        var er = h("div", "cj-error"); er.appendChild(h("p", "cj-vacio", "No se pudo cargar."));
        if (S.error && !/^No se pudo cargar\.?$/.test(S.error)) er.appendChild(h("small", "", S.error));
        er.appendChild(btn("Reintentar", "cj-go", reintentar));
        cuerpo.appendChild(er);
        return;
      }
      if (S.vista === "vender") { pintarVender(); pintarCarrito(); }
      else if (S.vista === "recoger") pintarRecoger();
      else if (S.vista === "clientes") pintarClientes();
      else pintarHoy();
    }

    /* ---------- vender: búsqueda y productos ---------- */
    var inBus = null, zonaProds = null;
    function pintarVender() {
      var f = h("div", "cj-bus");
      inBus = entrada("search", "Buscar producto");
      inBus.value = S.q; inBus.setAttribute("autocomplete", "off"); inBus.setAttribute("aria-label", "Buscar producto");
      inBus.addEventListener("input", function () { S.q = inBus.value; pintarProds(); });
      f.appendChild(inBus);
      var SRc = root.SpeechRecognition || root.webkitSpeechRecognition;
      if (SRc && (!RESTR || LOCAL)) { var mic = btn(S.oyendo ? "Detener" : "Dictar", "cj-mic" + (S.oyendo ? " on" : ""), function () { dictar(SRc, mic); }); mic.title = "Di el pedido: «un kilo de ravioles de carne y medio de salsa de carne»"; f.appendChild(mic); }
      cuerpo.appendChild(f);
      if (!S.prods.length) {
        // «no hay productos» SOLO si una carga terminó bien y trajo 0; mientras carga, esqueletos
        if (S.cargaOk && !S.cargando) cuerpo.appendChild(h("p", "cj-vacio", "No hay productos a la venta en este momento"));
        else cuerpo.appendChild(esqueletos());
        return;
      }
      var cats = categoriasLocal || h("nav", "cj-cats"), secs = {}, wrap = h("div", "cj-carta");
      S.prods.forEach(function (p) { var k = catDe(p), o = CAT_ORDEN.indexOf(k), pr = o >= 0 ? o : 10 + L.prioridad(p.seccion); secs[k] = secs[k] == null ? pr : Math.min(secs[k], pr); });
      var orden = Object.keys(secs).sort(function (a, b) { return secs[a] - secs[b] || (a < b ? -1 : 1); });
      if (orden.length > 1 || LOCAL) {
        [""].concat(orden).forEach(function (k) {
          var b = btn(k || "Todo", k === S.cat ? "on" : "", function () { S.cat = k; Array.prototype.forEach.call(cats.children, function (x) { x.classList.toggle("on", x === b); }); pintarProds(); });
          b.setAttribute("aria-pressed", String(k === S.cat));
          b.addEventListener("click", function () {
            Array.from(cats.children).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
          });
          cats.appendChild(b);
        });
        if (!LOCAL) wrap.appendChild(cats);
      }
      zonaProds = h("div", "cj-prods"); wrap.appendChild(zonaProds); cuerpo.appendChild(wrap);
      pintarProds();
    }
    /* ---------- dictar por voz (Piero 4-dic): «un kilo de ravioles de carne, medio de salsa de carne y dos espaguetis» ---------- */
    var recT = null;
    function dictar(SRc, mic) {
      if (recT) { try { recT.stop(); } catch (e) {} return; }
      var r; try { r = new SRc(); } catch (e) { toast("No se pudo activar el micrófono.", "mal"); return; }
      recT = r; r.lang = "es-PE"; r.interimResults = true; r.continuous = true; r.maxAlternatives = 3;
      var fin = "", alts = [];
      S.oyendo = true; mic.textContent = "Detener"; mic.classList.add("on"); inBus.value = ""; inBus.placeholder = "Escuchando… habla ahora";
      r.onresult = function (ev) {
        var int = "";
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) { fin += ev.results[i][0].transcript + " "; for (var a = 1; a < ev.results[i].length; a++) alts.push(ev.results[i][a].transcript); }
          else int += ev.results[i][0].transcript;
        }
        inBus.value = (fin + int).trim();
      };
      r.onerror = function (ev) { var c = ev && ev.error; if (c === "not-allowed" || c === "service-not-allowed") toast("Da permiso al micrófono en el navegador.", "mal"); else if (c === "no-speech") toast("No te escuché. Intenta de nuevo.", "mal"); };
      r.onend = function () {
        recT = null; S.oyendo = false; mic.textContent = "Dictar"; mic.classList.remove("on"); inBus.placeholder = "Buscar producto";
        var txt = fin.trim(); inBus.value = ""; S.q = "";
        if (txt) aplicarDictado(txt, alts);
        pintarProds();
      };
      setTimeout(function () { if (recT === r) { try { r.stop(); } catch (e) {} } }, 30000);
      try { r.start(); } catch (e) { recT = null; S.oyendo = false; mic.textContent = "Dictar"; mic.classList.remove("on"); }
    }
    var VOZ_NUM = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, medio: 0.5, media: 0.5, cuarto: 0.25 };
    var VOZ_STOP = { de: 1, del: 1, la: 1, el: 1, los: 1, las: 1, con: 1, en: 1, por: 1, favor: 1, porfa: 1, quiero: 1, dame: 1, deme: 1, me: 1, da: 1, para: 1, llevar: 1, kilo: 1, kilos: 1, kg: 1, gramos: 1, g: 1, gr: 1, paquete: 1, paquetes: 1, bolsa: 1, bolsas: 1, unidad: 1, unidades: 1, y: 1, tambien: 1, mas: 1, ademas: 1 };
    var VOZ_SIN = [[/\bsalsa de carne\b|\bbolo[gn]*[ne]+sa\b|\bbolognese\b|\bragu\b/g, "salsa carne"], [/\bblanca\b|\balfredo\b/g, "alfredo"], [/\bhongos\b|\bchampin+ones\b/g, "champinones"],
      [/\btomate\b|\bpomodoro\b|\broja\b/g, "tomate"], [/\bfet+u+c*h?[ie]+n+[ie]s?\b/g, "fettuccine"], [/\bespaguet+i?s?\b|\bspag+h?et+i\b|\bspaghetti\b/g, "espagueti"],
      [/\bravioli[s]?\b|\braviol\b/g, "ravioles"], [/\bricota\b|\bricotta\b/g, "queso"], [/\blasagna[s]?\b|\blasanas\b/g, "lasana"], [/\btortelini[s]?\b|\btortellinis\b/g, "tortellini"], [/\bverdes\b/g, "verde"], [/\bespinacas?\b/g, "espinaca"]];
    function vozNorm(t) { var s = L.norm(t).replace(/ñ/g, "n").replace(/[¿?¡!.]/g, " "); VOZ_SIN.forEach(function (x) { s = s.replace(x[0], x[1]); }); return s.replace(/\s+/g, " ").trim(); }
    function vozParecido(a, b) {   // tolera una letra de diferencia en palabras largas y plurales
      if (a === b) return true;
      if (a.replace(/e?s$/, "") === b.replace(/e?s$/, "")) return true;
      if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
      var d = 0, i = 0, j = 0;
      while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
      return d + (a.length - i) + (b.length - j) <= 1;
    }
    function vozProducto(pal) {
      var mejor = null, pm = 0;
      S.prods.forEach(function (p) {
        if (LOCAL && agotado(p)) return;
        var tp = vozNorm(p.nombre).split(" ").filter(function (w) { return w && !VOZ_STOP[w]; }); if (!tp.length) return;
        var hit = 0; tp.forEach(function (w) { if (pal.some(function (q) { return vozParecido(q, w); })) hit++; });
        var extra = pal.filter(function (q) { return !tp.some(function (w) { return vozParecido(q, w); }); }).length;
        var sc = hit / tp.length - extra * 0.15 + (p.seccion === "tienda" ? 0.05 : 0);
        if (hit && sc > pm) { pm = sc; mejor = p; }
      });
      return pm >= 0.5 ? mejor : null;
    }
    function aplicarDictado(txt, alts) {
      var s = vozNorm(txt)
        .replace(/\b(\d+|un|uno|dos|tres|cuatro|cinco) kilos? y medio\b/g, function (m, n) { return ((VOZ_NUM[n] || +n) + 0.5) + " kg"; })
        .replace(/\b(\d+|un|uno|dos|tres|cuatro|cinco) kilos? y cuarto\b/g, function (m, n) { return ((VOZ_NUM[n] || +n) + 0.25) + " kg"; })
        .replace(/\bkilo y medio\b/g, "1.5 kg")
        .replace(/\btres cuartos( de kilo)?\b/g, "0.75 kg").replace(/\bmedio kilo\b|\b1\/2 kilo\b|\bmedio\b(?= de )/g, "0.5 kg").replace(/\b(un )?cuarto( de kilo)?\b|\b1\/4( kilo)?\b/g, "0.25 kg")
        .replace(/\b(\d+) ?(gramos|gr|g)\b/g, function (m, n) { return (+n / 1000) + " kg"; })
        .replace(/\b(\d+(?:[.,]\d+)?|un|uno|una|dos|tres|cuatro|cinco|seis) (kilos?|kg)\b/g, function (m, n) { return (VOZ_NUM[n] || +String(n).replace(",", ".")) + " kg"; })
        .replace(/(^|[^\d.] )kilos?\b/g, "$11 kg");
      var partes = s.split(/\s*(?:,| y | mas | tambien | ademas | luego | despues )\s*/), ok = [], no = [];
      partes.forEach(function (pt) {
        pt = pt.trim(); if (!pt) return;
        var kg = null, n = null, m;
        if ((m = pt.match(/(\d+(?:\.\d+)?) kg/))) { kg = +m[1]; pt = pt.replace(m[0], " "); }
        var pal = pt.split(" ").filter(Boolean);
        if (pal.length && (VOZ_NUM[pal[0]] != null || /^\d+$/.test(pal[0]))) { n = VOZ_NUM[pal[0]] != null ? VOZ_NUM[pal[0]] : +pal[0]; pal.shift(); if (n < 1) { kg = (kg || 1) * n; n = null; } }
        pal = pal.filter(function (w) { return !VOZ_STOP[w] && VOZ_NUM[w] == null; });
        if (!pal.length) return;
        var p = vozProducto(pal);
        if (!p) { no.push(pal.join(" ")); return; }
        ok.push(vozAgregar(p, n, kg));
      });
      if (!ok.length && !no.length) return;
      cambioCarro();
      if (ok.length) toast(ok.join(" · ") + (no.length ? " — no entendí: " + no.join(", ") : ""), no.length ? "" : "ok");
      else toast("No entendí: " + no.join(", ") + ". Intenta otra vez o escríbelo.", "mal");
    }
    function vozAgregar(p, n, kg) {
      var cant = n || 1;
      if (p.unidad === "kg" || p.unidad === "g" || p.unidad === "lt") {
        var c = kg != null ? kg : cant; if (p.unidad === "g") c = c * 1000;
        var exG = S.carro.filter(function (l) { return l.id === p.id; })[0];
        if (exG) exG.cant = L.r2(exG.cant + c); else S.carro.push({ id: p.id, nombre: p.nombre, sku: p.sku, unidad: p.unidad, unit: p.precio, tam: "", cant: c });
        return L.fmtCant(c, p.unidad) + " de " + minus(p.nombre);
      }
      var pm = modoPres(p);
      if (p.tam && p.tam.length) {
        if (pm === "peso") { var q = Math.max(1, Math.round((kg != null ? kg * cant : 0.5 * cant) / 0.25)); var ya = S.carro.filter(function (l) { return l.id === p.id; }).reduce(function (a, l) { return a + (l.tam === "1/2 kg" ? 2 : 1) * l.cant; }, 0); fijarCuartos(p, ya + q); return pesoTxt(q * 0.25) + " de " + minus(p.nombre); }
        var tam = null;
        if (kg != null) { tam = (p.tam.filter(function (t) { return Math.abs((kgDe(t[0]) || 0) - kg) < 0.001; })[0] || [null])[0]; if (!tam && pm === "paq") { cant = Math.max(1, Math.round(kg * cant / 0.5)); tam = "1/2 kg"; } }
        tam = tam || tamDefecto(p);
        var ex = S.carro.filter(function (l) { return l.id === p.id && l.tam === tam; })[0];
        ponerLinea(p, tam, Math.min(999, (ex ? ex.cant : 0) + cant));
        return cant + " × " + minus(p.nombre) + " (" + presTxt(tam) + ")";
      }
      if (kg != null && p.unidad === "unid" && /pasta|ravio|fettu|espague|tortell|lasa|salsa/.test(L.norm(p.nombre))) cant = Math.max(1, Math.round(kg / 0.5) * (n || 1));   // pastas: paquete de 500 g
      var e2 = S.carro.filter(function (l) { return l.id === p.id && !l.tam; })[0];
      if (e2) e2.cant = Math.min(99, e2.cant + cant); else S.carro.push({ id: p.id, nombre: p.nombre, sku: p.sku, unidad: p.unidad, unit: p.precio, tam: "", cant: cant });
      return cant + " × " + minus(p.nombre);
    }
    function esqueletos() {
      var w = h("div", "cj-carga"); w.setAttribute("role", "status"); w.setAttribute("aria-live", "polite");
      var t = h("p", "cj-carga__t"); PG_SPINNER(t); w.appendChild(t);
      var g = h("div", "grid");
      for (var i = 0; i < 8; i++) { var c = h("div", "cj-esq"); c.appendChild(h("i", "f")); c.appendChild(h("i", "l")); c.appendChild(h("i", "l c")); g.appendChild(c); }
      w.appendChild(g); return w;
    }
    function tituloSec(id) { return L.nombreSeccion(id) || (id || "Otros"); }
    var CAT_ORDEN = ["Tienda", "Productos de Italia", "Dulces", "Bebidas", "Vinos"];
    function catDe(p) { return String(p.cat || "").trim() || tituloSec(p.seccion); }   // categoría en español que manda el servidor (o la de la sección)
    function stockDe(p, tam) {
      if (!p || !p.stock || !Object.hasOwn(p.stock, tam || "")) return null;
      return p.stock[tam || ""];
    }
    function agotado(p) {
      if (p.agotado) return true;
      if (!LOCAL) return false;
      return (p.tam.length ? p.tam.map(function (t) { return t[0]; }) : [""]).every(function (tam) {
        var stock = stockDe(p, tam); return stock != null && stock <= 0;
      });
    }
    function textoStock(p, tam) {
      var stock = stockDe(p, tam);
      var unidad = tam ? "unid" : p.unidad;
      return stock == null ? "Sin conteo" : stock <= 0 ? "Agotado" :
        "Stock " + L.fmtCant(stock, unidad) + (unidad === "unid" ? " unid." : "");
    }
    function pintarProds() {
      if (!zonaProds) return;
      zonaProds.innerHTML = "";
      var base = S.cat && !S.q ? S.prods.filter(function (p) { return catDe(p) === S.cat; }) : S.prods;
      if (LOCAL) base = base.slice().sort(function (a, b) {
        return Number(agotado(a)) - Number(agotado(b)) || (frecuentes[b.id] || 0) - (frecuentes[a.id] || 0);
      });
      var lista = L.buscar(base, S.q, LOCAL ? base.length : 80);
      if (!LOCAL && !S.q && !S.cat) lista = lista.slice().sort(function (a, b) { return L.prioridad(a.seccion) - L.prioridad(b.seccion); });
      if (!lista.length && S.prods.length) { zonaProds.appendChild(h("p", "cj-vacio", "No hay productos con \"" + S.q + "\".")); return; }
      var grid = h("div", "grid"); zonaProds.appendChild(grid);
      lista.forEach(function (p) {
        var b = h("button", "prod"); b.type = "button";
        var ft = h("div", "ft"), fu = L.urlFoto(p.foto);
        if (fu) { ft.style.backgroundImage = "url('" + fu.replace(/'/g, "%27") + "')"; }
        else { ft.className = "ft sin"; ft.style.backgroundImage = "url('/gallo-oro.png')"; ft.style.backgroundSize = "46% auto"; ft.style.backgroundRepeat = "no-repeat"; ft.style.opacity = ".5"; }
        b.appendChild(ft);
        var tx = h("div", "tx");
        tx.appendChild(h("span", "n", p.nombre));
        if (p.unidad !== "unid") tx.appendChild(h("span", "g", "por " + p.unidad));
        if (!variasPresentaciones(p)) {
          var t0 = tamDefecto(p);
          if (p.tam && p.tam.length > 1) tx.appendChild(h("span", "op", p.tam.map(function (x) { return presTxt(x[0]); }).join(" · ")));
          tx.appendChild(h("span", "p", t0 ? L.soles(precioTam(p, t0)) + " · " + presTxt(t0) : L.soles(p.precio)));
        } else tx.appendChild(h("span", "op", p.tam.map(function (x) { return presTxt(x[0]) + " " + L.soles(x[1]); }).join(" · ")));
        b.appendChild(tx);
        if (LOCAL && !agotado(p)) {
          var inventario = p.tam.length ? p.tam.map(function (t) { return presTxt(t[0]) + " · " + textoStock(p, t[0]); }).join(" / ") : textoStock(p, "");
          tx.appendChild(h("span", "g", inventario));
        }
        if (agotado(p)) { b.classList.add("agot"); b.disabled = true; tx.appendChild(h("span", "ag", "No disponible")); }
        else b.addEventListener("click", function () { agregar(p); });
        grid.appendChild(b);
      });
    }

    /* ---------- presentaciones de la tienda: paquete de 500 g (solo "1/2 kg") o peso por 1/4 kg (salsas: "1/2 kg" + "1/4 kg") ----------
       Se decide por las presentaciones del producto (no por su id). Al servidor siempre van líneas {id, tam, cant} con tam igual a una presentación. */
    function modoPres(p) {
      if (!p || p.seccion !== "tienda" || p.unidad !== "unid" || !p.tam || !p.tam.length) return "";
      var ts = p.tam.map(function (x) { return x[0]; }), m = ts.indexOf("1/2 kg") >= 0;
      if (m && ts.length === 1) return "paq";
      if (m && ts.indexOf("1/4 kg") >= 0 && ts.indexOf("1 kg") < 0) return "peso";
      return "";
    }
    /* presentación por defecto al tocar: pastas = paquete 500 g; salsas = 1/2 kg; el resto, la primera */
    function tamDefecto(p) { if (!p || !p.tam || !p.tam.length) return ""; var ts = p.tam.map(function (x) { return x[0]; }); return ts.indexOf("1/2 kg") >= 0 && modoPres(p) ? "1/2 kg" : ts[0]; }
    function kgDe(tam) {   // "1 kg" → 1 · "1/2 kg" → 0,5 · "1/4 kg" → 0,25 · "500 g" → 0,5 · otro → null
      var t = String(tam || "").trim().toLowerCase().replace(",", "."), m;
      if ((m = t.match(/^(\d+)\/(\d+)\s*kg$/))) return +m[1] / +m[2];
      if ((m = t.match(/^(\d+(?:\.\d+)?)\s*kg$/))) return +m[1];
      if ((m = t.match(/^(\d+(?:\.\d+)?)\s*g$/))) return +m[1] / 1000;
      return null;
    }
    function presTxt(tam) { if (tam === "1/2 kg") return "½ kg"; if (tam === "1/4 kg") return "¼ kg"; var k = kgDe(tam); return k == null ? tam : k < 1 ? Math.round(k * 1000) + " g" : fmtKg(k) + " kg"; }
    function leerKg(txt) { var v = parseFloat(String(txt || "").replace(",", ".").replace(/[^\d.]/g, "")); return v > 0 ? v : 0; }
    function precioTam(p, tam) { var x = (p.tam || []).filter(function (y) { return y[0] === tam; })[0]; return x ? x[1] : 0; }
    function fmtKg(n) { return String(Math.round(n * 100) / 100).replace(".", ","); }
    function fmtCuartos(q) { var e = Math.floor(q / 4), f = ["", "¼", "½", "¾"][q % 4]; return (e || !f ? String(e) : "") + f; }
    function descPartes(q) { var m = Math.floor(q / 2), c = q % 2, r = []; if (m) r.push(m + " × ½"); if (c) r.push(c + " × ¼"); return r.join(" + "); }
    function descPartes2(q, solo4) { return solo4 ? q + " × ¼ kg" : descPartes(q).replace(/½/g, "½ kg").replace(/¼/g, "¼ kg"); }
    function cuartosDe(ls) { return ls.reduce(function (a, l) { return a + l.cant * (l.tam === "1/2 kg" ? 2 : 1); }, 0); }
    var NOTA_PESO = "Si no hay de ½, se entrega en ¼.";
    function prodDe(id) { return S.prods.filter(function (x) { return x.id === id; })[0]; }
    function grupoPeso(l) { return ""; }   // cada presentación es su propia línea (las salsas se eligen en la ventanita)
    function agrupar() {
      var r = [], vistos = {};
      S.carro.forEach(function (l) {
        var g = grupoPeso(l);
        if (!g) { r.push({ l: l, ls: [l], g: "" }); return; }
        if (vistos[g]) return; vistos[g] = 1;
        r.push({ l: l, ls: S.carro.filter(function (x) { return grupoPeso(x) === g; }), g: g });
      });
      return r;
    }
    function ponerLinea(p, tam, cant) {   // fija la cantidad de la línea (id, tam); 0 la quita
      var ex = S.carro.filter(function (l) { return l.id === p.id && (l.tam || "") === tam; })[0];
      if (ex) { if (cant > 0) ex.cant = cant; else S.carro.splice(S.carro.indexOf(ex), 1); return; }
      if (cant > 0) S.carro.push({ id: p.id, nombre: p.nombre, sku: p.sku, unidad: p.unidad, unit: precioTam(p, tam), tam: tam, cant: cant });
    }
    function soloCuartos(id) { return S.carro.some(function (l) { return l.id === id && l.solo4; }); }
    function fijarCuartos(p, q, solo4) {
      if (solo4 == null) solo4 = soloCuartos(p.id);
      q = Math.max(0, Math.min(200, q));
      if (solo4) { ponerLinea(p, "1/2 kg", 0); ponerLinea(p, "1/4 kg", q); }
      else { ponerLinea(p, "1/2 kg", Math.floor(q / 2)); ponerLinea(p, "1/4 kg", q % 2); }
      S.carro.forEach(function (l) { if (l.id === p.id) l.solo4 = !!solo4; });
    }
    /* ---------- agregar al carrito ---------- */
    var enfocarKg = null;
    function variasPresentaciones(p) { return !!(p && (LOCAL || p.seccion === "tienda") && p.tam && p.tam.length > 1); }
    function elegirPresentacion(p) {
      var chips = h("div", "cj-chips cj-pres1");
      p.tam.forEach(function (x) {
        var tam = x[0], precio = Number(x[1]);
        var opcion = btn(presTxt(tam) + " · " + L.soles(precio), "", function () {
          cerrarHoja();
          var actual = S.carro.find(function (l) { return l.id === p.id && l.tam === tam; });
          ponerLinea(p, tam, Math.min(999, (actual ? actual.cant : 0) + 1)); cambioCarro();   // un toque = +1; la cantidad se ajusta en el carrito
        });
        if (LOCAL) {
          opcion.appendChild(h("small", "", textoStock(p, tam)));
          var stock = stockDe(p, tam);
          opcion.disabled = stock != null && stock <= 0;
        }
        chips.appendChild(opcion);
      });
      abrirHoja(p.nombre, [chips], [btn("Cancelar", "", cerrarHoja)]);
    }
    function minus(n) { n = String(n || ""); return /^(Salsa Alfredo)$/.test(n) ? "salsa Alfredo" : n.charAt(0).toLowerCase() + n.slice(1); }
    /* peso para leer: 0,25 → ¼ kg · 0,5 → ½ kg · 1,5 → 1 ½ kg · 10 → 10 kg */
    function pesoTxt(kg) {
      var q = Math.round(kg * 4);
      if (Math.abs(q / 4 - kg) < 1e-9) { var e = Math.floor(q / 4), f = ["", "¼", "½", "¾"][q % 4]; return (e ? e + (f ? " " : "") : "") + f + " kg"; }
      return fmtKg(kg) + " kg";
    }
    function agregar(p, tam) {
      if (LOCAL && agotado(p)) return;
      if (!tam && variasPresentaciones(p)) { elegirPresentacion(p); return; }
      if (!tam) tam = tamDefecto(p);
      var unit = p.precio;
      if (tam) unit = (p.tam.filter(function (t) { return t[0] === tam; })[0] || [0, 0])[1];
      if (p.unidad !== "unid") {   // venta a granel: se agrega 1 y se escribe el peso en el carrito
        var exG = S.carro.filter(function (l) { return l.id === p.id && (l.tam || "") === (tam || ""); })[0];
        if (!exG) { exG = { id: p.id, nombre: p.nombre, sku: p.sku, unidad: p.unidad, unit: unit, tam: tam || "", cant: 1 }; S.carro.push(exG); }
        enfocarKg = exG; cambioCarro(); return;
      }
      var ex = S.carro.filter(function (l) { return l.id === p.id && (l.tam || "") === (tam || ""); })[0];
      if (ex) ex.cant = Math.min(99, ex.cant + 1);
      else S.carro.push({ id: p.id, nombre: p.nombre, sku: p.sku, unidad: p.unidad, unit: unit, tam: tam || "", cant: 1 });
      cambioCarro();
    }
    /* comprobante impreso antes de cobrar: se recuerda la firma del carrito que se imprimió */
    var K_IMP_T = "pg-cajero-impreso" + (RESTR ? "-local" : "");
    S.impFirma = leer(K_IMP_T, "");
    function firmaCarro() { return S.carro.map(function (l) { return l.id + "|" + (l.tam || "") + "|" + l.cant; }).join(","); }
    function carroImpreso() { return !!S.carro.length && S.impFirma === firmaCarro(); }
    function imprimirComprobante() {
      if (S.imprimiendo || !S.carro.length) return;
      S.imprimiendo = true; pintarCarrito();
      var firma = firmaCarro();
      llamar({ op: "precuenta", items: S.carro.map(function (l) { var o = { id: l.id, cant: l.cant }; if (l.tam) o.tam = l.tam; return o; }) }).then(function (r) {
        if (!r || !r.ok) { toast((r && r.error) || "No se pudo imprimir.", "mal"); return; }
        S.impFirma = firma; guardar(K_IMP_T, firma);
        toast(r.viva === false ? "En cola: sale cuando la impresora del local esté conectada" : "Comprobante impreso", "ok");
      }).catch(function () { toast("Sin conexión: no se imprimió. Vuelve a intentar.", "mal"); })
        .then(function () { S.imprimiendo = false; if (S.vista === "vender") pintarCarrito(); });
    }
    function cambioCarro() { S.pend = null; guardarCarro(); if (S.vista === "vender") pintarCarrito(); }

    /* ---------- búsqueda: Enter agrega el producto si queda uno solo (sin lector de códigos ni cámara) ---------- */
    doc.addEventListener("keydown", function (e) {
      if (!doc.body.contains(raiz) || S.vista !== "vender" || hojaAct) return;
      if (e.key === "Enter" && e.target === inBus) {
        e.preventDefault();
        var q = inBus.value.trim(); if (!q) return;
        var r = L.buscar(S.prods, q, 2);
        if (r.length === 1 && (!LOCAL || !agotado(r[0]))) { S.q = ""; inBus.value = ""; agregar(r[0]); pintarProds(); } else if (!r.length) { pitar(); toast("No hay productos con \"" + q + "\".", "mal"); }
      }
    });

    /* ---------- carrito ---------- */
    function pintarCarrito() {
      carrito.innerHTML = "";
      var box = h("div", "cj-lineas");
      if (!S.carro.length) box.appendChild(h("p", "cj-vacio", "Busca o toca un producto para empezar."));
      agrupar().forEach(function (gr) {
        var l = gr.l, ls = gr.ls, grp = gr.g, i = S.carro.indexOf(l);
        var f = h("div", "cj-l"), t = h("div", "t"), pr0 = prodDe(l.id), pm = modoPres(pr0);
        var sub = ls.reduce(function (a, x) { return a + L.subtotal(x.unit, x.cant); }, 0);
        var ed = h("div", "ed");   // edición de la línea: − / +, presentación y peso en kg
        function paso(txt, etq, fn) { var b = btn(txt, "", fn); b.setAttribute("aria-label", etq); return b; }
        function campoKg(valor, alFijar, etq) {
          var w = h("label", "kg"), inp = h("input"); inp.type = "text"; inp.setAttribute("inputmode", "decimal"); inp.value = valor ? fmtKg(valor) : ""; inp.setAttribute("aria-label", etq || "Peso en kg");
          inp.addEventListener("change", function () { var v = leerKg(inp.value); if (v > 0) alFijar(v); else { inp.value = valor ? fmtKg(valor) : ""; } });
          inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); inp.blur(); } });
          inp.addEventListener("focus", function () { setTimeout(function () { try { inp.select(); } catch (e) {} }, 0); });
          w.appendChild(inp); w.appendChild(h("span", "", "kg")); return w;
        }
        if (grp) {   // salsas: ½ kg y ¼ kg (el sistema arma el peso con esos paquetes)
          var gp = pr0 || { id: l.id }, q0 = cuartosDe(ls), s4 = soloCuartos(l.id), st = s4 ? 1 : 2;
          t.appendChild(h("b", "", l.nombre));
          t.appendChild(h("span", "", fmtKg(q0 / 4) + " kg · " + descPartes2(q0, s4)));
          ed.appendChild(paso("−", "Quitar " + (s4 ? "¼" : "½") + " kg", function () { fijarCuartos(gp, q0 - st, s4); cambioCarro(); }));
          ed.appendChild(h("output", "", s4 ? q0 + " × ¼" : fmtCuartos(q0) + " kg"));
          ed.appendChild(paso("+", "Agregar " + (s4 ? "¼" : "½") + " kg", function () { fijarCuartos(gp, q0 + st, s4); cambioCarro(); }));
          var pres = h("div", "pres");
          [["1/2 kg", false], ["1/4 kg", true]].forEach(function (o) { pres.appendChild(btn(presTxt(o[0]), s4 === o[1] ? "on" : "", function () { if (s4 !== o[1]) { fijarCuartos(gp, q0, o[1]); cambioCarro(); } })); });
          ed.appendChild(pres);
          ed.appendChild(campoKg(q0 / 4, function (v) { fijarCuartos(gp, Math.max(1, Math.round(v * 4)), s4); cambioCarro(); }, "Peso total en kg"));
        } else if (l.unidad === "unid" && l.tam && kgDe(l.tam) && !variasPresentaciones(pr0)) {   // paquetes: primero el peso y luego el producto («1 kg de lasaña de carne»)
          var kgU = kgDe(l.tam), tb = h("b", "pt");
          var pk = h("button", "pk", pesoTxt(l.cant * kgU)); pk.type = "button"; pk.title = "Tocar para escribir el peso";
          pk.addEventListener("click", function () {
            var inp = h("input", "pk-in"); inp.type = "text"; inp.setAttribute("inputmode", "decimal"); inp.value = fmtKg(l.cant * kgU); inp.setAttribute("aria-label", "Peso total en kg");
            var listo = false;
            function fijar() { if (listo) return; listo = true; var v = leerKg(inp.value); if (v > 0) l.cant = Math.max(1, Math.min(999, Math.round(v / kgU))); cambioCarro(); }
            inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); fijar(); } if (e.key === "Escape") { listo = true; cambioCarro(); } });
            inp.addEventListener("blur", fijar);
            pk.replaceWith(inp); var kgl = h("span", "pk-u", " kg"); inp.after(kgl); inp.focus(); inp.select();
          });
          tb.appendChild(pk); tb.appendChild(doc.createTextNode(" de " + minus(l.nombre)));
          t.appendChild(tb);
          t.appendChild(h("span", "", l.cant + (l.cant === 1 ? " paquete" : " paquetes") + " de " + presTxt(l.tam) + " · " + L.soles(l.unit) + " c/u"));
          ed.appendChild(paso("−", "Quitar un paquete", function () { if (l.cant > 1) l.cant--; else S.carro.splice(S.carro.indexOf(l), 1); cambioCarro(); }));
          ed.appendChild(h("output", "", String(l.cant)));
          ed.appendChild(paso("+", "Agregar un paquete", function () { l.cant = Math.min(999, l.cant + 1); cambioCarro(); }));
          if (pr0 && pr0.tam && pr0.tam.length > 1) {
            var pr2 = h("div", "pres");
            pr0.tam.forEach(function (tt) { pr2.appendChild(btn(presTxt(tt[0]), tt[0] === l.tam ? "on" : "", function () {
              if (tt[0] === l.tam) return;
              var otra = S.carro.filter(function (y) { return y !== l && y.id === l.id && y.tam === tt[0]; })[0];
              if (otra) { otra.cant = Math.min(999, otra.cant + l.cant); S.carro.splice(S.carro.indexOf(l), 1); } else { l.tam = tt[0]; l.unit = tt[1]; }
              cambioCarro();
            })); });
            ed.appendChild(pr2);
          }
        } else if (l.unidad === "unid") {
          t.appendChild(h("b", "", l.nombre + (l.tam ? " (" + presTxt(l.tam) + ")" : "")));
          t.appendChild(h("span", "", l.cant + " × " + L.soles(l.unit)));
          ed.appendChild(paso("−", "Quitar uno", function () { if (l.cant > 1) l.cant--; else S.carro.splice(S.carro.indexOf(l), 1); cambioCarro(); }));
          ed.appendChild(h("output", "", String(l.cant)));
          ed.appendChild(paso("+", "Agregar uno", function () { l.cant = Math.min(99, l.cant + 1); cambioCarro(); }));
        } else {   // a granel (kg, g, lt): peso escrito en el carrito
          t.appendChild(h("b", "", l.nombre + (l.tam ? " (" + presTxt(l.tam) + ")" : "")));
          t.appendChild(h("span", "", L.fmtCant(l.cant, l.unidad) + " × " + L.soles(l.unit) + "/" + l.unidad));
          var gw = h("label", "kg"), gi = h("input"); gi.type = "text"; gi.setAttribute("inputmode", "decimal"); gi.value = String(l.cant).replace(".", ","); gi.setAttribute("aria-label", "Cantidad en " + l.unidad);
          gi.addEventListener("change", function () { var q = L.parsearCantidad(gi.value, l.unidad, l.unidad); if (q && q <= (l.unidad === "g" ? 50000 : 50)) { l.cant = q; cambioCarro(); } else gi.value = String(l.cant).replace(".", ","); });
          gi.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); gi.blur(); } });
          gw.appendChild(gi); gw.appendChild(h("span", "", l.unidad)); ed.appendChild(gw);
          if (enfocarKg === l) { enfocarKg = null; setTimeout(function () { gi.focus(); gi.select(); }, 30); }
        }
        if (LOCAL) {
          var atajos = l.unidad === "unid" ? [1, 3, 6] : l.unidad === "g" ? [250, 500, 1000] : [0.25, 0.5, 1];
          atajos.forEach(function (n) {
            var etiqueta = L.fmtCant(n, l.unidad);
            var b = btn(etiqueta, "peso", function () { l.cant = n; cambioCarro(); });
            b.setAttribute("aria-label", "Fijar " + etiqueta + " de " + l.nombre);
            var stock = stockDe(pr0, l.tam);
            b.disabled = stock != null && n > stock;
            ed.appendChild(b);
          });
        }
        f.appendChild(t);
        f.appendChild(ed);
        f.appendChild(h("div", "s", L.soles(L.r2(sub))));
        var x = btn("✕", "", function () { ls.forEach(function (y) { S.carro.splice(S.carro.indexOf(y), 1); }); cambioCarro(); }); x.setAttribute("aria-label", "Quitar de la venta"); f.appendChild(x);
        box.appendChild(f);
      });
      carrito.appendChild(box);
      var tot = h("div", "cj-tot"), m = h("div", "m"), u = agrupar().length;
      m.appendChild(h("small", "", u + (u === 1 ? " línea" : " líneas")));
      m.appendChild(doc.createTextNode(L.soles(L.totalCarro(S.carro))));
      tot.appendChild(m);
      if (!RESTR) tot.appendChild(btn(S.cliente ? (S.cliente.nombre || S.cliente.empresa || S.cliente.celular) : "Cliente", "cj-cli", abrirCliente));
      // panel del local (Piero 5-dic): sin «Vaciar» (basta la ✕) ni «Es delivery» en la barra: delivery va como opción al registrar
      if (u && !RESTR) tot.appendChild(btn("Vaciar", "", function () { if (root.confirm("¿Vaciar la venta?")) { S.carro = []; cambioCarro(); } }));
      if (u && !RESTR) tot.appendChild(btn("Es delivery", "cj-del-b", abrirDelivery));
      /* REGLA R34: primero «🖨 Imprimir comprobante» (grande); recién impreso ESE carrito aparece «Cobrar». Si el carrito cambia, se vuelve a imprimir. */
      if (LOCAL) {
        var cobrar = btn("Cobrar", "cj-go", abrirCobro);
        cobrar.disabled = !u || !S.cargado;
        tot.appendChild(cobrar);
        if (S.metodos.indexOf("Efectivo") >= 0) {
          var exacto = btn("Efectivo exacto", "btn cj-exacto", function () {
            registrarLocal({ op: "venta", items: itemsVenta(), metodo: "Efectivo", totalMostrado: L.totalCarro(S.carro), sinTicket: true }, exacto);
          });
          exacto.disabled = cobrar.disabled;
          tot.appendChild(exacto);
        }
      } else if (RESTR) {   // panel del local (Piero 4-dic): «Registrar» directo, sin gastar papel; imprimir queda como opción
        var gr = btn("✓ Registrar", "cj-go cj-go--fijo", abrirCobro); gr.disabled = !u; tot.appendChild(gr);   // un solo botón fijo; imprimir es una casilla al registrar
      } else if (u && !carroImpreso()) {
        var bi = btn(S.imprimiendo ? "Imprimiendo…" : "Imprimir comprobante", "cj-go cj-imp", imprimirComprobante); bi.disabled = !!S.imprimiendo; tot.appendChild(bi);
      } else {
        var go = btn("Cobrar", "cj-go", abrirCobro); go.disabled = !u; tot.appendChild(go);
      }
      carrito.appendChild(tot);
    }

    /* ---------- clientes: buscador con autocompletado (servidor: op cbuscar; panel local: mz l_cbuscar) ---------- */
    function buscarCli(q) { return llamar({ op: "cbuscar", q: q }).then(function (r) { return r && r.ok ? (Array.isArray(r.r) ? r.r : r.clientes || []) : []; }); }
    function cajaBuscador(alElegir) {
      var B = root.PG_CLIENTES;
      if (B && B.buscador) return B.buscador(buscarCli, alElegir, "Buscar cliente: nombre, empresa, celular o RUC");
      return h("span");
    }
    function celular(v) { return String(v || "").replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, ""); }
    /* ---------- cobrar: método (4 botones) + comprobante en el mismo paso. Sin montos ni vuelto: el servidor calcula el total y arma el pago. ---------- */
    function itemsVenta() {
      return S.carro.map(function (l) {
        var it = { id: l.id, cant: l.cant };
        if (l.tam) it.tam = l.tam;
        return it;
      });
    }
    function registrarLocal(carga, boton) {
      var invalida = carga.items.find(function (l) {
        var p = prodDe(l.id), stock = stockDe(p, l.tam);
        return !p || agotado(p) || (stock != null && l.cant > stock);
      });
      if (invalida) { toast("Revisa la disponibilidad de " + ((prodDe(invalida.id) || {}).nombre || invalida.id) + ".", "mal"); return; }
      if (!(carga.totalMostrado > 0)) { toast("El total debe ser mayor que cero.", "mal"); return; }

      // Si la caja anterior ya intentó enviar este carrito, conserva su identificador.
      var previa = leer("pg-cajero-pend", null);
      var anterior;
      if (previa) {
        try { anterior = JSON.parse(previa.firma); } catch (e) { /* formato anterior ilegible */ }
      }
      carga.cid = anterior && JSON.stringify(anterior.items) === JSON.stringify(carga.items) ? previa.cid : L.nuevoCid();
      boton.disabled = true;
      ctx.cobrarLocal(carga, function () {
        S.carro = []; guardarCarro(); S.pend = null; guardar("pg-cajero-pend", null);
        S.q = ""; S.cliente = null; guardar("pg-cajero-cliente", null);
        S.impFirma = ""; guardar(K_IMP_T, "");
        cerrarHoja(); pintar();
      }).then(function (r) {
        if (!r || !r.ok) { boton.disabled = false; toast((r && r.error) || "Revisa la venta en la cola.", "mal"); return; }
        if (!r.repetida && !r.repetido) {
          new Set(carga.items.map(function (l) { return l.id; })).forEach(function (id) {
            frecuentes[id] = (frecuentes[id] || 0) + 1;
          });
          guardar(K_FREQ, frecuentes);
        }
        var avisos = avisosComp(r, !!carga.comp), fallo = avisos.find(function (a) { return !a.ok; });
        var detalle = fallo || avisos[0];
        var vuelto = r.venta && r.venta.vuelto > 0 ? " · Vuelto " + L.soles(r.venta.vuelto) : "";
        toast("Venta registrada" + vuelto + (detalle ? " · " + detalle.texto : ""), fallo ? "mal" : "ok");
        cargar().then(trasCarga);
      }).catch(function (e) {
        boton.disabled = false;
        toast(e.message || "Revisa la venta en la cola.", "mal");
      });
    }
    function abrirCobro() {
      var sub = L.totalCarro(S.carro), dTipo = "", dVal = null, dMot = null, metodo = "", compTipo = "", compToco = false, compAuto = false;
      var cuerpoH = [], err = h("div", "cj-err"), totalTxt = h("div", "cj-res ok");
      var ok = btn(RESTR && !LOCAL ? "✓ Registrar venta" : "Confirmar venta", "ok", enviar);
      var chkImp = null;
      if (RESTR && !carroImpreso()) { chkImp = h("input"); chkImp.type = "checkbox"; }
      var bloqueDesc = h("div"), btnDesc = btn("＋ Descuento", "", function () { mostrarDesc(true); btnDesc.remove(); });
      function mostrarDesc(foco) {
        var chips = h("div", "cj-chips");
        [["desc_pct", "%"], ["desc_monto", "S/ menos"], ["precio_final", "Precio final"]].forEach(function (t) {
          var b = btn(t[1], t[0] === dTipo ? "on" : "", function () { dTipo = t[0]; Array.prototype.forEach.call(chips.children, function (x) { x.classList.toggle("on", x === b); }); recalcular(); });
          chips.appendChild(b);
        });
        dVal = entrada("text", "Valor"); dVal.setAttribute("inputmode", "decimal"); dVal.addEventListener("input", recalcular);
        dMot = entrada("text", "Motivo (obligatorio)"); dMot.setAttribute("maxlength", "120"); dMot.addEventListener("input", recalcular);
        bloqueDesc.appendChild(chips); bloqueDesc.appendChild(dVal); bloqueDesc.appendChild(h("div", "", "")); bloqueDesc.appendChild(dMot);
        dTipo = "desc_pct"; chips.children[0].classList.add("on");
        if (foco) setTimeout(function () { dVal.focus(); }, 30);
        recalcular();
      }
      function totalActual() {
        if (!dTipo) return { ok: true, total: sub, desc: 0 };
        var d = L.descuento(sub, dTipo, dVal.value, S.descMax);
        if (d.ok && (dMot.value || "").trim().length < 3) return { ok: false, total: d.total, desc: d.desc, error: "Escribe el motivo del descuento.", d: d };
        return d;
      }
      /* método de pago */
      var pag = h("div"), grilla = h("div", "cj-metodos");
      pag.appendChild(h("label", "", "Método de pago"));
      var credito = ctx.camposCredito ? ctx.camposCredito() : null;
      S.metodos.concat(credito ? ["Crédito"] : []).forEach(function (m) {
        var b = btn(m, "cj-met", function () {
          metodo = m; if (credito) credito.nodo.hidden = m !== "Crédito"; Array.prototype.forEach.call(grilla.children, function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
          // con tarjeta va comprobante (Piero 5-dic): se marca Boleta si aún no eligió; se puede cambiar
          if (/tarjeta/i.test(m) && !compTipo && !compToco && cChips && cChips.children[1]) { compAuto = true; cChips.children[1].click(); compAuto = false; }
          recalcular();
        });
        b.setAttribute("aria-pressed", "false"); grilla.appendChild(b);
      });
      var recibido = entrada("text", "Efectivo exacto si se deja vacío");
      recibido.inputMode = "decimal";
      recibido.setAttribute("aria-label", "Efectivo recibido");
      recibido.addEventListener("input", recalcular);
      var vueltoTxt = h("output");
      var vueltoCampo = campo("Efectivo recibido", recibido);
      vueltoCampo.appendChild(vueltoTxt);
      pag.appendChild(grilla);
      if (LOCAL) pag.appendChild(vueltoCampo);
      if (credito) pag.appendChild(credito.nodo);
      /* comprobante */
      var cliSel = null, fTel = entrada("tel", "Celular del cliente (opcional, 9 dígitos)"); fTel.setAttribute("inputmode", "numeric"); fTel.setAttribute("maxlength", "11");
      var bc = h("div", "cj-cli2"); bc.appendChild(h("label", "", "Cliente (opcional)"));
      bc.appendChild(cajaBuscador(function (c) {
        cliSel = c; fTel.value = celular(c.tel);
        if (c.doc) { var fac = String(c.doc).length === 11, bt = cChips.children[fac ? 2 : 1]; if (bt) bt.click(); fDoc.value = c.doc; fNom.value = c.razon || c.nombre || ""; fDir.value = c.dir_fiscal || ""; }
        if (c.correo) fMail.value = c.correo;
        if (!c.doc && c.nombre) fNom.value = c.nombre;
        recalcular(); toast("Cliente: " + (c.nombre || c.razon || c.tel), "ok");
      }));
      bc.appendChild(fTel);
      var cb = h("div"), cChips = h("div", "cj-chips"), cForm = h("div");
      cb.appendChild(h("label", "", "Comprobante"));
      var fDoc = entrada("text"), fNom = entrada("text"), fDir = entrada("text"), fMail = entrada("email");
      fDoc.setAttribute("inputmode", "numeric"); fDoc.setAttribute("autocomplete", "off"); fMail.setAttribute("autocomplete", "off");
      fNom.setAttribute("maxlength", "120"); fDir.setAttribute("maxlength", "160");
      [fDoc, fNom, fDir, fMail].forEach(function (i) { i.addEventListener("input", recalcular); });
      fDoc.addEventListener("input", function () { var v = fDoc.value.replace(/\D/g, "").slice(0, compTipo === "Factura" ? 11 : 8); if (v !== fDoc.value) fDoc.value = v; });
      var docUlt = "";   // DNI/RUC completo → nombre o razón social automáticos (panel local: window.PG_DOC)
      fDoc.addEventListener("input", function () {
        var n = fDoc.value.replace(/\D/g, ""); if (n === docUlt || !root.PG_DOC || (n.length !== 8 && n.length !== 11)) return; docUlt = n;
        root.PG_DOC(n).then(function (r) { if (!r || !r.ok || fDoc.value.replace(/\D/g, "") !== n) { if (r && !r.ok) toast(r.error || "No se encontró ese documento.", "mal"); return; } fNom.value = r.razon || r.nombre || fNom.value; if (r.direccion && !fDir.value) fDir.value = r.direccion; recalcular(); });
      });
      [["", "Sin comprobante"], ["Boleta", "Boleta"], ["Factura", "Factura"]].forEach(function (t) {
        var b = btn(t[1], t[0] === compTipo ? "on" : "", function () {
          compTipo = t[0]; if (!compAuto) compToco = true; Array.prototype.forEach.call(cChips.children, function (x) { x.classList.toggle("on", x === b); });
          pintarForm(); recalcular();
        });
        cChips.appendChild(b);
      });
      function pintarForm() {
        cForm.innerHTML = ""; fDoc.value = fDoc.value.replace(/\D/g, "").slice(0, compTipo === "Factura" ? 11 : 8);
        if (!compTipo) return;
        var fact = compTipo === "Factura";
        fDoc.placeholder = fact ? "11 dígitos" : "8 dígitos";
        fNom.placeholder = fact ? "Nombre de la empresa" : "Nombre (opcional)"; fMail.placeholder = "correo@ejemplo.com (opcional)"; fDir.placeholder = "Dirección fiscal (opcional)";
        cForm.appendChild(campo(fact ? "RUC" : "DNI" + (sub > 700 ? " (obligatorio si supera S/ 700)" : " (opcional)"), fDoc));
        cForm.appendChild(campo(fact ? "Razón social" : "Nombre", fNom));
        if (fact) cForm.appendChild(campo("Dirección", fDir));
        cForm.appendChild(campo("Correo", fMail));
      }
      cb.appendChild(cChips); cb.appendChild(cForm);
      function datosComp() { return { tipo: compTipo, doc: fDoc.value.replace(/\D/g, ""), razon: fNom.value.trim(), direccion: fDir.value.trim(), correo: fMail.value.trim() }; }
      function recalcular() {
        var t = totalActual();
        var total = t.ok ? t.total : (t.d && t.d.ok ? t.d.total : sub);
        totalTxt.textContent = "TOTAL " + L.soles(total) + (t.desc ? "  (descuento " + L.soles(t.desc) + ")" : "");
        var v = L.validarComp(datosComp(), total);
        var efectivo = LOCAL && metodo === "Efectivo";
        vueltoCampo.hidden = !efectivo;
        var monto = recibido.value.trim() ? Number(recibido.value.replace(",", ".")) : total;
        var pagoOk = !efectivo || (Number.isFinite(monto) && monto <= 200000 && L.r2(monto) >= total);
        vueltoTxt.textContent = efectivo && pagoOk ? "Vuelto " + L.soles(L.r2(monto - total)) : "";
        ok.disabled = !(t.ok && metodo && v.ok && pagoOk);
        err.textContent = !t.ok ? t.error : !v.ok ? v.error : !pagoOk ? "Revisa el efectivo recibido." : "";
        return { t: t, total: total };
      }
      cuerpoH.push(totalTxt); if (!RESTR) cuerpoH.push(btnDesc, bloqueDesc); cuerpoH.push(pag, bc, cb);
      if (chkImp) { var lbImp = h("label", "cj-chk"); lbImp.appendChild(chkImp); lbImp.appendChild(doc.createTextNode(" Imprimir ticket")); cuerpoH.push(lbImp); }
      var bDel = RESTR ? btn("Es delivery (cambiar a pedido con dirección)", "cj-del-b cj-del-op", function () { if (ok.disabled && ok.textContent === "Guardando…") return; cerrarHoja(); abrirDelivery(); }) : null;
      if (bDel) cuerpoH.push(bDel);
      cuerpoH.push(err);
      abrirHoja((RESTR && !LOCAL ? "Registrar · " : "Cobrar · ") + L.soles(sub), cuerpoH, [btn("Volver", "", cerrarHoja), ok]);
      recalcular();

      function enviar() {
        var calculo = recalcular(); if (ok.disabled) return;
        var carga = { op: "venta", items: itemsVenta(), metodo: metodo };
        if (metodo === "Crédito") {
          carga.credito = credito && credito.leer();
          if (!carga.credito) { err.textContent = "Completa los datos del crédito."; return; }
        }
        if (dTipo) carga.descuento = { tipo: dTipo, valor: dVal.value, motivo: dMot.value.trim() };
        if (compTipo) carga.comp = datosComp();
        if (carroImpreso()) carga.sinTicket = true;   // ya se imprimió antes de cobrar: que no salga otra vez
        else if (RESTR && !(chkImp && chkImp.checked)) carga.sinTicket = true;   // panel local: registrar sin imprimir salvo que lo marque
        var tel = celular(fTel.value);
        if (/^9\d{8}$/.test(tel) || cliSel) {   // ficha del cliente: se guarda al confirmar (nuevo o existente)
          carga.cliente = { tel: /^9\d{8}$/.test(tel) ? tel : celular(cliSel && cliSel.tel), nombre: (cliSel && cliSel.nombre) || (compTipo !== "Factura" ? fNom.value.trim() : "") || "",
            correo: fMail.value.trim() || (cliSel && cliSel.correo) || "", doc: fDoc.value.replace(/\D/g, "") || (cliSel && cliSel.doc) || "",
            razon: compTipo === "Factura" ? fNom.value.trim() : (cliSel && cliSel.razon) || "", dir_fiscal: fDir.value.trim() || (cliSel && cliSel.dir_fiscal) || "" };
        }
        if (LOCAL) {
          carga.totalMostrado = calculo.total;
          if (metodo === "Efectivo" && recibido.value.trim()) {
            carga.pagos = [{ metodo: metodo, monto: L.r2(Number(recibido.value.replace(",", "."))) }];
          }
          registrarLocal(carga, ok);
          return;
        }
        var snapCli = S.cliente, snapLin = S.carro.map(function (l) { return { id: l.id, nombre: l.nombre, unidad: l.unidad, tam: l.tam || "", cant: l.cant, kilos: L.kilosDe(l), subtotal: L.subtotal(l.unit, l.cant) }; });
        var firma = JSON.stringify(carga);
        if (!S.pend) S.pend = leer("pg-cajero-pend", null);   // sobrevive a recargar: si la respuesta se perdió, el reintento usa el mismo cid
        // el cid se mantiene hasta que el servidor confirme (aunque cambie un dato): si la venta ya entró, el servidor la reconoce y no la duplica
        if (!S.pend) { S.pend = { firma: firma, cid: L.nuevoCid() }; guardar("pg-cajero-pend", S.pend); }
        carga.cid = S.pend.cid;
        ok.disabled = true; ok.textContent = "Guardando…"; err.textContent = ""; if (bDel) bDel.disabled = true;
        llamar(carga).then(function (rs) {
          if (!rs.ok) { ok.textContent = "Confirmar venta"; ok.disabled = false; if (bDel) bDel.disabled = false; err.textContent = rs.error || "No se pudo guardar."; if (/otros datos/.test(rs.error || "")) { S.pend = null; guardar("pg-cajero-pend", null); } return; }
          if (snapCli) { rs.venta.cliente = snapCli; registrarSalida(carga.cid, rs.venta.id, snapCli, snapLin); }
          S.carro = []; guardarCarro(); S.pend = null; guardar("pg-cajero-pend", null); S.q = ""; S.cliente = null; guardar("pg-cajero-cliente", null); S.impFirma = ""; guardar(K_IMP_T, "");
          cerrarHoja(); if (rs.repetida) toast("Esa venta ya estaba registrada: no se duplicó.", "ok");
          pintar();
          /* REGLA (Piero 28-nov): después de cobrar NO se abre otra pantalla (recibo / reimprimir / cerrar). El ticket sale solo
             por la impresora del local; aquí solo un aviso corto. Si el comprobante falló, el aviso lo dice (la venta igual quedó). */
          var avs = avisosComp(rs, !!compTipo), mal = avs.filter(function (a) { return !a.ok; })[0], bien = avs.filter(function (a) { return a.ok; })[0];
          if (mal) toast("✓ Compra registrada · " + mal.texto, "mal");
          else toast("✓ Compra registrada" + (bien ? " · " + bien.texto : ""), "ok");
          if (S.vista === "vender") setTimeout(function () { if (inBus) inBus.focus(); }, 50);
        }).catch(function () { ok.textContent = "Confirmar venta"; ok.disabled = false; err.textContent = "Sin conexión. Toca de nuevo \"Confirmar venta\": si la venta ya se guardó, no se duplica."; });
      }
    }
    /* «🛵 Es delivery»: la venta de mostrador pasa a ser un pedido de DELIVERY (mz:'externo') con los mismos productos y los datos del cliente */
    function abrirDelivery() {
      var st = { lat: null, lng: null, urb: "", r: null, pago: "", cid: L.nuevoCid() }, info = h("div", "cj-res"), err = h("div", "cj-err");
      var fNom = entrada("text", "Nombre del cliente"), fTel = entrada("tel", "9 dígitos"), fDir = entrada("text", "Calle, número, urbanización"), fRef = entrada("text", "Frente a…, color de la casa…");
      fTel.setAttribute("inputmode", "numeric"); fTel.setAttribute("maxlength", "11");
      var fCosto = entrada("number", "Solo si quieres otro costo"); fCosto.setAttribute("inputmode", "decimal"); fCosto.step = "0.5"; fCosto.min = "0";
      var B = root.PG_CLIENTES || {};
      function calcular() {
        var r = st.lat != null && B.costo ? B.costo("", { lat: st.lat, lng: st.lng }) : null; st.r = r;
        var man = fCosto.value.trim() !== "";
        info.className = "cj-res" + (r && r.ok ? " ok" : "");
        info.textContent = st.lat == null ? "Escribe la dirección y toca «Calcular envío»." :
          r && r.ok ? "Urbanización detectada: " + (st.urb || r.zona || "—") + (st.urb && r.zona && r.zona !== st.urb ? " (zona " + r.zona + ")" : "") + " · S/ " + r.costo + (man ? " · se usará el costo manual" : "") :
          (r && r.error) || "No se pudo calcular el envío: escribe el costo a mano.";
      }
      fDir.addEventListener("input", function () { st.lat = null; st.lng = null; st.urb = ""; calcular(); });
      fCosto.addEventListener("input", calcular);
      var bCalc = btn("Calcular envío", "", function () {
        var d = fDir.value.trim(); if (d.length < 5) { err.textContent = "Escribe la dirección completa."; return; }
        if (!B.geocodificar) { err.textContent = "No se pudo buscar en el mapa."; return; }
        bCalc.disabled = true; PG_SPINNER(bCalc); err.textContent = "";
        B.geocodificar(d).then(function (r) {
          bCalc.disabled = false; bCalc.textContent = "Calcular envío";
          if (!r) { err.textContent = "No encontré esa dirección en el mapa. Revisa calle y urbanización, o escribe el costo a mano."; return; }
          st.lat = r.lat; st.lng = r.lng; st.urb = r.urb; calcular();
        }).catch(function () { bCalc.disabled = false; bCalc.textContent = "Calcular envío"; err.textContent = "Sin conexión con el mapa."; });
      });
      var buscador = cajaBuscador(function (c) {
        fNom.value = c.nombre || c.razon || ""; fTel.value = celular(c.tel); if (c.dir_entrega) fDir.value = c.dir_entrega; if (c.referencia) fRef.value = c.referencia;
        if (c.lat != null && c.lat !== "" && c.lng != null && c.lng !== "") { st.lat = Number(c.lat); st.lng = Number(c.lng); st.urb = c.urb || ""; } else { st.lat = null; st.lng = null; st.urb = ""; }
        calcular();
      });
      var chips = h("div", "cj-chips");
      ["Yape", "Plin", "Transferencia"].forEach(function (m) { var b = btn(m, "", function () { st.pago = m; Array.prototype.forEach.call(chips.children, function (x) { x.classList.toggle("on", x === b); }); }); chips.appendChild(b); });
      var sub = L.totalCarro(S.carro);
      var ok = btn("Enviar delivery", "ok", function () {
        var tel = celular(fTel.value), nom = fNom.value.trim();
        if (nom.length < 2) { err.textContent = "Escribe el nombre del cliente."; fNom.focus(); return; }
        if (!/^9\d{8}$/.test(tel)) { err.textContent = "El celular debe tener 9 dígitos y empezar con 9."; fTel.focus(); return; }
        if (fDir.value.trim().length < 5) { err.textContent = "Escribe la dirección de entrega."; fDir.focus(); return; }
        if (!st.pago) { err.textContent = "Elige cómo paga (el delivery se paga por adelantado)."; return; }
        var body = { mz: "externo", t: TOKEN, tipo: "delivery", cid: st.cid, nombre: nom, telefono: tel, direccion: fDir.value.trim(), referencia: fRef.value.trim(), zona: "", pago: st.pago,
          items: S.carro.map(function (l) { var o = { id: l.id, cant: l.cant }; if (l.tam) o.tam = l.tam; return o; }), notas: "Venta de tienda enviada por delivery" };
        if (st.lat != null) { body.lat = st.lat; body.lng = st.lng; }
        if (fCosto.value.trim() !== "") { body.costoManual = Number(fCosto.value) || 0; body.costoForzado = true; }
        ok.disabled = true; ok.textContent = "Guardando…"; err.textContent = "";
        api(body).then(function (r) {
          if (!r || !r.ok) { ok.disabled = false; ok.textContent = "Enviar delivery"; err.textContent = (r && r.error) || "No se pudo guardar."; return; }
          cerrarHoja(); S.carro = []; S.pend = null; guardarCarro(); pintar();
          toast(r.repetido ? "Ese delivery ya estaba registrado: no se duplicó." : "Delivery #" + (r.numero || r.id || "") + " registrado" + (r.total != null ? " · " + L.soles(r.aCobrar != null ? r.aCobrar : r.total) : ""), "ok");
        }).catch(function () { ok.disabled = false; ok.textContent = "Enviar delivery"; err.textContent = "Sin conexión. Toca de nuevo: si ya se guardó, no se duplica."; });
      });
      var nodos = [h("p", "cj-hint", "Los " + S.carro.length + " producto(s) de esta venta (" + L.soles(sub) + ") salen como pedido de delivery."), buscador,
        campo("Nombre *", fNom), campo("Celular *", fTel), campo("Dirección *", fDir), campo("Referencia", fRef), bCalc, info, campo("Costo de envío a mano (S/)", fCosto),
        h("label", "", "Pago (por adelantado) *"), chips, err];
      abrirHoja("Venta por delivery", nodos, [btn("Volver", "", cerrarHoja), ok]);
      calcular();
    }
    /* Resultado del comprobante: [{ ok, texto }]. Si falla, la venta igual quedó guardada. */
    function avisosComp(rs, pidio) {
      var av = [], hayMal = false;
      (rs.comprobantes || []).forEach(function (c) {
        if (c && c.ok) av.push({ ok: true, texto: (c.tipo || "Comprobante") + " " + (c.numero || "") + " emitida" });
        else { hayMal = true; av.push({ ok: false, texto: "No se pudo emitir el comprobante: " + ((c && c.error) || "error desconocido") + ". La venta quedó guardada: puedes emitirlo en Comprobantes." }); }
      });
      if (rs.compError && !hayMal) { hayMal = true; av.push({ ok: false, texto: "No se pudo emitir el comprobante: " + rs.compError + ". La venta quedó guardada: puedes emitirlo en Comprobantes." }); }
      if (pidio && !av.length) av.push({ ok: false, texto: "No se recibió confirmación del comprobante. La venta quedó guardada: puedes emitirlo en Comprobantes." });
      if (hayMal || (pidio && !av.length)) pitar();
      return av;
    }

    /* ---------- recibo ---------- */
    function imprimir(texto) {
      var p = doc.getElementById("cj-print") || doc.body.appendChild(h("div")); p.id = "cj-print"; p.textContent = texto;
      var limpiar = function () { root.removeEventListener("afterprint", limpiar); if (p.parentNode) p.parentNode.removeChild(p); };
      root.addEventListener("afterprint", limpiar);
      root.print();
    }
    /* el ticket sale por la impresora del local con el mismo diseño del restaurante (servidor v69); sin window.print */
    function reimprimirVenta(v, b) {
      if (b) { b.disabled = true; b.textContent = "Enviando…"; }
      llamar({ op: "imprimir", id: v.id }).then(function (r) {
        if (b) { b.disabled = false; b.textContent = "Imprimir ticket"; }
        if (!r || !r.ok) { toast((r && r.error) || "No se pudo imprimir.", "mal"); return; }
        toast(r.viva === false ? "En cola: sale cuando la impresora del local esté conectada" : "Ticket enviado a la impresora", "ok");
      }).catch(function () { if (b) { b.disabled = false; b.textContent = "Imprimir ticket"; } toast("Sin conexión: no se imprimió.", "mal"); });
    }
    function compartir(texto) {
      if (root.navigator.share) { root.navigator.share({ text: texto }).catch(function () {}); return; }
      try { root.open("https://wa.me/?text=" + encodeURIComponent(texto), "_blank", "noopener"); } catch (e) { toast("No se pudo compartir.", "mal"); }
    }
    function copiar(texto) {
      try { root.navigator.clipboard.writeText(texto).then(function () { toast("Recibo copiado.", "ok"); }); } catch (e) { toast("No se pudo copiar.", "mal"); }
    }
    function verRecibo(v, nueva, avisos) {
      var texto = L.textoRecibo(v, S.negocio), pre = h("pre", "cj-rec", texto);
      var botones = [btn(nueva ? "Nueva venta" : "Cerrar", "ok", function () { cerrarHoja(); if (S.vista === "vender") setTimeout(function () { if (inBus) inBus.focus(); }, 50); })];
      var acc = h("div", "cj-acc");
      var bImp = btn("Imprimir ticket", "", function () { reimprimirVenta(v, bImp); });
      acc.appendChild(bImp);
      acc.appendChild(btn("Compartir", "", function () { compartir(texto); }));
      acc.appendChild(btn("Copiar", "", function () { copiar(texto); }));
      var nodos = [];
      (avisos || []).forEach(function (a) { nodos.push(h("div", "cj-aviso " + (a.ok ? "ok" : "mal"), (a.ok ? "✓ " : "⚠ ") + a.texto)); });
      nodos.push(pre, acc);
      if (!nueva && v.estado !== "Anulada") nodos.push(btn("Anular esta venta", "cj-del", function () { anularVenta(v); }));
      abrirHoja((nueva ? "✓ Venta registrada · " : "Venta ") + v.id, nodos, botones, function () { if (nueva && S.vista === "vender") pintarProds(); });
    }
    function anularVenta(v) {
      if (!S.anularCajero) { toast("Solo el administrador puede anular. Avísale desde el panel.", "mal"); return; }
      var mot = entrada("text", "Motivo (obligatorio)"), err = h("div", "cj-err");
      var ok = btn("Anular venta", "mal", function () {
        if (mot.value.trim().length < 3) { err.textContent = "Escribe el motivo."; return; }
        ok.disabled = true;
        llamar({ op: "anular", id: v.id, motivo: mot.value.trim() }).then(function (r) {
          if (!r.ok) { ok.disabled = false; err.textContent = r.error || "No se pudo anular."; return; }
          cerrarHoja(); toast("Venta anulada.", "ok"); cargarHist().then(pintar);
        }).catch(function () { ok.disabled = false; err.textContent = "Sin conexión."; });
      });
      abrirHoja("Anular " + v.id + " · " + L.soles(v.total), [campo("Motivo de la anulación", mot), err], [btn("Volver", "", function () { cerrarHoja(); verRecibo(v, false); }), ok]);
      setTimeout(function () { mot.focus(); }, 40);
    }

    /* ---------- por recoger ---------- */
    function pintarRecoger() {
      cuerpo.appendChild(h("p", "cj-hint", "Pedidos de la web para recoger que ya están listos" + (S.enCocina ? " · " + S.enCocina + " todavía en cocina" : "") + "."));
      if (!S.recoger.length) { cuerpo.appendChild(h("p", "cj-vacio", "No hay pedidos listos para recoger.")); }
      S.recoger.forEach(function (p) {
        var f = h("div", "cj-row"), t = h("div", "t");
        t.appendChild(h("b", "", "#" + (p.numDia || p.numero) + " · " + (p.nombre || "Cliente")));
        t.appendChild(h("span", "", p.detalle || ""));
        t.appendChild(h("span", "", L.soles(p.total) + (p.pago ? " · " + p.pago : "") + (p.pagoEstado ? " (" + p.pagoEstado + ")" : "") + (p.telefono ? " · " + p.telefono : "")));
        f.appendChild(t);
        var b = btn("Entregar", "cj-go", function () {
          if (!b.dataset.seguro) { b.dataset.seguro = "1"; b.textContent = "¿Seguro?"; setTimeout(function () { b.dataset.seguro = ""; b.textContent = "Entregar"; }, 3000); return; }
          b.disabled = true;
          llamar({ op: "entregar", numero: p.numero }).then(function (r) {
            if (!r.ok) { b.disabled = false; toast(r.error || "No se pudo entregar.", "mal"); return; }
            toast("✓ Pedido entregado.", "ok"); cargarRecoger().then(pintar);
          }).catch(function () { b.disabled = false; toast("Sin conexión.", "mal"); });
        });
        b.style.height = "48px"; b.style.fontSize = "15px"; f.appendChild(b);
        cuerpo.appendChild(f);
      });
    }

    /* ---------- hoy: historial y cierre ---------- */
    function kpi(etq, val) { var k = h("div", "cj-kpi"); k.appendChild(h("span", "", etq)); k.appendChild(h("b", "", val)); return k; }
    function pintarHoy() {
      if (!S.hist) { cuerpo.appendChild(PG_SPINNER(h("p", "cj-vacio"))); return; }
      var t = S.hist.totales, k = h("div", "cj-kpis");
      k.appendChild(kpi("Ventas", String(t.ventas))); k.appendChild(kpi("Total", L.soles(t.total)));
      k.appendChild(kpi("Efectivo", L.soles(t.efectivo))); k.appendChild(kpi("Yape", L.soles(t.yape)));
      k.appendChild(kpi("Plin", L.soles(t.plin))); k.appendChild(kpi("Tarjeta", L.soles(t.tarjeta))); k.appendChild(kpi("Transferencia", L.soles(t.transferencia)));
      if (t.anuladas) k.appendChild(kpi("Anuladas", String(t.anuladas)));
      cuerpo.appendChild(k);
      var acc = h("div", "cj-acc"); acc.appendChild(btn("Actualizar", "", function () { cargarHist().then(pintar); })); acc.appendChild(btn("Cerrar el día", "ok", abrirCierre));
      cuerpo.appendChild(acc);
      if (!S.hist.ventas.length) cuerpo.appendChild(h("p", "cj-vacio", "Todavía no hay ventas hoy."));
      S.hist.ventas.forEach(function (v) {
        var f = h("button", "cj-row" + (v.estado === "Anulada" ? " anulada" : "")), t2 = h("div", "t");
        f.type = "button";
        t2.appendChild(h("b", "", "N° " + v.numero + " · " + v.hora + " · " + L.soles(v.total)));
        t2.appendChild(h("span", "", v.pagos.map(function (p) { return p.metodo + " " + L.soles(p.monto); }).join(" + ") + (v.estado === "Anulada" ? " · ANULADA: " + v.anuladaMotivo : "") + (v.descuento ? " · desc. " + L.soles(v.descuento) : "")));
        f.appendChild(t2); f.appendChild(h("span", "", "›"));
        f.addEventListener("click", function () { verRecibo(v, false); });
        cuerpo.appendChild(f);
      });
    }
    function abrirCierre() {
      var dia = S.hist.dia;
      var fondo = entrada("text", "0.00"), contado = entrada("text", "Opcional"), nota = entrada("text", "Nota (opcional)"), info = h("div", "cj-res"), err = h("div", "cj-err");
      fondo.setAttribute("inputmode", "decimal"); contado.setAttribute("inputmode", "decimal");
      var ok = btn("Guardar cierre", "ok", function () {
        ok.disabled = true;
        llamar({ op: "cierre", dia: dia, fondo: fondo.value.replace(",", "."), contado: contado.value.replace(",", "."), nota: nota.value, confirmar: true }).then(function (r) {
          if (!r.ok) {
            if (r.codigo === "DIA_OPERATIVO_CAMBIO") {
              cerrarHoja();
              toast(r.error, "mal");
              return cargarHist().then(pintar);
            }
            ok.disabled = false; err.textContent = r.error || "No se pudo guardar."; return;
          }
          cerrarHoja(); toast("✓ Cierre guardado (" + r.id + ").", "ok");
        }).catch(function () { ok.disabled = false; err.textContent = "Sin conexión."; });
      });
      var t = S.hist.totales;
      function recalcular() {
        var f = Number(fondo.value.replace(",", ".")) || 0, esp = L.r2(f + t.efectivo), c = contado.value.trim() === "" ? null : Number(contado.value.replace(",", "."));
        info.className = "cj-res" + (c == null ? "" : (Math.abs(c - esp) < 0.005 ? " ok" : " mal"));
        info.textContent = "Efectivo esperado: " + L.soles(esp) + (c == null || !isFinite(c) ? "" : " · diferencia " + L.soles(c - esp));
      }
      fondo.addEventListener("input", recalcular); contado.addEventListener("input", recalcular); recalcular();
      abrirHoja("Cerrar el día · " + L.soles(t.total), [h("p", "cj-hint", t.ventas + " ventas · Efectivo " + L.soles(t.efectivo) + " · Yape " + L.soles(t.yape) + " · Plin " + L.soles(t.plin) + " · Tarjeta " + L.soles(t.tarjeta) + " · Transferencia " + L.soles(t.transferencia)),
        campo("Efectivo con el que abriste la caja (fondo)", fondo), campo("Efectivo contado ahora", contado), info, campo("Nota", nota), err], [btn("Volver", "", cerrarHoja), ok]);
    }

    /* ---------- efectivo de caja (caja.js: abrir, ingreso, retiro, arqueo) ---------- */
    function abrirEfectivo() {
      var ir = function () { root.PG_CAJA.abrir({ api: api, token: TOKEN, mozo: ctx.mozo, toast: toast }); };
      if (root.PG_CAJA) { ir(); return; }
      var sc = doc.createElement("script"); sc.src = "/caja.js"; sc.onload = ir;
      sc.onerror = function () { toast("No se pudo cargar la caja. Revisa la conexión.", "mal"); };
      doc.head.appendChild(sc);
    }
    if (!RESTR) top.insertBefore(btn("Efectivo", "", abrirEfectivo), top.lastChild);

    /* ---------- cliente (mayoristas y otros locales que piden por WhatsApp): kilos salidos por producto y cliente ---------- */
    var K_PEND = "pg-cajero-salidas-pend";
    function registrarSalida(cid, ventaId, cli, lineas) {
      var pend = leer(K_PEND, []);
      pend.push({ cid: cid, venta: ventaId, cliente: cli, mayorista: !!cli.mayorista, lineas: lineas });
      guardar(K_PEND, pend.slice(-30)); enviarSalidas();
    }
    function enviarSalidas() {
      var pend = leer(K_PEND, []); if (!pend.length) return;
      var x = pend[0], c = { mz: "tiendasalida", t: TOKEN }; Object.keys(x).forEach(function (k) { c[k] = x[k]; });
      api(c).then(function (r) {
        if (r && (r.ok || /Falta/.test(r.error || ""))) { guardar(K_PEND, leer(K_PEND, []).slice(1)); enviarSalidas(); }
      }).catch(function () {});
    }
    function abrirCliente() {
      var c = S.cliente || {}, nom = entrada("text", "Nombre"), cel = entrada("tel", "Celular"), emp = entrada("text", "Empresa o local (opcional)"), err = h("div", "cj-err");
      nom.value = c.nombre || ""; cel.value = c.celular || ""; emp.value = c.empresa || "";
      [nom, emp].forEach(function (i) { i.setAttribute("maxlength", "60"); });
      var lista = h("div", "cj-chips");
      api({ mz: "tiendaclientes", t: TOKEN }).then(function (r) {
        (r && r.clientes || []).slice(0, 12).forEach(function (k) {
          lista.appendChild(btn(k.empresa || k.nombre || k.celular, "", function () { nom.value = k.nombre; cel.value = k.celular; emp.value = k.empresa; }));
        });
      }).catch(function () {});
      var ok = btn("Guardar cliente", "ok", function () {
        if (!nom.value.trim() && !emp.value.trim() && !cel.value.trim()) { err.textContent = "Escribe al menos el nombre, la empresa o el celular."; return; }
        S.cliente = { nombre: nom.value.trim(), celular: cel.value.replace(/[^\d+]/g, ""), empresa: emp.value.trim(), mayorista: !!emp.value.trim() };
        guardar("pg-cajero-cliente", S.cliente); cerrarHoja(); pintarCarrito();
      });
      var bs = [btn("Cancelar", "", cerrarHoja), ok];
      if (S.cliente) bs.splice(1, 0, btn("Quitar", "mal", function () { S.cliente = null; guardar("pg-cajero-cliente", null); cerrarHoja(); pintarCarrito(); }));
      abrirHoja("Cliente de esta venta", [h("p", "cj-hint", "Para mayoristas y locales que piden por WhatsApp: con empresa, se anotan los kilos que salen."), lista, campo("Nombre", nom), campo("Celular", cel), campo("Empresa o local", emp), err], bs);
    }
    function cargarClientes() {
      return api({ mz: "tiendasalidas", t: TOKEN, dias: 30 }).then(function (r) { S.clientes = r && r.ok ? r.clientes : []; }).catch(function () { S.clientes = []; toast("Sin conexión.", "mal"); });
    }
    function pintarClientes() {
      cuerpo.appendChild(h("p", "cj-hint", "Kilos salidos por cliente en los últimos 30 días (ventas con cliente registrado)."));
      if (!S.clientes) { cuerpo.appendChild(PG_SPINNER(h("p", "cj-vacio"))); return; }
      if (!S.clientes.length) cuerpo.appendChild(h("p", "cj-vacio", "Todavía no hay ventas con cliente."));
      S.clientes.forEach(function (c) {
        var d = h("div", "cj-sec");
        d.appendChild(h("h3", "", (c.empresa ? c.empresa + " · " : "") + (c.nombre || "Sin nombre") + (c.celular ? " · " + c.celular : "")));
        d.appendChild(h("div", "", L.fmtCant(c.kilos, "kg") + " en total · " + L.soles(c.total)));
        c.productos.forEach(function (p) { d.appendChild(h("div", "cj-hint", p.producto + (p.tam ? " (" + p.tam + ")" : "") + ": " + p.cant + " " + (p.unidad === "unid" ? "unid." : p.unidad) + (p.kilos ? " · " + L.fmtCant(p.kilos, "kg") : ""))); });
        cuerpo.appendChild(d);
      });
    }

    /* ---------- mapa del salón: ver una mesa ---------- */
    function verMesa(m, estado) {
      var caja = h("div"); caja.appendChild(PG_SPINNER(h("p", "cj-vacio")));
      abrirHoja("Mesa " + m.mesa, [caja], [btn("Cerrar", "", cerrarHoja)]);
      api({ mz: "cuenta", t: TOKEN, mesa: m.mesa }).then(function (r) {
        caja.innerHTML = "";
        caja.appendChild(h("p", "cj-hint", "Estado: " + estado + (m.atiende ? " · atiende " + m.atiende.nombre : "") + ". El cobro de mesas lo hace el mozo."));
        if (!r.ok || !r.pedidos || !r.pedidos.length) { caja.appendChild(h("p", "cj-vacio", "La mesa no tiene pedidos.")); return; }
        r.pedidos.forEach(function (p) {
          var f = h("div", "cj-row"), t = h("div", "t");
          t.appendChild(h("b", "", "#" + p.numero + " · " + p.hora + " · " + p.estado));
          (p.lineas ? p.lineas.map(function (l) { return l.t; }) : [String(p.detalle || "").replace(/ — S\/ [\d.]+/g, "")]).forEach(function (x) { t.appendChild(h("span", "", x)); });
          f.appendChild(t); caja.appendChild(f);
        });
        caja.appendChild(h("div", "cj-res ok", "Total de la mesa: " + L.soles(r.total)));
      }).catch(function () { caja.innerHTML = ""; caja.appendChild(h("p", "cj-vacio", "Sin conexión.")); });
    }

    /* ---------- arranque ---------- */
    pintar(); enviarSalidas();
    if (RESTR) {
      if (LOCAL) root.addEventListener("online", function () { cargar().then(trasCarga); });
      var p0 = cargar(); pintar(); p0.then(trasCarga);
      return { recargar: function () { return cargar().then(trasCarga); } };
    }
    var p1 = cargar(); pintar(); p1.then(function () { trasCarga(); return cargarRecoger(); });
    setInterval(function () { if (doc.hidden || !doc.body.contains(raiz)) return; cargarRecoger(); }, 45000);
  }
})(typeof window !== "undefined" ? window : this);
