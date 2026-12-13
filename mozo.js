/* Pasta Gallo · panel del mozo (https://pastagallo.pages.dev/<código secreto de 12 letras>)
   - El enlace se vincula a UN equipo (llave guardada en este navegador).
   - Mesas en vivo con estado automático: libre · sentada · en cocina · listo para servir · servida (comiendo) ·
     llama · pide la cuenta. Cada mesa muestra qué mozo la atiende (las asignadas son sugerencia, no bloqueo).
   - "Por servir": lo que falta llevar a cada mesa; se marca plato por plato (o "todo entregado").
   - Tomar pedido → se registra como pedido de mesa y se imprime solo en la PC del local.
   - Cobrar mesa con uno o varios métodos y la propina de cada uno; pagos parciales (queda saldo) y dividir la cuenta por ítems, partes iguales o personas.
   - Juntar mesas (una sola cuenta) y separarlas, cambiar un pedido de mesa, pedidos para llevar/barra sin mesa, editar un pedido ya enviado.
   - Pedido rápido por texto o voz (busqueda.js, mismo módulo de la carta) con revisión antes de agregar.
   La carta (productos, precios, fotos, disponibilidad) sale de menu-data.js, la misma de la web. */
(function () {
  "use strict";
  var embed = window.PG_EQUIPO_EMBED || null;
  var tokenEmbed = embed ? embed.token : "", mozoEmbed = embed ? embed.mozo : null;
  var memoria = Object.create(null), errorEmbed = "";
  if (embed) {
    delete window.PG_EQUIPO_EMBED;
    delete embed.token;
    delete embed.mozo;
  }
  var C = window.CARTA || {}, API = (C.pedidos || {}).api || "", GRUPOS = C.opciones || {};
  var app = document.getElementById("app");
  var K = { t: "pg-mozo-t", mozo: "pg-mozo", carros: "pg-mozo-carros", fotos: "pg-mozo-fotos", ultimo: "pg-mozo-ultimo", alertas: "pg-mozo-alertas", vistaM: "pg-mozo-vistam", filtro: "pg-mozo-filtro", mapa: "pg-mozo-mapa", div: "pg-mozo-div",
    pest: "pg-mozo-pest", mapaDel: "pg-mozo-mapadel", carrosDia: "pg-mozo-carros-dia", filtroT: "pg-mozo-filtrot" };

  /* ---------- utilidades ---------- */
  function h(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function btn(txt, cls, fn) { var b = h("button", cls, txt); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
  function soles(n) { return "S/ " + Number(n || 0).toFixed(2); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function leer(k, d) { try { var v = JSON.parse((embed ? memoria["adm:" + k] : localStorage.getItem(k)) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function escribir(k, v) {
    if (embed) memoria["adm:" + k] = v;
    else localStorage.setItem(k, v);
  }
  function guardar(k, v) { try { escribir(k, JSON.stringify(v)); } catch (e) {} }
  function errorSesion(mensaje) { var e = new Error(mensaje); e.ses = true; return e; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function uid() { return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  var tT;
  function toast(t, tipo) {
    var x = document.querySelector(".toast") || document.body.appendChild(h("div", "toast"));
    if (typeof t === "string") x.textContent = t; else x.replaceChildren(t);
    x.className = "toast on" + (tipo ? " " + tipo : "");
    clearTimeout(tT); tT = setTimeout(function () { x.className = "toast"; }, tipo === "mal" ? 6000 : 2600);
  }
  function api1(o, signal) {
    if (errorEmbed) return Promise.reject(errorSesion(errorEmbed));
    if (!API) return Promise.reject(new Error("Falta el enlace del sistema (api) en la carta publicada."));
    return fetch(API, { method: "POST", body: JSON.stringify(o), signal: signal }).then(function (r) { return r.json(); }, function (e) { e.red = true; throw e; })
      .catch(function (e) { if (!e.ses) e.red = true; throw e; })   // sin señal o respuesta rota de Google: se puede reintentar
      .then(function (r) {
        if (errorEmbed) throw errorSesion(errorEmbed);
        if (r && r.sesion === false) { if (o.t === S.t) salir(r.error); throw errorSesion(r.error); }
        return r;
      });
  }
  /* ---------- acciones en segundo plano sin duplicados (Piero 4-dic) ----------
     Toda acción que cambia algo lleva una clave única (idem). Se guarda en el equipo (cola) y se reintenta sola con la MISMA clave
     hasta que el servidor responde o se alcanza el límite de la cola. El servidor ignora la clave repetida y devuelve
     la primera respuesta: nunca se registra dos veces. Las lecturas (estado, cuenta, búsquedas…) van directo. */
  var K_COLA = "pg-cola1", enVuelo = {}, esperaCola = {}, confirmadas = [], erroresMostrados = new Set(), alReintentar = {};
  var EDAD_COLA = 20 * 60000, INTENTOS_COLA = 12, relojCola;
  // Debe quedar dentro de la retención de RecibosEquipo (2 días), con margen para el envío.
  var EDAD_REINTENTO_MANUAL = 2 * 86400000 - EDAD_COLA;
  var LECT = { l_stock_listar: 1, estado: 1, cuenta: 1, resumen: 1, cbuscar: 1, tiendaclientes: 1, tiendasalidas: 1, nombres: 1, vincular: 1, pedidoeditar: 1, l_cbuscar: 1, l_clientes: 1, l_cuentas: 1,
    l_insumos: 1, l_tablero: 1, l_tventas: 1, l_cola: 1, l_imppend: 1, l_captura: 1, l_doc: 1, l_cierre: 1, l_mov_detalle: 1, l_cpe_pendientes: 1, cpe_lista: 1, cpe_previa: 1, l_cobros: 1, l_compdatos: 1, l_cpe_estado: 1,
    l_cpe_datos: 1, l_cpe_pdf: 1, l_comp: 1, l_imp: 1, l_gastos: 1, l_creditos: 1, l_reparto: 1, l_reparto_wa: 1, l_cliente: 1, l_tdatos: 1, l_pedidoed: 1, l_reservas: 1, l_gastos_todos: 1, l_incidencias: 1, l_metas: 1, l_delivery_direcciones: 1, l_reparto_sugerir_grupos: 1, comandaestado: 1, l_liquidaciones: 1 };
  function esCambio(o) {
    if (!o) return false;
    if (o.mz) return !LECT[o.mz] && !(o.mz === "l_tienda" && o.op === "productos");
    return (o.ext === "tienda" || o.ext === "caja") && !/^(productos|historial|cbuscar|estado|cierre)$/.test(String(o.op || ""));
  }
  /* Piero 13-dic: solo pedidos y cobros pueden quedar como error visible; lo demás, si otro equipo o el sistema ya cambió, gana el primer cambio. */
  function critica(o) { return /^(pedido|externo|cobrar|cobrarparcial|cobrarext)$/.test(o.mz) || (o.mz === "l_tienda" && o.op === "venta"); }
  function actorCola() { return S.mozo && [S.mozo.id, S.mozo.nombre].join("|"); }
  function colaLeer() {
    if (!embed) return leer(K_COLA, {});
    try {
      var c = JSON.parse(localStorage.getItem(K_COLA + ":admin") || "null") || {};
      Object.values(c).forEach(function (it) { if (it.actor === actorCola()) it.o.t = S.t; });
      return c;
    } catch (e) { return {}; }
  }
  function colaGuardar(c) {
    if (embed) {
      var copia = {};
      Object.keys(c).forEach(function (k) {
        var it = c[k], o = Object.assign({}, it.o), actor = it.actor || actorCola();
        delete o.t;
        copia[k] = Object.assign({}, it, { o: o, actor: actor });
      });
      localStorage.setItem(K_COLA + ":admin", JSON.stringify(copia));
    }
    else escribir(K_COLA, JSON.stringify(c));
  }
  function colaPropia() {
    return Object.values(colaLeer()).filter(function (it) { return it && it.o && it.o.t === S.t; }).sort(function (a, b) { return a.t - b.t; });
  }
  function inicioCola(it) { return it.o.fechaCola || it.t; }
  function colaMesa(o) {
    var m = o.mesa && mesaDe(o.mesa);
    if (!m && o.id) m = S.mesas.find(function (x) {
      return (x.pedidos || []).some(function (p) { return String(p.id) === String(o.id); });
    });
    if (m) return String(m.unidaA || m.mesa);
    return o.mesa ? String(o.mesa) : "";
  }
  function colaClaves(o) {
    var mesa = o.mesaCola || colaMesa(o);
    return mesa ? [mesa].concat(o.mesas || [], o.mz === "moverpedido" ? [o.a] : [], o.mesasCola || []).map(String)
      : [o.id ? "pedido:" + o.id : o.cuenta ? "cuenta:" + o.cuenta : "local"];
  }
  function descartarCola(idem) {
    var c = colaLeer();
    if (c[idem] && c[idem].error) { delete c[idem]; colaGuardar(c); }
    erroresMostrados.delete(idem); delete alReintentar[idem]; revisionCola++; S.v = ""; pedirSondeo(); refrescarProyeccion(); vaciarCola();
  }
  function estadoCola() {
    var zona = document.getElementById("pgSinSenal"), lista = colaPropia(), sinRed = navigator.onLine === false;
    if (!lista.length && !sinRed) { if (zona) zona.remove(); return; }
    if (!zona) { zona = h("div", "sin-senal sinc-equipo"); zona.id = "pgSinSenal"; zona.setAttribute("aria-live", "polite"); document.body.appendChild(zona); }
    zona.replaceChildren();
    var n = lista.filter(function (it) { return !it.error; }).length;
    // Piero 12-dic: aviso único y discreto; el trabajo sigue y la cola persistente se sincroniza sola al volver la señal.
    if (sinRed) zona.appendChild(h("div", null, "Sin conexión. Sigue trabajando; sincronizaremos al reconectar" + (n ? " (" + n + " pendiente" + (n === 1 ? "" : "s") + ")" : "") + "."));
    else if (n) zona.appendChild(h("div", null, n + " por sincronizar"));
    lista.filter(function (it) { return it.error; }).forEach(function (it) {
      if (it.o.optimista && !erroresMostrados.has(it.o.idem)) {
        erroresMostrados.add(it.o.idem);
        setTimeout(function () {
          var actual = colaLeer()[it.o.idem];
          if (actual && actual.error && actual.o.t === S.t) {
            ventanaError(actual.o.mesaCola || actual.o.mesa, actual.error, function () { reintentarOptimista(actual); }, function () { descartarCola(actual.o.idem); });
          }
        }, 0);
      }
      var o = it.o, cobro = /^cobrar/.test(o.mz);
      var mesa = o.mesa || (it.limiteCola && o.mesaCola);
      var titulo = (mesa ? "Mesa " + mesa + ": " : o.id ? "Pedido " + o.id + ": " : "");
      var aviso = h("div", "sinc-equipo__error");
      if (o.optimista) {
        aviso.appendChild(btn(titulo + it.error, "btn peq", function () {
          ventanaError(o.mesaCola || o.mesa, it.error, function () { reintentarOptimista(it); }, function () { descartarCola(o.idem); });
        }));
        zona.appendChild(aviso);
        return;
      }
      if (it.limiteCola && Date.now() - inicioCola(it) < EDAD_REINTENTO_MANUAL) {
        aviso.appendChild(btn(titulo + it.error + " Toca para reintentar", "btn peq", function () {
          var c = colaLeer(), previo = c[o.idem];
          if (!previo || !previo.limiteCola || !previo.error || enVuelo[o.idem]) return;
          if (Date.now() - inicioCola(previo) >= EDAD_REINTENTO_MANUAL) { estadoCola(); return; }
          delete previo.error;
          previo.manual = true;
          try { colaGuardar(c); } catch (e) { toast("No hay espacio para guardar la acción.", "mal"); return; }
          delete esperaCola[o.idem];
          refrescarProyeccion(); vaciarCola();
        }));
      } else aviso.textContent = titulo + (cobro && !it.revisar ? "Cobro no registrado. " : "") + it.error +
        (it.limiteCola ? " Revisa el registro." : "");
      if (!it.conflicto && !it.limiteCola) aviso.appendChild(btn("Reintentar", "btn peq", function () {
        var c = colaLeer(); if (!c[o.idem] || !c[o.idem].error) return;
        var previo = c[o.idem], cid = uid(), nuevo = Object.assign({}, o, { idem: cid, cid: cid, fechaCola: Date.now() });
        delete c[o.idem];
        c[cid] = { o: nuevo, t: previo.t };
        try { colaGuardar(c); } catch (e) { toast("No hay espacio para guardar la acción.", "mal"); return; }
        if (nuevo.borrador) retirarBorrador(nuevo.borrador);
        pintar(); vaciarCola();
      }));
      aviso.appendChild(btn("Entendido", "btn peq", function () {
        var c = colaLeer(), actual = c[o.idem];
        if (actual && actual.error) {
          delete c[o.idem]; colaGuardar(c);
          var cb = respuestasCola[o.idem];
          delete respuestasCola[o.idem]; delete esperaCola[o.idem];
          if (cb) cb.res({ ok: false, limiteCola: true, error: actual.error });
        }
        vaciarCola();
      }));
      zona.appendChild(aviso);
    });
  }
  /* DNI (8) → nombre · RUC (11) → razón social, apenas se completa el número (servidor mz l_doc, con caché) */
  var DOC_C = {};
  function buscarDoc(n) {
    if (window.PG_DOC) return window.PG_DOC(n);
    if (DOC_C[n]) return Promise.resolve(DOC_C[n]);
    return api({ mz: "l_doc", t: S.t, numero: n }).then(function (r) { if (r && r.ok) DOC_C[n] = r; return r; }).catch(function () { return null; });
  }
  function autoDocMozo(inp, alTraer) {
    var ult = "";
    inp.addEventListener("input", function () {
      var n = inp.value.replace(/\D/g, ""); if (n === ult || (n.length !== 8 && n.length !== 11)) return; ult = n;
      buscarDoc(n).then(function (r) { if (inp.value.replace(/\D/g, "") !== n) return; if (r && r.ok) { alTraer(r); toast("✓ " + (r.razon || r.nombre), "ok"); } });
    });
  }
  var respuestasCola = {}, revisionCola = 0;
  function api(o, sinRed, alGuardar) {
    if (!esCambio(o)) {
      var ctrl = new AbortController(), limite = setTimeout(function () { ctrl.abort(); }, 25000);
      return api1(o, ctrl.signal).finally(function () { clearTimeout(limite); });
    }
    if (!o.idem) o.idem = o.cid || uid();
    if (!o.cid) o.cid = o.idem;
    if (!o.mesaCola && !o.mesa && o.id && /^(entregar|l_estado|l_elimped|modolinea|moverpedido|l_ajustar)$/.test(o.mz)) {
      var proyectada = mesasVisibles(operacionesVisibles()).find(function (m) {
        return !m.unidaA && (m.pedidos || []).some(function (p) { return String(p.id) === String(o.id); });
      });
      if (proyectada) o.mesaCola = String(proyectada.mesa);
    }
    o.mesaCola = o.mesaCola || colaMesa(o);
    if (o.mz === "separar" && !o.mesasCola) o.mesasCola = ((mesaDe(o.mesaCola) || {}).unidas || []).slice();
    if (/^(pedido|pedircuenta)$/.test(o.mz) && o.mesaCola) {
      var mesaActual = mesaDe(o.mesaCola);
      if (mesaActual && mesaActual.cuentaDesde != null) o.cuentaDesde = mesaActual.cuentaDesde;
    }
    var c = colaLeer();
    if (respuestasCola[o.idem]) return respuestasCola[o.idem].promesa;
    if (c[o.idem] && c[o.idem].limiteCola && !c[o.idem].manual) return Promise.resolve({ ok: false, revisar: true, error: "Acción sin confirmar." });
    var existente = c[o.idem] && !c[o.idem].error;
    if (o.reemplazaCola) {
      delete c[o.reemplazaCola];
      delete o.reemplazaCola;
    }
    if (!existente) {
      o.fechaCola = Date.now();
      c[o.idem] = { o: o, t: o.fechaCola };
    }
    try { colaGuardar(c); } catch (e) {
      var error = new Error("No hay espacio para guardar la acción en este equipo."); error.srv = true;
      toast(error.message, "mal"); return Promise.reject(error);
    }
    revisionCola++;
    var promesa = new Promise(function (res, rej) { respuestasCola[o.idem] = { res: res, rej: rej, sinRed: sinRed }; });
    respuestasCola[o.idem].promesa = promesa;
    try {
      if (alGuardar) alGuardar(); else refrescarProyeccion();
      if (sinRed && navigator.onLine === false) sinRed();
    } catch (e) { console.error(e); }
    finally { vaciarCola(); }
    return promesa;
  }
  function intentar(it) {
    var o = it.o, k = o.idem, cb = respuestasCola[k], ctrl = new AbortController();
    enVuelo[k] = true;
    var limite = setTimeout(function () { ctrl.abort(); }, 60000);
    var envio = Object.assign({}, o, { ligera: true });
    ["borrador", "vista", "mesaCola", "localVista", "fechaCola", "optimista", "mesasCola", "conAdelanto", "referenciasCobro"].forEach(function (campo) { delete envio[campo]; });
    function reintentar(red) {
      delete enVuelo[k];
      if (red && cb && cb.sinRed) cb.sinRed();
      var base = Math.min(60000, 2000 * Math.pow(2, Math.min(it.intentos - 1, 5)));
      var ms = base * (0.5 + Math.random() * 0.5);
      esperaCola[k] = Date.now() + ms;
      vaciarCola();
    }
    function terminar(r, e) {
      revisionCola++;
      var descartada = false;
      var c = colaLeer();
      if (r && r.ok) {
        delete alReintentar[k]; erroresMostrados.delete(k); delete c[k];
        var datos = r.r && typeof r.r === "object" ? r.r : r;
        if (o.mz === "pedido" && (datos.id || datos.numero)) {
          Object.values(c).forEach(function (sig) {
            var ref = sig.o && sig.o.referenciasCobro;
            if (sig.o.t !== o.t || !ref || ref.indexOf(k) < 0) return;
            sig.o.ids.push(datos.id || datos.numero);
            sig.o.referenciasCobro = ref.filter(function (id) { return id !== k; });
          });
        }
        if (o.mz === "pedido" && (datos.id || datos.numero)) {
          Object.values(c).forEach(function (sig) {
            if (sig.o && sig.o.idPend === o.cid && !sig.o.id) sig.o.id = datos.id || datos.numero;
          });
        }
        if (o.mz === "l_reparto_auto_asignar" && o.localVista && o.localVista.despachar && datos.asignado) {
          var cid = uid(), fecha = Date.now();
          c[cid] = { t: fecha, o: { mz: "l_estado", t: o.t, id: o.id,
            estado: "En camino", esperado: o.localVista.esperado, idem: cid, cid: cid, fechaCola: fecha, optimista: true } };
        }
        confirmadas.push({ o: o, r: datos });
      }
      else if (!critica(o) && !(e && e.ses)) {
        // Gana el primer cambio: una acción no crítica que el servidor rechaza se descarta en silencio y el sondeo trae el estado real.
        delete c[k]; delete alReintentar[k]; erroresMostrados.delete(k);
        descartada = true;
      }
      else {
        c[k] = { o: o, t: it.t, error: (r && r.error) || (e && e.message) || "No se pudo guardar.", conflicto: !!(r && (r.cambio || r.cambiado || r.revisar)) || !!(e && e.ses), revisar: !!(r && r.revisar) };
        if (o.borrador) reponerBorrador(o.borrador);
      }
      colaGuardar(c);
      delete enVuelo[k]; delete esperaCola[k]; delete respuestasCola[k];
      if (cb) { if (descartada) cb.res({ ok: false, descartada: true }); else if (e) cb.rej(e); else cb.res(r); }
      S.v = ""; pedirSondeo();
      refrescarProyeccion(); vaciarCola();
    }
    api1(envio, ctrl.signal).then(function (r) {
      clearTimeout(limite);
      if (!r || typeof r.ok !== "boolean" || r.enCurso || r.reintentar) { reintentar(false); return; }
      terminar(r);
    }, function (e) {
      clearTimeout(limite);
      if (e.red) reintentar(true); else terminar(null, e);
    });
  }
  function vaciarCola() {
    clearTimeout(relojCola);
    var ocupadas = new Set(), ahora = Date.now(), proximo = Infinity, cambio = false;
    colaPropia().forEach(function (it) {
      var k = it.o.idem, claves = colaClaves(it.o);
      // Piero 13-dic: una acción con error NUNCA bloquea la mesa (antes reservaba la mesa y trababa todo lo siguiente).
      if (it.error) {
        if (!critica(it.o)) { var cx = colaLeer(); delete cx[k]; colaGuardar(cx); erroresMostrados.delete(k); delete alReintentar[k]; cambio = true; }
        return;
      }
      // Entrega de un pedido provisional: sin su alta en cola se descarta; si el alta tiene error, espera sin reservar la mesa.
      if (it.o.idPend && !it.o.id) {
        var padre = colaLeer()[it.o.idPend];
        if (!padre) { var cy = colaLeer(); delete cy[k]; colaGuardar(cy); var cbp = respuestasCola[k]; delete respuestasCola[k]; if (cbp) cbp.res({ ok: false, descartada: true }); cambio = true; return; }
        if (padre.error) return;
      }
      // Un cobro no sale si un pedido de esa cuenta quedó sin confirmar (evita cobrar de menos).
      if (/^cobrar(parcial)?$/.test(it.o.mz) && !enVuelo[k] && colaPropia().some(function (x) {
        return x.error && /^(pedido|externo)$/.test(x.o.mz) && colaClaves(x.o).some(function (cl) { return claves.indexOf(cl) >= 0; });
      })) {
        var cz = colaLeer(), rz = respuestasCola[k];
        it.error = "Hay un pedido sin confirmar en esta cuenta. Revisa la cuenta antes de cobrar."; it.conflicto = true;
        cz[k] = it; colaGuardar(cz); delete respuestasCola[k];
        if (rz) rz.res({ ok: false, cambio: true, error: it.error });
        cambio = true; return;
      }
      var bloqueada = claves.some(function (clave) { return ocupadas.has(clave); });
      if (enVuelo[k]) { claves.forEach(function (clave) { ocupadas.add(clave); }); return; }
      var vence = inicioCola(it) + (it.manual ? EDAD_REINTENTO_MANUAL : EDAD_COLA);
      if (ahora >= vence || (!it.manual && (it.limiteCola || it.intentos >= INTENTOS_COLA))) {
        var c = colaLeer();
        if (!critica(it.o)) {
          // Acción no crítica (entregar, estados, mesas…): el servidor deduplica por idem y el sondeo trae el estado real. Se descarta en silencio.
          delete c[k]; colaGuardar(c); delete esperaCola[k];
          var cbx = respuestasCola[k]; delete respuestasCola[k];
          if (cbx) cbx.res({ ok: false, descartada: true });
          cambio = true; return;
        }
        it.limiteCola = it.revisar = true;
        it.error = (it.o.mz === "pedido" || it.o.mz === "externo" ? "pedido" : /^cobrar/.test(it.o.mz) ? "cobro" : "acción") + " sin confirmar.";
        delete it.manual;
        c[k] = it; colaGuardar(c);
        delete esperaCola[k];
        var cb = respuestasCola[k];
        delete respuestasCola[k];
        if (it.o.borrador) reponerBorrador(it.o.borrador);
        if (cb) cb.res({ ok: false, limiteCola: true, error: it.error });
        cambio = true;
        return;
      }
      claves.forEach(function (clave) { ocupadas.add(clave); });
      proximo = Math.min(proximo, vence);
      if (!S.t || navigator.onLine === false || bloqueada) return;
      // Entrega de un pedido aún provisional: espera a que el alta confirme su id real.
      if (it.o.idPend && !it.o.id) return;
      // Un cobro conserva los pedidos exactos vistos en su formulario.
      if (it.o.referenciasCobro && it.o.referenciasCobro.length) {
        var faltan = it.o.referenciasCobro.some(function (id) {
          var padre = colaLeer()[id]; return !padre || padre.error;
        });
        if (faltan) {
          var cola = colaLeer(), respuesta = respuestasCola[k];
          it.error = "Hay pedidos sin confirmar. Revisa la cuenta antes de cobrar.";
          it.conflicto = true;
          cola[k] = it; colaGuardar(cola);
          delete respuestasCola[k];
          if (respuesta) respuesta.res({ ok: false, cambio: true, error: it.error });
          cambio = true;
        }
        return;
      }
      if (esperaCola[k] > ahora) { proximo = Math.min(proximo, esperaCola[k]); return; }
      var c = colaLeer();
      it.intentos = (it.intentos || 0) + 1;
      delete it.o.agrupable;
      c[k] = it; colaGuardar(c);
      if (it.o.borrador) retirarBorrador(it.o.borrador);
      intentar(it);
    });
    if (proximo < Infinity) relojCola = setTimeout(vaciarCola, proximo - ahora);
    estadoCola();
    if (cambio) { revisionCola++; S.v = ""; pedirSondeo(); refrescarProyeccion(); }
  }
  function accionMozo(o, mensaje, alGuardar) {
    if (o.mz === "l_tienda" && o.op === "venta" && !(o.comp && o.comp.tipo)) {
      return optimista(o, mensaje, alGuardar);
    }
    var envio = accionMozoBase(o, mensaje, alGuardar);
    if (o.mz === "l_tienda" && o.op === "venta" && requiereConfirmacionCobro(o) && alGuardar) {
      return envio.then(function (r) { if (r && r.ok) alGuardar(); return r; });
    }
    return envio;
  }
  function requiereConfirmacionCobro(o) {
    return (/^cobrar/.test(o.mz) || (o.mz === "l_tienda" && o.op === "venta")) &&
      !!(o.comp && o.comp.tipo || o.conAdelanto);
  }
  function mostrarGuardado(o, mensaje, sub) {
    var panel = h("div", "mz-accion mz-accion--guardada"), estado = h("div", "mz-accion__estado");
    estado.appendChild(h("span", "mz-accion__check"));
    panel.setAttribute("role", "status");
    panel.appendChild(estado);
    panel.appendChild(h("div", "mz-accion__texto", typeof mensaje === "string" && mensaje ? mensaje : ({ pedircuenta: "Enviado", cobrar: "Cobro registrado", cobrarparcial: "Pago registrado", cobrarext: "Cobro registrado", editarpedido: "Pedido actualizado", reimp: "Impresión en cola" })[o.mz] || "Guardado"));
    if (sub) panel.appendChild(h("small", "mz-accion__sub", sub));
    document.body.appendChild(panel);
    setTimeout(function () { panel.remove(); }, sub ? 1400 : 650);
  }
  function accionMozoBase(o, mensaje, alGuardar) {
    return api(o, null, function () {
      if (requiereConfirmacionCobro(o)) return;
      if (alGuardar) alGuardar();
      refrescarProyeccion();
      mostrarGuardado(o, mensaje);
    });
  }
  function optimista(o, mensaje, alGuardar, alConfirmar, alFallar) {
    o.optimista = true;
    o.idem = o.idem || o.cid || uid();
    alReintentar[o.idem] = { mensaje: mensaje, guardar: alGuardar, confirmar: alConfirmar, fallar: alFallar };
    return accionMozoBase(o, mensaje, function () {
      if (alGuardar) alGuardar();
    }).then(function (r) {
      if (r && r.ok) { if (alConfirmar) alConfirmar(r); }
      else if (alFallar) alFallar(r);
      return r;
    }, function (e) {
      if (alFallar) alFallar();
      if (!colaLeer()[o.idem]) {
        ventanaError(o.mesaCola || o.mesa, e.message, function () { optimista(o, mensaje, alGuardar, alConfirmar, alFallar); });
      }
      return { ok: false, error: e.message };
    });
  }
  function reintentarOptimista(it) {
    var o = it.o, c = colaLeer(), previo = c[o.idem];
    if (!previo || !previo.error || enVuelo[o.idem]) return;
    if (it.revisar && !it.limiteCola || (it.limiteCola && Date.now() - inicioCola(it) >= EDAD_REINTENTO_MANUAL)) {
      abrirModal("Error", [h("p", "nota", "La acción quedó sin confirmar. Revisa el registro antes de ingresarla de nuevo.")], [btn("Cerrar", "btn", cerrarModal)]);
      return;
    }
    var callbacks = alReintentar[o.idem] || {};
    if (it.conflicto && /^cobrar(?:parcial)?$/.test(o.mz)) {
      delete c[o.idem]; colaGuardar(c);
      delete alReintentar[o.idem]; erroresMostrados.delete(o.idem);
      abrirMesa(o.mesa, function () { cobrar(); });
      vaciarCola();
      return;
    }
    if (it.conflicto && /^(editarpedido|l_editar)$/.test(o.mz)) {
      var mesa = mesaDe(o.mesaCola);
      var pedido = mesa && (mesa.pedidos || []).find(function (p) { return String(p.id) === String(o.id); });
      if (pedido && o.mz === "editarpedido") {
        delete c[o.idem]; colaGuardar(c);
        delete alReintentar[o.idem]; erroresMostrados.delete(o.idem);
        editarPedido(pedido);
        return;
      }
    }
    var nuevo = Object.assign({}, o);
    if (it.conflicto && o.mz === "l_estado") {
      var actual = S.externos.find(function (x) { return String(x.id) === String(o.id); });
      if (actual) nuevo.esperado = actual.estado;
    }
    if (it.limiteCola) {
      delete previo.error;
      previo.manual = true;
      previo.intentos = 0;
    } else {
      nuevo.reemplazaCola = o.idem;
      nuevo.idem = nuevo.cid = uid();
    }
    try { if (it.limiteCola) colaGuardar(c); } catch (e) {
      ventanaError(o.mesaCola || o.mesa, "No hay espacio para guardar la acción", function () { reintentarOptimista(it); });
      return;
    }
    erroresMostrados.delete(o.idem);
    delete alReintentar[o.idem];
    optimista(nuevo, callbacks.mensaje, function () {
      if (nuevo.borrador) retirarBorradorRestaurado(nuevo.borrador);
      if (callbacks.guardar) callbacks.guardar();
    }, callbacks.confirmar, callbacks.fallar);
  }
  function pendiente(mz, campo, valor) {
    var cola = colaLeer();
    return Object.keys(cola).some(function (k) {
      var o = cola[k] && cola[k].o;
      return !cola[k].error && o && o.t === S.t && mz.test(o.mz) && String(o[campo]) === String(valor);
    });
  }

  /* ---------- marca de la app de tienda (rol cajero) y del panel local (rol local): nombre, tema, íconos y manifest propios ---------- */
  var tiendaModo = false, localModo = false, instalarEv = null;
  function ponerLink(rel, href) {
    var l = document.querySelector('link[rel="' + rel + '"]');
    if (!l) { l = document.createElement("link"); l.rel = rel; document.head.appendChild(l); }
    l.href = href;
  }
  function ponerMeta(nombre, valor) {
    var m = document.querySelector('meta[name="' + nombre + '"]');
    if (!m) { m = document.createElement("meta"); m.name = nombre; document.head.appendChild(m); }
    m.content = valor;
  }
  function aplicarMarcaTienda() {
    if (tiendaModo) return;
    tiendaModo = true;
    document.documentElement.classList.add("tienda");
    document.title = "Pasta Gallo · Tienda";
    if (embed) return;
    ponerLink("manifest", "/tienda.webmanifest"); ponerLink("apple-touch-icon", "/tienda-192.png");
    ponerMeta("theme-color", "#4b5a24"); ponerMeta("apple-mobile-web-app-title", "PG Tienda");
  }
  /* Panel LOCAL (computadora del local): misma app con layout de escritorio (local.js + local.css) y su propio "PG Local" instalable */
  function aplicarMarcaLocal() {
    if (localModo) return;
    localModo = true;
    document.documentElement.classList.add("local");
    document.title = "Pasta Gallo · Local";
    if (embed) return;
    ponerLink("manifest", "/local.webmanifest"); ponerLink("apple-touch-icon", "/local-192.png");
    ponerMeta("theme-color", "#4a1519"); ponerMeta("apple-mobile-web-app-title", "PG Local");
  }
  if (!embed) window.addEventListener("beforeinstallprompt", function (e) {
    if (!tiendaModo && !localModo) return;            // el mozo conserva el aviso normal del navegador
    e.preventDefault(); instalarEv = e;
    document.dispatchEvent(new Event("pg-instalable"));
  });
  if (!embed) window.addEventListener("appinstalled", function () { instalarEv = null; document.dispatchEvent(new Event("pg-instalable")); });
  if (!embed) {
    if (/[?&]app=tienda\b/.test(location.search) || (leer("pg-mozo", null) || {}).rol === "cajero") aplicarMarcaTienda();
    else if (/[?&]app=local\b/.test(location.search) || (leer("pg-mozo", null) || {}).rol === "local") aplicarMarcaLocal();
  }

  /* ---------- estado ---------- */
  var S = { t: embed ? tokenEmbed : leer(K.t, ""), mozo: embed ? mozoEmbed : leer(K.mozo, null), mesas: [], avisos: [], metodos: ["Yape", "Plin", "Efectivo", "Tarjeta"],
    horario: null, turno: null, v: "", desfase: 0, recibido: 0, vista: "mesas", mesa: null, cuenta: null, q: "", enviando: false,
    vistaM: leer(K.vistaM, "grid"), filtro: leer(K.filtro, "todas"), mapa: leer(K.mapa, false) === true,
    pest: leer(K.pest, ""), pestElegida: false, externos: [], metodosExt: null, diaIso: "", filtroT: leer(K.filtroT, "todo"), mapaDel: leer(K.mapaDel, false) === true };
  tokenEmbed = ""; mozoEmbed = null;
  function yo() { return S.mozo ? S.mozo.id : ""; }
  /* computadora del local: ve y opera TODO (como supervisor); nunca "ajena", nunca se queda con una mesa */
  var LOCAL = null;
  function esLocalRol() { return !!(S.mozo && String(S.mozo.rol || "").toLowerCase() === "local"); }
  function variosMozos() { return !!(S.turno && S.turno.mozos && S.turno.mozos.length > 1); }
  function mesaDe(n) { return S.mesas.filter(function (x) { return String(x.mesa) === String(n); })[0] || null; }
  /* mesas del salón (sin las "para llevar", que van aparte) y rótulo de una mesa */
  function mesasSalon() { return S.mesas.filter(function (m) { return m.activa && !m.llevar; }); }
  function etiquetaMesa(n) {
    if (n === LL) return "Nuevo recojo";
    if (n === DL) return "Nuevo delivery";
    var m = mesaDe(n); return m && m.llevar ? "Recojo" + (m.etiqueta ? " · " + m.etiqueta : "") : "Mesa " + n;
  }
  /* Pedidos SIN mesa: "para llevar" y "delivery" se arman con la misma carta en un carrito propio (LL / DL) y al final se piden los datos del cliente.
     Se registran como pedidos normales (canal recojo / delivery): nunca ocupan una mesa ni salen en el salón. */
  var LL = "_LL", DL = "_DL";
  function esPseudo(n) { return n === LL || n === DL; }
  function modoActual() { return S.mesa === LL ? "llevar" : S.mesa === DL ? "delivery" : "mesa"; }
  function duenio(m) { return m ? (m.atiende || (m.estado === "libre" ? m.zona : null)) : null; }
  function esMia(m) { if (esLocalRol()) return true; var d = duenio(m); return !d || d.id === yo(); }
  function cuentaDeMesa(m) { return { mesa: m.mesa, adelantoReserva: m.adelantoReserva, pedidos: m.pedidos || [], total: m.total, pagado: m.pagado || 0, saldo: m.saldo, pagos: m.pagos || [], pagadoItems: m.pagadoItems || [], unidas: m.unidas || [] }; }
  function minDesde(ts) { return ts ? Math.max(0, Math.floor((Date.now() + S.desfase - ts) / 60000)) : 0; }
  var carros = leer(K.carros, {});
  var fotos = leer(K.fotos, true);
  function carro() { return S.mesa ? (carros[S.mesa] = carros[S.mesa] || []) : []; }
  function guardarCarros() { Object.keys(carros).forEach(function (m) { if (!carros[m].length) delete carros[m]; }); guardar(K.carros, carros); if (!leer(K.carrosDia, "")) guardar(K.carrosDia, diaActual()); }
  /* Platos sin enviar (carrito de cada mesa en este equipo): valen solo durante el DÍA DE NEGOCIO (hora de Lima; pasada la medianoche con el
     local abierto sigue siendo el mismo día). Al cambiar de día se descartan solos en todos los equipos (cada uno al abrir o al sondear). */
  function diaActual() {
    if (S && S.diaIso) return S.diaIso;
    return new Date(Date.now() + ((S && S.desfase) || 0) - 5 * 3600000 - 10 * 3600000).toISOString().slice(0, 10);   // sin servidor: Lima, y el día operativo cambia a las 10:00 (abre el local)
  }
  function revisarDiaCarros(dia) {
    var antes = leer(K.carrosDia, "");
    if (antes && antes !== dia) {
      var habia = Object.keys(carros).some(function (k) { return Array.isArray(carros[k]) && carros[k].length; });
      carros = {}; guardar(K.carros, carros);
      if (habia) toast("Se limpiaron los platos sin enviar del día anterior.", "ok");
    }
    if (antes !== dia) guardar(K.carrosDia, dia);
  }

  /* ---------- catálogo (solo lo que se puede pedir en mesa) ---------- */
  var SECS = [], PROD = {}, SALSAS_TODAS = (C.salsas || []).slice(), SALSAS = SALSAS_TODAS.filter(function (s) { return !s.agotado; }), SALSA = {};
  SALSAS_TODAS.forEach(function (s) { SALSA[s.id] = s; });
  /* agotados en vivo (el servidor manda la lista en cada sondeo; la carta publicada tarda 1-2 min) */
  var firmaAgot = null, agotadosBase = null;
  function proyectarAgotados() {
    if (!agotadosBase) {
      agotadosBase = [];
      Object.keys(PROD).forEach(function (id) {
        if (PROD[id].agotado) agotadosBase.push(id);
        (PROD[id].at || []).forEach(function (tam) { agotadosBase.push(id + "|" + tam); });
      });
      SALSAS_TODAS.forEach(function (s) { if (s.agotado) agotadosBase.push(s.id); });
    }
    var lista = new Set(agotadosBase);
    operacionesVisibles().forEach(function (it) {
      var o = it.o;
      if (o.mz !== "agotado" && o.mz !== "l_disp") return;
      var id = o.id + (o.tam ? "|" + o.tam : "");
      if (o.mz === "l_disp" ? !o.disponible : o.agotado) lista.add(id);
      else lista.delete(id);
    });
    return aplicarAgotados(Array.from(lista));
  }
  function aplicarAgotados(lista) {
    var f = (lista || []).slice().sort().join(",");
    if (f === firmaAgot) return false;
    firmaAgot = f;
    Object.keys(PROD).forEach(function (k) { PROD[k].agotado = lista.indexOf(k) >= 0; var at = lista.filter(function (x) { return x.indexOf(k + "|") === 0; }).map(function (x) { return x.slice(k.length + 1); }); if (at.length) PROD[k].at = at; else delete PROD[k].at; });   // at = tamaños agotados (Fase 2)
    SALSAS_TODAS.forEach(function (x) { x.agotado = lista.indexOf(x.id) >= 0; });
    SALSAS = SALSAS_TODAS.filter(function (x) { return !x.agotado; });
    return true;
  }
  /* Todo lo del personal va en ESPAÑOL: títulos de sección, nombre del plato (el de la carta en español) y tamaños Personal / Mediana / Familiar.
     Se incluyen las secciones de mesa, las de delivery/llevar y la TIENDA (productos que no pasan por cocina: también se venden en mesa).
     Qué se puede pedir depende de dónde: mesa, para llevar o delivery (permitido()). */
  var SEC_ES = { promociones: "Promociones", antipasti: "Entradas", italia: "Productos de Italia", pizze: "Pizzas", pasta: "Pastas", lasagne: "Lasañas",
    parrillas: "Parrillas", dolci: "Postres", caffetteria: "Cafetería", caffe: "Bebidas", aperitivi: "Aperitivos", vini: "Vinos", tienda: "Tienda" };
  var TAM_ES = { personale: "Personal", media: "Mediana", famiglia: "Familiar" };
  function tamEs(t) { return TAM_ES[String(t || "").toLowerCase()] || t || ""; }
  /* nombres internos en español para el personal (columna nombre_interno; servidor v79: mz 'nombres'). Se guardan en el equipo. */
  var K_NI = "pg-mozo-ni", NI = leer(K_NI, {}) || {};
  function cargarNombres() {
    if (!S.t) return;
    api({ mz: "nombres", t: S.t }).then(function (r) { if (r && r.ok && r.ni && typeof r.ni === "object") { var cambio = JSON.stringify(r.ni) !== JSON.stringify(NI); NI = r.ni; guardar(K_NI, NI); if (cambio && S.vista === "carta") pintar(); } }).catch(function () {});
  }
  function nombreEs(it) {
    if (!it) return "";
    var g = String(it.g || "").trim(), sid = it._sec && it._sec.id;
    // Piero 13-dic: promociones/combos → el personal ve los productos que trae, en español (no «La Tavolata»).
    if (sid === "promociones" || /^promociones-/.test(String(it.id || ""))) {
      if (g) return g.charAt(0).toUpperCase() + g.slice(1);
      if (it.inc && it.inc.length) return it.inc.map(function (c) { return String(c).replace(/\s+a elecci[oó]n\b/i, ""); }).join(" + ");
    }
    if (it.id && NI[it.id]) return NI[it.id];
    if (g && ["antipasti", "pasta", "lasagne", "dolci", "caffetteria", "caffe"].indexOf(sid) >= 0 && !/^\d|^(con|para|al estilo)\b| en un plato/i.test(g)) return g.charAt(0).toUpperCase() + g.slice(1);
    return it.n;
  }
  (C.secciones || []).forEach(function (s) {
    if (!s.mesa && !s.delivery && s.id !== "tienda") return;
    var grupos = [];
    (s.grupos || []).forEach(function (g) {
      var items = (g.items || []).filter(function (it) { return it.tipo !== "salsa"; });
      items.forEach(function (it) {
        PROD[it.id] = it; it._sec = s;
        // pastas de tienda sin presentación en la carta: el personal las pide por paquetes de 500 g o por kilos (el servidor cobra el precio del producto = 500 g)
        if (s.id === "tienda" && !it.t && it.p != null && /ravio|fettu|espague|spaghe|tortell|masa/i.test(it.id + " " + it.n)) it.t = [["1/2 kg", it.p]];
      });
      if (items.length) grupos.push({ titulo: g.titulo || "", items: items });
    });
    if (grupos.length) SECS.push({ id: s.id, titulo: SEC_ES[s.id] || s.titulo, grupos: grupos, sec: s });
  });
  // orden para el personal: Productos de Italia y Tienda al final del bloque del restaurante, promociones arriba (solo se ven en llevar/delivery)
  /* 🥡 Para llevar DENTRO de una mesa (Piero 6-dic): misma cuenta, pero se pide con las reglas de recojo (promos solo para llevar incluidas).
     El servidor recibe llevar:true por línea; cocina/comanda la marcan «PARA LLEVAR» y el comprobante la cobra al 18 %. */
  var LLM = {};
  function llevarEnMesa() { return modoActual() === "mesa" && !!LLM[S.mesa]; }
  function ponerLlevarMesa(on) { if (on) LLM[S.mesa] = 1; else delete LLM[S.mesa]; if (document.querySelector(".carta:not(.lt-carta)")) { pintarChipsSecs(); pintarProductos(); pintarOrden(); } }
  /* fase de cocina para la MESA: normal · solo_llevar_cocina (23:00–23:15: cocina solo 🥡) · solo_no_cocina (hasta 00:00: solo sin cocina) · cerrado */
  function faseMesa() { var hz = S.horario; if (!hz) return "normal"; return hz.fase || (hz.cocina ? "normal" : "cerrado"); }
  function pasaCocina(it) { return !!it && !it._cargo && !sinCocina(it); }
  /* ¿se puede mandar esta línea ahora? "" = sí; si no, el motivo */
  function motivoFase(it, llevar, mitad) {
    if (modoActual() !== "mesa" || !it || it._cargo) return "";
    var f = faseMesa(), hz = S.horario || {}, coc = pasaCocina(it) || (!!mitad && pasaCocina(PROD[mitad]));
    if (f === "cerrado") return hz.cocinaEn ? "La cocina todavía no abre (" + hz.abre + ")." : "El local ya no recibe pedidos de mesa.";
    if (f === "normal" || !coc) return "";
    if (f === "solo_llevar_cocina") return llevar ? "" : "La cocina para mesas cerró: los platos de cocina solo van PARA LLEVAR" + (hz.llevarHasta ? " (hasta las " + hz.llevarHasta + ")" : "") + ".";
    if (f === "solo_no_cocina") return hz.cocinaEn ? "Cocina abre a las " + hz.abre + "." : "Solo productos sin cocina.";
    return hz.cocinaEn ? "La cocina todavía no abre (" + hz.abre + ")." : "La cocina ya cerró.";
  }
  function permitido(it) {
    if (!it) return false;
    if (it._cargo) return true;   // cargos adicionales: siempre disponibles (mesa, para llevar, recojo y delivery)
    var s = it._sec || {}, canal = String(it.canal || "todos").toLowerCase();
    if (it.promo && !promoVigente(it.promo)) return false;   // promos con días definidos: solo el día que tocan (Piero 4-dic)
    if (modoActual() === "mesa" && !llevarEnMesa()) return (!!s.mesa || s.id === "tienda") && canal !== "delivery";
    if (modoActual() === "mesa") return !!s.delivery && canal !== "local" && canal !== "interno";   // 🥡 en mesa = reglas de recojo (los cargos siguen siendo de la mesa)
    return !!s.delivery && canal !== "local" && canal !== "interno";
  }
  function promoVigente(pr) {
    var iso = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);   // fecha de Lima (UTC-5)
    if (pr.desde && iso < pr.desde) return false;
    if (pr.hasta && iso > pr.hasta) return false;
    if (pr.excluir && pr.excluir.indexOf(iso) >= 0) return false;
    if (pr.extra && pr.extra.indexOf(iso) >= 0) return true;
    var p = iso.split("-");
    if (pr.dias != null && pr.dias.indexOf(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()) < 0) return false;   // dias:[] = ningún día (igual que el servidor)
    if (pr.horas && pr.horas.length === 2) {   // franja horaria (hora de Lima)
      var d = new Date(Date.now() - 5 * 3600000), m = d.getUTCHours() * 60 + d.getUTCMinutes();
      var mi = function (x) { var q = String(x).split(":"); return (+q[0]) * 60 + (+q[1] || 0); };
      if (m < mi(pr.horas[0]) || m >= mi(pr.horas[1])) return false;
    }
    return true;
  }
  /* Cargos adicionales (caja, taper, corcho, roturas…): solo para el mozo, vienen del servidor en "estado".
     No están en menu-data.js, así que nunca salen en la carta pública. Se guarda el último recibido.
     Se muestran como la ÚLTIMA categoría de la carta (solo en mesa): SECS siempre termina con la sección "cargos" si hay cargos. */
  /* Datos de cobro (número, titular y QR de Yape y de Plin): vienen en "estado" y las respuestas "igual" no los traen, así que se guarda el último. */
  var K_COBRO = "pg-mozo-cobro", COBRO = leer(K_COBRO, {}) || {};
  /* QR de Yape/Plin: los del servidor y, si faltan, los de la carta publicada. */
  function qrCobro(metodo) {
    var k = /^yape$/i.test(metodo) ? "Yape" : /^plin$/i.test(metodo) ? "Plin" : "";
    if (!k) return "";
    var dp = (COBRO && COBRO[k]) || {}, pc = ((((window.CARTA || {}).pedidos || {}).cobro) || {})[k] || {};
    return dp.qr || pc.qr || "";
  }
  function pintarQrCobro(caja, metodo) {
    caja.textContent = "";
    var u = localModo ? "" : qrCobro(metodo);
    if (!/^(yape|plin)$/i.test(metodo || "")) return;
    if (u) { var q = h("img", "qrpago"); q.src = urlPago(u); q.alt = "QR " + metodo; caja.appendChild(q); }
    caja.appendChild(h("p", "vacio", (u ? "Muestra este QR al cliente. " : "") + "Registra el cobro cuando veas que llegó el pago."));
  }
  function urlPago(u) { u = String(u || ""); return !u ? "" : /^(https?:|data:)/.test(u) ? u : "https://pastagallo.pages.dev/" + u.replace(/^\//, ""); }
  var K_CARGOS = "pg-mozo-cargos", CARGOS = [], CARGO = {}, SEC_CARGOS = { id: "cargos", titulo: "Cargos Adicionales" };
  function aplicarCargos(lista) {
    CARGOS = []; CARGO = {};
    (Array.isArray(lista) ? lista : []).forEach(function (x) {
      if (!x || !x.id || !x.n) return;
      var it = { id: x.id, n: x.n, t: (x.t && x.t.length) ? x.t : null, p: x.p, _cargo: true, _sec: SEC_CARGOS };
      if (!it.t && it.p == null) return;
      CARGOS.push(it); CARGO[it.id] = it;
    });
    SECS = SECS.filter(function (s) { return s.id !== "cargos"; });
    if (CARGOS.length) SECS.push({ id: "cargos", titulo: SEC_CARGOS.titulo, grupos: [{ titulo: "", items: CARGOS }], sec: SEC_CARGOS });
  }
  aplicarCargos(leer(K_CARGOS, []));
  function prodDe(id) { return PROD[id] || CARGO[id]; }
  function motivoNo(it) {
    if (it.agotado) return "Agotado";
    if (it.p == null && !(it.t && it.t.length)) return "Consultar";
    if (it.salsa && !SALSAS.length) return "Sin salsas";
    return "";
  }
  function conOpciones(it) { return !!(it.t || it.salsa || (it.op && it.op.some(function (g) { return GRUPOS[g]; }))); }
  function gruposDe(it, salsaId) {
    var ids = (it.op || []).slice(), s = SALSA[salsaId];
    if (s && s.op) s.op.forEach(function (g) { if (ids.indexOf(g) < 0) ids.push(g); });
    return ids.filter(function (g) { return GRUPOS[g]; });
  }
  function precioDe(it, sel) {
    var base = it.t ? ((it.t.filter(function (x) { return x[0] === sel.tam; })[0] || it.t[0])[1]) : it.p;
    if (sel.mitad && PROD[sel.mitad]) { var t2 = (PROD[sel.mitad].t || []).filter(function (x) { return x[0] === sel.tam; })[0]; if (t2) base = Math.max(base, t2[1]); }
    var extra = sel.salsa && SALSA[sel.salsa] ? SALSA[sel.salsa].extra || 0 : 0;
    gruposDe(it, sel.salsa).forEach(function (g) {
      (sel.ops[g] || []).forEach(function (nm) { var o = GRUPOS[g].ops.filter(function (x) { return x.n === nm; })[0]; if (o) extra += o.p || 0; });
    });
    return r2(base + extra);
  }
  /* Tienda: presentaciones por paquete (solo "1/2 kg" = 500 g) o por peso en pasos de 1/4 kg (salsas con "1/2 kg" y "1/4 kg").
     Se decide por las presentaciones del producto, no por su id; el resto sigue con chips de tamaño. Al servidor siempre van líneas {id, tam, cant}. */
  function modoPres(it) {
    if (!it || !it.t || !it._sec || it._sec.id !== "tienda") return "";
    var ts = it.t.map(function (x) { return x[0]; }), m = ts.indexOf("1/2 kg") >= 0;
    if (m && ts.length === 1) return "paq";
    if (m && ts.indexOf("1/4 kg") >= 0 && ts.indexOf("1 kg") < 0) return "peso";
    return "";
  }
  function precioTam(it, tam) { var x = it.t.filter(function (y) { return y[0] === tam; })[0]; return x ? x[1] : 0; }
  function fmtKg(n) { return String(Math.round(n * 100) / 100).replace(".", ","); }
  function fmtCuartos(q) { var e = Math.floor(q / 4), f = ["", "¼", "½", "¾"][q % 4]; return (e || !f ? String(e) : "") + f; }
  function descPartes(q) { var m = Math.floor(q / 2), c = q % 2, r = []; if (m) r.push(m + " × ½"); if (c) r.push(c + " × ¼"); return r.join(" + "); }
  function lineasPeso(it, q) {
    var r = [], m = Math.floor(q / 2), c = q % 2;
    if (m) r.push({ tam: "1/2 kg", cant: m, unit: precioTam(it, "1/2 kg") });
    if (c) r.push({ tam: "1/4 kg", cant: c, unit: precioTam(it, "1/4 kg") });
    return r;
  }
  function cuartosDe(ls) { return ls.reduce(function (a, l) { return a + l.cant * (l.tam === "1/2 kg" ? 2 : 1); }, 0); }
  var NOTA_PESO = "Si no hay de ½, se entrega en ¼.";
  function grupoPeso(l) {
    var it = PROD[l.id];
    return it && (l.tam === "1/2 kg" || l.tam === "1/4 kg") && modoPres(it) === "peso" ? [l.id, l.nota, l.llevar ? "ll" : ""].join("|") : "";
  }
  /* líneas del carro agrupadas: las de un producto por peso (1/2 kg + 1/4 kg) se muestran como una sola */
  function agrupar(c) {
    var r = [], vistos = {};
    c.forEach(function (l) {
      var g = grupoPeso(l);
      if (!g) { r.push({ l: l, ls: [l], g: "" }); return; }
      if (vistos[g]) return; vistos[g] = 1;
      r.push({ l: l, ls: c.filter(function (x) { return grupoPeso(x) === g; }), g: g });
    });
    return r;
  }
  function sufijoLinea(l, ls, grp) {
    if (grp) return " · " + fmtCuartos(cuartosDe(ls)) + " kg (" + descPartes(cuartosDe(ls)) + ")";
    if (l.tam === "1/2 kg" && modoPres(PROD[l.id]) === "paq") return " · " + l.cant + " × 500 g (" + fmtKg(l.cant * 0.5) + " kg)";
    return l.tam ? " " + tamEs(l.tam) : "";
  }
  function fijarCuartos(c, ls, q) {
    var base = ls[0], it = PROD[base.id], m = Math.floor(q / 2), r = q % 2;
    function poner(tam, cant) {
      var ex = ls.filter(function (x) { return x.tam === tam; })[0];
      if (ex) { if (cant > 0) ex.cant = cant; else c.splice(c.indexOf(ex), 1); return; }
      if (cant <= 0) return;
      var nl = {}; Object.keys(base).forEach(function (k) { nl[k] = base[k]; });
      nl.tam = tam; nl.cant = cant; nl.unit = precioTam(it, tam);
      c.splice(c.indexOf(base) + 1, 0, nl);
    }
    poner("1/2 kg", m); poner("1/4 kg", r);
  }
  /* Stepper de la línea del carro (los dos lugares donde se arma: mesa y llevar/delivery). */
  function stepLinea(c, l, ls, grp, refrescar) {
    var st = h("div", "st"), out = h("output", null, grp ? fmtCuartos(cuartosDe(ls)) : String(l.cant));
    st.appendChild(btn("−", "", function () {
      if (grp) fijarCuartos(c, ls, cuartosDe(ls) - 1); else if (l.cant > 1) l.cant--; else c.splice(c.indexOf(l), 1);
      guardarCarros(); refrescarTarjeta(l.id); refrescar();
    }));
    st.appendChild(out);
    st.appendChild(btn("+", "", function () {
      if (grp) { if (cuartosDe(ls) < 40) fijarCuartos(c, ls, cuartosDe(ls) + 1); } else if (l.cant < 30) l.cant++;
      guardarCarros(); refrescarTarjeta(l.id); refrescar();
    }));
    return st;
  }
  function precioTxt(it) {
    var pm = modoPres(it);
    if (pm === "paq") return soles(precioTam(it, "1/2 kg")) + " · paquete 500 g";
    if (pm === "peso") return soles(precioTam(it, "1/2 kg") * 2) + " / kg";
    return it.t ? "desde " + soles(Math.min.apply(null, it.t.map(function (x) { return x[1]; }))) : soles(it.p);
  }
  function cantDe(id) { return carro().reduce(function (a, l) { return a + (l.id === id ? l.cant : 0); }, 0); }
  function cantTxt(it) {
    var q = cantDe(it.id); if (!q) return "";
    if (modoPres(it) === "peso") return fmtCuartos(cuartosDe(carro().filter(function (l) { return l.id === it.id; }))) + " kg";
    if (modoPres(it) === "paq") return "×" + q + " · " + fmtKg(q * 0.5) + " kg";
    return "×" + q;
  }
  function totalCarro() { return r2(carro().reduce(function (a, l) { return a + l.unit * l.cant; }, 0)); }
  function unidades() { return agrupar(carro()).reduce(function (a, g) { return a + (g.g ? 1 : g.l.cant); }, 0); }

  /* ---------- sonido y vibración ---------- */
  var ctx = null;
  function audio() {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function pitar(veces, tono) {
    var a = audio(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if (!a || a.state !== "running") { avisoSonido(); return; }
    for (var i = 0; i < (veces || 2); i++) {
      var o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + i * 0.35;
      o.frequency.value = tono || 880; o.type = "sine";
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + 0.3);
    }
  }
  function avisoSonido() {
    if (document.querySelector(".sonido")) return;
    var b = btn("Toca aquí para activar el sonido", "sonido", function () { audio(); b.remove(); });
    document.body.appendChild(b);
  }
  document.addEventListener("pointerdown", function () { audio(); var s = document.querySelector(".sonido"); if (s) s.remove(); }, { once: false, passive: true });

  /* pantalla siempre encendida mientras el panel está abierto (tablet) */
  var wake = null;
  function mantenerPantalla() {
    if (!("wakeLock" in navigator) || wake || document.hidden) return;
    navigator.wakeLock.request("screen").then(function (w) { wake = w; w.addEventListener("release", function () { wake = null; }); }).catch(function () {});
  }

  /* ---------- ventanas ---------- */
  var capa = h("div", "capa"); document.body.appendChild(capa);
  capa.addEventListener("click", function (e) { if (e.target === capa) cerrarModal(); });
  function abrirModal(titulo, cuerpo, pie) {
    capa.textContent = "";
    var m = h("div", "modal"), cab = h("div", "modal__cab");
    cab.appendChild(h("h2", null, titulo)); cab.appendChild(btn("×", "", cerrarModal));
    m.appendChild(cab);
    var c = h("div", "modal__cuerpo"); (cuerpo || []).forEach(function (x) { if (x) c.appendChild(x); }); m.appendChild(c);
    if (pie) { var p = h("div", "modal__pie"); pie.forEach(function (x) { if (x) p.appendChild(x); }); m.appendChild(p); }
    capa.appendChild(m); capa.classList.add("on");
    return m;
  }
  function cerrarModal() {
    capa.classList.remove("on"); capa.textContent = ""; modalPedido = false; salonAbierto = null;
    if (S.redibujar) { S.redibujar = false; setTimeout(function () { if (!capa.classList.contains("on")) refrescar(); }, 0); }
  }

  /* =========================== VINCULAR ESTE EQUIPO ===========================
     El enlace /<código> solo sirve UNA vez: el primer equipo que toca "Vincular" recibe una llave secreta
     que queda guardada solo en este navegador. Si se borra (o el administrador desvincula), hace falta un enlace nuevo. */
  var CODIGO = (location.pathname.match(/^\/([a-z2-9]{12})\/?$/) || [])[1] || "";
  var esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var instalada = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  var MARCAS = [[/^SM-|^GT-|Galaxy/i, "Samsung"], [/^Redmi|^M2\d|^2\d{3}|Xiaomi|POCO/i, "Xiaomi"], [/^moto|XT\d/i, "Motorola"], [/^Pixel/i, "Google"],
    [/^CPH|OPPO/i, "OPPO"], [/^RMX|realme/i, "realme"], [/^V\d{4}|vivo/i, "vivo"], [/HUAWEI|^[A-Z]{3}-L\d/i, "Huawei"], [/^Infinix|^X6\d{2}/i, "Infinix"], [/^TECNO/i, "Tecno"], [/^LM-|LG/i, "LG"], [/^Nokia|^TA-/i, "Nokia"], [/^HONOR|^[A-Z]{3}-NX\d/i, "Honor"]];
  function describirEquipo() {
    var ua = navigator.userAgent, nav = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "navegador";
    var base;
    if (esIOS) {
      var v = (ua.match(/OS (\d+)[_.](\d+)/) || []);
      base = (/iPad/.test(ua) || !/iPhone|iPod/.test(ua) ? "Apple iPad" : "Apple iPhone") + (v[1] ? " · iOS " + v[1] + "." + v[2] : "");
    } else if (/Android/.test(ua)) {
      var mod = (ua.match(/Android [\d.]+; ([^;)]+)/) || [])[1] || "";
      base = "Android" + (mod && mod !== "K" ? " · " + mod : "") + " · Android " + ((ua.match(/Android ([\d.]+)/) || [])[1] || "");
    } else if (/Windows/.test(ua)) base = "PC Windows";
    else if (/Mac OS X/.test(ua)) base = "Mac";
    else base = navigator.platform || "Equipo";
    var desc = base + " · " + nav + (instalada ? " (app)" : "");
    if (!(navigator.userAgentData && navigator.userAgentData.getHighEntropyValues)) return Promise.resolve(desc);
    return navigator.userAgentData.getHighEntropyValues(["model", "platform", "platformVersion"]).then(function (d) {
      if (!d.model) return desc;
      var marca = ""; MARCAS.forEach(function (x) { if (!marca && x[0].test(d.model)) marca = x[1]; });
      return (marca ? marca + " " : "") + d.model + " · " + d.platform + " " + String(d.platformVersion || "").split(".")[0] + " · " + nav + (instalada ? " (app)" : "");
    }).catch(function () { return desc; });
  }
  function pantallaLogin(msg) {
    app.textContent = ""; detenerSondeo();
    var w = h("div", "login");
    var img = h("img"); img.src = "/gallo-oro.png"; img.alt = ""; w.appendChild(img);
    app.appendChild(w);
    if (!CODIGO) {
      w.appendChild(h("h1", null, "Equipo no vinculado"));
      w.appendChild(h("p", null, msg || "Para usar el panel del salón, abre el enlace que te dio el administrador."));
      return;
    }
    w.appendChild(h("h1", null, "Vincular este equipo"));
    if (msg) w.appendChild(h("p", "err", msg));
    var info = h("p", null, "Detectando el equipo…"); w.appendChild(info);
    var err = h("p", "err");
    if (esIOS && !instalada) {
      info.textContent = "En iPhone o iPad, primero instálalo: toca Compartir (□↑) → “Agregar a inicio”. Luego ábrelo desde el ícono nuevo y vincúlalo ahí.";
      w.appendChild(h("p", null, "Si lo vinculas aquí en Safari, el ícono de inicio no quedará vinculado y necesitarás un enlace nuevo."));
      w.appendChild(btn("Vincular aquí de todas formas", "link", function () { this.remove(); paso(); }));
      w.appendChild(err);
      return;
    }
    paso();
    function paso() {
      describirEquipo().then(function (eq) {
        info.textContent = "Equipo detectado: " + eq + ". Este enlace solo funciona en UN equipo: si lo vinculas aquí, no servirá en otro.";
        var b = btn("Vincular este equipo", "btn prim", function () {
          b.disabled = true; b.textContent = "Vinculando…"; err.textContent = ""; audio();
          api({ mz: "vincular", codigo: CODIGO, equipo: eq }).then(function (r) {
            if (!r.ok) { err.textContent = r.error; b.remove(); return; }
            S.t = r.t; S.mozo = r.mozo; guardar(K.t, r.t); guardar(K.mozo, r.mozo); guardar("pg-mozo-equipo", eq);
            if (r.mozo.rol && r.mozo.rol !== "mozo") { location.reload(); return; }   // cajero, repartidor o cocina: se carga su app
            iniciar(); toast("✓ Equipo vinculado a " + r.mozo.nombre, "ok");
          }).catch(function () { b.disabled = false; b.textContent = "Vincular este equipo"; err.textContent = "Sin conexión. Intenta de nuevo."; });
        });
        b.style.minWidth = "260px";
        w.appendChild(b); w.appendChild(err);
      });
    }
  }
  function salir(mensaje) {
    if (embed) {
      if (errorEmbed) return;
      errorEmbed = mensaje || "El acceso al panel operativo venció.";
      S.t = ""; S.mozo = null; memoria = Object.create(null);
      detenerSondeo(); cerrarModal();
      embed.error(errorEmbed);
      return;
    }
    if (LOCAL) {
      try { localStorage.removeItem(K_CACHE); localStorage.removeItem("pg-local-tablero"); } catch (e) {}
    }
    S.t = ""; S.mozo = null; guardar(K.t, ""); guardar(K.mozo, null);
    cerrarModal(); pantallaLogin("Este equipo fue desvinculado por el administrador. Pide un enlace nuevo.");
  }

  /* =========================== SONDEO (cada 5 s con la app a la vista; en segundo plano se pausa) ===========================
     Barato: se manda la versión de los pedidos (v); si nada cambió el servidor responde "igual" sin leer las hojas. */
  var timer = null, avisosVistos = {}, ultimoPitido = 0, listosVistos = null, olvVistas = {}, ultimoOlv = 0, igualesSeguidos = 0;
  function textoAlerta(m) {
    var a = m.alerta; if (!a) return "";
    return a.tipo === "listo" ? "Mesa " + m.mesa + ": pedido #" + a.numero + " listo hace " + a.min + " min sin entregar" : "Mesa " + m.mesa + ": " + a.min + " min sentados sin pedir";
  }
  function detenerSondeo() { clearTimeout(timer); timer = null; }
  var leyendoEstado = false, sondeoPendiente = false;
  function pedirSondeo() { sondeoPendiente = true; sondear(); }
  function sondear() {
    if (leyendoEstado) { sondeoPendiente = sondeoPendiente || !S.v; return; }
    sondeoPendiente = false;
    detenerSondeo();
    if (!S.t) return;
    leyendoEstado = true;
    var cubiertas = confirmadas.slice(), token = S.t;
    api({ mz: "estado", t: token, v: cubiertas.length ? "" : S.v }).then(function (r) {
      if (token !== S.t) return;
      if (!r.ok) throw new Error(r.error);
      S.desfase = r.ahora - Date.now(); S.recibido = Date.now(); S.sinEstado = false;
      S.horario = r.horario; if (!embed) S.mozo = r.mozo || S.mozo; S.turno = r.turno || S.turno;
      if (r.diaIso) { S.diaIso = r.diaIso; revisarDiaCarros(r.diaIso); }
      if (r.igual) igualesSeguidos++;
      else {
        igualesSeguidos = 0;
        confirmadas = confirmadas.filter(function (it) { return cubiertas.indexOf(it) < 0; });
        S.v = r.v; S.mesas = r.mesas || []; S.avisos = r.avisos || [];
        S.externos = r.externos || []; if (r.metodosExt && r.metodosExt.length) S.metodosExt = r.metodosExt;
        if (!S.pestElegida) elegirPestInicial();
        if (r.metodos && r.metodos.length) S.metodos = r.metodos;
        if (r.comprobantes) S.comprobantes = r.comprobantes;
        if (r.cobro && typeof r.cobro === "object") { COBRO = r.cobro; guardar(K_COBRO, COBRO); }
        if (Array.isArray(r.nc)) { NC = {}; r.nc.forEach(function (id) { NC[id] = 1; }); guardar("pg-mozo-nc", r.nc); }
        if (r.cargos) {
          var antes = JSON.stringify(CARGOS);
          aplicarCargos(r.cargos); guardar(K_CARGOS, r.cargos);
          if (antes !== JSON.stringify(CARGOS) && document.querySelector(".prods:not(.lt-prods)") && !capa.classList.contains("on") && !S.q) { pintarChipsSecs(); pintarProductos(); }
        }
        if (S.mesa) { var mm = mesaDe(S.mesa); S.cuenta = mm ? cuentaDeMesa(mm) : S.cuenta; }
        // copia local: al volver a abrir la app se ve el salón al instante (luego se actualiza)
        guardar(K_CACHE, { formato: 1, v: r.v, mozo: yo(), ts: Date.now(), desfase: S.desfase, mesas: S.mesas, avisos: S.avisos, metodos: S.metodos,
          comprobantes: S.comprobantes || null, horario: S.horario, turno: S.turno, externos: S.externos, metodosExt: S.metodosExt, diaIso: S.diaIso });
      }
      if (r.agotados) agotadosBase = r.agotados;
      if (proyectarAgotados() && document.querySelector(".prods:not(.lt-prods)") && !capa.classList.contains("on")) pintarProductos();
      revisarAlertas();
      if (LOCAL && LOCAL.alSondear) { try { LOCAL.alSondear(r); } catch (e) { console.error(e); } }
      refrescar();
      if (salonAbierto) renderConCola(pintarSalonModal);
    }).catch(function (e) {
      if (!S.t) return;
      if (LOCAL && !S.recibido) { S.sinEstado = true; refrescar(); }
      else if (navigator.onLine !== false) toast("Sin conexión: reintentando…", "mal");
    }).then(function () {
      leyendoEstado = false;
      if (sondeoPendiente && S.t) { sondear(); return; }
      // cambios visibles en 5 s; si el salón lleva rato sin cambios, cada 8 s (al tocar algo vuelve a 5 s). En segundo plano no se consulta:
      // al volver a la app (visibilitychange) se consulta al instante.
      if (S.t && !document.hidden) timer = setTimeout(sondear, igualesSeguidos >= 6 && !capa.classList.contains("on") ? 8000 : 5000);
    });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { detenerSondeo(); return; }
    if (S.t) { igualesSeguidos = 0; sondear(); mantenerPantalla(); vaciarCola(); }
    if (swReg) try { swReg.update(); } catch (e) {}
  });
  document.addEventListener("pointerdown", function () { igualesSeguidos = 0; }, { passive: true });

  function minutosACierre() { return S.horario ? S.horario.cierraEn - (Date.now() - S.recibido) / 60000 : 0; }
  /* ---------- Imprimir comanda (restaurado 28-nov: el PR #15 lo había quitado por error; REGLA: no quitar) (la cuenta completa de la mesa sale en la impresora del local) ----------
     Va ANTES de cobrar: el botón grande es "Imprimir comanda"; después de imprimir, el principal pasa a ser "Cobrar".
     Mientras se manda dice "Imprimiendo…" y queda bloqueado para no imprimir doble. */
  var K_IMP = "pg-mozo-impresas", impresas = leer(K_IMP, {});
  function firmaCuenta(cu) { cu = cu || S.cuenta; return cu && cu.pedidos && cu.pedidos.length ? cu.pedidos.map(function (p) { return p.id || p.numero; }).join(",") + "|" + cu.total : ""; }
  function comandaImpresa(mesa, cu) {
    if (pendiente(/^pedircuenta$/, "mesa", mesa)) return true;
    if (S.avisos.some(function (a) { return String(a.mesa) === String(mesa) && a.motivo === "cuenta"; })) return true;
    var f = firmaCuenta(cu); return !!f && impresas[mesa] === f;
  }
  function marcarImpresa(mesa, cu) { impresas = leer(K_IMP, {}); impresas[mesa] = firmaCuenta(cu); guardar(K_IMP, impresas); }
  /* Piero 12-dic: al tocar «Imprimir comanda» sale AL INSTANTE «Enviado» (puede tomar unos segundos) con «Cobrar mesa» / «Aún no».
     No se espera al servidor. Si falla el envío o la impresora informa error, ventana «Error» con «Reintentar». */
  // Piero 13-dic: sin ventana «Cobrar mesa / Aún no»; solo la animación «Enviado». (Se mantiene la firma: la usa también el panel local.)
  function ventanaEnviado() {}
  function ventanaError(mesa, msg, reintentar, descartar) {
    abrirModal("Error", [h("p", "nota", (mesa ? "Mesa " + mesa + " · " : "") + (msg || "No se pudo completar la acción."))],
      [btn(descartar ? "Entendido" : "Cerrar", "btn", function () { cerrarModal(); if (descartar) descartar(); }),
        btn("Reintentar", "btn azul", function () { cerrarModal(); reintentar(); })]);
  }
  function imprimirComanda(mesa, sinConfirmar) {
    if (pendiente(/^pedircuenta$/, "mesa", mesa)) return;
    if (!sinConfirmar && carro().length && !confirm("Hay platos sin enviar a cocina en esta mesa. ¿Imprimir la comanda igual? (no se incluyen)")) return;
    var otra = sinConfirmar || comandaImpresa(mesa);
    if (!sinConfirmar && otra && !confirm("La comanda de la mesa " + mesa + " ya se mandó a imprimir. ¿Imprimirla otra vez?")) return;
    var cuenta = cuentaMesaVisible(S.cuenta, mesa);
    optimista({ mz: "pedircuenta", t: S.t, mesa: mesa, otra: !!otra }, "Enviado", null, function (r) {
      marcarImpresa(mesa, r.cuenta || cuentaMesaVisible(String(S.mesa) === String(mesa) ? S.cuenta : null, mesa) || cuenta);
      if (!r.repetido) esperarComanda(mesa, function () { imprimirComanda(mesa, true); });
    });
  }

  /* En segundo plano: si la impresora informa error, ventana «Error» con «Reintentar». Si sale bien, no molesta. */
  var esperandoCom = {};
  function esperarComanda(mesa, reintentar) {
    if (esperandoCom[mesa]) return;
    var desde = Date.now() - 2000, fin = Date.now() + 90000; esperandoCom[mesa] = true;
    (function paso() {
      api({ mz: "comandaestado", t: S.t, mesa: mesa, desde: desde }).then(function (r) {
        var x = r && r.r && r.r.estado ? r.r : r;
        if (x && x.estado === "impreso") { delete esperandoCom[mesa]; return; }
        if (x && x.estado === "fallido") { delete impresas[mesa]; guardar(K_IMP, impresas); delete esperandoCom[mesa]; ventanaError(mesa, x.error || "No se imprimió la comanda", reintentar); return; }
        if (Date.now() < fin) setTimeout(paso, 3000); else delete esperandoCom[mesa];
      }).catch(function () { if (Date.now() < fin) setTimeout(paso, 5000); else delete esperandoCom[mesa]; });
    })();
  }
  function botonImprimir(extra) {
    var mesa = S.mesa;
    if (pendiente(/^pedircuenta$/, "mesa", mesa)) return h("span", "vacio", "En cola de impresión");
    if (comandaImpresa(mesa)) return btn("✓ Comanda impresa · reimprimir", "btn peq impresa " + (extra || ""), function () { imprimirComanda(mesa); });
    return btn("Imprimir comanda", "btn imprimir " + (extra || ""), function () { imprimirComanda(mesa); });
  }  /* personas por mesa: según sus sillas, con un margen de +20 % (mínimo 2 sillas más). Sin sillas: hasta 12. */
  function maxPersonas(m) { var s = m && Number(m.sillas) > 0 ? Math.floor(Number(m.sillas)) : 0; return s ? s + Math.max(2, Math.ceil(s * 0.2)) : 12; }
  /* QR de mesa seguro (servidor v77): m.qr = {codigo, aprobada, vence, porAprobar:[n.º del día]} o null */
  function qrPendiente(m) { return !!(m && m.qr && (!m.qr.aprobada || (m.qr.porAprobar && m.qr.porAprobar.length))); }
  function qrAprobar(mesa, b) {
    return optimista({ mz: "qraprobar", t: S.t, mesa: mesa }, "Mesa confirmada");
  }
  function qrPedido(x, op, mesa) {
    optimista({ mz: "qrpedido", t: S.t, id: x.id, mesaCola: String(mesa), op: op }, op === "aprobar" ? "Pedido aprobado" : "Pedido rechazado");
  }
  /* bloque del QR dentro de la mesa: código de 4 dígitos y, si hace falta, «✓ Hay gente en la mesa» */
  function bloqueQr(m) {
    if (!m || !m.qr) return null;
    var w = h("div", "qr-mz"), q = m.qr;
    w.appendChild(h("span", "qr-mz__cod", "Código QR " + (q.codigo || "····")));
    if (qrPendiente(m)) {
      var n = (q.porAprobar || []).length;
      w.appendChild(h("span", "qr-mz__txt", n ? "⏳ " + n + (n === 1 ? " pedido del QR por aprobar" : " pedidos del QR por aprobar") + " (#" + q.porAprobar.join(", #") + ")" : "La abrió un celular: confirma que hay gente"));
      var b = btn("✓ Hay gente en la mesa", "btn ok qr-mz__b", function () { qrAprobar(m.mesa, b); });
      w.appendChild(b);
      (q.porAprobarIds || []).forEach(function (x) {   // cada pedido del QR: aprobar o rechazar (servidor v79: mz 'qrpedido')
        var f = h("div", "qr-mz__ped"); f.appendChild(h("b", null, "#" + x.n));
        var ba = btn("✓ Aprobar", "btn peq ok", function () { qrPedido(x, "aprobar", m.mesa); }), br = btn("✗ Rechazar", "btn peq", function () {
          if (!confirm("¿Rechazar el pedido #" + x.n + " del QR? No va a cocina ni a la cuenta.")) return; qrPedido(x, "rechazar", m.mesa); });
        f.appendChild(ba); f.appendChild(br); w.appendChild(f);
      });
    }
    return w;
  }
  function revisarAlertas() {
    // mesas que llaman: suena al llegar un aviso nuevo y repite cada 30 s mientras haya pendientes
    // solo suenan las de MIS mesas (o sin mozo); si nadie atiende en 2 minutos, suena para todos
    var paraMi = S.avisos.filter(function (a) { return !a.silencioso && (esLocalRol() || !a.para || a.para === yo() || Date.now() + S.desfase - a.ts > 120000) && !(S.mozo && a.detalle === "Pedida por " + S.mozo.nombre); });
    var nuevos = paraMi.filter(function (a) { return !avisosVistos[a.id]; });
    paraMi.forEach(function (a) { avisosVistos[a.id] = true; });
    if (nuevos.length || (paraMi.length && Date.now() - ultimoPitido > 30000)) { pitar(3, 988); ultimoPitido = Date.now(); }
    // pedidos que la cocina marcó "Listo" en mis mesas
    var listos = [];
    S.mesas.forEach(function (m) {
      if (!esMia(m)) return;
      (m.pedidos || []).forEach(function (p) { if (p.estado === "Listo" && p.falta) listos.push({ k: p.id, m: m.mesa, n: p.numero }); });
    });
    if (listosVistos) {
      var nl = listos.filter(function (x) { return !listosVistos[x.k]; });
      if (nl.length) { pitar(2, 1320); toast("Mesa " + nl[0].m + ": pedido #" + nl[0].n + " listo para servir", "ok"); }
    } else listosVistos = {};
    listos.forEach(function (x) { listosVistos[x.k] = true; });
    // mesas olvidadas (solo las mías): suena al aparecer y repite cada 2 minutos
    var olv = S.mesas.filter(function (m) { return m.alerta && esMia(m); });
    var nuevasOlv = olv.filter(function (m) { var k = m.mesa + m.alerta.tipo + (m.alerta.numero || ""); if (olvVistas[k]) return false; olvVistas[k] = true; return true; });
    if (nuevasOlv.length || (olv.length && Date.now() - ultimoOlv > 120000)) { if (olv.length) { pitar(3, 740); ultimoOlv = Date.now(); } }
    // cierre de cocina: un aviso a los 30 y otro a los 15 minutos (una vez por día)
    var hz = S.horario; if (!hz || !hz.cocina) return;
    var hoy = new Date(Date.now() + S.desfase - 5 * 3600000).toISOString().slice(0, 10), hechas = leer(K.alertas, {});
    if (hechas.dia !== hoy) hechas = { dia: hoy };
    [30, 15].forEach(function (m) {
      if (hz.cierraEn <= m && hz.cierraEn > m - 10 && !hechas[m]) {
        hechas[m] = true; pitar(4, 660);
        toast("La cocina cierra en " + Math.round(hz.cierraEn) + " minutos (" + hz.cierra + "). Avisa a tus mesas.", "mal");
      }
    });
    guardar(K.alertas, hechas);
  }

  /* =========================== PINTAR =========================== */
  var K_CACHE = "pg-mozo-cache";
  function usarCopiaLocal() {
    var c = leer(K_CACHE, null);
    if (!c || (c.formato && c.formato !== 1) || c.mozo !== yo() || Date.now() - c.ts > 6 * 3600000 || S.mesas.length) return;
    S.mesas = c.mesas || []; S.avisos = c.avisos || []; S.desfase = c.desfase || 0; S.recibido = c.ts;
    if (c.metodos && c.metodos.length) S.metodos = c.metodos;
    if (c.comprobantes) S.comprobantes = c.comprobantes;
    S.horario = c.horario || null; S.turno = c.turno || S.turno;
    S.externos = c.externos || []; S.metodosExt = c.metodosExt || null; S.diaIso = c.diaIso || "";
  }
  function iniciar() {
    usarCopiaLocal();
    if (S.diaIso) revisarDiaCarros(S.diaIso);   // con la copia local del último día visto; el sondeo confirma el día real del servidor
    else if (leer(K.carrosDia, "") && Date.now() - ((leer(K_CACHE, null) || {}).ts || 0) > 20 * 3600000) revisarDiaCarros(diaActual());
    if (S.recibido) elegirPestInicial();
    app.textContent = "";
    if (fotos === false) document.body.classList.add("sinfotos");
    mantenerPantalla();
    pintar(); sondear(); cargarNombres();
    vaciarCola(); window.addEventListener("online", function () { esperaCola = {}; vaciarCola(); pedirSondeo(); estadoCola(); });
    window.addEventListener("offline", estadoCola);
  }
  var modalPedido = false;
  function pintar() { return renderConCola(pintarBase); }
  function pintarBase() {
    if (!S.t) return;
    var scrollProds = (document.querySelector(".prods:not(.lt-prods)") || {}).scrollTop, scrollWin = window.scrollY;
    app.textContent = "";
    document.body.classList.toggle("en-carta", S.vista === "carta" && !!S.mesa);   // el botón de pedido rápido (micrófono) solo se ve dentro de una mesa
    if (!(LOCAL && embed)) app.appendChild(barraSuperior());
    var av = barraAvisos(); app.appendChild(av);
    var main = h("main"); app.appendChild(main);
    var hz = S.horario;
    if (LOCAL) {   // panel local: no depende del horario de cocina ni del turno (tienda, comprobantes y cobros a cualquier hora)
      if (S.vista === "carta" && S.mesa) {
        if (embed) {
          var controles = barraSuperior().querySelectorAll(".top__volver,.top__mesa,.top__bus");
          var fila = h("div", "lc-carta-controles");
          controles.forEach(function (n) { fila.appendChild(n); });
          fila.firstChild.setAttribute("aria-label", "Volver");
          fila.appendChild(btn("Ver pedido", "btn lc-ver-pedido", abrirPedidoCelular));
          if (esPseudo(S.mesa)) {
            var continuar = btn("Continuar", "btn azul lc-ver-pedido lc-continuar", function () {
              formExterno(S.mesa === DL ? "delivery" : "recojo");
            });
            continuar.hidden = !unidades(); fila.appendChild(continuar);
          }
          main.appendChild(fila);
        }
        main.appendChild(vistaCarta());
      }
      else { if (!S.pestElegida) elegirPestInicial(); LOCAL.pintar(main); ultimaFirmaPest = LOCAL.firma(); }
      LOCAL.despues(main);
    }
    else if (rolExt()) { guardar(K.mozo, S.mozo); location.reload(); return; }   // cocina, caja o reparto: su propio panel, todo el día (sin horario ni turno)
    else if (hz && !hz.panel) main.appendChild(vistaCerrado());
    else if (S.turno && !S.turno.trabaja) main.appendChild(vistaSinTurno());
    else {
      var mp = mapaSalon(); if (mp) main.appendChild(mp);   // mapa desplegable del salón: en todas las vistas
      main.appendChild(S.vista === "carta" && S.mesa ? vistaCarta() : vistaPrincipal());
    }
    // altura de los avisos (y del mapa) para que no tapen el contenido
    requestAnimationFrame(function () { document.documentElement.style.setProperty("--avisos", av.offsetHeight + "px"); medirMapa(); });
    var p = document.querySelector(".prods:not(.lt-prods)"); if (p && scrollProds) p.scrollTop = scrollProds;
    if (scrollWin) window.scrollTo(0, scrollWin);
  }
  /* En la carta solo se actualizan la hora, los avisos y (si cambió) la cuenta: así no se pierde lo que el mozo
     está escribiendo ni dónde estaba de la carta. En la vista de mesas se redibuja todo. */
  var ultimaCocina = null, ultimaMesaN = "";
  function firmaMesa(m) { return m ? [m.n, m.total, m.saldo, m.pagado, m.porServir, m.estado, m.atiende ? m.atiende.id : "", m.personas, (m.unidas || []).join("+"), m.alerta ? m.alerta.tipo + m.alerta.min : "",
    (m.pedidos || []).map(function (p) { return p.id + p.estado + p.falta + (p.lineas || []).length; }).join(",")].join("|") : "-"; }
  function refrescar() { return renderConCola(refrescarBase); }
  function refrescarBase() {
    var carta = document.querySelector(".carta:not(.lt-carta)");
    if (!(S.vista === "carta" && S.mesa && carta && S.horario && (S.horario.panel || LOCAL) && !(S.turno && !S.turno.trabaja))) {
      // no redibujar mientras escribe en un campo o hay una ventana abierta (se redibuja al cerrarla)
      var ae = document.activeElement;
      if (capa.classList.contains("on") || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) { S.redibujar = true; return; }
      if (LOCAL && S.vista === "mesas") {   // panel local: solo se repinta si cambió lo que muestra la pestaña actual
        var fl = LOCAL.firma();
        if (fl === ultimaFirmaPest) { parcheCabecera(); return; }
        pintar(); return;
      }
      if (S.vista === "mesas" && S.pest !== "mesas" && document.querySelector("main > .pest")) {   // «Todos» y «Para llevar»: solo si cambió algo
        var f = firmaPest();
        if (f === ultimaFirmaPest) { parcheCabecera(); return; }
        ultimaFirmaPest = f; pintar(); return;
      }
      if (parchearSalon()) return;   // solo se repinta lo que cambió (mesas, por servir, avisos, mapa)
      ultimaCocina = null; pintar(); return;
    }
    var nuevo = barraSuperior(), hv = document.querySelector(".top .top__hora"), hn = nuevo.querySelector(".top__hora");
    if (hv && hn) hv.replaceWith(hn); else if (hn) { var yo = document.querySelector(".top .top__yo"); if (yo) yo.parentNode.insertBefore(hn, yo); }
    var av = document.querySelector(".avisos"), avn = barraAvisos();
    if (av) { av.replaceWith(avn); document.documentElement.style.setProperty("--avisos", avn.offsetHeight + "px"); }
    var mpv = document.querySelector("main > .mapa"), mpn = mapaSalon();
    if (mpv && mpn) { mpv.replaceWith(mpn); medirMapa(); }
    var m = S.mesas.filter(function (x) { return String(x.mesa) === String(S.mesa); })[0];
    var firma = firmaMesa(m);
    var escribiendo = document.activeElement && document.activeElement.closest && document.activeElement.closest(".orden");
    if (firma !== ultimaMesaN && !escribiendo) pintarOrden();
    else if (ultimaCocina !== null && ultimaCocina !== faseMesa() && !escribiendo) pintarOrden();
    ultimaMesaN = firma; ultimaCocina = faseMesa();
  }

  var ultimaFirmaPest = "";
  function firmaPest() { return [S.pest, S.v, S.filtroT, S.mapaDel, S.horario && S.horario.cocina, S.avisos.length].join("|"); }
  function parcheCabecera() {
    var nb = barraSuperior(), hv = document.querySelector(".top .top__hora"), hn = nb.querySelector(".top__hora");
    if (hv && hn && hv.outerHTML !== hn.outerHTML) hv.replaceWith(hn);
    var av = document.querySelector(".avisos"), avn = barraAvisos();
    if (av && av.outerHTML !== avn.outerHTML) { av.replaceWith(avn); document.documentElement.style.setProperty("--avisos", avn.offsetHeight + "px"); }
    var mpv = document.querySelector("main > .mapa"), mpn = mapaSalon();
    if (mpv && mpn && mpv.outerHTML !== mpn.outerHTML) { mpv.replaceWith(mpn); medirMapa(); }
  }
  /* Repintado parcial de la vista de mesas: se arma la vista nueva en memoria y solo se reemplazan las piezas cuyo HTML cambió.
     Si cambió la estructura (otras mesas visibles, otro orden, aparece/desaparece una sección) devuelve false y se repinta todo. */
  function parchearSalon() {
    if (S.vista !== "mesas" || !S.recibido || S.pest !== "mesas") return false;
    var main = document.querySelector("main"), salon = main && main.querySelector(":scope > .salon");
    var hz = S.horario;
    if (!salon || (hz && !hz.panel) || (S.turno && !S.turno.trabaja)) return false;
    var nuevo = vistaMesas();
    if (nuevo.dataset.estr !== salon.dataset.estr) return false;
    function cambiar(v, n) { if (v && n && v.outerHTML !== n.outerHTML) v.replaceWith(n); }
    cambiar(salon.querySelector(".salon__cab"), nuevo.querySelector(".salon__cab"));
    var gv = salon.querySelector(".mesas, .plano"), gn = nuevo.querySelector(".mesas, .plano");
    if (gv && gn) [].slice.call(gn.children).forEach(function (n) {
      var v = n.dataset.k && gv.querySelector('[data-k="' + n.dataset.k.replace(/"/g, "") + '"]');
      if (v) cambiar(v, n);
    });
    cambiar(salon.querySelector(".llevar-sec"), nuevo.querySelector(".llevar-sec"));
    cambiar(salon.querySelector(".servir"), nuevo.querySelector(".servir"));
    var nb = barraSuperior(), hv = document.querySelector(".top .top__hora"), hn = nb.querySelector(".top__hora");
    if (hv && hn) hv.replaceWith(hn);
    var av = document.querySelector(".avisos"), avn = barraAvisos();
    if (av && av.outerHTML !== avn.outerHTML) { av.replaceWith(avn); document.documentElement.style.setProperty("--avisos", avn.offsetHeight + "px"); }
    var mpv = document.querySelector("main > .mapa"), mpn = mapaSalon();
    if (mpv && mpn && mpv.outerHTML !== mpn.outerHTML) { mpv.replaceWith(mpn); medirMapa(); }
    return true;
  }

  function barraSuperior() {
    var t = h("header", "top"), hz = S.horario;
    if (S.vista === "carta" && S.mesa) {
      t.appendChild(btn("‹", "top__volver", function () { if (esPseudo(S.mesa) && !(LOCAL && embed)) { S.pest = "llevar"; } S.vista = "mesas"; S.q = ""; pintar(); window.scrollTo(0, 0); }));
      var m = btn("", "top__mesa", function () { if (!esPseudo(S.mesa)) elegirMesa(); });
      m.appendChild(document.createTextNode(etiquetaMesa(S.mesa))); if (!esPseudo(S.mesa)) m.appendChild(h("small", null, "▾"));
      t.appendChild(m);
      t.appendChild(btn("☰", "top__cats", menuCategorias));
      var bus = h("input", "top__bus"); bus.type = "search"; bus.placeholder = "Buscar plato…"; bus.value = S.q;
      bus.addEventListener("input", function () { S.q = bus.value; pintarProductos(); });
      t.appendChild(bus);
    } else {
      t.appendChild(h("b", "top__marca", "Pasta Gallo")); t.appendChild(h("span", "esp"));
    }
    if (hz && hz.panel) {
      var min = minutosACierre(), txt, cls = "top__hora";
      if (hz.cocina) { txt = "Cocina hasta " + hz.cierra; if (min <= 30) { txt = "Cocina cierra en " + Math.max(1, Math.round(min)) + " min"; cls += min <= 15 ? " urge" : " aviso"; } }
      else if (hz.cocinaEn) txt = "Cocina abre " + hz.abre;
      else if (hz.fase === "solo_llevar_cocina") { txt = "Cocina: solo para llevar hasta " + (hz.llevarHasta || ""); cls += " urge"; }
      else if (hz.fase === "solo_no_cocina") { txt = "Sin cocina · hasta " + (hz.todoHasta || "00:00"); cls += " aviso"; }
      else txt = "Cocina cerrada";
      t.appendChild(h("span", cls, txt));
    }
    if (LOCAL && LOCAL.top) LOCAL.top(t);
    t.appendChild(btn(S.mozo ? S.mozo.nombre : "Menú", "top__yo", menuYo));
    return t;
  }

  function barraAvisos() {
    var w = h("div", "avisos"), hz = S.horario;
    S.avisos.filter(function (a) { return !a.silencioso; }).sort(function (a, b) { return a.ts - b.ts; }).forEach(function (a) {   // la cuenta que pidió un mozo no genera alerta
      var otro = a.para && a.para !== yo();
      var d = h("div", "av" + (a.motivo === "cuenta" ? " cuenta" : "") + (otro ? " otro" : ""));
      d.appendChild(h("span", null, "Mesa " + a.mesa + " · " + (a.motivo === "cuenta" ? "Cuenta" : "Llama") + (a.detalle ? " (" + a.detalle + ")" : "") + " · " + a.hora + (otro ? " · de " + a.paraNombre : "")));
      if (a.division && a.division.length > 1) d.firstChild.textContent += " · dividir en " + a.division.length;
      if (a.motivo === "cuenta") d.appendChild(btn("Cobrar", "", function () { abrirMesa(a.mesa, function () { cobrar(a.detalle, false, a.division); }); }));
      d.appendChild(btn("✓ Atendido", a.motivo === "cuenta" ? "sec" : "", function () { atender(a); }));
      w.appendChild(d);
    });
    S.mesas.filter(function (m) { return m.alerta && esMia(m); }).forEach(function (m) {
      var d = h("div", "av olvido");
      d.appendChild(h("span", null, "⏰ " + textoAlerta(m)));
      d.appendChild(btn("Ver", "", function () { tocarMesa(m); }));
      w.appendChild(d);
    });
    if (hz && hz.panel && !hz.cocina && !hz.cocinaEn) {
      w.appendChild(h("div", "av cerrada", hz.fase === "solo_llevar_cocina" ? "La cocina para mesas cerró. Hasta las " + (hz.llevarHasta || "") + " puedes pedir platos de cocina solo PARA LLEVAR (en la misma cuenta de la mesa); bebidas y productos sin cocina hasta las " + (hz.todoHasta || "00:00") + "."
        : hz.fase === "solo_no_cocina" ? "Cocina cerrada. Hasta las " + (hz.todoHasta || "00:00") + " solo bebidas y productos que no pasan por cocina." : "Cocina cerrada. Puedes cobrar mesas hasta las " + (hz.local || "") + "."));
    } else if (hz && hz.cocina && minutosACierre() <= 30) {
      var m = Math.max(1, Math.round(minutosACierre()));
      w.appendChild(h("div", "av cocina", "Cocina cierra en " + m + " min (" + hz.cierra + "): pregunta a tus mesas si desean algo más."));
    }
    return w;
  }
  function atender(a) {
    optimista({ mz: "atender", t: S.t, id: a.id }, "Aviso atendido");
  }

  function menuYo() {
    var c = h("div", "menu-yo");
    c.appendChild(btn((fotos === false ? "Mostrar fotos de los platos" : "Ocultar fotos (más rápido)"), "", function () {
      fotos = fotos === false; guardar(K.fotos, fotos); document.body.classList.toggle("sinfotos", fotos === false); cerrarModal();
    }));
    c.appendChild(btn("Marcar agotados", "", function () { cerrarModal(); ventanaAgotados(); }));
    c.appendChild(btn("Mi turno de hoy (cobros y propinas)", "", miTurno));
    c.appendChild(btn("Probar sonido", "", function () { audio(); pitar(2); }));
    c.appendChild(btn("Actualizar ahora", "", function () { cerrarModal(); S.v = ""; sondear(); }));
    if (!embed) c.appendChild(h("p", "vacio", "Este equipo: " + (leer("pg-mozo-equipo", "") || "vinculado") + ". Para usarlo con otro mozo, el administrador debe desvincularlo."));
    abrirModal(S.mozo ? S.mozo.nombre : "Menú", [c]);
  }

  /* ---------- cerrado ---------- */
  function vistaCerrado() {
    var w = h("div", "cerrado"), hz = S.horario || {};
    w.appendChild(h("h2", null, "Cerrado"));
    w.appendChild(h("p", null, hz.abre ? "Hoy la cocina atiende de " + hz.abre + " a " + hz.cierra + "." : "Hoy no hay atención."));
    var abiertas = S.mesas.filter(function (m) { return m.n; });
    if (abiertas.length) {
      w.appendChild(h("p", null, "Quedan mesas con cuenta abierta:"));
      var f = h("div", "fila");
      abiertas.forEach(function (m) { f.appendChild(btn("Cobrar mesa " + m.mesa + " · " + soles(m.total), "btn azul", function () { abrirMesa(m.mesa, function () { cobrar(); }); })); });
      w.appendChild(f);
    }
    return w;
  }

  /* ---------- sin turno hoy ---------- */
  function vistaSinTurno() {
    var w = h("div", "cerrado");
    w.appendChild(h("h2", null, "Hoy no tienes turno"));
    w.appendChild(h("p", null, "Este panel solo se puede usar en tus días de trabajo. Si hoy sí vienes, pide al administrador que te active hoy (panel → Mozos → “Hoy sí viene”)."));
    if (S.turno && S.turno.mozos && S.turno.mozos.length) w.appendChild(h("p", null, "Hoy atiende: " + S.turno.mozos.map(function (m) { return m.nombre; }).join(", ") + "."));
    return w;
  }
  function miTurno() {
    var c = h("div", "turno"); c.appendChild(PG_SPINNER(h("p", "vacio")));
    abrirModal("Mi turno de hoy", [c]);
    api({ mz: "resumen", t: S.t }).then(function (r) {
      c.textContent = "";
      if (!r.ok) { c.appendChild(h("p", "err", r.error || "No se pudo leer.")); return; }
      var g = h("div", "kpis");
      [["Mesas cobradas", String(r.mesas)], ["Ventas", soles(r.ventas)], ["Propinas", soles(r.propinaTotal)]].forEach(function (k) {
        var d = h("div", "kpi"); d.appendChild(h("b", null, k[1])); d.appendChild(h("span", null, k[0])); g.appendChild(d);
      });
      c.appendChild(g);
      var met = Object.keys(r.porMetodo);
      if (met.length) {
        c.appendChild(h("div", "lbl", "Por método"));
        met.forEach(function (m) { var f = h("div", "fila-t"); f.appendChild(h("span", null, m)); f.appendChild(h("span", null, soles(r.porMetodo[m]) + (r.propinas[m] ? " · propina " + soles(r.propinas[m]) : ""))); c.appendChild(f); });
      } else c.appendChild(h("p", "vacio", "Todavía no cobraste mesas hoy."));
      if (r.cobros && r.cobros.length) {
        c.appendChild(h("div", "lbl", "Mis cobros de hoy · toca ✏️ si pagaron con otro método"));
        r.cobros.forEach(function (x) {
          var f = h("div", "fila-t cobro-h");
          f.appendChild(h("span", null, x.hora + " · Mesa " + x.mesa));
          f.appendChild(h("span", null, x.metodo + " · " + soles(x.monto) + (x.propina ? " + " + soles(x.propina) : "")));
          if (!x.liquidado) f.appendChild(btn("✏️", "btn peq", function () { cambiarMetodo(x, r.metodos || S.metodos); }));
          c.appendChild(f);
        });
      }
      c.appendChild(h("p", "vacio", "Las propinas por Yape, Plin y tarjeta te las paga el negocio; la de efectivo ya la tienes."));
    }).catch(function () { c.textContent = ""; c.appendChild(h("p", "err", "Sin conexión.")); });
  }

  function cambiarMetodo(x, metodos) {
    var g = h("div", "metodos-c");
    metodos.forEach(function (mt) {
      g.appendChild(btn(mt, "btn" + (mt === x.metodo ? " prim" : ""), function () {
        if (mt === x.metodo) { cerrarModal(); return; }
        var anterior = x.metodo;
        optimista({ mz: "metodo", t: S.t, id: x.id, metodo: mt }, "Método actualizado", function () {
          x.metodo = mt;
          cerrarModal();
        }, null, function () { x.metodo = anterior; });
      }));
    });
    abrirModal("Método de pago · Mesa " + x.mesa, [h("p", "vacio", x.hora + " · " + soles(x.monto) + (x.propina ? " + propina " + soles(x.propina) : "") + " · ahora: " + x.metodo), g]);
  }

  /* ---------- mesas ---------- */
  var TXT_ESTADO = { libre: "Libre", sentada: "Sentados · sin pedido", cocina: "En cocina", listo: "Listo para servir", servida: "Servida", llama: "Llama", cuenta: "Cuenta solicitada", unida: "Unida" };
  function estadoMesa(m) {
    if (m.estado === "unida") return "unida";
    var av = S.avisos.filter(function (a) { return String(a.mesa) === String(m.mesa); });
    if (av.some(function (a) { return a.motivo === "mozo"; })) return "llama";
    if (av.some(function (a) { return a.motivo === "cuenta"; })) return "cuenta";
    return m.estado || (m.n ? "cocina" : "libre");
  }
  function botonMesa(m, cls) {
    var e = estadoMesa(m), d = duenio(m), mia = esMia(m);
    var b = btn("", "mesa " + e + (mia ? "" : " ajena") + (d && d.id === yo() && m.estado !== "libre" ? " suya" : "") + (m.alerta ? " olvidada" : "") + (cls ? " " + cls : ""), function () { tocarMesa(m); });
    b.dataset.k = m.mesa;
    b.appendChild(h("b", null, (cls ? "" : m.llevar ? "" : "Mesa ") + (m.llevar ? (m.etiqueta || m.mesa) : m.mesa)));
    if (cls) { if (m.forma) b.classList.add("f-" + m.forma); return b; }
    var lin = e === "unida" ? "Unida a la mesa " + m.unidaA : (TXT_ESTADO[e] || "");
    if (m.estado !== "libre" && e !== "unida") lin += (lin ? " · " : "") + minDesde(m.ts) + " min";
    b.appendChild(h("span", "s", lin));
    if (m.unidas && m.unidas.length) b.appendChild(h("span", "uni", "+ mesa " + m.unidas.join(", ")));
    if (m.n) b.appendChild(h("span", "t", soles(m.total) + (m.porServir ? " · faltan " + m.porServir : "")));
    if (m.pagado > 0.009 && m.n) b.appendChild(h("span", "pag", "Pagado " + soles(m.pagado) + " · saldo " + soles(m.saldo)));
    if (m.personas) b.appendChild(h("span", "pers", m.personas + (m.personas === 1 ? " persona" : " personas")));
    if (m.alerta) b.appendChild(h("span", "olv", "⏰ " + m.alerta.min + " min"));
    if (qrPendiente(m)) b.appendChild(h("span", "olv qrp", "QR por aprobar"));
    if (variosMozos() || (d && d.id !== yo())) {
      if (m.atiende) b.appendChild(h("span", "who" + (mia ? " yo" : ""), (m.atiende.id === yo() ? "Tú" : m.atiende.nombre)));
      else if (m.estado !== "libre") b.appendChild(h("span", "who", "Sin mozo"));
      else if (m.zona) b.appendChild(h("span", "who zona", m.zona.id === yo() ? "Tu zona" : "Zona de " + m.zona.nombre));
    }
    var borr = (carros[m.mesa] || []).reduce(function (a, l) { return a + l.cant; }, 0);
    if (borr) b.appendChild(h("span", "borr", borr + " sin enviar"));
    return b;
  }
  /* orden del salón: primero MIS mesas ocupadas, luego las de otros mozos y al final las libres (solo cuando hay varios mozos) */
  function ordenarMesas(lista) {
    if (!variosMozos()) return lista;
    function rango(m) { return m.estado === "libre" ? 2 : (esMia(m) ? 0 : 1); }
    return lista.map(function (m, i) { return { m: m, i: i }; }).sort(function (a, b) { return (rango(a.m) - rango(b.m)) || (a.i - b.i); }).map(function (x) { return x.m; });
  }
  function vistaMesas() {
    var w = h("div", "salon");
    var activas = mesasSalon();
    if (!S.recibido) { w.appendChild(PG_SPINNER(h("p", "vacio"))); return w; }
    if (!activas.length) { w.appendChild(h("p", "vacio", "No hay mesas activas. Agrégalas en el panel principal → Mesas y QR.")); return w; }
    var solo = S.filtro === "mias" && variosMozos() && !esLocalRol();
    var ver = ordenarMesas(activas.filter(function (m) { return !solo || (duenio(m) && duenio(m).id === yo()) || (!duenio(m)); }));
    var ocup = activas.filter(function (m) { return m.estado !== "libre" && m.estado !== "unida"; }).length;
    var cab = h("div", "salon__cab");
    cab.appendChild(h("div", "titulo", ocup + " de " + activas.length + " ocupadas"));
    cab.appendChild(h("span", "esp"));
    if (variosMozos() && !esLocalRol()) cab.appendChild(segmento([["mias", "Solo mis mesas"], ["todas", "Todas"]], S.filtro === "mias" ? "mias" : "todas", function (v) { S.filtro = v; guardar(K.filtro, v); pintar(); }));
    var hayPlano = activas.some(function (m) { return m.x != null && m.y != null; });
    if (hayPlano) cab.appendChild(segmento([["grid", "▦"], ["plano", "Plano"]], S.vistaM, function (v) { S.vistaM = v; guardar(K.vistaM, v); pintar(); }));
    w.appendChild(cab);
    var cuerpo = h("div", "salon__cuerpo");
    if (hayPlano && S.vistaM === "plano") cuerpo.appendChild(plano(activas));
    else {
      var g = h("div", "mesas");
      ver.forEach(function (m) { g.appendChild(botonMesa(m)); });
      cuerpo.appendChild(g);
    }
    var ll = null;   // lo "para llevar" ya no está en el salón: tiene su propia pestaña
    var ps = porServir();
    if (ps) cuerpo.appendChild(ps);
    w.appendChild(cuerpo);
    // estructura: si cambia (otras mesas, otro orden, otra sección) se repinta todo; si no, solo lo que cambió (parchearSalon)
    w.dataset.estr = [S.filtro, S.vistaM, ver.map(function (m) { return m.mesa; }).join(","), ll ? ll.dataset.ids : "-", ps ? "s" : "-"].join("|");
    return w;
  }
  /* pedidos para llevar / barra (sin mesa): se abren con el nombre del cliente y se cobran como cualquier cuenta */
  function seccionLlevar(solo) {
    var abiertos = S.mesas.filter(function (m) { return m.activa && m.llevar && m.estado !== "libre" && (!solo || !duenio(m) || duenio(m).id === yo()); });
    abiertos.sort(function (a, b) { return (esMia(b) - esMia(a)) || (a.ts - b.ts); });
    var w = h("section", "llevar-sec");
    w.dataset.ids = abiertos.map(function (m) { return m.mesa; }).join(",") || "0";
    var cab = h("div", "llevar-sec__cab");
    cab.appendChild(h("h3", null, "Recojo / barra" + (abiertos.length ? " · " + abiertos.length : "")));
    cab.appendChild(h("span", "esp"));
    cab.appendChild(btn("Nuevo recojo", "btn peq", nuevoLlevar));
    w.appendChild(cab);
    if (!abiertos.length) { w.appendChild(h("p", "vacio", "Sin pedidos de recojo. Úsalo para clientes sin mesa: barra, recojo en el local o delivery propio.")); return w; }
    var g = h("div", "mesas llevar");
    abiertos.forEach(function (m) { g.appendChild(botonMesa(m)); });
    w.appendChild(g);
    return w;
  }
  function nuevoLlevar() { nuevoExterno(LL); }
  function segmento(ops, val, fn) {
    var s = h("div", "seg");
    ops.forEach(function (o) { s.appendChild(btn(o[1], o[0] === val ? "on" : "", function () { fn(o[0]); })); });
    return s;
  }
  /* plano del salón (se arma en el panel principal → Salón → ✏️ Acomodar plano) */
  function plano(activas) {
    var p = h("div", "plano");
    activas.forEach(function (m, i) {
      var x = m.x != null ? m.x : 7 + (i % 8) * 12.3, y = m.y != null ? m.y : 14 + Math.floor(i / 8) * 26;
      var b = botonMesa(m, "pm");
      b.style.left = x + "%"; b.style.top = y + "%";
      var e = estadoMesa(m), d = m.atiende;
      if (m.estado !== "libre") b.appendChild(h("small", null, (d ? (d.id === yo() ? "Tú" : d.nombre.split(" ")[0]) : "—") + (m.porServir ? " · " + m.porServir : "")));
      p.appendChild(b);
    });
    return p;
  }

  /* ---------- mapa del salón desplegable (en todas las vistas del mozo y en la caja de tienda) ----------
     Cerrado por defecto; recuerda si el mozo lo dejó abierto. Muestra cada mesa con su estado (libre / ocupada / llama /
     cuenta solicitada…), resalta las del mozo conectado y al tocar una abre su pedido. Reutiliza botonMesa() y plano(). */
  function miniMesa(m) {
    var e = estadoMesa(m), d = duenio(m), suya = d && d.id === yo() && m.estado !== "libre";
    var b = btn("", "mesa mini " + e + (esMia(m) ? "" : " ajena") + (suya ? " suya" : "") + (m.alerta ? " olvidada" : "") + (String(S.mesa) === String(m.mesa) && S.vista === "carta" ? " actual" : ""), function () { tocarMesa(m); });
    b.setAttribute("aria-label", "Mesa " + m.mesa + ": " + (TXT_ESTADO[e] || e).replace(/[^\wÁ-ú ·]/g, "").trim() + (suya ? " (tuya)" : ""));
    b.appendChild(h("b", null, m.mesa));
    var ic = e === "llama" ? "🙋" : e === "cuenta" ? "🧾" : e === "listo" ? "🔔" : e === "unida" ? "🔗" : e === "libre" ? "" : m.porServir ? String(m.porServir) : "●";
    if (ic) b.appendChild(h("small", null, ic));
    return b;
  }
  function mapaSalon() {
    var activas = mesasSalon();
    if (!S.recibido || !activas.length) return null;
    var w = h("section", "mapa" + (S.mapa ? " abierto" : ""));
    var ocup = activas.filter(function (m) { return m.estado !== "libre"; }).length;
    var llaman = activas.filter(function (m) { return estadoMesa(m) === "llama"; }).length, cuentas = activas.filter(function (m) { return estadoMesa(m) === "cuenta"; }).length;
    var propias = activas.filter(function (m) { var d = duenio(m); return d && d.id === yo() && m.estado !== "libre"; }).length;
    var cab = btn("", "mapa__cab", function () {
      S.mapa = !S.mapa; guardar(K.mapa, S.mapa);
      var nuevo = mapaSalon(); if (nuevo) { w.replaceWith(nuevo); medirMapa(); }
    });
    cab.setAttribute("aria-expanded", S.mapa ? "true" : "false");
    cab.appendChild(h("span", "mapa__t", "Salón · " + ocup + " de " + activas.length + " ocupadas"));
    if (llaman) cab.appendChild(h("span", "mapa__b llama", llaman + (llaman === 1 ? " llama" : " llaman")));
    if (cuentas) cab.appendChild(h("span", "mapa__b cuenta", cuentas + (cuentas === 1 ? " cuenta" : " cuentas")));
    if (propias) cab.appendChild(h("span", "mapa__b suya", propias + (propias === 1 ? " mía" : " mías")));
    cab.appendChild(h("span", "esp"));
    cab.appendChild(h("span", "mapa__f", S.mapa ? "▴" : "▾"));
    w.appendChild(cab);
    if (!S.mapa) return w;
    var cuerpo = h("div", "mapa__cuerpo");
    var hayPlano = activas.some(function (m) { return m.x != null && m.y != null; });
    if (hayPlano) cuerpo.appendChild(plano(activas));
    else { var g = h("div", "mapa__mesas"); activas.forEach(function (m) { g.appendChild(miniMesa(m)); }); cuerpo.appendChild(g); }
    var lg = h("div", "mapa__leyenda");
    [["libre", "Libre"], ["cocina", "Ocupada"], ["cuenta", "Cuenta solicitada"], ["llama", "Llama"], ["suya", "Tuya"]].forEach(function (x) { lg.appendChild(h("span", "lg " + x[0], x[1])); });
    cuerpo.appendChild(lg);
    w.appendChild(cuerpo);
    return w;
  }
  function medirMapa() { var m = document.querySelector("main > .mapa"); document.documentElement.style.setProperty("--mapa", (m ? m.offsetHeight : 0) + "px"); }
  /* Para otras apps del equipo (caja de tienda): monta el mapa en `cont` y lo mantiene al día. opc.onMesa(mesa, estado) = qué hacer al tocar una mesa. */
  function mapaExterno(cont, opc) {
    S.alTocarMesa = (opc && opc.onMesa) || null;
    var caja = h("div", "mapa-ext"); cont.appendChild(caja);
    var parar = false;
    function pedir() {
      if (parar || !caja.isConnected) return;
      api({ mz: "estado", t: S.t, v: "" }).then(function (r) {
        if (!r.ok) return;
        S.desfase = r.ahora - Date.now(); S.recibido = Date.now(); S.mozo = r.mozo || S.mozo; S.mesas = r.mesas || []; S.avisos = r.avisos || []; S.turno = r.turno || S.turno;
        var mp = mapaSalon(); caja.textContent = ""; if (mp) caja.appendChild(mp);
      }).catch(function () {}).then(function () { if (!parar) setTimeout(pedir, document.hidden ? 60000 : 20000); });
    }
    setTimeout(pedir, 0);   // el contenedor se agrega a la página justo después
    return { actualizar: pedir, detener: function () { parar = true; } };
  }

  /* ---------- por servir: lo que falta llevar a la mesa (se marca plato por plato) ---------- */
  function porServir() {
    var items = [];
    S.mesas.forEach(function (m) {
      if (variosMozos() && S.filtro === "mias" && !esMia(m)) return;
      (m.pedidos || []).forEach(function (p) { if (p.falta) items.push({ m: m, p: p }); });
    });
    if (!items.length) return null;
    items.sort(function (a, b) { return (variosMozos() ? esMia(b.m) - esMia(a.m) : 0) || ((b.p.estado === "Listo") - (a.p.estado === "Listo")) || (a.p.ts - b.p.ts); });   // primero lo mío
    var w = h("section", "servir");
    var n = items.reduce(function (a, x) { return a + x.p.falta; }, 0);
    w.appendChild(h("h3", null, "Por servir · " + n + (n === 1 ? " plato" : " platos")));
    items.forEach(function (x) { w.appendChild(tarjetaServir(x.m, x.p, true)); });
    return w;
  }
  /* Reimpresión en cola por número interno del pedido. */
  function reimpMozo(id, tipos, b0, n) {
    optimista({ mz: "reimp", t: S.t, id: id, tipos: tipos }, "Impresión en cola");
  }
  function botonesReimp(id, n) {
    var w = h("div", "reimp__acc"), b1, b2;
    b1 = btn("Imprimir comanda", "btn peq reimp", function () { reimpMozo(id, ["comanda"], b1, n); });
    b2 = btn("Reimprimir", "btn peq reimp", function () {
      if (!confirm("¿Reimprimir el pedido #" + n + "? Saldrá de nuevo en cocina (por áreas) y la comanda.")) return;
      reimpMozo(id, ["cocina", "comanda"], b2, n);
    });
    w.appendChild(b1); w.appendChild(b2);
    return w;
  }
  /* Mesa ↔ para llevar de un plato que cocina aún no terminó ni se entregó (si ya salió: taper como cargo aparte) */
  function modoCambiable(p, l, hecho) {
    return !!p.id && !hecho && !l.lk && !l.fx && !/^(Listo|En camino|Entregado|Cancelado)$/.test(p.estado || "");
  }
  function botonModo(p, l, i) {
    var b = btn(l.llevar ? "Llevar" : "Mesa", "srv__modo" + (l.llevar ? " llevar" : ""), function () {
      if (b.disabled || pendiente(/^(modolinea|editarpedido|l_editar)$/, "id", p.id)) return;
      optimista({ mz: "modolinea", t: S.t, id: p.id, i: i, n: l.nb, hx: p.hx, llevar: !l.llevar }, "Pedido actualizado", null, function (r) {
        if (r.impreso === false) toast("Avisa a cocina del cambio.", "mal");
      });
    });
    b.title = "Cambiar entre en mesa y para llevar";
    return b;
  }
  /* un pedido con sus líneas: tocar una línea = entregada (o deshacer) */
  function tarjetaServir(m, p, conMesa) {
    var ajena = conMesa && variosMozos() && !esMia(m);
    var d = h("div", "srv" + (p.estado === "Listo" && p.falta ? " listo" : "") + (!p.falta ? " hecho" : "") + (ajena ? " ajena" : ""));
    var cab = h("div", "srv__cab");
    if (conMesa) cab.appendChild(btn(m.llevar ? (m.etiqueta || m.mesa) : "Mesa " + m.mesa, "srv__mesa", function () { tocarMesa(m); }));
    cab.appendChild(h("span", null, "#" + p.numero + " · " + p.hora + " · " + (p.mozo ? p.mozo : "QR") + (p.de ? " · mesa " + p.de : "")));
    if (ajena) cab.appendChild(h("span", "srv__resp", "Responsable: " + (m.atiende ? m.atiende.nombre : "sin mozo")));
    cab.appendChild(h("span", "esp"));
    cab.appendChild(h("span", "srv__est e-" + norm(p.estado).replace(/\s/g, ""), p.id && !p.falta ? "✓ Entregado" : p.estado));
    d.appendChild(cab);
    (p.lineas || []).forEach(function (l, i) {
      var hecho = (p.entregado || []).indexOf(i) >= 0;
      var b = btn("", "srv__l" + (hecho ? " ok" : ""), function () { entregar(p, [i], !hecho, m && (m.unidaA || m.mesa)); });
      if (!p.id && !p.cid) b.disabled = true;
      b.appendChild(h("i", null, hecho ? "✓" : ""));
      var tx = h("span"); tx.appendChild(document.createTextNode(l.e || l.t)); if (l.d) tx.appendChild(h("small", null, l.d));
      b.appendChild(tx);
      if (modoCambiable(p, l, hecho)) { var fila = h("div", "srv__fila"); fila.appendChild(b); fila.appendChild(botonModo(p, l, i)); d.appendChild(fila); }
      else d.appendChild(b);
    });
    if ((p.id || p.cid) && p.falta > 1) d.appendChild(btn("✓ Todo entregado", "btn peq ok", function () { entregar(p, "todo", true, m && (m.unidaA || m.mesa)); }));
    if (!conMesa && p.id) {   // dentro de la cuenta de una mesa: cambiar de mesa y editar lo enviado
      var ac = h("div", "srv__acc");
      ac.appendChild(btn("↔ Cambiar de mesa", "btn peq", function () { cambiarPedidoDeMesa(p); }));
      ac.appendChild(btn("✎ Editar pedido", "btn peq", function () { editarPedido(p); }));
      d.appendChild(ac);
    }
    return d;
  }
  /* Entregas: se marcan AL INSTANTE en pantalla y se envían en cola al servidor (en orden y con reintentos).
     Mientras el servidor no las confirme, lo que llega del sondeo no las deshace. */
  function ajustarPedido(p, ent) {
    p.entregado = ent.slice(); p.falta = (p.lineas || []).length - p.entregado.length;
    if (!p.falta) p.estado = "Entregado"; else if (p.estado === "Entregado") p.estado = "Listo";
  }
  function ajustarMesa(m) {
    if (!m || !m.pedidos) return;
    m.porServir = m.pedidos.reduce(function (a, q) { return a + (q.falta || 0); }, 0);
    if (!m.porServir && (m.estado === "listo" || m.estado === "cocina")) m.estado = "servida";
    else if (m.porServir && m.estado === "servida") m.estado = m.pedidos.some(function (q) { return q.falta && q.estado === "Listo"; }) ? "listo" : "cocina";
    if (m.alerta && m.alerta.tipo === "listo" && !m.porServir) m.alerta = null;
  }
  function entregar(p, lineas, valor, mesa) {
    if (!p.id && !p.cid) return;
    var idx = lineas === "todo" ? (p.lineas || []).map(function (_, i) { return i; }) : lineas;
    var o = { mz: "entregar", t: S.t, lineas: idx, valor: valor };
    if (p.id) o.id = p.id; else { o.idPend = p.cid; o.mesaCola = String(mesa || S.mesa || ""); }
    optimista(o, valor ? "Entrega registrada" : "Entrega desmarcada");
  }

  /* tocar una mesa: si la atiende otro mozo, se pregunta (no se bloquea) */
  function tocarMesa(m) {
    if (pendiente(/^cobrar$/, "mesa", m.mesa)) { toast("El cierre de esta cuenta está en cola.", "ok"); return; }
    if (S.alTocarMesa) { S.alTocarMesa(m, estadoMesa(m)); return; }   // app de tienda: solo mira la mesa
    if (salonAbierto) { salonAbierto = null; cerrarModal(); }
    if (LOCAL && LOCAL.tocarMesa && S.vista !== "carta" && LOCAL.tocarMesa(m) !== false) return;   // panel local: detalle de la mesa con todas las acciones
    if (m.unidaA) { var mp = mesaDe(m.unidaA); if (mp) { tocarMesa(mp); return; } }
    var d = m.atiende;
    if (m.estado !== "libre" && d && d.id !== yo() && !esLocalRol()) {
      var c = h("div", "menu-yo");
      c.appendChild(h("p", null, "La mesa " + m.mesa + " la atiende " + d.nombre + "."));
      c.appendChild(btn("Ver / agregar pedido (sigue siendo de " + d.nombre + ")", "", function () { cerrarModal(); abrirMesa(m.mesa); }));
      c.appendChild(btn("Pasar la mesa a mí", "", function () { cerrarModal(); ocupar(m.mesa, true, function () { abrirMesa(m.mesa); }); }));
      abrirModal("Mesa " + m.mesa, [c]);
      return;
    }
    abrirMesa(m.mesa);
  }
  /* ¿cuántas personas? (para el ticket por persona). fn(n) con n = 0 si se omite */
  function pedirPersonas(mesa, fn, conOmitir) {
    var g = h("div", "mesasel"), mm = mesaDe(mesa), sillas = mm && Number(mm.sillas) > 0 ? Math.floor(Number(mm.sillas)) : 0;
    // máximo = sillas de la mesa (si el servidor lo manda); si no, el de siempre (botones 1–12 y hasta 60 en "Más…")
    var tope = maxPersonas(mm), maxMas = tope;
    for (var i = 1; i <= tope; i++) (function (n) { g.appendChild(btn(String(n), "", function () { cerrarModal(); fn(n); })); })(i);
    abrirModal("¿Cuántas personas en la mesa " + mesa + "?" + (sillas ? " (" + sillas + " sillas)" : ""), [g], conOmitir ? [btn("Omitir", "btn", function () { cerrarModal(); fn(0); })] : null);
  }
  function guardarPersonas(mesa, n) {
    optimista({ mz: "personas", t: S.t, mesa: mesa, personas: n }, "Personas actualizadas");
  }
  function sentar(mesa) { pedirPersonas(mesa, function (n) { ocupar(mesa, false, null, n); }, true); }
  function ocupar(mesa, forzar, luego, personas) {
    optimista({ mz: "ocupar", t: S.t, mesa: mesa, forzar: !!forzar, personas: personas || 0 }, "Mesa ocupada", luego);
  }
  function pasarA() {
    var mesa = S.mesa, c = h("div", "menu-yo");
    (S.turno && S.turno.mozos || []).forEach(function (mz) {
      if (mz.id === yo()) return;
      c.appendChild(btn(mz.nombre, "", function () {
        cerrarModal();
        optimista({ mz: "pasar", t: S.t, mesa: mesa, a: mz.id }, "Mesa pasada a " + mz.nombre);
      }));
    });
    if (!c.childNodes.length) c.appendChild(h("p", "vacio", "Hoy no hay otro mozo de turno."));
    abrirModal("Pasar la mesa " + mesa + " a…", [c]);
  }
  function liberar() {
    var mesa = S.mesa;
    if (!confirm("¿Liberar la mesa " + mesa + "? (los clientes se fueron sin pedir)")) return;
    optimista({ mz: "liberar", t: S.t, mesa: mesa }, "Mesa libre", function () { S.vista = "mesas"; });
  }
  /* ---------- juntar / separar mesas, cambiar un pedido de mesa, editar un pedido enviado ---------- */
  function juntarMesasUI() {
    var mesa = S.mesa, elegidas = [], g = h("div", "mesasel juntar"), ok;
    var cand = mesasSalon().filter(function (x) { return x.mesa !== mesa && !x.unidaA && !(x.unidas && x.unidas.length) && !(x.pagos && x.pagos.length); });
    if (!cand.length) { toast("No hay otras mesas disponibles para unir.", "mal"); return; }
    cand.forEach(function (x) {
      var b = btn("", "", function () {
        var i = elegidas.indexOf(x.mesa); if (i >= 0) elegidas.splice(i, 1); else elegidas.push(x.mesa);
        b.classList.toggle("on", i < 0); ok.disabled = !elegidas.length;
        ok.textContent = elegidas.length ? "Juntar mesa " + elegidas.join(", ") + " con la " + mesa : "Elige las mesas";
      });
      b.appendChild(h("b", null, x.mesa)); b.appendChild(h("small", null, x.estado === "libre" ? "libre" : soles(x.total)));
      g.appendChild(b);
    });
    ok = btn("Elige las mesas", "btn prim", function () {
      optimista({ mz: "juntar", t: S.t, mesa: mesa, mesas: elegidas.slice() }, "Mesas unidas", cerrarModal);
    });
    ok.disabled = true;
    abrirModal("Juntar mesas con la mesa " + mesa, [h("p", "vacio", "Las mesas que elijas pasan a una sola cuenta, la de la mesa " + mesa + ". Sus pedidos no se pierden y se pueden separar después."), g], [ok]);
  }
  function separarMesasUI() {
    var m = mesaDe(S.mesa);
    if (!m || !(m.unidas && m.unidas.length)) return;
    if (m.pagos && m.pagos.length) { toast("Hay pagos parciales: termina de cobrar la cuenta antes de separar.", "mal"); return; }
    if (!confirm("¿Separar la mesa " + S.mesa + " de la(s) mesa(s) " + m.unidas.join(", ") + "? Cada pedido vuelve a la mesa donde se tomó.")) return;
    optimista({ mz: "separar", t: S.t, mesa: S.mesa }, "Mesas separadas");
  }
  function cambiarPedidoDeMesa(p) {
    var actual = String(p.de || S.mesa), g = h("div", "mesasel");
    S.mesas.filter(function (x) { return x.activa && !x.unidaA && x.mesa !== actual; }).sort(function (a, b) { return (a.estado === "libre") - (b.estado === "libre"); }).forEach(function (x) {
      var b = btn("", x.llevar ? "ll" : "", function () {
        optimista({ mz: "moverpedido", t: S.t, id: p.id, a: x.mesa }, "Pedido movido", cerrarModal, function (r) {
          if (r.impreso === false) toast("Avisa a cocina del cambio de mesa.", "mal");
        });
      });
      b.appendChild(h("b", null, x.llevar ? (x.etiqueta || x.mesa) : x.mesa)); b.appendChild(h("small", null, x.estado === "libre" ? "libre" : soles(x.total)));
      g.appendChild(b);
    });
    abrirModal("↔ Pedido #" + p.numero + " · ¿a qué mesa pasa?", [h("p", "vacio", "Está en la " + etiquetaMesa(actual).toLowerCase() + ". Cocina recibe un aviso del cambio."), g]);
  }
  var ESTADOS_COCINA = { "Nuevo": 1, "Confirmado": 1, "En preparación": 1, "Listo": 1 };
  function editarPedido(p) {
    if (pendiente(/^(editarpedido|modolinea|l_editar)$/, "id", p.id)) { toast("Cambio pendiente.", "mal"); return; }
    accionMozo({ mz: "pedidoeditar", t: S.t, id: p.id }).then(function (r) {
      if (!r.ok) { toast(r.error || "No se pudo abrir el pedido.", "mal"); return; }
      var cid = uid();
      function ops2(o) { var x = {}; Object.keys(o || {}).sort().forEach(function (g) { if ((o[g] || []).length) x[g] = (o[g] || []).slice().sort(); }); return JSON.stringify(x); }
      var E = r.lineas.map(function (l) {
        return { i: l.i, id: l.id, n: l.n, cant: l.cant, cant0: l.cant, tam: l.tam, salsa: l.salsa, mitad: l.mitad, ops: JSON.parse(JSON.stringify(l.ops || {})), nota: l.nota || "", unit: l.unit,
          entregada: l.entregada, noEditable: l.noEditable, cortesia: l.cortesia, cobrada: (r.pagadoItems || []).indexOf(r.id + ":" + l.i) >= 0, b: { tam: l.tam, salsa: l.salsa, mitad: l.mitad, ops: ops2(l.ops), nota: l.nota || "" } };
      });
      function sc(e) { return e.cortesia || sinCocina(prodDe(e.id)); }   // línea que no pasa por cocina (gaseosa, vino, tienda…)
      var soloSC = E.every(sc);
      function avisaCocina() { return !!ESTADOS_COCINA[r.estado] && E.some(function (e) { return cambio(e) && !sc(e); }); }
      function cfgCambio(e) { return e.tam !== e.b.tam || e.salsa !== e.b.salsa || e.mitad !== e.b.mitad || ops2(e.ops) !== e.b.ops; }
      function cambio(e) { return e.cant !== e.cant0 || cfgCambio(e) || e.nota !== e.b.nota; }
      function precio(e) { var it = prodDe(e.id); return cfgCambio(e) && it ? precioDe(it, e) : e.unit; }
      function estimado() { return r2(E.reduce(function (a, e) { return a + precio(e) * e.cant; }, 0)); }
      var cuerpo, pie, guardar, total;
      function dibujar() {
        var y = capa.querySelector(".modal__cuerpo"); y = y ? y.scrollTop : 0;
        cuerpo = [];
        cuerpo.push(h("p", "vacio", "Pedido #" + r.numero + " · " + etiquetaMesa(r.mesa) + " · " + r.estado + (r.mozo ? " · " + r.mozo : "") +
          (ESTADOS_COCINA[r.estado] && !soloSC ? ". Si cambias un plato de cocina, se le avisa con una comanda marcada MODIFICADO." : soloSC ? ". Sin cocina." : "")));
        if (r.conPagos) cuerpo.push(h("p", "aviso-ef", "La cuenta ya tiene pagos parciales: el total no puede quedar por debajo de lo ya pagado."));
        E.forEach(function (e) {
          var it = prodDe(e.id), d = h("div", "linea edl" + (e.cant === 0 ? " fuera" : cambio(e) ? " cambio" : "")), tx = h("div", "d");
          tx.appendChild(document.createTextNode((nombreEs(prodDe(e.id)) || e.n) + (e.tam ? " " + tamEs(e.tam) : "")));
          var det = [];
          if (e.mitad && PROD[e.mitad]) det.push("½ " + e.n + " + ½ " + PROD[e.mitad].n);
          if (e.salsa && SALSA[e.salsa]) det.push("Salsa " + SALSA[e.salsa].n);
          Object.keys(e.ops || {}).forEach(function (g) { if ((e.ops[g] || []).length) det.push(e.ops[g].join(", ")); });
          if (det.length) tx.appendChild(h("small", null, det.join(" · ")));
          if (e.entregada) tx.appendChild(h("small", "ent", "✓ ya entregada"));
          d.appendChild(tx); d.appendChild(h("span", "pr", soles(precio(e) * e.cant)));
          var st = h("div", "st"), out = h("output", null, String(e.cant));
          if (!e.cortesia) {
            var menos = btn("−", "", function () { if (e.cant > 0) { e.cant--; dibujar(); } }); menos.disabled = e.cobrada || (e.entregada && e.cant <= e.cant0);
            st.appendChild(menos); st.appendChild(out);
            var mas = btn("+", "", function () { if (e.cant < 30) { e.cant++; dibujar(); } });
            mas.disabled = e.cobrada; st.appendChild(mas);
            if (it && !e.noEditable && !e.entregada && !e.cobrada && conOpciones(it)) st.appendChild(btn("✎ Cambiar", "nota", function () {
              fichaOpciones(it, { tam: e.tam, salsa: e.salsa, ops: e.ops, nota: e.nota, cant: e.cant, mitad: e.mitad }, function (sel) { e.tam = sel.tam || ""; e.salsa = sel.salsa || ""; e.mitad = sel.mitad || ""; e.ops = sel.ops || {}; e.nota = sel.nota || ""; e.cant = sel.cant; dibujar(); });
            }));
          } else st.appendChild(h("small", null, "cortesía"));
          d.appendChild(st);
          if (!e.cortesia && !e.entregada && !e.cobrada) {
            var nt = h("input", "campo edl__nota"); nt.maxLength = 120; nt.placeholder = sc(e) ? "Nota" : "Nota para cocina"; nt.value = e.nota;
            nt.addEventListener("input", function () { e.nota = nt.value.trim(); actualizarPie(); });
            d.appendChild(nt);
          }
          cuerpo.push(d);
        });
        cuerpo.push(h("p", "vacio", "Para agregar platos nuevos, cierra esta ventana y tócalos en la carta."));
        total = h("div", "tot"); cuerpo.push(total);
        guardar = btn("Guardar cambios", "btn prim", enviarCambios);
        abrirModal("✎ Editar pedido #" + r.numero, cuerpo, [btn("Cancelar", "btn", cerrarModal), guardar]);
        var c2 = capa.querySelector(".modal__cuerpo"); if (c2) c2.scrollTop = y;
        actualizarPie();
      }
      function actualizarPie() {
        var n = E.filter(cambio).length;
        total.textContent = ""; total.appendChild(h("span", null, "Total estimado")); total.appendChild(h("span", null, soles(estimado())));
        guardar.disabled = !n; guardar.textContent = n ? "Guardar " + n + (n === 1 ? " cambio" : " cambios") : "Sin cambios";
      }
      function enviarCambios() {
        var avC = avisaCocina();
        if (avC && !confirm("Cocina ya tiene el pedido #" + r.numero + " (" + r.estado + "). Se le avisará del cambio con una comanda marcada MODIFICADO. ¿Guardar?")) return;
        optimista({ mz: "editarpedido", t: S.t, id: r.id, mesaCola: String(r.mesa), hx: r.hx || p.hx, cid: cid,
          localVista: { pedido: { total: estimado(), lineas: E.filter(function (e) { return e.cant; }).map(function (e) { return Object.assign({}, (p.lineas || [])[e.i], { t: e.cant + "× " + e.n, s: r2(precio(e) * e.cant) }); }) } },
          lineas: E.map(function (e) { return { i: e.i, cant: e.cant, tam: e.tam, salsa: e.salsa, mitad: e.mitad, ops: e.ops, nota: e.nota }; }) }, "Guardado", cerrarModal).then(function (x) {
          if (!x.ok) { toast(x.error || "No se pudo guardar.", "mal"); actualizarPie(); return; }
          if (x.cancelado) {
            toast("Pedido cancelado", "ok");
            if (x.cuenta && String(x.cuenta.mesa) === String(S.mesa)) { S.cuenta = x.cuenta; pintarOrden(); }
            S.v = ""; sondear(); return;
          }
          if (x.sinCambios) { toast("Sin cambios.", "ok"); return; }
          var aviso = x.cocina === false || (x.cocina == null && !avC) ? "" : x.impreso ? " · cocina avisada" : " · ⚠ avisa a cocina: no se pudo imprimir";
          toast("✎ Pedido #" + x.numero + " modificado (" + x.resumen + ")" + aviso, aviso.indexOf("⚠") >= 0 ? "mal" : "ok");
          if (x.cuenta && String(x.cuenta.mesa) === String(S.mesa)) { S.cuenta = x.cuenta; pintarOrden(); }
          S.v = ""; sondear();
        }).catch(function () { toast("Sin conexión: el cambio NO se guardó. Vuelve a intentar.", "mal"); actualizarPie(); });
      }
      dibujar();
    }).catch(function () { toast("Sin conexión.", "mal"); });
  }

  /* Botón "Mesa N ▾": abre el SALÓN EN VIVO (estados, totales, quién atiende) para cambiar de mesa rápido.
     Se actualiza solo con cada sondeo mientras está abierto. */
  var salonAbierto = null;
  function cuerpoSalon() {
    var w = h("div", "salon salon--modal"), activas = mesasSalon();
    if (!activas.length) { w.appendChild(h("p", "vacio", "No hay mesas activas.")); return w; }
    var ocup = activas.filter(function (m) { return m.estado !== "libre"; }).length;
    var cab = h("div", "salon__cab");
    cab.appendChild(h("div", "titulo", ocup + " de " + activas.length + " ocupadas"));
    cab.appendChild(h("span", "esp"));
    var hayPlano = activas.some(function (m) { return m.x != null && m.y != null; });
    if (hayPlano) cab.appendChild(segmento([["grid", "▦"], ["plano", "Plano"]], S.vistaM, function (v) { S.vistaM = v; guardar(K.vistaM, v); pintarSalonModal(); }));
    w.appendChild(cab);
    if (hayPlano && S.vistaM === "plano") w.appendChild(plano(activas));
    else {
      var g = h("div", "mesas");
      // primero las ocupadas (lo que más se usa), luego las libres
      activas.slice().sort(function (a, b) { return (a.estado === "libre") - (b.estado === "libre"); })
        .forEach(function (m) { g.appendChild(botonMesa(m)); });
      w.appendChild(g);
    }
    w.querySelectorAll(".mesa").forEach(function (b) { if (b.querySelector("b") && new RegExp("(^|\\s)" + S.mesa + "$").test(b.querySelector("b").textContent)) b.classList.add("actual"); });
    return w;
  }
  function pintarSalonModal() {
    if (!salonAbierto || !salonAbierto.isConnected) { salonAbierto = null; return; }
    var c = salonAbierto.querySelector(".modal__cuerpo"), y = c.scrollTop;
    c.textContent = ""; c.appendChild(cuerpoSalon()); c.scrollTop = y;
  }
  function elegirMesa() {
    salonAbierto = abrirModal("Salón en vivo", [cuerpoSalon()]);
    salonAbierto.classList.add("modal--salon");
  }
  function abrirMesa(mesa, luego) {
    ultimaCocina = null;
    if (esPseudo(mesa)) { S.mesa = mesa; S.vista = "carta"; S.q = ""; S.cuenta = { pedidos: [], total: 0 }; ultimaMesaN = "-"; pintar(); window.scrollTo(0, 0); return Promise.resolve(); }
    var mu = mesaDe(mesa);
    if (mu && mu.unidaA) { toast("La mesa " + mesa + " está unida a la mesa " + mu.unidaA + ": se abre la cuenta de la mesa " + mu.unidaA + ".", "ok"); mesa = mu.unidaA; }
    S.mesa = String(mesa); S.vista = "carta"; S.q = "";
    var m = mesaDe(mesa); ultimaMesaN = firmaMesa(m); S.cuenta = m ? cuentaDeMesa(m) : null;
    pintar(); window.scrollTo(0, 0);
    if (S.cuenta) { if (luego) setTimeout(luego, 0); return Promise.resolve(); }
    return cargarCuenta().then(function () { if (luego) luego(); });
  }
  function cargarCuenta() {
    var mesa = S.mesa;
    if (esPseudo(mesa)) return Promise.resolve();
    var stamp = revisionCola;
    return api({ mz: "cuenta", t: S.t, mesa: mesa }).then(function (r) {
      if (mesa !== S.mesa || stamp !== revisionCola) return;
      S.cuenta = r.ok ? r : { pedidos: [], total: 0 };
      var ae = document.activeElement;
      if (!(ae && ae.closest && ae.closest(".orden textarea"))) pintarOrden();
    }).catch(function () { toast("No se pudo leer la cuenta de la mesa.", "mal"); });
  }
  /* ☰ categorías: saltar directo a una sección sin deslizar */
  function menuCategorias() {
    var g = h("div", "cats");
    secsVisibles().forEach(function (s) {
      var n = s.grupos.reduce(function (a, gr) { return a + gr.items.filter(permitido).length; }, 0);
      var b = btn("", "", function () { cerrarModal(); irSeccion(s.id); });
      b.appendChild(document.createTextNode(s.titulo)); b.appendChild(h("small", null, n + (n === 1 ? " plato" : " platos")));
      g.appendChild(b);
    });
    abrirModal("Categorías", [g], [btn("Agotados", "btn", function () { cerrarModal(); ventanaAgotados(); })]);
  }
  function irSeccion(id) {
    var prods = document.querySelector(".prods:not(.lt-prods)"), secs = document.querySelector(".secs:not(.lt-secs)");
    S.q = ""; var bus = document.querySelector(".top__bus"); if (bus && bus.value) { bus.value = ""; pintarProductos(); }
    var d = document.getElementById("s-" + id); if (!d || !prods) return;
    if (getComputedStyle(prods).overflowY === "auto") prods.scrollTop = d.offsetTop - 2;
    else window.scrollTo(0, d.getBoundingClientRect().top + window.scrollY - (secs ? secs.getBoundingClientRect().bottom : 60) - 4);
    marcarSec(id);
  }

  /* ---------- búsqueda tolerante y pedido rápido por texto o voz ----------
     Reutiliza busqueda.js (el mismo módulo de la carta del cliente, sin copiar código): errores de ortografía, sinónimos español/italiano y
     varios platos en una frase ("dos pizzas hawaianas medianas y una inca kola"), con vista editable ANTES de agregar. Se carga solo en la carta de
     una mesa y solo si el módulo está encendido (CARTA.ext.busqueda); si no carga, la búsqueda sigue siendo la sencilla de siempre. */
  var motorBus = null, busCargando = false;
  function cargarBusqueda() {
    if (busCargando || !(C.ext && C.ext.busqueda)) return;
    busCargando = true;
    var sq = document.createElement("script"); sq.src = "/busqueda.js"; sq.async = true;
    sq.onload = function () {
      var B = window.PG_BUSQUEDA; if (!B) return;
      var dia = S.turno ? S.turno.dia : undefined;
      try { motorBus = B.crear(C, { modo: "mesa", dia: dia }); } catch (e) { motorBus = null; }
      try {
        B.iniciar({ carta: C, modo: "mesa", dia: dia, acepta: function () { return faseMesa() !== "cerrado"; },
          puedePedir: function (id) { var p = PROD[id]; return !!p && permitido(p) && !motivoNo(p) && !motivoFase(p, llevarEnMesa() || faseMesa() === "solo_llevar_cocina"); }, agregar: agregarDeBusqueda });
      } catch (e) { /* sin pedido rápido: queda la búsqueda */ }
      if (document.querySelector(".prods:not(.lt-prods)") && S.q) pintarProductos();
    };
    sq.onerror = function () { busCargando = false; };
    document.head.appendChild(sq);
  }
  function agregarDeBusqueda(l) {
    var it = PROD[l.id];
    if (it && modoActual() === "mesa" && faseMesa() === "solo_llevar_cocina" && pasaCocina(it) && !llevarEnMesa()) ponerLlevarMesa(true);
    if (!it || motivoNo(it) || !S.mesa || !permitido(it) || motivoFase(it, llevarEnMesa(), l.mitad)) return false;
    var tam = l.tam || (it.t ? it.t[0][0] : "");
    if (it.t && !it.t.some(function (x) { return x[0] === tam; })) return false;
    agregar(it, { tam: tam, salsa: l.salsa || "", ops: l.ops || {}, nota: l.nota || "", cant: l.cant || 1, mitad: l.mitad || "" });
    return true;
  }
  function buscarCargos(q) { return CARGOS.filter(function (it) { return permitido(it) && norm(it.n + " Cargos Adicionales").indexOf(q) >= 0; }); }
  function buscarPlatos(q) {
    var res = null;
    if (motorBus) { try { res = motorBus.buscar(S.q, 40).map(function (r) { return PROD[r.id]; }).filter(permitido); } catch (e) { res = null; } }
    if (res && res.length) return res.concat(buscarCargos(q));
    return Object.keys(PROD).map(function (k) { return PROD[k]; }).filter(function (it) { return permitido(it) && norm(it.n + " " + (it.g || "") + " " + it._sec.titulo + " " + (SEC_ES[it._sec.id] || "")).indexOf(q) >= 0; }).concat(buscarCargos(q));
  }

  /* ---------- carta ---------- */
  var obs = null;
  function vistaCarta() {
    cargarBusqueda();
    var w = h("div", "carta"), secs = h("nav", "secs"), prods = h("section", "prods"), orden = h("aside", "orden");
    pintarChipsSecs(secs);
    w.appendChild(secs); w.appendChild(prods); w.appendChild(orden);
    setTimeout(function () { pintarProductos(); pintarOrden(); }, 0);
    if (!(LOCAL && embed)) { var barra = h("div", "barra-ped"); barra.id = "barraPed"; w.appendChild(barra); }
    return w;
  }
  function pintarSwLlevar() {   // va arriba de los productos (la carta es una grilla de 3 columnas)
    var prods = document.querySelector(".prods:not(.lt-prods)"); if (!prods || modoActual() !== "mesa") return;
    var sw = document.getElementById("swLlevar"); if (!sw) { sw = h("div", "sw-ll"); sw.id = "swLlevar"; }
    if (prods.firstChild !== sw) prods.insertBefore(sw, prods.firstChild);
    sw.textContent = ""; var ll = llevarEnMesa();
    var a = btn("Para la mesa", ll ? "" : "on", function () { ponerLlevarMesa(false); }), b = btn("Para llevar", ll ? "on" : "", function () { ponerLlevarMesa(true); });
    a.setAttribute("aria-pressed", String(!ll)); b.setAttribute("aria-pressed", String(ll));
    sw.appendChild(a); sw.appendChild(b);
    if (ll) sw.appendChild(h("small", null, "Se suma a la cuenta de la mesa · incluye promos de recojo"));
  }
  function pintarChipsSecs(secs) {
    secs = secs || document.querySelector(".secs:not(.lt-secs)"); if (!secs) return;
    secs.textContent = "";
    secsVisibles().forEach(function (s) {
      secs.appendChild(btn(s.titulo, "", function () { irSeccion(s.id); }));
      secs.lastChild.dataset.s = s.id;
    });
  }
  function secsVisibles() { return SECS.filter(function (s) { return s.grupos.some(function (gr) { return gr.items.some(permitido); }); }); }
  function marcarSec(id) {
    document.querySelectorAll(".secs button").forEach(function (b) {
      var on = b.dataset.s === id; b.classList.toggle("on", on);
      if (on && b.scrollIntoView && getComputedStyle(b.parentNode).overflowX === "auto") b.parentNode.scrollLeft = b.offsetLeft - 40;
    });
  }
  function tarjeta(it) {
    var no = motivoNo(it), b = btn("", "prod" + (no ? " no" : ""), function () {
      if (it.agotado) { if (confirm(it.n + " está agotado. ¿Volvió a haber? (marcar disponible)")) cambiarAgotado(it, false); return; }
      if (no) { toast(it.n + ": " + no.toLowerCase(), "mal"); return; } tocarProducto(it, b);
    });
    if (it.foto) { var f = h("div", "ft"), u = String(it.foto); if (!/^(https?:|data:|\/)/.test(u)) u = "/" + u; f.style.backgroundImage = "url('" + u.replace(/'/g, "%27") + "')"; b.appendChild(f); }
    var tx = h("div", "tx");
    var nes = nombreEs(it);
    tx.appendChild(h("span", "n", nes));
    // Piero 13-dic: el personal ve todo en español (sin el nombre italiano de la carta).
    if (it.g && norm(it.g) !== norm(nes)) tx.appendChild(h("span", "g", it.g));
    if (it._sec && it._sec.id === "tienda") tx.appendChild(h("span", "tag-t", "Tienda · no va a cocina"));
    if (conOpciones(it) && !no) tx.appendChild(h("span", "op", modoPres(it) === "peso" ? "elige peso" : modoPres(it) === "paq" ? "elige paquetes" : it.t ? "elige tamaño" : it.salsa ? "elige salsa" : "opciones"));
    tx.appendChild(h("span", "p", no || precioTxt(it)));
    b.appendChild(tx);
    var q = cantTxt(it); if (q) b.appendChild(h("span", "q", q));
    b.dataset.id = it.id;
    return b;
  }
  function pintarProductos() {
    var prods = document.querySelector(".prods:not(.lt-prods)"); if (!prods) return;
    prods.textContent = ""; pintarSwLlevar();
    var q = norm(S.q).trim();
    if (q) {
      var res = buscarPlatos(q);
      prods.appendChild(h("div", "sec-h", res.length + " resultado" + (res.length === 1 ? "" : "s")));
      var g = h("div", "grid"); res.forEach(function (it) { g.appendChild(tarjeta(it)); }); prods.appendChild(g);
      if (!res.length) prods.appendChild(h("p", "vacio", "No hay platos con “" + S.q + "”."));
      return;
    }
    if (obs) obs.disconnect();
    obs = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) marcarSec(e.target.dataset.s); });
    }, { root: getComputedStyle(prods).overflowY === "auto" ? prods : null, rootMargin: "0px 0px -75% 0px" }) : null;
    secsVisibles().forEach(function (s) {
      var sec = h("div"); sec.id = "s-" + s.id; sec.dataset.s = s.id;
      sec.appendChild(h("div", "sec-h", s.titulo));
      var grs = s.grupos.map(function (gr) { return { titulo: gr.titulo, items: gr.items.filter(permitido) }; }).filter(function (gr) { return gr.items.length; });
      grs.forEach(function (gr) {
        if (gr.titulo && grs.length > 1) sec.appendChild(h("div", "sub-h", gr.titulo));
        var g = h("div", "grid"); gr.items.forEach(function (it) { g.appendChild(tarjeta(it)); }); sec.appendChild(g);
      });
      prods.appendChild(sec);
      if (obs) obs.observe(sec);
    });
  }
  function refrescarTarjeta(id) {
    document.querySelectorAll('.prod[data-id="' + id + '"]').forEach(function (b) {
      var q = b.querySelector(".q"), n = cantTxt(prodDe(id) || { id: id });
      if (n) { if (!q) { q = h("span", "q"); b.appendChild(q); } q.textContent = n; } else if (q) q.remove();
      b.classList.remove("flash"); void b.offsetWidth; b.classList.add("flash");
    });
  }

  /* ---------- agregar al pedido ---------- */
  function tocarProducto(it, b) {
    if (modoActual() === "mesa" && faseMesa() === "solo_llevar_cocina" && pasaCocina(it) && !llevarEnMesa()) {   // 23:00–23:15: pasa solo a 🥡 para llevar
      ponerLlevarMesa(true);
      if (!permitido(it)) { toast(nombreEs(it) + " no se vende para llevar. La cocina para mesas ya cerró.", "mal"); return; }
      toast("La cocina para mesas cerró: se agrega PARA LLEVAR.", "");
    }
    var mf = motivoFase(it, llevarEnMesa() && !it._cargo); if (mf) { toast(mf, "mal"); return; }
    if (!conOpciones(it)) { agregar(it, { tam: "", salsa: "", ops: {}, nota: "", cant: 1 }); return; }
    fichaOpciones(it);
  }
  function igualLinea(a, b) { return !a.llevar === !b.llevar && a.id === b.id && a.tam === b.tam && a.salsa === b.salsa && a.nota === b.nota && (a.mitad || "") === (b.mitad || "") && JSON.stringify(a.ops) === JSON.stringify(b.ops); }
  /* Productos que NO pasan por cocina (tienda, bebidas marcadas «no cocina»…): en una mesa se cargan a la cuenta AL TOQUE,
     sin «Enviar a cocina» (Piero 5-dic). Se juntan los toques de ~1 s en un solo pedido; va por la cola con idem (no se duplica). */
  var NC = {}; (leer("pg-mozo-nc", []) || []).forEach(function (id) { NC[id] = 1; });
  function sinCocina(it) {
    if (!it) return false;   // cargos (taper, caja, corcho…) también van directo a la cuenta si en la hoja dicen cocina = NO
    if (NC[it.id]) return true;
    if (Object.keys(NC).length) return false;   // con la lista del servidor (cocina = NO) no se adivina por la sección
    return !!(it._sec && it._sec.id === "tienda") || String(it.id).indexOf("tienda-") === 0;
  }
  /* Optimista y LOCAL (Piero 5-dic): el producto sin cocina se ve en la cuenta AL INSTANTE. Lo provisional sale de la cola guardada
     en el equipo (pg-cola1): sobrevive a recargar y desaparece solo cuando el servidor confirma (entonces lo trae la cuenta real). */
  function hhmm() { var d = new Date(Date.now() + (S.desfase || 0) - 5 * 3600000); return ("0" + d.getUTCHours()).slice(-2) + ":" + ("0" + d.getUTCMinutes()).slice(-2); }
  function operacionesVisibles() {
    return confirmadas.filter(function (it) { return it.o.t === S.t; }).concat(colaPropia().filter(function (it) {
      return !it.error && !requiereConfirmacionCobro(it.o);
    }));
  }
  function hayProvisional(mesa) {
    return colaPropia().some(function (it) { return !it.error && it.o.mz === "pedido" && it.o.vista && colaClaves(it.o).indexOf(String(mesa)) >= 0; });
  }
  function conOptimistas(cu, mesa, ops) {
    (ops || operacionesVisibles()).forEach(function (it) {
      var o = it.o, v = o.vista, local = o.localVista;
      if (colaClaves(o).indexOf(String(mesa)) < 0) return;
      if (o.mz === "pedido" && v) {
        var real = it.r && (it.r.id || it.r.numero);
        if (cu && (cu.pedidos || []).some(function (p) { return (real && String(p.id) === String(real)) || p.cid === o.cid; })) return;
        cu = cu || { mesa: mesa, pedidos: [], total: 0 };
        var p = { id: real || "", numero: it.r && (it.r.nd || it.r.num_dia || it.r.numero) || "…", cid: o.cid, hora: v.h, mozo: v.m || "", estado: real ? "Nuevo" : "Pendiente", total: v.s, ts: o.fechaCola || Date.now(), falta: (v.lineas || [v]).length, entregado: [], lineas: v.lineas || [{ t: v.t, s: v.s }] };
        cu = Object.assign({}, cu, { pedidos: (cu.pedidos || []).concat(p), total: r2((cu.total || 0) + v.s) });
        if (cu.saldo != null) cu.saldo = r2(cu.saldo + v.s);
      }
      if (!cu) return;
      if (o.mz === "entregar") {
        cu = Object.assign({}, cu, { pedidos: cu.pedidos.map(function (p) {
          if (!((o.id && String(p.id) === String(o.id)) || (o.idPend && p.cid === o.idPend))) return p;
          var ent = new Set(p.entregado || []);
          o.lineas.forEach(function (i) { if (o.valor) ent.add(i); else ent.delete(i); });
          var copia = Object.assign({}, p);
          ajustarPedido(copia, Array.from(ent));
          return copia;
        }) });
      }
      if (o.mz === "modolinea" || o.mz === "l_estado" || o.mz === "l_elimped" || (o.mz === "qrpedido" && o.op === "rechazar")) {
        var anterior = (cu.pedidos || []).find(function (p) { return String(p.id) === String(o.id); });
        if (!anterior) return;
        var quitar = o.mz === "l_elimped" || o.mz === "qrpedido" || o.estado === "Cancelado";
        var cambio = o.mz === "modolinea" ? { lineas: (anterior.lineas || []).map(function (l, i) { return i === o.i ? Object.assign({}, l, { llevar: o.llevar }) : l; }) } : { estado: o.estado };
        if (o.mz === "l_estado" && o.estado === "Entregado") {
          cambio.entregado = (anterior.lineas || []).map(function (_, i) { return i; });
          cambio.falta = 0;
        }
        cu = Object.assign({}, cu, { pedidos: cu.pedidos.filter(function (p) { return !quitar || p !== anterior; }).map(function (p) { return p === anterior ? Object.assign({}, p, cambio) : p; }) });
        if (quitar) { cu.total = r2(cu.total - anterior.total); if (cu.saldo != null) cu.saldo = r2(cu.saldo - anterior.total); }
      }
      if (o.mz === "l_ajustar") {
        var ped = cu.pedidos.find(function (p) { return String(p.id) === String(o.id); });
        if (ped && local && local.pedido) {
          var total = local.pedido.total, diferencia = total - ped.total;
          cu = Object.assign({}, cu, { total: r2(cu.total + diferencia), pedidos: cu.pedidos.map(function (p) {
            return p === ped ? Object.assign({}, p, { total: total, ajuste: o.tipo === "quitar" ? 0 : r2(total - (local.pedido.totalOriginal || ped.total)), totalOriginal: local.pedido.totalOriginal, ajusteMotivo: o.motivo }) : p;
          }) });
          if (cu.saldo != null) cu.saldo = r2(cu.saldo + diferencia);
        }
      }
      if (o.mz === "cobrar") cu = Object.assign({}, cu, { pedidos: [], total: 0, pagado: 0, saldo: 0, pagos: [], pagadoItems: [], adelantoReserva: 0 });
      if (o.mz === "cobrarparcial") {
        var importe = o.pagos.reduce(function (a, p) { return a + Number(p.monto || 0); }, 0);
        var pagado = it.r && it.r.pagado != null ? it.r.pagado : Math.max(cu.pagado || 0, r2((o.localVista && o.localVista.pagadoAntes || 0) + importe));
        var parte = o.parte || {}, base = cu.pagos || [];
        var pagos = (cu.pagado || 0) >= pagado ? base : base.concat(o.pagos.map(function (p) {
          return Object.assign({}, p, { etiqueta: parte.etiqueta, modo: parte.modo, k: parte.k, n: parte.n });
        }));
        var items = Array.from(new Set((cu.pagadoItems || []).concat(parte.items || [])));
        cu = Object.assign({}, cu, { pagado: pagado, saldo: r2(cu.total - pagado), pagos: pagos, pagadoItems: items });
      }
      if (local && local.pedido && /^(editarpedido|l_editar)$/.test(o.mz)) {
        var anterior = (cu.pedidos || []).find(function (p) { return String(p.id) === String(o.id); });
        if (!anterior) return;
        var delta = local.pedido.total - anterior.total;
        var pedidos = cu.pedidos.map(function (p) { return p === anterior ? Object.assign({}, p, local.pedido) : p; }).filter(function (p) { return p.lineas.length; });
        cu = Object.assign({}, cu, { pedidos: pedidos, total: r2(cu.total + delta) });
        if (cu.saldo != null) cu.saldo = r2(cu.saldo + delta);
      }
    });
    return cu;
  }
  function cuentaMesaVisible(cu, mesa) {
    var ops = operacionesVisibles();
    if (ops.some(function (it) {
      return /^(juntar|separar|moverpedido|l_reabrir|l_elimcobro)$/.test(it.o.mz) && colaClaves(it.o).indexOf(String(mesa)) >= 0;
    })) {
      var m = (renderizandoCola ? S.mesas : mesasVisibles(ops)).find(function (m) { return String(m.mesa) === String(mesa); });
      if (m) return cuentaDeMesa(m);
    }
    return conOptimistas(cu, mesa, ops);
  }
  function mesasVisibles(ops) {
    var mesas = S.mesas;
    if (renderizandoCola) return mesas;
    ops.forEach(function (operacion) {
      mesas = proyectarMesa(mesas, operacion);
    });
    return mesas;
  }
  function proyectarMesa(mesas, operacion) {
    mesas = mesas.map(function (m) {
      if (colaClaves(operacion.o).indexOf(String(m.mesa)) < 0) return m;
      var o = operacion.o;
      var base = cuentaDeMesa(m), cu = conOptimistas(base, m.mesa, [operacion]);
      var vista = cu === base ? m : Object.assign({}, m, cu, { n: cu.pedidos.length });
      if (/^(entregar|l_estado|l_elimped|l_editar|editarpedido)$/.test(o.mz)) {
        vista = Object.assign({}, vista);
        ajustarMesa(vista);
      }
      if (o.mz === "qraprobar" && vista.qr) vista = Object.assign({}, vista, { qr: Object.assign({}, vista.qr, { aprobada: true, porAprobar: [], porAprobarIds: [] }) });
      if (o.mz === "qrpedido" && vista.qr) {
        var ids = (vista.qr.porAprobarIds || []).filter(function (p) { return String(p.id) !== String(o.id); });
        vista = Object.assign({}, vista, { qr: Object.assign({}, vista.qr, { aprobada: vista.qr.aprobada || o.op === "aprobar",
          porAprobarIds: ids, porAprobar: ids.map(function (p) { return p.n; }) }) });
      }
      if ((o.mz === "l_reabrir" || o.mz === "l_elimcobro") && o.localVista && o.localVista.reabrir && vista.estado === "libre") {
        var cuenta = o.localVista.reabrir;
        var recuperados = (cuenta.pedidos || []).map(function (p) { return Object.assign({}, p, { id: p.id || p.numero }); });
        if (recuperados.length) vista = Object.assign({}, vista, { estado: "servida", total: cuenta.consumo, n: recuperados.length, pedidos: recuperados, saldo: cuenta.consumo, ts: o.fechaCola });
      }
      if (o.mz === "qrcerrar") vista = Object.assign({}, vista, { qr: null });
      if (o.mz === "cobrar") vista = Object.assign({}, vista, { estado: "libre", porServir: 0, atiende: null, personas: 0 });
      if (o.mz === "pedido" && o.personas) vista = Object.assign({}, vista, { personas: o.personas });
      if (o.mz === "pedido" && /^(libre|sentada)$/.test(vista.estado)) vista = Object.assign({}, vista, { estado: o.localVista && o.localVista.sinCocina ? "servida" : "cocina", atiende: m.atiende || S.mozo });
      if (o.mz === "ocupar") vista = Object.assign({}, vista, { estado: vista.estado === "libre" ? "sentada" : vista.estado, ts: vista.ts || o.fechaCola, atiende: o.forzar ? S.mozo : vista.atiende || S.mozo, personas: o.personas || vista.personas });
      if (o.mz === "pedircuenta" && vista.estado !== "libre") vista = Object.assign({}, vista, { estado: "cuenta" });
      if (o.mz === "liberar" && !vista.n) vista = Object.assign({}, vista, { estado: "libre", personas: 0, atiende: null });
      if (o.mz === "pasar") vista = Object.assign({}, vista, { atiende: (S.turno && S.turno.mozos || []).find(function (x) { return String(x.id) === String(o.a); }) || null });
      if (o.mz === "personas") vista = Object.assign({}, vista, { personas: o.personas, estado: vista.estado === "libre" ? "sentada" : vista.estado });
      return vista;
    });
    function buscar(id) { return mesas.find(function (m) { return String(m.mesa) === String(id); }); }
    function cambiar(id, datos) { mesas = mesas.map(function (m) { return String(m.mesa) === String(id) ? Object.assign({}, m, datos) : m; }); }
    function pedidos(m, lista) {
      var datos = { pedidos: lista, n: lista.length, total: r2(lista.reduce(function (n, p) { return n + (Number(p.total) || 0); }, 0)) };
      datos.saldo = r2(datos.total - (m.pagado || 0));
      datos.estado = lista.length && m.estado === "libre" ? "cocina" : m.estado;
      ajustarMesa(datos);
      cambiar(m.mesa, datos);
    }
    [operacion].forEach(function (it) {
      var o = it.o, origen = buscar(o.mesaCola || o.mesa);
      if (!origen) return;
      if (o.mz === "moverpedido") {
        var destino = buscar(o.a), p = (origen.pedidos || []).find(function (p) { return String(p.id) === String(o.id); });
        if (!destino || !p || destino === origen) return;
        pedidos(origen, origen.pedidos.filter(function (x) { return x !== p; }));
        pedidos(destino, (destino.pedidos || []).concat(Object.assign({}, p, { de: destino.mesa })));
      }
      if (o.mz === "juntar") {
        var lista = (origen.pedidos || []).slice(), unidas = (origen.unidas || []).slice();
        (o.mesas || []).forEach(function (id) {
          var m = buscar(id);
          if (!m || m.unidaA) return;
          unidas.push(m.mesa);
          (m.pedidos || []).forEach(function (p) { lista.push(Object.assign({}, p, { de: p.de || m.mesa })); });
          cambiar(id, { unidaA: origen.mesa, estado: "unida" });
        });
        pedidos(origen, lista);
        cambiar(origen.mesa, { unidas: unidas });
      }
      if (o.mz === "separar" && origen.unidas && origen.unidas.length) {
        var restantes = (origen.pedidos || []).slice();
        origen.unidas.forEach(function (id) {
          var m = buscar(id);
          if (!m) return;
          var propios = restantes.filter(function (p) { return String(p.de) === String(id); });
          restantes = restantes.filter(function (p) { return propios.indexOf(p) < 0; });
          pedidos(Object.assign({}, m, { estado: propios.length ? "cocina" : "libre" }), propios);
          cambiar(id, { unidaA: null });
        });
        pedidos(origen, restantes);
        cambiar(origen.mesa, { unidas: [] });
      }
    });
    return mesas;
  }
  function externosVisibles(ops) {
    var base = S.externos.map(function (x) {
      ops.forEach(function (it) {
        var o = it.o;
        if (String(o.id) !== String(x.id)) return;
        if (o.mz === "l_estado") x = Object.assign({}, x, { estado: o.estado });
        if (o.mz === "l_reparto_auto_asignar" && o.localVista && o.localVista.despachar && (!it.r || it.r.asignado)) {
          x = Object.assign({}, x, { estado: "En camino" });
        }
        if (o.mz === "l_aceptar") x = Object.assign({}, x, { estado: x.estado === "Nuevo" && x.pe !== "Por verificar" ? "Confirmado" : x.estado, acep: true });
        if (o.mz === "l_pago" && it.r) x = Object.assign({}, x, { pagado: true, pe: "Confirmado", estado: x.estado === "Nuevo" ? "Confirmado" : x.estado });
        if (o.mz === "metodo" || o.mz === "l_ppago") x = Object.assign({}, x, { pago: o.metodo });
        if (o.mz === "qrpedido" && o.op === "aprobar") x = Object.assign({}, x, { acep: true, estado: "Confirmado" });
        if (o.mz === "l_editar" && o.localVista && o.localVista.pedido) {
          var p = o.localVista.pedido, total = p.total;
          x = Object.assign({}, x, { total: total, aCobrar: r2(total + (x.costo || 0)), lineas: p.lineas.map(function (l) { return Object.assign({}, l, { e: l.t }); }) });
        }
        if (o.mz === "cobrarext") x = Object.assign({}, x, { pagado: true });
        if (o.mz === "entregarext") x = Object.assign({}, x, { estado: "Entregado" });
      });
      return x;
    }).filter(function (x) { return !ops.some(function (it) { return (it.o.mz === "l_elimped" || (it.o.mz === "qrpedido" && it.o.op !== "aprobar")) && String(x.id) === String(it.o.id); }); });
    ops.forEach(function (it) {
      var o = it.o, real = it.r && it.r.id;
      if (o.mz !== "externo" || !o.localVista || base.some(function (x) { return (real && String(x.id) === String(real)) || x.cid === o.cid; })) return;
      base.push(o.localVista);
    });
    return base;
  }
  var renderizandoCola = false;
  function renderConCola(render) {
    if (renderizandoCola) return render();
    var mesas = S.mesas, externos = S.externos, avisos = S.avisos, ops = operacionesVisibles();
    if (!ops.length) return render();
    S.mesas = mesasVisibles(ops); S.externos = externosVisibles(ops);
    S.avisos = avisos.filter(function (a) { return !ops.some(function (it) { return it.o.mz === "atender" && String(it.o.id) === String(a.id); }); });
    renderizandoCola = true;
    try { return render(); } finally { renderizandoCola = false; S.mesas = mesas; S.externos = externos; S.avisos = avisos; }
  }
  function refrescarProyeccion() {
    if (proyectarAgotados() && document.querySelector(".prods:not(.lt-prods)")) pintarProductos();
    if (S.vista === "carta") { pintarOrden(); if (S.mesa) renderConCola(parchearSalon); }
    else if (!capa.classList.contains("on")) pintar();
    else S.redibujar = true;
  }
  function agregarDirecto(mesa, l, it) {
    var sub = r2((l.unit || 0) * l.cant);
    var vista = { t: (l.llevar ? "Llevar · " : "") + l.cant + "× " + (nombreEs(it) || l.n) + (l.tam ? " " + tamEs(l.tam) : ""), s: sub, h: hhmm(), m: (S.mozo && S.mozo.nombre) || "", ts: Date.now() };
    var item = { id: l.id, tam: l.tam, salsa: l.salsa, cant: l.cant, nota: l.nota, ops: l.ops || {}, mitad: l.mitad || "", llevar: l.llevar ? true : undefined };
    // Piero 13-dic: varios toques seguidos se suman al alta que aún no salió (un solo envío, la cuenta muestra todo al instante).
    var cola = colaLeer(), previa = Object.values(cola).find(function (x) {
      return x && x.o && x.o.t === S.t && x.o.mz === "pedido" && x.o.agrupable && x.o.localVista && x.o.localVista.sinCocina && String(x.o.mesa) === String(mesa) && !x.error && !x.intentos && !enVuelo[x.o.idem] && (x.o.items || []).length < 30;
    });
    if (previa) {
      var v0 = previa.o.vista;
      v0.lineas = (v0.lineas || [{ t: v0.t, s: v0.s }]).concat({ t: vista.t, s: sub });
      v0.s = r2(v0.s + sub);
      previa.o.items.push(item);
      try { colaGuardar(cola); } catch (e) { toast("No hay espacio para guardar la acción.", "mal"); return; }
      revisionCola++; mostrarGuardado(previa.o, "Producto agregado a la cuenta"); refrescarProyeccion();
      return;
    }
    optimista({ mz: "pedido", t: S.t, mesa: mesa, notas: "", personas: 0, vista: vista,
      localVista: { sinCocina: true }, agrupable: true,
      items: [item] },
      "Producto agregado a la cuenta", null, function (r) {
        if (r.cuenta && mesa === S.mesa) S.cuenta = r.cuenta;
      });
  }
  function agregar(it, sel) {
    var l = { id: it.id, n: it.n, tam: sel.tam || "", salsa: sel.salsa || "", ops: sel.ops || {}, nota: sel.nota || "", cant: sel.cant || 1, mitad: sel.mitad || "", unit: precioDe(it, sel) };
    if (!it._cargo && (sel.llevar != null ? sel.llevar : llevarEnMesa())) l.llevar = true;
    if (S.mesa && !esPseudo(S.mesa) && !modalPedido && sinCocina(it) && !(sel.mitad && !sinCocina(PROD[sel.mitad]))) { agregarDirecto(S.mesa, l, it); return; }
    var c = carro(), igual = c.filter(function (x) { return igualLinea(x, l); })[0];
    if (igual) igual.cant = Math.min(30, igual.cant + l.cant); else c.push(l);
    guardarCarros(); refrescarTarjeta(it.id); pintarOrden();
    if (window.innerWidth <= 860) toast("+" + l.cant + " " + nombreEs(it), "ok");
  }
  function chips(opciones, multiple, elegidas, alCambiar) {
    var w = h("div", "chips");
    opciones.forEach(function (o) {
      var b = btn("", elegidas.indexOf(o.v) >= 0 ? "on" : "", function () {
        var i = elegidas.indexOf(o.v);
        if (multiple) { if (i >= 0) elegidas.splice(i, 1); else elegidas.push(o.v); }
        else { elegidas.length = 0; elegidas.push(o.v); }
        w.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", elegidas.indexOf(x.dataset.v) >= 0); });
        alCambiar(elegidas.slice());
      });
      b.dataset.v = o.v; b.appendChild(document.createTextNode(o.t)); if (o.s) b.appendChild(h("small", null, o.s));
      w.appendChild(b);
    });
    return w;
  }
  function fichaOpciones(it, linea, alGuardar) {
    var sel = linea ? { tam: linea.tam, salsa: linea.salsa, ops: JSON.parse(JSON.stringify(linea.ops || {})), nota: linea.nota, cant: linea.cant, mitad: linea.mitad || "", llevar: !!linea.llevar }
      : { tam: it.t ? it.t[0][0] : "", salsa: "", ops: {}, nota: "", cant: 1, mitad: "" };
    var pres = linea || alGuardar ? (alGuardar && modoPres(it) === "paq" ? "paq" : "") : modoPres(it);
    if (pres) { sel.tam = "1/2 kg"; sel.cuartos = 2; }
    var infoPres = h("p", "pres-info");
    var cuerpo = [], err = h("p", "err"), add, zonaSalsa = h("div");
    zonaSalsa.style.display = "flex"; zonaSalsa.style.flexDirection = "column"; zonaSalsa.style.gap = "12px";
    function totalSel() { return pres === "peso" ? lineasPeso(it, sel.cuartos).reduce(function (a, x) { return a + x.unit * x.cant; }, 0) : precioDe(it, sel) * sel.cant; }
    function pintarBoton() {
      add.textContent = (linea ? "Guardar" : "Agregar") + " · " + soles(totalSel()); err.textContent = "";
      if (kgI && document.activeElement !== kgI) kgI.value = String(sel.cant * 0.5);
      infoPres.textContent = pres === "paq" ? sel.cant + (sel.cant === 1 ? " paquete" : " paquetes") + " · " + fmtKg(sel.cant * 0.5) + " kg" : pres === "peso" ? fmtCuartos(sel.cuartos) + " kg (" + descPartes(sel.cuartos) + ")" : "";
    }
    function bloque(gid) {
      var g = GRUPOS[gid], w = h("div"); w.style.display = "flex"; w.style.flexDirection = "column"; w.style.gap = "8px";
      w.appendChild(h("div", "lbl" + (g.req ? " req" : ""), g.n));
      var eleg = (sel.ops[gid] = sel.ops[gid] || []);
      w.appendChild(chips(g.ops.map(function (o) { return { v: o.n, t: o.n, s: o.p ? "+ " + soles(o.p) : "" }; }), g.tipo === "varias", eleg, function () { pintarBoton(); }));
      return w;
    }
    if (pres) {
      cuerpo.push(h("div", "lbl", pres === "paq" ? "Paquete de 500 g · " + soles(precioTam(it, "1/2 kg")) + " (" + soles(precioTam(it, "1/2 kg") * 2) + " el kg)" : "Peso (de ¼ en ¼ kg) · " + soles(precioTam(it, "1/2 kg") * 2) + " el kg"));
      cuerpo.push(infoPres);
      if (pres === "paq") {   // personal: también por kilos (Piero 4-dic); se redondea a paquetes de 500 g
        var kgW = h("div", "kg-fila"), kgI = h("input", "campo kg-in"); kgI.type = "number"; kgI.min = "0.5"; kgI.step = "0.5"; kgI.inputMode = "decimal"; kgI.value = String(sel.cant * 0.5);
        kgW.appendChild(h("span", "lbl", "o escribe los kilos:")); kgW.appendChild(kgI); kgW.appendChild(h("span", null, "kg"));
        [0.5, 1, 1.5, 2, 3].forEach(function (k) { kgW.appendChild(btn(fmtKg(k) + " kg", "chip-kg", function () { kgI.value = String(k); kgI.dispatchEvent(new Event("input")); })); });
        kgI.addEventListener("input", function () { var k = Number(String(kgI.value).replace(",", ".")); if (!(k > 0)) return; sel.cant = Math.max(1, Math.min(20, Math.round(k * 2))); if (out) out.textContent = String(sel.cant); pintarBoton(); });
        cuerpo.push(kgW);
      }
      if (pres === "peso") cuerpo.push(h("small", "pres-nota", NOTA_PESO));
    } else if (it.t) {
      cuerpo.push(h("div", "lbl", "Tamaño"));
      var et = [sel.tam];
      cuerpo.push(chips(it.t.map(function (x) { return { v: x[0], t: tamEs(x[0]), s: soles(x[1]) }; }), false, et, function (v) { sel.tam = v[0]; pintarMitad(); pintarBoton(); }));
    }
    /* Mitad y mitad: en Media y Famiglia se puede elegir un 2.º sabor; se cobra el precio de la más cara */
    var zonaMitad = h("div");
    zonaMitad.style.display = "flex"; zonaMitad.style.flexDirection = "column"; zonaMitad.style.gap = "8px";
    function pintarMitad() {
      zonaMitad.textContent = "";
      var puede = it._sec && it._sec.id === "pizze" && it.t && it.t.length > 1 && sel.tam !== it.t[0][0];
      if (!puede) { sel.mitad = ""; return; }
      var otras = Object.keys(PROD).map(function (k) { return PROD[k]; }).filter(function (o) {
        return o.id !== it.id && o._sec && o._sec.id === "pizze" && !o.agotado && permitido(o) && o.t && o.t.some(function (x) { return x[0] === sel.tam; });
      });
      if (!otras.some(function (o) { return o.id === sel.mitad; })) sel.mitad = "";
      zonaMitad.appendChild(h("div", "lbl", "Mitad y mitad (opcional) · se cobra la más cara"));
      var em = [sel.mitad || ""];
      zonaMitad.appendChild(chips([{ v: "", t: "Un solo sabor" }].concat(otras.map(function (o) {
        return { v: o.id, t: o.n, s: soles(o.t.filter(function (x) { return x[0] === sel.tam; })[0][1]) };
      })), false, em, function (v) { sel.mitad = v[0] || ""; pintarBoton(); }));
    }
    cuerpo.push(zonaMitad); pintarMitad();
    function pintarSalsa() {
      zonaSalsa.textContent = "";
      var s = SALSA[sel.salsa];
      (s && s.op || []).forEach(function (gid) { if (GRUPOS[gid] && (it.op || []).indexOf(gid) < 0) zonaSalsa.appendChild(bloque(gid)); });
    }
    if (it.salsa) {
      cuerpo.push(h("div", "lbl req", "Salsa"));
      var es = sel.salsa ? [sel.salsa] : [];
      cuerpo.push(chips(SALSAS.map(function (s) { var sp = PROD[s.id]; return { v: s.id, t: s.n || (sp && sp.n), s: s.extra ? "+ " + soles(s.extra) : "" }; }), false, es, function (v) {
        Object.keys(sel.ops).forEach(function (g) { if ((it.op || []).indexOf(g) < 0) delete sel.ops[g]; });
        sel.salsa = v[0]; pintarSalsa(); pintarBoton();
      }));
      cuerpo.push(zonaSalsa); pintarSalsa();
    }
    (it.op || []).forEach(function (gid) { if (GRUPOS[gid]) cuerpo.push(bloque(gid)); });
    cuerpo.push(h("div", "lbl", it._cargo ? "Nota (opcional)" : "Indicación para cocina (opcional)"));
    var nota = h("input", "campo"); nota.maxLength = 120; nota.placeholder = "Ej.: sin cebolla, bien cocido…"; nota.value = sel.nota || "";
    nota.addEventListener("input", function () { sel.nota = nota.value.trim(); });
    cuerpo.push(nota); cuerpo.push(err);
    var step = h("div", "step"), out = h("output", null, pres === "peso" ? fmtCuartos(sel.cuartos) : String(sel.cant));
    step.appendChild(btn("−", "", function () {
      if (pres === "peso") { if (sel.cuartos > 1) { sel.cuartos--; out.textContent = fmtCuartos(sel.cuartos); pintarBoton(); } }
      else if (sel.cant > 1) { sel.cant--; out.textContent = sel.cant; pintarBoton(); }
    }));
    step.appendChild(out);
    step.appendChild(btn("+", "", function () {
      if (pres === "peso") { if (sel.cuartos < 40) { sel.cuartos++; out.textContent = fmtCuartos(sel.cuartos); pintarBoton(); } }
      else if (sel.cant < 30) { sel.cant++; out.textContent = sel.cant; pintarBoton(); }
    }));
    if (pres === "peso") step.classList.add("step--peso");
    add = btn("", "btn prim", function () {
      if (it.salsa && !sel.salsa) { err.textContent = "Elige la salsa."; return; }
      var falta = gruposDe(it, sel.salsa).filter(function (g) { return GRUPOS[g].req && !(sel.ops[g] || []).length; })[0];
      if (falta) { err.textContent = "Elige " + GRUPOS[falta].n.toLowerCase() + "."; return; }
      Object.keys(sel.ops).forEach(function (g) { if (!(sel.ops[g] || []).length) delete sel.ops[g]; });
      if (alGuardar) { alGuardar(sel); return; }   // edición de un pedido ya enviado: devuelve la selección sin tocar el carro
      var volverAlPedido = modalPedido;
      if (linea) {
        var c = carro(), i = c.indexOf(linea);
        if (i >= 0) c.splice(i, 1);
      }
      cerrarModal();
      if (pres === "peso") lineasPeso(it, sel.cuartos).forEach(function (x) { agregar(it, { tam: x.tam, salsa: "", ops: {}, nota: sel.nota, cant: x.cant, mitad: "" }); });
      else agregar(it, sel);
      if (volverAlPedido) abrirPedidoCelular();
    });
    pintarBoton();
    if (!linea && !it._cargo) cuerpo.push(btn("Marcar " + it.n + " como agotado", "link-agot", function () { cerrarModal(); cambiarAgotado(it, true); }));
    abrirModal(it.n + (it.g ? " · " + it.g : ""), cuerpo, [step, add]);
  }

  /* ---------- agotados: se marcan desde aquí y se aplican al instante (mozo, QR, delivery) ---------- */
  function ventanaAgotados() {
    var bus = h("input", "campo"); bus.type = "search"; bus.placeholder = "Buscar plato o salsa…";
    var lista = h("div", "agot");
    var todos = Object.keys(PROD).map(function (k) { return PROD[k]; }).concat(SALSAS_TODAS.map(function (x) { return { id: x.id, n: "Salsa " + (x.n || (PROD[x.id] || {}).n || x.id), _salsa: x }; }));
    function estaAgot(it) { return it._salsa ? !!it._salsa.agotado : !!it.agotado; }
    function pintarL() {
      lista.textContent = "";
      var q = norm(bus.value).trim();
      var ver = todos.filter(function (it) { return !q || norm(nombreEs(it) + " " + it.n + " " + (it.g || "")).indexOf(q) >= 0; })
        .sort(function (a, b) { return (estaAgot(b) - estaAgot(a)); });
      ver.slice(0, 80).forEach(function (it) {
        var ag = estaAgot(it);
        var f = btn("", "agot__f" + (ag ? " on" : ""), function () { cambiarAgotado(it, !ag, pintarL); });
        f.appendChild(h("span", null, nombreEs(it)));
        f.appendChild(h("b", null, ag ? "Agotado" : "Disponible"));
        lista.appendChild(f);
      });
    }
    bus.addEventListener("input", pintarL); pintarL();
    abrirModal("Agotados", [h("p", "vacio", "Toca para marcar o desmarcar. Se aplica al instante en tu panel, en los pedidos por QR y en delivery."), bus, lista]);
  }
  function cambiarAgotado(it, agotado, luego) {
    if (agotado && !confirm("¿Marcar " + it.n + " como AGOTADO? Nadie podrá pedirlo (mesa, QR ni delivery) hasta que lo desmarques.")) return;
    guardarDisponibilidad(it, agotado, "", luego);
  }
  function guardarDisponibilidad(it, agotado, tam, luego, local) {
    var o = local ? { mz: "l_disp", t: S.t, id: it.id, disponible: !agotado } : { mz: "agotado", t: S.t, id: it.id, tam: tam || undefined, agotado: agotado };
    optimista(o,
      agotado ? "Marcado como agotado" : "Marcado como disponible", function () {
        if (proyectarAgotados() && document.querySelector(".prods:not(.lt-prods)")) pintarProductos();
        if (luego) luego();
      });
  }

  /* ---------- columna del pedido ---------- */
  function contenidoOrden() {   // pinta la cuenta real + lo agregado al instante que aún se está guardando
    var real = S.cuenta; if (S.mesa && !esPseudo(S.mesa)) S.cuenta = cuentaMesaVisible(real, S.mesa);
    try { return contenidoOrden0(); } finally { S.cuenta = real; }
  }
  function contenidoOrden0() {
    if (esPseudo(S.mesa)) return ordenExterna();
    var w = h("div", "orden"), cab = h("div", "orden__cab"), m = mesaDe(S.mesa);
    cab.appendChild(h("h2", null, etiquetaMesa(S.mesa)));
    if (m) cab.appendChild(h("span", "orden__est e-" + estadoMesa(m), TXT_ESTADO[estadoMesa(m)] + (m.atiende ? " · " + (m.atiende.id === yo() ? "tú" : m.atiende.nombre) : "")));
    if (S.cuenta && S.cuenta.pedidos.length && comandaImpresa(S.mesa)) cab.appendChild(btn("Cobrar", "btn azul peq", function () { cobrar(); }));
    w.appendChild(cab);
    var bq = bloqueQr(m); if (bq) w.appendChild(bq);
    if (m && m.unidas && m.unidas.length) {
      var un = h("div", "unidas-aviso"); un.appendChild(h("span", null, "Cuenta unida con la mesa " + m.unidas.join(", ") + " (una sola cuenta)."));
      un.appendChild(btn("Separar mesas", "btn peq", separarMesasUI)); w.appendChild(un);
    }
    // acciones de la mesa
    var acc = h("div", "orden__acc");
    if (m && m.estado === "libre" && !m.llevar) acc.appendChild(btn("Sentar clientes", "btn peq", function () { sentar(S.mesa); }));
    if (m && m.estado !== "libre" && !m.llevar) acc.appendChild(btn((m.personas ? m.personas + " personas" : "¿Cuántos son?"), "btn peq", function () { var me = S.mesa; pedirPersonas(me, function (n) { guardarPersonas(me, n); }); }));
    if (m && m.alerta) acc.appendChild(h("div", "olvido-txt", "⏰ " + textoAlerta(m)));
    if (m && m.estado !== "libre" && (!m.atiende || m.atiende.id !== yo()) && !esLocalRol()) acc.appendChild(btn("Pasar a mí", "btn peq", function () { ocupar(S.mesa, true); }));
    if (m && m.estado !== "libre" && ((m.atiende && m.atiende.id === yo() && variosMozos()) || esLocalRol())) acc.appendChild(btn(esLocalRol() ? "Asignar mozo" : "Pasar a otro mozo", "btn peq", pasarA));
    if (m && m.estado === "sentada") acc.appendChild(btn(m.llevar ? "Cancelar pedido de recojo" : "Liberar mesa", "btn peq", liberar));
    if (m && !m.llevar && !(m.pagos && m.pagos.length) && (!m.unidas || !m.unidas.length)) acc.appendChild(btn("Juntar mesas", "btn peq", juntarMesasUI));
    if (acc.childNodes.length) w.appendChild(acc);
    var lista = h("div", "orden__lista"), c = carro();
    if (!c.length) lista.appendChild(h("p", "vacio", "Toca los platos para agregarlos al pedido."));
    else lista.appendChild(h("div", "lbl", "Por enviar a cocina"));
    agrupar(c).forEach(function (gr) {
      var l = gr.l, ls = gr.ls, grp = gr.g;
      var it = prodDe(l.id), d = h("div", "linea"), tx = h("div", "d");
      tx.appendChild(document.createTextNode((l.mitad && PROD[l.mitad] ? (nombreEs(it) || l.n) + " con " + nombreEs(PROD[l.mitad]) : (nombreEs(it) || l.n)) + sufijoLinea(l, ls, grp)));
      if (grp) tx.appendChild(h("small", null, NOTA_PESO));
      if (l.llevar) tx.appendChild(h("span", "tag-ll", "PARA LLEVAR"));
      var det = [];
      if (l.salsa && SALSA[l.salsa]) det.push("Salsa " + SALSA[l.salsa].n);
      Object.keys(l.ops || {}).forEach(function (g) { if ((l.ops[g] || []).length) det.push(l.ops[g].join(", ")); });
      if (det.length) tx.appendChild(h("small", null, det.join(" · ")));
      if (l.nota) tx.appendChild(h("em", null, "→ " + l.nota));
      d.appendChild(tx); d.appendChild(h("span", "pr", soles(ls.reduce(function (a, x) { return a + x.unit * x.cant; }, 0))));
      var st = stepLinea(c, l, ls, grp, pintarOrden), conCambiar = conOpciones(it || {}) && !modoPres(it);
      st.appendChild(btn(conCambiar ? "✎ Cambiar" : "✎ Nota", "nota", function () {
        if (it && conCambiar) { fichaOpciones(it, l); return; }
        var n = prompt("Indicación para cocina:", l.nota || ""); if (n == null) return;
        ls.forEach(function (x) { x.nota = n.trim().slice(0, 120); }); guardarCarros(); pintarOrden();
      }));
      st.appendChild(btn("Quitar", "x", function () { ls.forEach(function (x) { c.splice(c.indexOf(x), 1); }); guardarCarros(); refrescarTarjeta(l.id); pintarOrden(); }));
      d.appendChild(st);
      lista.appendChild(d);
    });
    // lo que ya se envió (por el mozo o desde el QR)
    var cu = h("div", "cuenta");
    if (!S.cuenta) cu.appendChild(PG_SPINNER(h("p", "vacio")));
    else if (S.cuenta.pedidos.length) {
      var t3 = h("h3"); t3.appendChild(h("span", null, "En la cuenta")); t3.appendChild(h("span", null, soles(S.cuenta.total))); cu.appendChild(t3);
      if (S.cuenta.pagado > 0.009) {
        var pg = h("div", "pagos-prev");
        pg.appendChild(h("b", null, "Pagado " + soles(S.cuenta.pagado) + " · saldo " + soles(S.cuenta.saldo)));
        (S.cuenta.pagos || []).forEach(function (x) { pg.appendChild(h("small", null, (x.etiqueta || "Pago") + " · " + x.metodo + " " + soles(x.monto) + (x.propina ? " + propina " + soles(x.propina) : "") + (x.hora ? " · " + x.hora : ""))); });
        cu.appendChild(pg);
      }
      S.cuenta.pedidos.forEach(function (p) {
        if (p.lineas) { cu.appendChild(tarjetaServir(mesaDe(S.mesa) || { mesa: S.mesa }, p, false)); return; }
        var d = h("div", "ped");
        d.appendChild(h("div", "m", "#" + p.numero + " · " + p.hora + " · " + (p.mozo ? p.mozo : "desde el QR") + " · " + p.estado));
        d.appendChild(h("pre", null, p.detalle.replace(/ — S\/ [\d.]+/g, "")));
        cu.appendChild(d);
      });
    } else cu.appendChild(h("p", "vacio", "La mesa todavía no tiene pedidos."));
    lista.appendChild(cu);
    w.appendChild(lista);

    var pie = h("div", "orden__pie");
    if (c.length) {
      var notas = h("textarea", "notas"); notas.placeholder = "Comentario para cocina (opcional)"; notas.maxLength = 200;
      notas.value = (carros["_n" + S.mesa] || ""); notas.addEventListener("input", function () { carros["_n" + S.mesa] = notas.value; guardar(K.carros, carros); });
      pie.appendChild(notas);
      var bloq = c.map(function (l) { return motivoFase(prodDe(l.id), !!l.llevar, l.mitad); }).filter(Boolean)[0];
      var enCola = S.enviando;
      var env = btn(!bloq ? "Enviar a cocina · " + soles(totalCarro()) : "No se puede enviar", "btn prim", enviar);
      env.disabled = enCola || !!bloq;
      if (bloq) pie.appendChild(h("p", "err", bloq));
      pie.appendChild(env);
    } else if (S.cuenta && S.cuenta.pedidos.length) {
      var yaImp = comandaImpresa(S.mesa), sal = S.cuenta.saldo != null ? S.cuenta.saldo : S.cuenta.total;
      pie.appendChild(h("div", "pasos", yaImp ? "Paso 2 de 2 · cobrar" : "Paso 1 de 2 · imprime la comanda y llévala a la mesa"));
      pie.appendChild(botonImprimir());
      if (yaImp) {   // REGLA: no se puede cobrar ni cerrar sin haber impreso la comanda
        pie.appendChild(btn((S.cuenta.pagado > 0.009 ? "Cobrar saldo · " + soles(sal) : "Cobrar y cerrar · " + soles(S.cuenta.total)), "btn azul", function () { cobrar(); }));
        pie.appendChild(btn("Dividir cuenta", "btn peq", dividirCuenta));
      }
    }
    w.appendChild(pie);
    return w;
  }
  function pintarOrden() {
    return renderConCola(pintarOrdenBase);
  }
  function pintarOrdenBase() {
    var o = document.querySelector(".carta:not(.lt-carta) > .orden");
    if (o) o.replaceWith(contenidoOrden());
    var continuar = document.querySelector(".lc-continuar");
    if (continuar) continuar.hidden = !unidades();
    var b = document.getElementById("barraPed");
    if (b) {
      b.textContent = "";
      var n = unidades();
      if (n) b.appendChild(btn("Ver pedido (" + n + ") · " + soles(totalCarro()), "btn cta", abrirPedidoCelular));
      if (n && esPseudo(S.mesa)) b.appendChild(btn("Continuar ›", "btn azul", function () { formExterno(S.mesa === DL ? "delivery" : "recojo"); }));
      else if (n) { /* nada más */ }
      else if (esPseudo(S.mesa)) b.appendChild(btn(etiquetaMesa(S.mesa) + " · toca los productos", "btn cta", abrirPedidoCelular));
      else if (S.cuenta && S.cuenta.pedidos.length) {
        b.appendChild(btn("Cuenta · " + soles(S.cuenta.total), "btn cta", abrirPedidoCelular));
        if (comandaImpresa(S.mesa)) b.appendChild(btn("Cobrar", "btn azul", function () { cobrar(); }));
        else b.appendChild(botonImprimir());
      } else b.appendChild(btn(etiquetaMesa(S.mesa) + " · sin pedidos", "btn cta", abrirPedidoCelular));
    }
    if (modalPedido) { var m = capa.querySelector(".modal .orden"); if (m) m.replaceWith(contenidoOrden()); }
  }
  function abrirPedidoCelular() {
    var m = abrirModal("Pedido · " + etiquetaMesa(S.mesa), [contenidoOrden()]);
    m.querySelector(".modal__cuerpo").style.padding = "0";
    modalPedido = true;
  }

  var omitidas = {}, personasPend = {};
  function retirarBorrador(b) {
    if (JSON.stringify(carros[b.clave]) !== JSON.stringify(b.lineas) || (carros["_n" + b.clave] || "") !== b.notas) return false;
    delete carros[b.clave]; delete carros["_n" + b.clave]; guardarCarros();
    return true;
  }
  function retirarBorradorRestaurado(b) {
    var c = carros[b.clave] || [];
    if (JSON.stringify(c.slice(0, b.lineas.length)) !== JSON.stringify(b.lineas)) return;
    var restantes = c.slice(b.lineas.length);
    if (restantes.length) carros[b.clave] = restantes;
    else {
      delete carros[b.clave];
      if (carros["_n" + b.clave] === b.notas) delete carros["_n" + b.clave];
    }
    guardarCarros();
  }
  function reponerBorrador(b) {
    carros[b.clave] = b.lineas.concat(carros[b.clave] || []);
    if (b.notas && !carros["_n" + b.clave]) carros["_n" + b.clave] = b.notas;
    if (b.personas && !personasPend[b.clave]) personasPend[b.clave] = b.personas;
    guardarCarros();
  }
  function enviar() {
    var c = carro(); if (!c.length || S.enviando) return;
    if (esPseudo(S.mesa)) { formExterno(S.mesa === DL ? "delivery" : "recojo"); return; }
    var mesa = S.mesa, mm0 = mesaDe(mesa), visible = cuentaMesaVisible(S.cuenta, mesa);
    // primer pedido de la mesa: preguntar cuántas personas son (se puede omitir)
    if (mm0 && !mm0.llevar && !mm0.personas && !personasPend[mesa] && !(visible && visible.pedidos.length) && !omitidas[mesa]) {
      // las personas viajan dentro del mismo pedido (así el servidor agrega el pan al ajo de cortesía sin falta)
      pedirPersonas(mesa, function (n) { if (n) personasPend[mesa] = n; else omitidas[mesa] = true; enviar(); }, true);
      return;
    }
    var malF = c.map(function (l) { return motivoFase(prodDe(l.id), !!l.llevar, l.mitad); }).filter(Boolean)[0];
    if (malF) { toast(malF + " Quítalas o márcalas «Para llevar».", "mal"); return; }
    S.enviando = true; pintarOrden();
    var cuerpo = { mz: "pedido", t: S.t, mesa: mesa, notas: carros["_n" + mesa] || "", personas: personasPend[mesa] || 0,
      items: c.map(function (l) { return { id: l.id, tam: l.tam, salsa: l.salsa, cant: l.cant, nota: l.nota, ops: l.ops || {}, mitad: l.mitad || "", llevar: l.llevar ? true : undefined }; }) };
    var borrador = { clave: mesa, lineas: c, notas: cuerpo.notas, personas: cuerpo.personas };
    cuerpo.borrador = borrador;
    var suma = totalCarro();
    cuerpo.vista = { s: suma, lineas: c.map(function (l) { return { t: l.cant + "× " + l.n, s: r2(l.cant * l.unit) }; }), h: hhmm(), m: S.mozo.nombre, ts: Date.now() };
    var ventanaPedido = modalPedido && capa.firstChild;
    optimista(cuerpo, "Pedido enviado", function () {
      retirarBorrador(borrador);
      delete personasPend[mesa];
      S.enviando = false;
      if (ventanaPedido && ventanaPedido === capa.firstChild) cerrarModal();
      pintarOrden();
    }).then(function (r) {
      if (!r.ok) { S.enviando = false; pintarOrden(); return; }
      if (r.cuenta && mesa === S.mesa) S.cuenta = r.cuenta;
      // al instante: la mesa queda ocupada (a mi nombre si estaba libre); el sondeo trae el estado real
      var mm = mesaDe(mesa);
      if (mm && r.cuenta) {
        if (mm.estado === "libre" || mm.estado === "sentada") { mm.estado = "cocina"; if (!mm.atiende) mm.atiende = S.mozo; if (!mm.ts) mm.ts = Date.now() + S.desfase; }
        mm.pedidos = r.cuenta.pedidos; mm.total = r.cuenta.total; mm.n = r.cuenta.pedidos.length;
        mm.porServir = r.cuenta.pedidos.reduce(function (a, q) { return a + (q.falta || 0); }, 0);
      }
      S.v = "";
      if (esLocalRol()) toast("Pedido enviado", "ok");
      if (ventanaPedido && ventanaPedido === capa.firstChild) cerrarModal();
      pintar(); sondear();
    }).catch(function () {
      S.enviando = false; pintarOrden();
    });
  }

  /* ---------- cobrar la mesa ----------
     · Un cobro puede ser total (cierra la cuenta) o PARCIAL: si lo pagado es menos que el saldo, queda registrado con su método real y la cuenta sigue abierta con su saldo.
     · Pago mixto: "Pagar con otro método" agrega una línea (efectivo + Yape + tarjeta…), cada una con su monto y su propina.
     · Dividir la cuenta (por ítems, partes iguales o personas): cada parte se cobra aparte con esta misma ventana (parte = { modo, etiqueta, monto, items }).
     · Cada ventana trae su clave (cid): si se reintenta por mala señal, el servidor no registra el cobro dos veces. */
  function cobrar(sugerido, reintento, division, parte, luego) {
    if (!division) { var avc = S.avisos.filter(function (a) { return a.motivo === "cuenta" && String(a.mesa) === String(S.mesa) && a.division && a.division.length > 1; })[0]; if (avc) { division = avc.division; sugerido = sugerido || avc.detalle; } }

    if (!S.cuenta) { if (!reintento) cargarCuenta().then(function () { cobrar(sugerido, true, division, parte, luego); }); return; }
    var cuentaCobro = cuentaMesaVisible(S.cuenta, S.mesa);
    if (!cuentaCobro || !cuentaCobro.pedidos.length) { toast("La mesa " + S.mesa + " no tiene cuenta abierta.", "mal"); return; }
    if (!comandaImpresa(S.mesa)) { toast("Primero imprime la comanda de la mesa " + S.mesa + ".", "mal"); pintarOrden(); return; }
    if (!reintento && carro().length && !confirm("Hay platos sin enviar a cocina en esta mesa. ¿Cobrar igual? (no se incluyen en la cuenta)")) return;
    var mesaCobro = S.mesa;
    var idsCuenta = cuentaCobro.pedidos.filter(function (p) { return p.id; }).map(function (p) { return p.id; });
    var referenciasCobro = cuentaCobro.pedidos.filter(function (p) { return !p.id && p.cid; }).map(function (p) { return p.cid; });
    var registrado = (S.cuenta.pagos || []).reduce(function (n, p) { return n + (Number(p.monto) || 0); }, 0);
    var conAdelanto = Number(S.cuenta.adelantoReserva) > 0 || r2((S.cuenta.pagado || 0) - registrado) > 0;
    var total = cuentaCobro.total, saldo = cuentaCobro.saldo != null ? cuentaCobro.saldo : total, pagadoAntes = cuentaCobro.pagado || 0, metodos = S.metodos, cid = uid();
    var credito = esLocalRol() && window.PG_LOCAL && window.PG_LOCAL.camposCredito ? window.PG_LOCAL.camposCredito() : null;
    if (credito) metodos = metodos.concat("Crédito");
    var objetivo = parte ? Math.min(parte.monto, saldo) : saldo;   // lo que se cobra en esta ventana
    var inicial = metodos.filter(function (m) { return sugerido && norm(sugerido).indexOf(norm(m)) >= 0; })[0] || "";
    var pagos = [{ metodo: inicial, monto: objetivo, propina: 0 }];
    var divOk = !parte && !pagadoAntes && division && division.length > 1 && Math.abs(division.reduce(function (a, x) { return a + x; }, 0) - total) < 0.05;
    if (divOk) pagos = division.map(function (x, i) { return { metodo: inicial, monto: i === division.length - 1 ? r2(total - division.slice(0, -1).reduce(function (a, y) { return a + y; }, 0)) : x, propina: 0 }; });
    var zona = h("div"), resumen = h("div", "resumen"), err = h("p", "err"), ok;
    zona.style.display = "flex"; zona.style.flexDirection = "column"; zona.style.gap = "10px";
    function suma() { return r2(pagos.reduce(function (a, p) { return a + (Number(p.monto) || 0); }, 0)); }
    function restante() { return r2(objetivo - suma()); }
    /* ¿qué pasaría al registrar? "total" = cierra la cuenta; "parcial" = queda saldo; "" = montos no válidos todavía */
    function modo() {
      var s = suma();
      if (s <= 0.009) return saldo <= 0.009 && S.cuenta.adelantoReserva > 0 ? "total" : "";
      if (Math.abs(s - saldo) < 0.01) return "total";
      if (parte) return Math.abs(s - objetivo) < 0.01 ? "parcial" : "";
      return s < saldo ? "parcial" : "";
    }
    function pintarPagos() {
      zona.textContent = "";
      pagos.forEach(function (p, i) {
        var w = h("div", "pago");
        if (pagos.length > 1) {
          var tt = h("div", "fila"); tt.appendChild(h("b", null, "Pago " + (i + 1))); tt.appendChild(h("span", "esp"));
          tt.appendChild(btn("Quitar", "btn peq", function () { pagos.splice(i, 1); if (pagos.length === 1) pagos[0].monto = objetivo; pintarPagos(); }));
          w.appendChild(tt);
        }
        var em = p.metodo ? [p.metodo] : [], extra = h("div", "pago__extra");
        w.appendChild(chips(metodos.map(function (m) { return { v: m, t: m }; }), false, em, function (v) { p.metodo = v[0]; err.textContent = ""; if (/tarjeta/i.test(p.metodo || "") && !comp.tipo && !comp.toco && (S.comprobantes || ["Boleta"]).indexOf("Boleta") >= 0) { comp.tipo = "Boleta"; if (typeof pintarComp === "function") pintarComp(); } pintarExtra(); verCredito(); }));   // con tarjeta va boleta (Piero 5-dic)
        w.appendChild(extra);
        // Yape / Plin: sin QR en el panel del mozo. Efectivo: calcular el vuelto.
        function pintarExtra() {
          extra.textContent = "";
          if (/^(yape|plin)$/i.test(p.metodo)) {
            pintarQrCobro(extra, p.metodo);   // el panel del local no muestra QR
          } else if (/efectivo/i.test(p.metodo)) {
            var f = h("div", "fila"), inp = h("input", "campo"), out = h("b", "vuelto");
            inp.type = "number"; inp.inputMode = "decimal"; inp.placeholder = "Paga con… (opcional)";
            inp.addEventListener("input", function () {
              var v = Number(inp.value) || 0, debe = (Number(p.monto) || 0) + (Number(p.propina) || 0);
              out.textContent = v ? (v >= debe ? "Vuelto " + soles(v - debe) : "Faltan " + soles(debe - v)) : "";
            });
            f.appendChild(h("label", null, "Recibe")); f.appendChild(inp); f.appendChild(out); extra.appendChild(f);
          }
        }
        pintarExtra();
        var f1 = h("div", "fila"), lab1 = h("label", null, "Monto"), mo = h("input", "campo");
        mo.type = "number"; mo.inputMode = "decimal"; mo.step = "0.01"; mo.min = "0"; mo.value = p.monto;
        mo.addEventListener("input", function () { p.monto = Number(mo.value) || 0; pintarResumen(); });
        f1.appendChild(lab1); f1.appendChild(mo); w.appendChild(f1);
        var f2 = h("div", "fila"), lab2 = h("label", null, "Propina"), pr = h("input", "campo");
        pr.type = "number"; pr.inputMode = "decimal"; pr.step = "0.5"; pr.min = "0"; pr.placeholder = "0"; pr.value = p.propina || "";
        pr.addEventListener("input", function () { p.propina = Number(pr.value) || 0; pintarResumen(); });
        f2.appendChild(lab2); f2.appendChild(pr); w.appendChild(f2);
        var rap = h("div", "chips");
        [["Sin propina", 0], ["S/ 2", 2], ["S/ 5", 5], ["S/ 10", 10], ["10%", -10]].forEach(function (x) {
          rap.appendChild(btn(x[0], "", function () { p.propina = x[1] < 0 ? r2((Number(p.monto) || 0) * 0.1) : x[1]; pr.value = p.propina || ""; pintarResumen(); }));
        });
        w.appendChild(rap);
        zona.appendChild(w);
      });
      zona.appendChild(btn("Pago mixto: agregar otro método de pago", "btn peq", function () {
        var falta = restante(); if (falta <= 0 && pagos.length) { pagos[pagos.length - 1].monto = r2(pagos[pagos.length - 1].monto / 2); falta = restante(); }
        pagos.push({ metodo: "", monto: Math.max(0, falta), propina: 0 }); pintarPagos();
      }));
      pintarResumen(); verCredito();
    }
    function verCredito() { if (credito) credito.nodo.hidden = !pagos.some(function (p) { return p.metodo === "Crédito"; }); }
    function pintarResumen() {
      var m = modo(), falta = restante(), prop = r2(pagos.reduce(function (a, p) { return a + (Number(p.propina) || 0); }, 0));
      resumen.className = "resumen " + (m ? "ok" : "mal");
      resumen.textContent = "";
      var txt = m === "total" ? "✓ " + (pagadoAntes || parte ? "Con esto la cuenta queda pagada" : "Cuenta completa")
        : m === "parcial" ? "Pago parcial: quedará un saldo de " + soles(r2(saldo - suma()))
        : falta > 0 ? "Falta " + soles(falta) + (parte ? " de esta parte" : " (o registra solo un pago parcial)") : "Sobra " + soles(-falta);
      resumen.appendChild(h("span", null, txt));
      resumen.appendChild(h("span", null, prop ? "Propina " + soles(prop) : ""));
      if (ok) { ok.textContent = m === "parcial" ? "Registrar pago parcial" : "✓ Registrar cobro"; }
      compDiv.style.display = m === "parcial" ? "none" : "";
    }
    /* comprobante: Sin comprobante / Boleta / Factura (solo los tipos habilitados en el panel; se pide al cerrar la cuenta) */
    var comp = { tipo: "", doc: "", razon: "", correo: "" }, compDiv = h("div", "pago");
    function pintarComp() {
      compDiv.textContent = "";
      var tipos = S.comprobantes || ["Boleta", "Factura"];
      if (!tipos.length) return;
      compDiv.appendChild(h("b", null, "Comprobante"));
      compDiv.appendChild(chips([{ v: "", t: "Sin comprobante" }].concat(tipos.map(function (t) { return { v: t, t: t }; })), false, [comp.tipo], function (v) { comp.tipo = v[0] || ""; comp.toco = true; err.textContent = ""; pintarComp(); }));
      if (!comp.tipo) return;
      function campo(rot, k, ph, tipo, modo2) {
        var f = h("div", "fila"), i = h("input", "campo");
        i.type = tipo || "text"; i.placeholder = ph; i.value = comp[k]; if (modo2) i.inputMode = modo2;
        i.addEventListener("input", function () { comp[k] = i.value; });
        f.appendChild(h("label", null, rot)); f.appendChild(i); compDiv.appendChild(f); return i;
      }
      var iDoc = campo(comp.tipo === "Factura" ? "RUC" : "DNI (opcional)", "doc", comp.tipo === "Factura" ? "11 dígitos" : "8 dígitos", "text", "numeric");
      var iRaz = campo(comp.tipo === "Factura" ? "Razón social" : "Nombre (opcional)", "razon", "");
      autoDocMozo(iDoc, function (r) { iRaz.value = comp.razon = r.razon || r.nombre || iRaz.value; });
      // Piero 13-dic: en el local, elegir entre los clientes ya registrados (DNI para boleta, RUC para factura).
      if (esLocalRol() && window.PG_LOCAL && PG_LOCAL.selectorCliente) compDiv.appendChild(PG_LOCAL.selectorCliente(function () { return comp.tipo; }, function (c) { comp.doc = c.doc || ""; comp.razon = c.razon || c.nombre || ""; comp.correo = c.correo || comp.correo; pintarComp(); }));
      campo("Correo (opcional)", "correo", "cliente@correo.com", "email");
      // el IGV lo decide el sistema (boleta de mesa: tasa restaurante; factura, llevar, delivery y tienda: 18%): solo se muestra
      var pv = PG_SPINNER(h("p", "cpe-prev")); compDiv.appendChild(pv);
      api({ mz: "cpe_previa", t: S.t, mesa: S.mesa, tipo: comp.tipo }).then(function (r) {
        pv.textContent = !(r && r.ok) ? "" : (r.partes && r.partes.length > 1) ? "Se emiten " + r.partes.length + " boletas: " + r.partes.map(function (x) { return x.etiqueta + " IGV " + x.tasa + "% " + soles(x.total); }).join(" + ") : "IGV " + r.tasa + "% · " + (r.motivo || "") + (r.total != null ? " · total " + soles(r.total) : "");
      }).catch(function () { pv.textContent = ""; });
    }
    pintarComp();
    var cab = h("div", "tot"); cab.appendChild(h("span", null, "Total de la cuenta")); cab.appendChild(h("span", null, soles(total)));
    var cabs = [cab];
    if (pagadoAntes > 0.009) {
      var c2 = h("div", "tot sub"); c2.appendChild(h("span", null, "Ya pagado (" + ((S.cuenta.pagos || []).length) + " pago" + ((S.cuenta.pagos || []).length === 1 ? "" : "s") + ")")); c2.appendChild(h("span", null, "− " + soles(pagadoAntes))); cabs.push(c2);
      var c3 = h("div", "tot"); c3.appendChild(h("span", null, "Saldo por cobrar")); c3.appendChild(h("span", null, soles(saldo))); cabs.push(c3);
    }
    if (parte) { var c4 = h("div", "tot parte"); c4.appendChild(h("span", null, "Parte: " + (parte.etiqueta || "")));  c4.appendChild(h("span", null, soles(objetivo))); cabs.push(c4); }
    var notaDiv = division && division.length > 1 && !parte ? h("p", "aviso-ef", divOk ? "El cliente pidió dividir la cuenta en " + division.length + ": " + division.map(soles).join(" · ") + ". Ya está separada abajo; elige el método de cada uno."
      : "El cliente pidió dividir en " + division.length + ", pero la cuenta cambió desde entonces. Divide a mano.") : null;
    var dividirB = !parte && S.cuenta.pedidos.length ? btn("Dividir la cuenta (por ítems, partes iguales o personas)", "btn peq", function () { cerrarModal(); dividirCuenta(); }) : null;
    var enviando = false;
    ok = btn("✓ Registrar cobro", "btn azul", function () {
      var m = modo();
      if (enviando) return;
      if (pagos.some(function (p) { return !p.metodo && (Number(p.monto) || 0) > 0; })) { err.textContent = "Elige el método de cada pago."; return; }
      if (!m) { err.textContent = parte ? "Los montos deben sumar " + soles(objetivo) + " (la parte de " + (parte.etiqueta || "esta persona") + ")." : "Los montos deben sumar " + soles(saldo) + " (o menos, para un pago parcial)."; return; }
      if (m === "total" && comp.tipo === "Factura" && (!/^\d{11}$/.test(comp.doc.replace(/\D/g, "")) || comp.razon.trim().length < 3)) { err.textContent = "Para factura escribe el RUC (11 dígitos) y la razón social."; return; }
      if (m === "total" && comp.tipo === "Boleta" && comp.doc && !/^(\d{8}|\d{11})$/.test(comp.doc.replace(/\D/g, ""))) { err.textContent = "El DNI tiene 8 dígitos."; return; }
      if (m === "total" && comp.tipo === "Boleta" && total > 700 && (!/^(\d{8}|\d{11})$/.test(comp.doc.replace(/\D/g, "")) || comp.razon.trim().length < 3)) { err.textContent = "Boleta de más de S/ 700: SUNAT pide DNI y nombre del cliente."; return; }
      var envio = pagos.filter(function (p) { return (Number(p.monto) || 0) > 0 || (Number(p.propina) || 0) > 0; });
      var deuda = envio.filter(function (p) { return p.metodo === "Crédito"; });
      var datosCredito = deuda.length && credito ? credito.leer() : null;
      if (deuda.length && (!datosCredito || deuda.some(function (p) { return p.propina > 0; }))) { err.textContent = "Completa el crédito y quita su propina."; return; }
      function cerrarCobro() {
        cerrarModal();
        if (m === "total") { delete divEstado[mesaCobro]; S.vista = "mesas"; pintar(); }
      }
      var electronico = m === "total" && !!comp.tipo, requiereConfirmacion = electronico || conAdelanto;
      enviando = true;
      if (requiereConfirmacion) { ok.disabled = true; PG_SPINNER(ok, electronico ? "Enviando a SUNAT" : "Confirmando adelanto"); }
      (requiereConfirmacion ? accionMozo : optimista)({ mz: m === "parcial" ? "cobrarparcial" : "cobrar", t: S.t, mesa: mesaCobro, total: total, pagos: envio, credito: datosCredito, idem: cid, cid: cid, comp: m === "total" && comp.tipo ? comp : null, ids: idsCuenta, referenciasCobro: referenciasCobro, conAdelanto: conAdelanto, pagadoAntes: pagadoAntes, localVista: { pagadoAntes: pagadoAntes },
        parte: parte ? { modo: parte.modo, etiqueta: parte.etiqueta, items: parte.items || [], k: parte.k || 0, n: parte.n || 0 } : (m === "parcial" ? { modo: "persona", etiqueta: "Pago parcial" } : null) }, m === "parcial" ? "Pago registrado" : "Cobro registrado", requiereConfirmacion ? null : cerrarCobro).then(function (r) {
        if (requiereConfirmacion) {
          if (r.ok) cerrarCobro();
          else { ok.disabled = false; pintarResumen(); err.textContent = r.error || "No se pudo confirmar el cobro."; }
        }
        if (r.ok && datosCredito) window.PG_LOCAL.refrescarCreditos();
        enviando = false;
        if (!r.ok) {
          if (r.cambio && r.cuenta && S.mesa === mesaCobro) S.cuenta = r.cuenta;
          pintarOrden();
          return;
        }
        if (r.cuenta && S.mesa === mesaCobro) S.cuenta = r.cuenta;
        if (r.repetido) {
          var rc = (r.cpes && r.cpes.length) ? r.cpes : (r.cpe ? [r.cpe] : []);
          toast("Ese cobro ya estaba registrado." + rc.map(function (c) { return c.ok ? " · " + c.tipo + " " + c.serie + "-" + c.numero : " · ⚠ " + (c.tipo || "") + " NO emitida: " + (c.error || "pendiente en 🧾"); }).join(""), rc.some(function (c) { return !c.ok; }) ? "mal" : "ok");
          S.v = ""; sondear(); cargarCuenta(); return;
        }
        if (r.parcial) {
          toast("✓ Pago parcial de " + soles(suma()) + " registrado · saldo " + soles(r.saldo), "ok");
          if (S.mesa !== mesaCobro || !S.cuenta) return;
          S.cuenta.pagado = r.pagado; S.cuenta.saldo = r.saldo;
          S.cuenta.pagos = (S.cuenta.pagos || []).concat(envio.map(function (p) { return { etiqueta: parte ? parte.etiqueta : "Pago parcial", modo: parte ? parte.modo : "persona", k: parte && parte.k || 0, n: parte && parte.n || 0, metodo: p.metodo, monto: p.monto, propina: p.propina || 0 }; }));
          S.cuenta.pagadoItems = (S.cuenta.pagadoItems || []).concat(parte && parte.items || []);
          S.v = ""; sondear();
          if (luego) luego(); else pintarOrden();
          return;
        }
        var cps = (r.cpes && r.cpes.length) ? r.cpes : (r.cpe ? [r.cpe] : []), cpeMal = !!comp.tipo && (!cps.length || cps.some(function (c) { return !c.ok; }));
        var cpeTxt = !comp.tipo ? "" : !cps.length ? " · ⚠ " + comp.tipo + " NO emitida: queda pendiente en Comprobantes" : cps.map(function (c) { return c.ok ? " · " + c.tipo + " " + c.serie + "-" + c.numero + " emitida" : " · ⚠ " + (c.tipo || comp.tipo) + " NO emitida: " + (c.error || "queda pendiente en Comprobantes"); }).join("");
        toast("✓ Mesa " + r.mesa + " cobrada" + cpeTxt + (r.propina ? " · propina " + soles(r.propina) : ""), cpeMal ? "mal" : "ok");
        CPL.ts = 0;
        if (S.mesa === mesaCobro && S.vista === "mesas") pintar();
      }).catch(function () { enviando = false; ok.disabled = false; pintarResumen(); err.textContent = "Sin conexión. Intenta de nuevo (no se cobrará dos veces)."; });
    });
    pintarPagos();
    abrirModal((parte ? "Cobrar parte · " : "Cobrar ") + etiquetaMesa(S.mesa), cabs.concat([notaDiv, dividirB, zona, credito && credito.nodo, compDiv, resumen, err]), [ok]);
    pintarResumen();
  }

  /* ---------- dividir la cuenta ----------
     Tres formas: por ítems (cada persona se asigna sus platos), partes iguales (N partes) y por persona (monto libre por persona).
     Cada parte se cobra con la ventana de cobro (con su método, mixto si hace falta); queda un saldo hasta que se paga todo y la mesa se cierra sola.
     Lo ya pagado viene del servidor (pagos y platos pagados), así se ve igual desde cualquier equipo. */
  var divEstado = {};
  function dividirCuenta() {
    if (!S.cuenta || !S.cuenta.pedidos.length) { toast("La mesa no tiene cuenta abierta.", "mal"); return; }
    var mesa = S.mesa, D = divEstado[mesa] = divEstado[mesa] || { modo: "iguales", n: 2, personas: [{ n: "Persona 1", m: 0 }, { n: "Persona 2", m: 0 }], asign: {} };
    var cont = h("div", "dividir");
    function lineas() {
      var r = [];
      S.cuenta.pedidos.forEach(function (p) { (p.lineas || []).forEach(function (l, i) { r.push({ k: p.id + ":" + i, t: l.t, d: l.d, s: Number(l.s) || 0, ped: p.numero }); }); });
      return r;
    }
    function pagosDe(modo, f) { return (S.cuenta.pagos || []).filter(function (x) { return x.modo === modo && f(x); }); }
    function saldo() { return S.cuenta.saldo != null ? S.cuenta.saldo : S.cuenta.total; }
    function metodosTxt(arr) { var m = []; arr.forEach(function (x) { if (m.indexOf(x.metodo) < 0) m.push(x.metodo); }); return m.join(" + "); }
    function filaParte(titulo, sub, monto, pagada, metodosYa, alCobrar, extra) {
      var f = h("div", "dv__fila" + (pagada ? " pagada" : ""));
      var tx = h("div", "dv__tx"); tx.appendChild(h("b", null, titulo)); if (sub) tx.appendChild(h("small", null, sub)); f.appendChild(tx);
      if (extra) f.appendChild(extra);
      f.appendChild(h("span", "dv__m", soles(monto)));
      if (pagada) f.appendChild(h("span", "dv__ok", "✓ Pagada" + (metodosYa ? " · " + metodosYa : "")));
      else { var b = btn("Cobrar", "btn peq azul", alCobrar); b.disabled = monto <= 0.009; f.appendChild(b); }
      return f;
    }
    function pintar2() {
      cont.textContent = "";
      var total = S.cuenta.total, sal = saldo();
      var res = h("div", "tot"); res.appendChild(h("span", null, "Total " + soles(total) + (S.cuenta.pagado > 0.009 ? " · pagado " + soles(S.cuenta.pagado) : ""))); res.appendChild(h("b", null, "Saldo " + soles(sal)));
      cont.appendChild(res);
      cont.appendChild(segmento([["iguales", "Partes iguales"], ["items", "Por ítems"], ["persona", "Por persona"]], D.modo, function (v) { D.modo = v; pintar2(); }));
      var cuerpo = h("div", "dv__cuerpo"); cont.appendChild(cuerpo);
      if (D.modo === "iguales") {
        var step = h("div", "step"), out = h("output", null, String(D.n));
        var yaN = (S.cuenta.pagos || []).filter(function (x) { return x.modo === "iguales" && x.n; })[0];
        if (yaN) D.n = yaN.n;
        out.textContent = String(D.n);
        if (!yaN) {
          step.appendChild(btn("−", "", function () { if (D.n > 2) { D.n--; pintar2(); } }));
          step.appendChild(out);
          step.appendChild(btn("+", "", function () { if (D.n < 12) { D.n++; pintar2(); } }));
          var sw = h("div", "dv__n"); sw.appendChild(h("span", null, "¿Entre cuántos?")); sw.appendChild(step); cuerpo.appendChild(sw);
        } else cuerpo.appendChild(h("p", "vacio", "Dividida en " + D.n + " partes iguales."));
        var base = Math.floor(total / D.n * 100) / 100, ult = r2(total - base * (D.n - 1));
        for (var i = 1; i <= D.n; i++) (function (k) {
          var monto = k === D.n ? ult : base, ya = pagosDe("iguales", function (x) { return x.k === k; });
          cuerpo.appendChild(filaParte("Parte " + k + " de " + D.n, "", Math.min(monto, sal), ya.length > 0, metodosTxt(ya),
            function () { cobrarParte({ modo: "iguales", etiqueta: "Parte " + k + " de " + D.n, monto: monto, k: k, n: D.n }); }));
        })(i);
      } else if (D.modo === "persona") {
        D.personas.forEach(function (p, i) {
          var ya = pagosDe("persona", function (x) { return x.etiqueta === p.n; });
          var inp = h("input", "campo"); inp.value = p.n; inp.maxLength = 30; inp.setAttribute("aria-label", "Nombre");
          inp.addEventListener("change", function () { p.n = inp.value.trim() || "Persona " + (i + 1); });
          var mo = h("input", "campo dv__in"); mo.type = "number"; mo.inputMode = "decimal"; mo.step = "0.01"; mo.min = "0"; mo.value = p.m || ""; mo.placeholder = "S/";
          mo.addEventListener("change", function () { p.m = Math.max(0, Number(mo.value) || 0); pintar2(); });
          var f = h("div", "dv__fila" + (ya.length ? " pagada" : "")); f.appendChild(inp); f.appendChild(mo);
          if (ya.length) f.appendChild(h("span", "dv__ok", "✓ Pagada · " + metodosTxt(ya)));
          else {
            var b = btn("Cobrar", "btn peq azul", function () { p.n = inp.value.trim() || p.n; p.m = Number(mo.value) || 0; cobrarParte({ modo: "persona", etiqueta: p.n, monto: p.m }); });
            b.disabled = !(Number(p.m) > 0.009); f.appendChild(b);
            f.appendChild(btn("×", "btn peq", function () { D.personas.splice(i, 1); pintar2(); }));
          }
          cuerpo.appendChild(f);
        });
        var f2 = h("div", "fila");
        f2.appendChild(btn("Agregar persona", "btn peq", function () { D.personas.push({ n: "Persona " + (D.personas.length + 1), m: 0 }); pintar2(); }));
        f2.appendChild(btn("Repartir el saldo en partes iguales", "btn peq", function () {
          var pend = D.personas.filter(function (p) { return !pagosDe("persona", function (x) { return x.etiqueta === p.n; }).length; });
          if (!pend.length) return;
          var b2 = Math.floor(sal / pend.length * 100) / 100; pend.forEach(function (p, i) { p.m = i === pend.length - 1 ? r2(sal - b2 * (pend.length - 1)) : b2; }); pintar2();
        }));
        cuerpo.appendChild(f2);
        var asig = r2(D.personas.reduce(function (a, p) { return a + (pagosDe("persona", function (x) { return x.etiqueta === p.n; }).length ? 0 : Number(p.m) || 0); }, 0));
        cuerpo.appendChild(h("p", asig - sal > 0.009 ? "err" : "vacio", asig - sal > 0.009 ? "Los montos superan el saldo (" + soles(sal) + ")." : "Sin asignar: " + soles(r2(sal - asig))));
      } else {
        var pagadasK = S.cuenta.pagadoItems || [], todas = lineas();
        var pf = h("div", "dv__pers");
        D.personas.forEach(function (p, i) {
          var inp = h("input", "campo"); inp.value = p.n; inp.maxLength = 30; inp.setAttribute("aria-label", "Nombre");
          inp.addEventListener("change", function () { var viejo = p.n; p.n = inp.value.trim() || viejo; pintar2(); });
          pf.appendChild(inp);
        });
        pf.appendChild(btn("➕", "btn peq", function () { D.personas.push({ n: "Persona " + (D.personas.length + 1), m: 0 }); pintar2(); }));
        if (D.personas.length > 1) pf.appendChild(btn("➖", "btn peq", function () { var q = D.personas.pop(); Object.keys(D.asign).forEach(function (k) { if (D.asign[k] === q.n) delete D.asign[k]; }); pintar2(); }));
        cuerpo.appendChild(pf);
        cuerpo.appendChild(h("p", "vacio", "Elige a quién se le cobra cada plato."));
        todas.forEach(function (l) {
          var pagado = pagadasK.indexOf(l.k) >= 0, f = h("div", "dv__fila dv__item" + (pagado ? " pagada" : ""));
          var tx = h("div", "dv__tx"); tx.appendChild(h("b", null, l.t)); if (l.d) tx.appendChild(h("small", null, l.d)); f.appendChild(tx);
          f.appendChild(h("span", "dv__m", soles(l.s)));
          if (pagado) f.appendChild(h("span", "dv__ok", "✓ Pagado"));
          else {
            var sel = h("select", "dv__sel"); sel.setAttribute("aria-label", "Asignar a");
            var o0 = h("option", null, "— sin asignar —"); o0.value = ""; sel.appendChild(o0);
            D.personas.forEach(function (p) { var o = h("option", null, p.n); o.value = p.n; sel.appendChild(o); });
            sel.value = D.asign[l.k] || "";
            sel.addEventListener("change", function () { if (sel.value) D.asign[l.k] = sel.value; else delete D.asign[l.k]; pintar2(); });
            f.appendChild(sel);
          }
          cuerpo.appendChild(f);
        });
        var sinAsignar = todas.filter(function (l) { return pagadasK.indexOf(l.k) < 0 && !D.asign[l.k]; });
        D.personas.forEach(function (p) {
          var mias = todas.filter(function (l) { return pagadasK.indexOf(l.k) < 0 && D.asign[l.k] === p.n; });
          var ya = pagosDe("items", function (x) { return x.etiqueta === p.n; });
          var monto = r2(mias.reduce(function (a, l) { return a + l.s; }, 0));
          var resto = todas.filter(function (l) { return pagadasK.indexOf(l.k) < 0 && D.asign[l.k] !== p.n; });
          if (!resto.length && mias.length) monto = sal;   // la última persona paga el saldo exacto (incluye descuentos o ajustes)
          if (ya.length && !mias.length) cuerpo.appendChild(filaParte(p.n, "", ya.reduce(function (a, x) { return a + x.monto; }, 0), true, metodosTxt(ya), null));
          else cuerpo.appendChild(filaParte(p.n, mias.length + (mias.length === 1 ? " plato" : " platos"), Math.min(monto, sal), false, "", function () {
            cobrarParte({ modo: "items", etiqueta: p.n, monto: monto, items: mias.map(function (l) { return l.k; }) });
          }));
        });
        if (sinAsignar.length) cuerpo.appendChild(h("p", "vacio", sinAsignar.length + (sinAsignar.length === 1 ? " plato sin asignar." : " platos sin asignar.")));
      }
    }
    function cobrarParte(parte) {
      if (parte.monto > saldo() + 0.009) parte.monto = saldo();
      cobrar(null, true, null, parte, function () { if (S.cuenta && S.cuenta.pedidos.length) dividirCuenta(); });
    }
    pintar2();
    abrirModal("Dividir cuenta · " + etiquetaMesa(mesa), [cont], [btn("Cerrar", "btn", cerrarModal), btn("Cobrar todo el saldo", "btn azul", function () { cerrarModal(); cobrar(null, true); })]);
  }

  /* =========================== PESTAÑAS: «Todos» · «Mesas» · «Para llevar y delivery» ===========================
     · «Todos»: tablero con los pedidos en orden de salida (mesa, para llevar, delivery), filtros rápidos y el mapa de reparto desplegable.
       Es la pestaña inicial SOLO si tiene algo; si no, se abre «Mesas» (nunca una vista vacía).
     · El mapa del salón desplegable está arriba en todas las pestañas (cerrado por defecto; recuerda si se dejó abierto). */
  function hayPedidosActivos() { return itemsTodos("todo").length > 0; }
  function elegirPestInicial() {
    S.pestElegida = true;
    if (LOCAL) { if (!LOCAL.tabValida(S.pest)) S.pest = "todos"; return; }
    var g = S.pest;
    if (g === "todos" || !g) S.pest = hayPedidosActivos() ? "todos" : "mesas";
    else if (g === "llevar") S.pest = "llevar";
    else S.pest = "mesas";
  }
  function irPest(p) { S.pest = p; guardar(K.pest, p); S.vista = "mesas"; pintar(); window.scrollTo(0, 0); }
  function barraPest() {
    var w = h("div", "pest");
    var tabs = h("div", "pest__tabs"), nT = itemsTodos("todo").length, nL = S.externos.length + legadoLlevar().length;
    [["todos", "Todos", nT], ["mesas", "Mesas", 0], ["llevar", window.innerWidth >= 480 ? "Recojo y delivery" : "Recojo/Delivery", nL], ["comp", window.innerWidth >= 480 ? "Comprobantes" : "Boletas", 0]].forEach(function (x) {
      var b = btn("", "pest__tab" + (S.pest === x[0] ? " on" : ""), function () { irPest(x[0]); });
      b.appendChild(document.createTextNode(x[1])); if (x[2]) b.appendChild(h("span", "pest__n", String(x[2])));
      b.setAttribute("aria-pressed", S.pest === x[0] ? "true" : "false");
      tabs.appendChild(b);
    });
    w.appendChild(tabs);
    var acc = h("div", "pest__acc");
    acc.appendChild(btn("＋ Recojo", "btn grande llevar", function () { nuevoExterno(LL); }));
    acc.appendChild(btn("＋ Delivery", "btn grande deliv", function () { nuevoExterno(DL); }));
    w.appendChild(acc);
    return w;
  }
  function vistaPrincipal() {
    var w = h("div", "principal");
    if (!S.recibido) { w.appendChild(PG_SPINNER(h("p", "vacio"))); return w; }
    if (!S.pestElegida) elegirPestInicial();
    var cont = document.createDocumentFragment();
    cont.appendChild(barraPest());
    if (S.pest === "todos") cont.appendChild(vistaTodos());
    else if (S.pest === "llevar") cont.appendChild(vistaLlevar());
    else if (S.pest === "comp") cont.appendChild(vistaComprobantes());
    else cont.appendChild(vistaMesas());
    w.appendChild(cont);
    ultimaFirmaPest = firmaPest();
    return w.childNodes.length === 1 ? w.firstChild : w;
  }
  /* ---------- 🧾 Comprobantes emitidos (Piero 5-dic): ver y ANULAR desde el mozo ----------
     Anular = baja legal ante SUNAT (comunicación de baja en facturas, resumen diario en boletas). Nunca se borra: queda ANULADO. */
  var CPL = { lista: null, ts: 0, cargando: false, err: "" };
  function cargarCpe(forzar) {
    if (CPL.cargando || (!forzar && CPL.lista && Date.now() - CPL.ts < 30000)) return;
    CPL.cargando = true;
    api({ mz: "cpe_lista", t: S.t }).then(function (r) { CPL.cargando = false; CPL.ts = Date.now(); if (r && r.ok) { CPL.lista = r.comprobantes || []; CPL.err = ""; } else CPL.err = (r && r.error) || "No se pudo cargar."; if (S.pest === "comp") pintar(); })
      .catch(function () { CPL.cargando = false; CPL.err = "Sin conexión."; if (S.pest === "comp") pintar(); });
  }
  function vistaComprobantes() {
    cargarCpe(false);
    var w = h("div", "cpl");
    var cab = h("div", "cpl__cab"); cab.appendChild(h("b", null, "Comprobantes de hoy")); cab.appendChild(h("span", "esp")); cab.appendChild(btn("↻", "btn peq", function () { cargarCpe(true); pintar(); })); w.appendChild(cab);
    if (CPL.err) w.appendChild(h("p", "err", CPL.err));
    if (!CPL.lista) { w.appendChild(PG_SPINNER(h("p", "vacio"))); return w; }
    if (!CPL.lista.length) { w.appendChild(h("p", "vacio", "Todavía no hay comprobantes emitidos hoy.")); return w; }
    CPL.lista.forEach(function (c) {
      var anul = /anul/i.test(c.estado || ""), d = h("div", "cpl__f" + (anul ? " anulado" : ""));
      var tx = h("div", "cpl__tx");
      tx.appendChild(h("b", null, (c.tipo || "") + " " + (c.serie || "") + "-" + (c.numero || "")));
      tx.appendChild(h("small", null, [c.hora + (c.fecha && c.dia && c.fecha !== c.dia ? " (" + c.fecha.slice(8, 10) + "/" + c.fecha.slice(5, 7) + ")" : ""), c.mesa ? "Mesa " + c.mesa : c.canal, c.cliente || "Cliente varios", c.doc, (c.tasa != null ? "IGV " + c.tasa + "%" : "")].filter(Boolean).join(" · ")));
      d.appendChild(tx);
      var der = h("div", "cpl__der"); der.appendChild(h("b", null, soles(c.total || 0))); der.appendChild(h("span", "cpl__est" + (anul ? " mal" : /emitid|acept/i.test(c.estado || "") ? " ok" : ""), c.estado || ""));
      if (c.anulable && !anul) der.appendChild(btn("Anular", "btn peq mal", function () { anularCpe(c); }));
      else if (!anul && c.motivoNo) der.appendChild(h("small", null, c.motivoNo));
      d.appendChild(der); w.appendChild(d);
    });
    return w;
  }
  function anularCpe(c) {
    var motivo = "Error en los datos del cliente", sel = h("select", "campo");
    ["Error en los datos del cliente", "Error en el monto o los productos", "Venta cancelada", "Emitido por error"].forEach(function (m) { var o = h("option", null, m); o.value = m; sel.appendChild(o); });
    sel.addEventListener("change", function () { motivo = sel.value; });
    var cuerpo = [h("p", null, "Vas a anular la " + c.tipo + " " + c.serie + "-" + c.numero + " por " + soles(c.total || 0) + "."),
      h("p", "aviso-ef", "Se informa la baja a SUNAT. El comprobante no se borra: queda ANULADO. Si el cliente necesita otro, emítelo de nuevo con los datos correctos."), sel];
    var chk = h("input"); chk.type = "checkbox"; var lab = h("label", "chk-anular"); lab.appendChild(chk); lab.appendChild(document.createTextNode(" " + "Confirmo que el cliente NO se llevó este comprobante (o lo devolvió).")); cuerpo.push(lab);
    chk.addEventListener("change", function () { b.disabled = !chk.checked; });
    var b = btn("Anular comprobante", "btn prim mal", function () {
      b.disabled = true; b.textContent = "Anulando…";
      accionMozo({ mz: "cpe_anular", t: S.t, id: c.id, motivo: motivo }).then(function (r) {
        if (!r || !r.ok) { b.disabled = false; b.textContent = "Anular comprobante"; toast((r && r.error) || "No se pudo anular.", "mal"); return; }
        cerrarModal(); toast(c.tipo + " " + c.serie + "-" + c.numero + " · " + (r.estado || "Anulación enviada"), "ok"); cargarCpe(true);
      }).catch(function () { b.disabled = false; b.textContent = "Anular comprobante"; toast("Sin conexión: no se anuló. Intenta de nuevo.", "mal"); });
    });
    b.disabled = true;
    abrirModal("Anular comprobante", cuerpo, [btn("Cancelar", "btn", cerrarModal), b]);
  }
  /* nuevo pedido sin mesa: abre la carta con su propio carrito */
  function nuevoExterno(cual) { S.pest = "llevar"; abrirMesa(cual); }

  /* ---------- «Todos»: pedidos en orden de salida ---------- */
  function horaMin(hhmm) { var m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function tsSalida(x) {   // pedido programado: su hora; si no, la hora en que se pidió
    if (x.prog) { var hm = horaMin(x.prog); if (hm != null) { var d = new Date(Date.now() + S.desfase - 5 * 3600000); d.setUTCHours(0, 0, 0, 0); var t = d.getTime() + 5 * 3600000 + hm * 60000; if (x.ts && x.ts > t + 3600000) t += 86400000; return t;   /* hora anterior a cuando se pidió = es para el día siguiente */ } }
    return x.ts || 0;
  }
  function legadoLlevar() { return S.mesas.filter(function (m) { return m.activa && m.llevar && m.n; }); }   // viejos "Llev" con pedidos (hasta cobrarlos)
  function itemsTodos(filtro) {
    var r = [];
    if (filtro !== "llevar" && filtro !== "delivery") S.mesas.forEach(function (m) {
      if (!m.activa || m.unidaA) return;
      (m.pedidos || []).forEach(function (p) {
        if (!p.falta) return;
        var resp = m.atiende ? m.atiende.nombre : (p.mozo || "");
        r.push({ tipo: m.llevar ? "llevar" : "mesa", ts: p.ts, hora: p.hora, prog: "", et: m.llevar ? (m.etiqueta || "Recojo") : "Mesa " + m.mesa,
          estado: p.estado, resp: resp, mio: esMia(m), total: p.total, n: p.numero, abrir: function () { tocarMesa(m); }, lineas: p.lineas });
      });
    });
    S.externos.forEach(function (x) {
      var tipo = x.canal === "delivery" ? "delivery" : "llevar";
      if (filtro === "mesa" || (filtro === "llevar" && tipo !== "llevar") || (filtro === "delivery" && tipo !== "delivery")) return;
      if (x.estado === "Entregado" && x.pagado) return;
      r.push({ tipo: tipo, ts: x.ts, hora: x.hora, prog: x.prog, et: x.nombre, tipoTxt: tipo === "delivery" ? "Delivery" : "Recojo",
        estado: x.estado, resp: x.mozo || (x.origen === "web" || !x.origen ? "Web" : ""), mio: !x.mozo || (S.mozo && x.mozo === S.mozo.nombre), total: x.aCobrar,
        n: x.n, abrir: function () { detalleExt(x); }, ext: x });
    });
    if (filtro === "mios") r = r.filter(function (x) { return x.mio; });
    r.forEach(function (x) { x.sal = tsSalida(x); });
    return r.sort(function (a, b) { return a.sal - b.sal; });
  }
  var CLS_EST = { "Nuevo": "nuevo", "Confirmado": "conf", "En preparación": "prep", "Listo": "listo", "En camino": "camino", "Entregado": "ent" };
  function filaPedido(x) {
    var f = btn("", "fp t-" + x.tipo + " e-" + (CLS_EST[x.estado] || "otro") + (x.mio ? "" : " ajena"), x.abrir);
    var hr = h("div", "fp__h"); hr.appendChild(h("b", null, x.prog || x.hora)); hr.appendChild(h("small", null, x.prog ? "programado" : "pedido"));
    f.appendChild(hr);
    var tx = h("div", "fp__tx"); tx.appendChild(h("b", null, x.et));
    var sub = (x.tipoTxt ? x.tipoTxt + " · " : "") + "#" + x.n + (x.resp ? " · " + x.resp : "");
    if (x.lineas && x.lineas.length) sub += " · " + x.lineas.map(function (l) { return (l.e || l.t).replace(/^1 × /, ""); }).slice(0, 2).join(", ") + (x.lineas.length > 2 ? "…" : "");
    tx.appendChild(h("small", null, sub)); f.appendChild(tx);
    var d = h("div", "fp__d"); d.appendChild(h("span", "chip e-" + (CLS_EST[x.estado] || "otro"), x.estado === "Listo" ? "Listo" : x.estado));
    d.appendChild(h("small", null, soles(x.total) + (x.ext ? (x.ext.pagado ? " · pagado" : " · por cobrar") : ""))); f.appendChild(d);
    return f;
  }
  function vistaTodos() {
    var w = h("div", "todos");
    var fil = [["todo", "Todo"], ["mesa", "Mesas"], ["llevar", "Recojo"], ["delivery", "Delivery"], ["mios", "Míos"]];
    var cab = h("div", "todos__cab"); cab.appendChild(segmento(fil, S.filtroT, function (v) { S.filtroT = v; guardar(K.filtroT, v); pintar(); }));
    w.appendChild(cab);
    var items = itemsTodos(S.filtroT);
    var lista = h("div", "fps");
    if (!items.length) lista.appendChild(h("p", "vacio", S.filtroT === "todo" ? "No hay pedidos en curso. Abre una mesa o usa ＋ Recojo / ＋ Delivery." : "Nada en este filtro."));
    items.forEach(function (x) { lista.appendChild(filaPedido(x)); });
    w.appendChild(lista);
    var dels = S.externos.filter(function (x) { return x.canal === "delivery"; });
    if (dels.length) w.appendChild(mapaDelivery(dels));
    return w;
  }

  /* ---------- «Para llevar y delivery» ---------- */
  function vistaLlevar() {
    var w = h("div", "llevar-v");
    var ext = S.externos.slice().sort(function (a, b) { return tsSalida(a) - tsSalida(b); });
    var lle = ext.filter(function (x) { return x.canal !== "delivery"; }), del = ext.filter(function (x) { return x.canal === "delivery"; });
    var viejos = legadoLlevar();
    function bloque(tit, lista, vacio) {
      var s = h("section", "ext-sec"); s.appendChild(h("h3", null, tit + (lista.length ? " · " + lista.length : "")));
      if (!lista.length) s.appendChild(h("p", "vacio", vacio));
      lista.forEach(function (x) { s.appendChild(tarjetaExt(x)); });
      return s;
    }
    w.appendChild(bloque("Recojo", lle, "Sin pedidos de recojo. Usa ＋ Recojo: primero eliges los productos y al final el nombre del cliente."));
    if (viejos.length) { var g = h("div", "mesas llevar"); viejos.forEach(function (m) { g.appendChild(botonMesa(m)); }); var sv = h("section", "ext-sec"); sv.appendChild(h("h3", null, "Recojo (sistema anterior)")); sv.appendChild(g); w.appendChild(sv); }
    if (del.length) w.appendChild(mapaDelivery(del));
    w.appendChild(bloque("Delivery", del, "Sin deliveries en curso. Usa ＋ Delivery para un cliente que llama o escribe."));
    return w;
  }
  function mapsUrl(x) { return x.lat != null && x.lng != null ? "https://www.google.com/maps/dir/?api=1&destination=" + x.lat + "," + x.lng : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent((x.dir || "") + " Trujillo"); }
  function tarjetaExt(x) {
    var d = h("article", "ext t-" + (x.canal === "delivery" ? "delivery" : "llevar") + " e-" + (CLS_EST[x.estado] || "otro"));
    var cab = h("div", "ext__cab");
    cab.appendChild(h("b", null, (x.canal === "delivery" ? "Delivery · " : "Recojo · ") + x.nombre));
    cab.appendChild(h("span", "chip e-" + (CLS_EST[x.estado] || "otro"), x.estado));
    d.appendChild(cab);
    d.appendChild(h("small", "ext__meta", "#" + x.n + " · " + x.hora + (x.prog ? " · para las " + x.prog : "") + (x.mozo ? " · " + x.mozo : " · web") + (x.tel ? " · Tel. " + x.tel : "")));
    if (x.canal === "delivery") d.appendChild(h("small", "ext__dir", (x.dir || "sin dirección") + (x.ref ? " · " + x.ref : "") + (x.zona ? " · " + x.zona : "")));
    var ul = h("ul", "ext__l"); (x.lineas || []).forEach(function (l) { ul.appendChild(h("li", null, (l.e || l.t) + (l.d ? " · " + l.d : ""))); }); d.appendChild(ul);
    var pie = h("div", "ext__pie");
    pie.appendChild(h("b", null, soles(x.aCobrar) + (x.costo ? " (incl. delivery " + soles(x.costo) + ")" : "")));
    pie.appendChild(h("span", "chip " + (x.pagado ? "pag" : "porc"), x.pagado ? "✓ Pagado" : "Por cobrar" + (x.pago ? " · " + x.pago : "")));
    d.appendChild(pie);
    var acc = h("div", "ext__acc");
    if (x.pendiente) { d.appendChild(h("p", null, "Por sincronizar")); return d; }
    if (!x.pagado) acc.appendChild(btn("Cobrar " + soles(x.aCobrar), "btn azul peq", function () { cobrarExt(x); }));
    if (x.canal !== "delivery" && x.estado !== "Entregado") acc.appendChild(btn("✓ Se lo llevó", "btn peq", function () { entregarExtUI(x); }));
    if (x.canal === "delivery") { var a = h("a", "btn peq", "Ruta"); a.href = mapsUrl(x); a.target = "_blank"; a.rel = "noopener"; acc.appendChild(a); }
    if (x.tel && esLocalRol()) { var wa = botonWa(x.tel, x.nombre, x.n); if (wa) acc.appendChild(wa); }   // R35: contactar al cliente solo desde el panel local (el mozo no tiene botones)
    d.appendChild(acc);
    return d;
  }
  /* WhatsApp al cliente de un pedido (panel local): número visible y mensaje corto sin montos */
  function cel9(t) { var d = String(t || "").replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, ""); return /^9\d{8}$/.test(d) ? d : ""; }
  function botonWa(tel, nombre, n, cls) {
    var c = cel9(tel); if (!c) return null;
    var a = h("a", (cls || "btn peq") + " wa", "WhatsApp");
    a.href = "https://wa.me/51" + c + "?text=" + encodeURIComponent("Hola " + String(nombre || "").trim().split(/\s+/)[0] + ", te escribimos de Pasta Gallo por tu pedido #" + n + ".");
    a.target = "_blank"; a.rel = "noopener"; a.title = "Escribirle por WhatsApp";
    return a;
  }
  function detalleExt(x) { var c = tarjetaExt(x); abrirModal((x.canal === "delivery" ? "Delivery #" : "Recojo #") + x.n, [c]); }
  function entregarExtUI(x) {
    if (x.pendiente || pendiente(/^entregarext$/, "id", x.id)) return;
    if (!x.pagado && !confirm("Este pedido todavía no está cobrado. ¿Marcarlo como entregado igual?")) return;
    optimista({ mz: "entregarext", t: S.t, id: x.id }, "Pedido entregado", cerrarModal);
  }
  /* cobro de un pedido sin mesa: uno o varios métodos (pago mixto) y propina por método */
  function cobrarExt(x) {
    if (x.pendiente || pendiente(/^cobrarext$/, "id", x.id)) { toast("Cobro pendiente.", "mal"); return; }
    var metodos = metodosCanal(x.canal), cid = uid(), pagos = [{ metodo: /efectivo|tarjeta|transf|yape|plin/i.test(x.pago || "") ? (metodos.filter(function (m) { return norm(x.pago).indexOf(norm(m).split(" ")[0]) >= 0; })[0] || "") : "", monto: x.aCobrar, propina: 0 }];
    var credito = esLocalRol() && window.PG_LOCAL && window.PG_LOCAL.camposCredito && x.origen !== "barra" ? window.PG_LOCAL.camposCredito() : null;
    if (credito) metodos.push("Crédito");
    function verCredito() { if (credito) credito.nodo.hidden = !pagos.some(function (p) { return p.metodo === "Crédito"; }); }
    var zona = h("div", "metodos-c"), res = h("div", "tot"), err = h("p", "err"), ok;
    function suma() { return r2(pagos.reduce(function (a, p) { return a + (Number(p.monto) || 0); }, 0)); }
    function pintarP() {
      zona.textContent = "";
      pagos.forEach(function (p, i) {
        var w = h("div", "pago");
        if (pagos.length > 1) { var tt = h("div", "fila"); tt.appendChild(h("b", null, "Pago " + (i + 1))); tt.appendChild(h("span", "esp")); tt.appendChild(btn("Quitar", "btn peq", function () { pagos.splice(i, 1); pagos[0].monto = r2(x.aCobrar - suma() + (Number(pagos[0].monto) || 0)); pintarP(); })); w.appendChild(tt); }
        var em = [p.metodo];
        var qrx = h("div", "pago__extra");
        w.appendChild(chips(metodos.map(function (m) { return { v: m, t: m }; }), false, em, function (v) { p.metodo = v[0]; err.textContent = ""; pintarQrCobro(qrx, p.metodo); verCredito(); }));
        w.appendChild(qrx); pintarQrCobro(qrx, p.metodo);
        var f = h("div", "fila"); f.appendChild(h("label", null, "Monto"));
        var mo = h("input", "campo"); mo.type = "number"; mo.inputMode = "decimal"; mo.step = "0.10"; mo.value = p.monto;
        mo.addEventListener("input", function () { p.monto = Number(mo.value) || 0; resumen(); }); f.appendChild(mo); w.appendChild(f);
        var f2 = h("div", "fila"); f2.appendChild(h("label", null, "Propina"));
        var pr = h("input", "campo"); pr.type = "number"; pr.inputMode = "decimal"; pr.step = "0.10"; pr.placeholder = "0"; pr.value = p.propina || "";
        pr.addEventListener("input", function () { p.propina = Number(pr.value) || 0; }); f2.appendChild(pr); w.appendChild(f2);
        zona.appendChild(w);
      });
      zona.appendChild(btn("Pago mixto: agregar otro método", "btn peq", function () { var falta = r2(x.aCobrar - suma()); pagos.push({ metodo: "", monto: falta > 0 ? falta : 0, propina: 0 }); pintarP(); }));
      resumen(); verCredito();
    }
    function resumen() { var f = r2(x.aCobrar - suma()); res.textContent = Math.abs(f) > 0.009 ? (f > 0 ? "Falta " + soles(f) : "Sobra " + soles(-f)) : "✓ Cuadra: " + soles(x.aCobrar); res.className = "tot" + (Math.abs(f) > 0.009 ? " mal" : ""); }
    ok = btn("✓ Registrar cobro", "btn azul", function () {
      if (pagos.some(function (p) { return !p.metodo && (Number(p.monto) || 0) > 0; })) { err.textContent = "Elige el método de cada pago."; return; }
      if (Math.abs(suma() - x.aCobrar) > 0.009) { err.textContent = "Los pagos deben sumar " + soles(x.aCobrar) + "."; return; }
      var deuda = pagos.filter(function (p) { return p.metodo === "Crédito" && (p.monto > 0 || p.propina > 0); });
      var datosCredito = deuda.length && credito ? credito.leer() : null;
      if (deuda.length && (!datosCredito || deuda.some(function (p) { return p.propina > 0; }))) { err.textContent = "Completa el crédito y quita su propina."; return; }
      optimista({ mz: "cobrarext", t: S.t, id: x.id, idem: cid, cid: cid, credito: datosCredito, pagos: pagos.filter(function (p) { return (Number(p.monto) || 0) > 0 || (Number(p.propina) || 0) > 0; }) }, "Cobro registrado", cerrarModal).then(function (r) {
        if (!r.ok) { ok.disabled = false; ok.textContent = "✓ Registrar cobro"; err.textContent = r.error || "No se pudo cobrar."; return; }
        if (datosCredito) window.PG_LOCAL.refrescarCreditos();
        x.pagado = true; if (ok.isConnected) cerrarModal(); toast("✓ Cobrado " + soles(x.aCobrar) + " · pedido #" + x.n, "ok"); S.v = ""; sondear(); if (S.vista === "mesas") pintar();
      }).catch(function () { ok.disabled = false; ok.textContent = "✓ Registrar cobro"; err.textContent = "Sin conexión. Intenta de nuevo (no se cobrará dos veces)."; });
    });
    pintarP();
    abrirModal("Cobrar · " + (x.canal === "delivery" ? "Delivery " : "Recojo ") + x.nombre + " · " + soles(x.aCobrar), [zona, credito && credito.nodo, res, err], [btn("Cancelar", "btn", cerrarModal), ok]);
  }

  /* ---------- mapa de reparto (Leaflet + OpenStreetMap), desplegable y recordado ---------- */
  var LF = { cargando: false, listo: false, falla: false, mapa: null, capa: null, div: null, cola: [] };
  function cargarLeaflet(fn) {
    if (LF.listo) { fn(); return; } LF.cola.push(fn);
    if (LF.cargando) return; LF.cargando = true;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; document.head.appendChild(l);
    var sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
    sc.onload = function () { LF.listo = !!window.L; LF.falla = !LF.listo; var c = LF.cola; LF.cola = []; c.forEach(function (f) { f(); }); };
    sc.onerror = function () { LF.falla = true; LF.cargando = false; var c = LF.cola; LF.cola = []; c.forEach(function (f) { f(); }); };
    document.head.appendChild(sc);
  }
  function mapaDelivery(lista) {
    var conC = lista.filter(function (x) { return x.lat != null && x.lng != null; }), sinC = lista.filter(function (x) { return x.lat == null || x.lng == null; });
    var w = h("section", "mapa mapa-del" + (S.mapaDel ? " abierto" : ""));
    var cab = btn("", "mapa__cab", function () { S.mapaDel = !S.mapaDel; guardar(K.mapaDel, S.mapaDel); var n = mapaDelivery(lista); w.replaceWith(n); ultimaFirmaPest = firmaPest(); });
    cab.setAttribute("aria-expanded", S.mapaDel ? "true" : "false");
    cab.appendChild(h("span", "mapa__t", "Mapa de reparto · " + lista.length + (lista.length === 1 ? " delivery" : " deliveries")));
    if (sinC.length) cab.appendChild(h("span", "mapa__b", sinC.length + " sin ubicación"));
    cab.appendChild(h("span", "esp")); cab.appendChild(h("span", "mapa__f", S.mapaDel ? "▴" : "▾"));
    w.appendChild(cab);
    if (!S.mapaDel) return w;
    var cuerpo = h("div", "mapa__cuerpo");
    if (!LF.div) { LF.div = h("div", "mapa-lf"); }
    if (conC.length && !LF.falla) cuerpo.appendChild(LF.div);
    var ls = h("ol", "mapa-del__l");
    lista.forEach(function (x) {
      var li = h("li"); var b = btn("", "", function () { detalleExt(x); });
      b.appendChild(h("b", null, "#" + x.n + " " + x.nombre)); b.appendChild(h("small", null, (x.dir || "") + (x.lat == null ? " · sin ubicación" : "") + " · " + x.estado));
      li.appendChild(b); ls.appendChild(li);
    });
    cuerpo.appendChild(ls);
    w.appendChild(cuerpo);
    if (conC.length) cargarLeaflet(function () {
      if (LF.falla) { if (LF.div.parentNode) LF.div.remove(); return; }
      setTimeout(function () { pintarPuntos(conC); }, 0);
    });
    return w;
  }
  function pintarPuntos(conC) {
    var L = window.L; if (!L || !LF.div.isConnected) return;
    var loc = ((C.pedidos || {}).deliveryTarifas || {}).local || { lat: -8.1278775, lng: -79.040603 };
    if (!LF.mapa) {
      LF.mapa = L.map(LF.div, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(LF.mapa);
      LF.capa = L.layerGroup().addTo(LF.mapa);
    }
    LF.capa.clearLayers();
    var pts = [[loc.lat, loc.lng]];
    L.circleMarker([loc.lat, loc.lng], { radius: 9, color: "#4a1519", fillColor: "#a9803f", fillOpacity: 1, weight: 3 }).bindTooltip("Pasta Gallo", { permanent: false }).addTo(LF.capa);
    conC.forEach(function (x) {
      pts.push([x.lat, x.lng]);
      var col = x.estado === "En camino" ? "#2d5f8a" : x.estado === "Listo" ? "#2f7a3a" : "#b6232a";
      L.circleMarker([x.lat, x.lng], { radius: 11, color: "#fff", weight: 2, fillColor: col, fillOpacity: 0.95 })
        .bindTooltip("#" + x.n, { permanent: true, direction: "top", className: "lf-num" })
        .bindPopup("<b>#" + x.n + " " + escHtml(x.nombre) + "</b><br>" + escHtml(x.dir || "") + "<br>" + escHtml(x.estado) + " · " + soles(x.aCobrar)).addTo(LF.capa);
    });
    LF.mapa.invalidateSize();
    LF.mapa.fitBounds(pts, { padding: [28, 28], maxZoom: 15 });
  }
  function escHtml(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- datos del cliente al confirmar un pedido para llevar / delivery ---------- */
  function coordsDeTexto(t) {
    t = String(t || "");
    var m = t.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ||
      t.match(/[?&](?:q|query|ll|destination|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/) || t.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
    if (!m) return null;
    var la = Number(m[1]), lo = Number(m[2]);
    return isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? { lat: la, lng: lo } : null;
  }
  function distKm(a, b) {
    var rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  /** Misma fórmula que calcularDelivery_ (Code.gs) con las tarifas publicadas en la carta; el servidor recalcula al registrar. */
  function costoDelivery(zonaNom, c) {
    var tar = (C.pedidos || {}).deliveryTarifas || {}, zonas = tar.zonas || [], fin = function (n) { return Math.ceil(Math.round(Number(n) * 1e6) / 1e6); };
    if (zonaNom) { var z = zonas.filter(function (x) { return String(x.nombre) === zonaNom; })[0]; return z ? { ok: true, costo: fin(z.precio), zona: z.nombre } : { ok: false, error: "Zona no válida" }; }
    if (!c) return { ok: false, falta: true };
    var mejor = null, md = 0;
    zonas.forEach(function (x) { var d = distKm({ lat: Number(x.lat), lng: Number(x.lng) }, c); if (d <= Number(x.radio_km) && (!mejor || d < md)) { mejor = x; md = d; } });
    var loc = tar.local || {}, km = loc.lat != null ? distKm({ lat: Number(loc.lat), lng: Number(loc.lng) }, c) : null;
    if (mejor) return { ok: true, costo: fin(mejor.precio), zona: mejor.nombre, km: km };
    if (km == null) return { ok: false, error: "Sin tarifas" };
    if (Number(tar.max_km) > 0 && km > Number(tar.max_km)) return { ok: false, fuera: true, km: km, error: "Fuera de la zona de reparto (" + km.toFixed(1) + " km)" };
    var cc = fin(Number(tar.base || 0) + Number(tar.por_km || 0) * km * Number(tar.factor_pista || 1));
    if (cc < Number(tar.minimo || 0)) cc = Number(tar.minimo); if (Number(tar.maximo) > 0 && cc > Number(tar.maximo)) cc = Number(tar.maximo);
    return { ok: true, costo: fin(cc), zona: "", km: km };
  }
  /* métodos de pago por canal: el delivery se paga por adelantado (sin efectivo ni tarjeta); el recojo, con todos */
  var MET_DELIVERY = ["Efectivo", "Yape", "Plin", "Transferencia"],   // REGLA: pedido del personal = con efectivo (la web del cliente no lo ofrece)
      MET_RECOJO = ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"];
  function metodosCanal(canal) { return (canal === "delivery" ? MET_DELIVERY : MET_RECOJO).slice(); }
  function rucValido(r) {
    if (!/^(10|15|16|17|20)\d{9}$/.test(r)) return false;
    var f = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2], s = 0;
    for (var i = 0; i < 10; i++) s += Number(r.charAt(i)) * f[i];
    var d = 11 - (s % 11); if (d === 10) d = 0; if (d === 11) d = 1;
    return d === Number(r.charAt(10));
  }
  /** Mismas reglas que la web (pedido.js): factura = RUC válido; boleta = DNI (8) o RUC válido; nombre o razón social; correo válido. */
  function validarCompExt(tipo, doc, razon, correo) {
    if (!tipo) return "";
    doc = String(doc || "").replace(/\D/g, "");
    if (tipo === "Factura") { if (!rucValido(doc)) return "El RUC no es válido (11 dígitos, empieza con 10, 15, 16, 17 o 20)."; }
    else if (!(doc.length === 8 || (doc.length === 11 && rucValido(doc)))) return "Para la boleta escribe el DNI (8 dígitos) o un RUC válido.";
    if (String(razon || "").trim().length < 3) return tipo === "Factura" ? "Escribe la razón social." : "Escribe el nombre para la boleta.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(correo || "").trim())) return "Escribe un correo válido para enviar el comprobante.";
    return "";
  }
  var K_CLI = "pg-mozo-cliext";
  /* ---------- buscador de clientes con autocompletado (nombre, empresa, celular, DNI/RUC): mozo, panel local y tienda ----------
     buscar(q) → Promise<[cliente]>; alElegir(cliente). Se busca desde 2 letras (o 3 dígitos), con una pausa corta al escribir. */
  function buscadorClientes(buscar, alElegir, ph) {
    var w = h("div", "bcli"), i = h("input", "campo bcli__in"), lista = h("div", "bcli__res"), tm = null, ultima = "";
    i.type = "search"; i.placeholder = ph || "Buscar cliente: nombre, empresa, celular o RUC"; i.setAttribute("autocomplete", "off");
    function cerrar() { lista.textContent = ""; lista.classList.remove("on"); }
    function pintar(arr, q) {
      lista.textContent = "";
      if (!arr.length) { lista.appendChild(h("p", "bcli__vacio", "Sin clientes con «" + q + "». Si es nuevo, se guarda al confirmar.")); lista.classList.add("on"); return; }
      arr.forEach(function (c) {
        var b = btn("", "bcli__it", function () { cerrar(); i.value = ""; alElegir(c); });
        b.appendChild(h("b", null, (c.nombre || c.razon || c.tel || "Cliente") + (c.razon && c.nombre && c.razon !== c.nombre ? " · " + c.razon : "")));
        b.appendChild(h("small", null, [c.tel, c.doc, c.dir_entrega || c.dir_fiscal, c.n_pedidos ? c.n_pedidos + " pedido(s)" : "", c.ultimo_pedido ? "último " + c.ultimo_pedido : ""].filter(Boolean).join(" · ")));
        lista.appendChild(b);
      });
      lista.classList.add("on");
    }
    i.addEventListener("input", function () {
      clearTimeout(tm); var q = i.value.trim();
      if (!(q.length >= 2 && (/\D/.test(q) || q.length >= 3))) { cerrar(); return; }
      tm = setTimeout(function () {
        ultima = q; lista.textContent = ""; lista.appendChild(PG_SPINNER(h("p", "bcli__vacio"))); lista.classList.add("on");
        buscar(q).then(function (arr) { if (q === ultima) pintar(arr || [], q); }).catch(function () { if (q === ultima) { lista.textContent = ""; lista.appendChild(h("p", "bcli__vacio", "Sin conexión: no se pudo buscar.")); } });
      }, 300);
    });
    i.addEventListener("keydown", function (e) { if (e.key === "Escape") cerrar(); if (e.key === "Enter") e.preventDefault(); });
    w.appendChild(i); w.appendChild(lista);
    return w;
  }
  function buscarClientesSrv(q) { return api({ mz: "cbuscar", t: S.t, q: q }).then(function (r) { return r && r.ok ? (Array.isArray(r.r) ? r.r : r.clientes || []) : []; }); }
  /* misma búsqueda de dirección que la web (Nominatim/OpenStreetMap, recuadro de Trujillo; reintento sin el número) */
  function geocodificarDir(dir) {
    var sufijo = /trujillo/i.test(dir) ? "" : ", Trujillo, Perú", sinNum = dir.replace(/\b(n[°ºo.]*\s*)?\d+[a-zA-Z]?\b/gi, " ").replace(/\s{2,}/g, " ").trim();
    var consultas = [dir + sufijo]; if (sinNum.length >= 4 && sinNum !== dir) consultas.push(sinNum + sufijo);
    function buscar(i) {
      var url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&countrycodes=pe&accept-language=es&viewbox=-79.20,-7.95,-78.90,-8.25&q=" + encodeURIComponent(consultas[i]);
      return fetch(url).then(function (r) { if (!r.ok) throw new Error("http"); return r.json(); }).then(function (arr) {
        var r0 = arr && arr[0], la = r0 ? parseFloat(r0.lat) : NaN, lo = r0 ? parseFloat(r0.lon) : NaN;
        if (isFinite(la) && isFinite(lo)) { var ad = r0.address || {}; return { lat: Math.round(la * 1e6) / 1e6, lng: Math.round(lo * 1e6) / 1e6, urb: ad.suburb || ad.neighbourhood || ad.quarter || ad.residential || ad.hamlet || ad.city_district || "" }; }
        return i + 1 < consultas.length ? buscar(i + 1) : null;
      });
    }
    return buscar(0);
  }
  window.PG_CLIENTES = { buscador: buscadorClientes, geocodificar: geocodificarDir, costo: function (zona, c) { return costoDelivery(zona, c); } };
  function formExterno(tipo) {
    var c = carro(); if (!c.length) { toast("Agrega al menos un producto.", "mal"); return; }
    var del = tipo === "delivery", cid = uid(), sub = totalCarro(), borr = leer(K_CLI, {})[tipo] || {};
    var cuerpo = [], err = h("p", "err"), ok, st = { c: null, r: null, prog: !!borr.prog };
    function campo(rot, el, nota) { var w = h("label", "campo-l"); w.appendChild(h("span", null, rot)); w.appendChild(el); if (nota) w.appendChild(h("small", null, nota)); return w; }
    function inp(ph, tipoI, max) { var i = h("input", "campo"); i.placeholder = ph || ""; if (tipoI) i.type = tipoI; if (max) i.maxLength = max; return i; }
    var fNom = inp("Nombre del cliente", "text", 60), fCel = inp(del ? "9 dígitos (obligatorio)" : "Opcional", "tel", 11);
    fCel.inputMode = "numeric";
    cuerpo.push(buscadorClientes(buscarClientesSrv, function (cl) { usarCliente(cl); }));
    cuerpo.push(campo("Nombre *", fNom)); cuerpo.push(campo("Celular" + (del ? " *" : ""), fCel));
    // hora: ahora o programado
    var fHora = inp("", "time"); fHora.step = 900;
    var zh = h("div", "hora-z");
    var segH = segmento([["ahora", "Lo antes posible"], ["prog", "Programar hora"]], st.prog ? "prog" : "ahora", function (v) { st.prog = v === "prog"; segH.querySelectorAll("button").forEach(function (b, i) { b.classList.toggle("on", (i === 1) === st.prog); }); fHora.style.display = st.prog ? "" : "none"; });
    fHora.style.display = st.prog ? "" : "none";
    zh.appendChild(segH); zh.appendChild(fHora); cuerpo.push(campo("Hora", zh));
    var fDir, fRef, fUbi, fZona, fCosto, info = h("p", "del-info"), tot = h("div", "tot");
    if (del) {
      fDir = inp("Calle, número, urbanización", "text", 200); fRef = inp("Frente a…, color de la casa…", "text", 200);
      fUbi = inp("", "hidden");   // coordenadas "lat, lng": las pone «Calcular envío» (o la ficha del cliente); ya no se pega el enlace de Maps
      var bCalc = btn("Calcular envío", "btn peq", function () { geocodificar(); });
      var zCalc = h("div", "calc-envio"); zCalc.appendChild(bCalc); zCalc.appendChild(fUbi);
      fZona = h("select", "campo"); [["", "— por ubicación —"]].concat((((C.pedidos || {}).deliveryTarifas || {}).zonas || []).map(function (z) { return [z.nombre, z.nombre + " · " + soles(z.precio)]; }))
        .forEach(function (o) { var op = h("option", null, o[1]); op.value = o[0]; fZona.appendChild(op); });
      fCosto = inp("Solo si no hay ubicación o quieres otro costo", "number"); fCosto.inputMode = "decimal"; fCosto.step = "0.5"; fCosto.min = "0"; fCosto.max = "200";
      cuerpo.push(campo("Dirección *", fDir)); cuerpo.push(campo("Referencia", fRef));
      // Piero 12-dic: direcciones usadas antes por este celular (solo en el panel del local): un toque las rellena; se pueden editar.
      var zDirs = h("div", "chips dirs-prev"); cuerpo.push(zDirs);
      if (LOCAL) {
        var celDirs = "";
        fCel.addEventListener("input", function () {
          var c9 = fCel.value.replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, "");
          if (c9 === celDirs) return;
          celDirs = c9; zDirs.textContent = "";
          if (!/^9\d{8}$/.test(c9)) return;
          api({ mz: "l_delivery_direcciones", t: S.t, telefono: c9 }).then(function (r) {
            if (celDirs !== c9) return;   // respuesta tardía de otro número
            var x = r && r.r ? r.r : r, l = (x && x.direcciones) || []; zDirs.textContent = "";
            l.slice(0, 5).forEach(function (d) {
              zDirs.appendChild(btn(d.direccion + (d.referencia ? " · " + d.referencia : ""), "chip", function () {
                fDir.value = d.direccion || ""; fRef.value = d.referencia || ""; if (d.zona) fZona.value = d.zona;
                fUbi.value = d.lat != null && d.lng != null ? d.lat + ", " + d.lng : ""; recalc();
              }));
            });
          }).catch(function () {});
        });
      }
      cuerpo.push(campo("Envío", zCalc, "Busca la dirección en el mapa como la web y calcula el envío con la misma tarifa (redondeado hacia arriba)."));
      fDir.addEventListener("input", function () { if (fUbi.value) { fUbi.value = ""; st.urb = ""; recalc(); } });   // la dirección cambió: hay que volver a calcular
      cuerpo.push(campo("Zona (opcional)", fZona)); cuerpo.push(campo("Costo de delivery manual (S/)", fCosto));
      cuerpo.push(info);
      [fUbi, fZona, fCosto].forEach(function (x) { x.addEventListener("input", recalc); x.addEventListener("change", recalc); });
    }
    var metodos = metodosCanal(tipo), pago = [""];
    cuerpo.push(h("div", "lbl", "Método de pago (opcional)"));
    cuerpo.push(chips([{ v: "", t: "Por definir" }].concat(metodos.map(function (m) { return { v: m, t: m }; })), false, pago, function () {}));
    // comprobante (igual que en la web): sin comprobante, boleta o factura con documento, nombre o razón social y correo
    var comp = { tipo: "" }, fDoc = inp("", "text", 11), fRaz = inp("", "text", 120), fMail = inp("correo@ejemplo.com", "email", 120), zComp = h("div", "comp-z");
    fDoc.inputMode = "numeric";
    fDoc.addEventListener("input", function () { var v = fDoc.value.replace(/\D/g, "").slice(0, 11); if (v !== fDoc.value) fDoc.value = v; });
    autoDocMozo(fDoc, function (r) { fRaz.value = r.razon || r.nombre || fRaz.value; });
    function pintarComp() {
      zComp.textContent = ""; if (!comp.tipo) return;
      var fac = comp.tipo === "Factura";
      fDoc.placeholder = fac ? "RUC (11 dígitos)" : "DNI (8) o RUC (11)"; fRaz.placeholder = fac ? "Razón social" : "Nombre completo";
      if (esLocalRol() && window.PG_LOCAL && PG_LOCAL.selectorCliente) zComp.appendChild(PG_LOCAL.selectorCliente(function () { return comp.tipo; }, function (c) { fDoc.value = c.doc || ""; fRaz.value = c.razon || c.nombre || ""; if (c.correo) fMail.value = c.correo; }));
      zComp.appendChild(campo(fac ? "RUC *" : "DNI o RUC *", fDoc)); zComp.appendChild(campo(fac ? "Razón social *" : "Nombre *", fRaz)); zComp.appendChild(campo("Correo *", fMail, "Ahí le llega el comprobante."));
    }
    cuerpo.push(h("div", "lbl", "Comprobante"));
    var segC = segmento([["", "Sin comprobante"], ["Boleta", "Boleta"], ["Factura", "Factura"]], "", function (v) { comp.tipo = v; segC.querySelectorAll("button").forEach(function (b, i) { b.classList.toggle("on", ["", "Boleta", "Factura"][i] === v); }); if (v && !fRaz.value.trim() && v === "Boleta") fRaz.value = fNom.value.trim(); pintarComp(); });
    segC.classList.add("comp-seg"); cuerpo.push(segC); cuerpo.push(zComp);
    var fNota = inp("Comentario (opcional)", "text", 200); cuerpo.push(campo("Comentario para cocina", fNota));
    cuerpo.push(tot); cuerpo.push(err);
    /* misma búsqueda que la web (Nominatim/OpenStreetMap, zona de Trujillo); si el número exacto no está, se reintenta solo con la calle */
    function geocodificar() {
      var dir = fDir.value.trim();
      if (dir.length < 5) { info.textContent = "Escribe la dirección (calle, número y urbanización) y toca «Calcular envío»."; info.className = "del-info mal"; fDir.focus(); return; }
      var b = zCalc.querySelector("button"); b.disabled = true; PG_SPINNER(b); PG_SPINNER(info); info.className = "del-info";
      geocodificarDir(dir).then(function (r) {
        b.disabled = false; b.textContent = "Calcular envío";
        if (!r) { fUbi.value = ""; st.urb = ""; recalc(); info.textContent = "No encontré esa dirección en el mapa. Revisa calle y urbanización, o elige la zona o escribe el costo a mano."; info.className = "del-info mal"; return; }
        st.urb = r.urb; fUbi.value = r.lat + ", " + r.lng; recalc();
      }).catch(function () { b.disabled = false; b.textContent = "Calcular envío"; info.textContent = "Sin conexión con el mapa. Intenta de nuevo o escribe el costo a mano."; info.className = "del-info mal"; });
    }
    /* cliente elegido en el buscador: rellena nombre, celular, entrega y comprobante */
    function usarCliente(cl) {
      fNom.value = cl.nombre || cl.razon || ""; fCel.value = String(cl.tel || "").replace(/\D/g, "").slice(-9);
      if (del) {
        if (cl.dir_entrega) fDir.value = cl.dir_entrega; if (cl.referencia) fRef.value = cl.referencia;
        if (cl.lat != null && cl.lat !== "" && cl.lng != null && cl.lng !== "") { fUbi.value = cl.lat + ", " + cl.lng; st.urb = cl.urb || ""; } else { fUbi.value = ""; st.urb = ""; }
      }
      st.dirFiscal = cl.dir_fiscal || "";
      if (cl.doc) {
        var tipoC = String(cl.doc).length === 11 ? "Factura" : "Boleta";
        var bs = segC.querySelectorAll("button"); if (bs[tipoC === "Factura" ? 2 : 1]) bs[tipoC === "Factura" ? 2 : 1].click();
        fDoc.value = cl.doc; fRaz.value = cl.razon || cl.nombre || ""; if (cl.correo) fMail.value = cl.correo;
      } else if (cl.correo) fMail.value = cl.correo;
      recalc(); toast("Cliente: " + (fNom.value || fCel.value), "ok");
    }
    function costo() { if (!del) return 0; if (fCosto.value.trim() !== "") return Number(fCosto.value) || 0; return st.r && st.r.ok ? st.r.costo : 0; }
    function recalc() {
      if (del) {
        st.c = coordsDeTexto(fUbi.value); st.r = costoDelivery(fZona.value, st.c);
        var man = fCosto.value.trim() !== "";
        var urb = (st.urb || st.r.zona || "—") + (st.urb && st.r.zona && st.r.zona !== st.urb ? " (zona " + st.r.zona + ")" : "");
        info.textContent = (st.r.ok ? (st.c ? "Urbanización detectada: " + urb + " · " + soles(st.r.costo) : "Delivery " + soles(st.r.costo) + (st.r.zona ? " (" + st.r.zona + ")" : "")) + (st.r.km != null ? " · " + st.r.km.toFixed(1) + " km" : "") + (man ? " · se usará el costo manual (editable)" : " · si hace falta, escribe otro costo abajo")
            : st.r.falta ? (man ? "Costo manual " + soles(fCosto.value) : "Escribe la dirección y toca «Calcular envío» (o elige la zona, o escribe el costo a mano).") : (st.r.error || "") + (man ? " · costo manual " + soles(fCosto.value) : ""));
        info.className = "del-info" + (st.r.fuera ? " mal" : "");
      }
      var cd = costo();
      tot.textContent = "Productos " + soles(sub) + (del ? " + delivery " + soles(cd) + " = " + soles(sub + cd) : "");
    }
    fNom.value = ""; recalc();
    // datos del cliente ya conocidos (panel local → Clientes → "Nuevo delivery"): se rellenan y se recalcula el costo
    var pre = S.preCli && S.preCli.tipo === tipo ? S.preCli : null; S.preCli = null;
    if (pre) {
      fNom.value = pre.nombre || ""; fCel.value = pre.tel || "";
      if (del) { fDir.value = pre.dir || ""; fRef.value = pre.ref || ""; if (pre.lat != null && pre.lng != null) fUbi.value = pre.lat + ", " + pre.lng; recalc(); }
    }
    if (LOCAL && LOCAL.ayudaCliente) LOCAL.ayudaCliente({ nom: fNom, cel: fCel, dir: fDir, ref: fRef, ubi: fUbi, del: del, recalc: recalc });
    ok = btn(del ? "✓ Registrar delivery" : "✓ Registrar recojo", "btn prim", function () {
      err.textContent = "";
      var nom = fNom.value.trim(), cel = fCel.value.replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, "");
      if (nom.length < 2) { err.textContent = "Escribe el nombre del cliente."; fNom.focus(); return; }
      if ((del || cel) && !/^9\d{8}$/.test(cel)) { err.textContent = "El celular debe tener 9 dígitos y empezar con 9."; fCel.focus(); return; }
      if (st.prog && !/^\d{2}:\d{2}$/.test(fHora.value)) { err.textContent = "Elige la hora programada."; return; }
      if (del && fDir.value.trim().length < 5) { err.textContent = "Escribe la dirección de entrega."; fDir.focus(); return; }
      if (del && st.r && st.r.fuera && fCosto.value.trim() === "") { err.textContent = st.r.error + ": escribe un costo manual si igual lo llevan."; return; }
      var eComp = validarCompExt(comp.tipo, fDoc.value, fRaz.value, fMail.value); if (eComp) { err.textContent = eComp; try { err.scrollIntoView({ block: "nearest" }); } catch (e) {} return; }
      var body = { mz: "externo", t: S.t, tipo: tipo, idem: cid, cid: cid, nombre: nom, telefono: cel, pago: pago[0] || "", programado: st.prog ? fHora.value : "", notas: fNota.value.trim(),
        items: c.map(function (l) { return { id: l.id, tam: l.tam, salsa: l.salsa, cant: l.cant, nota: l.nota, ops: l.ops || {}, mitad: l.mitad || "" }; }) };
      if (comp.tipo) { body.comprobante = comp.tipo; body.doc = fDoc.value.replace(/\D/g, ""); body.razon = fRaz.value.trim(); body.correo = fMail.value.trim(); }
      if (st.dirFiscal) body.dir_fiscal = st.dirFiscal;
      if (del) {
        body.direccion = fDir.value.trim(); body.referencia = fRef.value.trim(); body.zona = fZona.value;
        if (st.c) { body.lat = st.c.lat; body.lng = st.c.lng; }
        if (fCosto.value.trim() !== "") { body.costoManual = Number(fCosto.value); body.costoForzado = true; }
      }
      var borrador = { clave: S.mesa, lineas: c, notas: carros["_n" + S.mesa] || "" };
      body.borrador = borrador;
      body.localVista = { id: cid, pendiente: true, n: "…", hora: "ahora", ts: Date.now() + S.desfase, canal: tipo, nombre: nom, tel: cel, estado: "Confirmado", prog: body.programado,
        dir: body.direccion || "", ref: body.referencia || "", total: sub, costo: costo(), aCobrar: sub + costo(), pago: body.pago, origen: "mozo", lineas: c.map(function (l) { return { e: l.cant + " × " + nombreEs(prodDe(l.id)) }; }) };
      optimista(body, "Pedido enviado", function () {
        retirarBorrador(borrador);
        cerrarModal();
        S.pest = "llevar"; guardar(K.pest, "llevar"); S.vista = "mesas"; S.mesa = null; pintar();
      }).then(function (r) {
        if (!r.ok) return;
        var g = leer(K_CLI, {}); g[tipo] = { prog: st.prog }; guardar(K_CLI, g);
        toast((del ? "Delivery" : "Recojo") + " #" + r.numero + " registrado", "ok");
        S.v = ""; sondear();
      }).catch(function () {
        
        pintarOrden();
        ok.disabled = false; ok.textContent = del ? "Registrar delivery" : "Registrar recojo";
        err.textContent = "No se pudo registrar.";
      });
    });
    abrirModal(del ? "Datos del delivery" : "¿A nombre de quién?", cuerpo, [btn("‹ Volver", "btn", cerrarModal), ok]);
    setTimeout(function () { fNom.focus(); }, 60);
  }
  /* pedido armado para llevar / delivery: columna derecha (o ventana en el celular) */
  function ordenExterna() {
    var w = h("div", "orden"), cab = h("div", "orden__cab"), del = S.mesa === DL;
    cab.appendChild(h("h2", null, etiquetaMesa(S.mesa))); w.appendChild(cab);
    var lista = h("div", "orden__lista"), c = carro();
    lista.appendChild(h("p", "vacio", del ? "1) Toca los productos · 2) Continuar: datos del cliente, dirección y ubicación (el costo del delivery sale solo)." : "1) Toca los productos · 2) Continuar: nombre del cliente (y hora si es para más tarde). No ocupa mesa."));
    agrupar(c).forEach(function (gr) {
      var l = gr.l, ls = gr.ls, grp = gr.g;
      var it = prodDe(l.id), d = h("div", "linea"), tx = h("div", "d");
      tx.appendChild(document.createTextNode((l.mitad && PROD[l.mitad] ? nombreEs(it) + " con " + nombreEs(PROD[l.mitad]) : nombreEs(it) || l.n) + sufijoLinea(l, ls, grp)));
      if (grp) tx.appendChild(h("small", null, NOTA_PESO));
      if (l.nota) tx.appendChild(h("em", null, "→ " + l.nota));
      d.appendChild(tx); d.appendChild(h("span", "pr", soles(ls.reduce(function (a, x) { return a + x.unit * x.cant; }, 0))));
      var st = stepLinea(c, l, ls, grp, pintarOrden);
      st.appendChild(btn("Quitar", "x", function () { ls.forEach(function (x) { c.splice(c.indexOf(x), 1); }); guardarCarros(); refrescarTarjeta(l.id); pintarOrden(); }));
      d.appendChild(st); lista.appendChild(d);
    });
    w.appendChild(lista);
    var pie = h("div", "orden__pie");
    if (c.length) pie.appendChild(btn("Continuar · " + soles(totalCarro()) + " ›", "btn prim", function () { formExterno(del ? "delivery" : "recojo"); }));
    w.appendChild(pie);
    return w;
  }

  /* ---------- enlace de ADMINISTRACIÓN: no es un panel de mozo (no tiene turno): lleva al panel de administración ---------- */
  function esAdmin() { var r = norm(S.mozo && S.mozo.rol || ""); return /^admin/.test(r); }
  function pantallaAdmin() {
    app.textContent = "";
    var w = h("div", "login");
    w.appendChild(h("h1", null, "Hola, " + (S.mozo ? S.mozo.nombre : "")));
    w.appendChild(h("p", null, "Este enlace es de ADMINISTRACIÓN: tu trabajo está en el panel de administración (pedidos, salón, carta, personal, reportes)."));
    var a = h("a", "btn prim", "Abrir el panel de administración"); a.href = API; a.style.maxWidth = "360px"; a.style.width = "100%"; w.appendChild(a);
    w.appendChild(h("p", null, "Si también atiendes mesas, pide que te creen además un enlace con rol Mozo."));
    app.appendChild(w);
  }

  /* =========================== ARRANQUE =========================== */
  /* Service worker: la app y la carta se piden SIEMPRE primero a la red (la copia guardada solo sin conexión). Cuando se publica una versión
     nueva, el service worker nuevo toma el control y la app se recarga UNA vez sola (si hay una ventana abierta, espera a que se cierre). */
  var swReg = null, swRecargar = false;
  function recargarSiLibre() {
    if (!swRecargar) return;
    var ae = document.activeElement;
    if (capa.classList.contains("on") || S.enviando || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) { setTimeout(recargarSiLibre, 3000); return; }
    swRecargar = false; location.reload();
  }
  if (!embed && "serviceWorker" in navigator && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
    var habiaControl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("/mozo-sw.js", { scope: "/" }).then(function (r) { swReg = r; try { r.update(); } catch (e) {} }).catch(function () {});
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!habiaControl) { habiaControl = true; return; }   // primera instalación: lo que se cargó ya vino de la red
      if (window.__pgRecargado) return; window.__pgRecargado = true;
      swRecargar = true; recargarSiLibre();
    });
  }
  if (!SECS.length && embed) { embed.error("No se pudo cargar la carta."); return; }
  if (!SECS.length) { app.appendChild(h("p", "vacio", "No se pudo cargar la carta. Revisa la conexión y vuelve a abrir.")); return; }
  /* Roles distintos de mozo (cajero, repartidor, cocina): su app vive en /<rol>.js y recibe el control.
     Debe definir window.PG_APP_<ROL> = { iniciar(ctx) } con ctx = { api, token, mozo, contenedor, h, toast, salir, cfg }. */
  var ROLES_EXT = ["cajero", "repartidor", "cocina"];
  function rolExt() { var r = S.mozo && String(S.mozo.rol || "").toLowerCase(); return ROLES_EXT.indexOf(r) >= 0 ? r : ""; }
  function cargarRolExt(rol) {
    if (rol === "cajero") aplicarMarcaTienda();
    var sc = document.createElement("script"); sc.src = "/" + rol + ".js";
    sc.onload = function () {
      var a = window["PG_APP_" + rol.toUpperCase()];
      if (a && a.iniciar) {
        a.iniciar({ api: api, token: S.t, mozo: S.mozo, contenedor: app, h: h, toast: toast, salir: salir, cfg: C, mapaSalon: mapaExterno, almacen: embed ? { leer: leer, guardar: guardar } : null,
        instalar: { disponible: function () { return !!instalarEv; }, pedir: function () { var e = instalarEv; if (!e) return Promise.resolve(false); e.prompt(); return e.userChoice.then(function (c) { instalarEv = null; return c && c.outcome === "accepted"; }); }, ios: !embed && esIOS, instalada: instalada } });
        if (embed) embed.listo();
      } else if (embed) embed.error("El módulo de " + rol + " no está disponible.");
      else app.appendChild(h("p", "vacio", "Este módulo todavía no está disponible. Avisa al administrador."));
    };
    sc.onerror = function () { if (embed) { embed.error("No se pudo cargar el módulo de " + rol + "."); return; } app.appendChild(h("p", "vacio", "No se pudo cargar el módulo de " + rol + ". Revisa la conexión y vuelve a abrir el enlace.")); };
    document.head.appendChild(sc);
  }
  /* Panel LOCAL (rol local): se carga local.js (layout de escritorio y módulos extra) y recibe el núcleo de esta app; si no carga, queda el panel del mozo. */
  function interno() {
    return { S: S, C: C, embebido: !!embed, API: API, api: api, accionMozo: accionMozo, optimista: optimista, revisionCola: function () { return revisionCola; }, pendiente: pendiente, cuentaVisible: cuentaMesaVisible, hayProvisional: hayProvisional, operacionesVisibles: operacionesVisibles, h: h, btn: btn, soles: soles, norm: norm, leer: leer, guardar: guardar, r2: r2, uid: uid, toast: toast, abrirModal: abrirModal, cerrarModal: cerrarModal,
      capa: capa, pintar: pintar, refrescar: refrescar, sondear: sondear, abrirMesa: abrirMesa, nuevoExterno: nuevoExterno, tocarMesa: tocarMesa, cobrarExt: cobrarExt,
      entregarExtUI: entregarExtUI, detalleExt: detalleExt, tarjetaExt: tarjetaExt, cargarLeaflet: cargarLeaflet, escHtml: escHtml, mapsUrl: mapsUrl, mapaSalon: mapaSalon,
      medirMapa: medirMapa, vistaMesas: vistaMesas, botonMesa: botonMesa, estadoMesa: estadoMesa, mesasSalon: mesasSalon, porServir: porServir, entregar: entregar,
      PROD: PROD, SALSAS_TODAS: SALSAS_TODAS, sinCocina: sinCocina, nombreEs: nombreEs, tamEs: tamEs, cambiarAgotado: cambiarAgotado, guardarDisponibilidad: guardarDisponibilidad, ventanaAgotados: ventanaAgotados, segmento: segmento,
      chips: chips, minDesde: minDesde, tsSalida: tsSalida, CLS_EST: CLS_EST, LL: LL, DL: DL, pitar: pitar, audio: audio, menuYo: menuYo, cobrar: cobrar, botonWa: botonWa, bloqueQr: bloqueQr, qrPendiente: qrPendiente, dividirCuenta: dividirCuenta, comandaImpresa: comandaImpresa, marcarImpresa: marcarImpresa, esperarComanda: esperarComanda, ventanaEnviado: ventanaEnviado, ventanaError: ventanaError, firmaCuenta: firmaCuenta, maxPersonas: maxPersonas, cargarCuenta: cargarCuenta, TXT_ESTADO: TXT_ESTADO,
      esPseudo: esPseudo, mesaDe: mesaDe, legadoLlevar: legadoLlevar, K: K, metodosCanal: metodosCanal, rucValido: rucValido, validarCompExt: validarCompExt, instalar: { disponible: function () { return !!instalarEv; },
        pedir: function () { var e = instalarEv; if (!e) return Promise.resolve(false); e.prompt(); return e.userChoice.then(function (c) { instalarEv = null; return c && c.outcome === "accepted"; }); }, instalada: instalada } };
  }
  function cargarLocal() {
    aplicarMarcaLocal();
    if (!document.querySelector('link[href="/local.css"]')) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/local.css"; document.head.appendChild(l); }
    var sc = document.createElement("script"); sc.src = "/local.js";
    sc.onload = function () {
      var LM = window.PG_LOCAL;
      if (LM && LM.iniciar) { try { LOCAL = LM.iniciar(interno()); } catch (e) { console.error(e); LOCAL = null; } }
      if (embed && !LOCAL) { embed.error("No se pudo iniciar el panel local."); return; }
      iniciar();
      if (embed) embed.listo();
    };
    sc.onerror = function () { if (embed) { embed.error("No se pudo cargar el panel local."); return; } toast("No se pudo cargar el panel local: se abre el panel del salón.", "mal"); iniciar(); };
    // Un enlace recién vinculado puede descubrir el rol local después de cargar el HTML.
    var modulos = [["/cajero.js", "PG_APP_CAJERO"], ["/local-tienda.js", "PG_LOCAL_TIENDA"], ["/local-reservas.js", "PG_LOCAL_RESERVAS"]];
    Promise.all(modulos.map(function (modulo) {
      if (window[modulo[1]]) return;
      return new Promise(function (resolve) {
        var script = document.createElement("script");
        script.src = modulo[0]; script.onload = script.onerror = resolve;
        document.head.appendChild(script);
      });
    })).then(function () { document.head.appendChild(sc); });
  }
  if (S.t && S.mozo) {
    if (esAdmin()) pantallaAdmin();
    else if (rolExt()) cargarRolExt(rolExt());
    else if (esLocalRol()) cargarLocal();
    else { iniciar(); if (embed) embed.listo(); }
  } else if (!embed) pantallaLogin();
})();
