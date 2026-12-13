/* Pasta Gallo · PANEL LOCAL (computadora del local) — https://pastagallo.pages.dev/<código>?app=local
   Lo carga mozo.js cuando el equipo vinculado tiene rol "local". Es la MISMA app del mozo (mismo API "mz", misma carta con fotos,
   mismos cobros, juntar/mover/dividir, para llevar y delivery) con layout de escritorio y módulos extra:
     «Todos»  tablero completo: indicadores del día, pedidos por estado con acciones rápidas, promoción del día, no disponibles,
              comprobantes por emitir, impresora, reparto, mapa del salón, mapa de delivery e historial del día.
     «Para llevar / Delivery»  pedidos en curso, repartidores y mapa.      «Salón»  mesas + panel de la mesa con todas las acciones (cobrar, cuenta, comprobante, editar, ajustar, reimprimir…).
     «Cuentas»  lo cobrado del día (mesas, para llevar/delivery y tienda): cambiar pago, editar, eliminar/anular y recuperar.
     «Comprobantes»  pendientes, cobrado sin comprobante y comprobante nuevo con líneas libres.
     «Tienda»  vender (misma interfaz de la caja, en verde oliva) y registrar compras (sin totales de caja).
     (13-dic) «Clientes» y «Por cobrar» ya no son pestañas: los clientes se eligen al emitir boleta/factura y los créditos van dentro de «Cobros».
     «Reservas» solo aparece cuando hay reservas de hoy o mañana.
   Solo se piden al servidor los datos de la pestaña abierta; se refrescan solos con el sondeo barato del núcleo.
   Atajos: / buscar · n nuevo pedido · 1-7 pestañas · Esc cerrar.  El servidor valida todo (ModLocal.gs: mz "l_…" solo para el rol local). */
(function () {
  "use strict";
  var MZ = null, S = null, h = null, btn = null, soles = null;

  var TABS = [
    ["todos", "Todos", "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"],
    ["llevar", "Recojo y delivery", "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"],
    ["salon", "Salón", "M4 9h16M6 9v9M18 9v9M8 5h8l2 4H6z"],
    ["cobros", "Cobros", "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h4"],
    ["tienda", "Tienda", "M4 9l1-5h14l1 5M4 9h16v11H4zM9 20v-6h6v6"],
    ["gastos", "Gastos", "M3 6h18v13H3zM3 10h18M7 15h4"],
    ["stock", "Stock", "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10"],
    ["reservas", "Reservas", "M4 6h16v14H4zM4 10h16M8 4v4M16 4v4M8 14h3M13 14h3"],
    ["cierre", "Cierre", "M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9zM8 13h4M8 17h7"]
  ];
  var NOMBRE_TAB = {}; TABS.forEach(function (t) { NOMBRE_TAB[t[0]] = t[1]; });
  var K = { abiertos: "pg-local-abiertos", respaldo: "pg-local-respaldo", vistos: "pg-local-vistos", tiendaSub: "pg-local-tiendasub", tablero: "pg-local-tablero" };
  var T = null, pidiendoT = false, tPedido = 0, abierto = Date.now(), CARGA = null, cargaTs = 0;
  var COMP = null, pidiendoC = false;
  var CLI = { q: "", res: null, ficha: null, ts: 0, buscando: false, todos: null, orden: "recientes", filtro: "todos" };
  var AB = {};   // secciones desplegables abiertas (se recuerdan)
  var TV = { lista: null, ts: 0, pidiendo: false };   // ventas de tienda de hoy (bloque «Tienda» de «Todos»)
  var CU = { dia: "", datos: null, ts: 0, pidiendo: false, err: "" };   // pestaña «Cuentas»
  var GA = { d: null, ts: 0, pidiendo: false, err: "" };   // pestaña «Gastos» (gastos de caja del día)

  function svg(d, cls) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); if (cls) s.setAttribute("class", cls);
    p.setAttribute("d", d); s.appendChild(p); return s;
  }
  // El panel local comparte la cola persistente y los avisos de rechazo del mozo.
  function llamar(o, guardado) { o.t = S.t; return guardado ? MZ.accionMozo(o, "Guardado", guardado) : MZ.api(o); }
  function optimista(o, mensaje, alGuardar, alConfirmar, alFallar) {
    o.t = S.t;
    return MZ.optimista(o, mensaje, alGuardar, function (r) {
      if (alConfirmar) alConfirmar(plano(r));
      trasCambio();
    }, alFallar);
  }
  function minDesde(ts) { return MZ.minDesde(ts); }
  function haceTxt(ts) { var m = minDesde(ts); return m >= 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m + " min"; }
  function guardarAb() { MZ.guardar(K.abiertos, AB); }
  function diaLima() { return new Date(Date.now() + S.desfase - 5 * 3600000); }
  function horaLima() { return diaLima().getUTCHours(); }
  /* DÍA OPERATIVO (Piero 5-dic): el día X va de las 10:00 de X a las 09:59 de X+1 (el local abre a las 10). Si el servidor lo manda (diaIso), manda él. */
  var CORTE_DIA = 10;
  function diaOp() { if (S && S.diaIso) return S.diaIso; return new Date(diaLima().getTime() - CORTE_DIA * 3600000).toISOString().slice(0, 10); }
  /* orden de los bloques por la hora de Lima: de 18:00 a 23:59 manda el restaurante; el resto del día, la tienda */
  function ordenBloques() { return horaLima() >= 18 ? ["salon", "llevar", "tienda"] : ["tienda", "salon", "llevar"]; }
  /* acciones nuevas del servidor: { ok, r } o { ok:false, error }. Devuelve r (o el objeto si no trae r). */
  function accion(o, guardado) {
    return llamar(o, guardado).then(function (x) {
      if (!x || !x.ok) { var e = new Error((x && x.error) || "No se pudo."); e.srv = true; throw e; }
      return x.r !== undefined ? x.r : x;
    });
  }
  function errTxt(e) { return e && e.message ? e.message : "No se pudo completar la acción."; }
  /* {ok, r:{…}} → {ok, …} (para módulos que esperan la respuesta plana) */
  function plano(x) {
    if (!x || !x.ok || !x.r || typeof x.r !== "object" || Array.isArray(x.r)) return x;
    var o = {}; Object.keys(x.r).forEach(function (k) { o[k] = x.r[k]; }); Object.keys(x).forEach(function (k) { if (k !== "r" && o[k] === undefined) o[k] = x[k]; });
    o.ok = true; return o;
  }
  function trasCambio() { S.v = ""; MZ.sondear(); TV.ts = 0; CU.ts = 0; if (S.pest === "cobros") { pedirCuentas(true); pedirCobros(true); } if (S.pest === "todos") pedirTVentas(true); pedirTablero(true); }

  /* =========================== DATOS EXTRA (tablero) =========================== */
  function pedirTablero(forzar) {
    if (pidiendoT || !S.t) return;
    if (!forzar && T && Date.now() - tPedido < 12000) return;
    pidiendoT = true; tPedido = Date.now();
    llamar({ mz: "l_tablero" }).then(function (r) {
      if (!r || !r.ok) return;
      T = r; T.recibido = Date.now();
      // Solo indicadores. Historial y reparto pueden contener datos del cliente.
      if (!MZ.embebido) MZ.guardar(K.tablero, {
        formato: 1, ts: T.recibido, v: T.v, dia: diaOp(), comp: T.comp
      });
      revisarImpresion();
      MZ.refrescar();
    }).catch(function () {}).then(function () { pidiendoT = false; });
    // tiempo de espera estimado (acción pública del módulo de carga, si existe en el servidor)
    if (Date.now() - cargaTs > 60000 && MZ.API) {
      cargaTs = Date.now();
      fetch(MZ.API, { method: "POST", body: JSON.stringify({ ext: "carga", accion: "estado" }) }).then(function (x) { return x.json(); })
        .then(function (r) { CARGA = r && r.ok ? r : null; }).catch(function () { CARGA = null; });
    }
  }
  var vUltimo = "";
  function alSondear(r) {
    if (!r.igual || !T || Date.now() - tPedido > 30000 || S.v !== vUltimo) { vUltimo = S.v; pedirTablero(!r.igual); }
    // solo la pestaña abierta pide sus datos extra (las demás se cargan al abrirlas)
    if (S.vista !== "carta") {
      if (S.pest === "todos") pedirTVentas(!r.igual && Date.now() - TV.ts > 8000);
      if (S.pest === "salon" && DM.mesa && !r.igual) DM.cuenta = null;
      if (S.pest === "salon" && DM.cerradas && CU.datos && Date.now() - CU.ts > (r.igual ? 60000 : 12000)) pedirCuentas(true);
      if (S.pest === "cobros" && !CB.dia && CB.d && Date.now() - CB.ts > (r.igual ? 60000 : 12000)) pedirCobros(true);
      if (S.pest === "cobros" && CU.datos && (!CU.dia || CU.dia === CU.datos.hoy) && Date.now() - CU.ts > (r.igual ? 60000 : 12000)) pedirCuentas(true);
    }
    alarmaNuevos();
  }

  /* pedidos nuevos (web, sin aceptar): suenan al llegar y cada 30 s hasta que alguien los acepte */
  var vistos = {}, ultimaAlarma = 0;   // se leen al iniciar (MZ aún no existe aquí)
  function MZ_leerVistos() { if (MZ && MZ.embebido) return MZ.leer(K.vistos, {}); try { return JSON.parse(localStorage.getItem(K.vistos) || "{}") || {}; } catch (e) { return {}; } }
  function alarmaNuevos() {
    var nuevos = (S.externos || []).filter(function (x) { return x.estado === "Nuevo" && !x.acep; });
    var frescos = nuevos.filter(function (x) { return !vistos[x.id]; });
    if (frescos.length) {
      frescos.forEach(function (x) { vistos[x.id] = Date.now(); });
      var ks = Object.keys(vistos); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function (k) { delete vistos[k]; });
      if (MZ.embebido) MZ.guardar(K.vistos, vistos);
      else try { localStorage.setItem(K.vistos, JSON.stringify(vistos)); } catch (e) {}
      MZ.toast("Pedido nuevo #" + frescos[0].n + " · " + (frescos[0].canal === "delivery" ? "Delivery" : "Recojo") + " · " + frescos[0].nombre, "ok");
    }
    if (nuevos.length && (frescos.length || Date.now() - ultimaAlarma > 30000)) { MZ.pitar(3, 1046); ultimaAlarma = Date.now(); }
  }

  /* =========================== ESTRUCTURA =========================== */
  var ALIAS_TAB = { cuentas: "cobros", comp: "cobros", creditos: "cobros", clientes: "todos" };   // secciones unidas (5-dic y 13-dic)
  function tabValida(t) { return !!NOMBRE_TAB[t] || !!ALIAS_TAB[t]; }
  function irTab(t, desdeAdmin) {
    if (ALIAS_TAB[t]) t = ALIAS_TAB[t];
    S.pest = t; MZ.guardar(MZ.K.pest, t); S.vista = "mesas"; S.mesa = null;
    if (t === "cobros") { pedirCobros(!CB.d || Date.now() - CB.ts > 10000); pedirComp(); pedirCuentas(!CU.datos || Date.now() - CU.ts > 10000); pedirCreditos(true); }
    if (t === "todos") pedirTVentas(false);
    if (t === "gastos") pedirGastos(true);
    MZ.pintar(); window.scrollTo(0, 0);
    if (MZ.embebido && !desdeAdmin) parent.postMessage({ tipo: "pg-tab-local", tab: t }, location.origin);
  }
  function cuentaTab(t) {
    if (t === "todos") return activos().filter(function (x) { return x.col === "nuevo"; }).length;
    if (t === "llevar") return (S.externos || []).filter(function (x) { return !(x.estado === "Entregado" && x.pagado); }).length;
    if (t === "salon") return MZ.mesasSalon().filter(function (m) { var e = MZ.estadoMesa(m); return e === "llama" || e === "cuenta"; }).length;
    if (t === "cobros") return T ? T.comp || 0 : 0;
    if (t === "reservas") return RV.n;
    return 0;
  }
  /* pestañas visibles: Cierre solo de 23:00 (mesas cerradas) o desde las 00:00; Reservas solo si hay reservas de hoy o mañana (13-dic) */
  function tabsVisibles() {
    pedirResumenReservas(false);
    return TABS.filter(function (t) {
      if (t[0] === "cierre") return horaDeCierre() || S.pest === "cierre";
      if (t[0] === "reservas") return RV.n > 0 || S.pest === "reservas";
      return true;
    });
  }
  function riel() {
    var r = h("nav", "lc-riel"); r.setAttribute("aria-label", "Secciones");
    tabsVisibles().forEach(function (t, i) {
      var b = btn("", "lc-riel__b" + (S.vista !== "carta" && S.pest === t[0] ? " on" : ""), function () { irTab(t[0]); });
      b.title = t[1] + " (" + (i + 1) + ")";
      b.appendChild(svg(t[2], "lc-ic")); b.appendChild(h("span", null, t[1]));
      var n = cuentaTab(t[0]); if (n) b.appendChild(h("i", "lc-badge" + (t[0] === "todos" ? " rojo" : ""), String(n)));
      r.appendChild(b);
    });
    return r;
  }
  function despues(main) {
    var v = document.querySelector(".lc-riel"); if (v) v.remove();
    if (!MZ.embebido) document.body.appendChild(riel());
    document.body.classList.toggle("lc-en-carta", S.vista === "carta" && !!S.mesa);
    document.body.classList.toggle("lc-tab-tienda", S.vista !== "carta" && S.pest === "tienda");
  }
  /* barra superior: impresora + nuevo pedido */
  function top(t) {
    var marca = t.querySelector(".top__marca");
    if (marca) { marca.textContent = ""; marca.appendChild(h("span", "lc-marca", "Pasta Gallo")); marca.appendChild(h("small", "lc-marca__s", "Panel del local")); }
    var imp = T && T.imp, c = imp && imp.cola || {}, pend = (c.pend || 0) + (c.fall || 0);
    var est = !imp ? "…" : imp.viva ? "Impresora conectada" : respaldoOn() ? "Impresión por Chrome" : "Impresora sin programa";
    var b = btn("", "lc-imp " + (!imp ? "" : imp.viva ? "ok" : "mal") + (c.fall ? " fall" : ""), ventanaImpresora);
    b.appendChild(h("i", "lc-dot")); b.appendChild(h("span", null, est));
    if (pend) b.appendChild(h("b", null, pend + " pend."));
    b.title = "Estado de la impresora del local (programa de la computadora). Toca para ver la cola e imprimir pendientes.";
    t.appendChild(b);
    if (S.vista !== "carta") t.appendChild(btn("＋ Nuevo pedido", "lc-nuevo", menuNuevo));
  }
  function menuNuevo() {
    var c = h("div", "lc-nuevos");
    function op(ic, t, s, fn) { var b = btn("", "lc-nuevos__b", function () { MZ.cerrarModal(); fn(); }); b.appendChild(h("b", null, t)); b.appendChild(h("small", null, s)); c.appendChild(b); }
    op("🥡", "Recojo", "Cliente que se acerca o llama para recoger", function () { MZ.nuevoExterno(MZ.LL); });
    op("🛵", "Delivery", "Cliente que llama o escribe por WhatsApp", function () { MZ.nuevoExterno(MZ.DL); });
    op("🍽", "Mesa", "Abrir o agregar a una mesa del salón", function () { irTab("salon"); });
    op("🛍", "Venta de tienda", "Productos de tienda (mostrador)", function () { S.tiendaSub = "vender"; irTab("tienda"); });
    MZ.abrirModal("Nuevo pedido", [c]);
  }

  /* =========================== PINTAR (según pestaña) =========================== */
  function pintar(main) {
    if (ALIAS_TAB[S.pest]) S.pest = ALIAS_TAB[S.pest];   // pestaña guardada de antes de unirlas
    var tab = tabValida(S.pest) ? S.pest : "todos";
    var w = h("div", "lc-vista lc-v-" + tab);
    var cab = h("header", "lc-cab");
    if (!MZ.embebido) {
      cab.appendChild(h("h1", null, NOMBRE_TAB[tab]));
      var sub = subtitulo(tab); if (sub) cab.appendChild(h("p", null, sub));
    }
    cab.appendChild(h("span", "esp"));
    accionesCab(tab, cab);
    w.appendChild(cab);
    if (!S.recibido && tab !== "tienda") {
      if (S.sinEstado) {
        w.appendChild(h("p", "vacio", "Sin conexión."));
        w.appendChild(btn("Reintentar", "btn peq", MZ.sondear));
      } else w.appendChild(PG_SPINNER(h("p", "vacio pg-espera-inicial")));
      main.appendChild(w); return;
    }
    if (tab === "todos") vistaTodos(w);
    else if (tab === "llevar") vistaLlevar(w);
    else if (tab === "salon") vistaSalon(w);
    else if (tab === "cobros") vistaCobros(w);
    else if (tab === "tienda") vistaTienda(w);
    else if (tab === "cierre") vistaCierre(w);
    else if (tab === "gastos") vistaGastos(w);
    else if (tab === "stock") vistaStock(w);
    else if (tab === "reservas") vistaReservas(w);
    else vistaTodos(w);
    main.appendChild(w);
  }
  function subtitulo(tab) {
    var d = diaLima(), dias = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];
    if (tab === "todos") return dias[d.getUTCDay()].replace(/^./, function (c) { return c.toUpperCase(); }) + " " + d.getUTCDate() + " de " + meses[d.getUTCMonth()] + (S.horario && S.horario.abre ? " · cocina " + S.horario.abre + "–" + S.horario.cierra : "");
    if (tab === "llevar") return "Pedidos sin mesa: recojo en el local y delivery (web, teléfono y WhatsApp)";
    if (tab === "salon") return "Mesas en vivo, por servir y cuentas";
    if (tab === "cobros") return "Todo lo cobrado (salón, recojo, delivery y tienda) con su boleta o factura";
    if (tab === "tienda") return "Venta de mostrador · sin totales de caja";
    if (tab === "cierre") return "Resumen del día, cuadre de caja y productos restantes";
    if (tab === "stock") return "Cuántas unidades quedan de cada producto (carta sin cocina y tienda)";
    if (tab === "reservas") return "Reservas del día y lista de espera";
    return "";
  }
  function accionesCab(tab, cab) {
    if (MZ.embebido && tab === "todos") {
      cab.appendChild(btn("Impresora", "btn peq lc-b", ventanaImpresora));
      cab.appendChild(btn("Opciones", "btn peq lc-b", MZ.menuYo));
    }
    if (tab === "todos" || tab === "llevar") {
      cab.appendChild(btn("Recojo", "btn peq lc-b", function () { MZ.nuevoExterno(MZ.LL); }));
      cab.appendChild(btn("Delivery", "btn peq lc-b vino", function () { MZ.nuevoExterno(MZ.DL); }));
    }
    if (tab === "salon") { cab.appendChild(btn("Cuentas cerradas de hoy", "btn peq lc-b vino", function () { DM.cerradas = !DM.cerradas; if (DM.cerradas) pedirCuentas(true); MZ.refrescar(); })); cab.appendChild(btn("No disponibles", "btn peq lc-b", ventanaNoDisp)); }
    if (tab === "cobros") cab.appendChild(btn("＋ Nuevo comprobante", "btn peq lc-b vino", function () { if (!COMP) { pedirComp(true); MZ.toast(PG_SPINNER(), "ok"); return; } formComp({ nuevo: true, tit: "Nuevo", total: 0, cli: {} }); }));
    if (tab === "cobros") {
      var fe = h("input", "campo lc-fecha"); fe.type = "date"; fe.value = CB.dia || (CB.d && CB.d.dia) || diaOp();
      fe.setAttribute("aria-label", "Día"); fe.max = diaOp();
      fe.addEventListener("change", function () { fe.blur(); cambiarDiaCobros(fe.value === diaOp() ? "" : fe.value); });
      cab.appendChild(fe);
      cab.appendChild(btn("Actualizar", "btn peq lc-b", refrescarCobros));
    }
  }
  /* la pestaña se repinta SOLO si cambió lo que muestra (así escribir o vender no se interrumpe) */
  function firma() {
    var tab = S.pest, min = Math.floor(Date.now() / 60000), imp = T && T.imp, c = imp && imp.cola || {};
    var base = [tab, S.vista, !!S.recibido, !!S.sinEstado, T ? [T.comp, imp ? imp.viva : "", c.pend, c.fall].join("/") : 0, (S.avisos || []).length, S.horario && S.horario.cocina, RV.n];
    if (tab === "todos") return base.concat([T ? T.recibido : 0, S.v, JSON.stringify(AB), min, CARGA ? CARGA.min : "", firmaAgotados(), TV.ts, CR.version, LQ.ts, RV.n]).join("|");
    if (tab === "llevar") return base.concat([T ? T.recibido : 0, S.v, AB.mapaLl, min, RV.n]).join("|");
    if (tab === "salon") return base.concat([S.v, S.vistaM, min, DM.mesa, DM.ts, DM.cerradas, DM.enCurso, DM.imprimiendo, DM.cerradas ? CU.ts : 0]).join("|");
    if (tab === "cobros") return base.concat([CB.ts, CB.dia, CB.err, CU.ts, COMP ? COMP.ts : 0, EMI.ts, LOTE.ts, Object.keys(CB.emitiendo).join(","), CR.version]).join("|");
    if (tab === "tienda") return base.concat([S.tiendaSub || "", INS ? INS.ts : 0]).join("|");
    if (tab === "cierre") return base.concat([CI.ts, CI.pidiendo, ME.ts, TD.ts, RS.version]).join("|");
    if (tab === "gastos") return base.concat([GA.ts, GA.err, GA.pidiendo]).join("|");
    if (tab === "stock") return base.concat([ST.ts, ST.err, ST.pidiendo, TD.ts, TD.err, SK.edit ? 1 : 0, SK.version]).join("|");
    if (tab === "reservas") return base.join("|");
    return base.concat([T ? T.recibido : 0, S.v]).join("|");
  }
  function firmaAgotados() { return Object.keys(MZ.PROD).filter(function (k) { return MZ.PROD[k].agotado; }).join(","); }

  /* =========================== «TODOS» =========================== */
  var COL = { nuevo: "Por atender", cocina: "En cocina", listo: "Listos", camino: "En camino" };
  function colDe(estado, ext) {
    if (estado === "Nuevo") return "nuevo";
    if (estado === "Confirmado" || estado === "En preparación") return "cocina";
    if (estado === "Listo" || (estado === "Entregado" && ext && !ext.pagado)) return "listo";
    if (estado === "En camino") return "camino";
    return "cocina";
  }
  /* todo lo que está en curso: pedidos de mesa con platos por servir y pedidos sin mesa (no entregados, o entregados sin cobrar) */
  function activos() {
    var r = [];
    (S.mesas || []).forEach(function (m) {
      if (!m.activa || m.unidaA) return;
      (m.pedidos || []).forEach(function (p) {
        if (!p.falta) return;
        r.push({ k: "m" + p.id, tipo: m.llevar ? "llevar" : "mesa", m: m, p: p, ts: p.ts, sal: p.ts, hora: p.hora, n: p.numero, estado: p.estado, col: colDe(p.estado),
          titulo: m.llevar ? (m.etiqueta || "Recojo") : "Mesa " + m.mesa, resp: m.atiende ? m.atiende.nombre : (p.mozo || ""), lineas: p.lineas || [], total: p.total });
      });
    });
    (S.externos || []).forEach(function (x) {
      if (x.estado === "Entregado" && x.pagado) return;
      r.push({ k: "e" + x.id, tipo: x.canal === "delivery" ? "delivery" : "llevar", x: x, ts: x.ts, sal: MZ.tsSalida(x), hora: x.hora, n: x.n, estado: x.estado, col: colDe(x.estado, x),
        titulo: x.nombre, resp: x.mozo || (x.origen === "web" || !x.origen ? "Web" : ""), lineas: x.lineas || [], total: x.aCobrar });
    });
    return r.sort(function (a, b) { return a.sal - b.sal; });
  }
  function campoCredito(etiqueta, tipo, valor) {
    var label = h("label", "campo-l"), input = h("input", "campo");
    input.type = tipo; input.value = valor || "";
    label.appendChild(h("span", null, etiqueta)); label.appendChild(input);
    return { nodo: label, input: input };
  }
  function camposCredito() {
    var nodo = h("div", "lc-cr-form");
    var nom = campoCredito("Nombre de quien debe", "text"), tel = campoCredito("WhatsApp", "tel");
    var fecha = campoCredito("Fecha comprometida", "date"), nota = campoCredito("Nota (opcional)", "text");
    nom.input.maxLength = 120; nota.input.maxLength = 240;
    tel.input.inputMode = "tel";
    function celular() { return tel.input.value.replace(/\D/g, "").replace(/^0+/, "").replace(/^51(?=9\d{8}$)/, ""); }
    tel.input.addEventListener("blur", function () { tel.input.value = celular(); });
    [nom, tel, fecha, nota].forEach(function (f) { nodo.appendChild(f.nodo); });
    nodo.hidden = true;
    return { nodo: nodo, leer: function () {
      var datos = { nombre: nom.input.value.trim(), celular: celular(), fecha_pago: fecha.input.value, nota: nota.input.value.trim() };
      return datos.nombre && /^9\d{8}$/.test(datos.celular) && /^\d{4}-\d{2}-\d{2}$/.test(datos.fecha_pago) ? datos : null;
    } };
  }

  var CR = { lista: null, ts: 0, pidiendo: false, err: "", cambios: Object.create(null) };
  var MET_CREDITO = ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"];
  function pedirCreditos(forzar) {
    if (CR.pidiendo) { if (forzar) CR.otra = true; return; }
    if (!forzar && Date.now() - CR.ts < 30000) return;
    CR.pidiendo = true; CR.ts = Date.now();
    accion({ mz: "l_creditos" }).then(function (r) {
      var lista = r.creditos || [];
      if (CR.err || JSON.stringify(lista) !== JSON.stringify(CR.lista)) CR.version = (CR.version || 0) + 1;
      CR.lista = lista; CR.err = "";
    }).catch(function (e) { CR.err = errTxt(e); CR.version = (CR.version || 0) + 1; }).then(function () {
      CR.pidiendo = false;
      if (CR.otra) { CR.otra = false; pedirCreditos(true); }
      if (S.pest === "todos" || S.pest === "cobros") MZ.refrescar();
    });
  }
  function recordarCredito(c, hoy) {
    var atraso = Math.round((Date.parse(hoy) - Date.parse(c.fecha_pago)) / 86400000);
    var monto = Number(c.monto).toFixed(2);
    var texto = atraso > 0
      ? (atraso === 1 ? "ayer quedamos" : "hace " + atraso + " días quedamos") + " en el pago de S/ " + monto + ". ¿Me confirmas cuándo puedes, por favor?"
      : "te recuerdo el pago pendiente de S/ " + monto + " para " + (atraso === 0 ? "hoy" : "el " + c.fecha_pago.slice(8) + "/" + c.fecha_pago.slice(5, 7)) + ". ¿Me confirmas, por favor?";
    return "https://wa.me/51" + c.celular + "?text=" + encodeURIComponent("Hola " + c.nombre + ", " + texto + "\n— Pasta Gallo");
  }
  function cambiarCredito(c, op) {
    if (CR.cambios[c.id]) return;
    var campo, cuerpo = [h("p", null, c.nombre + " · " + soles(c.monto))], error = h("p", "err");
    var titulo = { pagar: "Confirmar pago", fecha: "Cambiar fecha", anular: "Anular crédito" }[op];
    if (op === "pagar") {
      var label = h("label", "campo-l");
      campo = h("select", "campo"); label.appendChild(h("span", null, "Método final"));
      ["", ...MET_CREDITO].forEach(function (m) { var opt = h("option", null, m || "Elige un método"); opt.value = m; campo.appendChild(opt); });
      label.appendChild(campo); cuerpo.push(label);
    } else if (op === "fecha") {
      var fecha = campoCredito("Fecha comprometida", "date", c.fecha_pago);
      campo = fecha.input; cuerpo.push(fecha.nodo);
    } else cuerpo.push(h("p", null, "¿Anular este crédito?"));
    cuerpo.push(error);
    MZ.abrirModal(titulo, cuerpo, [btn("Cancelar", "btn", MZ.cerrarModal), btn(titulo, "btn prim", function () {
      if (campo && !campo.value) { error.textContent = "Completa el campo."; campo.focus(); return; }
      if (CR.cambios[c.id]) return;
      var datos = { mz: "l_credito", id: c.id, op: op, cid: MZ.uid() };
      if (op === "pagar") datos.metodo = campo.value;
      if (op === "fecha") datos.fecha_pago = campo.value;
      function actualizar() {
        delete CR.cambios[c.id];
        CR.version = (CR.version || 0) + 1;
        pedirCreditos(true);
      }
      optimista(datos, "Crédito actualizado", function () {
        CR.cambios[c.id] = datos;
        MZ.cerrarModal();
      }, function () {
        if (op !== "fecha") CR.lista = (CR.lista || []).filter(function (x) { return x.id !== c.id; });
        else (CR.lista || []).forEach(function (x) { if (x.id === c.id) x.fecha_pago = datos.fecha_pago; });
        if (op === "pagar") CI.d = null;
        actualizar();
      }, actualizar);
    })]);
  }
  function vistaCreditos(w, soloUrgentes) {
    pedirCreditos(false);
    var hoy = diaLima().toISOString().slice(0, 10);
    var lista = (CR.lista || []).flatMap(function (c) {
      var cambio = CR.cambios[c.id];
      if (cambio && cambio.op !== "fecha") return [];
      if (cambio) c = Object.assign({}, c, { fecha_pago: cambio.fecha_pago });
      return soloUrgentes && c.fecha_pago > hoy ? [] : [c];
    }).sort(function (a, b) { return a.fecha_pago.localeCompare(b.fecha_pago); });
    if (soloUrgentes && !lista.length && !CR.err) return;
    var seccion = h("section", "lc-card lc-cr-lista");
    seccion.appendChild(h("h2", null, soloUrgentes ? "Créditos de hoy y vencidos" : "Total por cobrar · " + soles(lista.reduce(function (n, c) { return n + c.monto; }, 0))));
    if (CR.err) {
      seccion.appendChild(h("p", "err", CR.err));
      seccion.appendChild(btn("Reintentar", "lc-a", function () { pedirCreditos(true); }));
    } else if (!CR.lista) seccion.appendChild(PG_SPINNER(h("p", "lc-vacio")));
    else if (!lista.length) seccion.appendChild(h("p", "lc-vacio", "No hay créditos pendientes."));
    lista.forEach(function (c) {
      var vencido = c.fecha_pago < hoy;
      var tarjeta = h("article", "lc-cr-card" + (vencido ? " lc-cr-vencido" : ""));
      tarjeta.appendChild(h("strong", null, c.nombre + " · " + soles(c.monto)));
      var cuando = c.fecha_pago === hoy ? "Vence hoy" : (vencido ? "Venció el " : "Vence el ") + c.fecha_pago.slice(8) + "/" + c.fecha_pago.slice(5, 7);
      tarjeta.appendChild(h("small", null, cuando + " · " + c.ref));
      if (c.nota) tarjeta.appendChild(h("p", null, c.nota));
      var acciones = h("div", "lc-cr-acciones");
      var pago = btn("Confirmar pago", "lc-a azul", function () { cambiarCredito(c, "pagar"); });
      var enlace = h("a", "lc-a", "Recordar por WhatsApp"); enlace.href = recordarCredito(c, hoy); enlace.target = "_blank"; enlace.rel = "noopener noreferrer";
      acciones.appendChild(pago); acciones.appendChild(enlace);
      var opciones = h("details"); opciones.appendChild(h("summary", null, "Más opciones"));
      opciones.appendChild(btn("Cambiar fecha", "lc-a", function () { cambiarCredito(c, "fecha"); }));
      opciones.appendChild(btn("Anular", "lc-a", function () { cambiarCredito(c, "anular"); }));
      acciones.appendChild(opciones); tarjeta.appendChild(acciones); seccion.appendChild(tarjeta);
    });
    w.appendChild(seccion);
  }

  function vistaTodos(w) {
    var acts = activos();
    if (!TV.lista) pedirTVentas(false);
    w.appendChild(kpis(acts));
    vistaCreditos(w, true);
    var g = h("div", "lc-grid"), izq = h("div", "lc-main"), der = h("aside", "lc-aside");
    // bloques por canal, en el orden que toca a esta hora: salón, para llevar y delivery, tienda
    var mesa = acts.filter(function (x) { return x.tipo === "mesa" || (x.tipo === "llevar" && !x.x); }), ext = acts.filter(function (x) { return !!x.x; });
    ordenBloques().forEach(function (b) {
      if (b === "salon") izq.appendChild(bloqueSalonTodos(mesa));
      else if (b === "llevar") izq.appendChild(bloqueLlevarTodos(ext));
      else izq.appendChild(bloqueTiendaTodos());
    });
    // desplegables: salón, mapa de delivery, historial
    var mp = MZ.mapaSalon(); if (mp) { mp.classList.add("lc-plegable"); izq.appendChild(mp); }
    izq.appendChild(mapaDelivery("mapaTodos", "Mapa de delivery del día"));
    izq.appendChild(historial());
    der.appendChild(cardsLiq());
    der.appendChild(cardPromo());
    der.appendChild(cardNoDisp());
    der.appendChild(cardComp());
    der.appendChild(cardImpresora());
    var rp = cardReparto(); if (rp) der.appendChild(rp);
    g.appendChild(izq); g.appendChild(der); w.appendChild(g);
  }
  function cabBloque(ic, tit, n, extra) {
    var c = h("div", "lc-blq__cab"); c.appendChild(h("h2", null, tit)); c.appendChild(h("span", "lc-n", String(n)));
    c.appendChild(h("span", "esp")); if (extra) c.appendChild(extra); return c;
  }
  function bloqueSalonTodos(items) {
    var s = h("section", "lc-blq lc-blq--salon"); s.dataset.bloque = "salon";
    s.appendChild(cabBloque("🍽", "Salón", items.length, btn("Ver salón ›", "lc-link", function () { irTab("salon"); })));
    var gr = h("div", "lc-blq__grid");
    if (!items.length) gr.appendChild(h("p", "lc-col__vacio", "Ningún plato por servir en el salón."));
    items.forEach(function (x) { gr.appendChild(tarjeta(x)); });
    s.appendChild(gr); return s;
  }
  function bloqueTiendaTodos() {
    var s = h("section", "lc-blq lc-blq--tienda"); s.dataset.bloque = "tienda";
    var l = registrosVisibles({ ventas: TV.lista }).ventas.filter(function (v) { return v.estado !== "Anulada"; }), tot = l.reduce(function (a, v) { return a + (Number(v.total) || 0); }, 0);
    var nv = btn("＋ Venta", "lc-a ok", function () { S.tiendaSub = "vender"; MZ.guardar(K.tiendaSub, "vender"); irTab("tienda"); });
    s.appendChild(cabBloque("🛍", "Tienda · hoy", l.length, nv));
    if (!TV.lista) { s.appendChild(PG_SPINNER(h("p", "lc-col__vacio"))); return s; }
    if (!l.length) { s.appendChild(h("p", "lc-col__vacio", "Todavía no hay ventas de tienda hoy.")); return s; }
    var ul = h("div", "lc-tv");
    l.slice().reverse().slice(0, 12).forEach(function (v) {
      var f = h("div", "lc-tv__f");
      f.appendChild(h("b", null, "N° " + (v.numero || v.id) + " · " + (v.hora || "")));
      f.appendChild(h("span", null, txtLineas(v.lineas)));
      f.appendChild(h("small", null, txtPagos(v.pagos) + (v.cajero ? " · " + v.cajero : "")));
      f.appendChild(h("b", "lc-tv__m", soles(v.total)));
      ul.appendChild(f);
    });
    s.appendChild(ul);
    s.appendChild(h("p", "lc-nota", (l.length > 12 ? "Últimas 12 de " + l.length + " · " : "") + "Total de tienda hoy " + soles(tot) + " · el detalle está en Cuentas"));
    return s;
  }
  function pedirTVentas(forzar) {
    if (TV.pidiendo || !S.t) return; if (!forzar && TV.lista && Date.now() - TV.ts < 20000) return;
    TV.pidiendo = true;
    accion({ mz: "l_tventas" }).then(function (r) { TV.lista = Array.isArray(r) ? r : (r && (r.ventas || r.lista)) || []; TV.ts = Date.now(); MZ.refrescar(); })
      .catch(function () { if (!TV.lista) { TV.lista = []; TV.ts = Date.now(); MZ.refrescar(); } }).then(function () { TV.pidiendo = false; });
  }
  function txtLineas(ls) {
    return (ls || []).map(function (l) { return typeof l === "string" ? l : l.t || ((l.cant != null ? l.cant + " × " : "") + (l.nombre || l.n || l.descripcion || "") + (l.tam ? " " + l.tam : "")); }).join(" · ");
  }
  function txtPagos(ps) {
    if (typeof ps === "string") return ps;
    return (ps || []).map(function (p) { return typeof p === "string" ? p : (p.metodo || "") + (p.monto != null ? " " + soles(p.monto) : "") + (Number(p.propina) ? " (+ propina " + soles(p.propina) + ")" : ""); }).join(" + ");
  }
  /* para llevar y delivery: tablero por estado (en orden de salida) */
  function bloqueLlevarTodos(acts) {
    var s = h("section", "lc-blq lc-blq--llevar"); s.dataset.bloque = "llevar";
    s.appendChild(cabBloque("🥡", "Recojo y delivery", acts.length));
    var board = h("div", "lc-board");
    ["nuevo", "cocina", "listo", "camino"].forEach(function (c) {
      var items = acts.filter(function (x) { return x.col === c; });
      if (c === "camino" && !items.length && !acts.some(function (x) { return x.tipo === "delivery"; })) return;
      var col = h("div", "lc-col lc-col--" + c), ch = h("div", "lc-col__cab");
      ch.appendChild(h("b", null, COL[c])); ch.appendChild(h("span", "lc-n", String(items.length)));
      col.appendChild(ch);
      if (!items.length) col.appendChild(h("p", "lc-col__vacio", c === "nuevo" ? "Nada por atender ✓" : c === "cocina" ? "Cocina sin pedidos" : c === "listo" ? "Nada listo por entregar" : "Ningún delivery en ruta"));
      items.forEach(function (x) { col.appendChild(tarjeta(x)); });
      board.appendChild(col);
    });
    board.classList.add("n" + board.childNodes.length);
    s.appendChild(board);
    return s;
  }
  function kpis(acts) {
    var k = T && T.kpi, w = h("section", "lc-kpis");
    function card(tit, val, sub, cls, title) {
      var d = h("div", "lc-kpi" + (cls ? " " + cls : "")); d.appendChild(h("span", "lc-kpi__t", tit)); d.appendChild(h("b", "lc-kpi__v", val));
      if (sub) { var s = h("span", "lc-kpi__s"); if (sub.nodeType) s.appendChild(sub); else s.textContent = sub; d.appendChild(s); }
      if (title) d.title = title; w.appendChild(d);
    }
    function pct(p) {
      if (p == null) return h("span", "lc-pct", "sin datos de la semana pasada");
      var s = h("span", "lc-pct " + (p >= 0 ? "sube" : "baja"), (p >= 0 ? "▲ +" : "▼ ") + p.toFixed(1).replace(".0", "") + "%");
      var f = document.createDocumentFragment(); f.appendChild(s); f.appendChild(document.createTextNode(" vs " + diaSemana(-7) + " pasado")); return f;
    }
    var activas = MZ.mesasSalon(), ocup = activas.filter(function (m) { return m.estado !== "libre" && m.estado !== "unida"; }).length;
    var cuentas = activas.filter(function (m) { return MZ.estadoMesa(m) === "cuenta"; }).length;
    var nM = acts.filter(function (x) { return x.tipo === "mesa"; }).length, nL = acts.filter(function (x) { return x.tipo === "llevar"; }).length, nD = acts.filter(function (x) { return x.tipo === "delivery"; }).length;
    card("Pedidos hoy", k ? String(k.hoy.pedidos) : "…", k ? pct(k.pctPedidos) : "");
    card("Mesas activas", ocup + " / " + activas.length, cuentas ? cuentas + (cuentas === 1 ? " cuenta" : " cuentas") + " piden la cuenta" : (ocup ? "ocupadas ahora" : "salón libre"));
    card("En curso", String(nM + nL + nD), "Mesa " + nM + " · Llevar " + nL + " · Delivery " + nD);
    var enCocina = acts.filter(function (x) { return x.col === "cocina"; }).length;
    var esp = CARGA && CARGA.min != null ? "~" + CARGA.min + " min" : enCocina ? "~" + Math.min(60, 15 + enCocina * 4) + " min" : "Sin espera";
    card("Espera estimada", esp, CARGA && CARGA.texto ? CARGA.texto : enCocina + (enCocina === 1 ? " pedido en cocina" : " pedidos en cocina"), enCocina >= 8 ? "alerta" : "",
      CARGA ? "Cálculo del servidor (carga de cocina)." : "Estimado simple: 15 min + 4 min por pedido en cocina (máx. 60).");
    return w;
  }
  function diaSemana(desplaz) { var d = diaLima(); return ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][(d.getUTCDay() + 70 + desplaz) % 7]; }

  /* tarjeta de un pedido en el tablero, con acciones rápidas */
  function tarjeta(x) {
    var e = x.x, cls = "lc-t t-" + x.tipo + " c-" + x.col + (e && e.pe === "Por verificar" ? " porpagar" : "") + (e && x.estado === "Nuevo" && !e.acep ? " sinacep" : "");
    var d = h("article", cls);
    var cab = h("div", "lc-t__cab");
    var tt = btn("", "lc-t__tit", function () { if (e) MZ.detalleExt(e); else MZ.tocarMesa(x.m); });
    tt.appendChild(h("b", null, x.titulo)); tt.appendChild(h("small", null, "#" + x.n + " · " + (e && e.prog ? "⏰ " + e.prog : x.hora) + " · hace " + haceTxt(x.ts)));
    cab.appendChild(tt);
    cab.appendChild(h("span", "lc-chip e-" + (MZ.CLS_EST[x.estado] || "otro"), x.estado === "Entregado" ? "Entregado" : x.estado === "Listo" ? "Listo" : x.estado));
    d.appendChild(cab);
    var ul = h("ul", "lc-t__l");
    x.lineas.slice(0, 4).forEach(function (l) { ul.appendChild(h("li", null, (l.e || l.t) + (l.d ? " · " + l.d : ""))); });
    if (x.lineas.length > 4) ul.appendChild(h("li", "mas", "+ " + (x.lineas.length - 4) + " más"));
    var cuerpo = h("div", "lc-t__cuerpo");
    cuerpo.appendChild(ul);
    if (e && e.cap) cuerpo.appendChild(miniCaptura(e));
    d.appendChild(cuerpo);
    var meta = h("div", "lc-t__meta");
    meta.appendChild(h("b", null, soles(x.total)));
    if (e) meta.appendChild(h("span", "lc-pago " + (e.pagado ? "ok" : e.pe === "Por verificar" ? "verif" : "porc"), e.pagado ? "✓ Pagado" + (e.pago ? " · " + e.pago : "") : e.pe === "Por verificar" ? "Pago por confirmar · " + e.pago : "Por cobrar" + (e.pago ? " · " + e.pago : "")));
    if (x.resp) meta.appendChild(h("span", "lc-resp", x.resp));
    d.appendChild(meta);
    d.appendChild(acciones(x));
    return d;
  }
  function repDe(id) {
    var base = ((T && T.reparto && T.reparto.filas) || []).find(function (r) { return String(r.numero) === String(id); });
    return MZ.operacionesVisibles().reduce(function (r, it) {
      var o = it.o;
      if (o.mz === "l_reparto_auto_asignar" && String(o.id) === String(id) && it.r && it.r.asignado) {
        return Object.assign({}, r, { repartidor: it.r.nombre || (r && r.repartidor), repartidorId: it.r.repartidorId });
      }
      if (o.mz !== "l_reparto_asignar" || String(o.numero) !== String(id) || !o.localVista) return r;
      return Object.assign({}, r, { repartidor: (it.r && it.r.repartidor) || o.localVista.nombre, repartidorId: (it.r && it.r.repartidorId) || o.localVista.id });
    }, base);
  }
  function acciones(x) {
    var a = h("div", "lc-t__acc"), e = x.x;
    if ((e && e.pendiente) || (!e && x.p && !x.p.id)) return h("div", "lc-nota", "Por sincronizar");
    if (!e) {   // pedido de mesa
      a.appendChild(btn("Abrir mesa", "lc-a", function () { MZ.tocarMesa(x.m); }));
      if (x.estado === "Listo") a.appendChild(btn("✓ Servido", "lc-a ok", function () { MZ.entregar(x.p, "todo", true); }));
      a.appendChild(btn("✎", "lc-a ic", function () { editarPedidoLocal(x.p.id, "Mesa " + x.m.mesa + " · #" + x.n); }, "Editar pedido"));
      a.appendChild(conIco(btn("", "lc-a ic", function () { eliminarPedido(x.p.id, "#" + x.n + " de la mesa " + x.m.mesa, x.total); }, "Eliminar pedido"), "basura", "Eliminar"));
      a.appendChild(conIco(btn("", "lc-a ic", function () { reimprimir(x.p.id, ["cocina"]); }, "Reimprimir comanda de cocina"), "impresora", "Imprimir"));
      return a;
    }
    if (e.pe === "Por verificar") {
      a.appendChild(btn("✓ Confirmar pago", "lc-a ok", function () { confirmarPago(e); }));
      if (e.estado === "Nuevo" && !e.acep) a.appendChild(btn("Aceptar", "lc-a", function () { aceptar(e); }));
    } else if (e.estado === "Nuevo") a.appendChild(btn("✓ Aceptar y confirmar", "lc-a ok", function () { estado(e, "Confirmado"); }));
    if (e.estado === "Confirmado") a.appendChild(btn("▶ En preparación", "lc-a", function () { estado(e, "En preparación"); }));
    if (e.estado === "En preparación" || e.estado === "Confirmado") a.appendChild(btn("✓ Listo", "lc-a ok", function () { estado(e, "Listo"); }));
    if (e.estado === "Listo" && e.canal === "delivery") a.appendChild(btn("En camino", "lc-a vino", function () { despachar(e); }));
    if ((e.estado === "Listo" && e.canal !== "delivery") || e.estado === "En camino") a.appendChild(btn("✓ Entregado", "lc-a ok", function () { entregado(e); }));
    if (!e.pagado && e.pe !== "Por verificar") a.appendChild(btn("Cobrar", "lc-a azul", function () { MZ.cobrarExt(e); }));
    if (e.canal === "delivery") {   // 13-dic: repartidor automático; se ve quién es, se cambia al tocarlo y el WhatsApp va en la misma tarjeta
      var rep = repDe(e.id); autoAsignar(e, rep);
      var nomRep = rep && rep.repartidor, au = AUTO[e.id];
      var repartir = btn("Repartidor · " + (nomRep || (au && au.estado === "pend" ? "asignando…" : e.estado === "Listo" || e.estado === "En camino" ? "elegir" : "por asignar")), "lc-a lc-rep-b" + (nomRep ? "" : " sin"), function () { waRepartidor(e); });
      repartir.title = nomRep ? "Cambiar repartidor" : "Elegir repartidor";
      a.appendChild(repartir);
      if (rep && rep.repartidorId) a.appendChild(btn("WhatsApp al repartidor", "lc-a wa", function (ev) { enviarWaRep(e, rep.repartidorId, ev.currentTarget); }));
    }
    var wa = MZ.botonWa && MZ.botonWa(e.tel, e.nombre, e.n, "lc-a wa"); if (wa) a.appendChild(wa);   // 💬 WhatsApp al cliente
    a.appendChild(btn("Pago", "lc-a", function () { cambiarPagoPedido({ numero: e.id, nro: e.n, canal: e.canal, nombre: e.nombre, pago: e.pago, total: e.aCobrar }); }, "Cambiar el método de pago"));
    a.appendChild(btn("✎", "lc-a ic", function () { editarPedidoLocal(e.id, "#" + e.n + " " + e.nombre); }, "Editar pedido"));
    a.appendChild(conIco(btn("", "lc-a ic", function () { eliminarPedido(e.id, "#" + e.n + " de " + e.nombre, e.aCobrar); }, "Eliminar pedido"), "basura", "Eliminar"));
    a.appendChild(conIco(btn("", "lc-a ic", function () { reimprimir(e.id); }, "Reimprimir"), "impresora", "Imprimir"));
    return a;
  }
  function conIco(b, n, txt) { b.textContent = ""; if (window.PG_ICO) b.appendChild(window.PG_ICO(n)); else b.textContent = txt; return b; }
  function btnIc(b, t) { b.title = t; b.setAttribute("aria-label", t); return b; }
  /* Piero 13-dic: nada de confirm()/alert() del navegador. Lo destructivo pide confirmación en una ventana propia;
     dentro de un formulario abierto, el mismo botón pide un segundo toque (así no se pierde lo escrito). */
  function confirmar(titulo, texto, rotulo, fn) {
    var hecho = false;
    MZ.abrirModal(titulo, [h("p", "lc-conf", texto)], [btn("Volver", "btn", MZ.cerrarModal), btn(rotulo, "btn prim lc-peligro", function () {
      if (hecho) return; hecho = true; MZ.cerrarModal(); fn();
    })]);
  }
  function armado(b, txt) {
    if (b.dataset.armado === "1") {
      clearTimeout(b._tArm); delete b.dataset.armado; b.classList.remove("lc-armado");
      if (b._txtArm != null) b.textContent = b._txtArm;
      return true;
    }
    b._txtArm = b.textContent; b.dataset.armado = "1"; b.classList.add("lc-armado"); b.textContent = txt;
    b._tArm = setTimeout(function () { if (b.dataset.armado !== "1") return; delete b.dataset.armado; b.classList.remove("lc-armado"); b.textContent = b._txtArm; }, 6000);
    return false;
  }
  function estado(e, nuevo) {
    var antes = e.estado;
    optimista({ mz: "l_estado", id: e.id, estado: nuevo, esperado: antes }, nuevo === "Entregado" && !e.pagado ? "Pedido #" + e.n + " entregado · sigue por cobrar" : "Pedido " + nuevo.toLowerCase());
  }
  function entregado(e) { estado(e, "Entregado"); }
  function aceptar(e) {
    optimista({ mz: "l_aceptar", id: e.id }, "Pedido aceptado");
  }
  function confirmarPago(e) {
    llamar({ mz: "l_pago", id: e.id }).then(function (r) {
      if (!r.ok) { MZ.toast(r.error || "No se pudo confirmar.", "mal"); return; }
      MZ.toast("✓ Pago confirmado · #" + e.n, "ok"); S.v = ""; MZ.sondear(); MZ.pintar();
    }).catch(function () { MZ.toast("Sin conexión.", "mal"); });
  }
  var capturas = new Map();
  function leerCaptura(e) {
    if (capturas.has(e.id)) return capturas.get(e.id);
    var carga = llamar({ mz: "l_captura", id: e.id }).then(function (r) {
      if (!r.ok || !r.img) throw new Error(r.error || "Captura no disponible.");
      return /^data:image\//.test(r.img) ? r.img : "data:image/jpeg;base64," + r.img;
    }).catch(function (error) {
      setTimeout(function () { if (capturas.get(e.id) === carga) capturas.delete(e.id); }, 10000);
      throw error;
    });
    if (capturas.size >= 24) capturas.delete(capturas.keys().next().value);
    capturas.set(e.id, carga);
    return carga;
  }
  function fotoCaptura(c, e, mini) {
    PG_SPINNER(c);
    leerCaptura(e).then(function (src) {
      var img = h("img");
      img.alt = mini ? "" : "Captura del pago";
      img.src = src;
      c.replaceChildren(img);
    }).catch(function () { c.textContent = mini ? "Captura" : "Captura no disponible."; });
  }
  function miniCaptura(e) {
    var b = btn("", "lc-captura-mini", function () { verCaptura(e); }, "Ver captura del pago");
    b.setAttribute("aria-label", "Ver captura del pago");
    fotoCaptura(b, e, true);
    return b;
  }
  function verCaptura(e) {
    var c = h("div", "lc-captura"), pie = [btn("Cerrar", "btn", MZ.cerrarModal)];
    if (e.pe === "Por verificar") pie.push(btn("Confirmar pago", "btn prim", function () { MZ.cerrarModal(); confirmarPago(e); }));
    MZ.abrirModal("Captura de pago · #" + e.n, [c], pie);
    fotoCaptura(c, e, false);
  }
  function reimprimir(id, tipos) {
    optimista({ mz: "l_reimp", id: id, tipos: tipos || null }, "Impresión en cola");
  }
  /* Piero 12-dic: ningún delivery sale sin repartidor. Si no tiene, se asigna solo (único disponible, o por prioridad y carga); si no hay, se elige. */
  function despachar(e) {
    var rep = repDe(e.id);
    if (rep && rep.repartidor) { estado(e, "En camino"); return; }
    optimista({ mz: "l_reparto_auto_asignar", id: e.id, localVista: { despachar: true, esperado: e.estado } },
      "Despacho en cola", null, function (x) {
        if (!x.asignado && !MZ.capa.classList.contains("on")) waRepartidor(e);
      });
  }
  /* asignación automática al quedar listo (el servidor elige por prioridad y carga; l_reparto_auto_asignar solo asigna pedidos «Listo») */
  var AUTO = {};
  function autoAsignar(e, rep) {
    if ((rep && rep.repartidor) || e.pendiente || e.estado !== "Listo") return;
    var a = AUTO[e.id]; if (a && (a.estado === "pend" || Date.now() - a.ts < 120000)) return;
    if (MZ.operacionesVisibles().some(function (it) { return /^l_reparto_(auto_)?asignar$/.test(it.o.mz) && String(it.o.id) === String(e.id) && !it.r; })) return;
    AUTO[e.id] = { estado: "pend", ts: Date.now() };
    accion({ mz: "l_reparto_auto_asignar", id: e.id }).then(function (r) { AUTO[e.id] = { estado: r && r.asignado ? "ok" : "no", ts: Date.now() }; if (r && r.asignado) pedirTablero(true); else MZ.refrescar(); })
      .catch(function () { AUTO[e.id] = { estado: "no", ts: Date.now() }; MZ.refrescar(); });
  }
  /* WhatsApp con los datos del pedido al repartidor, desde la tarjeta. La pestaña se abre en el mismo toque (si no, el navegador la bloquea). */
  function enviarWaRep(e, repId, b) {
    var w = null; try { w = window.open("", "_blank"); } catch (er) { w = null; }
    if (b) b.disabled = true;
    accion({ mz: "l_reparto_wa", numero: e.id, esperado: repId }).then(function (x) {
      if (b) b.disabled = false;
      if (!x || !x.telefono) { if (w) w.close(); MZ.toast("El repartidor no tiene celular registrado.", "mal"); return; }
      var url = "https://wa.me/" + String(x.telefono).replace(/\D/g, "") + "?text=" + encodeURIComponent(x.texto || "");
      if (w && !w.closed) { try { w.opener = null; } catch (er2) { /* sin acceso */ } w.location.href = url; }
      else window.open(url, "_blank", "noopener");
    }).catch(function (er) { if (b) b.disabled = false; if (w) w.close(); MZ.toast(errTxt(er), "mal"); });
  }
  function sugerirGrupos() {
    var cuerpo = PG_SPINNER(h("div"));
    MZ.abrirModal("Agrupar deliveries", [cuerpo], [btn("Cerrar", "btn", MZ.cerrarModal)]);
    accion({ mz: "l_reparto_sugerir_grupos" }).then(function (r) {
      cuerpo.textContent = "";
      var g = (r && r.grupos) || [];
      if (!g.length) { cuerpo.appendChild(h("p", "lc-vacio", "No hay deliveries cercanos y compatibles para agrupar ahora.")); return; }
      g.forEach(function (x) {
        var f = h("div", "lc-gfila"), t = h("div", "lc-gfila__t");
        t.appendChild(h("b", null, x.pedidos.map(function (p) { return "#" + (p.numero || p.id); }).join(" + ")));
        t.appendChild(h("small", null, "Hasta " + (Math.round((x.distanciaMaxKm || 0) * 10) / 10) + " km" + (x.salidaSugerida ? " · salida " + new Date(x.salidaSugerida).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" }) : "")));
        f.appendChild(t); cuerpo.appendChild(f);
      });
      cuerpo.appendChild(h("p", "lc-nota", "Es solo una sugerencia: asigna el mismo repartidor si no perjudica la entrega."));
    }).catch(function (er) { cuerpo.textContent = errTxt(er); });
  }
  function waRepartidor(e, asignado) {
    var dir = ((T && T.reparto && T.reparto.directorio) || []).slice();
    var actual = repDe(e.id), c = h("div", "lc-reps"), titulo = "Repartidor · #" + e.n;

    function mostrar(nombre, id) {
      c.textContent = "";
      c.appendChild(h("b", null, nombre || "Sin asignar"));
      if (!id) return;
      var preparar = btn("Abrir WhatsApp", "btn prim", function () {
        preparar.disabled = true;
        accion({ mz: "l_reparto_wa", numero: e.id, esperado: id }).then(function (x) {
          if (!x.telefono) { preparar.remove(); c.appendChild(h("p", null, "Sin celular")); return; }
          var enlace = h("a", "btn prim", "Abrir WhatsApp");
          enlace.href = "https://wa.me/" + x.telefono.replace(/\D/g, "") + "?text=" + encodeURIComponent(x.texto);
          enlace.target = "_blank"; enlace.rel = "noopener";
          preparar.replaceWith(enlace);
        }).catch(function (er) { preparar.disabled = false; MZ.toast(errTxt(er), "mal"); });
      });
      c.appendChild(preparar);
    }

    function asignar(id) {
      var elegido = id ? dir.find(function (r) { return String(r.id) === String(id); }) : dir.find(function (r) { return r.whatsapp; });
      if (!elegido) return;
      optimista({ mz: "l_reparto_asignar", id: e.id, numero: e.id, repartidorId: id, localVista: { nombre: elegido.nombre, id: elegido.id } },
        "Repartidor asignado", MZ.cerrarModal, function (x) {
          if (x.repartidorId && !MZ.capa.classList.contains("on") && S.pest === "todos") waRepartidor(e, x);
        });
    }

    function alta() {
      c.textContent = "";
      var form = h("form", "lc-reps");
      var nombre = h("input"), celular = h("input");
      nombre.required = true; nombre.maxLength = 80;
      celular.type = "tel"; celular.inputMode = "numeric"; celular.required = true;
      celular.placeholder = "9XX XXX XXX";
      [[nombre, "Nombre"], [celular, "Celular"]].forEach(function (par) {
        var label = h("label", null, par[1]);
        label.appendChild(par[0]); form.appendChild(label);
      });
      var guardar = h("button", "btn prim", "Guardar"); guardar.type = "submit";
      var volver = btn("Volver", "btn", opciones); volver.type = "button";
      form.appendChild(guardar); form.appendChild(volver);
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var cel = celular.value.replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, "");
        if (!/^9\d{8}$/.test(cel)) { MZ.toast("Escribe un celular de 9 dígitos que empiece con 9.", "mal"); guardar.disabled = false; volver.disabled = false; return; }
        optimista({ mz: "l_repartidor_alta", nombre: nombre.value.trim(), celular: cel }, "Repartidor en cola", opciones, function (r) {
          if (!dir.some(function (m) { return m.id === r.id; })) dir.push(r);
          if (c.isConnected) opciones();
        });
      });
      c.appendChild(form); nombre.focus();
    }

    function opciones() {
      c.textContent = "";
      dir.forEach(function (r) {
        var b = btn(r.nombre, "lc-rep", function () { asignar(r.id); });
        if (actual && actual.repartidorId === r.id) b.appendChild(h("small", null, "Asignado"));
        else if (!r.whatsapp) b.appendChild(h("small", null, "Sin celular"));
        b.disabled = !r.whatsapp;
        c.appendChild(b);
      });
      MZ.operacionesVisibles().forEach(function (it) {
        if (it.o.mz === "l_repartidor_alta" && !it.r) c.appendChild(h("p", "lc-nota", it.o.nombre + " · por sincronizar"));
      });
      c.appendChild(btn("Añadir repartidor", "lc-rep", alta));
    }

    if (asignado) mostrar(asignado.repartidor, asignado.repartidorId);
    else if ([e.estado, actual && actual.estado].some(function (estado) {
      return /^(En camino|Entregado|Cancelado|Rechazado|Anulado)$/.test(estado);
    })) mostrar(actual && actual.repartidor, actual && actual.repartidorId);
    else opciones();
    MZ.abrirModal(titulo, [c], [btn("Cerrar", "btn", MZ.cerrarModal)]);
  }

  /* ---------- columna derecha de «Todos» ---------- */
  function caja(tit, cls) { var d = h("section", "lc-card" + (cls ? " " + cls : "")); d.appendChild(h("h3", null, tit)); return d; }
  function promoEnFecha(pr, iso) {
    if (pr.desde && iso < pr.desde) return false;
    if (pr.hasta && iso > pr.hasta) return false;
    if (pr.excluir && pr.excluir.indexOf(iso) >= 0) return false;
    if (pr.extra && pr.extra.indexOf(iso) >= 0) return true;
    var p = iso.split("-"); return !pr.dias || pr.dias.indexOf(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()) >= 0;
  }
  function promosHoy() {
    var iso = diaLima().toISOString().slice(0, 10), out = [];
    (MZ.C.secciones || []).forEach(function (s) {
      (s.grupos || []).forEach(function (g) { (g.items || []).forEach(function (it) {
        if ((it.promo && promoEnFecha(it.promo, iso)) || (it.destacado === "hoy" && !it.agotado)) out.push(it);
      }); });
    });
    return out;
  }
  function proximaPromo() {
    var base = diaLima(), dias = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
    for (var i = 1; i <= 14; i++) {
      var d = new Date(base.getTime() + i * 86400000), iso = d.toISOString().slice(0, 10), hit = null;
      (MZ.C.secciones || []).forEach(function (s) { (s.grupos || []).forEach(function (g) { (g.items || []).forEach(function (it) { if (!hit && it.promo && promoEnFecha(it.promo, iso)) hit = it; }); }); });
      if (hit) return { it: hit, dia: i === 1 ? "mañana" : dias[d.getUTCDay()] };
    }
    return null;
  }
  function fotoUrl(it) { var u = String(it.foto || ""); if (!u) return ""; return /^(https?:|data:|\/)/.test(u) ? u : "/" + u; }
  function cardPromo() {
    var d = caja("Promoción de hoy", "lc-promo"), ps = promosHoy();
    if (!ps.length) {
      d.appendChild(h("p", "lc-vacio", "Hoy no hay promoción activa."));
      var px = proximaPromo(); if (px) d.appendChild(h("p", "lc-nota", "Próxima: " + px.dia + " · " + px.it.n + (px.it.p != null ? " (" + soles(px.it.p) + ")" : "")));
      return d;
    }
    ps.slice(0, 3).forEach(function (it) {
      var f = h("div", "lc-promo__i");
      var fu = fotoUrl(it); if (fu) { var ft = h("div", "lc-promo__f"); ft.style.backgroundImage = "url('" + fu.replace(/'/g, "%27") + "')"; f.appendChild(ft); }
      var tx = h("div", "lc-promo__tx"); tx.appendChild(h("b", null, it.n)); if (it.g) tx.appendChild(h("small", null, it.g));
      tx.appendChild(h("span", "lc-promo__p", it.p != null ? soles(it.p) + (it.pa ? " · antes " + soles(it.pa) : "") : ""));
      if (it.agotado) tx.appendChild(h("span", "lc-agot", "No disponible"));
      f.appendChild(tx); d.appendChild(f);
    });
    return d;
  }
  function noDisponibles() {
    var r = Object.keys(MZ.PROD).map(function (k) { return MZ.PROD[k]; }).filter(function (it) { return it.agotado; });
    (MZ.SALSAS_TODAS || []).forEach(function (x) { if (x.agotado) r.push({ id: x.id, n: "Salsa " + (x.n || x.id), _salsa: x }); });
    return r;
  }
  function cambiarDisp(it, disponible, luego) {
    MZ.guardarDisponibilidad(it, !disponible, "", luego, true);
  }
  function cardNoDisp() {
    var d = caja("No disponibles hoy", "lc-nodisp"), l = noDisponibles();
    if (!l.length) d.appendChild(h("p", "lc-vacio", "Toda la carta disponible."));
    l.slice(0, 12).forEach(function (it) {
      var f = h("div", "lc-nd"); f.appendChild(h("span", null, MZ.nombreEs(it) || it.n));
      f.appendChild(btn("Reactivar", "lc-a ok", function () { cambiarDisp(it, true); })); d.appendChild(f);
    });
    if (l.length > 12) d.appendChild(h("p", "lc-vacio", "+ " + (l.length - 12) + " más"));
    d.appendChild(btn("＋ Marcar no disponible", "lc-link", ventanaNoDisp));
    return d;
  }
  function ventanaNoDisp() {
    var bus = h("input", "campo"); bus.type = "search"; bus.placeholder = "Buscar plato o producto…";
    var lista = h("div", "agot");
    var todos = Object.keys(MZ.PROD).map(function (k) { return MZ.PROD[k]; }).concat((MZ.SALSAS_TODAS || []).map(function (x) { return { id: x.id, n: "Salsa " + (x.n || x.id), _salsa: x }; }));
    function ag(it) { return it._salsa ? !!it._salsa.agotado : !!it.agotado; }
    function pintarL() {
      lista.textContent = "";
      var q = MZ.norm(bus.value).trim();
      todos.filter(function (it) { return !q || MZ.norm((MZ.nombreEs(it) || "") + " " + it.n + " " + (it.g || "")).indexOf(q) >= 0; })
        .sort(function (a, b) { return ag(b) - ag(a); }).slice(0, 80).forEach(function (it) {
          var a = ag(it), f = btn("", "agot__f" + (a ? " on" : ""), function () { cambiarDisp(it, a, pintarL); });
          f.appendChild(h("span", null, (MZ.nombreEs(it) || it.n) + (it._sec ? " · " + (it._sec.id === "tienda" ? "Tienda" : it._sec.titulo || "") : "")));
          f.appendChild(h("b", null, a ? "No disponible · reactivar" : "Disponible")); lista.appendChild(f);
          // tamaños: agotar solo una variante (ej. la Familiar) — Fase 2
          if (!a && !it._salsa && it.t && it.t.length > 1) {
            var ft = h("div", "agot__tams");
            it.t.forEach(function (x) {
              var off = (it.at || []).indexOf(x[0]) >= 0;
              ft.appendChild(btn("" + MZ.tamEs(x[0]) + (off ? " agotada" : ""), "btn peq" + (off ? " on" : ""), function (ev) {
                var b3 = ev.currentTarget; if (b3.disabled) return;
                MZ.guardarDisponibilidad(it, !off, x[0], pintarL);
              }));
            });
            lista.appendChild(ft);
          }
        });
    }
    bus.addEventListener("input", pintarL); pintarL();
    MZ.abrirModal("Disponibilidad de hoy", [h("p", "vacio", "Se aplica al instante en el salón, el QR de mesa, la web y el delivery. Queda registrado quién lo cambió."), bus, lista]);
    setTimeout(function () { bus.focus(); }, 60);
  }
  function cardComp() {
    var d = caja("Comprobantes por emitir", "lc-compc"), n = T ? T.comp || 0 : 0;
    var f = h("div", "lc-big"); f.appendChild(h("b", n ? "rojo" : "", String(n))); f.appendChild(h("span", null, n === 1 ? "pedido pidió boleta o factura" : "pedidos pidieron boleta o factura"));
    d.appendChild(f);
    d.appendChild(btn("Ir a comprobantes ›", "lc-link", function () { irTab("cobros"); }));
    return d;
  }
  function cardImpresora() {
    var d = caja("Impresora del local", "lc-impc"), imp = T && T.imp;
    if (!imp) { d.appendChild(PG_SPINNER(h("p", "lc-vacio"))); return d; }
    var c = imp.cola || {};
    var est = h("p", "lc-imp-est " + (imp.viva ? "ok" : "mal"));
    est.appendChild(h("i", "lc-dot"));
    est.appendChild(document.createTextNode(imp.viva ? "Conectada · último latido hace " + (imp.haceSeg || 0) + " s" : imp.latido ? "Sin señal del programa (hace " + haceTxt(imp.latido) + ")" : "Programa local no conectado"));
    d.appendChild(est);
    var l = h("div", "lc-imp-n");
    [["Pendientes", c.pend || 0], ["Con error", c.fall || 0], ["Programados", c.prog || 0]].forEach(function (x) { var s = h("div"); s.appendChild(h("b", x[0] === "Con error" && x[1] ? "rojo" : "", String(x[1]))); s.appendChild(h("small", null, x[0])); l.appendChild(s); });
    d.appendChild(l);
    if (!imp.viva) d.appendChild(h("p", "lc-nota", respaldoOn() ? "Respaldo activo: esta computadora imprime por Chrome lo pendiente." : "Respaldo por Chrome apagado en este equipo."));
    if (!imp.auto) d.appendChild(h("p", "lc-nota", "La impresión automática está apagada (Administración)."));
    d.appendChild(btn("Imprimir pendientes", "btn peq lc-b", imprimirPendientes));
    return d;
  }
  function cardReparto() {
    var rp = T && T.reparto; if (!rp || !(rp.repartidores || []).length) return null;
    var d = caja("Repartidores", "lc-repc");
    rp.repartidores.forEach(function (r) {
      var f = h("div", "lc-repf" + (r.enLinea ? " linea" : "")); f.appendChild(h("i", "lc-dot"));
      f.appendChild(h("b", null, r.nombre)); f.appendChild(h("small", null, !r.vinculado ? "sin enlace" : r.enLinea ? (r.activos ? "en ruta · " + r.activos : r.estado || "disponible") : "sin conexión"));
      d.appendChild(f);
    });
    var sin = (rp.filas || []).filter(function (f) { return !f.repartidor && ["Pendiente", "Ofrecido"].indexOf(f.estado) >= 0; }).length;
    if (sin) d.appendChild(h("p", "lc-nota rojo", sin + (sin === 1 ? " delivery listo sin repartidor" : " deliveries listos sin repartidor")));
    d.appendChild(btn("Sugerir agrupación", "lc-a", sugerirGrupos));
    return d;
  }
  function historial() {
    var d = h("details", "lc-hist lc-plegable"); if (AB.hist) d.open = true;
    d.addEventListener("toggle", function () { AB.hist = d.open; guardarAb(); });
    var l = (T && T.hist) || [], tot = l.reduce(function (a, x) { return a + (x.total || 0); }, 0);
    var sm = h("summary"); sm.appendChild(h("span", null, "Historial del día · " + l.length + (l.length === 1 ? " entregado o cobrado" : " entregados o cobrados"))); d.appendChild(sm);
    if (!l.length) { d.appendChild(h("p", "lc-vacio", "Todavía no hay pedidos entregados ni cuentas cobradas hoy.")); return d; }
    var tb = h("table", "lc-tabla"), th = h("tr");
    ["Hora", "Tipo", "Cliente / mesa", "Pago", "Estado", "Total"].forEach(function (t) { th.appendChild(h("th", null, t)); }); tb.appendChild(th);
    l.forEach(function (x) {
      var tr = h("tr");
      tr.appendChild(h("td", null, x.hora));
      tr.appendChild(h("td", null, x.tipo === "mesa" ? "Mesa" : x.tipo === "delivery" ? "Delivery" : "Recojo"));
      tr.appendChild(h("td", null, x.tipo === "mesa" ? "Mesa " + x.mesa + (x.mozo ? " · " + x.mozo : "") : "#" + x.n + " " + (x.nombre || "")));
      tr.appendChild(h("td", null, x.pago || (x.pagado ? "Pagado" : "—")));
      tr.appendChild(h("td", null, x.estado + (x.tipo !== "mesa" && !x.pagado && x.estado !== "Cancelado" ? " · por cobrar" : "")));
      tr.appendChild(h("td", "num", soles(x.total)));
      tb.appendChild(tr);
    });
    d.appendChild(tb);
    d.appendChild(h("p", "lc-nota", "Suma de lo listado: " + soles(tot)));
    return d;
  }

  /* ---------- mapa de delivery: activos (color por estado) y entregados hoy (gris) ---------- */
  var MAPAS = {};
  function puntosDelivery(conEntregados) {
    var act = (S.externos || []).filter(function (x) { return x.canal === "delivery" && x.lat != null && x.lng != null && !(x.estado === "Entregado" && x.pagado); })
      .map(function (x) { return { lat: x.lat, lng: x.lng, n: x.n, nombre: x.nombre, estado: x.estado, dir: x.dir, total: x.aCobrar, x: x }; });
    var ent = conEntregados ? ((T && T.hist) || []).filter(function (x) { return x.tipo === "delivery" && x.lat != null && x.lng != null; })
      .map(function (x) { return { lat: x.lat, lng: x.lng, n: x.n, nombre: x.nombre, estado: "Entregado", total: x.total, ent: true }; }) : [];
    return act.concat(ent);
  }
  function mapaDelivery(clave, titulo, siempre) {
    var abiertoM = siempre || !!AB[clave], pts = puntosDelivery(true);
    var nAct = pts.filter(function (p) { return !p.ent; }).length, nEnt = pts.length - nAct;
    var sinUbi = (S.externos || []).filter(function (x) { return x.canal === "delivery" && (x.lat == null || x.lng == null) && x.estado !== "Entregado"; }).length;
    var w = h("section", "mapa mapa-del lc-plegable" + (abiertoM ? " abierto" : ""));
    if (!siempre) {
      var cab = btn("", "mapa__cab", function () { AB[clave] = !AB[clave]; guardarAb(); MZ.pintar(); });
      cab.setAttribute("aria-expanded", abiertoM ? "true" : "false");
      cab.appendChild(h("span", "mapa__t", titulo + " · " + nAct + " en curso · " + nEnt + " entregados"));
      if (sinUbi) cab.appendChild(h("span", "mapa__b", sinUbi + " sin ubicación"));
      cab.appendChild(h("span", "esp")); cab.appendChild(h("span", "mapa__f", abiertoM ? "▴" : "▾"));
      w.appendChild(cab);
    }
    if (!abiertoM) return w;
    var M = MAPAS[clave] || (MAPAS[clave] = { div: h("div", "mapa-lf lc-lf"), mapa: null, capa: null });
    var cuerpo = h("div", "mapa__cuerpo"); cuerpo.appendChild(M.div);
    var lg = h("div", "mapa__leyenda");
    [["nuevo", "Por atender"], ["prep", "En cocina"], ["listo", "Listo"], ["camino", "En camino"], ["ent", "Entregado"]].forEach(function (x) { lg.appendChild(h("span", "lg lc-lg-" + x[0], x[1])); });
    cuerpo.appendChild(lg); w.appendChild(cuerpo);
    MZ.cargarLeaflet(function () { setTimeout(function () { pintarMapa(M, pts); }, 0); });
    return w;
  }
  var COLOR = { "Nuevo": "#b6232a", "Confirmado": "#2d5f8a", "En preparación": "#2d5f8a", "Listo": "#2f7a3a", "En camino": "#6b3fa0", "Entregado": "#9a8f86" };
  function pintarMapa(M, pts) {
    var L = window.L; if (!L || !M.div.isConnected) return;
    var loc = ((MZ.C.pedidos || {}).deliveryTarifas || {}).local || { lat: -8.1278775, lng: -79.040603 };
    if (!M.mapa) {
      M.mapa = L.map(M.div, { zoomControl: true, attributionControl: true, scrollWheelZoom: true });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(M.mapa);
      M.capa = L.layerGroup().addTo(M.mapa);
    }
    M.capa.clearLayers();
    var b = [[loc.lat, loc.lng]];
    L.circleMarker([loc.lat, loc.lng], { radius: 10, color: "#4a1519", fillColor: "#a9803f", fillOpacity: 1, weight: 3 }).bindTooltip("Pasta Gallo").addTo(M.capa);
    pts.forEach(function (p) {
      b.push([p.lat, p.lng]);
      var mk = L.circleMarker([p.lat, p.lng], { radius: p.ent ? 7 : 12, color: "#fff", weight: 2, fillColor: COLOR[p.estado] || "#b6232a", fillOpacity: p.ent ? 0.75 : 0.95 })
        .bindPopup("<b>#" + p.n + " " + MZ.escHtml(p.nombre) + "</b><br>" + MZ.escHtml(p.dir || "") + "<br>" + MZ.escHtml(p.estado) + " · " + soles(p.total));
      if (!p.ent) mk.bindTooltip("#" + p.n, { permanent: true, direction: "top", className: "lf-num" });
      mk.addTo(M.capa);
    });
    M.mapa.invalidateSize();
    M.mapa.fitBounds(b, { padding: [30, 30], maxZoom: 15 });
  }

  /* =========================== «PARA LLEVAR / DELIVERY» =========================== */
  function vistaLlevar(w) {
    var ext = (S.externos || []).slice().sort(function (a, b) { return MZ.tsSalida(a) - MZ.tsSalida(b); });
    var lle = ext.filter(function (x) { return x.canal !== "delivery"; }), del = ext.filter(function (x) { return x.canal === "delivery"; });
    var g = h("div", "lc-ll");
    function bloque(tit, lista, vacio, tipo) {
      var s = h("section", "lc-ll__col"), c = h("div", "lc-col__cab"); c.appendChild(h("b", null, tit)); c.appendChild(h("span", "lc-n", String(lista.length))); s.appendChild(c);
      if (!lista.length) s.appendChild(h("p", "lc-col__vacio", vacio));
      lista.forEach(function (x) { s.appendChild(tarjeta({ k: "e" + x.id, tipo: tipo, x: x, ts: x.ts, sal: MZ.tsSalida(x), hora: x.hora, n: x.n, estado: x.estado, col: colDe(x.estado, x),
        titulo: x.nombre, resp: x.mozo || (x.origen === "web" || !x.origen ? "Web" : ""), lineas: x.lineas || [], total: x.aCobrar })); });
      return s;
    }
    g.appendChild(bloque("Recojo", lle, "Sin pedidos de recojo. Usa «Recojo»: primero los productos, al final el nombre del cliente.", "llevar"));
    g.appendChild(bloque("Delivery", del, "Sin deliveries en curso.", "delivery"));
    var der = h("aside", "lc-ll__der");
    der.appendChild(mapaDelivery("mapaLl", "Mapa", true));
    var rp = cardReparto(); if (rp) der.appendChild(rp);
    else der.appendChild((function () { var d = caja("Reparto"); d.appendChild(T && T.reparto ? h("p", "lc-vacio", "Elige un repartidor.") : PG_SPINNER(h("p", "lc-vacio"))); return d; })());
    var viejos = MZ.legadoLlevar();
    if (viejos.length) { var sv = caja("Recojo (sistema anterior)"); var gm = h("div", "mesas llevar"); viejos.forEach(function (m) { gm.appendChild(MZ.botonMesa(m)); }); sv.appendChild(gm); der.appendChild(sv); }
    g.appendChild(der);
    w.appendChild(g);
  }

  /* =========================== «SALÓN» =========================== */
  /* =========================== «SALÓN» ===========================
     Mapa/cuadrícula de mesas (la misma del mozo) + panel de la mesa elegida con TODAS las acciones del salón.
     id de pedido = número INTERNO (campo id/numero del servidor), nunca el «#N» del día. */
  var DM = { mesa: null, cuenta: null, err: "", ts: 0, pidiendo: false, cerradas: false };
  var ESTADOS_PED = ["Nuevo", "En preparación", "Listo", "Entregado"];
  function vistaSalon(w) {
    var g = h("div", "lc-sal");
    var izq = h("div", "lc-sal__mapa"), v = MZ.vistaMesas(); v.classList.add("lc-salon"); izq.appendChild(v);
    if (DM.mesa) { var b = izq.querySelector('.mesa[data-k="' + DM.mesa + '"]'); if (b) b.classList.add("actual"); }
    g.appendChild(izq);
    var der = h("aside", "lc-sal__det");
    if (DM.cerradas) panelCerradas(der); else if (DM.mesa) panelMesa(der);
    else { der.appendChild(h("h3", null, "Toca una mesa")); der.appendChild(h("p", "lc-vacio", "Aquí aparecen sus pedidos y todas las acciones: agregar, cobrar, imprimir la cuenta, comprobante, juntar, pasar, editar, ajustar precio, reimprimir…")); }
    g.appendChild(der);
    w.appendChild(g);
  }
  function tocarMesaLocal(m) {
    if (m.unidaA) { var mp = MZ.mesaDe(m.unidaA); if (mp) m = mp; }
    if (m.estado === "libre") return false;   // mesa LIBRE: el flujo de siempre (ocupar → personas → platos → cocina)
    DM.mesa = String(m.mesa); DM.cerradas = false; DM.cuenta = null; DM.err = ""; DM.ts = Date.now();
    if (S.pest !== "salon") irTab("salon"); else MZ.refrescar();
    if (!m.pedidos) cargarMesa();
    return true;
  }
  function cargarMesa() {
    if (!DM.mesa || DM.pidiendo) return;
    var mesa = DM.mesa, revision = MZ.revisionCola(); DM.pidiendo = true;
    llamar({ mz: "cuenta", mesa: mesa }).then(function (r) {
      if (mesa !== DM.mesa || revision !== MZ.revisionCola()) return;
      if (r && r.ok) { DM.cuenta = r; DM.err = ""; } else { DM.cuenta = DM.cuenta || { pedidos: [], total: 0 }; DM.err = (r && r.error) || ""; }
    }).catch(function () { if (mesa === DM.mesa) DM.err = "Sin conexión: no se pudo leer la mesa."; })
      .then(function () { DM.pidiendo = false; DM.ts = Date.now(); MZ.refrescar(); });
  }
  function hacer(b, o, okTxt, luego) {
    optimista(o, typeof okTxt === "string" ? okTxt : "Guardado", cerrarSiVentana, function (r) {
      if (typeof okTxt === "function") MZ.toast(okTxt(r), r.impreso === false ? "mal" : "ok");
      if (luego) luego(r);
      cargarMesa();
    });
  }
  function ventanaBotones(titulo, nota, ops, alElegir) {   // ventana con botones grandes; ops = [{t, s?, v, on?}]
    var g = h("div", "lc-mets"), err = h("p", "err");
    ops.forEach(function (op) {
      var b = btn("", "lc-met" + (op.on ? " on" : ""), function () { alElegir(op.v, b, g, err); });
      b.appendChild(h("b", null, op.t)); if (op.s) b.appendChild(h("small", null, op.s));
      g.appendChild(b);
    });
    MZ.abrirModal(titulo, [nota ? h("p", "vacio", nota) : null, g, err], [btn("Cancelar", "btn", MZ.cerrarModal)]);
  }
  function hacerEnVentana(b, g, err, o, okTxt) {
    hacer(b, o, okTxt);
  }
  /* Panel de la mesa = el «detalleMesa» del Salón de Apps Script (Panel.html): cabecera, Atiende, Personas, nota, avisos,
     pedidos en tarjetas con sus líneas (tocar = entregada) y, abajo, los botones. Los controles del mozo (carta, cobro)
     solo se abren con «➕ Agregar productos» y «💳 Cobrar y cerrar». */
  var TXT_MESA = { libre: "Libre", sentada: "Sentados · sin pedido", cocina: "En cocina", listo: "Listo para servir", servida: "Servida", llama: "Llama", cuenta: "Cuenta solicitada", unida: "Unida" };
  function txtAlerta(m) { var a = m.alerta; if (!a) return ""; return a.tipo === "listo" ? "Pedido #" + a.numero + " listo hace " + a.min + " min sin entregar" : a.min + " min sentados sin pedir"; }
  function selectEn(opts, valor, alCambiar) {
    var s = h("select", "campo lc-det__sel");
    opts.forEach(function (o) { var op = h("option", null, o[1]); op.value = o[0]; s.appendChild(op); });
    s.value = valor == null ? "" : String(valor);
    s.addEventListener("change", function () { alCambiar(s.value, s); });
    return s;
  }
  function accionSel(s, o, okTxt) {
    hacer(null, o, okTxt);
  }
  function cuentaPanel(m) { return MZ.cuentaVisible(DM.cuenta, m.mesa); }
  function pedidosDeMesa(m) {   // pedidos de la cuenta (mz:'cuenta') completados con entregas/faltantes del estado (mz:'estado')
    var cu = cuentaPanel(m), base = cu && cu.pedidos ? cu.pedidos : (m.pedidos || []);
    return base.map(function (p) {
      var e = (m.pedidos || []).filter(function (q) { return String(q.id) === String(p.id); })[0] || {};
      var x = {}; Object.keys(p).forEach(function (k) { x[k] = p[k]; });
      if (!x.lineas && e.lineas) x.lineas = e.lineas;
      if (!x.entregado) x.entregado = e.entregado || [];
      if (x.falta == null) x.falta = e.falta != null ? e.falta : Math.max(0, (x.lineas || []).length - x.entregado.length);
      return x;
    });
  }
  function panelMesa(der) {
    var m = MZ.mesaDe(DM.mesa);
    der.classList.add("lc-det");
    var cab = h("div", "lc-det__cab");
    cab.appendChild(h("h3", null, "Mesa " + DM.mesa));
    if (!m) { cab.appendChild(h("span", "esp")); cab.appendChild(btn("×", "lc-det__x", function () { DM.mesa = null; MZ.refrescar(); }, "Cerrar")); der.appendChild(cab); der.appendChild(h("p", "lc-vacio", "Esta mesa ya no está activa.")); return; }
    var e = MZ.estadoMesa(m), peds = pedidosDeMesa(m), cu = cuentaPanel(m);
    var tot = cu && cu.total != null ? Number(cu.total) : Number(m.total) || 0;
    cab.appendChild(h("span", "lc-chip e-" + e, TXT_MESA[e] || e));
    cab.appendChild(h("span", "esp"));
    if (peds.length) cab.appendChild(h("b", "lc-det__tot", soles(tot)));
    cab.appendChild(btn("×", "lc-det__x", function () { DM.mesa = null; MZ.refrescar(); }, "Cerrar el panel"));
    der.appendChild(cab);
    var cu2 = h("div", "lc-det__cuerpo"), mesa = DM.mesa, libre = m.estado === "libre";
    // Atiende
    var mozos = (S.turno && S.turno.mozos) || [];
    var fa = h("div", "lc-det__fila"); fa.appendChild(h("b", null, "Atiende:"));
    var sa = selectEn([["", "— Sin mozo —"]].concat(mozos.map(function (z) { return [z.id, z.nombre + (z.trabaja === false ? " (hoy no tiene turno)" : "")]; })), m.atiende ? m.atiende.id : "", function (v, s) {
      var z = mozos.filter(function (x) { return x.id === v; })[0];
      accionSel(s, { mz: "pasar", mesa: mesa, a: v }, "Mesa " + mesa + (z ? " ahora la atiende " + z.nombre : " sin mozo"));
    });
    sa.disabled = libre; fa.appendChild(sa); cu2.appendChild(fa);
    if (m.alerta) cu2.appendChild(h("div", "lc-det__olv", "⏰ " + txtAlerta(m)));
    var bq = MZ.bloqueQr && MZ.bloqueQr(m); if (bq) cu2.appendChild(bq);   // QR de mesa: código y «✓ Hay gente en la mesa»
    // Personas
    var fp = h("div", "lc-det__fila"); fp.appendChild(h("b", null, "Personas:"));
    var nMax = MZ.maxPersonas ? MZ.maxPersonas(m) : 12, ops = [["", "—"]]; for (var i = 1; i <= nMax; i++) ops.push([String(i), String(i)]);
    if (m.personas > nMax) ops.push([String(m.personas), String(m.personas)]);
    var sp = selectEn(ops, m.personas || "", function (v, s) { if (!v) return; accionSel(s, { mz: "personas", mesa: mesa, personas: Number(v) }, "Mesa " + mesa + ": " + v + " persona(s)"); });
    fp.appendChild(sp); cu2.appendChild(fp);
    // nota
    if (libre) cu2.appendChild(h("p", "lc-det__nota", "Mesa libre" + (m.zona ? " · zona de " + m.zona.nombre : "") + ". Se asigna sola cuando un mozo la sienta o toma su pedido."));
    else cu2.appendChild(h("p", "lc-det__nota", "Desde las " + (m.desde || new Date(m.ts - S.desfase).toTimeString().slice(0, 5)) + " (" + minDesde(m.ts) + " min) · " + (peds.length ? peds.length + (peds.length === 1 ? " pedido" : " pedidos") : "todavía sin pedido")));
    // avisos de la mesa
    (S.avisos || []).filter(function (a) { return String(a.mesa) === String(mesa); }).forEach(function (a) {
      var txt = (a.texto || (a.motivo === "cuenta" ? "Cuenta solicitada" : "Llama al mozo")) + (a.detalle ? " · " + a.detalle : "") + (a.hora ? " · " + a.hora : "");
      if (a.silencioso) { cu2.appendChild(h("p", "lc-det__nota", txt)); return; }
      var av = h("div", "lc-det__aviso " + (a.motivo === "cuenta" ? "cuenta" : "mozo")); av.appendChild(h("span", null, txt));
      av.appendChild(btn("✓ Atendido", "lc-a ok", function (ev) { hacer(ev.currentTarget, { mz: "atender", id: a.id }, "✓ Aviso atendido"); }));
      cu2.appendChild(av);
    });
    if (DM.err) cu2.appendChild(h("p", "lc-banda", "⚠ " + DM.err));
    if (!cu && DM.pidiendo) cu2.appendChild(PG_SPINNER(h("p", "lc-vacio")));
    peds.forEach(function (p) { cu2.appendChild(p.id ? tarjetaPedMesa(p) : h("p", "lc-nota", (p.lineas || []).map(function (l) { return l.t; }).join(" · "))); });
    der.appendChild(cu2);
    // pie: pocos botones. REGLA (Piero 28-nov): primero «🖨 Imprimir comanda» grande; recién impresa aparece «💳 Cobrar y cerrar».
    var pie = h("div", "lc-det__pie");
    function b(txt, cls, fn) { var x = btn(txt, "lc-sb" + (cls ? " " + cls : ""), fn); pie.appendChild(x); return x; }
    var cuImp = { pedidos: peds, total: tot }, impresa = peds.length && MZ.comandaImpresa && MZ.comandaImpresa(mesa, cuImp);
    if (peds.length) {
      if (!impresa) {
        b("Imprimir comanda", "imprimir", function () { imprimirComandaLocal(mesa, cuImp); });
      } else {
        b("Cobrar y cerrar · " + soles(tot), "ok", function () { MZ.abrirMesa(mesa, function () { MZ.cobrar(); }); });
        b("✓ Comanda impresa · reimprimir", "impresa", function () { imprimirComandaLocal(mesa, cuImp, null, true); });
      }
      b("Comprobante", "", function () { comprobanteMesa(mesa, tot); });
    }
    b("Agregar productos", "vino", function () { MZ.abrirMesa(mesa); });
    // lo que casi no se usa va escondido en «Más opciones» para no equivocarse
    var mas = h("details", "lc-det__mas"); mas.appendChild(h("summary", null, "⋯ Más opciones"));
    var mw = h("div", "lc-det__masb");
    function bm(txt, cls, fn) { mw.appendChild(btn(txt, "lc-a" + (cls ? " " + cls : ""), fn)); }
    if (m.unidas && m.unidas.length) bm("Separar mesas", "", function (ev) { hacer(ev.currentTarget, { mz: "separar", mesa: mesa }, "Mesas separadas"); });
    else if (!(m.pagos && m.pagos.length)) bm("Juntar mesas", "", function () { juntarMesas(m); });
    if (peds.length) bm("Mover un pedido a otra mesa", "", function () { elegirPedido(peds, "¿Qué pedido se mueve?", function (p) { moverPedido(p, p.id || p.numero); }, true); });
    if (m.qr) bm("Cerrar la sesión del QR", "", function (ev) { hacer(ev.currentTarget, { mz: "qrcerrar", mesa: mesa }, "Sesión del QR cerrada"); });
    if (!libre) bm(peds.length ? "Eliminar mesa (borra sus pedidos)" : "Liberar mesa", "mal", function (ev) { eliminarMesa(m, peds, ev.currentTarget); });
    mas.appendChild(mw); pie.appendChild(mas);
    der.appendChild(pie);
  }
  /* «Imprimir comanda» desde el panel local: la cuenta del cliente sale en la impresora del local (mz:'pedircuenta') y queda marcada */
  function imprimirComandaLocal(mesa, cu, b, otra) {
    if (MZ.pendiente(/^pedircuenta$/, "mesa", mesa)) return;
    function volverAImprimir() { imprimirComandaLocal(mesa, cu, null, true); }
    optimista({ mz: "pedircuenta", mesa: mesa, otra: !!otra }, "Enviado", null, function (r) {
      MZ.marcarImpresa(mesa, r.cuenta || MZ.cuentaVisible(String(DM.mesa) === String(mesa) ? DM.cuenta : null, mesa) || cu);
      if (!r.repetido) MZ.esperarComanda(mesa, volverAImprimir);
      cargarMesa();
    });
  }

  /* eliminar mesa: borra (a la papelera) todos sus pedidos y libera la mesa. Escondido en «Más opciones». */
  function eliminarMesa(m, peds, b) {
    var vivos = peds.filter(function (p) { return p.estado !== "Cancelado"; });
    function hacerlo() {
      vivos.forEach(function (p) {
        optimista({ mz: "l_elimped", id: p.id || p.numero, mesaCola: String(m.mesa) }, "Pedido eliminado");
      });
      optimista({ mz: "liberar", mesa: m.mesa }, "Mesa libre");
    }
    if (!vivos.length) { hacerlo(); return; }   // mesa sin pedidos: se libera directo
    confirmar("Eliminar la mesa " + m.mesa, "Se borran sus " + vivos.length + (vivos.length === 1 ? " pedido" : " pedidos") + " (quedan en Eliminados y se pueden recuperar) y la mesa queda libre.", "Eliminar mesa", hacerlo);
  }
  function msgImp(ok) { return function (r) { return r && r.viva === false ? "En cola: sale cuando la impresora del local esté conectada" : ok; }; }
  function cerrarSiVentana() { if (MZ.capa && MZ.capa.classList && MZ.capa.classList.contains("on")) MZ.cerrarModal(); }
  /* si la mesa tiene un solo pedido se usa ese; si tiene varios, se elige con botones grandes */
  function elegirPedido(peds, titulo, fn, siempreVentana) {
    var vivos = peds.filter(function (p) { return p.estado !== "Cancelado"; });
    if (vivos.length === 1 && !siempreVentana) { fn(vivos[0], null); return; }
    if (vivos.length === 1) { fn(vivos[0], null); return; }
    var g = h("div", "lc-mets");
    vivos.forEach(function (p) {
      var bb = btn("", "lc-met", function () { fn(p, bb); });
      bb.appendChild(h("b", null, "#" + p.numero)); bb.appendChild(h("small", null, (p.hora || "") + " · " + (p.estado || "")));
      g.appendChild(bb);
    });
    MZ.abrirModal(titulo, [g], [btn("Cancelar", "btn", MZ.cerrarModal)]);
  }
  function tarjetaPedMesa(p) {
    var id = p.id || p.numero, canc = p.estado === "Cancelado", falta = Number(p.falta) || 0, n = (p.lineas || []).length;
    var d = h("div", "lc-det__ped" + (canc ? " canc" : ""));
    var c = h("div", "lc-det__pcab");
    c.appendChild(h("b", null, "#" + (p.numero != null ? p.numero : id)));
    c.appendChild(h("span", null, (p.hora || "") + " · " + (p.mozo ? p.mozo : "QR") + (p.de ? " · mesa " + p.de : "")));
    c.appendChild(h("span", "esp"));
    c.appendChild(h("span", "lc-chip e-" + MZ.norm(p.estado || "").replace(/\s/g, ""), !canc && n && !falta ? "✓ Entregado" : (p.estado || "")));
    var tit = "#" + (p.numero != null ? p.numero : id) + " · mesa " + DM.mesa;
    function ic(txt, etq, cls, fn) { var x = btn(txt, "lc-a ic" + (cls ? " " + cls : ""), fn, etq); x.title = etq; if (!txt) conIco(x, /Eliminar/.test(etq) ? "basura" : "precio", etq); c.appendChild(x); }
    if (!canc) {
      ic("✏️", "Editar este pedido", "", function () { editarPedidoLocal(id, tit); });
      ic("", "Eliminar el pedido", "mal", function (ev) {
        var bE = ev.currentTarget;
        confirmar("Eliminar el pedido " + tit, "Se quita de cocina, de la cuenta y de los reportes" + (p.total != null ? " (" + soles(p.total) + ")" : "") + ". Queda en Eliminados y se puede recuperar.", "Eliminar pedido", function () { hacer(bE, { mz: "l_elimped", id: id }, "Pedido " + tit + " eliminado"); });
      });
      ic("✖", "Cancelar el pedido", "mal", function (ev) { var bC = ev.currentTarget; confirmar("Cancelar el pedido " + tit, "Deja de sumar en la cuenta. Si tiene platos de cocina pendientes, se avisa a cocina.", "Cancelar pedido", function () { hacer(bC, { mz: "l_estado", id: id, estado: "Cancelado" }, "Pedido cancelado"); }); });
      ic("", "Ajustar el precio", "", function () { ajustarPrecio(p, id, tit); });
    }
    d.appendChild(c);
    var ls = h("div", "lc-det__lineas");
    if (n) (p.lineas || []).forEach(function (l, i) {
      var hecho = (p.entregado || []).indexOf(i) >= 0;
      var lb = btn("", "lc-det__l" + (hecho ? " ok" : ""), function (ev) { if (canc) return; hacer(ev.currentTarget, { mz: "entregar", id: id, lineas: [i], valor: !hecho }, hecho ? "Línea marcada como no entregada" : "✓ Entregada"); });
      lb.title = hecho ? "Entregado: tocar para deshacer" : "Tocar cuando se entregue";
      lb.appendChild(h("i", null, hecho ? "✓" : ""));
      lb.appendChild(h("span", null, l.e || l.t || ""));
      if (l.d) lb.appendChild(h("small", null, l.d));
      if (canc) lb.disabled = true;
      // mesa ↔ para llevar: solo si cocina aún no lo terminó ni se entregó (si ya salió, taper como cargo aparte)
      if (!canc && !hecho && !l.lk && !l.fx && !/^(Listo|En camino|Entregado)$/.test(p.estado || "")) {
        var fila = h("div", "lc-det__fila"), bm = btn(l.llevar ? "Llevar" : "Mesa", "lc-det__modo" + (l.llevar ? " llevar" : ""), function (ev) {
          hacer(ev.currentTarget, { mz: "modolinea", id: id, i: i, n: l.nb, hx: p.hx, llevar: !l.llevar }, function (r) { return (r && r.llevar ? "Para llevar" : "En mesa") + (r && r.impreso === false ? " · avisa a cocina: no se pudo imprimir" : ""); });
        });
        bm.title = "Cambiar entre en mesa y para llevar";
        fila.appendChild(lb); fila.appendChild(bm); ls.appendChild(fila);
      } else ls.appendChild(lb);
    });
    else if (p.detalle) ls.appendChild(h("pre", null, String(p.detalle).replace(/ — S\/ [\d.]+/g, "")));
    d.appendChild(ls);
    if (!canc && falta > 1) d.appendChild(btn("✓ Todo entregado", "lc-a ok", function (ev) { hacer(ev.currentTarget, { mz: "entregar", id: id, lineas: (p.lineas || []).map(function (x, i) { return i; }), valor: true }, "✓ Pedido " + tit + " entregado"); }));
    return d;
  }
  function elegirPersonas(m, titulo, fn) {
    var sillas = Number(m.sillas) > 0 ? Math.floor(Number(m.sillas)) : 12, ops = [];
    for (var i = 1; i <= sillas; i++) ops.push({ t: String(i), v: i, on: Number(m.personas) === i });
    ventanaBotones(titulo + (Number(m.sillas) > 0 ? " (máx. " + m.sillas + ")" : ""), "", ops, fn);
  }
  function pasarMesa(m) {
    var mozos = (S.turno && S.turno.mozos) || [];
    if (!mozos.length) { MZ.toast("Hoy no hay mozos de turno.", "mal"); return; }
    ventanaBotones("Pasar la mesa " + m.mesa + " a…", "Ahora: " + (m.atiende ? m.atiende.nombre : "sin mozo"),
      mozos.map(function (z) { return { t: z.nombre, v: z, on: m.atiende && m.atiende.id === z.id }; }),
      function (z, b, g, err) { hacerEnVentana(b, g, err, { mz: "pasar", mesa: m.mesa, a: z.id }, "Mesa " + m.mesa + " pasada a " + z.nombre); });
  }
  function juntarMesas(m) {
    var cand = MZ.mesasSalon().filter(function (x) { return x.mesa !== m.mesa && !x.unidaA && !(x.unidas && x.unidas.length) && !(x.pagos && x.pagos.length); });
    if (!cand.length) { MZ.toast("No hay otras mesas disponibles para unir.", "mal"); return; }
    var el = [], g = h("div", "lc-mets"), err = h("p", "err"), ok;
    cand.forEach(function (x) {
      var b = btn("", "lc-met", function () { var i = el.indexOf(x.mesa); if (i >= 0) el.splice(i, 1); else el.push(x.mesa); b.classList.toggle("on", i < 0); ok.disabled = !el.length; ok.textContent = el.length ? "Juntar mesa " + el.join(", ") + " con la " + m.mesa : "Elige las mesas"; });
      b.appendChild(h("b", null, "Mesa " + x.mesa)); b.appendChild(h("small", null, x.estado === "libre" ? "libre" : soles(x.total)));
      g.appendChild(b);
    });
    ok = btn("Elige las mesas", "btn prim", function () {
      hacer(ok, { mz: "juntar", mesa: m.mesa, mesas: el.slice() }, "Mesas unidas");
    });
    ok.disabled = true;
    MZ.abrirModal("Juntar mesas con la mesa " + m.mesa, [h("p", "vacio", "Las mesas que elijas pasan a una sola cuenta, la de la mesa " + m.mesa + ". Se pueden separar después."), g, err], [btn("Cancelar", "btn", MZ.cerrarModal), ok]);
  }
  function moverPedido(p, id) {
    var actual = String(p.de || DM.mesa);
    var ops = S.mesas.filter(function (x) { return x.activa && !x.unidaA && !x.llevar && String(x.mesa) !== actual; })
      .map(function (x) { return { t: "Mesa " + x.mesa, s: x.estado === "libre" ? "libre" : soles(x.total), v: x.mesa }; });
    if (!ops.length) { MZ.toast("No hay otra mesa activa.", "mal"); return; }
    ventanaBotones("Pedido #" + (p.numero || id) + " · ¿a qué mesa pasa?", "Está en la mesa " + actual + ". Cocina recibe un aviso del cambio.", ops,
      function (dest, b, g, err) { hacerEnVentana(b, g, err, { mz: "moverpedido", id: id, a: dest }, "Pedido #" + (p.numero || id) + " pasó a la mesa " + dest); });
  }
  function cambiarEstadoPed(p, id, tit) {
    ventanaBotones("Estado del pedido " + tit, "Ahora: " + (p.estado || "—"), ESTADOS_PED.map(function (x) { return { t: x, v: x, on: x === p.estado }; }),
      function (est, b, g, err) { hacerEnVentana(b, g, err, { mz: "l_estado", id: id, estado: est }, "✓ Pedido " + tit + ": " + est); });
  }
  var TIPOS_AJ = [["desc_pct", "Descuento %", "%"], ["desc_monto", "Descuento S/", "S/"], ["precio_final", "Precio final", "S/"], ["rec_monto", "Recargo S/", "S/"], ["rec_pct", "Recargo %", "%"], ["quitar", "Quitar ajuste", ""]];
  function ajustarPrecio(p, id, tit) {
    var tipo = "desc_pct", g = h("div", "lc-mets chico"), val = h("input", "campo"), mot = h("input", "campo"), err = h("p", "err"), ok, lv = h("label", "campo-l"), sv = h("span", null, "");
    val.type = "number"; val.min = "0"; val.step = "0.10"; val.inputMode = "decimal"; mot.maxLength = 120; mot.placeholder = "Motivo (obligatorio)";
    lv.appendChild(sv); lv.appendChild(val);
    var lm = h("label", "campo-l"); lm.appendChild(h("span", null, "Motivo")); lm.appendChild(mot);
    function pintarT() {
      g.querySelectorAll("button").forEach(function (y) { y.classList.toggle("on", y.dataset.v === tipo); });
      var t = TIPOS_AJ.filter(function (x) { return x[0] === tipo; })[0];
      lv.style.display = tipo === "quitar" ? "none" : ""; sv.textContent = "Valor (" + t[2] + ")";
      mot.placeholder = tipo === "quitar" ? "Motivo (opcional)" : "Motivo (obligatorio)";
    }
    TIPOS_AJ.forEach(function (t) { var b = btn(t[1], "lc-met", function () { tipo = t[0]; pintarT(); }); b.dataset.v = t[0]; g.appendChild(b); });
    ok = btn("Guardar ajuste", "btn prim", function () {
      var v = Number(val.value), m = mot.value.trim();
      if (tipo !== "quitar") {
        if (!(v > 0)) { err.textContent = "Escribe un valor mayor que 0."; val.focus(); return; }
        if (/pct$/.test(tipo) && v > 100) { err.textContent = "El porcentaje no puede pasar de 100."; return; }
        if (m.length < 3) { err.textContent = "Escribe el motivo (mínimo 3 letras)."; mot.focus(); return; }
      }
      var base = Number(p.totalOriginal || p.total_original) || (p.lineas || []).reduce(function (n, l) { return n + (Number(l.s) || 0); }, 0) || Number(p.total) || 0;
      var total = ({ desc_pct: base * (1 - v / 100), desc_monto: base - v, precio_final: v,
        rec_monto: base + v, rec_pct: base * (1 + v / 100), quitar: base })[tipo];
      hacer(ok, { mz: "l_ajustar", id: id, tipo: tipo, valor: tipo === "quitar" ? 0 : v, motivo: m,
        localVista: { pedido: { total: MZ.r2(Math.max(0, total)), totalOriginal: base } } }, "Precio ajustado");
    });
    pintarT();
    MZ.abrirModal("Ajustar precio · " + tit + (p.total != null ? " · " + soles(p.total) : ""), [h("p", "vacio", "No se puede ajustar un pedido ya cobrado o entregado."), g, lv, lm, err], [btn("Cancelar", "btn", MZ.cerrarModal), ok]);
  }
  function comprobanteMesa(mesa, total) {
    // 5-dic: el comprobante de una mesa sale SIEMPRE de su cobro (ítems congelados al cobrar): así no se mezclan mesas ni visitas
    MZ.toast("La boleta o factura de la mesa " + mesa + " se emite al cobrarla: en «Cobrar y cerrar» elige Boleta o Factura y escribe el DNI o RUC. Si ya se cobró, emítela en Comprobantes › Cobrado hoy.", "ok");
    return;
    function abrir() { formComp({ ref: { mesa: mesa }, tit: "Mesa " + mesa, total: total, pedido: "Mesa " + mesa, cli: {}, tipo: "Boleta" }); }
    if (COMP) { abrir(); return; }
    MZ.toast(PG_SPINNER(), "ok");
    llamar({ mz: "l_comp" }).then(function (r) { if (!r || !r.ok) { MZ.toast((r && r.error) || "No se pudo leer.", "mal"); return; } COMP = r; COMP.ts = Date.now(); abrir(); })
      .catch(function () { MZ.toast("Sin conexión.", "mal"); });
  }
  /* cuentas cerradas de hoy (mismo bloque que «Cuentas»): editar cobro, reabrir, eliminar y papelera */
  function registrosVisibles(datos) {
    var ops = MZ.operacionesVisibles();
    function proyectar(lista, tipo, clave) {
      return (lista || []).map(function (fila) {
        return ops.reduce(function (x, it) {
          var o = it.o;
          if (!x || String(o.cuenta || o.id) !== String(fila[clave])) return x;
          if ((tipo === "mesa" && /^(l_reabrir|l_elimcobro)$/.test(o.mz)) ||
              (tipo === "pedido" && o.mz === "l_elimped") ||
              (tipo === "venta" && o.mz === "l_tanular") ||
              (tipo === "papelera" && o.mz === "l_restaurar")) return null;
          if (tipo === "mesa" && o.mz === "l_cobro") return Object.assign({}, x, { pagos: o.datos.pagos });
          if (tipo === "pedido" && o.mz === "l_ppago") return Object.assign({}, x, { pago: o.metodo });
          if (tipo === "venta" && o.mz === "l_tpago") return Object.assign({}, x, { pagos: (x.pagos || []).map(function (p) { return Object.assign({}, p, { metodo: o.metodo }); }) });
          return x;
        }, fila);
      }).filter(Boolean);
    }
    return Object.assign({}, datos, {
      cuentas: proyectar(datos.cuentas, "mesa", "cuenta"),
      pedidos: proyectar(datos.pedidos, "pedido", "numero"),
      ventas: proyectar(datos.ventas, "venta", "id"),
      papelera: proyectar(datos.papelera, "papelera", "id")
    });
  }
  function panelCerradas(der) {
    var cab = h("div", "lc-sal__cab"); cab.appendChild(h("h3", null, "Cuentas cerradas de hoy")); cab.appendChild(h("span", "esp"));
    cab.appendChild(conIco(btn("", "lc-a ic", function () { pedirCuentas(true); }, "Actualizar"), "repetir", "Actualizar"));
    cab.appendChild(btn("✕", "lc-a ic", function () { DM.cerradas = false; MZ.refrescar(); }, "Cerrar"));
    der.appendChild(cab);
    if (CU.dia) { CU.dia = ""; CU.datos = null; }
    if (!CU.datos) { if (!CU.pidiendo) pedirCuentas(true); der.appendChild(CU.err ? h("p", "lc-vacio", CU.err) : PG_SPINNER(h("p", "lc-vacio"))); return; }
    var datos = registrosVisibles(CU.datos), l = datos.cuentas;
    var t = h("p", "lc-cu__tot"); t.appendChild(h("span", null, l.length + (l.length === 1 ? " mesa cobrada" : " mesas cobradas"))); t.appendChild(h("b", null, soles(sumar(l, function (c) { return c.consumo; })))); der.appendChild(t);
    if (!l.length) der.appendChild(h("p", "lc-vacio", "Ninguna mesa cobrada hoy."));
    l.forEach(function (c) { der.appendChild(filaMesa(c)); });
    var pap = datos.papelera;
    if (pap.length) {
      var e = h("div", "lc-cu--elim"); e.appendChild(h("h4", null, "Papelera · " + pap.length));
      pap.forEach(function (x) { var f = filaCu((x.tipo || "Eliminado") + " · " + (x.fecha || ""), (x.resumen || "") + (x.quien ? " · eliminó " + x.quien : ""), null); f.querySelector(".lc-cu__acc").appendChild(btn("↺ Recuperar", "lc-a ok", function () { recuperar(x); })); e.appendChild(f); });
      der.appendChild(e);
    }
  }
  function reabrirCuenta(c, b) {
    confirmar("Reabrir la mesa " + c.mesa, "El cobro de " + soles(c.consumo) + " se deshace y la cuenta vuelve a quedar abierta para cobrarla de nuevo.", "Reabrir mesa", function () {
      hacer(b, { mz: "l_reabrir", cuenta: c.cuenta, mesa: c.mesa, localVista: { reabrir: c } }, "Mesa " + c.mesa + " reabierta", function () { CU.ts = 0; pedirCuentas(true); });
    });
  }

  /* =========================== «COBROS Y COMPROBANTES» (Piero 5-dic) ===========================
     Una sola sección: TODO lo cobrado del día operativo (salón, recojo, delivery, barra y tienda) con su estado de comprobante
     y sus acciones (emitir, imprimir, anular, cambiar pago, editar…). Servidor: l_cobros (+ l_cuentas para las acciones). */
  var CB = { d: null, ts: 0, pidiendo: false, otra: false, dia: "", err: "", filtro: "todos", canal: "todos", q: "", emitiendo: {} };
  /* estado de un CPE: «Emitido»/«Prueba» = vigente · «Pendiente» = sin confirmar · «Anulado»/«Anulación enviada» = de baja · «Anulación rechazada: …» sigue vigente */
  function estCpe(c) { var e = String(c.estado || ""); return /^(Anulado|Anulación enviada)/i.test(e) ? "anul" : /^Pendiente/i.test(e) ? "pend" : "ok"; }
  function imprimible(c) { return c.imprimible != null ? !!c.imprimible : /^(Emitido|Prueba)$/i.test(String(c.estado || "")); }   // SOL (sin hash) no se reimprime
  function norm(r) { return r && r.r && typeof r.r === "object" && r.r.ok != null ? r.r : r; }
  function pedirCobros(forzar) {
    if (CB.pidiendo) { if (forzar) CB.otra = true; return; }
    if (!forzar && CB.d && Date.now() - CB.ts < 15000) return;
    CB.pidiendo = true; var dia = CB.dia;
    llamar({ mz: "l_cobros", dia: dia }).then(function (r) { r = norm(r); if (dia !== CB.dia) return;
      if (r && r.ok) { CB.d = r; CB.err = ""; } else CB.err = (r && r.error) || "No se pudo leer lo cobrado."; })
      .catch(function () { if (dia === CB.dia) CB.err = "Sin conexión: se muestra lo último que se leyó."; })
      .then(function () { CB.pidiendo = false; CB.ts = Date.now(); if (CB.otra) { CB.otra = false; pedirCobros(true); } MZ.refrescar(); });
  }
  function refrescarCobros() { pedirCobros(true); pedirCuentas(true); if (!CB.dia) pedirComp(true); EMI.d = null; LOTE.d = null; }
  function cambiarDiaCobros(dia) {
    CB.dia = dia; CB.d = null; CB.err = ""; CU.dia = dia; CU.datos = null; LOTE.d = null;
    pedirCobros(true); pedirCuentas(true); MZ.pintar();
  }
  function ayerDe(iso) { var d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }
  var FISCAL = { pendiente: ["Por emitir", "pend"], parcial: ["Falta emitir", "pend"], enviando: ["Enviando a SUNAT…", "env"], emitido: ["Emitido", "ok"], anulado: ["Anulado", "anul"], no_requiere: ["Sin comprobante", "nr"] };
  function cpeCod(c) { return (c.serie || "") + "-" + (c.numero || ""); }
  function esTarjeta(x) { return (x.metodos || []).some(function (m) { return /tarjeta/i.test(m.metodo || m); }); }
  function porEmitir(x) { return x.fiscal === "pendiente" || x.fiscal === "parcial"; }
  function claveCobro(x) { return JSON.stringify(x.ref || x.id); }
  function vistaCobros(w) {
    var d = CB.d;
    if (!d) {
      if (!CB.pidiendo) pedirCobros(true);
      w.appendChild(CB.err ? h("p", "vacio", CB.err) : PG_SPINNER(h("p", "vacio")));
      if (CB.err) { w.appendChild(btn("Reintentar", "btn", function () { pedirCobros(true); })); seccionCreditos(w); vistaCuentas(w); vistaComp(w); }   // respaldo: vistas anteriores
      return;
    }
    if (CU.dia !== CB.dia) { CU.dia = CB.dia; CU.datos = null; }
    if (!CU.datos && !CU.pidiendo) pedirCuentas(true);
    var hoy = d.hoy || diaOp(), esHoy = d.dia === hoy, su = d.sunat || (COMP && COMP.sunat) || { modo: "apagado" };
    var elec = (su.modo === "beta" || su.modo === "produccion") && (!COMP || COMP.emitir !== false);
    if (su.modo === "beta") w.appendChild(h("p", "lc-banda prueba", "SUNAT en MODO PRUEBA: lo emitido no tiene validez tributaria."));
    if (CB.err) w.appendChild(h("p", "lc-banda", "⚠ " + CB.err));
    // día: Hoy / Ayer (día operativo 10:00 → 10:00)
    var top = h("div", "lc-cb__top"), dias = h("div", "lc-ci__dia");
    [[hoy, "Hoy " + fechaTxt(hoy).slice(0, 5)], [ayerDe(hoy), "Ayer " + fechaTxt(ayerDe(hoy)).slice(0, 5)]].forEach(function (x, i) {
      var bd = btn(x[1], "lc-chip" + (d.dia === x[0] ? " on" : ""), function () { cambiarDiaCobros(i ? x[0] : ""); }); bd.setAttribute("aria-pressed", String(d.dia === x[0])); dias.appendChild(bd);
    });
    top.appendChild(dias); top.appendChild(h("small", "lc-nota", "Día de 10:00 a 10:00"));
    w.appendChild(top);
    var L = d.cobros || [], res = d.resumen || {};
    var nPend = L.filter(porEmitir).length, nTar = L.filter(function (x) { return esTarjeta(x) && porEmitir(x); }).length, nEmi = L.filter(function (x) { return x.fiscal === "emitido"; }).length;
    var kp = h("div", "lc-cb__kpi");
    [["Cobrado", soles(res.total != null ? res.total : sumar(L, function (x) { return x.total; }))], ["Cobros", String(L.length)], ["Por emitir", String(nPend)], ["Emitidos", String(nEmi)]].forEach(function (k, i) {
      var c = h("div", "lc-cb__k" + (i === 2 && nPend ? " alerta" : "")); c.appendChild(h("small", null, k[0])); c.appendChild(h("b", null, k[1])); kp.appendChild(c);
    });
    w.appendChild(kp);
    seccionCreditos(w);   // «Por cobrar» (créditos) vive dentro de Cobros (13-dic)
    // pidieron comprobante (pedidos que lo solicitaron y aún no se emitió)
    if (esHoy && COMP && COMP.pendientes && COMP.pendientes.length) {
      var pc = h("section", "lc-card lc-cb__pide"); pc.appendChild(h("h3", null, "Pidieron comprobante · " + COMP.pendientes.length));
      COMP.pendientes.forEach(function (p) { pc.appendChild(filaComp({ ref: { numero: p.numero }, tit: (p.canal === "mesa" ? "Mesa " + p.mesa : "#" + p.nd) + " · " + (p.nombre || ""),
        sub: p.comprobante + (p.doc ? " · " + p.doc : "") + (p.razon ? " · " + p.razon : "") + " · " + p.hora, total: p.total, pedido: String(p.numero), cli: p, tipo: p.comprobante })); });
      w.appendChild(pc);
    }
    // filtros
    var fl = h("div", "lc-cb__filtros"), f1 = h("div", "lc-cli__chips"), f2 = h("div", "lc-cli__chips");
    [["todos", "Todos · " + L.length], ["pend", "Por emitir · " + nPend], ["tarjeta", "Tarjeta sin comprobante · " + nTar], ["emitidos", "✓ Emitidos · " + nEmi]].forEach(function (x) {
      var bf = btn(x[1], "lc-chipf" + (CB.filtro === x[0] ? " on" : "") + (x[0] === "tarjeta" && nTar ? " alerta" : ""), function () { CB.filtro = x[0]; CB.ts = Date.now(); MZ.refrescar(); }); bf.setAttribute("aria-pressed", String(CB.filtro === x[0])); f1.appendChild(bf);
    });
    [["todos", "Todo"], ["mesa", "Salón"], ["externo", "Recojo y delivery"], ["tienda", "Tienda"]].forEach(function (x) {
      var bc = btn(x[1], "lc-chipf" + (CB.canal === x[0] ? " on" : ""), function () { CB.canal = x[0]; CB.ts = Date.now(); MZ.refrescar(); }); bc.setAttribute("aria-pressed", String(CB.canal === x[0])); f2.appendChild(bc);
    });
    var bus = h("input", "campo lc-cb__q"); bus.type = "search"; bus.placeholder = "Buscar mesa, n.º, cliente o B001-…"; bus.value = CB.q; bus.setAttribute("aria-label", "Buscar cobro");
    bus.addEventListener("input", function () { CB.q = bus.value; var lst = w.querySelector(".lc-cb__lista"); if (lst) pintarLista(lst); });
    fl.appendChild(f1); fl.appendChild(f2); fl.appendChild(bus); w.appendChild(fl);
    var lista = h("section", "lc-card lc-cb__lista"); w.appendChild(lista);
    function pintarLista(cont) {
      cont.textContent = "";
      var q = CB.q.trim().toLowerCase();
      var vis = L.filter(function (x) {
        if (CB.filtro === "pend" && !porEmitir(x)) return false;
        if (CB.filtro === "tarjeta" && !(esTarjeta(x) && porEmitir(x))) return false;
        if (CB.filtro === "emitidos" && x.fiscal !== "emitido" && x.fiscal !== "parcial") return false;
        if (CB.canal === "mesa" && x.canal !== "mesa" && x.canal !== "barra") return false;
        if (CB.canal === "externo" && !/^(recojo|delivery|llevar)$/.test(x.canal)) return false;
        if (CB.canal === "tienda" && x.canal !== "tienda") return false;
        if (q && [x.etiqueta, x.cliente, x.id, (x.cpes || []).map(cpeCod).join(" ")].join(" ").toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      if (!vis.length) cont.appendChild(h("p", "lc-vacio", L.length ? "Nada con este filtro." : "Todavía no hay cobros " + (esHoy ? "hoy" : "ese día") + "."));
      vis.forEach(function (x) { cont.appendChild(filaCobro(x, elec)); });
    }
    pintarLista(lista);
    // comprobantes sueltos (emitidos sin una venta de referencia)
    if ((d.libres || []).length) {
      var lb = h("section", "lc-card lc-emi"); lb.appendChild(h("h3", null, "Comprobantes sueltos · " + d.libres.length));
      d.libres.forEach(function (c) { var f = h("div", "lc-emi__f" + (estCpe(c) === "anul" ? " anulado" : "")); f.appendChild(h("b", null, c.tipo + " " + cpeCod(c)));
        f.appendChild(h("span", "esp")); f.appendChild(h("b", null, soles(c.total || 0))); f.appendChild(h("span", "lc-chip", c.estado || ""));
        if (estCpe(c) === "pend") f.appendChild(btn("⟳ Consultar SUNAT", "lc-a", function (ev) { consultarEstado({ cpes: [c] }, ev.currentTarget); }));
        accionesCpe(f, c); lb.appendChild(f); });
      w.appendChild(lb);
    }
    if (elec && esHoy) w.appendChild(bloqueLote());
    w.appendChild(bloqueEliminados());
  }
  function filaCobro(x, elec) {
    var k = claveCobro(x), enCurso = !!CB.emitiendo[k], fis = enCurso ? "enviando" : x.fiscal, fz = FISCAL[fis] || [fis || "", ""];
    var f = h("div", "lc-cb__f " + fz[1] + (esTarjeta(x) && porEmitir(x) ? " tarjeta" : ""));
    f.appendChild(h("span", "lc-cb__h", x.hora || ""));
    var t = h("div", "lc-cb__t"); t.appendChild(h("b", null, (x.etiqueta || x.id) + (x.cliente ? " · " + x.cliente : "")));
    var mets = h("div", "lc-cb__mets"); (x.metodos || []).forEach(function (m) { mets.appendChild(h("span", "lc-cb__met" + (/tarjeta/i.test(m.metodo) ? " tar" : ""), (/tarjeta/i.test(m.metodo) ? "💳 " : "") + m.metodo + ((x.metodos.length > 1) ? " " + soles(m.monto) : ""))); });
    if (Number(x.propina) > 0) mets.appendChild(h("span", "lc-cb__met", "Propina " + soles(x.propina)));
    t.appendChild(mets); f.appendChild(t);
    f.appendChild(h("b", "lc-cb__m", soles(x.total)));
    var est = h("div", "lc-cb__est"); est.appendChild(h("span", "lc-cb__badge " + fz[1], fz[0]));
    (x.cpes || []).forEach(function (c) {
      var ec = estCpe(c), anul = ec === "anul";
      est.appendChild(btn((anul ? "⊘ " : ec === "pend" ? "⏳ " : "✓ ") + c.tipo + " " + cpeCod(c), "lc-cb__cpe" + (anul ? " anul" : ""), function () { menuCpe(c); }, "Opciones del comprobante"));
      if (imprimible(c)) est.appendChild(btn("Reimprimir", "lc-a lc-cb__imp", function (ev) { imprimirCpe(c, ev.currentTarget); }, "Imprimir " + c.tipo + " " + cpeCod(c)));
      var br = botonReemitir(c); if (br) est.appendChild(br);
    });
    f.appendChild(est);
    var a = h("div", "lc-cb__acc");
    if (porEmitir(x) && !enCurso && x.puedeEmitir !== false) a.appendChild(btn(elec ? "Emitir" : "Registrar SOL", "lc-a ok", function () { formComp({ ref: x.ref, tit: x.etiqueta + (x.cliente ? " · " + x.cliente : ""), total: x.total, pedido: x.ref && x.ref.numero ? String(x.ref.numero) : x.etiqueta, cli: { nombre: x.cliente }, clave: k, dia: CB.d && CB.d.dia }); }));
    if (enCurso) a.appendChild(btn("Emitiendo…", "lc-a", null)).disabled = true;
    if (fis === "enviando" && !enCurso) {
      a.appendChild(btn("⟳ Consultar SUNAT", "lc-a", function (ev) { consultarEstado(x, ev.currentTarget); }));
      if (elec) a.appendChild(btn("↻ Reenviar", "lc-a", function () { formComp({ ref: x.ref, tit: x.etiqueta, total: x.total, pedido: x.etiqueta, cli: { nombre: x.cliente }, clave: k }); }, "Reenvía la misma reserva: no crea otro comprobante"));
    }
    a.appendChild(btn("⋯", "lc-a ic", function () { masCobro(x); }, "Más opciones"));
    f.appendChild(a);
    return f;
  }
  function consultarEstado(x, b) {
    var ids = (x.cpes || []).filter(function (c) { return estCpe(c) === "pend"; }).map(function (c) { return c.id; });
    if (!ids.length) { pedirCobros(true); return; }
    b.disabled = true; PG_SPINNER(b);
    Promise.all(ids.map(function (id) { return llamar({ mz: "l_cpe_estado", id: id }).then(norm); })).then(function (rs) {
      MZ.toast(rs.map(function (r) { return r && r.ok ? (r.estado || "Consultado") : "⚠ " + ((r && r.error) || "Sin respuesta"); }).join(" · "), rs.every(function (r) { return r && r.ok; }) ? "ok" : "mal");
    }).catch(function () { MZ.toast("Sin conexión.", "mal"); }).then(function () { pedirCobros(true); });
  }
  function imprimirCpe(c, b) {
    return optimista({ mz: "l_cpe_imprimir", id: c.id }, "Impresión en cola");
  }
  function accionesCpe(cont, c) {
    if (imprimible(c)) cont.appendChild(btn("Reimprimir", "lc-a lc-cb__imp", function (ev) { imprimirCpe(c, ev.currentTarget); }, "Imprimir " + c.tipo + " " + cpeCod(c)));
    if (c.anulable) cont.appendChild(btn("Anular", "lc-a mal", function () { anularLocal(c); }));
    var br = botonReemitir(c); if (br) cont.appendChild(br);
  }
  /* volver a emitir un comprobante anulado (hoy o ayer) con TODOS sus datos (Piero 5-dic) */
  function reemitir(c, b) {
    if (b) { b.disabled = true; PG_SPINNER(b); }
    return llamar({ mz: "l_cpe_datos", id: c.id }).then(norm).then(function (d) {
      if (!d || !d.ok) { MZ.toast((d && d.error) || "No se pudieron leer los datos del comprobante.", "mal"); return; }
      var ref = d.ref && (d.ref.numero || d.ref.cobro || d.ref.venta) ? d.ref : null;
      formComp({ nuevo: !ref, ref: ref, reemiteDe: c.id, reintento: !!d.reintento, anuladoCod: (c.tipo || d.tipo) + " " + cpeCod(c), tit: "Volver a emitir", total: d.total, tipo: d.tipo, tasa: d.tasa,
        lineas: d.lineas, pedido: ref && ref.numero ? String(ref.numero) : "", cli: { doc: d.doc, razon: d.razon, nombre: d.razon, direccion: d.direccion, correo: d.correo, telefono: d.whatsapp },
        clave: ref ? JSON.stringify(ref) : "" });
    }).catch(function () { MZ.toast("Sin conexión.", "mal"); }).then(function () { if (b) { b.disabled = false; b.textContent = "↻ Volver a emitir"; } });
  }
  function botonReemitir(c) {
    if (c.reintentable) return btn("↻ Reintentar re-emisión", "lc-a ok lc-cb__imp", function (ev) { reemitir(c, ev.currentTarget); }, "Reintentar la re-emisión pendiente de " + c.tipo + " " + cpeCod(c));
    if (!c.reemitible) return c.reemitidoPor ? h("span", "lc-chip e-ent", "↻ Re-emitido: " + c.reemitidoPor)
      : c.bajaPendiente ? h("span", "lc-chip e-prep", "Volver a emitir: cuando SUNAT confirme la baja") : null;
    return btn("↻ Volver a emitir", "lc-a ok lc-cb__imp", function (ev) { reemitir(c, ev.currentTarget); }, "Volver a emitir " + c.tipo + " " + cpeCod(c) + " con los mismos datos");
  }
  function menuCpe(c) {
    var anul = estCpe(c) === "anul", acc = [];
    if (imprimible(c)) acc.push(btn("Imprimir", "btn prim", function (ev) { imprimirCpe(c, ev.currentTarget).then(function () { MZ.cerrarModal(); }); }));
    if (c.reemitible || c.reintentable) acc.push(btn(c.reintentable ? "↻ Reintentar re-emisión" : "↻ Volver a emitir", "btn prim", function () { MZ.cerrarModal(); reemitir(c); }));
    if (c.anulable) acc.push(btn("⊘ Anular comprobante", "btn mal", function () { MZ.cerrarModal(); anularLocal(c); }));
    var cuerpo = [h("p", null, (c.tipo || "") + " " + cpeCod(c) + " · " + soles(c.total || 0)), h("p", "lc-nota", "Estado: " + (c.estado || "—") + (c.diaEmision ? " · emitido el " + fechaTxt(c.diaEmision) : ""))];
    if (!anul && !c.anulable && c.motivoNo) cuerpo.push(h("p", "lc-nota", "No se puede anular desde aquí: " + c.motivoNo));
    MZ.abrirModal((c.tipo || "Comprobante") + " " + cpeCod(c), cuerpo, [btn("Cerrar", "btn", MZ.cerrarModal)].concat(acc));
  }
  /* «⋯»: detalle completo y las acciones de antes (cambiar pago, editar, reabrir, eliminar/anular venta) */
  function buscarCu(x) {
    var d = CU.datos || {}, r = x.ref || {};
    if (x.canal === "tienda" || r.venta) { var v = (d.ventas || []).filter(function (y) { return String(y.id) === String(r.venta || x.id); })[0]; return v ? { tipo: "venta", o: v } : null; }
    if (r.numero) { var p = (d.pedidos || []).filter(function (y) { return String(y.numero) === String(r.numero); })[0]; return p ? { tipo: "pedido", o: p } : null; }
    var c = (d.cuentas || []).filter(function (y) { return String(y.cuenta) === String(r.cobro || x.id) || String(y.cobro) === String(r.cobro || x.id); })[0];
    return c ? { tipo: "mesa", o: c } : null;
  }
  function masCobro(x) {
    var m = buscarCu(x), acc = [];
    function ir(fn) { return function (ev) { MZ.cerrarModal(); fn(ev); }; }
    acc.push(btn("Ver detalle", "lc-a", ir(function () { detalleMov({ ref: x.refDetalle || x.id, etiqueta: x.etiqueta, hora: x.hora, dia: CB.d && CB.d.dia }); })));
    if (m && m.tipo === "mesa") {
      acc.push(btn("Cambiar pago", "lc-a", ir(function () { cambiarPagoMesa(m.o); })));
      if (m.o.reabrible) acc.push(btn("↩ Reabrir mesa", "lc-a", ir(function (ev) { reabrirCuenta(m.o, ev.currentTarget); })));
      acc.push(btn("Eliminar cobro", "lc-a mal", ir(function () { eliminarCobro(m.o); })));
    } else if (m && m.tipo === "pedido") {
      acc.push(btn("Cambiar pago", "lc-a", ir(function () { cambiarPagoPedido(m.o); })));
      acc.push(btn("✎ Editar pedido", "lc-a", ir(function () { editarPedidoLocal(m.o.numero, "#" + (m.o.nro || m.o.numero) + " " + (m.o.nombre || "")); })));
      acc.push(btn("Eliminar pedido", "lc-a mal", ir(function () { eliminarPedido(m.o.numero, "#" + (m.o.nro || m.o.numero) + " de " + (m.o.nombre || "cliente"), m.o.total); })));
    } else if (m && m.tipo === "venta") {
      acc.push(btn("Cambiar pago", "lc-a", ir(function () { cambiarPagoVenta(m.o); })));
      acc.push(btn("⊘ Anular venta", "lc-a mal", ir(function () { anularVenta(m.o); })));
    } else if (!CU.datos) { pedirCuentas(true); }
    var g = h("div", "lc-cb__mas"); acc.forEach(function (b) { g.appendChild(b); });
    var nota = (x.cpes || []).some(function (c) { return estCpe(c) !== "anul"; }) ? h("p", "lc-nota", "Tiene comprobante vigente: para eliminar o anular la venta, primero anula el comprobante.") : null;
    MZ.abrirModal((x.etiqueta || x.id) + " · " + soles(x.total), [g].concat(nota ? [nota] : []).concat(m || CU.datos ? [] : [PG_SPINNER(h("p", "lc-nota"))]), [btn("Cerrar", "btn", MZ.cerrarModal)]);
  }
  function bloqueEliminados() {
    var d = registrosVisibles(CU.datos || {}), vts = d.ventas || [], peds = d.pedidos || [], pap = d.papelera || [];
    var anul = vts.filter(function (v) { return v.estado === "Anulada"; }), canc = peds.filter(function (p) { return p.estado === "Cancelado"; });
    var e = h("details", "lc-card lc-cu--elim"); e.appendChild(h("summary", null, "Eliminados y anulados · " + (pap.length + anul.length + canc.length)));
    if (!pap.length && !anul.length && !canc.length) e.appendChild(h("p", "lc-vacio", "Nada eliminado ni anulado."));
    pap.forEach(function (x) {
      var f = filaCu((x.tipo || "Eliminado") + " · " + (x.fecha || ""), (x.resumen || "") + (x.quien ? " · eliminó " + x.quien : ""), null);
      f.querySelector(".lc-cu__acc").appendChild(btn("↺ Recuperar", "lc-a ok", function () { recuperar(x); }));
      e.appendChild(f);
    });
    anul.forEach(function (v) { e.appendChild(filaCu("Venta N° " + (v.numero || v.id) + " · " + (v.hora || "") + " · ANULADA", txtLineas(v.lineas) + (v.nota ? " · " + v.nota : ""), v.total)); });
    canc.forEach(function (p) { e.appendChild(filaCu((p.canal === "delivery" ? "Delivery" : "Recojo") + " #" + (p.nro || p.numero) + " " + (p.nombre || "") + " · CANCELADO", txtLineas(p.lineas), p.total)); });
    return e;
  }

  /* =========================== «COMPROBANTES» =========================== */
  function pedirComp(forzar) {
    if (pidiendoC) return; if (!forzar && COMP && Date.now() - COMP.ts < 20000) return;
    pidiendoC = true;
    llamar({ mz: "l_comp" }).then(function (r) { if (r && r.ok) { COMP = r; COMP.ts = Date.now(); if (T) T.comp = r.pendientes.length; } else MZ.toast((r && r.error) || "No se pudo leer.", "mal"); })
      .catch(function () { MZ.toast("Sin conexión.", "mal"); }).then(function () { pidiendoC = false; MZ.refrescar(); });
  }
  function vistaComp(w) {
    if (!COMP) { pedirComp(); w.appendChild(PG_SPINNER(h("p", "vacio"))); return; }
    var su = COMP.sunat || { modo: "apagado" }, elec = (su.modo === "beta" || su.modo === "produccion") && COMP.emitir;
    var aviso = h("p", "lc-banda " + (elec ? (su.modo === "beta" ? "prueba" : "ok") : ""), elec ? (su.modo === "beta" ? "SUNAT en MODO PRUEBA: lo emitido no tiene validez tributaria." : "Facturación electrónica activa: se emite directo en SUNAT desde aquí.")
      : "Emisión en SOL: copia el detalle, emítelo en SOL y registra aquí la serie y el número.");
    w.appendChild(aviso);
    var g = h("div", "lc-comp");
    var a = h("section", "lc-card"); a.appendChild(h("h3", null, "Pidieron comprobante · " + COMP.pendientes.length));
    if (!COMP.pendientes.length) a.appendChild(h("p", "lc-vacio", "Ningún pedido pendiente de comprobante ✓"));
    COMP.pendientes.forEach(function (p) { a.appendChild(filaComp({ ref: { numero: p.numero }, tit: (p.canal === "mesa" ? "Mesa " + p.mesa : p.canal === "delivery" ? "Delivery" : "Recojo") + " · #" + p.nd + " · " + (p.nombre || ""),
      sub: p.comprobante + (p.doc ? " · " + p.doc : "") + (p.razon ? " · " + p.razon : "") + " · " + p.dia + " " + p.hora, total: p.total, pedido: String(p.numero), cli: p, tipo: p.comprobante })); });
    var b = h("section", "lc-card"); b.appendChild(h("h3", null, "Cobrado hoy · " + COMP.cobrados.length));
    if (!COMP.cobrados.length) b.appendChild(h("p", "lc-vacio", "Todavía no hay cobros hoy."));
    COMP.cobrados.forEach(function (c) { b.appendChild(filaComp({ ref: c.tipo === "mesa" ? { cobro: c.cobro || c.cuenta } : { numero: c.numero }, tit: (c.tipo === "mesa" ? "Mesa " + c.mesa : "#" + c.numero + " " + (c.nombre || "")),
      sub: c.hora + " · " + c.metodos.join(" + "), total: c.total, pedido: c.tipo === "mesa" ? (c.cuenta ? String(c.cuenta) : "Mesa " + c.mesa) : String(c.numero), emitido: c.emitido, cli: { nombre: c.nombre } })); });
    g.appendChild(a); g.appendChild(b); w.appendChild(g);
    if (elec) w.appendChild(bloqueLote());
    if (elec) w.appendChild(bloqueEmitidos());
  }
  /* Emitidos hoy + ANULAR (Piero 5-dic). Anular = baja legal ante SUNAT; no se borra, queda ANULADO. */
  var EMI = { d: null, ts: 0, pidiendo: false };
  function pedirEmitidos(forzar) {
    if (EMI.pidiendo || (!forzar && EMI.d && Date.now() - EMI.ts < 30000)) return;
    EMI.pidiendo = true;
    llamar({ mz: "cpe_lista" }).then(function (r) { r = r && r.r && r.r.ok != null ? r.r : r; EMI.d = r && r.ok ? r.comprobantes || [] : []; })
      .catch(function () {}).then(function () { EMI.pidiendo = false; EMI.ts = Date.now(); if (COMP) COMP.ts = Date.now(); MZ.refrescar(); });
  }
  function bloqueEmitidos() {
    var c = h("section", "lc-card lc-emi"); c.appendChild(h("h3", null, "Emitidos hoy"));
    if (!EMI.d) { pedirEmitidos(); c.appendChild(PG_SPINNER(h("p", "lc-vacio"))); return c; }
    if (!EMI.d.length) c.appendChild(h("p", "lc-vacio", "Todavía no se emitió ningún comprobante en este día (de 10:00 a 10:00)."));
    EMI.d.forEach(function (x) {
      var anul = /anul/i.test(x.estado || ""), f = h("div", "lc-emi__f" + (anul ? " anulado" : ""));
      f.appendChild(h("b", null, x.tipo + " " + x.serie + "-" + x.numero));
      f.appendChild(h("span", null, [x.hora + (x.fecha && x.dia && x.fecha !== x.dia ? " (" + x.fecha.slice(8, 10) + "/" + x.fecha.slice(5, 7) + ")" : ""), x.mesa ? "Mesa " + x.mesa : x.canal, x.cliente || "Cliente varios", x.doc, x.tasa != null ? "IGV " + x.tasa + "%" : ""].filter(Boolean).join(" · ")));
      f.appendChild(h("span", "esp")); f.appendChild(h("b", null, soles(x.total || 0))); f.appendChild(h("span", "lc-chip" + (anul ? " mal" : ""), x.estado || ""));
      if (!anul && imprimible(x)) f.appendChild(btn("Reimprimir", "lc-a lc-cb__imp", function (ev) { imprimirCpe(x, ev.currentTarget); }));
      if (x.anulable && !anul) f.appendChild(btn("Anular", "lc-a mal", function () { anularLocal(x); }));
      var brE = botonReemitir(x); if (brE) f.appendChild(brE);
      c.appendChild(f);
    });
    return c;
  }
  function anularLocal(x) {
    var sel = h("select", "campo"); ["Error en los datos del cliente", "Error en el monto o los productos", "Venta cancelada", "Emitido por error"].forEach(function (m) { var o = h("option", null, m); o.value = m; sel.appendChild(o); });
    var b = btn("Anular comprobante", "btn prim", function () {
      b.disabled = true; b.textContent = "Anulando…";
      llamar({ mz: "cpe_anular", id: x.id, motivo: sel.value }).then(function (r) { r = r && r.r && r.r.ok != null ? r.r : r;
        if (!r || !r.ok) { b.disabled = false; b.textContent = "Anular comprobante"; MZ.toast((r && r.error) || "No se pudo anular.", "mal"); return; }
        MZ.cerrarModal(); MZ.toast(x.tipo + " " + x.serie + "-" + x.numero + " · " + (r.estado || "Anulación enviada"), "ok"); pedirEmitidos(true); pedirCobros(true);
          MZ.abrirModal("✓ " + x.tipo + " " + x.serie + "-" + x.numero + " anulada", [h("p", null, "Estado: " + (r.estado || "Anulación enviada") + "."), h("p", "lc-nota", (x.tipo === "Factura" ? "La factura se da de baja con una comunicación a SUNAT: queda «Anulación enviada» y pasa a «Anulado» cuando SUNAT la confirma. " : "") + ((r.estado || "") === "Anulado" ? "¿La emitiste por error? Vuelve a emitirla con los mismos datos." : "Para no duplicar, «↻ Volver a emitir» aparece en Cobros cuando SUNAT confirme la anulación (unos minutos).")) ],
            (r.estado || "") === "Anulado" ? [btn("Listo", "btn", MZ.cerrarModal), btn("↻ Volver a emitir", "btn prim", function () { MZ.cerrarModal(); reemitir(x); })] : [btn("Entendido", "btn prim", MZ.cerrarModal)]); })
        .catch(function () { b.disabled = false; b.textContent = "Anular comprobante"; MZ.toast("Sin conexión: no se anuló.", "mal"); });
    });
    var chk = h("input"); chk.type = "checkbox"; var lab = h("label", "chk-anular"); lab.appendChild(chk); lab.appendChild(document.createTextNode(" " + "Confirmo que el cliente NO se llevó este comprobante (o lo devolvió).")); b.disabled = true;
    chk.addEventListener("change", function () { b.disabled = !chk.checked; });
    MZ.abrirModal("Anular " + x.tipo + " " + x.serie + "-" + x.numero, [lab, h("p", null, "Total " + soles(x.total || 0) + "."), h("p", "lc-nota", "Se informa la baja a SUNAT. El comprobante no se borra: queda ANULADO. Si el cliente necesita otro, emítelo de nuevo."), sel],
      [btn("Cancelar", "btn", MZ.cerrarModal), b]);
  }
  /* Emisión en lote (Piero 4-dic): boletas simples sin DNI de lo cobrado, filtradas por método (regla del panel admin), sin imprimir. */
  var LOTE = { d: null, ts: 0, pidiendo: false, met: "", sel: {}, enviando: false, res: null };
  function pedirLote(forzar) {
    if (LOTE.pidiendo || (!forzar && LOTE.d && Date.now() - LOTE.ts < 30000)) return;
    LOTE.pidiendo = true;
    llamar({ mz: "l_cpe_pendientes" }).then(function (r) { r = r && r.r && r.r.ok != null ? r.r : r; if (r && r.ok) { LOTE.d = r; LOTE.sel = {}; (r.pendientes || []).forEach(function (x) { if (x.califica && !x.requiereDni) LOTE.sel[x.id] = 1; }); } })
      .catch(function () {}).then(function () { LOTE.pidiendo = false; LOTE.ts = Date.now(); if (COMP) COMP.ts = Date.now(); MZ.refrescar(); });
  }
  function bloqueLote() {
    var c = h("section", "lc-card lc-lote");
    var cab = h("div", "lc-lote__cab"); cab.appendChild(h("h3", null, "Emitir en lote · boletas simples sin imprimir")); c.appendChild(cab);
    if (!LOTE.d) { pedirLote(); c.appendChild(PG_SPINNER(h("p", "lc-vacio"))); return c; }
    var L = LOTE.d.pendientes || [], mets = {};
    L.forEach(function (x) { String(x.metodo || "").split(/\s*\+\s*/).forEach(function (m) { if (m) mets[m] = 1; }); });
    var chips = h("div", "lc-cli__chips");
    [""].concat(Object.keys(mets)).forEach(function (m) {
      var b = btn(m || "Todos", "lc-chipf" + (LOTE.met === m ? " on" : ""), function () { LOTE.met = m; LOTE.sel = {}; L.forEach(function (x) { if (!x.requiereDni && (!m || String(x.metodo).indexOf(m) >= 0)) LOTE.sel[x.id] = 1; }); COMP.ts = Date.now(); MZ.refrescar(); });
      chips.appendChild(b);
    });
    c.appendChild(chips);
    var vis = L.filter(function (x) { return !LOTE.met || String(x.metodo).indexOf(LOTE.met) >= 0; });
    if (!vis.length) c.appendChild(h("p", "lc-vacio", "No hay ventas sin comprobante ✓"));
    var lista = h("div", "lc-lote__l"), tot = 0, n = 0;
    vis.forEach(function (x) {
      var f = h("label", "lc-lote__f" + (x.requiereDni ? " dni" : "")), ch = h("input"); ch.type = "checkbox"; ch.checked = !!LOTE.sel[x.id]; ch.disabled = !!x.requiereDni || LOTE.enviando;
      ch.addEventListener("change", function () { if (ch.checked) LOTE.sel[x.id] = 1; else delete LOTE.sel[x.id]; COMP.ts = Date.now(); MZ.refrescar(); });
      f.appendChild(ch);
      var t = h("span", "lc-lote__t"); t.appendChild(h("b", null, ({ mesa: "Mesa", llevar: "Recojo", recojo: "Recojo", delivery: "Delivery", tienda: "Tienda" }[x.canal] || x.canal) + " · " + (x.metodo || "")));
      t.appendChild(h("small", null, x.requiereDni ? "Desde S/ 700 la boleta lleva DNI: emítela 1 × 1" : x.comprobanteSolicitado ? "Pidió " + x.comprobanteSolicitado : (x.califica ? "Entra por la regla" : "Fuera de la regla"))); f.appendChild(t);
      var r = LOTE.res && LOTE.res[x.id]; if (r) f.appendChild(h("span", "lc-chip " + (r.ok ? "e-ent" : "e-can"), r.ok ? "✓ " + ((r.comprobantes || [])[0] || {}).codigo : "✕ " + (r.error || "")));
      f.appendChild(h("b", null, soles(x.total))); lista.appendChild(f);
      if (LOTE.sel[x.id]) { tot += Number(x.total) || 0; n++; }
    });
    c.appendChild(lista);
    var err = h("p", "err");
    var go = btn(LOTE.enviando ? "Emitiendo…" : "Emitir " + n + (n === 1 ? " boleta" : " boletas") + " · " + soles(tot), "btn prim", function () {
      var ids = Object.keys(LOTE.sel); if (!ids.length) return;
      if (!armado(go, "Emitir " + ids.length + (ids.length === 1 ? " boleta" : " boletas") + " · toca otra vez")) return;
      LOTE.enviando = true; LOTE.res = LOTE.res || {}; MZ.refrescar();
      var grupos = []; for (var i = 0; i < ids.length; i += 20) grupos.push(ids.slice(i, i + 20));
      var ok = 0, mal = 0;
      grupos.reduce(function (pr, gr) {
        return pr.then(function () { return llamar({ mz: "l_cpe_lote", ids: gr, imprimir: false, fecha: (LOTE.d && LOTE.d.fecha) || "" }).then(function (r) { r = r && r.r && r.r.ok != null ? r.r : r;
          if (!r || !r.ok) { gr.forEach(function (id) { LOTE.res[id] = { ok: false, error: (r && r.error) || "No se pudo" }; mal++; }); return; }
          (r.resultados || []).forEach(function (x) { LOTE.res[x.id] = x; if (x.ok) ok++; else mal++; }); }); });
      }, Promise.resolve()).catch(function () { err.textContent = "Se cortó la conexión: vuelve a tocar Emitir, lo ya emitido no se repite."; })
        .then(function () { LOTE.enviando = false; MZ.toast(ok + " emitida(s)" + (mal ? " · " + mal + " con error" : ""), mal ? "" : "ok"); pedirLote(true); pedirComp(true); pedirCobros(true); });
    });
    go.disabled = !n || LOTE.enviando;
    var pie = h("div", "lc-lote__pie"); pie.appendChild(h("small", "lc-nota", "La regla de qué métodos entran se cambia en Administración → Comprobantes.")); pie.appendChild(h("span", "esp")); pie.appendChild(go);
    c.appendChild(err); c.appendChild(pie);
    return c;
  }
  function filaComp(o) {
    var f = h("div", "lc-cf" + (o.emitido ? " hecho" : ""));
    var t = h("div", "lc-cf__t"); t.appendChild(h("b", null, o.tit)); t.appendChild(h("small", null, o.sub)); f.appendChild(t);
    f.appendChild(h("b", "lc-cf__m", soles(o.total)));
    if (o.emitido) f.appendChild(h("span", "lc-chip e-ent", "✓ " + o.emitido));
    else f.appendChild(btn("Emitir " + (o.tipo === "Factura" ? "factura" : "boleta / factura"), "lc-a ok", function () { formComp(o); }));
    return f;
  }
  function valorUnit(cant, precio, tasa) {
    var obj = Math.round(cant * precio * 100), t = tasa / 100;
    for (var dec = 2; dec <= 10; dec++) { var v = Number((precio / (1 + t)).toFixed(dec)); if (Math.round(cant * v * (1 + t) * 100 + 1e-6) === obj) return v.toFixed(dec); }
    return (precio / (1 + t)).toFixed(10);
  }
  /* emitir (o registrar) una boleta o factura: de un pedido pendiente, de un cobro del día o NUEVA con líneas libres.
     Las líneas se pueden traer de un pedido (n.º) o de una mesa con «Cargar líneas». */
  function formComp(o) {
    var su = (COMP && COMP.sunat) || (CB.d && CB.d.sunat) || { modo: "apagado" }, elec = !!o.reemiteDe || ((su.modo === "beta" || su.modo === "produccion") && (!COMP || COMP.emitir !== false)), tR = Number(su.tasaRestaurante) || 10.5;
    var cli = o.cli || {}, L = o.lineas && o.lineas.length ? o.lineas.map(function (l) { return { descripcion: l.descripcion, cantidad: Number(l.cantidad) || 1, precio: Number(l.precio) || 0, tasa: Number(o.tasa) || tR }; })
      : o.nuevo ? [{ descripcion: "", cantidad: 1, precio: 0, tasa: tR }] : [{ descripcion: "POR CONSUMO", cantidad: 1, precio: Number(o.total) || 0, tasa: tR }];
    var cuerpo = h("div", "lc-fcomp"), err = h("p", "err"), lineasBox = h("div", "lc-lineas"), totEl = h("b", "lc-lin-tot");
    function campo(rot, el) { var w = h("label", "campo-l"); w.appendChild(h("span", null, rot)); w.appendChild(el); return w; }
    function inp(v, ph, tipo) { var i = h("input", "campo"); i.value = v == null ? "" : v; i.placeholder = ph || ""; if (tipo) i.type = tipo; return i; }
    var tipo = h("select", "campo"); [["Boleta", "Boleta de venta"], ["Factura", "Factura"]].forEach(function (x) { var op = h("option", null, x[1]); op.value = x[0]; tipo.appendChild(op); });
    tipo.value = o.tipo === "Factura" ? "Factura" : "Boleta";
    var doc = inp(cli.doc, "DNI (8) o RUC (11)"), razon = inp(cli.razon || cli.nombre, "Nombre o razón social"), dir = inp(cli.direccion, "Dirección (opcional)"), correo = inp(cli.correo, "correo@ejemplo.com", "email"), wa = inp(cli.telefono, "9 dígitos", "tel");
    doc.inputMode = "numeric";
    doc.addEventListener("input", function () { var v = doc.value.replace(/\D/g, "").slice(0, 11); if (v !== doc.value) doc.value = v; });
    autoDoc(doc, function (r) {   // DNI → nombre (RENIEC) · RUC → razón social y dirección (SUNAT)
      razon.value = r.razon || r.nombre || razon.value;
      if (r.direccion && !dir.value) dir.value = r.direccion;
      if (r.tipo === "RUC" && /^20/.test(r.numero) && tipo.value !== "Factura") { tipo.value = "Factura"; pintarIgv(); recargar("Factura"); }
    });
    // cargar líneas de un pedido o de una mesa (sirve sobre todo para el comprobante nuevo)
    if (o.nuevo && !o.reemiteDe) {
      var refP = inp("", "N.º de pedido", "number"), refM = inp("", "Mesa"), bCar = btn("⤓ Cargar líneas", "lc-a", function () {
        var ref = refP.value.trim() ? { numero: Number(refP.value) } : refM.value.trim() ? { mesa: refM.value.trim() } : null;
        if (!ref) { err.textContent = "Escribe el número de pedido o la mesa."; return; }
        err.textContent = ""; bCar.disabled = true; PG_SPINNER(bCar);
        cargarDatos(ref, true).then(function (ok) { bCar.disabled = false; bCar.textContent = "⤓ Cargar líneas"; if (ok) o.pedido = ref.numero ? String(ref.numero) : "Mesa " + ref.mesa; });
      });
      var gc = h("div", "lc-cargar"); gc.appendChild(h("span", "lbl", "Traer de un pedido:")); gc.appendChild(refP); gc.appendChild(h("span", null, "o")); gc.appendChild(refM); gc.appendChild(bCar);
      cuerpo.appendChild(gc);
    }
    // IGV: automático (salón = tasa restaurante; tienda, recojo, delivery = 18%), pero en BOLETA se puede corregir a mano (Piero 5-dic)
    var igv = h("select", "campo lc-igv"); igv.setAttribute("aria-label", "IGV de la boleta");
    [["", "Automático"], [String(tR), "IGV " + tR + "% (salón)"], ["18", "IGV 18% (tienda, recojo, delivery)"]].forEach(function (x) { var op = h("option", null, x[1]); op.value = x[0]; igv.appendChild(op); });
    var igvCampo = campo("IGV", igv);
    function pintarIgv() { igvCampo.style.display = tipo.value === "Boleta" ? "" : "none"; if (tipo.value !== "Boleta") igv.value = ""; }
    if (o.reemiteDe) cuerpo.appendChild(h("p", "lc-banda", "↻ Vuelves a emitir el comprobante anulado " + (o.anuladoCod || "") + " con su mismo detalle (no se edita). Puedes corregir los datos del cliente" + (o.reintento ? ". Hay una re-emisión pendiente: se reintenta la misma, no se crea otra." : ".")));
    if (o.reintento) { tipo.disabled = igv.disabled = true; doc.readOnly = razon.readOnly = dir.readOnly = true; }   // reintento: se reenvía el MISMO comprobante pendiente
    var g1 = h("div", "lc-f3"); g1.appendChild(campo("Tipo", tipo)); g1.appendChild(igvCampo); g1.appendChild(campo("DNI o RUC", doc)); cuerpo.appendChild(g1); pintarIgv();
    // 13-dic: clientes ya registrados (boleta → con DNI, factura → con RUC), con buscador; rellena documento, nombre, dirección y correo
    var selCli = selectorCliente(function () { return tipo.value; }, function (c) {
      if (String(c.doc || "").length === 11 && tipo.value !== "Factura") { tipo.value = "Factura"; pintarIgv(); recargar("Factura"); }
      doc.value = String(c.doc || ""); razon.value = c.razon || c.nombre || "";
      if (c.dir_fiscal) dir.value = c.dir_fiscal; if (c.correo) correo.value = c.correo; if (c.tel) wa.value = String(c.tel).replace(/\D/g, "").slice(-9);
      MZ.toast("Cliente: " + (razon.value || doc.value), "ok");
    });
    if (!o.reintento) cuerpo.appendChild(selCli);
    if (o.tasa && tipo.value === "Boleta" && [].some.call(igv.options, function (op) { return Number(op.value) === Number(o.tasa); })) igv.value = String(Number(o.tasa));
    var g0 = h("div", "lc-f2"); g0.appendChild(campo("Nombre o razón social", razon)); g0.appendChild(campo("Dirección", dir)); cuerpo.appendChild(g0);
    var g2 = h("div", "lc-f2"); g2.appendChild(campo("Correo (opcional)", correo)); g2.appendChild(campo("WhatsApp (opcional)", wa)); cuerpo.appendChild(g2);
    var serie, numero;
    if (!elec) {
      var sug = ((COMP && COMP.series) || []).filter(function (s) { return s.tipo === tipo.value; })[0] || {};
      serie = inp(sug.serie || "", "Ej.: EB01"); numero = inp(sug.siguiente || "", "Número que dio SUNAT", "number");
      var g3 = h("div", "lc-f2"); g3.appendChild(campo("Serie (de SOL)", serie)); g3.appendChild(campo("Número", numero)); cuerpo.appendChild(g3);
      tipo.addEventListener("change", function () { var x = ((COMP && COMP.series) || []).filter(function (s2) { return s2.tipo === tipo.value; })[0] || {}; serie.value = x.serie || ""; numero.value = x.siguiente || ""; });
    }
    cuerpo.appendChild(h("div", "lbl", "Detalle (precios con IGV)"));
    cuerpo.appendChild(lineasBox);
    function total() { return MZ.r2(L.reduce(function (a, l) { return a + (l.cantidad || 0) * (l.precio || 0); }, 0)); }
    function tasaDe(l) { return igv.value && tipo.value === "Boleta" ? Number(igv.value) : tipo.value === "Factura" || (o.nuevo && !o.reemiteDe) ? 18 : l.tasa; }   // libre automático = 18 (como el servidor)
    function vu(l) { return "v.u. sin IGV " + (l.cantidad > 0 && l.precio > 0 ? valorUnit(l.cantidad, l.precio, tasaDe(l)) : "—"); }
    function pintarL() {
      lineasBox.textContent = "";
      var cab = h("div", "lc-lin lc-lin--cab"); ["Cant.", "Descripción", "Precio", "IGV", "", ""].forEach(function (t) { cab.appendChild(h("span", null, t)); }); lineasBox.appendChild(cab);
      L.forEach(function (l, i) {
        var f = h("div", "lc-lin"), d = inp(l.descripcion, "Descripción"), c = inp(l.cantidad, "Cant.", "number"), p = inp(l.precio || "", "Precio", "number"), sm = h("small", null, vu(l));
        c.min = "0"; c.step = "1"; p.min = "0"; p.step = "0.10"; c.inputMode = "decimal"; p.inputMode = "decimal";
        // el IGV NO se elige por línea: el sistema pone UNA tasa a todo el comprobante (boleta de mesa: tasa restaurante; factura, llevar, delivery y tienda: 18%)
        var t = h("span", "lc-tasa-auto", igv && igv.value ? igv.value + "%" : "auto"); t.title = "El IGV va para todo el comprobante: automático o el elegido arriba";
        function vivo() { sm.textContent = vu(l); totEl.textContent = "Total " + soles(total()); }
        d.addEventListener("input", function () { l.descripcion = d.value; });
        c.addEventListener("input", function () { l.cantidad = Number(c.value) || 0; vivo(); });
        p.addEventListener("input", function () { l.precio = Number(p.value) || 0; vivo(); });
        d.classList.add("lc-lin__d"); c.classList.add("lc-lin__c"); p.classList.add("lc-lin__p"); t.classList.add("lc-lin__t");
        if (o.reemiteDe) { d.readOnly = c.readOnly = p.readOnly = true; }
        f.appendChild(c); f.appendChild(d); f.appendChild(p); f.appendChild(t); f.appendChild(sm);
        if (!o.reemiteDe) f.appendChild(btn("✕", "lc-a ic lc-lin__x", function () { L.splice(i, 1); if (!L.length) L.push({ descripcion: "", cantidad: 1, precio: 0, tasa: tR }); pintarL(); }, "Quitar línea"));
        lineasBox.appendChild(f);
      });
      var pie = h("div", "lc-lin-pie");
      if (!o.reemiteDe) pie.appendChild(btn("＋ Línea", "lc-a", function () { L.push({ descripcion: "", cantidad: 1, precio: 0, tasa: tR }); pintarL(); var ds = lineasBox.querySelectorAll(".lc-lin__d"); if (ds.length) ds[ds.length - 1].focus(); }));
      if (!o.reemiteDe) pie.appendChild(btn("Todo en «POR CONSUMO»", "lc-a", function () { L = [{ descripcion: "POR CONSUMO", cantidad: 1, precio: total(), tasa: tR }]; pintarL(); }));
      pie.appendChild(h("span", "esp")); totEl.textContent = "Total " + soles(total()); pie.appendChild(totEl);
      lineasBox.appendChild(pie);
    }
    pintarL();
    // detalle real del pedido o de la mesa (datosEmision del servidor)
    var partesEl = h("p", "lc-partes");
    // datos reales de la venta (líneas, cliente, tasa y partes) calculados por el servidor; tipoElegido = recalcular para ese tipo sin cambiarlo
    var seqDatos = 0;
    function cargarDatos(ref, avisar, tipoElegido) {
      var mio = ++seqDatos;
      var q = { mz: "l_compdatos", ref: ref }; if (tipoElegido) q.tipo = tipoElegido; if (igv.value && tipo.value === "Boleta") { q.tipo = "Boleta"; q.tasa = Number(igv.value); }
      return llamar(q).then(function (r) {
        if (mio !== seqDatos) return false;   // llegó tarde: ya se pidió otra vista previa
        var d = r && r.ok && (r.r || r);
        if (!d || !d.lineas || !d.lineas.length) { err.textContent = (r && r.error) || "Esa venta no tiene líneas para el comprobante."; return false; }
        var tS = Number(d.tasa) || 0;
        L = d.lineas.map(function (l) { return { descripcion: l.descripcion, cantidad: Number(l.cantidad), precio: Number(l.precio), tasa: Number(l.tasa) || tS || tR }; });
        pintarL();
        var c = d.cliente || {}; if (c.doc && !doc.value) doc.value = c.doc; if (c.razon && !razon.value) razon.value = c.razon; if (c.correo && !correo.value) correo.value = c.correo; if (c.direccion && !dir.value) dir.value = c.direccion;
        var tc = c.comprobante || c.tipo; if (!tipoElegido && (tc === "Factura" || tc === "Boleta")) { tipo.value = tc; pintarIgv(); }
        if (d.tasasPermitidas && d.tasasPermitidas.length) {   // opciones que acepta el servidor (tasa restaurante del año y 18)
          var elegido = igv.value, autos = (d.partes && d.partes.length > 1) ? d.partes.map(function (x) { return (x.tasaAuto != null ? x.tasaAuto : x.tasa) + "%"; }).join(" + ") : (d.tasaAuto != null ? d.tasaAuto + "%" : "");
          igv.textContent = "";
          [["", "Automático" + (autos ? " (" + autos + ")" : "")]].concat(d.tasasPermitidas.filter(function (t, i, a) { return a.indexOf(t) === i; }).map(function (t) { return [String(t), "IGV " + t + "%" + (Number(t) === 18 ? " (tienda, recojo, delivery)" : " (salón)")]; }))
            .forEach(function (x) { var op = h("option", null, x[1]); op.value = x[0]; igv.appendChild(op); });
          igv.value = elegido;
        }
        var modoIgv = igv.value ? " (elegido a mano)" : " (automático)";
        partesEl.textContent = (d.partes && d.partes.length > 1) ? "Se emitirán " + d.partes.length + " boletas: " + d.partes.map(function (x) { return x.etiqueta + " (IGV " + x.tasa + "%) " + soles(x.total); }).join(" + ") + modoIgv : (tS ? "IGV " + tS + "%" + modoIgv : "");
        err.textContent = "";
        if (avisar) MZ.toast("Líneas cargadas (" + L.length + ")", "ok");
        return true;
      }).catch(function () { err.textContent = "Sin conexión: no se pudieron cargar los datos de la venta."; return false; });
    }
    var conRef = !o.reemiteDe && !!((!COMP || COMP.datos !== false) && o.ref), listo = !conRef;   // con venta de referencia: no se emite hasta tener sus datos reales
    function recargar(tipoElegido) {
      if (!conRef) { partesEl.textContent = tipo.value === "Factura" ? "Factura: IGV 18% (automático)." : igv.value ? "IGV " + igv.value + "% (elegido a mano)" : ""; return; }
      listo = false; if (ok) ok.disabled = true; PG_SPINNER(partesEl);
      cargarDatos(o.ref, false, tipoElegido).then(function (b) { listo = b; if (ok) { ok.disabled = false; ok.textContent = b ? rotOk : "Reintentar carga"; } });
    }
    cuerpo.appendChild(partesEl);
    var impChk = h("input"); impChk.type = "checkbox"; impChk.checked = MZ.leer ? MZ.leer("pg-local-impcpe", true) !== false : true;
    impChk.addEventListener("change", function () { if (MZ.guardar) MZ.guardar("pg-local-impcpe", impChk.checked); });
    var impLab = h("label", "lc-imp-chk"); impLab.appendChild(impChk); impLab.appendChild(document.createTextNode(" Imprimir el comprobante en la impresora del local"));
    if (elec) cuerpo.appendChild(impLab);
    tipo.addEventListener("change", function () { pintarIgv(); recargar(tipo.value); selCli.refrescar(); });
    igv.addEventListener("change", function () {
      if (conRef) recargar(tipo.value);
      else { var t2 = igv.value ? Number(igv.value) : tR; L.forEach(function (l) { l.tasa = t2; }); pintarL(); partesEl.textContent = igv.value ? "IGV " + igv.value + "% (elegido a mano)" : ""; }
    });
    cuerpo.appendChild(err);
    function datos() {
      return { tipo: tipo.value, doc: doc.value.replace(/\D/g, ""), razon: razon.value.trim(), direccion: dir.value.trim(), correo: correo.value.trim(), whatsapp: wa.value.replace(/\D/g, ""), pedido: o.pedido || "", ref: o.nuevo ? null : (o.ref || null),   // con ref el servidor usa lo congelado de esa venta (no las líneas escritas)
        serie: serie ? serie.value : "", numero: numero ? numero.value : "", tasa: tipo.value === "Boleta" && igv.value ? Number(igv.value) : undefined, reemiteDe: o.reemiteDe || undefined,
        items: L.filter(function (l) { return String(l.descripcion || "").trim() && l.cantidad > 0 && l.precio > 0; }).map(function (l) { return { descripcion: String(l.descripcion).trim(), cantidad: l.cantidad, precio: l.precio }; }),   // sin tasa: la decide el servidor
        detalle: L.map(function (l) { return l.cantidad + " x " + String(l.descripcion).toUpperCase(); }).join("\n") };
    }
    function validar(d) {
      if (!d.items.length) return "Agrega al menos una línea con descripción, cantidad y precio.";
      if (L.some(function (l) { return (l.cantidad > 0 || l.precio > 0) && !String(l.descripcion || "").trim(); })) return "Hay una línea sin descripción.";
      var tot = d.items.reduce(function (a, l) { return a + l.cantidad * l.precio; }, 0);
      if (d.tipo === "Factura") {
        if (!/^\d{11}$/.test(d.doc) || ["10", "15", "16", "17", "20"].indexOf(d.doc.slice(0, 2)) < 0) return "Para factura escribe un RUC válido (11 dígitos, empieza con 10, 15, 16, 17 o 20).";
        if (d.razon.length < 3) return "Escribe la razón social.";
      } else {
        if (d.doc && d.doc.length !== 8 && d.doc.length !== 11) return "El DNI tiene 8 dígitos y el RUC 11.";
        if (!d.doc && tot >= 700) return "Desde S/ 700 la boleta lleva DNI.";
      }
      if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.correo)) return "El correo no es válido.";
      if (d.whatsapp && !/^9\d{8}$/.test(d.whatsapp.replace(/^51(?=9\d{8}$)/, ""))) return "El WhatsApp debe tener 9 dígitos y empezar con 9.";
      if (!elec && (!/^[A-Za-z0-9]{4}$/.test(d.serie) || !(Number(d.numero) > 0))) return "Escribe la serie (4 caracteres) y el número que te dio SOL.";
      return "";
    }
    var copiar = btn("Copiar detalle para SOL", "btn", function () {
      var d = datos(), txt = d.tipo.toUpperCase() + (d.doc ? " · " + d.doc : "") + (d.razon ? " · " + d.razon : "") + "\n" + d.detalle;
      try { navigator.clipboard.writeText(txt).then(function () { MZ.toast("Detalle copiado", "ok"); }); } catch (e) { MZ.toast("No se pudo copiar.", "mal"); }
    });
    var rotOk = elec ? (su.modo === "beta" ? "Emitir PRUEBA en SUNAT" : "Emitir en SUNAT") : "Registrar comprobante";
    var ok = btn(rotOk, "btn prim", function () {
      if (!listo) { if (conRef && ok.textContent === "Reintentar carga") { recargar(tipo.value); return; } PG_SPINNER(err); return; }
      var d = datos(), v = validar(d); err.textContent = v; if (v) return;
      var tot = d.items.reduce(function (a, l) { return a + l.cantidad * l.precio; }, 0);
      var clave = o.reemiteDe ? "reemite:" + o.reemiteDe : o.clave || (o.ref ? JSON.stringify(o.ref) : "");
      if (clave && CB.emitiendo[clave]) { err.textContent = "Ya se está emitiendo este comprobante: espera la respuesta."; return; }
      if (o.nuevo && !o.reemiteDe && !o.idem) {   // comprobante libre: el mismo idem hasta que se confirme (aunque se cierre y se vuelva a abrir el formulario)
        var pl = MZ.leer("pg-local-libre-pend", null);
        var firmaL = [d.tipo, d.doc, MZ.r2(tot)].join("|");   // solo se reutiliza si es el MISMO comprobante (tipo, documento y total)
        o.idem = pl && pl.idem && pl.firma === firmaL && Date.now() - (pl.ts || 0) < 6 * 3600000 ? pl.idem : "lib-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        MZ.guardar("pg-local-libre-pend", { idem: o.idem, firma: firmaL, ts: Date.now() });
      }
      if (o.idem) d.idem = o.idem;
      if (elec && o.nuevo && !o.reemiteDe && !armado(ok, "Emitir " + d.tipo + " por " + soles(tot) + " · toca otra vez")) return;   // sin confirm() del navegador (13-dic)
      if (!elec) {
        optimista({ mz: "l_registrar", datos: d }, "Comprobante registrado", MZ.cerrarModal, function () {
          if (o.nuevo) MZ.guardar("pg-local-libre-pend", null);
          pedirComp(true); pedirCobros(true); EMI.d = null;
        });
        return;
      }
      ok.disabled = true; ok.textContent = "Enviando a SUNAT…"; impChk.disabled = true;
      if (clave) { CB.emitiendo[clave] = 1; CB.ts = Date.now(); }
      function soltar() { if (clave) { delete CB.emitiendo[clave]; CB.ts = Date.now(); } impChk.disabled = false; }
      if (elec) { delete d.serie; delete d.numero; }
      llamar({ mz: elec ? "l_emitir" : "l_registrar", datos: d, imprimir: elec ? impChk.checked : undefined }).then(function (r) {
        soltar();
        var x = r.r && typeof r.r === "object" ? r.r : r, c = x.comprobante || x.cpe || x;
        var cps = (r.cpes && r.cpes.length) ? r.cpes : (x.cpes && x.cpes.length) ? x.cpes : null;   // mesa con productos de Tienda: 2 boletas (restaurante + tienda)
        if (!r.ok || (cps && cps.some(function (k) { return !k.ok; }))) {
          ok.disabled = false; ok.textContent = "Reintentar";
          err.textContent = (cps ? cps.map(function (k) { return k.ok ? "✓ " + k.tipo + " " + k.serie + "-" + k.numero + " emitida" : "✕ " + (k.tipo || d.tipo) + " NO emitida: " + (k.error || "pendiente"); }).join(" · ") + ". Reintentar solo emite la que falta." : (r.error || "No se pudo."));
          pedirCobros(true); pedirEmitidos(true); pedirComp(true);
          return;
        }
        MZ.cerrarModal(); if (o.nuevo) MZ.guardar("pg-local-libre-pend", null);
        if (cps) MZ.toast(cps.map(function (k) { return k.ok ? "✓ " + k.tipo + " " + k.serie + "-" + k.numero + " emitida" : "⚠ " + (k.tipo || d.tipo) + " NO emitida: " + (k.error || "pendiente"); }).join(" · "), cps.some(function (k) { return !k.ok; }) ? "mal" : "ok");
        else MZ.toast("✓ " + (c.tipo || d.tipo) + " " + (c.codigo || c.numero || "") + " " + (elec ? "emitida" : "registrada"), "ok");
        // una sola impresión: el comprobante sale por la impresora del local desde el servidor (antes salía además por Chrome = 2 boletas)
        if (elec && !impChk.checked) MZ.toast("No se imprimió (puedes imprimirlo desde Cobros).", "");
        pedirComp(true); pedirTablero(true); pedirCobros(true); EMI.d = null;
      }).catch(function () {
        soltar(); ok.disabled = false; ok.textContent = "Reintentar (no se duplica)";
        err.textContent = "No llegó la respuesta. Puede que SUNAT sí lo haya emitido: revisa la fila en Cobros. Si vuelves a tocar, se recupera el mismo comprobante, no se emite otro.";
        pedirCobros(true);
      });
    });
    var pie = [btn("Cancelar", "btn", MZ.cerrarModal)]; if (!elec) pie.push(copiar); pie.push(ok);
    if (conRef) recargar(null);
    var m = MZ.abrirModal(o.reemiteDe ? "↻ Volver a emitir " + (o.anuladoCod || "") : o.nuevo ? "Nuevo comprobante" : (elec ? "Emitir " : "Registrar ") + "boleta / factura · " + o.tit, [cuerpo], pie); m.classList.add("lc-modal-ancho");
  }
  /* consulta automática de documento: al completar 8 (DNI) u 11 (RUC) dígitos trae el nombre / razón social (servidor mz l_doc, con caché) */
  var DOC_MEM = {};
  function consultarDoc(n) {
    n = String(n || "").replace(/\D/g, "");
    if (n.length !== 8 && n.length !== 11) return Promise.resolve(null);
    if (DOC_MEM[n]) return Promise.resolve(DOC_MEM[n]);
    return llamar({ mz: "l_doc", numero: n }).then(function (r) { r = r && (r.r && r.r.ok != null ? r.r : r); if (r && r.ok) { DOC_MEM[n] = r; return r; } return { ok: false, error: (r && r.error) || "" }; }).catch(function () { return null; });
  }
  window.PG_DOC = consultarDoc;
  function autoDoc(inp, alTraer) {
    var est = h("small", "lc-doc-est"); inp.parentNode ? inp.parentNode.appendChild(est) : setTimeout(function () { if (inp.parentNode) inp.parentNode.appendChild(est); }, 0);
    var ult = "";
    inp.addEventListener("input", function () {
      var n = inp.value.replace(/\D/g, ""); if (n === ult) return;
      if (n.length !== 8 && n.length !== 11) { est.textContent = ""; return; }
      ult = n; PG_SPINNER(est); est.className = "lc-doc-est";
      consultarDoc(n).then(function (r) {
        if (inp.value.replace(/\D/g, "") !== n) return;
        if (r && r.ok) { est.textContent = "✓ " + (r.razon || r.nombre) + (r.estado && r.estado !== "ACTIVO" ? " · " + r.estado : "") + (r.condicion && r.condicion !== "HABIDO" ? " · " + r.condicion : ""); est.className = "lc-doc-est ok"; alTraer(r); }
        else { est.textContent = (r && r.error) || "No se encontró: escribe el nombre a mano."; est.className = "lc-doc-est mal"; }
      });
    });
  }
  function imprimirHtml(html) {
    var fr = h("iframe"); fr.style.cssText = "position:fixed;width:0;height:0;border:0"; document.body.appendChild(fr);
    var d = fr.contentDocument; d.open(); d.write(html); d.close();
    setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(function () { fr.remove(); }, 3000); }, 300);
  }

  /* =========================== «CUENTAS» (lo cobrado del día) =========================== */
  var MET_MESA = ["Efectivo", "Yape", "Plin", "Tarjeta"], MET_TIENDA = ["Efectivo", "Yape", "Plin", "Tarjeta"];
  function metodosPedido(canal) { return MZ.metodosCanal ? MZ.metodosCanal(canal === "delivery" ? "delivery" : "recojo") : canal === "delivery" ? ["Efectivo", "Yape", "Plin", "Transferencia"] : ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"]; }
  function pedirCuentas(forzar) {
    if (CU.pidiendo || !S.t) return; if (!forzar && CU.datos && Date.now() - CU.ts < 10000) return;
    CU.pidiendo = true;
    var dia = CU.dia;
    accion({ mz: "l_cuentas", dia: dia }).then(function (r) { if (dia !== CU.dia) return; CU.datos = r || {}; CU.err = ""; CU.ts = Date.now(); })
      .catch(function (e) { CU.err = errTxt(e).replace(/: no se guardó.*$/, "."); CU.ts = Date.now(); })
      .then(function () { CU.pidiendo = false; MZ.refrescar(); });
  }
  function sumar(l, f) { return l.reduce(function (a, x) { return a + (Number(f(x)) || 0); }, 0); }
  function vistaCuentas(w) {
    if (!CU.datos) {
      if (!CU.pidiendo) pedirCuentas(true);
      w.appendChild(CU.err ? h("p", "vacio", CU.err) : PG_SPINNER(h("p", "vacio")));
      if (CU.err) w.appendChild(btn("Reintentar", "btn", function () { pedirCuentas(true); }));
      return;
    }
    var d = registrosVisibles(CU.datos), esHoy = !d.hoy || d.dia === d.hoy;
    if (!esHoy) w.appendChild(h("p", "lc-banda", "Estás viendo el " + fechaTxt(d.dia) + ". Para volver a hoy, elige la fecha de hoy."));
    if (CU.err) w.appendChild(h("p", "lc-banda", "⚠ " + CU.err));
    var mesas = d.cuentas || [], peds = d.pedidos || [], vts = d.ventas || [];
    var pedOk = peds.filter(function (p) { return p.estado !== "Cancelado"; }), vtOk = vts.filter(function (v) { return v.estado !== "Anulada"; });
    var g = h("div", "lc-cu");
    ordenBloques().forEach(function (b) {
      if (b === "salon") g.appendChild(bloqueCu("salon", "Mesas", sumar(mesas, function (c) { return c.consumo; }), mesas, filaMesa, "Ninguna mesa cobrada " + (esHoy ? "hoy" : "ese día") + "."));
      else if (b === "llevar") g.appendChild(bloqueCu("llevar", "Recojo y delivery", sumar(pedOk, function (p) { return p.total; }), pedOk, filaPedidoCu, "Ningún pedido de recojo ni delivery."));
      else g.appendChild(bloqueCu("tienda", "Tienda", sumar(vtOk, function (v) { return v.total; }), vtOk, filaVenta, "Ninguna venta de tienda."));
    });
    var tot = sumar(mesas, function (c) { return c.consumo; }) + sumar(pedOk, function (p) { return p.total; }) + sumar(vtOk, function (v) { return v.total; });
    var res = h("p", "lc-cu__tot"); res.appendChild(h("span", null, "Total del día (sin propinas)")); res.appendChild(h("b", null, soles(tot))); g.appendChild(res);
    // eliminados y anulados (se ven atenuados; lo de la papelera se puede recuperar)
    var pap = d.papelera || [], anul = vts.filter(function (v) { return v.estado === "Anulada"; }), canc = peds.filter(function (p) { return p.estado === "Cancelado"; });
    var e = h("section", "lc-card lc-cu__blq lc-cu--elim"); e.dataset.bloque = "eliminados";
    var ec = h("div", "lc-cu__cab"); ec.appendChild(h("h3", null, "Eliminados y anulados · " + (pap.length + anul.length + canc.length))); e.appendChild(ec);
    if (!pap.length && !anul.length && !canc.length) e.appendChild(h("p", "lc-vacio", "Nada eliminado ni anulado."));
    pap.forEach(function (x) {
      var f = filaCu((x.tipo || "Eliminado") + " · " + (x.fecha || ""), (x.resumen || "") + (x.quien ? " · eliminó " + x.quien : ""), null);
      f.querySelector(".lc-cu__acc").appendChild(btn("↺ Recuperar", "lc-a ok", function () { recuperar(x); }));
      e.appendChild(f);
    });
    anul.forEach(function (v) { e.appendChild(filaCu("Venta N° " + (v.numero || v.id) + " · " + (v.hora || "") + " · ANULADA", txtLineas(v.lineas) + (v.nota ? " · " + v.nota : ""), v.total)); });
    canc.forEach(function (p) { e.appendChild(filaCu((p.canal === "delivery" ? "Delivery" : "Recojo") + " #" + (p.nro || p.numero) + " " + (p.nombre || "") + " · CANCELADO", txtLineas(p.lineas), p.total)); });
    g.appendChild(e);
    w.appendChild(g);
  }
  function fechaTxt(iso) { var p = String(iso || "").split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : iso; }
  function bloqueCu(clave, tit, total, lista, fila, vacio) {
    var s = h("section", "lc-card lc-cu__blq"); s.dataset.bloque = clave;
    var c = h("div", "lc-cu__cab"); c.appendChild(h("h3", null, tit + " · " + lista.length)); c.appendChild(h("span", "esp")); c.appendChild(h("b", "lc-cu__st", soles(total))); s.appendChild(c);
    if (!lista.length) s.appendChild(h("p", "lc-vacio", vacio));
    lista.forEach(function (x) { s.appendChild(fila(x)); });
    return s;
  }
  function filaCu(tit, sub, monto) {
    var f = h("div", "lc-cu__f"), t = h("div", "lc-cu__t");
    t.appendChild(h("b", null, tit)); if (sub) t.appendChild(h("small", null, sub)); f.appendChild(t);
    f.appendChild(h("b", "lc-cu__m", monto == null ? "" : soles(monto)));
    f.appendChild(h("div", "lc-cu__acc"));
    return f;
  }
  function filaMesa(c) {
    var f = filaCu("Mesa " + c.mesa + " · " + (c.hora || ""), [c.mozo ? c.mozo : "", c.personas ? c.personas + " pers." : "", txtPagos(c.pagos)].filter(Boolean).join(" · "), c.consumo);
    var a = f.querySelector(".lc-cu__acc");
    a.appendChild(btn("Cambiar pago", "lc-a", function () { cambiarPagoMesa(c); }));
    if (c.reabrible) a.appendChild(btn("↩ Reabrir mesa", "lc-a", function (ev) { reabrirCuenta(c, ev.currentTarget); }));
    a.appendChild(btn("Eliminar", "lc-a mal", function () { eliminarCobro(c); }));
    return f;
  }
  function filaPedidoCu(p) {
    var f = filaCu((p.canal === "delivery" ? "Delivery" : "Recojo") + " #" + (p.nro || p.numero) + " · " + (p.nombre || "") + " · " + (p.hora || ""),
      [txtLineas(p.lineas), (p.pago || "sin método") + (p.pagoEstado ? " (" + p.pagoEstado + ")" : ""), p.estado, p.comp ? p.comp + (p.compEstado ? " " + p.compEstado : "") : ""].filter(Boolean).join(" · "), p.total);
    var a = f.querySelector(".lc-cu__acc");
    var wa = MZ.botonWa && MZ.botonWa(p.telefono || p.tel, p.nombre, p.nro || p.numero, "lc-a wa"); if (wa) a.appendChild(wa);
    a.appendChild(btn("Cambiar pago", "lc-a", function () { cambiarPagoPedido(p); }));
    a.appendChild(btn("✎ Editar", "lc-a", function () { editarPedidoLocal(p.numero, "#" + (p.nro || p.numero) + " " + (p.nombre || "")); }));
    a.appendChild(btn("Eliminar", "lc-a mal", function () { eliminarPedido(p.numero, "#" + (p.nro || p.numero) + " de " + (p.nombre || "cliente"), p.total); }));
    return f;
  }
  function filaVenta(v) {
    var f = filaCu("Venta N° " + (v.numero || v.id) + " · " + (v.hora || ""), [txtLineas(v.lineas), txtPagos(v.pagos), v.cajero ? v.cajero : "", v.nota || ""].filter(Boolean).join(" · "), v.total);
    var a = f.querySelector(".lc-cu__acc");
    a.appendChild(btn("Cambiar pago", "lc-a", function () { cambiarPagoVenta(v); }));
    a.appendChild(btn("⊘ Anular", "lc-a mal", function () { anularVenta(v); }));
    return f;
  }
  /* cambio de método: botones grandes, sin montos */
  function elegirMetodo(titulo, nota, metodos, actual, enviar) {
    var g = h("div", "lc-mets"), err = h("p", "err");
    metodos.forEach(function (m) {
      var b = btn(m, "lc-met" + (actual && String(actual).toLowerCase().indexOf(m.toLowerCase()) >= 0 ? " on" : ""), function () {
        enviar(m);
      });
      g.appendChild(b);
    });
    MZ.abrirModal(titulo, [h("p", "vacio", nota), g, err], [btn("Cancelar", "btn", MZ.cerrarModal)]);
  }
  function cambiarPagoPedido(p) {
    elegirMetodo("Pago del pedido #" + (p.nro || p.numero) + " · " + soles(p.total), "Ahora: " + (p.pago || "sin método") + (p.canal === "delivery" ? ". El delivery se paga solo con Yape, Plin o transferencia." : ""),
      metodosPedido(p.canal), p.pago, function (m) { return optimista({ mz: "l_ppago", id: p.numero, metodo: m }, "Pago actualizado", MZ.cerrarModal); });
  }
  function cambiarPagoVenta(v) {
    var mets = (CU.datos && CU.datos.metodosTienda && CU.datos.metodosTienda.length ? CU.datos.metodosTienda : MET_TIENDA);
    elegirMetodo("Pago de la venta N° " + (v.numero || v.id) + " · " + soles(v.total), "Ahora: " + (txtPagos(v.pagos) || "—"), mets, (v.pagos && v.pagos[0] && v.pagos[0].metodo) || "",
      function (m) { return optimista({ mz: "l_tpago", id: v.id, metodo: m }, "Pago actualizado", MZ.cerrarModal); });
  }
  function cambiarPagoMesa(c) {
    var mets = (CU.datos && CU.datos.metodos && CU.datos.metodos.length ? CU.datos.metodos : MET_MESA), pagos = c.pagos || [];
    function enviar(lista) { return optimista({ mz: "l_cobro", cuenta: c.cuenta, datos: { pagos: lista, mozoId: c.mozo_id || "", personas: c.personas || 0 } }, "Pagos actualizados", MZ.cerrarModal); }
    if (pagos.length <= 1) {
      var prop = pagos[0] ? Number(pagos[0].propina) || 0 : 0;
      elegirMetodo("Pago de la mesa " + c.mesa + " · " + soles(c.consumo), "Ahora: " + (txtPagos(pagos) || "—") + ". Se cambia el método; el monto y la propina quedan igual.", mets, pagos[0] && pagos[0].metodo,
        function (m) { return enviar([{ metodo: m, monto: c.consumo, propina: prop }]); });
      return;
    }
    // varios pagos: editor (deben sumar el consumo)
    var L = pagos.map(function (p) { return { metodo: p.metodo, monto: Number(p.monto) || 0, propina: Number(p.propina) || 0 }; });
    var zona = h("div", "lc-pagos"), res = h("div", "tot"), err = h("p", "err"), ok;
    function suma() { return MZ.r2(sumar(L, function (p) { return p.monto; })); }
    function resumen() {
      var f = MZ.r2(c.consumo - suma());
      res.textContent = Math.abs(f) > 0.009 ? (f > 0 ? "Falta " + soles(f) : "Sobra " + soles(-f)) : "✓ Cuadra: " + soles(c.consumo);
      res.className = "tot" + (Math.abs(f) > 0.009 ? " mal" : "");
      if (ok) ok.disabled = Math.abs(f) > 0.009 || L.some(function (p) { return !p.metodo; });
    }
    function pintarP() {
      zona.textContent = "";
      L.forEach(function (p, i) {
        var w2 = h("div", "lc-pg"), cab = h("div", "lc-pg__cab"); cab.appendChild(h("b", null, "Pago " + (i + 1)));
        cab.appendChild(h("span", "esp"));
        if (L.length > 1) cab.appendChild(btn("Quitar", "lc-a", function () { L.splice(i, 1); pintarP(); }));
        w2.appendChild(cab);
        var g2 = h("div", "lc-mets chico");
        mets.forEach(function (m) { g2.appendChild(btn(m, "lc-met" + (p.metodo === m ? " on" : ""), function () { p.metodo = m; g2.querySelectorAll("button").forEach(function (y) { y.classList.toggle("on", y.textContent === m); }); resumen(); })); });
        w2.appendChild(g2);
        var f2 = h("div", "lc-f2");
        var mo = h("input", "campo"); mo.type = "number"; mo.step = "0.10"; mo.min = "0"; mo.inputMode = "decimal"; mo.value = p.monto; mo.addEventListener("input", function () { p.monto = Number(mo.value) || 0; resumen(); });
        var pr = h("input", "campo"); pr.type = "number"; pr.step = "0.10"; pr.min = "0"; pr.inputMode = "decimal"; pr.value = p.propina || ""; pr.placeholder = "0"; pr.addEventListener("input", function () { p.propina = Number(pr.value) || 0; });
        var l1 = h("label", "campo-l"); l1.appendChild(h("span", null, "Monto")); l1.appendChild(mo); f2.appendChild(l1);
        var l2 = h("label", "campo-l"); l2.appendChild(h("span", null, "Propina")); l2.appendChild(pr); f2.appendChild(l2);
        w2.appendChild(f2); zona.appendChild(w2);
      });
      zona.appendChild(btn("＋ Agregar otro pago", "lc-a", function () { var f = MZ.r2(c.consumo - suma()); L.push({ metodo: "", monto: f > 0 ? f : 0, propina: 0 }); pintarP(); }));
      resumen();
    }
    ok = btn("Guardar pagos", "btn prim", function () {
      enviar(L.filter(function (p) { return p.monto > 0 || p.propina > 0; }));
    });
    pintarP();
    MZ.abrirModal("Pagos de la mesa " + c.mesa + " · consumo " + soles(c.consumo), [h("p", "vacio", "Los pagos deben sumar el consumo. La propina va aparte."), zona, res, err], [btn("Cancelar", "btn", MZ.cerrarModal), ok]);
  }
  function eliminarCobro(c) {
    confirmar("Eliminar el cobro de la mesa " + c.mesa, soles(c.consumo) + (c.hora ? " · " + c.hora : "") + "." + (c.reabrible ? " La cuenta vuelve a quedar abierta para cobrarla de nuevo." : "") + " Queda en Eliminados y se puede recuperar.", "Eliminar cobro", function () {
      optimista({ mz: "l_elimcobro", cuenta: c.cuenta, mesa: c.mesa, localVista: { reabrir: c.reabrible ? c : null } }, "Cobro eliminado");
    });
  }
  function eliminarPedido(id, txt, total) {
    confirmar("Eliminar el pedido " + txt, "Se quita de cocina, de la caja y de los reportes" + (total != null ? " (" + soles(total) + ")" : "") + ". Queda en Eliminados y se puede recuperar.", "Eliminar pedido", function () {
      optimista({ mz: "l_elimped", id: id }, "Pedido eliminado");
    });
  }
  function anularVenta(v) {
    var mot = h("input", "campo"); mot.placeholder = "Motivo (obligatorio)"; mot.maxLength = 120;
    var err = h("p", "err"), ok;
    ok = btn("⊘ Anular venta", "btn rojo", function () {
      if (mot.value.trim().length < 3) { err.textContent = "Escribe el motivo de la anulación."; mot.focus(); return; }
      if (!armado(ok, "Anular " + soles(v.total) + " · no se puede deshacer · toca otra vez")) return;
      optimista({ mz: "l_tanular", id: v.id, motivo: mot.value.trim() }, "Venta anulada", MZ.cerrarModal);
    });
    MZ.abrirModal("⊘ Anular venta N° " + (v.numero || v.id) + " · " + soles(v.total), [h("p", "vacio", txtLineas(v.lineas) + " · " + txtPagos(v.pagos)), mot, err], [btn("Volver", "btn", MZ.cerrarModal), ok]);
    setTimeout(function () { mot.focus(); }, 60);
  }
  function recuperar(x) {
    optimista({ mz: "l_restaurar", id: x.id }, "Registro recuperado");
  }
  /* editar un pedido (mesa, para llevar o delivery): cantidades por línea (0 = quitar) y productos nuevos */
  function editarPedidoLocal(id, titulo) {
    if (!id || MZ.pendiente(/^(editarpedido|modolinea|l_editar)$/, "id", id)) return;
    MZ.abrirModal("✎ Editar pedido " + titulo, [PG_SPINNER(h("p", "vacio"))], [btn("Cerrar", "btn", MZ.cerrarModal)]);
    accion({ mz: "l_pedidoed", id: id }).then(function (r) {
      r = r || {};
      function esSC(l) { return l.sc != null ? !!l.sc : !!(MZ.sinCocina && MZ.sinCocina(MZ.PROD[l.id])); }
      var E = (r.lineas || []).map(function (l, i) { var c = Number(l.cant != null ? l.cant : l.cantidad) || 0; return { t: l.t || l.e || ((l.n || l.nombre || l.descripcion || "") + (l.tam ? " " + l.tam : "")), cant: c, cant0: c, unit: Number(l.unit != null ? l.unit : l.precio) || 0, fija: !!l.noEditable || (!!(l.entregada || (r.entregado || []).indexOf(i) >= 0) && !esSC(l)), sc: esSC(l) }; });   // sin cocina: se puede quitar aunque ya se entregó
      var cat = (r.catalogo && r.catalogo.length ? r.catalogo : Object.keys(MZ.PROD).map(function (k) { return MZ.PROD[k]; })).map(function (c) {
        var t = c.t || c.tam || []; if (!Array.isArray(t)) t = [];
        return { id: c.id, n: c.nombre || MZ.nombreEs(c) || c.n || c.id, t: t, p: c.p != null ? c.p : c.precio, salsa: !!c.salsa, agotado: !!c.agotado, g: c.g || c.grupo || "" };
      }).filter(function (c) { return c.id && !c.agotado; });
      var N = [], cuerpo = h("div", "lc-ed"), bus = h("input", "campo"), res = h("div", "lc-ed__res"), tot = h("div", "tot"), err = h("p", "err"), ok;
      bus.type = "search"; bus.placeholder = "＋ Agregar producto: escribe para buscar…"; bus.classList.add("lc-ed__bus");
      var salsas = (MZ.SALSAS_TODAS || []).filter(function (x) { return !x.agotado; });
      function estimado() { return MZ.r2(sumar(E, function (e) { return e.unit * e.cant; }) + sumar(N, function (n) { return n.unit * n.cant; })); }
      function hayCambio() { return N.length || E.some(function (e) { return e.cant !== e.cant0; }); }
      function pie() { tot.textContent = ""; tot.appendChild(h("span", null, "Total estimado")); tot.appendChild(h("span", null, soles(estimado()))); if (ok) { ok.disabled = !hayCambio(); } }
      function step(o, min, fn) {
        var st = h("div", "lc-st"), out = h("output", null, String(o.cant));
        var m = btn("−", "", function () { if (o.cant > min) { o.cant--; fn(); } }); m.disabled = o.cant <= min; m.setAttribute("aria-label", "Uno menos");
        st.appendChild(m); st.appendChild(out); st.appendChild(btn("+", "", function () { if (o.cant < 99) { o.cant++; fn(); } }));
        return st;
      }
      function dibujar() {
        cuerpo.textContent = "";
        if (r.estado) cuerpo.appendChild(h("p", "vacio", "Estado: " + r.estado + (E.length && E.every(function (e) { return e.sc; }) ? ". No pasa por cocina: puedes cambiarlo o quitarlo libremente." : ". Si cambias un plato de cocina, se le avisa.")));
        E.forEach(function (e) {
          var f = h("div", "lc-ed__l" + (e.cant === 0 ? " fuera" : e.cant !== e.cant0 ? " cambio" : ""));
          f.appendChild(h("span", "lc-ed__n", e.t + (e.cant === 0 ? " · se quita" : "")));
          f.appendChild(h("b", null, soles(e.unit * e.cant)));
          if (e.fija) f.appendChild(h("small", null, "ya entregada")); else f.appendChild(step(e, 0, dibujar));
          cuerpo.appendChild(f);
        });
        N.forEach(function (n, i) {
          var f = h("div", "lc-ed__l nuevo");
          f.appendChild(h("span", "lc-ed__n", "＋ " + n.nombre));
          f.appendChild(h("b", null, soles(n.unit * n.cant)));
          f.appendChild(step(n, 1, dibujar));
          var x = h("div", "lc-ed__op");
          if (n.tams.length) { var sel = h("select", "campo"); n.tams.forEach(function (t) { var o = h("option", null, MZ.tamEs(t[0]) + " · " + soles(t[1])); o.value = t[0]; sel.appendChild(o); }); sel.value = n.tam; sel.addEventListener("change", function () { n.tam = sel.value; n.unit = (n.tams.filter(function (t) { return t[0] === n.tam; })[0] || [0, 0])[1]; dibujar(); }); x.appendChild(sel); }
          if (n.pideSalsa && salsas.length) { var ss = h("select", "campo"); [{ id: "", n: "Salsa…" }].concat(salsas).forEach(function (sx) { var o = h("option", null, sx.id ? "Salsa " + (sx.n || sx.id) : sx.n); o.value = sx.id; ss.appendChild(o); }); ss.value = n.salsa; ss.addEventListener("change", function () { n.salsa = ss.value; }); x.appendChild(ss); }
          var nt = h("input", "campo"); nt.placeholder = "Nota para cocina"; nt.maxLength = 120; nt.value = n.nota; nt.addEventListener("input", function () { n.nota = nt.value; }); x.appendChild(nt);
          x.appendChild(btn("✕", "lc-a ic", function () { N.splice(i, 1); dibujar(); }, "Quitar"));
          f.appendChild(x); cuerpo.appendChild(f);
        });
        pie();
      }
      function buscar() {
        res.textContent = ""; var q = MZ.norm(bus.value).trim(); if (q.length < 2) return;
        cat.filter(function (c) { return MZ.norm(c.n + " " + c.g).indexOf(q) >= 0; }).slice(0, 8).forEach(function (c) {
          var pr = c.t.length ? c.t[0][1] : Number(c.p) || 0;
          res.appendChild(btn(c.n + " · " + (c.t.length > 1 ? "desde " : "") + soles(pr), "lc-ed__r", function () {
            N.push({ id: c.id, nombre: c.n, tams: c.t, tam: c.t.length ? c.t[0][0] : "", unit: pr, salsa: "", pideSalsa: c.salsa, cant: 1, nota: "" });
            bus.value = ""; res.textContent = ""; dibujar();
          }));
        });
        if (!res.childNodes.length) res.appendChild(h("p", "lc-vacio", "Sin productos con «" + bus.value + "»."));
      }
      bus.addEventListener("input", buscar);
      ok = btn("Guardar cambios", "btn prim", function () {
        if (N.some(function (n) { return n.pideSalsa && salsas.length && !n.salsa; })) { err.textContent = "Elige la salsa de los productos nuevos."; return; }
        var quita = E.filter(function (e) { return e.cant === 0 && e.cant0 > 0; }).length;
        optimista({ mz: "l_editar", id: id, mesaCola: r.mesa || "", localVista: { pedido: { total: estimado(), lineas: E.concat(N).filter(function (e) { return e.cant; }).map(function (e) { return { t: e.cant + " × " + (e.t || e.nombre), s: MZ.r2(e.cant * e.unit) }; }) } }, cambios: { hx: r.hx, cant: E.map(function (e) { return e.cant; }), nuevos: N.map(function (n) { return { id: n.id, tam: n.tam, salsa: n.salsa, cant: n.cant, nota: n.nota.trim(), ops: {} }; }) } }, "Pedido actualizado", MZ.cerrarModal);
      });
      dibujar();
      var m = MZ.abrirModal("✎ Editar pedido " + titulo, [cuerpo, bus, res, tot, err], [btn("Cancelar", "btn", MZ.cerrarModal), ok]); m.classList.add("lc-modal-ancho");
      pie();
    }).catch(function (e) { MZ.cerrarModal(); MZ.toast(e && e.srv ? e.message : "Sin conexión: no se pudo abrir el pedido.", "mal"); });
  }

  /* =========================== IMPRESIÓN (indicador, pendientes y respaldo por Chrome) =========================== */
  function respaldoOn() { return MZ.leer(K.respaldo, true) !== false && !/Android|iPhone|iPad/i.test(navigator.userAgent); }
  function ventanaImpresora() {
    var imp = T && T.imp, c = (imp && imp.cola) || {}, cuerpo = h("div", "lc-impv");
    cuerpo.appendChild(cardImpresora());
    var chk = h("label", "lc-chk"), cb = h("input"); cb.type = "checkbox"; cb.checked = respaldoOn();
    cb.addEventListener("change", function () { MZ.guardar(K.respaldo, cb.checked); MZ.toast(cb.checked ? "Respaldo por Chrome activado en este equipo" : "Respaldo por Chrome desactivado", "ok"); });
    chk.appendChild(cb); chk.appendChild(h("span", null, "Si el programa de impresión no responde, imprimir por Chrome desde esta computadora (respaldo)."));
    cuerpo.appendChild(chk);
    cuerpo.appendChild(h("p", "lc-nota", "La impresión automática la hace el servidor con el programa de la computadora del local. Este panel solo muestra su estado y, si el programa se cae, imprime lo pendiente para que no se pierda ninguna comanda."));
    MZ.abrirModal("Impresora del local", [cuerpo], [btn("Cerrar", "btn", MZ.cerrarModal)]);
  }
  function imprimirPendientes() {
    var imp = T && T.imp;
    if (imp && !imp.viva && respaldoOn()) { tomarCola(true); return; }
    llamar({ mz: "l_imppend" }).then(function (r) {
      if (!r.ok) { MZ.toast(r.error || "No se pudo.", "mal"); return; }
      if (T) T.imp = r.imp;
      MZ.toast(r.reactivadas ? "Reintentando " + r.reactivadas + " ticket(s)…" : "No hay tickets pendientes", "ok"); MZ.pintar();
    }).catch(function () { MZ.toast("Sin conexión.", "mal"); });
  }
  var tomando = false;
  function revisarImpresion() {
    if (MZ.embebido) return;
    var imp = T && T.imp, c = imp && imp.cola || {};
    if (!imp || imp.viva || !imp.auto || !(c.pend > 0) || Date.now() - abierto < 25000 || !respaldoOn()) return;
    tomarCola(false);
  }
  function tomarCola(manual) {
    if (tomando) return; tomando = true;
    llamar({ mz: "l_cola" }).then(function (r) {
      if (!r || !r.ok) { if (manual) MZ.toast((r && r.error) || "No se pudo.", "mal"); return; }
      if (r.viva) { if (manual) imprimirPendientes(); return; }
      if (!r.trabajos.length) { if (manual) MZ.toast("No hay tickets pendientes", "ok"); return; }
      imprimirTickets(r.trabajos);
      llamar({ mz: "l_colaok", ids: r.trabajos.map(function (t) { return t.id; }) }).catch(function () {});
      MZ.toast("Imprimiendo " + r.trabajos.length + " ticket(s) por Chrome (respaldo)", "ok");
      setTimeout(function () { pedirTablero(true); }, 5000);
    }).catch(function () {}).then(function () { tomando = false; });
  }
  /* Tickets en líneas [estilo, texto] (mismo formato del programa ESC/POS, 48 columnas) → HTML de 72 mm */
  var EST = { mesa: "font:900 30px/1.1 monospace;text-align:center", h1: "font:800 20px/1.2 monospace", sec: "font:800 18px/1.2 monospace;margin-top:6px", it: "font:800 18px/1.25 monospace", tot: "font:900 20px/1.2 monospace",
    h2: "font:800 16px/1.2 monospace", g: "font:800 15px/1.2 monospace", gc: "font:800 15px/1.2 monospace;text-align:center", d: "font:700 14px/1.25 monospace", c: "font:13px/1.25 monospace;text-align:center",
    n: "font:13px/1.25 monospace", p: "font:11px/1.25 monospace", pc: "font:11px/1.25 monospace;text-align:center" };
  function ticketHtml(t) {
    return '<div style="page-break-after:always;width:72mm;padding:0 1mm;white-space:pre-wrap;word-break:break-word">' + (t.l || []).map(function (x) {
      if (x[0] === "hr") return '<div style="border-top:1px dashed #000;margin:4px 0"></div>';
      return '<div style="' + (EST[x[0]] || EST.n) + '">' + MZ.escHtml(x[1]) + "</div>";
    }).join("") + "</div>";
  }
  function imprimirTickets(ts) {
    imprimirHtml('<!doctype html><html><head><meta charset="utf-8"><title>Tickets</title><style>@page{size:80mm auto;margin:2mm}body{margin:0;color:#000}</style></head><body>' + ts.map(ticketHtml).join("") + "</body></html>");
  }

  /* =========================== «TIENDA» (vender sin totales de caja + compras) =========================== */
  var tiendaNodo = null, tiendaApp = null, INS = null;
  function ventaConfirmada(r, carga) {
    r = plano(r);
    if (r && r.ok) {
      if (!r.venta && (r.id || r.numero)) r = Object.assign({}, r, { venta: { id: r.id || r.numero, numero: r.numero, vuelto: r.vuelto } });
      TV.ts = 0; CU.ts = 0; CB.ts = 0; EMI.d = null; LOTE.d = null;
      if (carga.credito) pedirCreditos(true);
    }
    return r;
  }
  function vistaTienda(w) {
    // Piero 13-dic: la tienda del local es SOLO para vender (las compras se registran en Administración).
    S.tiendaSub = "vender";
    if (window.PG_LOCAL_TIENDA && window.PG_APP_CAJERO && (!tiendaNodo || tiendaNodo.classList.contains("lc-tienda-venta"))) {
      if (!tiendaNodo) tiendaNodo = h("div", "lc-tienda");
      if (window.PG_LOCAL_TIENDA.pintar(w, {
        nodo: tiendaNodo, MZ: MZ, api: MZ.api, token: S.t, mozo: S.mozo, h: h, toast: MZ.toast,
        salir: function () {}, cfg: MZ.C, restringido: true, instalar: MZ.instalar,
        camposCredito: camposCredito, llamarTienda: llamarTienda,
        ventaConfirmada: ventaConfirmada
      })) return;
      tiendaNodo = null;
    }
    if (!tiendaNodo) {
      tiendaNodo = h("div", "lc-tienda");
      var arrancar = function () {
        var A = window.PG_APP_CAJERO;
        if (!A || !A.iniciar) { tiendaNodo.appendChild(h("p", "vacio", "No se pudo cargar la tienda.")); return; }
        tiendaApp = A.iniciar({ api: MZ.api, token: S.t, mozo: S.mozo, contenedor: tiendaNodo, h: h, toast: MZ.toast, salir: function () {}, cfg: MZ.C, restringido: true, instalar: MZ.instalar,
          camposCredito: camposCredito, almacen: MZ.embebido ? { leer: MZ.leer, guardar: MZ.guardar } : null, llamarTienda: llamarTienda,
          cartaLocal: function (raiz, cuerpo, carrito) {
            var categorias = h("nav", "secs");
            raiz.append(categorias, cuerpo, carrito);
            return categorias;
          },
          cobrarLocal: function (carga, guardada) {
            return MZ.accionMozo(Object.assign({}, carga, { mz: "l_tienda", t: S.t }), "Venta registrada", guardada)
              .then(function (r) { return ventaConfirmada(r, carga); });
          }
        });
      };
      if (window.PG_APP_CAJERO) arrancar();
      else { var sc = document.createElement("script"); sc.src = "/cajero.js"; sc.onload = arrancar; sc.onerror = function () { tiendaNodo.appendChild(h("p", "vacio", "No se pudo cargar la tienda. Revisa la conexión.")); }; document.head.appendChild(sc); }
    }
    w.appendChild(tiendaNodo);
  }
  /* la caja de tienda (cajero.js, modo restringido) habla con el servidor por aquí:
     productos → mz l_tdatos (productos con foto y categoría en español, métodos y SUNAT); venta → mz l_tienda op venta.
     Las respuestas {ok, r} se aplanan a lo que espera la caja. */
  function llamarTienda(o) {
    if (o.op === "cbuscar") return llamar({ mz: "l_cbuscar", q: o.q }).then(plano);   // buscador de clientes (v68)
    if (o.op === "imprimir") return new Promise(function (resolver) {
      optimista({ mz: "l_timprimir", id: o.id }, "Impresión en cola", function () {
        resolver({ ok: true, viva: false });
      }).then(resolver);
    });
    if (o.op === "precuenta") return llamar({ mz: "l_tprecuenta", items: o.items, descuento: o.descuento }).then(plano);   // comprobante antes de cobrar (v72)   // ticket de la venta por la impresora del local (v69)
    if (o.op === "productos") return llamar({ mz: "l_tdatos" }).then(function (x) {
      x = plano(x); if (!x || !x.ok) return x || { ok: false, error: "No se pudo cargar la tienda." };
      if (Array.isArray(x.r)) x.productos = x.r;
      if (x.sunat) TSUNAT = x.sunat;
      return x;
    });
    var b = {}; Object.keys(o).forEach(function (k) { if (k !== "ext") b[k] = o[k]; });
    b.mz = "l_tienda"; b.t = S.t;
    return MZ.api(b).then(function (x) {
      x = plano(x);
      if (x && x.ok && o.op === "venta") {
        if (!x.venta && (x.id || x.numero)) x = { ok: true, venta: x, comprobantes: x.comprobantes, compError: x.compError, repetida: x.repetida };
        TV.ts = 0; CU.ts = 0; CB.ts = 0; if (o.credito) pedirCreditos(true); EMI.d = null; LOTE.d = null;   // la venta (y su comprobante) aparece en «Todos» y en «Cobros» al abrirlos
      }
      return x;
    });
  }
  var TSUNAT = null;
  function vistaCompra(w) {
    if (!INS) {
      INS = { ts: 0, insumos: [], proveedores: [], metodos: [] };
      llamar({ mz: "l_insumos" }).then(function (r) { if (r && r.ok) { INS = r; INS.ts = Date.now(); MZ.refrescar(); } }).catch(function () {});
    }
    var C = S.compra || (S.compra = { proveedor: "", metodo: "Efectivo", caja: "chica", comprobante: "", notas: "", items: [{ nombre: "", cantidad: "", unidad: "", subtotal: "" }], ref: MZ.uid() });
    var f = h("section", "lc-card lc-compra");
    f.appendChild(h("h3", null, "Compra recibida (proveedor, productos y pago)"));
    var dl = h("datalist"); dl.id = "lc-ins"; INS.insumos.forEach(function (i) { var o = h("option"); o.value = i.nombre; dl.appendChild(o); }); f.appendChild(dl);
    var dp = h("datalist"); dp.id = "lc-prov"; INS.proveedores.forEach(function (p) { var o = h("option"); o.value = p.nombre; dp.appendChild(o); }); f.appendChild(dp);
    function campo(rot, el) { var w2 = h("label", "campo-l"); w2.appendChild(h("span", null, rot)); w2.appendChild(el); return w2; }
    var prov = h("input", "campo"); prov.setAttribute("list", "lc-prov"); prov.value = C.proveedor; prov.placeholder = "Nombre del proveedor"; prov.addEventListener("input", function () { C.proveedor = prov.value; });
    var comp = h("input", "campo"); comp.value = C.comprobante; comp.placeholder = "Ej.: F001-123 (opcional)"; comp.addEventListener("input", function () { C.comprobante = comp.value; });
    var g = h("div", "lc-f2"); g.appendChild(campo("Proveedor", prov)); g.appendChild(campo("Factura / boleta del proveedor", comp)); f.appendChild(g);
    f.appendChild(h("div", "lbl", "Productos o insumos"));
    var tb = h("div", "lc-items");
    C.items.forEach(function (it, i) {
      var r = h("div", "lc-it");
      var n = h("input", "campo"); n.setAttribute("list", "lc-ins"); n.placeholder = "Producto o insumo"; n.value = it.nombre;
      n.addEventListener("input", function () { it.nombre = n.value; var x = INS.insumos.filter(function (y) { return y.nombre === n.value; })[0]; if (x && !it.unidad) { it.unidad = x.unidad; u.value = x.unidad; } });
      var c = h("input", "campo"); c.type = "number"; c.step = "0.001"; c.min = "0"; c.placeholder = "Cantidad"; c.value = it.cantidad; c.addEventListener("input", function () { it.cantidad = c.value; });
      var u = h("select", "campo"); ["", "unid", "kg", "g", "lt", "ml", "paquete", "caja"].forEach(function (x) { var o = h("option", null, x || "unidad…"); o.value = x; u.appendChild(o); }); u.value = it.unidad || ""; u.addEventListener("change", function () { it.unidad = u.value; });
      var s = h("input", "campo"); s.type = "number"; s.step = "0.01"; s.min = "0"; s.placeholder = "Costo total S/"; s.value = it.subtotal; s.addEventListener("input", function () { it.subtotal = s.value; });
      r.appendChild(n); r.appendChild(c); r.appendChild(u); r.appendChild(s);
      r.appendChild(btn("✕", "lc-a ic", function () { C.items.splice(i, 1); if (!C.items.length) C.items.push({ nombre: "", cantidad: "", unidad: "", subtotal: "" }); MZ.pintar(); }));
      tb.appendChild(r);
    });
    f.appendChild(tb);
    f.appendChild(btn("＋ Agregar producto", "lc-a", function () { C.items.push({ nombre: "", cantidad: "", unidad: "", subtotal: "" }); MZ.pintar(); }));
    var mets = (INS.metodos && INS.metodos.length ? INS.metodos : ["Efectivo", "Yape", "Plin", "Transferencia", "Tarjeta", "Crédito"]).map(function (m) { return { v: m, t: m }; });
    var em = [C.metodo];
    f.appendChild(h("div", "lbl", "Cómo se pagó"));
    f.appendChild(MZ.chips(mets, false, em, function (v) { C.metodo = v[0]; MZ.pintar(); }));
    if (C.metodo === "Efectivo") {
      var ec = [C.caja];
      f.appendChild(h("div", "lbl", "¿De qué caja sale el efectivo?"));
      f.appendChild(MZ.chips([{ v: "chica", t: "Caja chica" }, { v: "grande", t: "Caja grande" }, { v: "ninguna", t: "No sale de caja" }], false, ec, function (v) { C.caja = v[0]; }));
    }
    var err = h("p", "err");
    var tot = C.items.reduce(function (a, x) { return a + (Number(x.subtotal) || 0); }, 0);
    var pie = h("div", "lc-lin-pie"); pie.appendChild(h("b", null, "Total de la compra " + soles(tot))); pie.appendChild(h("span", "esp"));
    var ok = btn("✓ Registrar compra", "btn prim", function () {
      err.textContent = "";
      var items = C.items.filter(function (x) { return String(x.nombre).trim(); }).map(function (x) {
        var ins = INS.insumos.filter(function (y) { return y.nombre === x.nombre; })[0];
        return { insumo_id: ins ? ins.id : "", nombre: x.nombre.trim(), cantidad: Number(x.cantidad), unidad: x.unidad || (ins ? ins.unidad : "unid"), subtotal: Number(x.subtotal) };
      });
      if (!items.length) { err.textContent = "Agrega al menos un producto."; return; }
      if (items.some(function (x) { return !(x.cantidad > 0) || !(x.subtotal > 0); })) { err.textContent = "Cada producto necesita cantidad y costo."; return; }
      if (C.metodo === "Crédito" && !C.proveedor.trim()) { err.textContent = "Una compra a crédito necesita proveedor."; return; }
      optimista({ mz: "l_compra", datos: { proveedor: C.proveedor, metodo: C.metodo, caja_origen: C.metodo === "Efectivo" ? C.caja : "ninguna", comprobante: C.comprobante, items: items, ref: C.ref } },
        "Compra registrada", function () { S.compra = null; }, function (r) {
          if (r.alertas && r.alertas.length) MZ.toast(r.alertas[0], "mal");
          INS = null;
        });
    });
    pie.appendChild(ok); f.appendChild(err); f.appendChild(pie);
    f.appendChild(h("p", "lc-nota", "Si el producto es un insumo del inventario, su stock sube solo. Los saldos de caja y los costos se ven en Administración."));
    w.appendChild(f);
  }

  /* =========================== «CIERRE» del día (Piero 4-dic) ===========================
     Ventas por método y por canal, efectivo que debe haber en caja, cuadre (contado vs. esperado), a dónde va la plata y lo que queda en tienda.
     Servidor: mz l_cierre {fecha?} y l_cierre_guardar { contado, destino, monto_retirado, nota }. */
  var CI = { d: null, ts: 0, pidiendo: false, fecha: "" };
  function pedirCierre(forzar) {
    if (CI.pidiendo) { if (forzar) CI.otra = true; return; }   // al terminar la consulta en curso se pide la fecha vigente
    if (!forzar && CI.d && Date.now() - CI.ts < 60000) return;
    CI.pidiendo = true; CI.otra = false;
    var pedida = CI.fecha || "";
    llamar({ mz: "l_cierre", fecha: pedida }).then(function (r) { r = r && r.r && r.r.ok != null ? r.r : r;
      if (pedida !== (CI.fecha || "")) return;   // respuesta de una selección anterior (Hoy/Ayer): se descarta
      CI.d = r && r.ok ? r : { ok: false, error: (r && r.error) || "No se pudo cargar el cierre." }; CI.ts = Date.now(); })
      .catch(function () { if (!CI.d && pedida === (CI.fecha || "")) CI.d = { ok: false, error: "Sin conexión." }; })
      .then(function () { CI.pidiendo = false; if (CI.otra || pedida !== (CI.fecha || "")) { pedirCierre(true); return; } if (S.pest === "cierre") MZ.pintar(); });
  }
  /* detalle completo de un movimiento del cierre (pedido, mesa, cliente, entrega, ítems, pagos, comprobante): mz l_mov_detalle {ref} */
  function detalleMov(x) {
    var cuerpo = h("div", "lc-det"); cuerpo.appendChild(PG_SPINNER(h("p", "lc-vacio")));
    MZ.abrirModal((x.etiqueta || "Movimiento") + (x.hora ? " · " + x.hora : ""), [cuerpo], [btn("Cerrar", "btn", MZ.cerrarModal)]);
    llamar({ mz: "l_mov_detalle", ref: x.ref, dia: x.dia || (CI.d && CI.d.fecha) || CI.fecha || "" }).then(function (r) {
      r = r && r.r && r.r.ok != null ? r.r : r; cuerpo.textContent = "";
      if (!r || !r.ok) { cuerpo.appendChild(h("p", "err", (r && r.error) || "No se pudo cargar el detalle.")); return; }
      var ENT = { salon: "Salón", mesa: "Salón", llevar: "Recojo", recojo: "Recojo en local", delivery: "Delivery", tienda: "Tienda", web: "Web" };
      function fila(k, v) { if (v == null || v === "" || v === 0) return; var f = h("div", "lc-det__f"); f.appendChild(h("span", null, k)); f.appendChild(h("b", null, String(v))); cuerpo.appendChild(f); }
      var en = r.entrega || {}, cl = r.cliente || {}, hs = r.horas || {};
      fila("Tipo", ENT[en.tipo] || ENT[r.canal] || r.canal || en.tipo);
      fila("Mesa", r.mesa ? "Mesa " + r.mesa + (r.zona ? " · " + r.zona : "") : "");
      fila("Atendió", r.mozo);
      fila("Cliente", cl.nombre); fila("Teléfono", cl.telefono); fila("DNI/RUC", cl.doc);
      fila("Dirección", en.direccion); fila("Referencia", en.referencia); fila("Distrito", en.distrito); fila("Hora programada", en.hora_programada);
      fila("Pedido", hs.pedido); fila("Entregado", hs.entregado); fila("Cobrado", hs.cobrado);
      fila("Estado", r.estado);
      if (r.items && r.items.length) {
        cuerpo.appendChild(h("div", "lbl", "Lo que pidieron"));
        r.items.forEach(function (it) {
          var f = h("div", "lc-det__it"); f.appendChild(h("span", null, (it.cant || 1) + " × " + it.nombre + (it.tamano ? " (" + it.tamano + ")" : "")));
          f.appendChild(h("span", "esp")); f.appendChild(h("b", null, soles(it.subtotal != null ? it.subtotal : (it.precio || 0) * (it.cant || 1))));
          cuerpo.appendChild(f); if (it.notas) cuerpo.appendChild(h("small", "lc-det__n", "↳ " + it.notas));
        });
      }
      cuerpo.appendChild(h("div", "lbl", "Totales"));
      fila("Subtotal", r.subtotal != null ? soles(r.subtotal) : ""); fila("Descuentos", r.descuentos ? "−" + soles(r.descuentos) : "");
      fila("Costo de delivery", r.delivery_costo ? soles(r.delivery_costo) : ""); fila("Propina", r.propina ? soles(r.propina) : ""); fila("Total", soles(r.total || 0));
      if (r.pagos && r.pagos.length) {
        cuerpo.appendChild(h("div", "lbl", "Pagos"));
        r.pagos.forEach(function (p) { fila((p.hora ? p.hora + " · " : "") + p.metodo, soles(p.monto || 0) + (p.propina ? " + propina " + soles(p.propina) : "")); });
      }
      var cp = r.comprobante; fila("Comprobante", cp ? cp.tipo + " " + cp.serie + "-" + cp.numero + (cp.estado ? " · " + cp.estado : "") : "Sin comprobante");
      if (r.notas) fila("Notas", r.notas);
    }).catch(function () { cuerpo.textContent = ""; cuerpo.appendChild(h("p", "err", "Sin conexión: no se pudo cargar el detalle.")); });
  }
  function contadorEfectivo(dia, alUsar) {
    var k = "pg-local-conteo-" + dia, cantidades = {};
    try { cantidades = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { /* almacenamiento no disponible */ }
    // Conteo por denominación (igual que el arqueo de caja grande): siempre visible; el total pasa solo a «Efectivo contado».
    // 13-dic: desplegable accesible (details/summary); el total también se ve con la lista cerrada
    var panel = h("details", "lc-conteo lc-conteo--plegable"), total = h("b"), filas = [], suma = 0, resumen = h("span", "lc-conteo__tot");
    var sumario = h("summary"); sumario.appendChild(h("span", null, "Contar billetes y monedas")); sumario.appendChild(resumen); panel.appendChild(sumario);
    if (MZ.leer("pg-local-conteo-abierto", false)) panel.open = true;
    panel.addEventListener("toggle", function () { MZ.guardar("pg-local-conteo-abierto", panel.open); });
    function actualizar() {
      suma = 0;
      filas.forEach(function (f) {
        var cantidad = Math.max(0, Math.floor(Number(f.input.value) || 0));
        var subtotal = cantidad * f.centimos;
        cantidades[f.centimos] = cantidad;
        f.sub.textContent = soles(subtotal / 100);
        suma += subtotal;
      });
      total.textContent = "Total · " + soles(suma / 100); resumen.textContent = suma ? soles(suma / 100) : "";
      try { localStorage.setItem(k, JSON.stringify(cantidades)); } catch (e) { /* almacenamiento no disponible */ }
      if (listo && (suma > 0 || huboConteo)) { huboConteo = suma > 0; alUsar(suma / 100, conteoServidor()); }   // también el cero, con su desglose
    }
    var huboConteo = false;
    var listo = false;
    function conteoServidor() { var o = {}; filas.forEach(function (f) { var n = cantidades[f.centimos] || 0; if (n > 0) o[String(f.centimos / 100)] = n; }); return o; }
    [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10].forEach(function (centimos) {
      var fila = h("div", "lc-conteo-fila"), valor = soles(centimos / 100);
      var input = h("input", "campo"), sub = h("b");
      input.type = "number"; input.inputMode = "numeric"; input.min = "0"; input.step = "1";
      input.setAttribute("aria-label", "Cantidad de " + valor); input.value = cantidades[centimos] || "";
      input.addEventListener("input", actualizar);
      input.addEventListener("change", function () { input.value = cantidades[centimos] || ""; });
      function paso(n) { input.value = Math.max(0, (cantidades[centimos] || 0) + n); actualizar(); }
      fila.appendChild(h("span", null, valor));
      fila.appendChild(btn("−", "lc-a", function () { paso(-1); }, "Quitar " + valor));
      fila.appendChild(input);
      fila.appendChild(btn("+", "lc-a", function () { paso(1); }, "Agregar " + valor));
      fila.appendChild(sub); panel.appendChild(fila);
      filas.push({ input: input, sub: sub, centimos: centimos });
    });
    var acciones = h("div", "lc-cr-acciones"); acciones.appendChild(total);
    acciones.appendChild(btn("Limpiar", "lc-a", function () {
      filas.forEach(function (f) { f.input.value = ""; }); actualizar(); alUsar(null, null);
      try { localStorage.removeItem(k); } catch (e) { /* almacenamiento no disponible */ }
    }));
    panel.appendChild(acciones); actualizar(); listo = true; if (suma > 0) { huboConteo = true; alUsar(suma / 100, conteoServidor()); }
    return panel;
  }

  /* Metas (Piero 12-dic): en el local solo porcentajes, nunca importes. Se actualiza cada minuto. */
  var ME = { d: null, ts: 0, pidiendo: false };
  function pedirMetas() {
    if (ME.pidiendo || Date.now() - ME.ts < 60000) return;
    ME.pidiendo = true;
    accion({ mz: "l_metas" }).then(function (r) { ME.d = r; ME.ts = Date.now(); }).catch(function () { ME.ts = Date.now(); })
      .then(function () { ME.pidiendo = false; if (S.pest === "cierre" && ME.d) MZ.pintar(); });
  }
  function bloqueMetas() {   // 13-dic: una tarjeta por meta (grilla), sin la barra enorme
    pedirMetas();
    var d = ME.d, c = h("section", "lc-metas lc-metas--grid");
    c.setAttribute("aria-label", "Metas de venta");
    if (!d) return c;
    function meta(t, v) {
      if (v == null) return;
      var pct = Math.round(v), k = h("div", "lc-meta" + (pct >= 100 ? " ok" : ""));
      k.appendChild(h("span", "lc-meta__t", t)); k.appendChild(h("b", "lc-meta__v", pct + "%"));
      var bar = h("span", "lc-meta__bar"), i = h("i"); i.style.width = Math.max(0, Math.min(100, pct)) + "%"; bar.appendChild(i);
      bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100"); bar.setAttribute("aria-valuenow", String(Math.max(0, Math.min(100, pct)))); bar.setAttribute("aria-label", t);
      k.appendChild(bar); k.appendChild(h("small", null, pct >= 100 ? "Meta cumplida" : "alcanzado"));
      c.appendChild(k);
    }
    function comp(t, v) {
      if (v == null) return;
      var x = Math.round(v), k = h("div", "lc-meta " + (x >= 0 ? "pos" : "neg"));
      k.appendChild(h("span", "lc-meta__t", "Frente a " + t)); k.appendChild(h("b", "lc-meta__v", (x >= 0 ? "+" : "−") + Math.abs(x) + "%"));
      k.appendChild(h("small", null, x >= 0 ? "vendes más" : "vendes menos")); c.appendChild(k);
    }
    meta("Meta diaria", d.avanceDiarioPct);
    meta("Meta semanal", d.avanceSemanalPct);
    comp("ayer a esta hora", d.vsAyerMismaHoraPct);
    comp("el mismo día de la semana pasada", d.vsSemanaPasadaMismaHoraPct);
    return c;
  }

  /* ===== Productos restantes del cierre (13-dic): vendidas hoy, quedan según el sistema y la cifra real; si difiere, motivo y ajuste ===== */
  var RS = { dia: "", real: {}, mot: {}, nota: {}, hecho: {}, version: 0 };
  var MOTIVOS_RS = [["consumo", "Consumo propio"], ["merma", "Merma"], ["regalo", "Regalo o cortesía"], ["error", "Error de conteo"], ["otro", "Otro"]];
  function filasRestantes(d) {
    var vend = d.vendidos || {}, L = [], vistos = {};
    (d.restantes || []).forEach(function (p) {
      var pid = String(p.productoId || p.id); vistos[pid] = 1;
      if (p.stock == null && !(p.vendidoHoy > 0)) return;
      L.push({ origen: "local", id: String(p.id), productoId: pid, tam: p.tam || "", nombre: nombreProd(pid, p.nombre), foto: fotoDe(pid, p.foto),
        vendido: Number(p.vendidoHoy) || 0, calc: p.stock, minimo: p.minimo, unidad: "unid" });
    });
    ((TD.d && TD.d.productos) || []).forEach(function (p) {
      if (vistos[String(p.id)]) return;
      var tams = p.tam && p.tam.length ? p.tam.map(function (t) { return t[0]; }) : [""];
      tams.forEach(function (t) {
        var st = p.stock && Object.prototype.hasOwnProperty.call(p.stock, t) ? Number(p.stock[t]) : null;
        var v = Number(t ? vend[p.id + "|" + t] : vend[p.id]) || 0;
        if (st == null && !v) return;
        L.push({ origen: "tienda", id: String(p.id) + (t ? "|" + t : ""), productoId: String(p.id), tam: t, nombre: nombreProd(p.id, p.nombre), foto: fotoDe(p.id, p.foto),
          vendido: v, calc: st, minimo: null, unidad: p.unidad || "unid" });
      });
    });
    return L.sort(function (a, b) { return a.nombre.localeCompare(b.nombre, "es") || String(a.tam).localeCompare(String(b.tam), "es"); });
  }
  function rsCargar(dia) {
    if (RS.dia === dia) return;
    var g = MZ.leer("pg-local-rs-" + dia, null) || {};
    RS = { dia: dia, real: {}, mot: {}, nota: {}, hecho: g.hecho || {}, version: RS.version + 1 };
  }
  function rsGuardar() { MZ.guardar("pg-local-rs-" + RS.dia, { hecho: RS.hecho }); }
  function rsReal(f) { var v = RS.real[f.id]; return v != null && v !== "" ? Number(v) : f.calc; }
  function rsIgual(f) { var r = rsReal(f); return f.calc != null && r != null && Math.abs(r - f.calc) < 0.0001; }
  function enviarRestantes(filas, d, b) {
    var items = filas.map(function (f) {
      return { origen: f.origen, id: f.id, productoId: f.productoId, tam: f.tam, calculado: f.calc, real: rsReal(f), minimo: f.minimo,
        motivo: rsIgual(f) || f.calc == null ? "ok" : RS.mot[f.id], nota: RS.nota[f.id] || "" };
    });
    if (b) b.disabled = true;
    optimista({ mz: "l_cierre_restantes", fecha: d.fecha || "", items: items }, items.length === 1 ? "Conteo registrado" : items.length + " conteos registrados", function () {
      items.forEach(function (it) { RS.hecho[it.id] = it.motivo === "ok" ? "ok" : "ajuste"; delete RS.real[it.id]; });
      rsGuardar(); RS.version++; MZ.refrescar();
    }, function (r) {
      var malos = ((r && r.resultados) || []).filter(function (x) { return x && !x.ok; });
      malos.forEach(function (x) { delete RS.hecho[x.id]; });
      if (malos.length) { rsGuardar(); MZ.toast(malos.length + (malos.length === 1 ? " producto no se registró: " : " productos no se registraron: ") + (malos[0].error || ""), "mal"); }
      RS.version++; pedirStock(true); pedirTDatos(true); pedirCierre(true);
    }, function () { items.forEach(function (it) { delete RS.hecho[it.id]; }); rsGuardar(); RS.version++; MZ.refrescar(); });
  }
  function cardRestantes(d) {
    var c = h("section", "lc-card lc-ci__c lc-rs"); c.appendChild(h("h3", null, "Productos restantes"));
    if (!d.actual) { c.appendChild(h("p", "lc-vacio", "El conteo de productos se hace en el cierre del día en curso.")); return c; }
    pedirTDatos(false); rsCargar(d.fecha || d.hoy || "");
    var L = filasRestantes(d);
    if (!L.length) { c.appendChild(TD.pidiendo && !TD.d ? PG_SPINNER(h("p", "lc-vacio")) : h("p", "lc-vacio", "Sin productos con stock.")); return c; }
    var pend = L.filter(function (f) { return !RS.hecho[f.id]; });
    c.appendChild(h("p", "lc-nota", pend.length ? "Confirma o corrige lo que queda de cada producto. " + pend.length + " por revisar." : "Todos los productos están revisados."));
    var lista = h("div", "lc-rs__l");
    var cab = h("div", "lc-rs__f lc-rs__cab"); ["Producto", "Vendidas hoy", "Quedan", "Real", ""].forEach(function (t) { cab.appendChild(h("span", null, t)); });
    cab.setAttribute("aria-hidden", "true"); lista.appendChild(cab);
    L.forEach(function (f) {
      var hecho = RS.hecho[f.id], fila = h("div", "lc-rs__f" + (hecho ? " hecho" : ""));
      var n = h("div", "lc-rs__n");
      if (f.foto) { var img = h("img"); img.src = f.foto; img.alt = ""; img.loading = "lazy"; img.addEventListener("error", function () { img.remove(); }); n.appendChild(img); }
      var nt = h("span"); nt.appendChild(h("b", null, f.nombre)); if (f.tam) nt.appendChild(h("small", null, tamTxt(f.tam))); n.appendChild(nt);
      fila.appendChild(n);
      fila.appendChild(h("span", "lc-rs__v", cantTxt(f.vendido, f.unidad)));
      fila.appendChild(h("span", "lc-rs__q", f.calc == null ? "sin conteo" : cantTxt(f.calc, f.unidad)));
      var et = f.nombre + (f.tam ? " " + tamTxt(f.tam) : "");
      if (hecho) {
        fila.appendChild(h("span", "lc-rs__ok", hecho === "ok" ? "Confirmado" : "Ajustado"));
        fila.appendChild(btn("Corregir", "lc-a", function () { delete RS.hecho[f.id]; rsGuardar(); RS.version++; MZ.refrescar(); }));
        lista.appendChild(fila); return;
      }
      var inp = h("input", "campo lc-rs__in"); inp.type = "number"; inp.min = "0"; inp.step = f.unidad === "kg" ? "0.01" : "1"; inp.inputMode = f.unidad === "kg" ? "decimal" : "numeric";
      inp.value = RS.real[f.id] != null ? RS.real[f.id] : f.calc == null ? "" : f.calc; inp.setAttribute("aria-label", "Cantidad real de " + et);
      fila.appendChild(inp);
      var lado = h("div", "lc-rs__acc"), sel = h("select", "campo"), nota = h("input", "campo"), ok = btn("", "lc-a ok", function (ev) {
        if (inp.value.trim() === "") { MZ.toast("Escribe cuántas quedan de " + et + ".", "mal"); inp.focus(); return; }
        if (!rsIgual(f) && f.calc != null && !RS.mot[f.id]) { MZ.toast("Elige el motivo de la diferencia.", "mal"); sel.focus(); return; }
        if (RS.mot[f.id] === "otro" && !String(RS.nota[f.id] || "").trim()) { MZ.toast("Escribe qué pasó.", "mal"); nota.focus(); return; }
        enviarRestantes([f], d, ev.currentTarget);
      });
      sel.setAttribute("aria-label", "Motivo de la diferencia de " + et);
      [["", "Motivo de la diferencia"]].concat(MOTIVOS_RS).forEach(function (x) { var o = h("option", null, x[1]); o.value = x[0]; sel.appendChild(o); });
      sel.value = RS.mot[f.id] || "";
      nota.placeholder = "¿Qué pasó?"; nota.maxLength = 100; nota.value = RS.nota[f.id] || ""; nota.setAttribute("aria-label", "Detalle del motivo de " + et);
      function actualizar() {
        var igual = f.calc == null || rsIgual(f);
        sel.hidden = igual; nota.hidden = igual || sel.value !== "otro";
        ok.textContent = igual ? "Confirmar" : "Registrar ajuste";
        var r = rsReal(f), dif = f.calc != null && r != null && isFinite(r) ? MZ.r2(r - f.calc) : 0;
        fila.classList.toggle("dif", !igual);
        ok.title = igual ? "La cifra coincide con el sistema" : (dif < 0 ? "Faltan " + cantTxt(-dif, f.unidad) : "Sobran " + cantTxt(dif, f.unidad));
      }
      inp.addEventListener("input", function () { RS.real[f.id] = inp.value.trim(); actualizar(); });
      sel.addEventListener("change", function () { RS.mot[f.id] = sel.value; actualizar(); });
      nota.addEventListener("input", function () { RS.nota[f.id] = nota.value; });
      lado.appendChild(sel); lado.appendChild(nota); lado.appendChild(ok); fila.appendChild(lado);
      actualizar();
      lista.appendChild(fila);
    });
    c.appendChild(lista);
    var cuadran = pend.filter(function (f) { return f.calc != null && rsIgual(f); });
    if (cuadran.length > 1) c.appendChild(btn("Confirmar los " + cuadran.length + " que cuadran", "btn peq lc-b", function (ev) {
      var ya = pend.filter(function (f) { return f.calc != null && rsIgual(f); });
      if (ya.length) enviarRestantes(ya, d, ev.currentTarget);
    }));
    return c;
  }
  function vistaCierre(w) {
    pedirCierre(false);
    var d = CI.d;
    if (d && MZ.operacionesVisibles().some(function (it) {
      return it.o.mz === "l_cierre_guardar" && it.o.fecha === (d.fecha || "");
    })) d = Object.assign({}, d, { guardado: true });
    if (!d) { w.appendChild(PG_SPINNER(h("p", "vacio"))); return; }
    if (!d.ok) { w.appendChild(h("p", "vacio", d.error)); w.appendChild(btn("Reintentar", "btn", function () { pedirCierre(true); })); return; }
    var v = d.ventas || {}, pm = v.porMetodo || {}, pc = v.porCanal || {}, ef = d.efectivo || {};
    var g = h("div", "lc-ci");
    // día operativo (10:00 a 10:00): se puede elegir el de hoy o el de ayer (si quedó sin cerrar después de las 10)
    if (d.hoy) {
      var dd = function (iso) { return iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : ""; };
      var ayer = new Date(Date.parse(d.hoy + "T12:00:00Z") - 86400000).toISOString().slice(0, 10), sel = d.fecha || d.hoy;
      var dia = h("div", "lc-chips lc-ci__dia");
      [[d.hoy, "Hoy " + dd(d.hoy)], [ayer, "Ayer " + dd(ayer)]].forEach(function (x) {
        dia.appendChild(btn(x[1], "lc-chip" + (sel === x[0] ? " on" : ""), function () { if (sel === x[0]) return; CI.fecha = x[0] === d.hoy ? "" : x[0]; CI.d = null; pedirCierre(true); MZ.pintar(); }));
      });
      dia.appendChild(h("small", null, "Día de 10:00 a 10:00 · " + (d.guardado ? "ya cerrado" : d.puedeGuardar === false ? "no se puede cerrar" : "pendiente de cierre")));
      g.appendChild(dia);
    }
    if (d.autoCierre && (d.autoCierre.mesas || d.autoCierre.emitidas || d.autoCierre.fallidas)) {
      var ac = d.autoCierre; g.appendChild(h("p", "lc-ci__auto", "Cierre automático 00:00: " + [(ac.mesas ? (ac.mesas.length || ac.mesas) + " mesa(s) cerrada(s)" : ""), (ac.emitidas ? (ac.emitidas.length || ac.emitidas) + " boleta(s) emitida(s)" : ""), (ac.fallidas ? (ac.fallidas.length || ac.fallidas) + " boleta(s) con error (quedan pendientes)" : "")].filter(Boolean).join(" · ")));
    }
    g.appendChild(bloqueMetas());
    var top = h("section", "lc-ci__top");
    function kpi(t, val, sub, cls) { var k = h("div", "lc-ci__k" + (cls ? " " + cls : "")); k.appendChild(h("span", null, t)); k.appendChild(h("b", null, val)); if (sub) k.appendChild(h("small", null, sub)); top.appendChild(k); }
    kpi(d.fecha && d.hoy && d.fecha !== d.hoy ? "Vendido el " + d.fecha.slice(8, 10) + "/" + d.fecha.slice(5, 7) : "Vendido hoy", soles(v.total || 0), (d.pedidos || 0) + " pedidos" + (d.ticketPromedio ? " · ticket " + soles(d.ticketPromedio) : ""), "grande");
    kpi("Efectivo en caja", soles(ef.esperado || 0), "lo que debe haber", "oro");
    if (d.propinas) kpi("Propinas", soles(d.propinas));
    if (d.gastosCaja && d.gastosCaja.total) kpi("Gastos de caja", soles(d.gastosCaja.total), "ya descontados del efectivo");
    if (d.descuentos) kpi("Descuentos", soles(d.descuentos));
    if (d.anulaciones) kpi("Anulado", soles(d.anulaciones), null, "mal");
    g.appendChild(top);
    var pd = d.propinasDetalle;
    if (pd && ((pd.porPersona || []).length || pd.sinAsignar)) {
      var cp = h("section", "lc-card lc-ci__c"); cp.appendChild(h("h3", null, "Propinas por entregar"));
      (pd.porPersona || []).forEach(function (x) {
        var f = h("div", "lc-gfila"); var t = h("div", "lc-gfila__t"); t.appendChild(h("b", null, x.nombre || "Sin nombre"));
        t.appendChild(h("small", null, x.entregadoEfectivo ? "En efectivo ya recibió " + soles(x.entregadoEfectivo) : "Sin propinas en efectivo")); f.appendChild(t);
        f.appendChild(h("b", "lc-gfila__m", x.pendiente ? soles(x.pendiente) : "—")); cp.appendChild(f);
      });
      if (pd.sinAsignar) { var fs = h("div", "lc-gfila"); var ts = h("div", "lc-gfila__t"); ts.appendChild(h("b", null, "Sin persona asignada")); fs.appendChild(ts); fs.appendChild(h("b", "lc-gfila__m", soles(pd.sinAsignar))); cp.appendChild(fs); }
      cp.appendChild(h("small", "lc-vacio", "Las propinas electrónicas (Yape, Plin, tarjeta) se entregan en efectivo a cada persona."));
      g.appendChild(cp);
    }
    var avisos = [];
    if (d.mesasAbiertas) avisos.push("Quedan " + d.mesasAbiertas + (d.mesasAbiertas === 1 ? " mesa abierta" : " mesas abiertas"));
    if (d.pendientesCobro) avisos.push(d.pendientesCobro + " pedido(s) sin cobrar");
    if (d.cpe && d.cpe.pendientes) avisos.push(d.cpe.pendientes + " comprobante(s) por emitir");
    if (avisos.length) { var av = h("div", "lc-ci__av"); avisos.forEach(function (a) { av.appendChild(h("span", null, a)); }); g.appendChild(av); }
    var c1 = h("section", "lc-card lc-ci__c"); c1.appendChild(h("h3", null, "Por método de pago"));
    var tot = v.total || 0;
    // métodos fijos (Piero 5-dic): Efectivo, Yape, Plin, Tarjeta, Transferencia siempre visibles; al tocar uno se despliegan sus movimientos
    var FIJOS = ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"];
    var mets = (v.metodos && v.metodos.length) ? v.metodos : FIJOS.concat(Object.keys(pm).filter(function (k) { return FIJOS.indexOf(k) < 0 && pm[k]; })).map(function (k) { return { metodo: k, total: pm[k] || 0, movimientos: null }; });
    mets.forEach(function (m) {
      var abierto = CI.abiertos && CI.abiertos[m.metodo], movs = m.movimientos || [];
      var f = h("button", "lc-ci__f lc-ci__met" + (abierto ? " abierto" : "") + (m.total ? "" : " cero"), null), bar = h("i"); f.type = "button";
      bar.style.width = (tot && m.total ? Math.max(2, m.total / tot * 100) : 0) + "%";
      f.appendChild(h("span", null, (movs.length ? (abierto ? "▾ " : "▸ ") : "  ") + m.metodo + (m.n || movs.length ? " (" + (m.n || movs.length) + ")" : "")));
      var bw = h("span", "lc-ci__bar"); bw.appendChild(bar); f.appendChild(bw); f.appendChild(h("b", null, soles(m.total || 0)));
      f.setAttribute("aria-expanded", abierto ? "true" : "false");
      f.addEventListener("click", function () { if (!movs.length) return; CI.abiertos = CI.abiertos || {}; CI.abiertos[m.metodo] = !CI.abiertos[m.metodo]; MZ.pintar(); });
      c1.appendChild(f);
      if (abierto && movs.length) {
        var lista = h("div", "lc-ci__movs");
        movs.forEach(function (x) {
          var r = h("button", "lc-ci__mov"); r.type = "button";
          r.appendChild(h("span", "lc-ci__mh", x.hora || ""));
          r.appendChild(h("span", "lc-ci__me", x.etiqueta || x.tipo || "Venta"));
          if (x.cliente) r.appendChild(h("small", null, x.cliente));
          r.appendChild(h("span", "esp"));
          r.appendChild(h("b", null, soles(x.monto || 0) + (x.propina ? " +" + soles(x.propina) : "")));
          r.addEventListener("click", function () { detalleMov(x); });
          lista.appendChild(r);
        });
        c1.appendChild(lista);
      }
    });
    if (!tot) c1.appendChild(h("p", "lc-vacio", "Todavía no hay cobros en este día."));
    var c2 = h("section", "lc-card lc-ci__c"); c2.appendChild(h("h3", null, "Por canal"));
    [["mesa", "Salón"], ["llevar", "Recojo"], ["delivery", "Delivery"], ["tienda", "Tienda"]].forEach(function (x) { if (pc[x[0]] == null) return; var f = h("div", "lc-ci__f"); f.appendChild(h("span", null, x[1])); f.appendChild(h("span", "esp")); f.appendChild(h("b", null, soles(pc[x[0]]))); c2.appendChild(f); });
    var c3 = h("section", "lc-card lc-ci__c lc-ci__caja"); c3.appendChild(h("h3", null, "Cuadre de caja"));
    [["Fondo inicial", ef.fondo], ["Ventas en efectivo", ef.ventas], ["Otros ingresos", ef.ingresos], ["Retiros", ef.retiros && -Math.abs(ef.retiros)], ["Compras pagadas de caja", ef.compras && -Math.abs(ef.compras)], ["Ajustes y transferencias", ef.ajustes]].forEach(function (x) {
      if (x[1] == null || x[1] === 0) return; var f = h("div", "lc-ci__f"); f.appendChild(h("span", null, x[0])); f.appendChild(h("span", "esp")); f.appendChild(h("b", null, soles(x[1]))); c3.appendChild(f);
    });
    var fe = h("div", "lc-ci__f lc-ci__esp"); fe.appendChild(h("span", null, "Debe haber")); fe.appendChild(h("span", "esp")); fe.appendChild(h("b", null, soles(ef.esperado || 0))); c3.appendChild(fe);
    var inC = h("input", "campo lc-ci__in"); inC.type = "number"; inC.step = "0.01"; inC.inputMode = "decimal"; inC.placeholder = "¿Cuánto contaste?";
    var dif = h("p", "lc-ci__dif");
    function verDif() { var c = Number(inC.value); if (inC.value === "" || !isFinite(c)) { dif.textContent = ""; dif.className = "lc-ci__dif"; return; } var x = MZ.r2(c - (ef.esperado || 0)); dif.textContent = Math.abs(x) < 0.05 ? "✓ Cuadra exacto" : x > 0 ? "Sobra " + soles(x) : "Falta " + soles(-x); dif.className = "lc-ci__dif " + (Math.abs(x) < 0.05 ? "ok" : x > 0 ? "sobra" : "falta"); }
    inC.addEventListener("input", verDif);
    var lbC = h("label", "campo-l"); lbC.appendChild(h("span", null, "Efectivo contado")); lbC.appendChild(inC); c3.appendChild(lbC); c3.appendChild(dif);
    var conteoDen = null;
    inC.addEventListener("input", function () { conteoDen = null; });
    c3.insertBefore(contadorEfectivo(d.fecha || d.hoy || "", function (total, conteo) { conteoDen = conteo; inC.value = total == null ? "" : total.toFixed(2); verDif(); }), lbC);
    var destino = "queda", segD = h("div", "lc-ci__seg"), inR = h("input", "campo"); inR.type = "number"; inR.step = "0.10"; inR.placeholder = "Monto que pasa a la caja grande";
    var zR = h("div"); zR.style.display = "none";
    [["queda", "Se queda en la caja"], ["caja_grande", "Pasa a la caja grande"]].forEach(function (x) {
      var b = btn(x[1], destino === x[0] ? "on" : "", function () { destino = x[0]; Array.prototype.forEach.call(segD.children, function (y) { y.classList.toggle("on", y === b); }); zR.style.display = destino === "caja_grande" ? "" : "none"; if (destino === "caja_grande" && !inR.value && inC.value) inR.value = inC.value; });
      segD.appendChild(b);
    });
    c3.appendChild(h("div", "lbl", "¿Qué se hace con la plata?")); c3.appendChild(segD); zR.appendChild(inR); c3.appendChild(zR);
    var nota = h("input", "campo"); nota.placeholder = "Nota (opcional)"; c3.appendChild(nota);
    var errC = h("p", "err");
    var bG = btn(d.guardado ? "✓ Cierre guardado · guardar de nuevo" : "✓ Cerrar el día", "btn prim lc-ci__ok", function () {
      if (d.puedeGuardar === false) { errC.textContent = "Este día ya no se puede cerrar desde aquí (solo el día operativo actual o el anterior sin cierre)."; return; }
      if (inC.value === "") { errC.textContent = "Escribe cuánto efectivo contaste."; inC.focus(); return; }
      if (Math.abs(Number(inC.value) - (ef.esperado || 0)) >= 0.05 && !nota.value.trim()) { errC.textContent = "No cuadra: escribe en la nota por qué (ej.: vuelto mal dado)."; nota.focus(); return; }
      optimista({ mz: "l_cierre_guardar", fecha: d.fecha || "", contado: Number(inC.value), conteo: conteoDen, destino: destino,
        monto_retirado: destino === "caja_grande" ? Number(inR.value || inC.value) : 0, nota: nota.value.trim(),
        idem: "cierre-" + (d.fecha || "") + "-" + inC.value + "-" + destino }, "Cierre guardado", null, function () { pedirCierre(true); });
    });
    if (d.puedeGuardar === false) { bG.disabled = true; errC.textContent = "Este día ya no se puede cerrar desde aquí."; }
    c3.appendChild(errC); c3.appendChild(bG);
    var c4 = cardRestantes(d);
    var c5 = h("section", "lc-card lc-ci__c"); c5.appendChild(h("h3", null, "Lo más vendido"));
    (d.topProductos || []).slice(0, 8).forEach(function (x, i) { var f = h("div", "lc-ci__f"); f.appendChild(h("span", null, (i + 1) + ". " + (x.id ? nombreProd(x.id, x.nombre) : x.nombre))); f.appendChild(h("span", "esp")); f.appendChild(h("small", null, "×" + x.cant + " · ")); f.appendChild(h("b", null, soles(x.total))); c5.appendChild(f); });
    if (!(d.topProductos || []).length) c5.appendChild(h("p", "lc-vacio", "—"));
    var cols = h("div", "lc-ci__cols"), a = h("div", "lc-ci__col"), b2 = h("div", "lc-ci__col");
    a.appendChild(c1);
    if (d.creditosCobrados && d.creditosCobrados.length) {
      var abonos = h("section", "lc-card lc-ci__c");
      abonos.appendChild(h("h3", null, "Créditos cobrados"));
      d.creditosCobrados.forEach(function (c) {
        var f = h("div", "lc-ci__f");
        f.appendChild(h("span", null, c.hora + " · " + c.ref + " · " + c.metodo));
        f.appendChild(h("span", "esp")); f.appendChild(h("b", null, soles(c.monto))); abonos.appendChild(f);
      });
      a.appendChild(abonos);
    }
    a.appendChild(c2); a.appendChild(c5); b2.appendChild(c3);
    cols.appendChild(a); cols.appendChild(b2); g.appendChild(cols);
    g.appendChild(c4);   // «Productos restantes» a todo el ancho (13-dic)
    var pie = h("p", "lc-nota", "Actualizado " + new Date(CI.ts).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" }) + " · ");
    pie.appendChild(btn("↻ Actualizar", "lc-a", function () { pedirCierre(true); })); g.appendChild(pie);
    w.appendChild(g);
  }
  /* después de las 23:00 con todas las mesas cerradas, o desde las 00:00: aparece solo el aviso del cierre (una vez por día) */
  /* ¿Es hora del cierre? Desde las 23:00 si ya no hay mesas abiertas, o desde las 00:00 hasta las 10:00 (el local vuelve a abrir y empieza otro día operativo). */
  function horaDeCierre() {
    var hr = horaLima(); if (hr < CORTE_DIA) return true; if (hr < 23) return false;
    try { return !MZ.mesasSalon().filter(function (m) { return m.estado !== "libre" && m.estado !== "unida"; }).length; } catch (e) { return false; }
  }
  function avisoCierre() {
    var clave = "pg-local-cierre-aviso-" + diaOp();   // pasada la medianoche (hasta las 10) sigue siendo el cierre de ayer
    if (S.pest === "cierre") return;
    if (!horaDeCierre()) return;
    if (MZ.embebido) {
      if (MZ.leer(clave, false)) return;
      MZ.guardar(clave, true);
    } else try { if (localStorage.getItem(clave)) return; localStorage.setItem(clave, "1"); } catch (e) { return; }
    var cuerpo = h("div"); cuerpo.appendChild(h("p", null, "Ya cerraron las mesas. ¿Vemos el resumen del día y cuadramos la caja?"));
    MZ.abrirModal("Cierre del día", [cuerpo], [btn("Ahora no", "btn", MZ.cerrarModal), btn("Ver el cierre", "btn prim", function () { MZ.cerrarModal(); irTab("cierre"); })]);
  }
  var ultHC = null;   // al entrar o salir del horario de cierre se repinta una vez para mostrar u ocultar la pestaña
  setInterval(function () { try { if (S && S.recibido) { var hc = horaDeCierre(); if (ultHC !== null && hc !== ultHC) MZ.pintar(); ultHC = hc; avisoCierre(); } } catch (e) {} }, 60000);

  /* «Clientes» ya no es pestaña (13-dic): la lista se usa al elegir cliente en el comprobante (selectorCliente) */
  /* =========================== STOCK (Piero 10-dic) ===========================
     Productos de la carta que no pasan por cocina (sin tienda): conteo de unidades y mínimo. Se descuenta solo al vender. */
  var ST = { d: null, ts: 0, pidiendo: false, err: "", q: "" };
  try { ST.d = JSON.parse(localStorage.getItem("pg-local-stock") || "null"); } catch (e) { ST.d = null; }
  function pedirStock(forzar) {
    if (ST.pidiendo || (!forzar && ST.ts && Date.now() - ST.ts < 30000)) return;
    ST.pidiendo = true;
    accion({ mz: "l_stock_listar" }).then(function (r) { ST.d = r.productos || []; ST.err = ""; ST.ts = Date.now(); try { localStorage.setItem("pg-local-stock", JSON.stringify(ST.d)); } catch (e) {} })
      .catch(function (e) { ST.err = errTxt(e); })
      .then(function () { ST.pidiendo = false; if (S.pest === "stock") MZ.refrescar(); });
  }
  /* Incidencias (Piero 12-dic): devuelto, error de preparación, reclamo, desperdicio, pedido incorrecto. Si hubo pérdida de producto, descuenta una sola merma. */
  var TIPOS_INC = [["devuelto", "Plato devuelto"], ["error", "Error de preparación"], ["reclamo", "Reclamo"], ["desperdicio", "Producto desperdiciado"], ["incorrecto", "Pedido incorrecto"]];
  function formIncidencia(lista) {
    var f = h("div", "lc-gform");
    function fila(t, el) { var l = h("label", "lc-gform__f"); l.appendChild(h("span", null, t)); l.appendChild(el); f.appendChild(l); return el; }
    var ti = fila("Tipo", h("select", "campo")); TIPOS_INC.forEach(function (x) { var o = h("option", null, x[1]); o.value = x[0]; ti.appendChild(o); });
    var pr = fila("Producto", h("input", "campo")); pr.maxLength = 80; pr.setAttribute("list", "lc-inc-prods");
    var dl = h("datalist"); dl.id = "lc-inc-prods"; (lista || []).forEach(function (p) { var o = h("option"); o.value = p.nombre + (p.tam ? " · " + p.tam : ""); dl.appendChild(o); }); f.appendChild(dl);
    var pe = fila("Pedido (n.º, opcional)", h("input", "campo")); pe.inputMode = "numeric"; pe.maxLength = 12;
    var ar = fila("Área", h("select", "campo")); ["", "Cocina", "Pizzas", "Bar", "Salón", "Reparto", "Tienda"].forEach(function (x) { var o = h("option", null, x || "—"); o.value = x; ar.appendChild(o); });
    var re = fila("Responsable", h("input", "campo")); re.maxLength = 60;
    var mo = fila("Motivo", h("input", "campo")); mo.maxLength = 200; mo.placeholder = "Qué pasó";
    var ca = fila("Cantidad", h("input", "campo")); ca.type = "number"; ca.min = "1"; ca.step = "1"; ca.value = "1";
    var co = fila("Costo (S/, opcional)", h("input", "campo")); co.type = "number"; co.min = "0"; co.step = "0.10"; co.inputMode = "decimal";
    var lm = h("label", "lc-gform__f"), mm = h("input"); mm.type = "checkbox"; mm.checked = true; lm.appendChild(mm); lm.appendChild(h("span", null, " Se perdió el producto (descontar del inventario)")); f.appendChild(lm);
    var err = h("p", "lc-nota rojo"); f.appendChild(err);
    var idem = "inc" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var ok = btn("Registrar", "btn prim", function () {
      if (mo.value.trim().length < 3) { err.textContent = "Escribe el motivo."; mo.focus(); return; }
      var txt = pr.value.trim(), p = (lista || []).find(function (x) { return (x.nombre + (x.tam ? " · " + x.tam : "")) === txt; });
      optimista({ mz: "l_incidencia", tipo: ti.value, producto: txt, producto_id: p ? p.id : "", tam: p ? (p.tam || "") : "", pedido: pe.value.trim(), area: ar.value, responsable: re.value.trim(),
        motivo: mo.value.trim(), cantidad: Number(ca.value) || 1, costo: co.value === "" ? "" : Number(co.value), merma: mm.checked, idem: idem },
        "Incidencia registrada", MZ.cerrarModal, function (r) {
          if (r.aviso) MZ.toast(r.aviso, "mal");
          if (r.merma) pedirStock(true);
        });
    });
    MZ.abrirModal("Registrar incidencia", [f], [btn("Cancelar", "btn", MZ.cerrarModal), ok]);
  }
  function verIncidencias() {
    var cuerpo = PG_SPINNER(h("div"));
    MZ.abrirModal("Incidencias de hoy", [cuerpo], [btn("Cerrar", "btn", MZ.cerrarModal)]);
    accion({ mz: "l_incidencias" }).then(function (r) {
      cuerpo.textContent = "";
      var items = r.items || [];
      MZ.operacionesVisibles().forEach(function (it) {
        if (it.o.mz === "l_incidencia" && !it.r) items = items.concat(it.o);
      });
      if (!items.length) { cuerpo.appendChild(h("p", "lc-vacio", "Sin incidencias hoy.")); return; }
      items.forEach(function (x) {
        var fi = h("div", "lc-gfila"); fi.appendChild(h("span", "lc-gfila__h", x.hora));
        var t = h("div", "lc-gfila__t"); t.appendChild(h("b", null, x.tipoTxt + (x.producto ? " · " + x.producto : ""))); t.appendChild(h("small", null, x.motivo + (x.area ? " · " + x.area : "") + (x.responsable ? " · " + x.responsable : "") + (x.pedido ? " · #" + x.pedido : "") + (x.merma ? " · descontado" : ""))); fi.appendChild(t);
        if (x.cantidad) fi.appendChild(h("b", "lc-gfila__m", "×" + x.cantidad)); cuerpo.appendChild(fi);
      });
    }).catch(function (e) { cuerpo.textContent = errTxt(e); });
  }
  /* ===== Stock (Piero 13-dic): carta sin cocina + tienda, solo lo que queda, por categoría, con foto, buscador y filtros.
     Editar cantidades pide la contraseña del administrador (l_stock_editar, sin cola: la clave nunca se guarda en el equipo). ===== */
  var TD = { d: null, ts: 0, pidiendo: false, err: "" };   // productos de tienda con su stock (l_tdatos)
  function pedirTDatos(forzar) {
    if (TD.pidiendo || !S.t || (!forzar && TD.ts && Date.now() - TD.ts < 60000)) return;
    TD.pidiendo = true;
    accion({ mz: "l_tdatos" }).then(function (r) { TD.d = r; TD.err = ""; }).catch(function (e) { TD.err = errTxt(e); })
      .then(function () { TD.pidiendo = false; TD.ts = Date.now(); if (S.pest === "stock" || S.pest === "cierre") MZ.refrescar(); });
  }
  var SK = { q: "", cat: "", filtro: "todos", edit: false, clave: "", hasta: 0, version: 0, guardando: {} };
  function nombreProd(id, def) { var it = MZ.PROD && MZ.PROD[id]; return (it && MZ.nombreEs(it)) || def || ""; }
  function fotoDe(id, foto) { var it = MZ.PROD && MZ.PROD[id]; return fotoUrl({ foto: foto || (it && it.foto) || "" }); }
  function tamTxt(t) { return t ? (MZ.tamEs ? MZ.tamEs(t) : t) : ""; }
  function cantTxt(n, unidad) {
    if (n == null) return "—";
    var v = Math.round(Number(n) * 100) / 100;
    return unidad === "kg" || unidad === "g" ? v + " " + unidad : String(v);
  }
  function stockUnificado() {
    var L = [], vistos = {};
    (ST.d || []).forEach(function (p) {
      var pid = String(p.productoId || p.id); vistos[pid] = 1;
      L.push({ origen: "local", id: String(p.id), productoId: pid, tam: p.tam || "", nombre: nombreProd(pid, p.nombre), cat: p.seccionNombre || p.seccion || "Otros",
        foto: fotoDe(pid, p.foto), stock: p.stock, minimo: p.minimo, unidad: "unid" });
    });
    ((TD.d && TD.d.productos) || []).forEach(function (p) {
      if (vistos[String(p.id)]) return;   // ya está como producto de la carta sin cocina
      var tams = p.tam && p.tam.length ? p.tam.map(function (t) { return t[0]; }) : [""];
      tams.forEach(function (t) {
        var st = p.stock && Object.prototype.hasOwnProperty.call(p.stock, t) ? Number(p.stock[t]) : null;
        L.push({ origen: "tienda", id: String(p.id) + (t ? "|" + t : ""), productoId: String(p.id), tam: t, nombre: nombreProd(p.id, p.nombre), cat: p.cat || "Tienda",
          foto: fotoDe(p.id, p.foto), stock: st, minimo: null, unidad: p.unidad || "unid" });
      });
    });
    L.forEach(function (p) { p.bajo = p.stock != null && (p.stock <= 0 || (p.minimo != null && p.stock < p.minimo)); p.agotado = p.stock != null && p.stock <= 0; });
    return L;
  }
  /* sin cola y sin guardar nada en el equipo: para acciones con la contraseña del administrador */
  function directo(o) {
    if (!MZ.API) return Promise.reject(new Error("Falta el enlace del sistema."));
    var ctrl = new AbortController(), lim = setTimeout(function () { ctrl.abort(); }, 30000);
    return fetch(MZ.API, { method: "POST", body: JSON.stringify(Object.assign({}, o, { t: S.t })), signal: ctrl.signal })
      .then(function (r) { return r.json(); }, function () { throw new Error("Sin conexión. Intenta de nuevo."); })
      .then(function (x) {
        clearTimeout(lim);
        if (!x || !x.ok) throw new Error((x && x.error) || "No se pudo completar la acción.");
        return x.r !== undefined ? x.r : x;
      }, function (e) { clearTimeout(lim); throw e; });
  }
  function salirEdicionStock() { SK.edit = false; SK.clave = ""; SK.hasta = 0; SK.version++; MZ.refrescar(); }
  function pedirClaveStock() {
    var f = h("div", "lc-gform"), l = h("label", "lc-gform__f"), cl = h("input", "campo"), err = h("p", "lc-nota rojo");
    err.setAttribute("role", "alert");
    cl.type = "password"; cl.autocomplete = "current-password"; cl.placeholder = "Contraseña del administrador";
    l.appendChild(h("span", null, "Contraseña del administrador")); l.appendChild(cl); f.appendChild(l); f.appendChild(err);
    var ok = btn("Editar cantidades", "btn prim", function () {
      if (!cl.value) { err.textContent = "Escribe la contraseña."; cl.focus(); return; }
      ok.disabled = true; err.textContent = "";
      var clave = cl.value;
      directo({ mz: "l_stock_editar", clave: clave, soloClave: true }).then(function () {
        cl.value = ""; SK.clave = clave; SK.edit = true; SK.hasta = Date.now() + 10 * 60000; SK.version++;
        MZ.cerrarModal(); MZ.refrescar(); MZ.toast("Edición de stock activa por 10 minutos", "ok");
      }).catch(function (e) { ok.disabled = false; cl.value = ""; err.textContent = errTxt(e); cl.focus(); });
    });
    cl.addEventListener("keydown", function (e) { if (e.key === "Enter") ok.click(); });
    MZ.abrirModal("Editar stock", [f], [btn("Cancelar", "btn", MZ.cerrarModal), ok]);
    setTimeout(function () { cl.focus(); }, 50);
  }
  function guardarStock(p, cant, min, b) {
    if (SK.edit && Date.now() > SK.hasta) { salirEdicionStock(); MZ.toast("La edición venció: vuelve a escribir la contraseña.", "mal"); return; }
    var n = Number(String(cant).replace(",", "."));
    var entero = p.origen === "local" || p.unidad === "unid" || !p.unidad;
    if (cant === "" || !isFinite(n) || n < 0 || (entero && Math.floor(n) !== n)) { MZ.toast(entero ? "Escribe unidades enteras." : "Escribe una cantidad válida.", "mal"); return; }
    var m = min === "" || min == null ? (p.minimo || 0) : Number(min);
    if (p.origen === "local" && (!isFinite(m) || m < 0 || Math.floor(m) !== m)) { MZ.toast("El mínimo debe ser un número entero.", "mal"); return; }
    SK.guardando[p.id] = true; if (b) { b.disabled = true; PG_SPINNER(b); }
    directo({ mz: "l_stock_editar", clave: SK.clave, items: [{ origen: p.origen, id: p.id, productoId: p.productoId, tam: p.tam, cantidad: n, minimo: m }] }).then(function (r) {
      var x = ((r && r.resultados) || [])[0] || {};
      if (!x.ok) throw new Error(x.error || "No se pudo guardar.");
      if (p.origen === "local") { var base = (ST.d || []).find(function (y) { return String(y.id) === p.id; }); if (base) { base.stock = x.stock; base.minimo = x.minimo; } }
      else { var t = ((TD.d && TD.d.productos) || []).find(function (y) { return String(y.id) === p.productoId; }); if (t) { t.stock = t.stock || {}; t.stock[p.tam] = n; } }
      SK.hasta = Date.now() + 10 * 60000;
      MZ.toast(p.nombre + (p.tam ? " " + tamTxt(p.tam) : "") + ": " + cantTxt(n, p.unidad), "ok");
    }).catch(function (e) {
      if (/contraseña/i.test(errTxt(e))) salirEdicionStock();
      MZ.toast(errTxt(e), "mal");
    }).then(function () { delete SK.guardando[p.id]; SK.version++; MZ.refrescar(); });
  }
  function tarjetaStock(p) {
    var c = h("article", "lc-sk__c" + (p.agotado ? " agot" : p.bajo ? " bajo" : "") + (p.stock == null ? " sinc" : ""));
    var fig = h("div", "lc-sk__img");
    if (p.foto) { var img = h("img"); img.src = p.foto; img.alt = ""; img.loading = "lazy"; img.decoding = "async"; img.addEventListener("error", function () { img.remove(); }); fig.appendChild(img); }
    c.appendChild(fig);
    var n = h("div", "lc-sk__n"); n.appendChild(h("b", null, p.nombre)); if (p.tam) n.appendChild(h("small", null, tamTxt(p.tam)));
    c.appendChild(n);
    var q = h("div", "lc-sk__q"); q.appendChild(h("b", null, cantTxt(p.stock, p.unidad)));
    q.appendChild(h("small", null, p.stock == null ? "sin conteo" : p.agotado ? "agotado" : p.bajo ? "poco stock" : "quedan"));
    c.appendChild(q);
    c.setAttribute("aria-label", p.nombre + (p.tam ? " " + tamTxt(p.tam) : "") + ": " + (p.stock == null ? "sin conteo" : cantTxt(p.stock, p.unidad)));
    if (SK.edit) {
      var ed = h("div", "lc-sk__ed"), i = h("input", "campo"); i.type = "number"; i.min = "0"; i.inputMode = p.unidad === "kg" ? "decimal" : "numeric";
      i.step = p.unidad === "kg" ? "0.01" : "1"; i.value = p.stock == null ? "" : p.stock; i.setAttribute("aria-label", "Cantidad real de " + p.nombre + (p.tam ? " " + tamTxt(p.tam) : ""));
      ed.appendChild(i);
      var mi = null;
      if (p.origen === "local") { mi = h("input", "campo lc-sk__min"); mi.type = "number"; mi.min = "0"; mi.step = "1"; mi.inputMode = "numeric"; mi.value = p.minimo == null ? "" : p.minimo; mi.placeholder = "Mín."; mi.title = "Mínimo (avisa poco stock)"; mi.setAttribute("aria-label", "Mínimo de " + p.nombre); ed.appendChild(mi); }
      var g = btn(SK.guardando[p.id] ? "" : "Guardar", "btn peq prim", function (ev) { guardarStock(p, i.value.trim(), mi ? mi.value.trim() : null, ev.currentTarget); });
      if (SK.guardando[p.id]) { g.disabled = true; PG_SPINNER(g); }
      i.addEventListener("keydown", function (ev) { if (ev.key === "Enter") g.click(); });
      ed.appendChild(g); c.appendChild(ed);
    }
    return c;
  }
  function vistaStock(w) {
    pedirStock(false); pedirTDatos(false);
    if (SK.edit && Date.now() > SK.hasta) { SK.edit = false; SK.clave = ""; }
    if (!ST.d && !TD.d) {
      if (ST.err && TD.err) { w.appendChild(h("p", "lc-vacio", ST.err)); w.appendChild(btn("Reintentar", "btn", function () { pedirStock(true); pedirTDatos(true); })); }
      else w.appendChild(PG_SPINNER(h("p", "vacio pg-espera-inicial")));
      return;
    }
    var lista = stockUnificado(), cats = [];
    lista.forEach(function (p) { if (cats.indexOf(p.cat) < 0) cats.push(p.cat); });
    if (SK.cat && cats.indexOf(SK.cat) < 0) SK.cat = "";
    var nBajo = lista.filter(function (p) { return p.bajo && !p.agotado; }).length, nAgot = lista.filter(function (p) { return p.agotado; }).length, nSin = lista.filter(function (p) { return p.stock == null; }).length;
    var barra = h("div", "lc-sk__barra");
    var bus = h("input", "campo lc-sk__bus"); bus.type = "search"; bus.placeholder = "Buscar producto"; bus.value = SK.q; bus.setAttribute("aria-label", "Buscar producto");
    bus.addEventListener("input", function () { SK.q = bus.value; pintarLista(); });
    var sel = h("select", "campo lc-sk__cat"); sel.setAttribute("aria-label", "Categoría");
    [["", "Todas las categorías"]].concat(cats.map(function (c) { return [c, c]; })).forEach(function (x) { var o = h("option", null, x[1]); o.value = x[0]; sel.appendChild(o); });
    sel.value = SK.cat; sel.addEventListener("change", function () { SK.cat = sel.value; pintarLista(); });
    var chips = h("div", "lc-cli__chips");
    [["todos", "Todos · " + lista.length], ["bajo", "Poco stock · " + nBajo], ["agotado", "Agotados · " + nAgot], ["sin", "Sin conteo · " + nSin]].forEach(function (x) {
      var b = btn(x[1], "lc-chipf" + (SK.filtro === x[0] ? " on" : "") + (x[0] !== "todos" && x[0] !== "sin" && (x[0] === "bajo" ? nBajo : nAgot) ? " alerta" : ""), function () {
        SK.filtro = x[0]; Array.prototype.forEach.call(chips.children, function (y) { y.classList.toggle("on", y === b); y.setAttribute("aria-pressed", String(y === b)); }); pintarLista();
      });
      b.setAttribute("aria-pressed", String(SK.filtro === x[0])); chips.appendChild(b);
    });
    barra.appendChild(bus); barra.appendChild(sel); barra.appendChild(chips);
    var acc = h("div", "lc-gtop");
    if (SK.edit) { acc.appendChild(h("span", "lc-sk__modo", "Editando cantidades")); acc.appendChild(btn("Terminar edición", "btn prim", salirEdicionStock)); }
    else acc.appendChild(btn("Editar cantidades", "btn prim", pedirClaveStock));
    acc.appendChild(btn("Registrar incidencia", "btn", function () { formIncidencia(ST.d || []); }));
    acc.appendChild(btn("Incidencias de hoy", "btn", verIncidencias));
    w.appendChild(acc); w.appendChild(barra);
    if (TD.err && !TD.d) w.appendChild(h("p", "lc-nota rojo", "No se pudo cargar el stock de tienda: " + TD.err));
    var cont = h("div", "lc-sk"); cont.setAttribute("aria-live", "polite"); w.appendChild(cont);
    function pintarLista() {
      cont.textContent = "";
      var q = MZ.norm ? MZ.norm(SK.q) : String(SK.q).toLowerCase();
      var l = lista.filter(function (p) {
        if (SK.cat && p.cat !== SK.cat) return false;
        if (SK.filtro === "bajo" && !(p.bajo && !p.agotado)) return false;
        if (SK.filtro === "agotado" && !p.agotado) return false;
        if (SK.filtro === "sin" && p.stock != null) return false;
        if (!q) return true;
        var t = p.nombre + " " + tamTxt(p.tam) + " " + p.cat; return (MZ.norm ? MZ.norm(t) : t.toLowerCase()).indexOf(q) >= 0;
      });
      if (!l.length) { cont.appendChild(h("p", "lc-vacio", lista.length ? "Ningún producto con este filtro." : "Sin productos con stock.")); return; }
      var porCat = {}; l.forEach(function (p) { (porCat[p.cat] = porCat[p.cat] || []).push(p); });
      cats.filter(function (c) { return porCat[c]; }).forEach(function (c) {
        var sec = h("section", "lc-sk__sec"), ti = h("h3", "lc-sk__cab"); ti.appendChild(document.createTextNode(c)); ti.appendChild(h("span", "lc-n", String(porCat[c].length)));
        sec.appendChild(ti);
        var g = h("div", "lc-sk__grid");
        porCat[c].sort(function (a, b) { return (b.agotado ? 2 : b.bajo ? 1 : 0) - (a.agotado ? 2 : a.bajo ? 1 : 0) || a.nombre.localeCompare(b.nombre, "es") || String(a.tam).localeCompare(String(b.tam), "es"); })
          .forEach(function (p) { g.appendChild(tarjetaStock(p)); });
        sec.appendChild(g); cont.appendChild(sec);
      });
    }
    pintarLista();
  }

  /* =========================== GASTOS (Piero 6-dic) ===========================
     Gastos pagados con el efectivo de la caja: descuentan del efectivo esperado y entran al cierre. */
  function pedirGastos(forzar) {
    if (GA.pidiendo || (!forzar && GA.d && Date.now() - GA.ts < 30000)) return;
    GA.pidiendo = true;
    accion({ mz: "l_gastos" }).then(function (r) { GA.d = r; GA.err = ""; GA.ts = Date.now(); })
      .catch(function (e) { GA.err = errTxt(e); })
      .then(function () { GA.pidiendo = false; if (S.pest === "gastos") MZ.pintar(); });
  }
  function formGasto(g) {
    var d = GA.d || {}, cats = d.categorias || {}, f = h("div", "lc-gform");
    function fila(t, el) { var l = h("label", "lc-gform__f"); l.appendChild(h("span", null, t)); l.appendChild(el); f.appendChild(l); return el; }
    var mo = fila("Importe (S/)", h("input", "campo")); mo.type = "number"; mo.inputMode = "decimal"; mo.min = "0"; mo.step = "0.10"; mo.value = g ? g.monto : "";
    var co = fila("Concepto", h("input", "campo")); co.maxLength = 120; co.value = g ? g.concepto : ""; co.placeholder = "Ej. hielo, gas, movilidad";
    var ca = fila("Categoría", h("select", "campo"));
    Object.keys(cats).forEach(function (k) { var o = h("option", null, cats[k]); o.value = k; if (g ? g.categoria === k : k === "gasto_menor") o.selected = true; ca.appendChild(o); });
    var err = h("p", "lc-nota rojo"); f.appendChild(err);
    var sol = "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    var ok = btn(g ? "Guardar cambios" : "Registrar gasto", "btn prim", function () {
      var m = Number(String(mo.value).replace(",", "."));
      if (!(m > 0)) { err.textContent = "Escribe el importe."; mo.focus(); return; }
      if (!co.value.trim()) { err.textContent = "Escribe el concepto."; co.focus(); return; }
      optimista({ mz: "l_gasto_guardar", id: g ? g.id : "", solicitudId: sol, monto: m, concepto: co.value.trim(), categoria: ca.value },
        g ? "Gasto actualizado" : "Gasto registrado", MZ.cerrarModal, function () { pedirGastos(true); CI.d = null; });
    });
    MZ.abrirModal(g ? "Editar gasto" : "Nuevo gasto", [f], [btn("Cancelar", "btn", MZ.cerrarModal), ok]);
    setTimeout(function () { mo.focus(); }, 50);
  }
  function anularGasto(g) {
    var mot = h("input", "campo"); mot.placeholder = "Motivo"; mot.maxLength = 120;
    var ok = btn("Anular gasto", "btn prim", function () {
      if (!mot.value.trim()) { mot.focus(); return; }
      optimista({ mz: "l_gasto_anular", id: g.id, motivo: mot.value.trim() }, "Gasto anulado", MZ.cerrarModal, function () { pedirGastos(true); CI.d = null; });
    });
    MZ.abrirModal("Anular " + soles(g.monto) + " · " + g.concepto, [mot], [btn("Cancelar", "btn", MZ.cerrarModal), ok]);
  }
  /* Todos los gastos del día (caja chica y grande, compras, administración): pide solo la contraseña del administrador; no cambia de panel ni abre sesión. */
  function gastosTodos() {
    var f = h("div", "lc-gform"), l = h("label", "lc-gform__f"), cl = h("input", "campo"), err = h("p", "lc-nota rojo"), res = h("div");
    cl.type = "password"; cl.autocomplete = "current-password"; cl.placeholder = "Contraseña del administrador";
    l.appendChild(h("span", null, "Contraseña del administrador")); l.appendChild(cl); f.appendChild(l); f.appendChild(err); f.appendChild(res);
    var ok = btn("Ver gastos", "btn prim", function () {
      if (!cl.value) { err.textContent = "Escribe la contraseña."; cl.focus(); return; }
      ok.disabled = true; err.textContent = "";
      accion({ mz: "l_gastos_todos", clave: cl.value, dia: GA.d && GA.d.dia || "" }).then(function (r) {
        cl.value = ""; ok.disabled = false; l.style.display = "none"; ok.style.display = "none"; res.textContent = "";
        var k = h("div", "lc-ci__top"), x = h("div", "lc-ci__k"); x.appendChild(h("span", null, "Total del día")); x.appendChild(h("b", null, soles(r.total))); x.appendChild(h("small", null, r.items.length + (r.items.length === 1 ? " gasto" : " gastos"))); k.appendChild(x); res.appendChild(k);
        if (!r.items.length) res.appendChild(h("p", "lc-vacio", "Sin gastos este día."));
        r.items.forEach(function (g) {
          var fi = h("div", "lc-gfila"); fi.appendChild(h("span", "lc-gfila__h", g.hora || ""));
          var t = h("div", "lc-gfila__t"); t.appendChild(h("b", null, g.concepto || "Gasto")); t.appendChild(h("small", null, g.origen + " · " + (g.categoria || "") + (g.quien ? " · " + g.quien : ""))); fi.appendChild(t);
          fi.appendChild(h("b", "lc-gfila__m", soles(g.monto))); res.appendChild(fi);
        });
      }).catch(function (e) { ok.disabled = false; cl.value = ""; err.textContent = errTxt(e); cl.focus(); });
    });
    cl.addEventListener("keydown", function (e) { if (e.key === "Enter") ok.click(); });
    MZ.abrirModal("Todos los gastos del día", [f], [btn("Cerrar", "btn", MZ.cerrarModal), ok]);
    setTimeout(function () { cl.focus(); }, 50);
  }
  function vistaReservas(w) {
    var reservas = window.PG_LOCAL_RESERVAS;
    if (reservas) reservas.pintar(w, { accion: accion, MZ: MZ, h: h, btn: btn, soles: soles, errTxt: errTxt });
    else w.appendChild(h("p", "vacio", "No se pudo cargar Reservas. Vuelve a abrir el panel."));
  }
  function vistaGastos(w) {
    pedirGastos(false);
    var d = GA.d;
    if (d) {
      var items = (d.items || []).slice(), delta = 0;
      MZ.operacionesVisibles().forEach(function (it) {
        var o = it.o;
        if (!/^l_gasto_(guardar|anular)$/.test(o.mz)) return;
        var idNuevo = it.r && it.r.id;
        if (idNuevo && items.some(function (g) { return g.id === idNuevo; })) return;
        var i = items.findIndex(function (g) { return g.id === o.id; }), anterior = i >= 0 && items[i];
        if (o.mz === "l_gasto_anular") {
          if (anterior && !anterior.anulado) { delta -= anterior.monto; items[i] = Object.assign({}, anterior, { anulado: true }); }
        } else {
          var nuevo = { id: o.cid, monto: o.monto, categoria: o.categoria, concepto: o.concepto, editable: false, quien: "Por sincronizar" };
          delta += o.monto - (anterior && !anterior.anulado ? anterior.monto : 0);
          if (anterior) items[i] = Object.assign({}, anterior, nuevo);
          else items.unshift(nuevo);
        }
      });
      d = Object.assign({}, d, { items: items, saldo: d.saldo == null ? d.saldo : d.saldo - delta, total: d.total == null ? d.total : d.total + delta });
    }
    var top = h("div", "lc-gtop");
    top.appendChild(btn("Nuevo gasto", "btn prim", function () { if (!GA.d) { MZ.toast(PG_SPINNER(), "ok"); return; } formGasto(null); }));
    top.appendChild(btn("Todos los gastos del día", "btn", gastosTodos));
    w.appendChild(top);
    if (!d) { w.appendChild(GA.err ? h("p", "lc-vacio", GA.err) : PG_SPINNER(h("p", "lc-vacio"))); if (GA.err) w.appendChild(btn("Reintentar", "btn", function () { pedirGastos(true); })); return; }
    var k = h("div", "lc-ci__top");
    function kp(t, v, s) { var x = h("div", "lc-ci__k"); x.appendChild(h("span", null, t)); x.appendChild(h("b", null, v)); if (s) x.appendChild(h("small", null, s)); k.appendChild(x); }
    var vig = (d.items || []).filter(function (g) { return !g.anulado; });
    kp("Gastos de hoy", soles(d.total != null ? d.total : vig.reduce(function (a, g) { return a + g.monto; }, 0)), vig.length + (vig.length === 1 ? " gasto" : " gastos"));
    if (d.saldo != null) kp("Efectivo en caja", soles(d.saldo), "después de los gastos");
    w.appendChild(k);
    var c = h("section", "lc-card");
    if (!(d.items || []).length) c.appendChild(h("p", "lc-vacio", "Sin gastos registrados hoy."));
    (d.items || []).forEach(function (g) {
      var f = h("div", "lc-gfila" + (g.anulado ? " anulado" : ""));
      f.appendChild(h("span", "lc-gfila__h", g.hora || ""));
      var t = h("div", "lc-gfila__t"); t.appendChild(h("b", null, g.concepto || "Gasto")); t.appendChild(h("small", null, (g.etiquetaCategoria || g.categoria || "") + (g.quien ? " · " + g.quien : "") + (g.anulado ? " · anulado" : ""))); f.appendChild(t);
      f.appendChild(h("b", "lc-gfila__m", soles(g.monto)));
      if (!g.anulado && g.editable !== false) {
        f.appendChild(btn("Editar", "lc-a", function () { formGasto(g); }));
        f.appendChild(btn("Anular", "lc-a mal", function () { anularGasto(g); }));
      }
      c.appendChild(f);
    });
    w.appendChild(c);
  }

  /* en el formulario de delivery / para llevar: al escribir el celular, ofrece los datos del cliente conocido */
  function ayudaCliente(f) {
    var caja2 = h("div", "lc-sug"); f.cel.parentNode.appendChild(caja2);
    var t2 = null;
    f.cel.addEventListener("input", function () {
      clearTimeout(t2); caja2.textContent = "";
      var d = f.cel.value.replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, ""); if (d.length !== 9) return;
      t2 = setTimeout(function () {
        llamar({ mz: "l_clientes", q: d }).then(function (r) {
          var c = r && r.ok && r.clientes.filter(function (x) { return x.tel === d; })[0]; if (!c) return;
          caja2.textContent = "";
          var b = btn("", "lc-sug__b", function () {
            if (!f.nom.value.trim()) f.nom.value = c.nombre || "";
            if (f.del && f.dir && !f.dir.value.trim()) { f.dir.value = c.dir || ""; f.ref.value = c.ref || ""; if (c.lat != null) f.ubi.value = c.lat + ", " + c.lng; }
            f.recalc(); caja2.textContent = ""; MZ.toast("Datos de " + (c.nombre || "cliente") + " cargados", "ok");
          });
          b.appendChild(h("b", null, "↺ Usar datos de " + (c.nombre || "este cliente"))); if (c.dir) b.appendChild(h("small", null, c.dir));
          caja2.appendChild(b);
        }).catch(function () {});
      }, 250);
    });
  }

  /* =========================== 13-dic (Piero): tarjetas, créditos en Cobros, clientes en el comprobante, reservas =========================== */
  /* «Por cobrar» (créditos) como sección plegable dentro de Cobros; si no hay créditos no ocupa espacio */
  function seccionCreditos(w) {
    pedirCreditos(false);
    var lista = CR.lista || [], tot = lista.reduce(function (n, c) { return n + (Number(c.monto) || 0); }, 0);
    if (!CR.lista && !CR.err) return;
    if (CR.lista && !lista.length && !CR.err) return;
    var d = h("details", "lc-plegable lc-cb__cred"); d.open = AB.cobCred !== false;
    d.addEventListener("toggle", function () { AB.cobCred = d.open; guardarAb(); });
    var sm = h("summary"); sm.appendChild(h("span", null, "Por cobrar (créditos)" + (CR.lista ? " · " + lista.length + " · " + soles(tot) : ""))); d.appendChild(sm);
    vistaCreditos(d, false);
    w.appendChild(d);
  }

  /* Propinas por devolver y deliverys por pagar (l_liquidaciones; imprimir: l_liq_imprimir, un ticket por persona) */
  var LQ = { d: null, ts: 0, pidiendo: false, err: "", alCargar: null };
  function pedirLiq(forzar) {
    if (LQ.pidiendo || !S.t || (!forzar && LQ.ts && Date.now() - LQ.ts < 60000)) return;
    LQ.pidiendo = true;
    accion({ mz: "l_liquidaciones", fresco: !!forzar }).then(function (r) { LQ.d = r; LQ.err = ""; }).catch(function (e) { LQ.err = errTxt(e); })
      .then(function () { LQ.pidiendo = false; LQ.ts = Date.now(); if (LQ.alCargar) LQ.alCargar(); if (S.pest === "todos") MZ.refrescar(); });
  }
  var LIQ_TXT = {
    propinas: { tit: "Propinas por devolver", de: "por mozo", uno: "propina", varios: "propinas", vacio: "No hay propinas electrónicas por devolver hoy.",
      nota: "Propinas pagadas con Yape, Plin, tarjeta o transferencia que aún no se entregan (mismo cálculo que Administración > Propinas).", cols: ["Hora", "Mesa", "Pedido", "Pago", "Propina"] },
    deliverys: { tit: "Deliverys por pagar", de: "por repartidor", uno: "delivery", varios: "deliverys", vacio: "No hay deliverys por pagar.",
      nota: "Deliverys entregados aún sin pagar al repartidor, con su tarifa (mismo cálculo que Administración > Pagos a repartidores).", cols: ["Hora", "Pedido", "Cliente", "Zona", "Monto"] }
  };
  function cardsLiq() {
    pedirLiq(false);
    var f = h("div", "lc-liqs");
    ["propinas", "deliverys"].forEach(function (k) {
      var g = LQ.d && LQ.d[k], tx = LIQ_TXT[k], b = btn("", "lc-card lc-liqc" + (g && g.personas.length ? " hay" : ""), function () { verLiq(k); });
      b.appendChild(h("span", "lc-liqc__t", tx.tit));
      b.appendChild(h("b", "lc-liqc__v", g ? monto(g.total) : LQ.err ? "—" : "…"));
      b.appendChild(h("span", "lc-liqc__s", g ? (g.personas.length ? g.personas.length + (g.personas.length === 1 ? " persona" : " personas") + " · ver detalle" : "Nada pendiente") : LQ.err ? "Sin datos · toca para reintentar" : "Cargando"));
      f.appendChild(b);
    });
    return f;
  }
  function monto(v) { return v == null ? "Sin tarifa" : soles(v); }
  function iniciales(n) { return String(n || "?").trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0); }).join("").toUpperCase() || "?"; }
  function imprimirLiq(tipo, persona, b) {
    if (b) { b.disabled = true; setTimeout(function () { b.disabled = false; }, 4000); }
    optimista({ mz: "l_liq_imprimir", tipo: tipo, persona: persona || "" }, persona ? "Ticket en cola de impresión" : "Tickets en cola de impresión", null,
      function (r) { if (r && r.viva === false) MZ.toast("En cola: sale cuando la impresora del local esté conectada", "ok"); });
  }
  function verLiq(tipo) {
    var tx = LIQ_TXT[tipo], cuerpo = h("div", "lc-liq"), todo = btn("Imprimir todo", "btn prim", function (ev) { imprimirLiq(tipo, "", ev.currentTarget); });
    function pintarL() {
      cuerpo.textContent = "";
      var g = LQ.d && LQ.d[tipo];
      todo.disabled = !(g && g.personas.length);
      if (!g) { cuerpo.appendChild(LQ.err ? h("p", "err", LQ.err) : PG_SPINNER(h("p", "lc-vacio"))); return; }
      var res = h("div", "lc-liq__res"); res.appendChild(h("span", null, tx.tit + " · " + tx.de)); res.appendChild(h("b", null, monto(g.total))); cuerpo.appendChild(res);
      if (!g.personas.length) { cuerpo.appendChild(h("p", "lc-vacio", tx.vacio)); return; }
      g.personas.forEach(function (p) {
        var sec = h("section", "lc-liq__p"), cab = h("div", "lc-liq__cab");
        cab.appendChild(h("span", "lc-clif__av", iniciales(p.nombre)));
        var nm = h("div", "lc-liq__nom"); nm.appendChild(h("b", null, p.nombre)); nm.appendChild(h("small", null, p.items.length + " " + (p.items.length === 1 ? tx.uno : tx.varios))); cab.appendChild(nm);
        cab.appendChild(h("b", "lc-liq__tot", monto(p.total)));
        sec.appendChild(cab);
        var tb = h("table", "lc-tabla lc-liq__t"), th = h("tr"), thead = h("thead"), tbody = h("tbody");
        tx.cols.forEach(function (t, i) { var c = h("th", i === tx.cols.length - 1 ? "num" : null, t); c.scope = "col"; th.appendChild(c); });
        thead.appendChild(th); tb.appendChild(thead);
        p.items.forEach(function (x) {
          var tr = h("tr");
          (tipo === "propinas" ? [x.hora, x.mesa ? (/^\d+$/.test(x.mesa) ? "Mesa " + x.mesa : x.mesa) : "—", x.pedidos ? "#" + x.pedidos : "—", x.metodo]
            : [x.hora, "#" + x.nd, x.cliente || "—", x.zona || "—"]).forEach(function (v) { tr.appendChild(h("td", null, v || "")); });
          tr.appendChild(h("td", "num", monto(x.monto))); tbody.appendChild(tr);
        });
        tb.appendChild(tbody); sec.appendChild(tb);
        sec.appendChild(btn("Imprimir de esta persona", "btn peq lc-b", function (ev) { imprimirLiq(tipo, p.id, ev.currentTarget); }));
        cuerpo.appendChild(sec);
      });
      cuerpo.appendChild(h("p", "lc-nota", tx.nota + " Al imprimir todo, sale un ticket por persona."));
    }
    LQ.alCargar = function () { if (cuerpo.isConnected) pintarL(); else LQ.alCargar = null; };
    pintarL(); pedirLiq(true);
    MZ.abrirModal(tx.tit, [cuerpo], [btn("Cerrar", "btn", MZ.cerrarModal), todo]);
  }

  /* elegir un cliente ya registrado al emitir boleta (con DNI) o factura (con RUC), con buscador (lectura l_clientes) */
  function cargarClientesDoc(fn) {
    if (CLI.todos && Date.now() - (CLI.tsTodos || 0) < 120000) { fn(); return; }
    if (CLI.cargandoTodos) { CLI.esperando = (CLI.esperando || []).concat(fn); return; }
    CLI.cargandoTodos = true;
    llamar({ mz: "l_clientes", q: "", todos: true }).then(function (r) { if (r && r.ok) { CLI.todos = r.clientes || []; CLI.tsTodos = Date.now(); } })
      .catch(function () { if (!CLI.todos) CLI.error = "Sin conexión: no se pudieron cargar los clientes."; })
      .then(function () { CLI.cargandoTodos = false; var es = CLI.esperando || []; CLI.esperando = []; fn(); es.forEach(function (f) { f(); }); });
  }
  function selectorCliente(tipoDe, alElegir) {
    var d = h("details", "lc-selcli"), sm = h("summary", null, "Elegir un cliente registrado"), cont = h("div", "lc-selcli__c");
    var q = h("input", "campo"); q.type = "search"; q.placeholder = "Buscar por nombre, DNI o RUC"; q.setAttribute("aria-label", "Buscar cliente registrado");
    var res = h("div", "lc-selcli__res"); res.setAttribute("aria-live", "polite");
    cont.appendChild(q); cont.appendChild(res); d.appendChild(sm); d.appendChild(cont);
    function pintarR() {
      res.textContent = "";
      var fac = tipoDe() === "Factura", largo = fac ? 11 : 8;
      sm.textContent = fac ? "Elegir un cliente registrado con RUC" : "Elegir un cliente registrado con DNI";
      if (!CLI.todos) { res.appendChild(CLI.error ? h("p", "err", CLI.error) : PG_SPINNER(h("p", "lc-vacio"))); return; }
      var t = (MZ.norm ? MZ.norm(q.value) : q.value.toLowerCase()).trim();
      var l = CLI.todos.filter(function (c) {
        var dc = String(c.doc || "").replace(/\D/g, ""); if (dc.length !== largo) return false;
        if (!t) return true;
        var txt = [c.nombre, c.razon, dc, c.tel].join(" "); return (MZ.norm ? MZ.norm(txt) : txt.toLowerCase()).indexOf(t) >= 0;
      });
      if (!l.length) { res.appendChild(h("p", "lc-vacio", t ? "Ningún cliente con «" + q.value.trim() + "»." : fac ? "No hay clientes con RUC registrados." : "No hay clientes con DNI registrados.")); return; }
      l.slice(0, 40).forEach(function (c) {
        var b = btn("", "lc-selcli__b", function () { alElegir(c); d.open = false; });
        b.appendChild(h("b", null, c.razon || c.nombre || "Sin nombre"));
        b.appendChild(h("small", null, (fac ? "RUC " : "DNI ") + c.doc + (c.razon && c.nombre && c.razon !== c.nombre ? " · " + c.nombre : "") + (c.tel ? " · " + c.tel : "")));
        res.appendChild(b);
      });
      if (l.length > 40) res.appendChild(h("p", "lc-nota", "Escribe para filtrar (" + l.length + " clientes)."));
    }
    q.addEventListener("input", pintarR);
    q.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); var b0 = res.querySelector("button"); if (b0) b0.click(); } });
    d.addEventListener("toggle", function () {
      if (!d.open) return;
      CLI.error = ""; pintarR();
      cargarClientesDoc(function () { if (d.isConnected && d.open) pintarR(); });
      setTimeout(function () { q.focus(); }, 0);
    });
    d.refrescar = function () { if (d.open) pintarR(); else sm.textContent = tipoDe() === "Factura" ? "Elegir un cliente registrado con RUC" : "Elegir un cliente registrado con DNI"; };
    d.refrescar();
    return d;
  }

  /* Reservas: la pestaña solo aparece si hay reservas de hoy o de mañana (se revisa cada 5 minutos) */
  var RV = { n: 0, ts: 0, pidiendo: false };
  function pedirResumenReservas(forzar) {
    if (RV.pidiendo || !S || !S.t || !S.recibido || (!forzar && Date.now() - RV.ts < 300000)) return;
    RV.pidiendo = true; RV.ts = Date.now();
    var hoy = diaOp(), man = new Date(Date.parse(hoy + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);
    Promise.all([hoy, man].map(function (f) {
      return accion({ mz: "l_reservas", fecha: f }).then(function (r) { return (r && r.reservas) || []; }).catch(function () { return null; });
    })).then(function (ls) {
      if (ls[0] === null && ls[1] === null) return;   // sin conexión: se mantiene lo último
      var n = [].concat(ls[0] || [], ls[1] || []).filter(function (r) { return !/cancel|anul|caduc|venc|no asisti|rechaz|expir/i.test(String(r.estado || "")); }).length;
      if (n !== RV.n) { RV.n = n; MZ.refrescar(); }
    }).then(function () { RV.pidiendo = false; });
  }

  /* =========================== ATAJOS DE TECLADO =========================== */
  document.addEventListener("keydown", function (e) {
    if (!MZ) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var ae = document.activeElement, escribiendo = ae && (/INPUT|TEXTAREA|SELECT/.test(ae.tagName) || ae.isContentEditable);
    if (e.key === "Escape") { if (MZ.capa.classList.contains("on")) { MZ.cerrarModal(); e.preventDefault(); } else if (escribiendo) ae.blur(); return; }
    if (escribiendo || MZ.capa.classList.contains("on")) return;
    if (e.key === "/") {
      e.preventDefault();
      var b = document.querySelector(".top__bus") || document.getElementById("lc-bus-cli") || document.querySelector(".cj-bus input");
      if (b) { b.focus(); b.select(); }
      return;
    }
    if (e.key === "n" || e.key === "N") { e.preventDefault(); menuNuevo(); return; }
    var vis = tabsVisibles();
    if (/^[1-9]$/.test(e.key) && S.vista !== "carta" && vis[+e.key - 1]) { e.preventDefault(); irTab(vis[+e.key - 1][0]); }
  });

  window.PG_LOCAL = {
    camposCredito: camposCredito,
    refrescarCreditos: function () { pedirCreditos(true); },
    /* 13-dic: buscador de clientes registrados para el cobro con boleta/factura (mozo.js puede usarlo en el panel local):
       PG_LOCAL.selectorCliente(() => "Boleta"|"Factura", cliente => { doc, razon, nombre, dir_fiscal, correo, tel }) → <details>; .refrescar() al cambiar el tipo */
    selectorCliente: function (tipoDe, alElegir) { return MZ ? selectorCliente(tipoDe, alElegir) : null; },
    /* Administración abre el local embebido en una pestaña concreta (Salón, Tienda…) */
    ir: function (t) { if (MZ && tabValida(t)) { MZ.cerrarModal(); irTab(t, true); } },
    iniciar: function (nucleo) {
      MZ = nucleo; S = MZ.S; h = MZ.h; btn = MZ.btn; soles = MZ.soles;
      vistos = MZ_leerVistos();
      // un botón con 4.º argumento = texto de ayuda (accesible)
      var btn0 = btn; btn = function (t, c, fn, tip) { var b = btn0(t, c, fn); if (tip) btnIc(b, tip); return b; };
      AB = MZ.leer(K.abiertos, {}) || {};
      var copia = MZ.embebido ? null : MZ.leer(K.tablero, null);
      if (copia && copia.formato === 1 && copia.dia === diaOp()) {
        T = { v: copia.v, recibido: copia.ts, comp: copia.comp };
      }
      S.filtro = "todas";
      document.documentElement.classList.add("local");
      pedirTablero(true);
      setInterval(function () { if (!document.hidden) { pedirTablero(false); if (S.pest === "todos" || S.pest === "cobros") pedirCreditos(false); if (S.pest === "todos") pedirLiq(false); } }, 30000);
      return { pintar: pintar, despues: despues, firma: firma, top: top, alSondear: alSondear, tabValida: tabValida, ayudaCliente: ayudaCliente, tocarMesa: tocarMesaLocal };
    }
  };
})();
