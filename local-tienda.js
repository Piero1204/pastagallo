/* Tienda del panel local (Piero 13-dic): SOLO vender, con la misma interfaz que la carta de una mesa del mozo
   (categorías a la izquierda, grilla de productos con foto, pedido a la derecha). Nombres siempre en español.
   Productos: mz l_tdatos (ctx.llamarTienda op productos). Venta: mz l_tienda op venta, con los mismos campos que la caja
   (items, metodo, totalMostrado, pagos, comp, cliente, credito, sinTicket, cid); envío optimista con MZ.accionMozo.
   Sin dictado por voz, sin compras, sin confirm()/alert(). */
(function (root) {
  "use strict";

  var K_PRODS = "pg-cajero-prods-local-venta", K_CARRO = "pg-cajero-carro", K_FREQ = "pg-local-tienda-frecuentes",
    K_PEND = "pg-local-tienda-pend", K_TICKET = "pg-local-tienda-ticket", K_SUB = "pg-local-tiendasub";
  /* nombres de la tienda en español cuando la carta no trae uno propio */
  var NOMBRE_ES = { "tienda-ravioles-carne": "Ravioles de carne", "tienda-ravioles-queso": "Ravioles de queso", "tienda-fettuccini": "Fettuccine",
    "tienda-fettuccini-verde": "Fettuccine verde", "tienda-spaghetti": "Espagueti", "tienda-tortellini": "Tortellini", "tienda-masa-lasagna": "Masa de lasaña",
    "tienda-lasagna-carne": "Lasaña de carne", "tienda-lasagna-espinaca": "Lasaña de espinaca", "tienda-lasagna-champinones": "Lasaña de champiñones",
    "tienda-salsa-carne": "Salsa de carne", "tienda-salsa-tomate": "Salsa de tomate", "tienda-salsa-alfredo": "Salsa Alfredo", "tienda-salsa-amatriciana": "Salsa amatriciana",
    "tienda-salsa-pesto": "Salsa pesto", "tienda-salsa-champinones": "Salsa de champiñones" };
  var MAX = 99;   // el servidor acepta como máximo 99 por línea
  var NOMBRE_SEC = { tienda: "Tienda", dolci: "Dulces", caffe: "Bebidas", vini: "Vinos", italia: "Productos de Italia" };
  var CAT_ORDEN = ["Tienda", "Productos de Italia", "Dulces", "Bebidas", "Vinos"];

  function r2(n) { return Math.round(Number(n) * 100) / 100; }
  function fmtKg(n) { return String(Math.round(n * 1000) / 1000).replace(".", ","); }
  function leerNum(t) { var v = parseFloat(String(t == null ? "" : t).replace(",", ".").replace(/[^\d.]/g, "")); return isFinite(v) && v > 0 ? v : 0; }
  /* "1 kg" → 1 · "1/2 kg" → 0,5 · "1/4 kg" → 0,25 · "500 g" → 0,5 · otro → null */
  function kgDe(tam) {
    var t = String(tam || "").trim().toLowerCase().replace(",", "."), m;
    if ((m = t.match(/^(\d+)\s*\/\s*(\d+)\s*kg$/))) return +m[1] / +m[2];
    if ((m = t.match(/^(\d+(?:\.\d+)?)\s*kg$/))) return +m[1];
    if ((m = t.match(/^(\d+(?:\.\d+)?)\s*(g|gr)$/))) return +m[1] / 1000;
    return null;
  }
  function presTxt(tam) { if (tam === "1/2 kg") return "½ kg"; if (tam === "1/4 kg") return "¼ kg"; var k = kgDe(tam); return k == null ? String(tam || "") : k < 1 ? Math.round(k * 1000) + " g" : fmtKg(k) + " kg"; }
  function pesoTxt(kg) {
    var q = Math.round(kg * 4);
    if (Math.abs(q / 4 - kg) < 1e-9) { var e = Math.floor(q / 4), f = ["", "¼", "½", "¾"][q % 4]; return (e ? e + (f ? " " : "") : "") + f + " kg"; }
    return fmtKg(kg) + " kg";
  }

  var T = null;   // estado de la tienda (el nodo se conserva entre repintados del panel)

  /* el panel ya no registra compras aquí: se quita el selector «Vender / Registrar compra» y se fija «vender» */
  function soloVender(w, MZ) {
    var seg = w.querySelector(".lc-cab .lc-seg"); if (seg) seg.remove();
    if (MZ.S && MZ.S.tiendaSub !== "vender") { MZ.S.tiendaSub = "vender"; MZ.guardar(K_SUB, "vender"); }
  }

  function pintar(w, ctx) {
    var MZ = ctx.MZ, L = root.PG_APP_CAJERO && root.PG_APP_CAJERO._lib;
    if (!MZ || !L) return false;
    soloVender(w, MZ);
    var nodo = ctx.nodo;
    if (!nodo.classList.contains("lc-tienda-venta") || !T || T.nodo !== nodo) {
      nodo.classList.add("lc-tienda-venta", "lt");
      iniciar(nodo, ctx, L);
    } else if (!T.cargando && Date.now() - T.ts > 60000) T.cargar();
    w.appendChild(nodo);
    return true;
  }

  function iniciar(nodo, ctx, L) {
    var MZ = ctx.MZ, h = MZ.h, btn = MZ.btn, toast = MZ.toast;
    function soles(n) { return MZ.soles ? MZ.soles(n) : L.soles(n); }
    var S = T = { nodo: nodo, prods: [], metodos: ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"], cargado: false, cargaOk: false, cargando: false,
      error: "", ts: 0, q: "", carro: MZ.leer(K_CARRO, []) || [], frec: MZ.leer(K_FREQ, {}) || {}, cargar: cargar };
    if (!Array.isArray(S.carro)) S.carro = [];

    /* ---------- datos ---------- */
    function nombreDe(p) {
      var it = MZ.PROD && MZ.PROD[p.id];
      if (it && MZ.nombreEs) { var n = MZ.nombreEs(it); if (n && n !== it.n) return n; }
      return NOMBRE_ES[p.id] || p.nombre || (it && MZ.nombreEs ? MZ.nombreEs(it) : "") || p.id;
    }
    function preparar(lista) {
      (lista || []).forEach(function (p) {
        p.nombre = nombreDe(p);
        if (!Array.isArray(p.tam)) p.tam = [];
        // pastas sin presentación: paquete de 500 g para poder escribir los kilos (el servidor cobra el precio del producto)
        if (p.seccion === "tienda" && p.unidad === "unid" && !p.tam.length && p.precio != null && /ravio|fettu|espague|spaghe|tortell|masa/i.test(p.id + " " + p.nombre)) {
          p.tam = [["1/2 kg", p.precio]];
          if (p.stock && Object.prototype.hasOwnProperty.call(p.stock, "")) p.stock["1/2 kg"] = p.stock[""];
        }
      });
      S.carro.forEach(function (l) { var p = (lista || []).filter(function (x) { return x.id === l.id; })[0]; if (p) l.nombre = p.nombre; });
      return lista || [];
    }
    (function () {
      var c = MZ.leer(K_PRODS, null);
      if (c && Array.isArray(c.prods) && c.prods.length) { S.prods = preparar(c.prods); S.metodos = c.metodos || S.metodos; S.cargado = true; }
    })();
    function cargar() {
      S.cargando = true; S.ts = Date.now();
      return ctx.llamarTienda({ op: "productos", ext: "tienda", t: MZ.S.t }).then(function (r) {
        if (!r || !r.ok) { S.error = (r && r.error) || "No se pudo cargar la tienda."; return; }
        var lista = (r.productos || []).filter(function (p) { return p.cocina === false || (p.cocina == null && p.seccion === "tienda"); });
        S.prods = preparar(lista); S.metodos = r.metodos || S.metodos;
        S.cargado = true; S.cargaOk = true; S.error = "";
        MZ.guardar(K_PRODS, { prods: S.prods, metodos: S.metodos, ts: Date.now() });
      }).catch(function () { S.error = "Sin conexión con el servidor."; })
        .then(function () { S.cargando = false; pintarCats(); pintarProds(); pintarOrden(); });
    }

    function catDe(p) { return String(p.cat || "").trim() || NOMBRE_SEC[p.seccion] || "Otros"; }
    function stockDe(p, tam) { return p && p.stock && Object.prototype.hasOwnProperty.call(p.stock, tam || "") ? p.stock[tam || ""] : null; }
    function agotado(p) {
      if (!p) return true;
      if (p.agotado) return true;
      return (p.tam.length ? p.tam.map(function (t) { return t[0]; }) : [""]).every(function (tam) { var s = stockDe(p, tam); return s != null && s <= 0; });
    }
    function textoStock(p, tam) {
      var s = stockDe(p, tam), u = tam ? "unid" : p.unidad;
      return s == null ? "" : s <= 0 ? "Agotado" : "Stock " + L.fmtCant(s, u) + (u === "unid" ? " unid." : "");
    }
    function precioTam(p, tam) { var x = (p.tam || []).filter(function (y) { return y[0] === tam; })[0]; return x ? Number(x[1]) : Number(p.precio) || 0; }
    function prodDe(id) { return S.prods.filter(function (x) { return x.id === id; })[0]; }
    function totalCarro() { return r2(S.carro.reduce(function (a, l) { return a + r2(Number(l.unit) * Number(l.cant)); }, 0)); }
    function guardarCarro() { MZ.guardar(K_CARRO, S.carro); }

    /* ---------- estructura: la misma de la carta del mozo ---------- */
    var carta = h("div", "carta lt-carta"), secs = h("nav", "secs lt-secs"), prods = h("section", "prods lt-prods"), orden = h("aside", "orden lt-orden");
    secs.setAttribute("aria-label", "Categorías de tienda");
    prods.setAttribute("aria-label", "Productos de tienda");
    orden.setAttribute("aria-label", "Venta de tienda");
    var bus = h("div", "lt-bus"), inBus = h("input", "campo");
    inBus.type = "search"; inBus.placeholder = "Buscar producto"; inBus.setAttribute("aria-label", "Buscar producto"); inBus.setAttribute("autocomplete", "off");
    inBus.addEventListener("input", function () { S.q = inBus.value; pintarProds(); });
    inBus.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      var q = inBus.value.trim(); if (!q) return;
      var r = L.buscar(S.prods.filter(function (p) { return !agotado(p); }), q, 2);
      if (r.length === 1) { S.q = ""; inBus.value = ""; agregar(r[0]); pintarProds(); }
      else if (!r.length) toast("No hay productos con «" + q + "».", "mal");
    });
    bus.appendChild(inBus);
    var zona = h("div", "lt-zona");
    prods.appendChild(bus); prods.appendChild(zona);
    carta.appendChild(secs); carta.appendChild(prods); carta.appendChild(orden);
    nodo.replaceChildren(carta);

    var secNodos = {};
    function ordenCats() {   // primero lo de la sección tienda, luego Italia, dulces, bebidas y vinos
      var pr = {};
      S.prods.forEach(function (p) { var k = catDe(p), o = CAT_ORDEN.indexOf(k), v = L.prioridad(p.seccion) * 10 + (o >= 0 ? o : 9); pr[k] = pr[k] == null ? v : Math.min(pr[k], v); });
      return Object.keys(pr).sort(function (a, b) { return pr[a] - pr[b] || (a < b ? -1 : 1); });
    }
    function pintarCats() {
      secs.replaceChildren();
      ordenCats().forEach(function (k) {
        var b = btn(k, "", function () {
          if (S.q) { S.q = ""; inBus.value = ""; pintarProds(); }
          Array.prototype.forEach.call(secs.children, function (x) { var on = x === b; x.classList.toggle("on", on); if (on) x.setAttribute("aria-current", "true"); else x.removeAttribute("aria-current"); });
          var s = secNodos[k]; if (s && s.scrollIntoView) s.scrollIntoView({ block: "start", behavior: "smooth" });
        });
        secs.appendChild(b);
      });
    }

    /* ---------- tarjetas de producto (clases del mozo: .prod .ft .tx .n .g .op .p .q) ---------- */
    function cantTxt(p) {
      var ls = S.carro.filter(function (l) { return l.id === p.id; }); if (!ls.length) return "";
      if (p.unidad !== "unid") return L.fmtCant(ls.reduce(function (a, l) { return a + Number(l.cant); }, 0), p.unidad);
      var kg = 0, todo = true, n = 0;
      ls.forEach(function (l) { var k = kgDe(l.tam); n += l.cant; if (k) kg += k * l.cant; else todo = false; });
      return todo ? pesoTxt(Math.round(kg * 1000) / 1000) : "×" + n;
    }
    function tarjeta(p) {
      var no = agotado(p), b = h("button", "prod" + (no ? " no" : "")); b.type = "button"; b.dataset.id = p.id;
      var ft = h("div", "ft"), fu = L.urlFoto(p.foto);
      if (fu) ft.style.backgroundImage = "url('" + fu.replace(/'/g, "%27") + "')";
      else { ft.classList.add("lt-sinfoto"); ft.style.backgroundImage = "url('/gallo-oro.png')"; }
      b.appendChild(ft);
      var tx = h("div", "tx"), precio;
      tx.appendChild(h("span", "n", p.nombre));
      if (p.tam.length > 1) {
        tx.appendChild(h("span", "op", "elige presentación"));
        tx.appendChild(h("span", "g", p.tam.map(function (x) { return presTxt(x[0]) + " " + soles(x[1]); }).join(" · ")));
        precio = "desde " + soles(Math.min.apply(null, p.tam.map(function (x) { return Number(x[1]); })));
      } else if (p.tam.length === 1) precio = soles(p.tam[0][1]) + " · " + presTxt(p.tam[0][0]);
      else precio = soles(p.precio) + (p.unidad !== "unid" ? " / " + p.unidad : "");
      if (!no) {
        var st = p.tam.length ? p.tam.map(function (t) { var s = textoStock(p, t[0]); return s ? (p.tam.length > 1 ? presTxt(t[0]) + " · " : "") + s : ""; }).filter(Boolean).join(" / ") : textoStock(p, "");
        if (st) tx.appendChild(h("span", "g lt-stock", st));
      }
      tx.appendChild(h("span", "p", no ? "No disponible" : precio));
      b.appendChild(tx);
      var q = cantTxt(p); if (q) b.appendChild(h("span", "q", q));
      b.setAttribute("aria-label", p.nombre + ". " + (no ? "No disponible" : precio) + (q ? ". En la venta: " + q : ""));
      if (no) b.disabled = true;
      else b.addEventListener("click", function () { agregar(p); });
      return b;
    }
    function refrescarTarjeta(id) {
      var p = prodDe(id); if (!p) return;
      zona.querySelectorAll(".prod").forEach(function (b) { if (b.dataset.id === id) b.replaceWith(tarjeta(p)); });
    }
    function pintarProds() {
      zona.replaceChildren(); secNodos = {};
      if (!S.prods.length) {
        if (S.error && !S.cargando) {
          var er = h("div", "vacio"); er.setAttribute("role", "alert");
          er.appendChild(h("p", null, S.error));
          er.appendChild(btn("Reintentar", "btn peq", function () { S.error = ""; pintarProds(); cargar(); }));
          zona.appendChild(er);
        } else if (S.cargaOk && !S.cargando) zona.appendChild(h("p", "vacio", "No hay productos a la venta en este momento."));
        else { var c = h("p", "vacio"); c.setAttribute("role", "status"); c.textContent = "Cargando productos…"; if (root.PG_SPINNER) root.PG_SPINNER(c); zona.appendChild(c); }
        return;
      }
      function ordenar(l) { return l.slice().sort(function (a, b) { return Number(agotado(a)) - Number(agotado(b)) || (S.frec[b.id] || 0) - (S.frec[a.id] || 0); }); }
      if (S.q.trim()) {
        var res = L.buscar(ordenar(S.prods), S.q, S.prods.length);
        zona.appendChild(h("div", "sec-h", res.length + " resultado" + (res.length === 1 ? "" : "s")));
        if (!res.length) { zona.appendChild(h("p", "vacio", "No hay productos con «" + S.q.trim() + "».")); return; }
        var g = h("div", "grid"); res.forEach(function (p) { g.appendChild(tarjeta(p)); }); zona.appendChild(g);
        return;
      }
      ordenCats().forEach(function (k) {
        var sec = h("div", "lt-sec"); secNodos[k] = sec;
        sec.appendChild(h("div", "sec-h", k));
        var g = h("div", "grid");
        ordenar(S.prods.filter(function (p) { return catDe(p) === k; })).forEach(function (p) { g.appendChild(tarjeta(p)); });
        sec.appendChild(g); zona.appendChild(sec);
      });
    }

    /* ---------- agregar ---------- */
    var enfocar = null;   // línea cuyo campo de cantidad se enfoca al pintar
    function ponerLinea(p, tam, cant) {
      var ex = S.carro.filter(function (l) { return l.id === p.id && (l.tam || "") === (tam || ""); })[0];
      if (ex) { ex.cant = cant; return ex; }
      ex = { id: p.id, nombre: p.nombre, sku: p.sku, unidad: p.unidad, unit: precioTam(p, tam), tam: tam || "", cant: cant };
      S.carro.push(ex); return ex;
    }
    function agregar(p, tam) {
      if (agotado(p)) return;
      if (!tam && p.tam.length > 1) { elegirPresentacion(p); return; }
      if (!tam && p.tam.length) tam = p.tam[0][0];
      var ex = S.carro.filter(function (l) { return l.id === p.id && (l.tam || "") === (tam || ""); })[0];
      if (p.unidad !== "unid") { if (!ex) ex = ponerLinea(p, tam, 1); enfocar = ex; }   // a granel: se escribe el peso en el pedido
      else ponerLinea(p, tam, Math.min(MAX, (ex ? ex.cant : 0) + 1));
      cambio(p.id);
    }
    function elegirPresentacion(p) {
      var chips = h("div", "chips lt-pres1"); chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Presentación de " + p.nombre);
      p.tam.forEach(function (x) {
        var tam = x[0], s = stockDe(p, tam), st = textoStock(p, tam);
        var b = btn(presTxt(tam) + " · " + soles(x[1]), "", function () {
          MZ.cerrarModal();
          var ex = S.carro.filter(function (l) { return l.id === p.id && l.tam === tam; })[0];
          ponerLinea(p, tam, Math.min(MAX, (ex ? ex.cant : 0) + 1)); cambio(p.id);
        });
        if (st) b.appendChild(h("small", null, st));
        b.disabled = s != null && s <= 0;
        chips.appendChild(b);
      });
      MZ.abrirModal(p.nombre, [h("p", "lt-nota", "Elige la presentación. En el pedido puedes escribir la cantidad en paquetes o en kg."), chips], [btn("Cancelar", "btn", MZ.cerrarModal)]);
      var pri = chips.querySelector("button:not([disabled])"); if (pri) setTimeout(function () { pri.focus(); }, 30);
    }
    function cambio(id) { guardarCarro(); pintarOrden(); if (id) refrescarTarjeta(id); else pintarProds(); }

    /* ---------- pedido (columna derecha, clases del mozo: .orden__cab .orden__lista .linea .st .orden__pie) ---------- */
    function campoNum(valor, etq, modo, alFijar) {
      var i = h("input"); i.type = "text"; i.inputMode = modo; i.value = valor; i.setAttribute("aria-label", etq); i.autocomplete = "off";
      var listo = false;
      function fijar() { if (listo) return; listo = true; alFijar(i.value); }
      i.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); i.blur(); } else if (e.key === "Escape") { listo = true; i.value = valor; i.blur(); } });
      i.addEventListener("change", fijar);
      i.addEventListener("blur", function () { if (i.value !== valor) fijar(); });
      i.addEventListener("focus", function () { listo = false; setTimeout(function () { try { i.select(); } catch (e) {} }, 0); });
      return i;
    }
    /* kg escritos: "1", "1,5", "1/2", "1 1/2", "750 g" → kilos (0 si no es válido) */
    function leerKg(t) {
      var x = String(t == null ? "" : t).trim().toLowerCase().replace(/\s*kg$/, ""), m = x.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
      if (m) { var v = (m[1] ? +m[1] : 0) + (+m[3] ? +m[2] / +m[3] : 0); return v > 0 ? v : 0; }
      return L.parsearCantidad(x, "kg", "kg") || 0;
    }
    function quitar(l) { S.carro.splice(S.carro.indexOf(l), 1); }
    function pintarOrden() {
      var foco = orden.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.f : "";
      orden.replaceChildren();
      var cab = h("div", "orden__cab"); cab.appendChild(h("h2", null, "Venta de tienda")); orden.appendChild(cab);
      var lista = h("div", "orden__lista");
      if (!S.carro.length) lista.appendChild(h("p", "vacio", "Toca los productos para agregarlos a la venta."));
      S.carro.forEach(function (l, idx) {
        var p = prodDe(l.id), d = h("div", "linea"), tx = h("div", "d"), kgU = l.unidad === "unid" ? kgDe(l.tam) : null, stock = stockDe(p, l.tam);
        tx.appendChild(document.createTextNode(l.nombre + (l.tam ? " · " + presTxt(l.tam) : "")));
        if (kgU) tx.appendChild(h("small", null, l.cant + (l.cant === 1 ? " paquete" : " paquetes") + " de " + presTxt(l.tam) + " = " + pesoTxt(Math.round(l.cant * kgU * 1000) / 1000) + " · " + soles(l.unit) + " c/u"));
        else if (l.unidad === "unid") tx.appendChild(h("small", null, l.cant + " × " + soles(l.unit)));
        else tx.appendChild(h("small", null, L.fmtCant(l.cant, l.unidad) + " × " + soles(l.unit) + " / " + l.unidad));
        if (!p) tx.appendChild(h("em", null, "Ya no está a la venta: quítalo"));
        else if (stock != null && l.cant > stock) tx.appendChild(h("em", null, "Solo hay " + L.fmtCant(stock, kgU || l.unidad === "unid" ? "unid" : l.unidad) + " en stock"));
        d.appendChild(tx);
        d.appendChild(h("span", "pr", soles(r2(Number(l.unit) * Number(l.cant)))));
        var st = h("div", "st");
        if (l.unidad === "unid") {
          var menos = btn("−", "", function () { if (l.cant > 1) l.cant--; else quitar(l); cambio(l.id); });
          menos.setAttribute("aria-label", "Quitar uno de " + l.nombre); menos.dataset.f = "m" + idx;
          var cant = campoNum(String(l.cant), "Cantidad de " + l.nombre + (kgU ? " en paquetes de " + presTxt(l.tam) : ""), "numeric", function (v) {
            var n = Math.round(leerNum(v));
            if (n > 0) l.cant = Math.min(MAX, n); else quitar(l);
            cambio(l.id);
          });
          cant.className = "lt-cant"; cant.dataset.f = "c" + idx;
          var mas = btn("+", "", function () { l.cant = Math.min(MAX, l.cant + 1); cambio(l.id); });
          mas.setAttribute("aria-label", "Agregar uno de " + l.nombre); mas.dataset.f = "p" + idx;
          mas.disabled = l.cant >= MAX || (stock != null && l.cant >= stock);
          st.appendChild(menos); st.appendChild(cant); st.appendChild(mas);
          if (kgU) {   // salsas, ravioles y pastas por presentación: también se escribe en kg (la presentación no cambia)
            var kw = h("label", "lt-kg");
            var kin = campoNum(fmtKg(Math.round(l.cant * kgU * 1000) / 1000), "Peso total en kg de " + l.nombre, "decimal", function (v) {
              var kg = leerKg(v); if (!kg) { toast("Escribe el peso en kg (por ejemplo 1, 1,5 o 1/2).", "mal"); pintarOrden(); return; }
              var n = Math.max(1, Math.min(MAX, Math.round(kg / kgU)));
              l.cant = n; cambio(l.id);
              if (Math.abs(n * kgU - kg) > 0.0005) toast("Se ajustó a " + pesoTxt(Math.round(n * kgU * 1000) / 1000) + ": " + n + " × " + presTxt(l.tam) + ".", "ok");
            });
            kin.dataset.f = "k" + idx;
            kw.appendChild(kin); kw.appendChild(h("span", null, "kg"));
            st.appendChild(kw);
          }
        } else {   // a granel (kg, g, lt): se escribe la cantidad en su unidad
          var gw = h("label", "lt-kg");
          var gi = campoNum(String(l.cant).replace(".", ","), "Cantidad de " + l.nombre + " en " + l.unidad, "decimal", function (v) {
            var q = L.parsearCantidad(v, l.unidad, l.unidad);
            if (q && q <= (l.unidad === "g" ? 50000 : 50)) { l.cant = q; cambio(l.id); } else { toast("Cantidad no válida.", "mal"); pintarOrden(); }
          });
          gi.dataset.f = "g" + idx;
          gw.appendChild(gi); gw.appendChild(h("span", null, l.unidad));
          st.appendChild(gw);
          if (enfocar === l) { enfocar = null; foco = "g" + idx; }
        }
        var x = btn("Quitar", "x", function () { quitar(l); cambio(l.id); }); x.setAttribute("aria-label", "Quitar " + l.nombre + " de la venta");
        st.appendChild(x);
        d.appendChild(st);
        if (p && kgU && p.tam.length > 1) {   // cambiar de presentación conserva el peso (4 × ¼ kg → 2 × ½ kg)
          var pr = h("div", "lt-pres"); pr.setAttribute("role", "group"); pr.setAttribute("aria-label", "Presentación de " + l.nombre);
          p.tam.forEach(function (t) {
            var b = btn(presTxt(t[0]), "", function () {
              if (t[0] === l.tam) return;
              var kn = kgDe(t[0]), n = kn ? l.cant * kgU / kn : l.cant;
              if (Math.abs(n - Math.round(n)) > 1e-6 || Math.round(n) < 1) { toast("Esa presentación no conserva el peso del pedido.", "mal"); return; }
              n = Math.round(n);
              var otra = S.carro.filter(function (y) { return y !== l && y.id === l.id && y.tam === t[0]; })[0];
              if ((otra ? otra.cant : 0) + n > MAX) { toast("Esa presentación no conserva el peso del pedido.", "mal"); return; }
              if (otra) { otra.cant += n; quitar(l); } else { l.tam = t[0]; l.unit = Number(t[1]); l.cant = n; }
              cambio(l.id);
            });
            b.setAttribute("aria-pressed", String(t[0] === l.tam));
            pr.appendChild(b);
          });
          d.appendChild(pr);
        }
        lista.appendChild(d);
      });
      orden.appendChild(lista);
      var pie = h("div", "orden__pie lt-pie"), tot = h("div", "tot"), total = totalCarro();
      tot.appendChild(h("span", null, "Total")); tot.appendChild(h("span", null, soles(total)));
      tot.setAttribute("aria-live", "polite");
      pie.appendChild(tot);
      var bloqueo = S.carro.length ? motivoBloqueo() : "";
      if (bloqueo) pie.appendChild(h("p", "err", bloqueo));
      var cobrar = btn("Cobrar · " + soles(total), "btn prim", abrirCobro);
      cobrar.disabled = !S.carro.length || !S.cargado || !!bloqueo;
      pie.appendChild(cobrar);
      if (S.metodos.indexOf("Efectivo") >= 0) {
        var exacto = btn("Efectivo exacto", "btn", function () {
          registrar({ op: "venta", items: itemsVenta(), metodo: "Efectivo", totalMostrado: totalCarro(), sinTicket: MZ.leer(K_TICKET, false) !== true }, exacto);
        });
        exacto.disabled = cobrar.disabled;
        pie.appendChild(exacto);
      }
      orden.appendChild(pie);
      if (foco) { var el = orden.querySelector('[data-f="' + foco + '"]'); if (el) setTimeout(function () { el.focus(); }, 0); }
    }

    /* ---------- cobrar ---------- */
    function itemsVenta() { return S.carro.map(function (l) { var it = { id: l.id, cant: l.cant }; if (l.tam) it.tam = l.tam; return it; }); }
    function motivoBloqueo() {
      var mal = S.carro.filter(function (l) { var p = prodDe(l.id), s = stockDe(p, l.tam); return S.cargado && (!p || agotado(p) || (s != null && l.cant > s)); })[0];
      return mal ? "Revisa la disponibilidad de " + mal.nombre + "." : "";
    }
    function celular(v) { return String(v || "").replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, ""); }
    function avisosComp(r, pidio) {
      var av = [], hayMal = false;
      (r.comprobantes || []).forEach(function (c) {
        if (c && c.ok) av.push({ ok: true, texto: (c.tipo || "Comprobante") + " " + (c.numero || "") + " emitida" });
        else { hayMal = true; av.push({ ok: false, texto: "No se pudo emitir el comprobante: " + ((c && c.error) || "error desconocido") + ". La venta quedó guardada: puedes emitirlo en Comprobantes." }); }
      });
      if (r.compError && !hayMal) av.push({ ok: false, texto: "No se pudo emitir el comprobante: " + r.compError + ". La venta quedó guardada: puedes emitirlo en Comprobantes." });
      if (pidio && !av.length) av.push({ ok: false, texto: "No se recibió confirmación del comprobante. La venta quedó guardada: puedes emitirlo en Comprobantes." });
      return av;
    }
    function registrar(carga, boton) {
      var b = motivoBloqueo(); if (b) { toast(b, "mal"); return; }
      if (!(carga.totalMostrado > 0)) { toast("El total debe ser mayor que cero.", "mal"); return; }
      // si un intento anterior de ESTE carrito no tuvo respuesta, se reutiliza su identificador (el servidor no duplica)
      var firma = JSON.stringify(carga.items), prev = MZ.leer(K_PEND, null);
      carga.cid = prev && prev.firma === firma && prev.cid ? prev.cid : L.nuevoCid();
      MZ.guardar(K_PEND, { firma: firma, cid: carga.cid });
      if (boton) boton.disabled = true;
      var cuerpo = Object.assign({}, carga, { mz: "l_tienda", t: MZ.S.t });
      MZ.accionMozo(cuerpo, "Venta guardada en este equipo", function () {
        S.carro = []; guardarCarro(); S.q = ""; inBus.value = "";
        MZ.cerrarModal(); pintarProds(); pintarOrden();
      }).then(function (r) {
        r = ctx.ventaConfirmada ? ctx.ventaConfirmada(r, carga) : r;
        if (!r || !r.ok) { if (boton) boton.disabled = false; toast((r && r.error) || "Revisa la venta en la cola.", "mal"); return; }
        MZ.guardar(K_PEND, null);
        if (!r.repetida && !r.repetido) { carga.items.forEach(function (l) { S.frec[l.id] = (S.frec[l.id] || 0) + 1; }); MZ.guardar(K_FREQ, S.frec); }
        var avs = avisosComp(r, !!carga.comp), mal = avs.filter(function (a) { return !a.ok; })[0], det = mal || avs[0];
        var vuelto = r.venta && r.venta.vuelto > 0 ? " · Vuelto " + soles(r.venta.vuelto) : "";
        toast((r.repetida ? "Esa venta ya estaba registrada" : "Venta registrada") + vuelto + (det ? " · " + det.texto : ""), mal ? "mal" : "ok");
        cargar();
      }).catch(function (e) {
        if (boton) boton.disabled = false;
        toast((e && e.message) || "Revisa la venta en la cola.", "mal");
      });
    }
    function campo(etq, el, ayuda) {
      var w = h("label", "campo-l"); w.appendChild(h("span", null, etq)); w.appendChild(el);
      if (ayuda) w.appendChild(h("small", null, ayuda));
      return w;
    }
    function entrada(tipo, ph) { var i = h("input", "campo"); i.type = tipo || "text"; if (ph) i.placeholder = ph; return i; }
    function grupo(etq, cls) { var g = h("div", cls); g.setAttribute("role", "group"); g.setAttribute("aria-label", etq); return g; }
    function abrirCobro() {
      if (!S.carro.length) return;
      var sub = totalCarro(), metodo = "", compTipo = "";
      var ticket = MZ.leer(K_TICKET, false) === true;
      var err = h("p", "err lt-err"); err.setAttribute("role", "alert");
      var ok = btn("Confirmar venta", "btn prim", enviar);
      var cTot = h("div", "lt-total", "Total " + soles(sub));

      /* método de pago */
      var credito = ctx.camposCredito ? ctx.camposCredito() : null;
      var bMet = h("div", "lt-bloque"), gMet = grupo("Método de pago", "lt-met");
      bMet.appendChild(h("span", "lt-lbl", "Método de pago"));
      S.metodos.concat(credito ? ["Crédito"] : []).forEach(function (m) {
        var b = btn(m, "", function () {
          metodo = m; if (credito) credito.nodo.hidden = m !== "Crédito";
          Array.prototype.forEach.call(gMet.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); });
          recalcular();
          if (m === "Efectivo") setTimeout(function () { recibido.focus(); }, 30);
        });
        b.setAttribute("aria-pressed", "false"); gMet.appendChild(b);
      });
      bMet.appendChild(gMet);
      var recibido = entrada("text", "Vacío = efectivo exacto"); recibido.inputMode = "decimal"; recibido.addEventListener("input", recalcular);
      var vuelto = h("output", "lt-vuelto"); vuelto.setAttribute("aria-live", "polite");
      var cRec = campo("Efectivo recibido", recibido); cRec.appendChild(vuelto); cRec.hidden = true;
      bMet.appendChild(cRec);
      if (credito) bMet.appendChild(credito.nodo);

      /* cliente (opcional) */
      var cliSel = null, fTel = entrada("tel", "9 dígitos (opcional)"); fTel.inputMode = "numeric"; fTel.maxLength = 11;
      var bCli = h("div", "lt-bloque");
      bCli.appendChild(h("span", "lt-lbl", "Cliente (opcional)"));
      if (root.PG_CLIENTES && root.PG_CLIENTES.buscador) {
        bCli.appendChild(root.PG_CLIENTES.buscador(function (q) {
          return ctx.llamarTienda({ op: "cbuscar", q: q, ext: "tienda", t: MZ.S.t }).then(function (r) { return r && r.ok ? (Array.isArray(r.r) ? r.r : r.clientes || []) : []; });
        }, function (c) {
          cliSel = c; fTel.value = celular(c.tel);
          if (c.doc) { ponerComp(String(c.doc).length === 11 ? "Factura" : "Boleta"); fDoc.value = c.doc; fNom.value = c.razon || c.nombre || ""; fDir.value = c.dir_fiscal || ""; }
          else if (c.nombre) fNom.value = c.nombre;
          if (c.correo) fMail.value = c.correo;
          recalcular(); toast("Cliente: " + (c.nombre || c.razon || c.tel), "ok");
        }, "Buscar cliente: nombre, empresa, celular o RUC"));
      }
      bCli.appendChild(campo("Celular", fTel));

      /* comprobante: Boleta o Factura, ninguno marcado; sin elegir = ticket interno */
      var bComp = h("div", "lt-bloque"), gComp = grupo("Comprobante", "lt-met lt-comp"), cForm = h("div", "lt-form");
      bComp.appendChild(h("span", "lt-lbl", "Comprobante"));
      var fDoc = entrada("text"), fNom = entrada("text"), fDir = entrada("text"), fMail = entrada("email");
      fDoc.inputMode = "numeric"; fDoc.autocomplete = "off"; fMail.autocomplete = "off"; fNom.maxLength = 120; fDir.maxLength = 160;
      [fDoc, fNom, fDir, fMail].forEach(function (i) { i.addEventListener("input", recalcular); });
      var docUlt = "";
      fDoc.addEventListener("input", function () {
        var v = fDoc.value.replace(/\D/g, "").slice(0, compTipo === "Factura" ? 11 : 8); if (v !== fDoc.value) fDoc.value = v;
        if (v === docUlt || !root.PG_DOC || (v.length !== 8 && v.length !== 11)) return; docUlt = v;   // DNI/RUC completo → nombre o razón social
        root.PG_DOC(v).then(function (r) {
          if (!r || !r.ok || fDoc.value.replace(/\D/g, "") !== v) { if (r && !r.ok) toast(r.error || "No se encontró ese documento.", "mal"); return; }
          fNom.value = r.razon || r.nombre || fNom.value; if (r.direccion && !fDir.value) fDir.value = r.direccion; recalcular();
        }).catch(function () {});
      });
      ["Boleta", "Factura"].forEach(function (t) {
        var b = btn(t, "", function () { ponerComp(compTipo === t ? "" : t); recalcular(); });
        b.setAttribute("aria-pressed", "false"); b.dataset.t = t; gComp.appendChild(b);
      });
      var compNota = h("small", "lt-nota");
      function ponerComp(t) {
        compTipo = t;
        Array.prototype.forEach.call(gComp.children, function (x) { x.setAttribute("aria-pressed", String(x.dataset.t === t)); });
        compNota.textContent = t ? "Toca de nuevo «" + t + "» para quitarla." : "Sin elegir: venta con ticket interno (sin boleta ni factura).";
        cForm.replaceChildren(); fDoc.value = fDoc.value.replace(/\D/g, "").slice(0, t === "Factura" ? 11 : 8);
        if (!t) return;
        var fact = t === "Factura";
        fDoc.placeholder = fact ? "11 dígitos" : "8 dígitos"; fNom.placeholder = fact ? "Nombre de la empresa" : "Nombre (opcional)";
        fDir.placeholder = "Dirección fiscal (opcional)"; fMail.placeholder = "correo@ejemplo.com (opcional)";
        cForm.appendChild(campo(fact ? "RUC" : "DNI" + (sub > 700 ? " (obligatorio: supera S/ 700)" : " (opcional)"), fDoc));
        cForm.appendChild(campo(fact ? "Razón social" : "Nombre", fNom));
        if (fact) cForm.appendChild(campo("Dirección", fDir));
        cForm.appendChild(campo("Correo", fMail));
      }
      bComp.appendChild(gComp); bComp.appendChild(compNota); bComp.appendChild(cForm);
      ponerComp("");
      function datosComp() { return { tipo: compTipo, doc: fDoc.value.replace(/\D/g, ""), razon: fNom.value.trim(), direccion: fDir.value.trim(), correo: fMail.value.trim() }; }

      /* imprimir ticket: interruptor (se recuerda el último estado en este equipo) */
      var sw = h("button", "lt-sw"); sw.type = "button"; sw.setAttribute("role", "switch");
      var swTxt = h("span", "lt-sw__t", "Imprimir ticket"); swTxt.id = "lt-sw-t";
      var swK = h("span", "lt-sw__k"); swK.setAttribute("aria-hidden", "true");
      sw.appendChild(swTxt); sw.appendChild(swK); sw.setAttribute("aria-labelledby", "lt-sw-t");
      function ponerTicket(v) { ticket = !!v; sw.setAttribute("aria-checked", String(ticket)); MZ.guardar(K_TICKET, ticket); }
      sw.addEventListener("click", function () { ponerTicket(!ticket); });
      ponerTicket(ticket);

      function recalcular() {
        var total = sub, v = L.validarComp(datosComp(), total), ef = metodo === "Efectivo";
        cRec.hidden = !ef;
        var monto = recibido.value.trim() ? Number(recibido.value.replace(",", ".")) : total;
        var pagoOk = !ef || (isFinite(monto) && monto <= 200000 && r2(monto) >= total);
        vuelto.textContent = ef && pagoOk && monto > total ? "Vuelto " + soles(r2(monto - total)) : "";
        ok.disabled = !(metodo && v.ok && pagoOk);
        err.textContent = !metodo ? "" : !v.ok ? v.error : !pagoOk ? "El efectivo recibido no alcanza." : "";
        return { total: total };
      }
      function enviar() {
        var c = recalcular(); if (ok.disabled) return;
        var carga = { op: "venta", items: itemsVenta(), metodo: metodo };
        if (metodo === "Crédito") {
          carga.credito = credito && credito.leer();
          if (!carga.credito) { err.textContent = "Completa los datos del crédito (nombre, WhatsApp y fecha)."; return; }
        }
        if (compTipo) carga.comp = datosComp();
        if (!ticket) carga.sinTicket = true;
        var tel = celular(fTel.value);
        if (/^9\d{8}$/.test(tel) || cliSel) {   // ficha del cliente: se guarda al confirmar (nuevo o existente)
          carga.cliente = { tel: /^9\d{8}$/.test(tel) ? tel : celular(cliSel && cliSel.tel), nombre: (cliSel && cliSel.nombre) || (compTipo !== "Factura" ? fNom.value.trim() : "") || "",
            correo: fMail.value.trim() || (cliSel && cliSel.correo) || "", doc: fDoc.value.replace(/\D/g, "") || (cliSel && cliSel.doc) || "",
            razon: compTipo === "Factura" ? fNom.value.trim() : (cliSel && cliSel.razon) || "", dir_fiscal: fDir.value.trim() || (cliSel && cliSel.dir_fiscal) || "" };
        }
        carga.totalMostrado = c.total;
        if (metodo === "Efectivo" && recibido.value.trim()) carga.pagos = [{ metodo: metodo, monto: r2(Number(recibido.value.replace(",", "."))) }];
        registrar(carga, ok);
      }
      var m = MZ.abrirModal("Cobrar · " + soles(sub), [cTot, bMet, bCli, bComp, sw, err], [btn("Volver", "btn", MZ.cerrarModal), ok]);
      if (m) m.classList.add("lt-cobro");
      recalcular();
      var pri = gMet.querySelector("button"); if (pri) setTimeout(function () { pri.focus(); }, 30);
    }

    pintarCats(); pintarProds(); pintarOrden();
    cargar();
  }

  root.PG_LOCAL_TIENDA = { pintar: pintar };
})(window);
