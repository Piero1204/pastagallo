(() => {
  'use strict';
  const cfg = window.CARTA?.pedidos || {};
  const params = new URLSearchParams(location.search);
  const I = window.PG_I18N;
  const clavePedido = 'pg-reserva-pedido';
  const root = document.querySelector('#reserva');
  const estado = document.querySelector('#estado');
  const politica = document.querySelector('#politicas');
  const productos = (window.CARTA?.secciones || []).filter(s => s.mesa).flatMap(s => s.grupos.flatMap(g => g.items)).filter(p => !p.agotado && !p.oculto && p.canal !== 'delivery');
  const porId = new Map(productos.map(p => [String(p.id), p]));
  const contacto = String(window.CARTA?.whatsapp || cfg.whatsapp || '').replace(/\D/g, '');
  const mensaje = s => { if (estado) estado.textContent = s; };
  const soles = n => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(Number(n) || 0);
  const fechaBonita = fecha => new Intl.DateTimeFormat(I?.lang === 'en' ? 'en' : 'es-PE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(fecha + 'T12:00Z'));
  const horaBonita = t => new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
  let codigo = params.get('r') || '';
  let token = codigo ? localStorage.getItem('pg-reserva:' + codigo) || '' : '';
  let vista, ocupado = false, politicas, ultimaVerificacion = 0;
  function el(tag, texto, clases) {
    const n = document.createElement(tag);
    if (texto) n.textContent = texto;
    if (clases) n.className = clases;
    return n;
  }
  function link(texto, href) {
    const a = el('a', texto);
    a.href = href;
    return a;
  }
  function boton(texto, fn) {
    const b = el('button', texto);
    b.type = 'button';
    b.addEventListener('click', () => ejecutar(b, fn));
    return b;
  }
  async function ejecutar(b, fn) {
    if (ocupado) return;
    ocupado = true;
    if (b) b.disabled = true;
    mensaje('');
    try { await fn(); } catch (e) { mensaje(e.message); }
    finally { ocupado = false; if (b) b.disabled = false; }
  }
  async function api(op, datos = {}) {
    if (!cfg.api) throw new Error('El servicio de reservas no está disponible.');
    const res = await fetch(cfg.api, { method: 'POST', body: JSON.stringify({ ext: 'reserva', op, codigo, token, ...datos }) });
    const json = await res.json();
    if (!json.ok) {
      if (json.conflicto && json.r) { vista = json.r; pintarVista(); }
      throw new Error(json.error || 'No pudimos completar la acción.');
    }
    return json.r;
  }
  function campo(parent, nombre, tipo, valor = '') {
    const label = el('label', nombre);
    const input = el('input');
    input.type = tipo;
    input.value = valor;
    label.append(input);
    parent.append(label);
    return input;
  }
  function select(parent, nombre, opciones) {
    const label = el('label', nombre), input = el('select');
    opciones.forEach(([valor, texto]) => {
      const op = el('option', texto);
      op.value = valor;
      input.append(op);
    });
    label.append(input);
    parent.append(label);
    return input;
  }
  function form(parent, titulo, texto, fn) {
    const f = el('form'), submit = el('button', texto);
    if (titulo) f.append(el('h2', titulo));
    f.addEventListener('submit', ev => { ev.preventDefault(); ejecutar(submit, fn); });
    parent.append(f);
    return { f, submit };
  }
  function mostrarPoliticas(destino, p) {
    destino.classList.add('condiciones');
    destino.replaceChildren();
    const texto = p.texto.replace(/\r\n/g, '\n');
    const conTitulos = /^## /m.test(texto);
    const partes = conTitulos ? texto.split(/^(## [^\n]*)$/m) : texto.split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚ])/);
    partes.forEach((parte, i) => {
      if (conTitulos && i % 2) {
        destino.append(el('h2', parte.slice(3).trim()));
      } else {
        parte.split(/\n{2,}/).map(t => t.trim()).filter(Boolean).forEach(t => destino.append(el('p', t)));
      }
    });
    destino.append(el('p', 'Versión ' + p.version, 'version'));
  }
  function telefonoAyuda(parent) {
    const texto = 'Solicita tu código de verificación por WhatsApp.';
    const tel = contacto.length === 9 ? '51' + contacto : contacto;
    parent.append(/^519\d{8}$/.test(tel) ? link(texto, 'https://wa.me/' + tel + '?text=' + encodeURIComponent('Hola, necesito un código para verificar mi teléfono en Reservas.')) : el('p', texto));
  }
  function selectorPlato(parent, onAdd, participantes = [], actual = null) {
    const bloque = el('div', '', 'tarjeta');
    const plato = select(bloque, 'Elegir de la carta', [['', 'Selecciona un plato'], ...productos.map(p => [p.id, p.n || p.id])]);
    const tam = select(bloque, 'Tamaño', [['', 'Único']]);
    const salsa = select(bloque, 'Salsa', [['', 'Selecciona una salsa'], ...(window.CARTA?.salsas || []).filter(x => !x.agotado).map(x => [x.id, x.n + (x.extra ? ' · +' + soles(x.extra) : '')])]);
    const grupo = el('div');
    const opciones = () => {
      const p = porId.get(plato.value);
      tam.replaceChildren(...((p?.t || []).length ? p.t : [['', p?.p || 0]]).map(([k, precio]) => {
        const node = el('option', (k || 'Único') + ' · ' + soles(precio));
        node.value = k;
        return node;
      }));
      salsa.parentElement.hidden = !p?.salsa;
      if (!p?.salsa) salsa.value = '';
      grupo.replaceChildren();
      const ids = [].concat(p?.op || [], (window.CARTA?.salsas || []).find(x => x.id === salsa.value)?.op || []);
      if (typeof ids === 'string' || Array.isArray(ids)) {
        (Array.isArray(ids) ? ids : ids.split(',')).forEach(id => {
          const def = window.CARTA?.opciones?.[id];
          if (!def) return;
          const values = Array.isArray(def) ? def : def.ops || def.opciones || def.items || [];
          if (!values.length) return;
          const inp = select(grupo, def.n || id, [['', 'Seleccionar'], ...values.map(o => [o.n || o.id, o.n || o.id])]);
          inp.dataset.grupo = id;
          inp.multiple = def.tipo === 'varias';
          const prev = actual?.item.ops?.[id] || (def.def ? [def.def] : []);
          Array.from(inp.options).forEach(o => { if (prev.includes(o.value)) o.selected = true; });
        });
      }
    };
    plato.addEventListener('change', opciones);
    salsa.addEventListener('change', opciones);
    if (actual) { plato.value = String(actual.item.id); salsa.value = actual.item.salsa || ''; }
    opciones();
    if (actual?.item.tam) tam.value = actual.item.tam;
    bloque.append(grupo);
    const cant = campo(bloque, 'Cantidad', 'number', actual?.item.cant || 1);
    cant.min = 1;
    cant.max = 30;
    const nota = campo(bloque, 'Indicaciones para este plato', 'text', actual?.item.nota || '');
    nota.maxLength = 140;
    const compartido = [];
    if (participantes.length > 1) {
      bloque.append(el('p', 'Compartir con'));
      participantes.forEach(p => {
        const check = campo(bloque, p.nombre, 'checkbox');
        check.checked = actual?.compartido?.includes(p.id) || false;
        compartido.push([p.id, check]);
      });
    }
    bloque.append(boton(actual ? 'Guardar plato' : 'Añadir plato', async () => {
      if (!plato.value || !cant.checkValidity()) throw new Error('Elige un plato y una cantidad.');
      if (porId.get(plato.value)?.salsa && !salsa.value) throw new Error('Elige la salsa del plato.');
      const op = Object.fromEntries([...grupo.querySelectorAll('select')].map(x => [x.dataset.grupo, [...x.selectedOptions].map(o => o.value).filter(Boolean)]));
      await onAdd({ id: plato.value, tam: tam.value, salsa: salsa.value, cant: Number(cant.value), nota: nota.value, ops: op }, compartido.filter(([, c]) => c.checked).map(([id]) => id));
    }));
    parent.append(bloque);
    return bloque;
  }
  function selectorFranja(parent, inicial, listo, ignorar) {
    const personas = campo(parent, 'Comensales', 'number', inicial.personas || 2);
    personas.min = 1;
    const dias = el('div', '', 'franjas'), horas = el('div', '', 'franjas'), opciones = el('div', '', 'tarjeta');
    opciones.hidden = true;
    parent.append(boton('Ver disponibilidad', cargar), dias, horas, opciones);
    let fecha = inicial.fecha, hora = inicial.hora, mesas;
    async function cargar() {
      dias.replaceChildren(); horas.replaceChildren(); opciones.hidden = true; listo(null);
      const datos = await api('calendario', { personas: Number(personas.value), ignorar });
      if (!datos.fechas.length) { dias.append(el('p', 'Por ahora no hay fechas disponibles para este grupo.')); return; }
      const fechas = datos.fechas.slice().sort();
      if (!fechas.includes(fecha)) fecha = fechas[0];
      for (const f of fechas) {
        const b = boton(f === datos.hoy ? (I?.t('hoy') || 'Hoy') : fechaBonita(f), async () => { fecha = f; await verHoras(); });
        b.dataset.fecha = f;
        dias.append(b);
      }
      await verHoras();
    }
    async function verHoras() {
      listo(null); opciones.hidden = true; horas.replaceChildren();
      for (const b of dias.children) b.setAttribute('aria-pressed', String(b.dataset.fecha === fecha));
      const d = await api('disponibilidad', { fecha, personas: Number(personas.value), ignorar });
      if (!d.horas.length) { horas.append(el('p', 'Las franjas de ese día se ocuparon.')); return; }
      if (!d.horas.some(x => x.hora === hora)) hora = d.horas[0].hora;
      for (const slot of d.horas) {
        const b = boton(slot.hora + '–' + horaBonita(slot.fin), () => elegirFranja(slot));
        b.dataset.hora = slot.hora;
        horas.append(b);
      }
      elegirFranja(d.horas.find(x => x.hora === hora));
    }
    function elegirFranja(slot) {
      hora = slot.hora;
      for (const b of horas.children) b.setAttribute('aria-pressed', String(b.dataset.hora === hora));
      opciones.hidden = false;
      opciones.replaceChildren(el('h2', 'Mesas en el salón'));
      const alternativas = el('div', '', 'franjas'), plano = el('div', '', 'plano');
      plano.setAttribute('aria-label', 'Ubicación de las mesas elegidas');
      opciones.append(alternativas, plano);
      const elegir = o => {
        mesas = o.clave;
        for (const b of alternativas.children) b.setAttribute('aria-pressed', String(b.dataset.clave === mesas));
        const elegidas = o.clave.split('.');
        plano.replaceChildren(...(slot.plano || o.mesas).map((m, i) => {
          const t = el('span', m.capacidad + ' sillas', 'mesa');
          t.dataset.forma = m.forma;
          t.dataset.elegida = String(!m.clave || elegidas.includes(m.clave));
          t.style.left = Math.min(88, Math.max(12, m.x ?? (18 + i % 5 * 16))) + '%';
          t.style.top = Math.min(82, Math.max(18, m.y ?? (22 + Math.floor(i / 5) * 20))) + '%';
          return t;
        }));
        listo({ fecha, hora, mesas, personas: Number(personas.value) });
      };
      slot.opciones.forEach((o, i) => {
        const b = boton(i === 0 ? 'Recomendada · ' + o.capacidad + ' sillas' : 'Opción ' + (i + 1) + ' · ' + o.capacidad + ' sillas', () => elegir(o));
        b.dataset.clave = o.clave;
        alternativas.append(b);
      });
      elegir(slot.opciones[0]);
    }
    personas.addEventListener('input', () => { dias.replaceChildren(); horas.replaceChildren(); opciones.hidden = true; listo(null); });
    return cargar;
  }
  function revisarWhatsapp(parent, datos) {
    const minimo = el('p', 'Consumo mínimo esperado para el grupo: ' + soles(datos.minimo));
    parent.replaceChildren(minimo);
    if (datos.whatsapp) {
      const a = link('Continuar con la reserva', datos.whatsapp);
      a.className = 'accion'; a.target = '_blank'; a.rel = 'noopener noreferrer';
      parent.append(a);
    } else parent.append(el('p', 'Comunícate con el restaurante para continuar.'));
  }
  async function nuevaReserva() {
    const desdeCarta = params.get('pedido') === '1';
    let inicial;
    if (desdeCarta) {
      try { inicial = JSON.parse(sessionStorage.getItem(clavePedido)); } catch (e) {}
      if (!Array.isArray(inicial)) {
        root.replaceChildren(link(I.t('verCarta'), './?reserva=1#carta-inicio'));
        throw new Error(I.t('reservaPedidoPerdido'));
      }
    }
    politicas = await api('politicas');
    const bloque = el('div'), resumen = el('div', '', 'tarjeta'), infoPlatos = el('ul', '', 'pedido'), items = [];
    function actualizarPedido() {
      if (desdeCarta) sessionStorage.setItem(clavePedido, JSON.stringify(items));
      resumen.replaceChildren();
    }
    let franja = null;
    const simulacion = crypto.randomUUID();
    const cargar = selectorFranja(bloque, {
      fecha: params.get('fecha'), hora: params.get('hora'), personas: params.get('personas')
    }, valor => { franja = valor; resumen.replaceChildren(); });
    root.replaceChildren(bloque);
    root.append(el('h2', 'Pedido para tu mesa'), infoPlatos);
    function agregarItem(item) {
      items.push(item);
      const li = el('li', '', 'fila');
      li.append(el('span', textoItem(item)), boton(I?.t('reservaQuitar') || 'Quitar', () => {
        items.splice(items.indexOf(item), 1);
        li.remove();
        actualizarPedido();
      }));
      infoPlatos.append(li);
    }
    (inicial || []).forEach(agregarItem);
    const selector = desdeCarta ? el('details') : root;
    if (desdeCarta) {
      selector.append(el('summary', I.t('reservaAgregarPlato')));
      root.append(selector);
    }
    selectorPlato(selector, async item => {
      if (items.length >= 40) throw new Error(I.t('reservaMaxLineas'));
      agregarItem(item);
      actualizarPedido();
    });
    const { f, submit } = form(root, 'Datos del organizador', 'Reservar mesa', async () => {
      if (!franja) throw new Error('Elige una fecha y una franja disponible.');
      const datos = await api('reservar', {
        ...franja, nombre: nombre.value, telefono: tel.value, codigoTelefono: clave.value,
        items, simulacion, acepto: acepta.checked, politicasVersion: politicas.version, espera: params.get('espera')
      });
      if ('whatsapp' in datos) return revisarWhatsapp(resumen, datos);
      adoptar(datos);
      if (desdeCarta) {
        try { sessionStorage.removeItem(clavePedido); } catch (e) {}
      }
    });
    const nombre = campo(f, 'Nombre', 'text'); nombre.required = true;
    const tel = campo(f, 'Celular', 'tel'); tel.required = true;
    const clave = campo(f, 'Código de verificación', 'text'); clave.inputMode = 'numeric'; clave.required = true;
    telefonoAyuda(f);
    let contactoApi = await api('contacto');
    if (contactoApi.whatsapp) f.append(link('Pedir el código por WhatsApp', contactoApi.whatsapp));
    const acepta = campo(f, 'Acepto las políticas de reserva', 'checkbox'); acepta.required = true;
    f.append(link('Leer políticas · versión ' + politicas.version, 'politicas-reservas.html'), resumen,
      boton('Revisar importe', async () => {
        if (!franja) throw new Error('Elige una franja primero.');
        const q = await api('cotizar', { ...franja, items, simulacion, nombre: nombre.value, telefono: tel.value });
        if ('whatsapp' in q) return revisarWhatsapp(resumen, q);
        resumen.textContent = 'Pedido ' + soles(q.total) + ' · Consumo esperado ' + soles(q.minimo) + ' · Adelanto estimado hasta ' + soles(q.adelantoMaximo);
      }), submit);
    const espera = form(root, 'Lista de espera', 'Solicitar aviso', async () => {
      await api('espera', { telefono: tel.value, codigoTelefono: clave.value, fecha: fEspera.value, hora: hEspera.value, personas: Number(nEspera.value) });
      mensaje('Te avisaremos por WhatsApp si se libera una mesa compatible.');
    });
    const fEspera = campo(espera.f, 'Fecha', 'date');
    const hEspera = campo(espera.f, 'Hora', 'time');
    const nEspera = campo(espera.f, 'Comensales', 'number', 2);
    espera.f.append(el('p', 'Usa el celular y el código de verificación indicados arriba.'), espera.submit);
    await cargar();
  }
  function adoptar(r) {
    if (r.token) {
      codigo = r.codigo;
      token = r.token;
      localStorage.setItem('pg-reserva:' + codigo, token);
      history.replaceState(null, '', 'reservas.html?r=' + encodeURIComponent(codigo));
    }
    vista = r;
    pintarVista();
  }
  function textoItem(item) {
    const nombre = (lista, id) => {
      const p = lista.get(String(id));
      return (I ? I.tx(p, 'n') : p?.n) || id;
    };
    const sabores = nombre(porId, item.id) + (item.mitad ? (I?.t('con') || ' con ') + nombre(porId, item.mitad) : '');
    const salsa = (window.CARTA?.salsas || []).find(s => s.id === item.salsa);
    return [item.cant + ' × ' + sabores, I?.tam(item.tam) || item.tam,
      (I ? I.tx(salsa, 'n') : salsa?.n) || item.salsa, ...Object.values(item.ops || {}).flat(), item.nota]
      .filter(Boolean).join(' · ');
  }
  async function cambiar(op, datos = {}) {
    const r = await api(op, { version: vista.version, ...datos });
    if ('whatsapp' in r) {
      const salida = el('article');
      revisarWhatsapp(salida, r);
      root.prepend(salida);
    } else adoptar(r);
  }
  function acceso() {
    root.replaceChildren();
    const invitado = form(root, 'Entrar como invitado', 'Unirme al pedido', async () => adoptar(await api('unirse', { nombre: nombre.value, telefono: telInvitado.value, invitados: clave.value })));
    const nombre = campo(invitado.f, 'Nombre (opcional)', 'text');
    const telInvitado = campo(invitado.f, 'Celular (opcional)', 'tel');
    const clave = campo(invitado.f, 'Código de invitados', 'text'); clave.required = true;
    invitado.f.append(invitado.submit);
    const org = form(root, 'Entrar como organizador', 'Verificar teléfono', async () => adoptar(await api('organizador', { telefono: tel.value, codigoTelefono: otp.value })));
    const tel = campo(org.f, 'Celular', 'tel'); tel.required = true;
    const otp = campo(org.f, 'Código de verificación', 'text'); otp.required = true;
    telefonoAyuda(org.f);
    org.f.append(org.submit);
    api('contacto').then(r => { if (r.whatsapp) org.f.append(link('Pedir el código por WhatsApp', r.whatsapp)); }).catch(() => {});
  }
  async function imagenPago(file) {
    if (!file) throw new Error('Adjunta la captura de pago.');
    const img = await createImageBitmap(file);
    const cv = document.createElement('canvas');
    for (let lado = 1000; lado >= 300; lado -= 150) {
      const factor = Math.min(lado / Math.max(img.width, img.height), 1);
      cv.width = img.width * factor; cv.height = img.height * factor;
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const data = cv.toDataURL('image/jpeg', 0.65);
      if (data.length <= 400000) { img.close(); return data; }
    }
    img.close();
    throw new Error('La imagen supera el tamaño permitido.');
  }
  function pago(parent) {
    if (vista.pagoPendiente) {
      parent.append(el('p', 'Pago presentado. Estamos verificando el adelanto.'), boton('Verificar pago', () => cambiar('verificarPago')));
      return;
    }
    const diferencia = Math.max(0, Math.round((vista.requerido - vista.pagado) * 100) / 100);
    const p = form(parent, 'Adelanto por Yape o Plin', 'Presentar pago', async () => {
      await cambiar('pago', { monto: Number(monto.value), metodo: metodo.value, operacion: operacion.value, captura: await imagenPago(captura.files[0]) });
    });
    const metodos = ['Yape', 'Plin'].filter(m => cfg.cobro?.[m]);
    if (!metodos.length) { p.f.append(el('p', 'Pide los datos de pago al restaurante.')); return; }
    const metodo = select(p.f, 'Método', metodos.map(m => [m, m])), qr = el('div');
    const mostrarQr = () => {
      const c = cfg.cobro[metodo.value];
      qr.replaceChildren();
      if (c.qr) { const img = el('img', '', 'qr-pago'); img.src = c.qr; img.alt = 'QR de ' + metodo.value; qr.append(img); }
      if (c.texto) qr.append(el('p', c.texto));
    };
    metodo.addEventListener('change', mostrarQr);
    p.f.append(qr);
    mostrarQr();
    const monto = campo(p.f, 'Monto que pagaste', 'number', diferencia || ''); monto.step = '0.01'; monto.min = Math.max(0.01, diferencia); monto.required = true;
    const operacion = campo(p.f, 'Número de operación', 'text'); operacion.inputMode = 'numeric'; operacion.required = true;
    const captura = campo(p.f, 'Captura de pago', 'file'); captura.accept = 'image/*'; captura.required = true;
    p.f.append(p.submit);
  }
  function pintarVista() {
    const v = vista, editable = ['Confirmada', 'Pendiente de pago', 'Reprogramada'].includes(v.estado), p = el('article');
    p.append(el('h2', v.estado), el('p', fechaBonita(v.fecha) + ' · ' + v.hora + (v.fin ? '–' + horaBonita(v.fin) : '') + ' · ' + v.personas + ' personas'),
      el('p', 'Código ' + v.codigo));
    if (v.organizador) {
      p.append(el('p', 'Pedido ' + soles(v.total) + ' · Adelanto requerido ' + soles(v.requerido) + ' · Pagado ' + soles(v.pagado) + ' · Saldo ' + soles(v.saldo)));
      if (v.vence && editable) p.append(el('p', 'Mesas apartadas hasta las ' + horaBonita(v.vence) + '.'));
      if (v.invitados) p.append(el('p', 'Código de invitados ' + v.invitados));
      p.append(boton('Copiar enlace', () => navigator.clipboard.writeText(location.href).then(() => mensaje('Enlace copiado.'))),
        boton('Cambiar código de invitados', () => cambiar('codigoInvitados')),
        boton('Revocar accesos de invitados', () => { if (window.confirm('¿Revocar el acceso de los invitados actuales?')) return cambiar('revocarInvitados'); }));
    }
    root.replaceChildren(p);
    const q = el('article');
    q.append(el('h2', 'Pedido compartido'));
    const lista = el('ul', '', 'pedido');
    const participantes = new Map(v.participantes.map(x => [x.id, x.nombre]));
    for (const x of v.items) {
      const li = el('li');
      li.append(el('p', textoItem(x.item) + ' · ' + (participantes.get(x.de) || 'Invitado') + ' · ' + (x.aprobado ? 'Aprobado' : 'Sugerido')));
      if (x.compartido?.length) li.append(el('p', 'Compartido con ' + x.compartido.map(id => participantes.get(id)).filter(Boolean).join(', ')));
      if (editable && !v.pagoPendiente && (v.organizador || (!x.aprobado && x.de === v.participante))) {
        li.append(boton('Quitar', () => cambiar('quitar', { linea: x.id })), boton('Editar', () => {
          const editor = selectorPlato(li, (item, compartido) => cambiar('producto', { linea: x.id, item, compartido }), v.participantes, x);
          editor.querySelector('select').focus();
        }));
      }
      if (editable && v.organizador && !x.aprobado) li.append(boton('Aprobar', () => cambiar('aprobar', { linea: x.id })));
      lista.append(li);
    }
    q.append(lista);
    if (v.resumen?.length) v.resumen.forEach(x => q.append(el('p', x.nombre + ' · ' + soles(x.total))));
    if (editable && !v.pagoPendiente) {
      selectorPlato(q, (item, compartido) => cambiar('producto', { linea: crypto.randomUUID(), item, compartido }), v.participantes);
      if (v.organizador && v.items.some(x => !x.aprobado)) q.append(boton('Aprobar todos', () => cambiar('aprobarTodos')));
    }
    root.append(q);
    if (v.organizador && v.estado === 'Cancelada por el restaurante') root.append(link('Elegir una nueva fecha', 'reservas.html'));
    if (v.organizador && (['Pendiente de pago', 'Reprogramada', 'Confirmada'].includes(v.estado) || v.pagoPendiente)) pago(root);
    if (v.organizador && ((editable && !v.pagoPendiente) || v.estadoAdelanto === 'Crédito para reprogramación')) {
      const rep = v.estadoAdelanto === 'Crédito para reprogramación';
      const ajustes = el('details', '', 'tarjeta');
      ajustes.append(el('summary', rep ? 'Reprogramar' : 'Cambiar fecha, comensales o mesa'));
      let franja;
      selectorFranja(ajustes, { personas: v.personas, fecha: v.fecha, hora: v.hora }, f => { franja = f; }, true);
      ajustes.append(boton('Guardar cambios', () => {
        if (!franja) throw new Error('Elige una franja disponible.');
        return cambiar(rep ? 'reprogramar' : 'cambiar', franja);
      }));
      root.append(ajustes);
      if (editable) {
        const cancelar = el('details', '', 'tarjeta');
        cancelar.append(el('summary', 'Cancelar reserva'), el('p', 'Se aplicará la política que aceptaste al reservar.'), boton('Confirmar cancelación', () => cambiar('cancelar')));
        root.append(cancelar);
      }
    }
    const condiciones = el('article');
    if (v.politicas?.texto) { mostrarPoliticas(condiciones, v.politicas); root.append(condiciones); }
  }
  window.PG_RESERVAS_QR = function (contenedor, post) {
    const panel = el('div', '', 'pg-reservas');
    let v, timer, trabajando = false;
    contenedor.append(panel);
    function leerTokens() {
      const tokens = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith('pg-reserva:')) {
          const t = localStorage.getItem(k);
          if (t) tokens.push(t);
        }
      }
      return tokens.slice(-16);
    }
    async function enviar(accion, args = {}) {
      if (trabajando) return;
      trabajando = true;
      try {
        const r = await post({ accion, version: v?.version, tokensReserva: leerTokens(), ...args });
        if (!r.ok && !r.conflicto) throw new Error(r.error || 'No pudimos actualizar el pedido.');
        if (r.r && !r.r.sinCambios) { v = r.r; pintar(); }
        if (r.conflicto) throw new Error(r.error);
        if (accion === 'confirmar') {
          v = null; await refrescar();
        }
      } catch (e) {
        let error = panel.querySelector('[role=status]');
        if (!error) { error = el('p'); error.setAttribute('role', 'status'); panel.append(error); }
        error.textContent = e.message;
      } finally { trabajando = false; }
    }
    async function refrescar() {
      try {
        const r = await post({ accion: 'ver', version: v?.version, tokensReserva: leerTokens() });
        if (!r.ok) return;
        if (!r.r.sinCambios) { v = r.r; pintar(); }
      } catch (_) { /* El próximo sondeo recupera la comunicación. */ }
    }
    function pintar() {
      panel.replaceChildren();
      if (!v) {
        const nombre = campo(panel, 'Nombre en la mesa', 'text');
        const tel = campo(panel, 'Celular (opcional)', 'tel');
        panel.append(boton('Entrar al pedido compartido', () => enviar('identificar', { nombre: nombre.value, telefono: tel.value })));
        return;
      }
      const mapa = new Map(v.personas.map(p => [p.id, p.nombre]));
      const lista = el('ul', '', 'pedido');
      for (const x of v.items) {
        const li = el('li');
        li.append(el('p', textoItem(x.item) + ' · ' + (mapa.get(x.de) || 'Invitado') + ' · ' + (x.aprobado ? 'Aprobado' : 'Sugerido')));
        if (v.responsable || x.de === v.participante && !x.aprobado) li.append(
          boton('Quitar', () => enviar('quitar', { linea: x.id })),
          boton('Editar', () => selectorPlato(li, (item, compartido) => enviar('producto', { item, compartido, linea: x.id }), v.personas, x)));
        if (v.responsable && !x.aprobado) li.append(boton('Aprobar', () => enviar('aprobar', { linea: x.id })));
        lista.append(li);
      }
      panel.append(lista);
      (v.resumen || []).forEach(x => panel.append(el('p', x.nombre + ' · ' + soles(x.total))));
      selectorPlato(panel, (item, compartido) => enviar('producto', { item, compartido, linea: crypto.randomUUID() }), v.personas);
      if (v.responsable && v.items.some(x => !x.aprobado)) panel.append(boton('Aprobar todo', () => enviar('aprobarTodos')));
      if (v.responsable) panel.append(boton('Confirmar pedido compartido', () => enviar('confirmar')));
      if (v.enviado) panel.append(el('p', 'Pedido enviado · ' + v.enviado));
    }
    pintar();
    timer = setInterval(() => {
      if (!panel.isConnected) { clearInterval(timer); return; }
      if (v && !trabajando && !document.hidden) refrescar();
    }, 4000);
  };
  async function iniciar() {
    try {
      if (politica) { mostrarPoliticas(politica, await api('politicas')); return; }
      if (!root) return;
      if (!codigo) { await nuevaReserva(); return; }
      if (!token) acceso(); else {
        try { adoptar(await api('ver')); }
        catch (e) { acceso(); mensaje(e.message); }
      }
    } catch (e) {
      if (politica) politica.textContent = e.message;
      else mensaje(e.message);
    }
  }
  setInterval(async () => {
    if (!vista || ocupado || document.hidden || !token) return;
    try {
      const version = vista.version;
      const verificar = vista.organizador && vista.pagoPendiente && Date.now() - ultimaVerificacion >= 15000;
      if (verificar) ultimaVerificacion = Date.now();
      const r = await api(verificar ? 'verificarPago' : 'ver', { version });
      if (!ocupado && !r.sinCambios && vista.version === version && r.version > version) adoptar(r);
    } catch (e) { mensaje(e.message); }
  }, 4000);
  iniciar();
})();
