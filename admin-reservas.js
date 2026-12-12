(() => {
  'use strict';
  const V = window.PGA_V = window.PGA_V || {};
  V.reservas = function (zona, cabecera, C) {
    const h = C.h;
    const controles = h('div', 'vista');
    const salida = h('div', 'vista');
    const estado = h('p', 'vacio');
    estado.setAttribute('role', 'status');
    const boton = (t, fn) => {
      const b = h('button', 'btn', t);
      b.type = 'button';
      b.onclick = async () => {
        b.disabled = true;
        estado.textContent = '';
        try { await fn(); } catch (e) { estado.textContent = e.message; }
        finally { b.disabled = false; }
      };
      return b;
    };
    const campo = (p, texto, tipo, val) => {
      const lb = h('label', '', texto), c = h('input', 'inp');
      c.type = tipo;
      c.value = val ?? '';
      lb.append(c); p.append(lb);
      return c;
    };
    async function llamar(fn, args) {
      try { return await C.llamar(fn, args); }
      catch (e) {
        if (!/SENSIBLE_REQUERIDO/.test(e.message)) throw e;
        const clave = window.prompt('Confirma la contraseña de administrador.');
        if (!clave) throw e;
        const confirmado = await C.llamar('confirmarSensible', [clave]);
        if (!confirmado || confirmado.ok === false) throw new Error('La contraseña no fue aceptada.');
        return C.llamar(fn, args);
      }
    }
    const fecha = campo(controles, 'Fecha', 'date', new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10));
    const cliente = campo(controles, 'Nombre, celular o código', 'search');
    async function listar() {
      const r = await llamar('reservasListar', [{ fecha: fecha.value, buscar: cliente.value }]);
      salida.replaceChildren();
      if (!r.reservas.length) salida.append(h('p', 'vacio', 'No hay reservas para esta búsqueda.'));
      r.reservas.forEach(x => {
        const tarjeta = h('article', 'vista');
        tarjeta.append(h('h3', '', x.hora + ' · ' + x.nombre), h('p', '', [x.estado, x.personas + ' personas', x.telefono, x.codigo || x.id].join(' · ')));
        tarjeta.append(h('p', '', 'Pedido ' + C.soles(x.total) + ' · Recibido ' + C.soles(x.pagado) + ' · Saldo ' + C.soles(x.saldo)));
        if (x.captura) tarjeta.append(boton('Ver captura', async () => {
          const data = await llamar('verCaptura', [x.captura]);
          if (!/^data:image\/(jpeg|png|webp);base64,/.test(data)) throw new Error('Captura inválida.');
          const img = h('img'); img.src = data; img.alt = 'Captura del pago';
          img.style.maxWidth = 'min(100%, 480px)'; tarjeta.append(img);
        }));
        if (x.pagoPendiente || x.pagoEstado === 'Por verificar' && !x.codigo) tarjeta.append(boton('Confirmar pago', async () => {
          if (!window.confirm('¿El importe figura como recibido en la cuenta del restaurante?')) return;
          await llamar('reservasConfirmar', [{ id: x.id }]); await listar();
        }));
        if (x.reembolsoPendiente > 0) tarjeta.append(boton('Registrar reembolso', async () => {
          const referencia = window.prompt('Referencia del reembolso ya realizado');
          if (!referencia) return;
          await llamar('reservasConfirmar', [{ id: x.id, op: 'reembolsado', referencia }]); await listar();
        }));
        if (x.codigo && ['Confirmada', 'Pendiente de pago', 'Reprogramada'].includes(x.estado)) {
          const editar = h('details');
          editar.append(h('summary', '', 'Cambiar reserva'));
          const dia = campo(editar, 'Fecha', 'date', x.fecha), hora = campo(editar, 'Hora', 'time', x.hora);
          const personas = campo(editar, 'Comensales', 'number', x.personas);
          editar.append(boton('Guardar cambios', async () => {
            await llamar('reservasGuardar', [{ id: x.id, version: x.version, fecha: dia.value, hora: hora.value, personas: Number(personas.value) }]);
            await listar();
          }));
          tarjeta.append(editar, boton('Cancelar desde el restaurante', async () => {
            if (!window.confirm('¿Registrar la cancelación del restaurante?')) return;
            await llamar('reservasConfirmar', [{ id: x.id, op: 'restaurante' }]); await listar();
          }));
        }
        salida.append(tarjeta);
      });
    }
    async function nueva() {
      const cfg = await llamar('reservasConfig', []);
      salida.replaceChildren(h('h2', '', 'Nueva reserva'));
      const nombre = campo(salida, 'Nombre', 'text'), telefono = campo(salida, 'Celular', 'tel');
      const dia = campo(salida, 'Fecha', 'date', fecha.value), hora = campo(salida, 'Hora', 'time', '18:00');
      const personas = campo(salida, 'Comensales', 'number', 2);
      const acepta = campo(salida, 'El cliente aceptó las políticas v' + cfg.reserva_politicas.version, 'checkbox');
      salida.append(boton('Guardar reserva', async () => {
        const r = await llamar('reservasGuardar', [{ nombre: nombre.value, telefono: telefono.value, fecha: dia.value,
          hora: hora.value, personas: Number(personas.value), acepto: acepta.checked, politicasVersion: cfg.reserva_politicas.version }]);
        const a = h('a', '', 'Abrir la reserva'); a.href = '/reservas.html?r=' + encodeURIComponent(r.codigo);
        salida.replaceChildren(h('p', '', 'Reserva registrada · ' + r.estado), a);
      }));
    }
    async function configurar() {
      const datos = await llamar('reservasConfig', []);
      salida.replaceChildren(h('h2', '', 'Configuración'));
      const texto = h('textarea', 'inp');
      texto.rows = 24; texto.style.width = '100%'; texto.spellcheck = false;
      texto.setAttribute('aria-label', 'Configuración de reservas en JSON');
      texto.value = JSON.stringify(datos, null, 2);
      salida.append(texto, boton('Guardar configuración', async () => {
        const nuevos = JSON.parse(texto.value);
        const cambios = Object.fromEntries(Object.entries(nuevos).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(datos[k])));
        await llamar('reservasConfig', [cambios]); estado.textContent = 'Configuración guardada.';
      }));
    }
    async function estadisticas() {
      const datos = await llamar('reservasEstadisticas', []);
      salida.replaceChildren(h('h2', '', 'Estadísticas'));
      const etiquetas = { recibidas: 'Recibidas', confirmadas: 'Confirmadas', estados: 'Estados', reprogramaciones: 'Reprogramaciones',
        comensalesReservados: 'Comensales reservados', comensalesReales: 'Comensales reales', consumoEsperado: 'Consumo esperado',
        consumoReal: 'Consumo real', recibidos: 'Adelantos recibidos', aplicados: 'Adelantos aplicados', reembolsados: 'Adelantos reembolsados',
        retenidos: 'Adelantos retenidos', anticipacionPromedioHoras: 'Anticipación media (horas)', ocupacion: 'Asistencias por mesa y franja',
        espera: 'En lista de espera', esperaConvertida: 'Reservas desde lista de espera', asistentesConAdelanto: 'Llegadas con adelanto',
        reservasConAdelanto: 'Reservas con adelanto', simulaciones: 'Simulaciones', simulacionesConvertidas: 'Reservas desde simulación' };
      const dl = h('dl');
      Object.entries(etiquetas).forEach(([k, nombre]) => {
        const v = datos[k];
        dl.append(h('dt', '', nombre), h('dd', '', typeof v === 'object' && v ? Object.entries(v).map(([a, b]) => a + ' · ' + b).join(', ') || '—' : String(v ?? '—')));
      });
      salida.append(dl);
    }
    function bloquear() {
      salida.replaceChildren(h('h2', '', 'Bloqueo temporal de mesa'));
      const mesa = campo(salida, 'Mesa interna', 'text'), desde = campo(salida, 'Desde (Lima)', 'datetime-local'), hasta = campo(salida, 'Hasta (Lima)', 'datetime-local');
      const activos = h('div');
      const pintar = lista => {
        activos.replaceChildren(...lista.map(x => boton('Quitar bloqueo de mesa ' + x.mesa + ' · ' + new Date(x.desde).toLocaleString('es-PE', { timeZone: 'America/Lima' }), async () => pintar(await llamar('reservasBloquearMesas', [{ quitar: x.id }])))));
      };
      salida.append(boton('Bloquear mesa', async () => pintar(await llamar('reservasBloquearMesas', [{ mesa: mesa.value, desde: Date.parse(desde.value + '-05:00'), hasta: Date.parse(hasta.value + '-05:00') }]))), activos);
      llamar('reservasBloquearMesas', []).then(pintar).catch(e => { estado.textContent = e.message; });
    }
    controles.append(boton('Buscar', listar), boton('Nueva reserva', nueva), boton('Configurar', configurar), boton('Estadísticas', estadisticas), boton('Bloquear mesa', bloquear));
    zona.append(controles, estado, salida);
    listar().catch(e => { estado.textContent = e.message; });
  };
})();
