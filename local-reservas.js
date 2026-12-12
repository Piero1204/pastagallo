(function () {
  "use strict";

  var vista, token;
  var limaHora = new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  function hoy() {
    return new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
  }

  function crear(ctx) {
    var { accion, MZ, h, btn, soles, errTxt } = ctx;
    var raiz = h("section", "lc-res"), filtros = h("form", "lc-res__fila");
    var fecha = h("input", "campo"), buscar = h("input", "campo");
    var lista = h("div"), cola = h("div");
    var dia = "", consulta = "", reservas = null, espera = null;
    var errorLista = "", errorEspera = "", lectura = 0, timer, ocupadas = new Set();
    var llegadas = new Map(), invitaciones = new Map();
    var normal = "btn peq lc-b", principal = normal + " vino";

    fecha.type = "date";
    fecha.value = hoy();
    fecha.setAttribute("aria-label", "Fecha de las reservas");
    buscar.type = "search";
    buscar.placeholder = "Nombre, teléfono o código";
    buscar.setAttribute("aria-label", "Buscar reserva");
    var enviar = btn("Buscar", principal);
    enviar.type = "submit";
    filtros.append(btn("Hoy", normal, function () { cambiarDia(""); }), fecha, buscar, enviar,
      btn("Actualizar", normal, cargar));
    filtros.addEventListener("submit", function (e) {
      e.preventDefault();
      consulta = buscar.value.trim();
      reservas = null;
      cargar();
    });
    buscar.addEventListener("search", function () {
      if (!buscar.value && consulta) cambiarDia(dia);
    });
    fecha.addEventListener("change", function () { cambiarDia(fecha.value); });
    raiz.append(filtros, lista, h("h2", "lc-res__titulo", "Lista de espera"), cola);

    function cambiarDia(valor) {
      dia = valor === hoy() ? "" : valor;
      fecha.value = dia || hoy();
      consulta = buscar.value = "";
      reservas = null;
      cargar();
    }

    function programar() {
      if (timer) return;
      timer = setTimeout(function () {
        timer = null;
        if (raiz.isConnected) cargar();
      }, 30000);
    }

    function cargar() {
      if (ocupadas.size) { pintarListas(); programar(); return; }
      clearTimeout(timer);
      timer = null;
      var n = ++lectura;
      if (!dia) fecha.value = hoy();
      errorLista = errorEspera = "";
      pintarListas();
      var filtro = consulta ? { buscar: consulta } : { fecha: dia || hoy() };
      Promise.all([
        accion(Object.assign({ mz: "l_reservas" }, filtro)).then(function (r) {
          if (n === lectura) reservas = (r && r.reservas) || [];
        }).catch(function (e) { if (n === lectura) errorLista = errTxt(e); }),
        accion({ mz: "l_reservas", espera: true }).then(function (r) {
          if (n === lectura) espera = (r && r.espera) || [];
        }).catch(function (e) { if (n === lectura) errorEspera = errTxt(e); })
      ]).then(function () {
        if (n !== lectura) return;
        pintarListas();
        programar();
      });
    }

    function error(e, reintentar) {
      if (!raiz.isConnected) return;
      MZ.abrirModal("Error", [h("p", null, errTxt(e))], [
        btn("Cerrar", normal, MZ.cerrarModal),
        btn("Reintentar", principal, function () { MZ.cerrarModal(); reintentar(); })
      ]);
    }

    function ejecutar(fila, op, datos, cambios, alGuardar) {
      var clave = (op === "avisarEspera" ? "espera:" : "reserva:") + fila.id;
      var campos = Object.keys(cambios);
      function intento() {
        if (ocupadas.has(clave)) return;
        var filas = op === "avisarEspera" ? espera : reservas;
        var actual = (filas || []).find(function (r) { return r.id === fila.id; }) || fila;
        var solicitud = Object.assign({ mz: "l_reserva", op: op, id: fila.id }, datos);
        ++lectura;
        ocupadas.add(clave);
        var anteriores = campos.map(function (campo) { return actual[campo]; });
        Object.assign(actual, cambios);
        pintarListas();
        Promise.resolve().then(function () { return accion(solicitud); }).then(function (r) {
          ["estado", "estadoAdelanto", "reembolsoPendiente", "mesa", "pedido"].forEach(function (campo) {
            if (r[campo] !== undefined) actual[campo] = r[campo];
          });
          if (alGuardar) alGuardar(r);
          ocupadas.delete(clave);
          pintarListas();
          cargar();
        }, function (e) {
          campos.forEach(function (campo, i) { actual[campo] = anteriores[i]; });
          ocupadas.delete(clave);
          pintarListas();
          error(e, intento);
          if (raiz.isConnected) cargar();
        });
      }
      intento();
    }

    function preguntar(titulo, texto, etiqueta, confirmar, campo) {
      var cuerpo = [h("p", null, texto)], aviso = h("p", "lc-res__error");
      if (campo) cuerpo.push(campo.label);
      cuerpo.push(aviso);
      MZ.abrirModal(titulo, cuerpo, [
        btn("Volver", normal, MZ.cerrarModal),
        btn(etiqueta, principal, function () {
          if (campo && !campo.input.checkValidity()) {
            campo.input.reportValidity();
            return;
          }
          var mensaje = confirmar();
          if (mensaje) aviso.textContent = mensaje;
        })
      ]);
      if (campo) campo.input.focus();
    }

    function campo(etiqueta, tipo, valor) {
      var label = h("label", "campo-l"), input = h("input", "campo");
      input.type = tipo;
      input.value = valor || "";
      input.required = true;
      label.append(h("span", null, etiqueta), input);
      return { label: label, input: input };
    }

    function llegada(r) {
      var personas = campo("Comensales reales", "number", r.comensalesReales || r.personas);
      personas.input.min = "1";
      personas.input.step = "1";
      var mesa = (r.mesas || []).length ? null : campo("Mesa", "text", r.mesa);
      if (mesa) {
        mesa.input.maxLength = 6;
        var campos = h("div");
        campos.append(personas.label, mesa.label);
        personas.label = campos;
      }
      preguntar("Llegó", r.nombre, "Registrar llegada", function () {
        if (mesa && !mesa.input.value.trim()) return "Indica la mesa.";
        var datos = { personas: Number(personas.input.value) };
        if (mesa) datos.mesa = mesa.input.value.trim();
        MZ.cerrarModal();
        ejecutar(r, "llego", datos, { estado: "Asistió", comensalesReales: datos.personas }, function (resp) {
          llegadas.set(r.id, resp);
          if (resp.avisoPedido) MZ.toast(resp.avisoPedido, "mal");
          if (resp.avisoAdelanto) MZ.toast(resp.avisoAdelanto, "mal");
          MZ.sondear();
        });
      }, personas);
    }

    function enlaceWa(url) {
      if (!/^https:\/\/wa\.me\//.test(url || "")) return null;
      var a = h("a", principal, "Abrir WhatsApp");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      return a;
    }

    function recordar(r) {
      var plazos = h("select", "campo");
      plazos.setAttribute("aria-label", "Plazo del recordatorio");
      r.recordatorios.forEach(function (horas) {
        var o = h("option", null, horas + (horas === 1 ? " hora" : " horas"));
        o.value = horas;
        plazos.appendChild(o);
      });
      function preparar(horas) {
        ejecutar(r, "recordatorio", { horas: horas }, {}, function (resp) {
          if (!raiz.isConnected) return;
          var link = enlaceWa(resp.whatsapp);
          if (!link) { error(new Error("WhatsApp no está disponible para esta reserva."), function () { preparar(horas); }); return; }
          var registrar = btn("Registrar envío", principal, function () {
            MZ.cerrarModal();
            ejecutar(r, "recordatorioEnviado", { horas: horas }, {
              recordatorios: r.recordatorios.filter(function (h) { return h !== horas; })
            });
          });
          registrar.disabled = true;
          link.addEventListener("click", function () { registrar.disabled = false; });
          MZ.abrirModal("Enviar recordatorio", [h("p", null, "Envía el mensaje en WhatsApp y luego registra el envío.")],
            [link, registrar]);
        });
      }
      MZ.abrirModal("Enviar recordatorio", [plazos], [
        btn("Continuar", principal, function () {
          MZ.cerrarModal();
          preparar(Number(plazos.value));
        })
      ]);
    }

    function abrirInvitacion(r) {
      var link = enlaceWa(invitaciones.get(r.id));
      if (link) MZ.abrirModal("Avisar", [h("p", null, r.telefono)], [link]);
      else MZ.toast("La invitación se registró, pero falta el enlace de WhatsApp.", "mal");
    }

    function confirmar(r, etiqueta, texto, op, cambios) {
      preguntar(etiqueta, texto, etiqueta, function () {
        MZ.cerrarModal();
        ejecutar(r, op, {}, cambios);
      });
    }

    function reembolsar(r) {
      var ref = campo("Referencia de la transferencia", "text");
      ref.input.maxLength = 100;
      preguntar("Registrar reembolso", "Reembolso pendiente de " + soles(r.reembolsoPendiente) + ".", "Registrar reembolso", function () {
        var referencia = ref.input.value.trim();
        if (!referencia) return "Indica la referencia de la transferencia.";
        MZ.cerrarModal();
        ejecutar(r, "reembolsado", { referencia: referencia }, { estadoAdelanto: "Reembolsado", reembolsoPendiente: 0 });
      }, ref);
    }

    function tarjeta(titulo, estado, detalle) {
      var nodo = h("article", "lc-res__tarjeta"), cab = h("header", "lc-res__fila");
      var acciones = h("div", "lc-res__fila lc-res__acciones");
      cab.append(h("h3", null, titulo), h("span", "lc-res__estado", estado));
      nodo.append(cab, h("p", "lc-res__detalle", detalle), acciones);
      return { nodo: nodo, acciones: acciones };
    }

    function reserva(r) {
      var fin = Number(r.fin), mesas = r.mesas || [];
      var franja = r.hora + (fin ? "–" + limaHora.format(fin) : "");
      var t = tarjeta(franja + " · " + r.nombre, r.estado,
        [r.fecha, r.telefono, r.codigo || r.id].filter(Boolean).join(" · "));
      var monto = h("dl", "lc-res__montos");
      [["Requerido", r.requerido], ["Pagado", r.pagado], ["Saldo del pedido", r.saldo]].forEach(function (par) {
        var dato = h("div");
        dato.append(h("dt", null, par[0]), h("dd", null, soles(par[1])));
        monto.appendChild(dato);
      });
      var llegadaGuardada = llegadas.get(r.id) || {};
      var pedido = llegadaGuardada.pedido || r.pedido;
      var datos = [r.personas + " comensales reservados", r.comensalesReales ? r.comensalesReales + " reales" : "",
        mesas.length ? "Mesas " + mesas.join(", ") : llegadaGuardada.mesa ? "Mesa " + llegadaGuardada.mesa : "Sin mesa asignada",
        pedido ? "Pedido " + pedido : ""].filter(Boolean).join(" · ");
      t.nodo.insertBefore(h("p", null, datos), t.acciones);
      t.nodo.insertBefore(monto, t.acciones);
      t.nodo.insertBefore(h("p", "lc-res__detalle", "Adelanto · " + r.estadoAdelanto +
        (r.pagoPendiente ? " · Pago por verificar" + (r.pago ? " (" + r.pago + ")" : "") : "")), t.acciones);
      if (r.reembolsoPendiente > 0) {
        t.nodo.insertBefore(h("p", "lc-res__error", "Reembolso pendiente · " + soles(r.reembolsoPendiente)), t.acciones);
      }
      if (ocupadas.has("reserva:" + r.id)) {
        t.acciones.append(h("span", "lc-res__detalle", "Guardando…"));
        return t.nodo;
      }
      var activa = ["Confirmada", "Pendiente de pago", "Reprogramada"].includes(r.estado);
      if ((r.estado === "Confirmada" && (!fin || Date.now() < fin)) ||
          (r.estado === "Asistió" && r.codigo && !pedido && (r.lineas || []).length && !llegadas.has(r.id))) {
        t.acciones.append(btn("Llegó", principal, function () { llegada(r); }));
      }
      if ((r.recordatorios || []).length) t.acciones.append(btn("Enviar recordatorio", normal, function () { recordar(r); }));
      if (activa && fin > 0 && Date.now() >= fin) t.acciones.append(btn("No vino", normal, function () {
        confirmar(r, "No vino", "¿Registrar que el grupo no asistió?", "no_vino", { estado: "No asistió", recordatorios: [] });
      }));
      if (r.pagoPendiente || (!r.codigo && r.estado === "Pendiente de pago" && r.requerido > 0)) {
        t.acciones.append(btn("Confirmar adelanto", normal, function () {
          confirmar(r, "Confirmar adelanto", "Verifica el abono en la cuenta del restaurante antes de confirmar.", "confirmar",
            { estadoAdelanto: "Pagado", pagoPendiente: false });
        }));
      }
      if (r.pagoPendiente) t.acciones.append(btn("Rechazar pago", normal, function () {
        confirmar(r, "Rechazar pago", "El cliente podrá presentar otro comprobante.", "rechazarPago", { pagoPendiente: false });
      }));
      if (activa) t.acciones.append(btn("Cancelar (restaurante)", normal, function () {
        confirmar(r, "Cancelar (restaurante)", "¿Cancelar la reserva de " + r.nombre + "?", r.codigo ? "restaurante" : "cancelar",
          { estado: r.codigo ? "Cancelada por el restaurante" : "Cancelada a tiempo", recordatorios: [] });
      }));
      if (r.reembolsoPendiente > 0) t.acciones.append(btn("Registrar reembolso", principal, function () { reembolsar(r); }));
      return t.nodo;
    }

    function esperaTarjeta(r) {
      var t = tarjeta(r.fecha + " · " + r.hora, r.estado, r.personas + " comensales · " + r.telefono);
      if (ocupadas.has("espera:" + r.id)) t.acciones.append(h("span", "lc-res__detalle", "Guardando…"));
      else if (r.avisable) t.acciones.append(btn("Avisar", principal, function () {
        ejecutar(r, "avisarEspera", {}, { estado: "Avisada", avisable: false }, function (resp) {
          invitaciones.set(r.id, resp.whatsapp);
          if (raiz.isConnected) abrirInvitacion(r);
        });
      }));
      else if (r.estado === "Avisada" && invitaciones.has(r.id)) {
        t.acciones.append(btn("Abrir WhatsApp", normal, function () { abrirInvitacion(r); }));
      }
      return t.nodo;
    }

    function dibujar(destino, filas, crearTarjeta, fallo, vacio, ordenar) {
      destino.textContent = "";
      if (fallo) {
        destino.append(h("p", "lc-res__error", fallo), btn("Reintentar", normal, cargar));
      } else if (!filas || !filas.length) {
        destino.append(h("p", "vacio", filas ? vacio : "Cargando…"));
      }
      if (!filas || !filas.length) return;
      var grid = h("div", "lc-res__grid");
      (ordenar ? filas.slice().sort(function (a, b) {
        return (a.fecha + a.hora).localeCompare(b.fecha + b.hora);
      }) : filas).forEach(function (fila) { grid.appendChild(crearTarjeta(fila)); });
      destino.appendChild(grid);
    }

    function pintarListas() {
      dibujar(lista, reservas, reserva, errorLista, consulta ? "No se encontraron reservas." : "No hay reservas para este día.", true);
      dibujar(cola, espera, esperaTarjeta, errorEspera, "No hay clientes en lista de espera.");
    }
    cargar();
    return { nodo: raiz, programar: programar };
  }

  window.PG_LOCAL_RESERVAS = {
    pintar: function (w, ctx) {
      var actual = ctx.MZ.S.t;
      if (!vista || token !== actual) {
        token = actual;
        vista = crear(ctx);
      }
      w.appendChild(vista.nodo);
      vista.programar();
    }
  };
})();
