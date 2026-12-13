/* Panel de administración · vistas nativas de Equipo, Configuración (reglas del salón, computadora e impresora) y Clientes (opiniones, fidelidad).
   Sustituyen a las secciones antiguas "personal" y "clientes" (Panel.html / ExtClientes*) con las MISMAS acciones de servidor.
   Cargar DESPUÉS de admin-vistas.js (que crea window.PGA_V). Cada vista: PGA_V[id] = function (zona, cabecera, C). */
(() => {
  'use strict';
  const V = window.PGA_V = window.PGA_V || {};
  const LIMA = 5 * 3600000, CORTE = 10 * 3600000;

  /* ---------- fechas (Lima UTC-5; el día operativo corta a las 10:00) ---------- */
  const isoLima = (ms) => new Date(ms - LIMA).toISOString().slice(0, 10);
  const hoyCal = () => isoLima(Date.now());
  const hoyOp = () => isoLima(Date.now() - CORTE);
  const sumar = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const rangoDe = (p, hoy) => p === 'mes' ? [hoy.slice(0, 8) + '01', hoy] : [sumar(hoy, p === '30' ? -29 : p === '7' ? -6 : 0), hoy];
  const hm = (ms) => { if (!ms) return '—'; return new Date(ms - LIMA).toISOString().slice(11, 16); };
  const fechaHm = (ms) => { if (!ms) return '—'; const d = new Date(ms - LIMA).toISOString(); return d.slice(8, 10) + '/' + d.slice(5, 7) + ' ' + d.slice(11, 16); };
  const dtLocal = (ms) => new Date(ms - LIMA).toISOString().slice(0, 16);
  const horasTxt = (min) => { min = Math.round(min || 0); return Math.floor(min / 60) + ' h ' + ('0' + (min % 60)).slice(-2) + ' min'; };
  const telWa = (t) => { let d = String(t || '').replace(/\D/g, ''); if (d.length === 9) d = '51' + d; return d; };

  /* ---------- piezas ---------- */
  const boton = (C, txt, cls, fn) => {
    const b = C.h('button', cls || 'btn'); b.type = 'button'; b.appendChild(C.h('span', null, txt));
    b.addEventListener('click', async () => {
      if (b.disabled) return;
      b.disabled = true;
      try { await fn(b); } finally { b.disabled = false; }
    });
    return b;
  };
  const tarj = (C, titulo, extra) => {
    const c = C.h('section', 'tarj'), hd = C.h('div', 'tarj__c');
    hd.appendChild(C.h('h2', null, titulo));
    if (extra != null) hd.appendChild(typeof extra === 'string' ? C.h('span', 'tarj__n', extra) : extra);
    c.appendChild(hd); return c;
  };
  const kpi = (C, e, v, cls) => {
    const c = C.h('div', 'kpi' + (cls ? ' ' + cls : ''));
    c.append(C.h('div', 'kpi__e', e), C.h('div', 'kpi__v', v == null || v === '' ? '—' : String(v)));
    return c;
  };
  const vacio = (C, t) => C.h('p', 'vacio', t);
  const chip = (C, t, cls) => C.h('span', 'chip' + (cls ? ' ' + cls : ''), t);
  const aviso = (C, t) => { const p = C.h('p', 'nota', t); return p; };
  const segmentos = (C, ops, val, onCambio, etiqueta) => {
    const g = C.h('div', 'seg'); g.setAttribute('role', 'radiogroup'); if (etiqueta) g.setAttribute('aria-label', etiqueta);
    ops.forEach(([k, t]) => {
      const b = C.h('button', k === val ? 'on' : '', t); b.type = 'button';
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === val ? 'true' : 'false');
      b.addEventListener('click', () => { if (k !== val) onCambio(k); });
      g.appendChild(b);
    });
    return g;
  };
  const campo = (C, t, el, ayuda) => {
    const l = C.h('label', 'campo'); l.appendChild(C.h('span', null, t)); l.appendChild(el);
    if (ayuda) l.appendChild(C.h('small', null, ayuda));
    return l;
  };
  const entrada = (C, tipo, val, attrs) => {
    const i = C.h('input'); i.type = tipo; i.autocomplete = 'off'; if (val != null) i.value = val;
    Object.keys(attrs || {}).forEach((k) => i.setAttribute(k, attrs[k]));
    return i;
  };
  const tabla = (C, cabeceras, cls) => {
    const w = C.h('div', 'tarj tarj--tabla'), t = C.h('table', cls || 'tabla'), th = C.h('thead'), tr = C.h('tr'), bd = C.h('tbody');
    cabeceras.forEach((x) => { const c = C.h('th', null, x); c.scope = 'col'; tr.appendChild(c); });
    th.appendChild(tr); t.append(th, bd); w.style.overflowX = 'auto'; w.appendChild(t);
    return { w, bd };
  };
  const fila = (C, celdas) => {
    const tr = C.h('tr');
    celdas.forEach((x) => { const td = C.h('td'); if (x instanceof Node) td.appendChild(x); else td.textContent = x == null || x === '' ? '—' : String(x); tr.appendChild(td); });
    return tr;
  };
  const filaVacia = (C, n, t) => { const tr = C.h('tr'), td = C.h('td', 'nota', t); td.colSpan = n; tr.appendChild(td); return tr; };
  const errorEn = (C, caja, e, reintentar) => {
    caja.replaceChildren();
    const p = C.h('div', 'aviso-err'); p.appendChild(C.h('p', null, String(e && e.message || e)));
    if (reintentar) p.appendChild(boton(C, 'Reintentar', 'btn', reintentar));
    caja.appendChild(p);
  };
  const esperar = (C, caja) => { if (window.PG_SPINNER) caja.replaceChildren(window.PG_SPINNER(C.h('div', 'vacio pg-espera-inicial'))); else caja.replaceChildren(vacio(C, 'Cargando…')); };

  /* ventana (diálogo) con foco atrapado, Escape y fondo para cerrar */
  function ventana(C, titulo, nodos, botones, ancho, alCerrar) {
    const fondo = C.h('div', 'vent__fondo'), d = C.h('div', 'vent' + (ancho ? ' vent--ancha' : ''));
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', titulo);
    const hd = C.h('div', 'vent__c'); hd.appendChild(C.h('h2', null, titulo));
    const x = C.h('button', 'vent__x'); x.type = 'button'; x.setAttribute('aria-label', 'Cerrar'); x.appendChild(C.ico('cerrar')); hd.appendChild(x); d.appendChild(hd);
    const cu = C.h('div', 'vent__b'); (nodos || []).forEach((n) => { if (n) cu.appendChild(n); }); d.appendChild(cu);
    const pie = C.h('div', 'vent__p'); (botones || []).forEach((b) => pie.appendChild(b)); if (botones && botones.length) d.appendChild(pie);
    fondo.appendChild(d); document.body.appendChild(fondo);
    const previo = document.activeElement;
    let cerrada = false;
    function cerrar() {
      if (cerrada) return; cerrada = true;
      fondo.remove(); document.removeEventListener('keydown', tecla);
      if (previo && previo.focus) previo.focus();
      if (alCerrar) alCerrar();
    }
    function tecla(e) {
      if (e.key !== 'Escape') return;
      const todos = document.querySelectorAll('.vent__fondo');
      if (todos[todos.length - 1] === fondo) { e.stopImmediatePropagation(); cerrar(); }
    }
    d.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = d.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select,textarea'); if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    x.addEventListener('click', cerrar); fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrar(); });
    document.addEventListener('keydown', tecla);
    setTimeout(() => { const f = d.querySelector('input,select,textarea,button:not(.vent__x)'); (f || x).focus(); }, 30);
    return { cerrar, cuerpo: cu, d };
  }
  const confirmar = (C, titulo, texto, etiqueta, peligro) => new Promise((ok) => {
    let res = false;
    const si = boton(C, etiqueta || 'Confirmar', peligro ? 'btn btn--p btn--mal' : 'btn btn--p', () => { res = true; v.cerrar(); });
    const no = boton(C, 'Cancelar', 'btn', () => v.cerrar());
    const v = ventana(C, titulo, [C.h('p', null, texto)], [no, si], false, () => ok(res));
  });

  /* ---------- servidor: contraseña de nuevo cuando el servidor pide acceso sensible ---------- */
  let clavePendiente = null;
  function pedirClave(C) {
    if (clavePendiente) return clavePendiente;
    clavePendiente = new Promise((ok, ko) => {
      const i = entrada(C, 'password', '', { autocomplete: 'current-password', 'aria-label': 'Contraseña del panel' });
      const err = C.h('p', 'err'); err.setAttribute('role', 'alert');
      let listo = false;
      const form = C.h('form'); form.noValidate = true;
      form.append(C.h('p', 'nota', 'Esta zona tiene datos sensibles (personal, permisos y accesos). Escribe de nuevo la contraseña del panel. Después de unos minutos sin usarla se vuelve a pedir.'), campo(C, 'Contraseña', i), err);
      const conf = C.h('button', 'btn btn--p', 'Confirmar'); conf.type = 'submit';
      const cancel = boton(C, 'Cancelar', 'btn', () => v.cerrar());
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); if (!i.value) { err.textContent = 'Escribe la contraseña.'; return; }
        conf.disabled = true; err.textContent = '';
        try {
          const r = await C.llamar('confirmarSensible', [i.value]);
          if (r && r.ok === false) throw new Error('La contraseña no fue aceptada.');
          listo = true; v.cerrar(); ok(true);
        } catch (x) { err.textContent = String(x && x.message || x); i.value = ''; i.focus(); } finally { conf.disabled = false; }
      });
      const v = ventana(C, 'Confirma tu acceso', [form], [cancel, (() => { conf.addEventListener('click', () => form.requestSubmit()); conf.type = 'button'; return conf; })()], false, () => { clavePendiente = null; if (!listo) ko(new Error('Acceso cancelado.')); });
    });
    clavePendiente.catch(() => {}).then(() => { clavePendiente = null; });
    return clavePendiente;
  }
  const L = (C, fn, args) => C.llamar(fn, args || []).catch((e) => {
    if (!/SENSIBLE_REQUERIDO/.test(String(e && e.message)) || fn === 'confirmarSensible') throw e;
    return pedirClave(C).then(() => C.llamar(fn, args || []));
  });
  const falla = (C, e) => C.toast(String(e && e.message || e));

  async function copiar(C, texto, msg) {
    try { await navigator.clipboard.writeText(texto); C.toast(msg || 'Copiado.'); }
    catch (e) { window.prompt('Copia este enlace:', texto); }
  }
  function qrEn(caja, texto, lado) {
    const pintar = () => { caja.replaceChildren(); try { new window.QRCode(caja, { text: texto, width: lado, height: lado, correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { caja.textContent = 'No se pudo dibujar el QR.'; } };
    if (window.QRCode) { pintar(); return; }
    caja.textContent = 'Preparando QR…';
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    s.onload = pintar; s.onerror = () => { caja.textContent = 'No se pudo cargar el QR. Usa el enlace.'; };
    document.head.appendChild(s);
  }

  /* ---------- datos del personal (se muestra lo último al instante y se actualiza) ---------- */
  let PERS = null;
  const cargarPers = (C) => L(C, 'personalListar', []).then((r) => { PERS = r; return r; });
  const GRUPOS = [['', 'Todos'], ['mozo', 'Salón'], ['cajero', 'Tienda'], ['repartidor', 'Reparto'], ['cocina', 'Cocina'], ['admin', 'Administración']];
  const AYUDA = { mozo: 'Mozos del salón', cajero: 'Venta en mostrador', repartidor: 'Delivery', cocina: 'Pantalla de cocina', admin: 'Entra al panel con contraseña' };
  const grupoDe = (rol) => rol === 'local' ? 'admin' : rol;
  const nomRol = (id) => { const r = PERS && PERS.roles.filter((x) => x.id === id)[0]; return r ? r.nombre : id; };
  const nomArea = (a) => { const x = (PERS.areas || []).filter((y) => y.id === a)[0]; return x ? x.nombre : a; };
  const DIAS_UI = [[1, 'L'], [2, 'M'], [3, 'X'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']];
  function estadoAcceso(p) {
    if (p.rol === 'admin') return p.vinculado ? ['Entra con contraseña · conserva un equipo antiguo vinculado', ''] : ['Entra al panel con la contraseña', 'ok'];
    if (p.vinculado) return ['Vinculado: ' + p.equipo, 'ok'];
    if (p.link) return ['Falta que abra su enlace', ''];
    return ['Sin enlace', ''];
  }

  /* ============================== PERSONAL ============================== */
  V.personal = (zona, cab, C) => {
    const token = C.token();
    let grupo = '';
    const barra = C.h('div', 'filtros'), caja = C.h('div'), extra = C.h('div');
    zona.append(barra, caja, extra);
    const vigente = () => C.vigente(token);

    function pintarBarra() {
      barra.replaceChildren();
      if (!PERS) return;
      const ops = GRUPOS.map(([k, t]) => [k, t + ' ' + PERS.personas.filter((p) => p.activo && (!k || grupoDe(p.rol) === k)).length]);
      barra.appendChild(segmentos(C, ops, grupo, (k) => { grupo = k; pintar(); }, 'Categorías'));
      barra.appendChild(boton(C, 'Agregar persona', 'btn btn--p', () => elegirCategoria()));
      barra.appendChild(boton(C, 'Sueldos y remuneraciones', 'btn', async () => C.ir('equipo', false, 'remuneraciones')));
    }
    function accion(txt, titulo, fn, cls) { const b = boton(C, txt, 'btn btn--chico' + (cls ? ' ' + cls : ''), fn); b.title = titulo; b.setAttribute('aria-label', titulo); return b; }

    function pintar() {
      if (!PERS) return;
      pintarBarra();
      caja.replaceChildren();
      const lista = PERS.personas.filter((p) => p.activo && (!grupo || grupoDe(p.rol) === grupo));
      const orden = GRUPOS.map((g) => g[0]);
      lista.sort((a, b) => orden.indexOf(grupoDe(a.rol)) - orden.indexOf(grupoDe(b.rol)) || a.nombre.localeCompare(b.nombre));
      if (!lista.length) caja.appendChild(vacio(C, grupo ? 'Nadie en ' + GRUPOS.filter((g) => g[0] === grupo)[0][1] + ' todavía. Usa «Agregar persona».' : 'Todavía no hay personal. Usa «Agregar persona».'));
      const t = tabla(C, ['Persona', 'Acceso', 'Detalle', '']);
      lista.forEach((p) => {
        const est = estadoAcceso(p), d = [];
        if (p.rol === 'cocina') d.push(p.areas.length ? 'Áreas: ' + p.areas.map(nomArea).join(' · ') : 'Ve todas las áreas');
        if (p.rol === 'repartidor' && (p.vehiculo || p.promedio)) d.push((p.vehiculo || '') + (p.promedio ? ' · ' + p.promedio + ' de 5' : ''));
        if (p.rol === 'mozo' && !p.trabajaHoy) d.push('Hoy no le toca');
        if (p.telefono) d.push('Tel. ' + p.telefono);
        const c0 = C.h('div'); c0.appendChild(C.h('b', null, p.nombre + (p.apodo ? ' “' + p.apodo + '”' : '')));
        c0.appendChild(C.h('small', 'bloque', nomRol(p.rol)));
        const c1 = C.h('div'); c1.appendChild(chip(C, est[0], est[1]));
        const acc = C.h('div', 'chips');
        acc.appendChild(accion('Editar', 'Editar a ' + p.nombre, async () => editar(p)));
        if (p.rol !== 'admin') {
          if (p.link && !p.vinculado) acc.appendChild(accion('Enlace y QR', 'Enlace y QR de ' + p.nombre, async () => acceso(p, true)));
          acc.appendChild(accion(p.vinculado ? 'Desvincular' : 'Acceso', p.vinculado ? 'Desvincular o crear enlace nuevo' : 'Crear enlace nuevo o revocar', async () => acceso(p, false)));
        } else if (p.vinculado || p.link) acc.appendChild(accion('Quitar equipo antiguo', 'Quitar el equipo antiguo', async () => acceso(p, false)));
        acc.appendChild(accion('Eliminar', 'Eliminar a ' + p.nombre, async () => eliminar(p), 'btn--mal'));
        t.bd.appendChild(fila(C, [c0, c1, d.join(' · '), acc]));
      });
      if (lista.length) caja.appendChild(t.w);
      pintarExtra();
    }

    function pintarExtra() {
      extra.replaceChildren();
      if (!grupo || grupo === 'admin') {
        const hay = PERS.personas.some((p) => p.activo && p.rol === 'local');
        const c = tarj(C, 'Computadora del local'), res = C.h('div', 'nota');
        c.appendChild(aviso(C, 'La computadora de caja abre el panel del local con su propio enlace (no usa la contraseña del panel de administración ni ve los totales de caja). Vincúlala una sola vez desde esa computadora.'));
        c.appendChild(boton(C, hay ? 'Crear enlace nuevo de la computadora del local' : 'Crear enlace de la computadora del local', 'btn', async () => {
          if (hay && !(await confirmar(C, 'Enlace nuevo', '¿Crear un enlace NUEVO para la computadora del local? El equipo vinculado ahora dejará de funcionar.', 'Crear enlace nuevo', true))) return;
          res.textContent = 'Creando…';
          try {
            const r = await L(C, 'enlaceLocal', [true]);
            enlaceLocal(res, r);
            cargarPers(C).then(() => { if (vigente()) pintarBarra(); }).catch(() => {});
          } catch (e) {
            const m = String(e && e.message || e);
            res.textContent = /not found|no se encontr|enlaceLocal/i.test(m) ? 'Esta función todavía no está instalada en el servidor. Vuelve a intentarlo después de la próxima publicación.' : m;
          }
        }));
        c.appendChild(res); extra.appendChild(c);
      }
      const elim = PERS.personas.filter((p) => !p.activo && (!grupo || grupoDe(p.rol) === grupo));
      if (elim.length) {
        const d = C.h('details'); d.appendChild(C.h('summary', null, 'Eliminados (' + elim.length + ')'));
        const t = tabla(C, ['Persona', '']);
        elim.forEach((p) => t.bd.appendChild(fila(C, [p.nombre + ' · ' + nomRol(p.rol), boton(C, 'Restaurar', 'btn btn--chico', async () => {
          try { PERS = await L(C, 'personalRestaurar', [p.id]); pintar(); C.toast(p.nombre + ' volvió a la lista con un enlace nuevo'); } catch (e) { falla(C, e); }
        })])));
        d.appendChild(t.w); extra.appendChild(d);
      }
    }
    function enlaceLocal(w, r) {
      w.replaceChildren();
      const link = r && (r.link || r.url || r.enlace) || '';
      if (!link) { w.textContent = (r && (r.mensaje || r.error)) || 'Listo.'; return; }
      const qr = C.h('div'); qr.style.cssText = 'display:flex;justify-content:center;margin:8px 0';
      const l = C.h('div', null, link); l.style.cssText = 'word-break:break-all;margin:6px 0';
      w.append(l, boton(C, 'Copiar enlace', 'btn btn--chico', () => copiar(C, link, 'Enlace de la computadora copiado')), qr,
        C.h('p', 'nota', 'Ábrelo en la computadora del local y toca «Vincular». Funciona en un solo equipo.'));
      qrEn(qr, link, 150);
    }
    async function eliminar(p) {
      if (!(await confirmar(C, 'Eliminar a ' + p.nombre, 'Sale de la lista y su equipo deja de funcionar al instante. Su historial (pedidos, cobros, turnos) se conserva y puedes restaurarla desde «Eliminados».', 'Eliminar', true))) return;
      try { PERS = await L(C, 'personalEliminar', [p.id]); pintar(); C.toast(p.nombre + ' eliminada de la lista'); } catch (e) { falla(C, e); }
    }

    /* categoría → ficha */
    function elegirCategoria() {
      const g = C.h('div', 'rejilla rejilla--2');
      const v = ventana(C, 'Agregar persona', [C.h('p', 'nota', '¿En qué área trabaja?'), g], [boton(C, 'Cancelar', 'btn', () => v.cerrar())]);
      GRUPOS.slice(1).forEach(([k, t]) => {
        const b = C.h('button', 'tarj'); b.type = 'button'; b.append(C.h('b', null, t), C.h('small', 'bloque', AYUDA[k] || ''));
        b.style.textAlign = 'left'; b.addEventListener('click', () => { v.cerrar(); editar(null, k); }); g.appendChild(b);
      });
    }

    /* ficha: nombre, apodo, teléfono, categoría, áreas, mesas, vehículo y permisos */
    function editar(p0, rolInicial) {
      const nueva = !p0, rol0 = rolInicial || 'mozo';
      const S = nueva ? { id: '', nombre: '', apodo: '', telefono: '', rol: rol0, areas: [], mesas: '', vehiculo: '', permisos: Object.assign({}, PERS.defectos[rol0]), toco: false }
        : { id: p0.id, nombre: p0.nombre, apodo: p0.apodo, telefono: p0.telefono, rol: p0.rol, areas: p0.areas.slice(), mesas: p0.mesas, vehiculo: p0.vehiculo, permisos: Object.assign({}, p0.permisos), toco: false };
      let permAbierto = false, ventanaAct = null;
      function inp(clave, tipo, ph) {
        const i = entrada(C, tipo || 'text', S[clave] == null ? '' : S[clave], ph ? { placeholder: ph } : {});
        i.addEventListener('input', () => { S[clave] = i.value; });
        return i;
      }
      function render() {
        const cuerpo = C.h('div');
        const roles = PERS.roles.filter((r) => r.id !== 'local' || S.rol === 'local');
        const sel = C.h('select'); roles.forEach((r) => { const o = C.h('option', null, r.nombre); o.value = r.id; o.selected = r.id === S.rol; sel.appendChild(o); });
        sel.addEventListener('change', () => { S.rol = sel.value; S.permisos = Object.assign({}, PERS.defectos[S.rol]); S.toco = false; abrir(); });
        const nom = inp('nombre');
        nom.maxLength = 30;
        const g1 = C.h('div', 'campos2'); g1.append(campo(C, 'Nombre (como sale en la comanda)', nom), campo(C, 'Apodo (opcional)', inp('apodo')));
        const g2 = C.h('div', 'campos2'); g2.append(campo(C, 'Teléfono (celular)', inp('telefono', 'tel', 'Ej.: 987654321')), campo(C, 'Categoría', sel));
        cuerpo.append(g1, g2);
        if (S.rol === 'admin') cuerpo.appendChild(aviso(C, 'Administración entra al panel con la contraseña. No recibe enlace de equipo.'));
        if (S.rol === 'cocina') {
          const w = C.h('div'); w.appendChild(C.h('b', null, 'Áreas de cocina'));
          (PERS.areas || []).forEach((a) => {
            const l = C.h('label', 'chk'), c = entrada(C, 'checkbox'); c.checked = S.areas.indexOf(a.id) >= 0;
            c.addEventListener('change', () => { const k = S.areas.indexOf(a.id); if (c.checked && k === -1) S.areas.push(a.id); if (!c.checked && k !== -1) S.areas.splice(k, 1); });
            l.append(c, C.h('span', null, a.nombre)); w.appendChild(l);
          });
          w.appendChild(aviso(C, 'Sin marcar ninguna = ve todas. Las áreas se crean y renombran en Ajustes de cocina.'));
          cuerpo.appendChild(w);
        }
        if (S.rol === 'mozo') cuerpo.appendChild(campo(C, 'Mesas asignadas (opcional)', inp('mesas', 'text', 'Ej.: 1-6, 9')));
        if (S.rol === 'repartidor') cuerpo.appendChild(campo(C, 'Vehículo (opcional)', inp('vehiculo', 'text', 'Moto, bici…')));
        const distintos = PERS.permisosDef.filter((d) => S.permisos[d.k] !== PERS.defectos[S.rol][d.k]).length;
        const det = C.h('details'); det.appendChild(C.h('summary', null, 'Permisos' + (distintos ? ' (' + distintos + ' distintos a lo normal)' : ' (los normales de su categoría)')));
        PERS.permisosDef.forEach((d) => {
          const l = C.h('label', 'chk');
          if (d.tipo === 'num') {
            const n = entrada(C, 'number', S.permisos[d.k], { min: '0', max: '100' }); n.style.cssText = 'width:80px;height:36px';
            n.addEventListener('input', () => { S.permisos[d.k] = Number(n.value) || 0; S.toco = true; });
            l.append(C.h('span', null, d.n), n);
          } else {
            const c = entrada(C, 'checkbox'); c.checked = !!S.permisos[d.k];
            c.addEventListener('change', () => { S.permisos[d.k] = c.checked; S.toco = true; });
            l.append(c, C.h('span', null, d.n));
          }
          det.appendChild(l);
        });
        det.appendChild(aviso(C, 'Al cambiar la categoría se cargan los permisos normales de esa categoría.'));
        if (permAbierto) det.open = true;
        det.addEventListener('toggle', () => { permAbierto = det.open; });
        cuerpo.appendChild(det);
        const pie = [];
        if (!nueva) pie.push(boton(C, 'Eliminar', 'btn btn--mal', async () => { ventanaAct.cerrar(); await eliminar(p0); }));
        if (!nueva && p0.personalizado) pie.push(boton(C, 'Permisos normales', 'btn', async () => {
          try {
            PERS = await L(C, 'personalGuardar', [{ id: p0.id, nombre: p0.nombre, restablecerPermisos: true }]);
            p0 = PERS.personas.filter((x) => x.id === p0.id)[0] || p0; S.permisos = Object.assign({}, p0.permisos); S.toco = false;
            pintar(); abrir(); C.toast('Permisos restablecidos');
          } catch (e) { falla(C, e); }
        }));
        pie.push(boton(C, 'Cancelar', 'btn', async () => ventanaAct.cerrar()));
        pie.push(boton(C, nueva ? 'Agregar' : 'Guardar', 'btn btn--p', async () => {
          if (!String(S.nombre || '').trim()) { C.toast('Escribe el nombre.'); nom.focus(); return; }
          const o = { id: S.id, nombre: S.nombre, apodo: S.apodo, telefono: S.telefono, rol: S.rol, areas: S.areas };
          if (S.rol === 'mozo') o.mesas = S.mesas;
          if (S.rol === 'repartidor') o.vehiculo = S.vehiculo;
          if (S.toco) o.permisos = S.permisos;
          try {
            PERS = await L(C, 'personalGuardar', [o]); grupo = grupoDe(S.rol); pintar();
            const nuevo = nueva ? PERS.personas.filter((x) => x.activo && x.nombre.toLowerCase() === String(S.nombre).trim().toLowerCase())[0] : null;
            ventanaAct.cerrar();
            if (nuevo && nuevo.link) { acceso(nuevo, true); C.toast('Agregado: envíale su enlace o muéstrale el QR'); }
            else C.toast(nueva ? 'Agregado' : 'Guardado');
          } catch (e) { falla(C, e); }
        }));
        return { cuerpo, pie };
      }
      function abrir() {
        const r = render(), prev = ventanaAct;
        ventanaAct = ventana(C, nueva ? 'Agregar persona' : 'Editar a ' + p0.nombre, [r.cuerpo], r.pie, true);
        if (prev) prev.cerrar();
      }
      abrir();
    }

    /* acceso: enlace, QR, WhatsApp, enlace nuevo y revocar */
    function acceso(q, conQr) {
      let vent = null;
      function render() {
        const w = C.h('div');
        if (q.rol === 'admin') w.appendChild(C.h('p', null, 'Administración entra al panel con la contraseña: no necesita enlace.'));
        if (q.vinculado) w.appendChild(C.h('p', null, 'Vinculado: ' + q.equipo + ' · desde ' + fechaHm(q.desde) + ' · último uso ' + fechaHm(q.ultimo)));
        else if (q.link) w.appendChild(C.h('p', null, 'Falta que abra su enlace en su celular y toque «Vincular». Funciona en un solo equipo.'));
        else if (q.rol !== 'admin') w.appendChild(C.h('p', null, 'Sin enlace (acceso revocado).'));
        if (q.link && !q.vinculado) {
          const l = C.h('div', null, q.link); l.style.cssText = 'word-break:break-all;margin:6px 0'; w.appendChild(l);
          const b = C.h('div', 'chips');
          b.appendChild(boton(C, 'Copiar enlace', 'btn', () => copiar(C, q.link, 'Enlace copiado: envíalo solo a ' + q.nombre)));
          const wa = telWa(q.telefono);
          if (wa) {
            const a = C.h('a', 'btn', 'Enviar por WhatsApp'); a.target = '_blank'; a.rel = 'noopener';
            a.href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Hola ' + (q.apodo || q.nombre.split(' ')[0]) + ', este es tu enlace personal de Pasta Gallo. Ábrelo en tu celular y toca "Vincular": ' + q.link);
            b.appendChild(a);
          }
          b.appendChild(boton(C, conQr ? 'Ocultar QR' : 'Mostrar QR', 'btn', async () => { conQr = !conQr; redibujar(); }));
          w.appendChild(b);
          if (conQr) { const qr = C.h('div'); qr.style.cssText = 'display:flex;justify-content:center;margin:12px auto'; w.appendChild(qr); qrEn(qr, q.link, 200); }
        }
        const cambios = C.h('div', 'chips');
        if (q.rol !== 'admin') cambios.appendChild(boton(C, q.vinculado ? 'Desvincular y crear enlace nuevo' : 'Crear enlace nuevo', 'btn', async () => {
          if (!(await confirmar(C, 'Enlace nuevo', q.vinculado ? '¿Desvincular el equipo de ' + q.nombre + ' (' + q.equipo + ')? Deja de funcionar al instante y se crea un enlace NUEVO.' : '¿Crear un enlace nuevo para ' + q.nombre + '? El actual dejará de servir.', 'Crear enlace nuevo', true))) return;
          try { refrescar(await L(C, 'personalEnlace', [q.id, 'nuevo'])); conQr = true; redibujar(); C.toast('Enlace nuevo generado'); } catch (e) { falla(C, e); }
        }));
        if (q.link || q.vinculado) cambios.appendChild(boton(C, 'Revocar acceso', 'btn btn--mal', async () => {
          if (!(await confirmar(C, 'Revocar acceso', '¿Revocar el acceso de ' + q.nombre + '? Su equipo deja de funcionar y no queda ningún enlace hasta que generes uno nuevo.', 'Revocar', true))) return;
          try { refrescar(await L(C, 'personalEnlace', [q.id, 'revocar'])); redibujar(); C.toast('Acceso revocado'); } catch (e) { falla(C, e); }
        }));
        if (cambios.childNodes.length) { const bl = tarj(C, 'Cambiar el acceso'); bl.appendChild(cambios); bl.style.marginTop = '14px'; w.appendChild(bl); }
        return w;
      }
      function refrescar(r) { PERS = r; q = r.personas.filter((x) => x.id === q.id)[0] || q; pintar(); }
      function redibujar() { vent.cuerpo.replaceChildren(render()); }
      vent = ventana(C, 'Acceso de ' + q.nombre, [render()], [boton(C, 'Listo', 'btn btn--p', async () => vent.cerrar())]);
    }

    /* primera carga: lo último guardado al instante, luego lo fresco */
    if (PERS) pintar(); else esperar(C, caja);
    cargarPers(C).then(() => { if (vigente()) pintar(); }).catch((e) => { if (vigente() && !PERS) errorEn(C, caja, e, () => V.personal(zona.replaceChildren() || zona, cab, C)); else if (vigente()) falla(C, e); });
  };

  /* ============================== TURNOS ============================== */
  V.turnos = (zona, cab, C) => {
    const token = C.token(), vigente = () => C.vigente(token);
    let per = 'hoy', datos, ultimaCarga;
    const guardando = new Set(), botonesPersona = new Map();
    const barra = C.h('div', 'filtros'), caja = C.h('div');
    zona.append(barra, caja);
    function pintarBarra() {
      barra.replaceChildren(segmentos(C, [['hoy', 'Hoy'], ['7', '7 días'], ['mes', 'Este mes']], per, (k) => { per = k; pintarBarra(); cargar(); }, 'Periodo'),
        boton(C, 'Turno manual', 'btn', async () => { if (PERS) editarTurno(null); }));
    }
    function registrarBotones(id, grupo) {
      const botones = botonesPersona.get(id) || [];
      botones.push(...grupo);
      botonesPersona.set(id, botones);
      botones.forEach((b) => { b.disabled = guardando.has(id); });
    }
    async function guardarPersona(id, fn) {
      if (guardando.has(id)) return;
      guardando.add(id);
      (botonesPersona.get(id) || []).forEach((b) => { b.disabled = true; });
      try { await fn(); } catch (e) { falla(C, e); }
      finally {
        guardando.delete(id);
        (botonesPersona.get(id) || []).forEach((b) => { b.disabled = false; });
      }
    }
    function actualizarPersona(id, resultado) {
      const persona = resultado.find((p) => p.id === id);
      const actual = PERS.personas.find((p) => p.id === id);
      if (persona && actual) {
        const { dias, trabajaHoy, hoyForzado } = persona;
        Object.assign(actual, { dias, trabajaHoy, hoyForzado });
      }
      if (vigente() && datos) pintar(datos);
    }
    function pintarDias() {
      const c = tarj(C, 'Días de trabajo del salón');
      c.appendChild(aviso(C, 'Cada mozo solo puede usar su panel en sus días (o si marcas «Hoy sí viene»). Toca un día para cambiarlo: se guarda solo.'));
      const mozos = PERS.personas.filter((p) => p.activo && p.rol === 'mozo');
      if (!mozos.length) c.appendChild(vacio(C, 'No hay mozos en la lista.'));
      mozos.forEach((p) => {
        const sel = (p.dias && p.dias.length ? p.dias : [0, 1, 2, 3, 4, 5, 6]).slice();
        const f = C.h('div', 'fila-est'); f.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid var(--linea)';
        const nombre = C.h('div'); nombre.append(C.h('b', null, p.nombre), C.h('small', 'bloque', p.trabajaHoy ? 'Hoy trabaja' : 'Hoy no trabaja'));
        const dias = C.h('div', 'seg seg--multi'); dias.setAttribute('role', 'group'); dias.setAttribute('aria-label', 'Días de ' + p.nombre);
        DIAS_UI.forEach(([n, t]) => {
          const b = C.h('button', sel.indexOf(n) >= 0 ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', sel.indexOf(n) >= 0 ? 'true' : 'false');
          b.addEventListener('click', () => guardarPersona(p.id, async () => {
            const actual = PERS.personas.find((x) => x.id === p.id);
            const guardados = actual.dias && actual.dias.length ? actual.dias : [0, 1, 2, 3, 4, 5, 6];
            const nuevo = guardados.includes(n) ? guardados.filter((x) => x !== n) : guardados.concat(n);
            if (!nuevo.length) { C.toast('Debe trabajar al menos un día.'); return; }
            const r = await L(C, 'personalGuardar', [{ id: actual.id, nombre: actual.nombre, dias: nuevo.length === 7 ? [] : nuevo }]);
            actualizarPersona(p.id, r.personas);
            C.toast('Días de ' + p.nombre + ' guardados');
          }));
          dias.appendChild(b);
        });
        const hoy = segmentos(C, [['', 'Según sus días'], ['si', 'Hoy sí'], ['no', 'Hoy no']], p.hoyForzado || '', (k) => guardarPersona(p.id, async () => {
          actualizarPersona(p.id, await L(C, 'turnoHoyMozo', [p.id, k]));
          C.toast('Turno de hoy de ' + p.nombre + ' actualizado');
        }), 'Hoy ' + p.nombre);
        f.append(nombre, dias, hoy); c.appendChild(f);
        registrarBotones(p.id, f.querySelectorAll('button'));
      });
      return c;
    }
    function pintar(d) {
      datos = d;
      botonesPersona.clear();
      caja.replaceChildren(pintarDias());
      const ahora = tarj(C, 'Entradas y salidas');
      ahora.appendChild(aviso(C, 'Marca la entrada y la salida de cada persona. Las horas alimentan «ventas por hora trabajada» en Rendimiento.'));
      const g = C.h('div', 'rejilla');
      PERS.personas.filter((p) => p.activo).forEach((p) => {
        const ent = d.abiertos[p.id], c = C.h('div', 'tarj');
        c.append(C.h('b', null, p.nombre), C.h('small', 'bloque', nomRol(p.rol) + ' · ' + (ent ? 'En turno desde ' + hm(ent) : 'Fuera de turno')));
        const marcar = boton(C, ent ? 'Marcar salida' : 'Marcar entrada', ent ? 'btn btn--chico' : 'btn btn--p btn--chico', () => guardarPersona(p.id, async () => {
          const abierto = datos.abiertos[p.id];
          await L(C, 'personalTurnoMarcar', [p.id, abierto ? 'salida' : 'entrada']);
          C.toast(abierto ? 'Salida marcada' : 'Entrada marcada');
          if (vigente()) await cargar();
        }));
        c.appendChild(marcar); registrarBotones(p.id, [marcar]);
        g.appendChild(c);
      });
      ahora.appendChild(g); caja.appendChild(ahora);
      const r = tabla(C, ['Persona', 'Rol', 'Turnos', 'Horas']);
      if (!d.resumen.length) r.bd.appendChild(filaVacia(C, 4, 'Sin turnos en este periodo.'));
      d.resumen.forEach((x) => r.bd.appendChild(fila(C, [x.nombre, nomRol(x.rol), x.turnos, horasTxt(x.minutos)])));
      caja.append(C.h('h2', 'sec-t', 'Horas por persona'), r.w);
      const t = tabla(C, ['Día', 'Persona', 'Entrada', 'Salida', 'Horas', 'Nota', '']);
      if (!d.turnos.length) t.bd.appendChild(filaVacia(C, 7, 'Sin turnos en este periodo.'));
      d.turnos.forEach((x) => t.bd.appendChild(fila(C, [x.dia, x.nombre, hm(x.entrada), x.abierto ? 'en turno' : hm(x.salida), horasTxt(x.minutos), x.nota,
        boton(C, 'Corregir', 'btn btn--chico', async () => editarTurno(x))])));
      caja.append(C.h('h2', 'sec-t', 'Detalle de turnos'), t.w);
    }
    function cargar() {
      const [d, h] = rangoDe(per, hoyCal());
      const peticion = Promise.all([PERS ? PERS : cargarPers(C), L(C, 'personalTurnosListar', [d, h])])
        .then(([, r]) => { if (peticion === ultimaCarga && vigente()) pintar(r); })
        .catch((e) => { if (peticion === ultimaCarga && vigente()) errorEn(C, caja, e, cargar); });
      ultimaCarga = peticion;
      return peticion.then(() => ultimaCarga === peticion ? undefined : ultimaCarga);
    }
    function editarTurno(x) {
      const selP = C.h('select');
      if (!x) PERS.personas.filter((p) => p.activo).forEach((p) => { const o = C.h('option', null, p.nombre); o.value = p.id; selP.appendChild(o); });
      const en = entrada(C, 'datetime-local', x ? dtLocal(x.entrada) : ''), sa = entrada(C, 'datetime-local', x && x.salida ? dtLocal(x.salida) : '');
      const no = entrada(C, 'text', x ? x.nota : '', { placeholder: 'Nota (opcional)' });
      const nodos = [];
      if (!x) nodos.push(campo(C, 'Persona', selP));
      const g = C.h('div', 'campos2'); g.append(campo(C, 'Entrada', en), campo(C, 'Salida', sa, 'Vacío = sigue en turno'));
      nodos.push(g, campo(C, 'Nota', no));
      const pie = [];
      if (x) pie.push(boton(C, 'Eliminar turno', 'btn btn--mal', async () => {
        if (!(await confirmar(C, 'Eliminar turno', '¿Eliminar este turno de ' + x.nombre + '?', 'Eliminar', true))) return;
        try { await L(C, 'personalTurnoEliminar', [x.id]); v.cerrar(); C.toast('Turno eliminado'); cargar(); } catch (e) { falla(C, e); }
      }));
      pie.push(boton(C, 'Cancelar', 'btn', async () => v.cerrar()));
      pie.push(boton(C, 'Guardar', 'btn btn--p', async () => {
        try { await L(C, 'personalTurnoGuardar', [{ id: x ? x.id : '', personaId: x ? '' : selP.value, entrada: en.value, salida: sa.value, nota: no.value }]); v.cerrar(); C.toast('Turno guardado'); cargar(); } catch (e) { falla(C, e); }
      }));
      const v = ventana(C, x ? 'Corregir turno de ' + x.nombre : 'Turno manual', nodos, pie);
    }
    pintarBarra();
    esperar(C, caja);
    cargar();
  };

  /* ============================== RENDIMIENTO ============================== */
  V.rend = (zona, cab, C) => {
    const token = C.token(), vigente = () => C.vigente(token);
    let per = 'hoy';
    const barra = C.h('div', 'filtros'), caja = C.h('div');
    zona.append(barra, caja);
    const pintarBarra = () => barra.replaceChildren(segmentos(C, [['hoy', 'Hoy'], ['7', '7 días'], ['mes', 'Este mes'], ['30', '30 días']], per, (k) => { per = k; pintarBarra(); cargar(); }, 'Periodo'));
    function pintar(d, rep) {
      caja.replaceChildren();
      const T = d.totales, k = C.h('div', 'kpis');
      k.append(kpi(C, 'Ventas', C.soles(T.ventas)), kpi(C, 'Pedidos', T.pedidos), kpi(C, 'Anulaciones', T.anulaciones), kpi(C, 'Propinas', C.soles(T.propinas)),
        kpi(C, 'Horas trabajadas', T.horas ? T.horas + ' h' : '—'), kpi(C, 'Ventas por hora', T.ventasPorHora ? C.soles(T.ventasPorHora) : '—'),
        kpi(C, 'Costo de personal', T.costo ? C.soles(T.costo) + (T.costoPct ? ' (' + T.costoPct + '%)' : '') : '—'));
      caja.appendChild(k);
      const t = tabla(C, ['Persona', 'Rol', 'Pedidos / entregas', 'Ventas', 'Ticket', 'Anulaciones', 'Propinas', 'Horas', 'Ventas por hora', 'Costo']);
      if (!d.personas.length) t.bd.appendChild(filaVacia(C, 10, 'Sin datos en este periodo.'));
      d.personas.forEach((p) => {
        const rp = p.rol === 'repartidor';
        t.bd.appendChild(fila(C, [p.nombre + (p.activo ? '' : ' (inactivo)'), nomRol(p.rol), rp ? p.entregas + ' entregas' + (p.calificacion ? ' · ' + p.calificacion + ' de 5' : '') : p.pedidos,
          rp ? '—' : C.soles(p.ventas), p.ticket ? C.soles(p.ticket) : '—', p.anulaciones, p.propinas ? C.soles(p.propinas) : '—', p.horas ? p.horas + ' h' : '—',
          p.ventasPorHora ? C.soles(p.ventasPorHora) : '—', p.costo ? C.soles(p.costo) : '—']));
      });
      caja.appendChild(t.w);
      caja.append(C.h('h2', 'sec-t', 'Cobros y propinas del salón'), aviso(C, 'Toca a una persona para ver el detalle de sus ventas y métodos de pago.'));
      pintarCobros(rep);
    }
    const cobrosCaja = C.h('div');
    function pintarCobros(r) {
      cobrosCaja.replaceChildren();
      if (!r) { esperar(C, cobrosCaja); caja.appendChild(cobrosCaja); return; }
      if (!r.mozos.length) cobrosCaja.appendChild(vacio(C, 'Sin cobros registrados todavía.'));
      const g = C.h('div', 'rejilla');
      r.mozos.forEach((m) => {
        const b = C.h('button', 'tarj'); b.type = 'button'; b.style.textAlign = 'left'; b.title = 'Ver el detalle de sus ventas';
        b.append(C.h('b', null, m.nombre), C.h('div', null, m.mesas + ' mesas · vendió ' + C.soles(m.ventas) + (m.propinaTotal ? ' · propinas ' + C.soles(m.propinaTotal) : '')));
        Object.keys(m.porMetodo).forEach((k) => b.appendChild(C.h('small', 'bloque', k + ': ' + C.soles(m.porMetodo[k]) + (m.propinas[k] ? ' · propina ' + C.soles(m.propinas[k]) : ''))));
        Object.keys(m.propinas).forEach((k) => { if (m.porMetodo[k] == null) b.appendChild(C.h('small', 'bloque', k + ': propina ' + C.soles(m.propinas[k]))); });
        b.addEventListener('click', () => detalle(m, r.cobros.filter((c) => c.mozo === m.nombre)));
        g.appendChild(b);
      });
      cobrosCaja.appendChild(g);
      cobrosCaja.appendChild(C.h('h2', 'sec-t', 'Detalle de cobros'));
      const t = tabla(C, ['Fecha', 'Mesa', 'Mozo', 'Método', 'Monto', 'Propina', '']);
      if (!r.cobros.length) t.bd.appendChild(filaVacia(C, 7, 'Sin cobros en este periodo.'));
      r.cobros.forEach((c) => {
        const m = C.h('div'); m.appendChild(C.h('span', null, c.metodo));
        if (/Antes /.test(c.notas || '')) m.appendChild(C.h('small', 'bloque', (c.notas.match(/Antes [^·]*$/) || [''])[0]));
        t.bd.appendChild(fila(C, [c.fecha, c.mesa, c.mozo, m, C.soles(c.monto), c.propina ? C.soles(c.propina) : '—', boton(C, 'Cambiar método', 'btn btn--chico', async () => cambiarMetodo(c, r.metodos || []))]));
      });
      cobrosCaja.appendChild(t.w); caja.appendChild(cobrosCaja);
    }
    function detalle(m, cobros) {
      const k = C.h('div', 'kpis'); k.append(kpi(C, 'Vendido', C.soles(m.ventas)), kpi(C, 'Mesas', m.mesas), kpi(C, 'Propinas', C.soles(m.propinaTotal || 0)));
      Object.keys(m.porMetodo).forEach((x) => k.appendChild(kpi(C, x, C.soles(m.porMetodo[x]))));
      const t = tabla(C, ['Fecha', 'Mesa', 'Método', 'Monto', 'Propina']);
      if (!cobros.length) t.bd.appendChild(filaVacia(C, 5, 'Sin cobros en este periodo.'));
      cobros.forEach((c) => t.bd.appendChild(fila(C, [c.fecha, c.mesa, c.metodo, C.soles(c.monto), c.propina ? C.soles(c.propina) : '—'])));
      const v = ventana(C, m.nombre, [k, t.w], [boton(C, 'Cerrar', 'btn', async () => v.cerrar())], true);
    }
    function cambiarMetodo(c, metodos) {
      const g = C.h('div', 'chips');
      const v = ventana(C, 'Cambiar método de pago', [C.h('p', 'nota', 'Mesa ' + c.mesa + ' · ' + c.fecha + ' · ' + c.mozo + ' · ' + C.soles(c.monto) + (c.propina ? ' + propina ' + C.soles(c.propina) : '') + '. Ahora: ' + c.metodo + '.'), g],
        [boton(C, 'Cancelar', 'btn', async () => v.cerrar())]);
      metodos.forEach((m) => g.appendChild(boton(C, m, m === c.metodo ? 'btn btn--p' : 'btn', async () => {
        if (m === c.metodo) { v.cerrar(); return; }
        try { await L(C, 'cambiarMetodoCobro', [c.id, m]); v.cerrar(); C.toast('Método cambiado: ' + c.metodo + ' → ' + m); if (vigente()) cargar(); } catch (e) { falla(C, e); }
      })));
    }
    function cargar() {
      const [d, h] = rangoDe(per, hoyOp());
      esperar(C, caja);
      const sec = cargar.n = (cargar.n || 0) + 1;
      Promise.all([PERS ? PERS : cargarPers(C), L(C, 'personalRendimiento', [d, h])]).then(([, r]) => {
        if (!vigente() || sec !== cargar.n) return;
        pintar(r, null);
        L(C, 'reporteMozos', [d, h]).then((rep) => { if (vigente() && sec === cargar.n) pintarCobros(rep); })
          .catch((e) => { if (vigente()) { cobrosCaja.replaceChildren(); errorEn(C, cobrosCaja, e, cargar); caja.appendChild(cobrosCaja); } });
      }).catch((e) => { if (vigente()) errorEn(C, caja, e, cargar); });
    }
    pintarBarra(); cargar();
  };

  /* ============================== HISTORIAL DE CAMBIOS ============================== */
  V.histPers = (zona, cab, C) => {
    const token = C.token(), vigente = () => C.vigente(token);
    const q = entrada(C, 'search', '', { placeholder: 'Buscar persona, acción o usuario', 'aria-label': 'Buscar en el historial' });
    const todo = entrada(C, 'checkbox'), lt = C.h('label', 'chk'); lt.append(todo, C.h('span', null, 'Toda la bitácora (no solo personal)'));
    const barra = C.h('div', 'filtros'), caja = C.h('div');
    barra.append(q, lt, boton(C, 'Buscar', 'btn btn--p', async () => buscar()));
    zona.append(barra, caja);
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') buscar(); });
    async function buscar() {
      esperar(C, caja);
      try {
        const d = await L(C, 'personalHistorial', [{ q: q.value, todo: todo.checked }]);
        if (!vigente()) return;
        const t = tabla(C, ['Fecha', 'Quién', 'Acción', 'Detalle']);
        if (!d.filas.length) t.bd.appendChild(filaVacia(C, 4, 'Sin registros.'));
        d.filas.forEach((f) => t.bd.appendChild(fila(C, [f.fecha, f.usuario, f.accion, f.detalle])));
        caja.replaceChildren(t.w);
      } catch (e) { if (vigente()) errorEn(C, caja, e, buscar); }
    }
    buscar();
  };

  /* ============================== REGLAS DEL SALÓN ============================== */
  V.reglas = (zona, cab, C) => {
    const token = C.token(), vigente = () => C.vigente(token), caja = C.h('div');
    zona.appendChild(caja);
    function pintar(R) {
      caja.replaceChildren();
      const c = tarj(C, 'Pedidos desde el QR de la mesa');
      const ck = entrada(C, 'checkbox'); ck.checked = !!R.autoconfirmar;
      ck.addEventListener('change', async () => {
        ck.disabled = true;
        try { await L(C, 'reglasSalon', [{ autoconfirmar: ck.checked }]); R.autoconfirmar = ck.checked; C.toast('Guardado'); } catch (e) { ck.checked = !!R.autoconfirmar; falla(C, e); } finally { ck.disabled = false; }
      });
      const l = C.h('label', 'chk'); l.append(ck, C.h('span', null, 'Los pedidos que hace el cliente desde el QR de su mesa pasan solos a cocina'));
      c.appendChild(l);
      const a = tarj(C, 'Alertas para el mozo', '0 = apagado');
      const num = (clave, val, txt) => {
        const i = entrada(C, 'number', val, { min: '0', max: '120', inputmode: 'numeric' });
        i.addEventListener('change', async () => {
          const o = {}; o[clave] = i.value;
          try { await L(C, 'reglasSalon', [o]); C.toast('Guardado'); } catch (e) { i.value = val; falla(C, e); }
        });
        return campo(C, txt, i);
      };
      const g = C.h('div', 'campos2');
      g.append(num('mozo_alerta_sin_pedido', R.alertaSinPedido, 'Minutos sentada sin pedir'), num('mozo_alerta_listo', R.alertaListo, 'Minutos con un plato listo sin llevar'));
      a.appendChild(g);
      a.appendChild(aviso(C, 'Los días de trabajo de cada mozo están en Equipo › Turnos. Las mesas asignadas, en la ficha de cada mozo (Equipo › Personal › Editar).'));
      const b = C.h('div', 'chips');
      b.append(boton(C, 'Ir a Turnos', 'btn', async () => C.ir('equipo', false, 'turnos')), boton(C, 'Ir a Personal', 'btn', async () => C.ir('equipo', false, 'personal')));
      a.appendChild(b);
      caja.append(c, a);
    }
    const cargar = () => { esperar(C, caja); cargarPers(C).then((r) => { if (vigente()) pintar(r.reglas); }).catch((e) => { if (vigente()) errorEn(C, caja, e, cargar); }); };
    if (PERS) pintar(PERS.reglas); else cargar();
  };

  /* ============================== COMPUTADORA E IMPRESORA ============================== */
  V.impresora = (zona, cab, C) => {
    const token = C.token(), vigente = () => C.vigente(token), caja = C.h('div'), cuando = C.h('span', 'nota');
    zona.append(caja);
    if (cab && cab.after) cab.after(cuando);
    let t = 0;
    function cargar(silencioso) {
      if (!silencioso && !caja.childNodes.length) esperar(C, caja);
      return C.llamar('equipoLocalEstado', []).then((d) => { if (vigente()) { pintar(d); cuando.textContent = 'Actualizado ' + C.hhmm(Date.now()); } })
        .catch((e) => { if (vigente() && !silencioso) errorEn(C, caja, e, () => cargar()); else if (vigente()) cuando.textContent = 'Sin conexión · mostrando lo último'; });
    }
    function pintar(d) {
      caja.replaceChildren();
      const c = d.cola || {}, vivo = d.viva;
      const e = tarj(C, vivo ? 'La computadora del local está conectada' : 'La computadora del local no responde', chip(C, vivo ? 'Conectada' : 'Sin señal', vivo ? 'ok' : ''));
      e.appendChild(aviso(C, d.haceSeg == null ? 'Sin señal reciente del programa de impresión (apagada, sin internet o programa cerrado).' : 'Último latido hace ' + (d.haceSeg > 90 ? Math.round(d.haceSeg / 60) + ' min' : d.haceSeg + ' s') + '.'));
      const k = C.h('div', 'kpis');
      k.append(kpi(C, 'Tickets pendientes', c.pend || 0), kpi(C, 'Sin imprimir (fallaron)', c.fall || 0, (c.fall || 0) ? 'kpi--mal' : ''), kpi(C, 'Programados', c.prog || 0),
        kpi(C, 'Viejos (no salen solos)', c.venc || 0), kpi(C, 'Última impresión', d.ultimaImpresion ? fechaHm(d.ultimaImpresion) : '—'));
      e.appendChild(k);
      e.appendChild(aviso(C, 'Impresión automática: ' + (d.auto ? 'activa' : 'apagada (manual)') + ' · Programa vinculado: ' + (d.vinculada ? 'sí' : 'no') +
        (d.ultimoPedido ? ' · último pedido impreso: #' + d.ultimoPedido + (d.ultimoEquipo ? ' en ' + d.ultimoEquipo : '') : '') + (c.antiguo ? ' · el pendiente más viejo espera hace ' + c.antiguo + ' min' : '') +
        (d.pdfPendientes ? ' · PDF de comprobantes pendientes: ' + d.pdfPendientes : '')));
      const b = C.h('div', 'chips');
      b.append(boton(C, 'Imprimir pendientes ahora', 'btn btn--p', async () => {
        try { const r = await L(C, 'imprimirPendientesAhora', []); C.toast(r && r.reactivadas ? 'Reintentando ' + r.reactivadas + ' ticket(s)…' : 'No hay tickets pendientes'); setTimeout(() => { if (vigente()) cargar(true); }, 3500); } catch (x) { falla(C, x); }
      }), boton(C, 'Actualizar', 'btn', async () => cargar(false)));
      e.appendChild(b);
      e.appendChild(aviso(C, 'Si la computadora no responde: revisa que esté encendida, con internet y que el programa de la impresora esté abierto. Los tickets no se pierden: quedan en cola y salen solos al reconectar.'));
      caja.appendChild(e);
    }
    cargar(false);
    t = setInterval(() => { if (!vigente()) { clearInterval(t); return; } if (!document.hidden) cargar(true); }, 20000);
  };

  /* ============================== OPINIONES ============================== */
  const estrellas = (n) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
  V.opiniones = (zona, cab, C) => {
    const token = C.token(), vigente = () => C.vigente(token), caja = C.h('div');
    zona.appendChild(caja);
    function pintar(r) {
      caja.replaceChildren();
      const k = C.h('div', 'kpis kpis--3');
      k.append(kpi(C, 'Promedio', r.total ? r.promedio.toFixed(2) + ' / 5' : '—'), kpi(C, 'Opiniones', r.total), kpi(C, '5 estrellas', r.distribucion[5]));
      caja.appendChild(k);
      const dist = C.h('div', 'chips'); [5, 4, 3, 2, 1].forEach((n) => dist.appendChild(chip(C, n + ' estrellas · ' + (r.distribucion[n] || 0))));
      caja.appendChild(dist);
      const t = tabla(C, ['Fecha', 'Pedido', 'Canal', 'Estrellas', 'Comentario']);
      if (!r.ultimas.length) t.bd.appendChild(filaVacia(C, 5, 'Todavía no hay opiniones.'));
      r.ultimas.forEach((o) => t.bd.appendChild(fila(C, [o.fecha, '#' + (o.num_dia || o.pedido), o.canal, estrellas(o.estrellas), o.comentario])));
      caja.appendChild(t.w);
      const e = tarj(C, 'Pedir una opinión');
      e.appendChild(aviso(C, 'Escribe el número del pedido, copia el enlace y envíaselo al cliente por WhatsApp.'));
      const n = entrada(C, 'text', '', { inputmode: 'numeric', placeholder: 'Número de pedido', 'aria-label': 'Número de pedido' });
      const g = C.h('div', 'filtros'); g.append(n, boton(C, 'Copiar enlace de opinión', 'btn btn--p', async () => {
        if (!n.value.trim()) { C.toast('Escribe el número del pedido.'); n.focus(); return; }
        try { const x = await L(C, 'opinionEnlace', [n.value.trim()]); await copiar(C, x.url, 'Enlace copiado. Envíaselo por WhatsApp.'); } catch (er) { falla(C, er); }
      }));
      e.appendChild(g); caja.appendChild(e);
    }
    const cargar = () => { esperar(C, caja); L(C, 'opinionesListar', []).then((r) => { if (vigente()) pintar(r); }).catch((e) => { if (vigente()) errorEn(C, caja, e, cargar); }); };
    cargar();
  };

  /* ============================== FIDELIDAD ============================== */
  V.fidelidad = (zona, cab, C) => {
    const token = C.token(), vigente = () => C.vigente(token), caja = C.h('div');
    zona.appendChild(caja);
    function pintar(e) {
      caja.replaceChildren();
      const c = tarj(C, 'Programa de puntos (opcional)', chip(C, e.fidelidad ? 'Activo' : 'Apagado', e.fidelidad ? 'ok' : ''));
      c.appendChild(aviso(C, 'Define cuántos soles gastados dan 1 punto. Vacío = sin puntos. No se inventan premios: al canjear, quien atiende escribe qué entregó.'));
      const i = entrada(C, 'text', e.reglaFidelidad == null ? '' : e.reglaFidelidad, { inputmode: 'decimal', 'aria-label': 'Soles por punto' });
      const g = C.h('div', 'filtros'); g.append(campo(C, 'Soles por punto', i), boton(C, 'Guardar regla', 'btn btn--p', async () => {
        try { await L(C, 'fidelidadGuardarRegla', [i.value]); C.toast('Regla guardada.'); cargar(); } catch (x) { falla(C, x); }
      }));
      c.appendChild(g); caja.appendChild(c);
      const b = tarj(C, 'Puntos de un cliente'), res = C.h('div');
      b.appendChild(aviso(C, 'Busca por nombre o teléfono para ver su saldo, canjear puntos o ajustarlos.'));
      const q = entrada(C, 'search', '', { placeholder: 'Nombre, teléfono o etiqueta', 'aria-label': 'Buscar cliente' });
      const fb = C.h('div', 'filtros'); fb.append(q, boton(C, 'Buscar', 'btn', async () => buscar()));
      q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') buscar(); });
      b.append(fb, res); caja.appendChild(b);
      async function buscar() {
        res.replaceChildren(); esperar(C, res);
        try {
          const r = await L(C, 'clientesBuscar', [q.value]);
          if (!vigente()) return;
          const t = tabla(C, ['Cliente', 'Teléfono', 'Pedidos', 'Total', '']);
          if (!r.clientes.length) t.bd.appendChild(filaVacia(C, 5, 'No hay clientes con esa búsqueda.'));
          r.clientes.forEach((x) => t.bd.appendChild(fila(C, [x.nombre || '(sin nombre)', x.telefono, x.pedidos, C.soles(x.total), boton(C, 'Ver puntos', 'btn btn--chico', async () => ficha(x.telefono, x.nombre))])));
          res.replaceChildren(t.w);
          if (r.total > r.clientes.length) res.appendChild(aviso(C, 'Se muestran los ' + r.clientes.length + ' más recientes de ' + r.total + ': usa la búsqueda.'));
        } catch (x) { if (vigente()) errorEn(C, res, x, buscar); }
      }
    }
    async function ficha(tel, nombre) {
      try {
        const f = await L(C, 'clientesFicha', [tel]), F = f.fidelidad;
        const nodos = [];
        if (!F) { nodos.push(vacio(C, 'El programa de puntos está apagado. Define «Soles por punto» para activarlo.')); ventana(C, (nombre || f.cliente.nombre || 'Cliente') + ' · ' + tel, nodos, []); return; }
        nodos.push(C.h('p', null, F.saldo + ' puntos disponibles (' + F.ganados + ' ganados, ' + F.canjeados + ' canjeados, ajustes ' + F.ajustes + '). Regla: 1 punto por cada S/ ' + F.regla + '.'));
        const pts = entrada(C, 'number', '', { min: '1', step: '1', placeholder: 'Puntos', 'aria-label': 'Puntos a canjear' });
        const mot = entrada(C, 'text', '', { maxlength: '120', placeholder: 'Qué se entrega a cambio', 'aria-label': 'Motivo del canje' });
        const rid = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const g = C.h('div', 'campos2'); g.append(campo(C, 'Puntos a canjear', pts), campo(C, 'Qué se entrega', mot)); nodos.push(g);
        const ajN = entrada(C, 'number', '', { step: '1', placeholder: '+10 o -10', 'aria-label': 'Puntos a ajustar' });
        const ajM = entrada(C, 'text', '', { maxlength: '120', placeholder: 'Motivo del ajuste', 'aria-label': 'Motivo del ajuste' });
        const g2 = C.h('div', 'campos2'); g2.append(campo(C, 'Ajuste (+/−)', ajN), campo(C, 'Motivo del ajuste', ajM)); nodos.push(g2);
        const mov = tabla(C, ['Fecha', 'Tipo', 'Puntos', 'Motivo', 'Usuario']);
        if (!F.movimientos.length) mov.bd.appendChild(filaVacia(C, 5, 'Sin movimientos.'));
        F.movimientos.forEach((m) => mov.bd.appendChild(fila(C, [m.fecha, m.tipo, m.puntos, m.motivo, m.usuario])));
        nodos.push(C.h('h2', 'sec-t', 'Movimientos'), mov.w);
        const rj = 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const v = ventana(C, (nombre || f.cliente.nombre || 'Cliente') + ' · ' + tel, nodos, [
          boton(C, 'Ajustar', 'btn', async () => {
            if (ajN.value === '' || !Number(ajN.value)) { C.toast('Escribe los puntos a sumar o restar.'); ajN.focus(); return; }
            if (!ajM.value.trim()) { C.toast('Escribe el motivo del ajuste.'); ajM.focus(); return; }
            try { const r = await L(C, 'fidelidadAjustar', [tel, Number(ajN.value), ajM.value, rj]); v.cerrar(); C.toast('Ajuste registrado. Saldo: ' + r.saldo); ficha(tel, nombre); } catch (x) { falla(C, x); }
          }),
          boton(C, 'Canjear', 'btn btn--p', async () => {
            if (!(Number(pts.value) > 0)) { C.toast('Escribe los puntos a canjear.'); pts.focus(); return; }
            try { const r = await L(C, 'fidelidadCanjear', [tel, Number(pts.value), mot.value, rid]); v.cerrar(); C.toast('Canje registrado. Saldo: ' + r.saldo); ficha(tel, nombre); } catch (x) { falla(C, x); }
          })], true);
      } catch (x) { falla(C, x); }
    }
    const cargar = () => { esperar(C, caja); L(C, 'clientesEstado', []).then((e) => { if (vigente()) pintar(e); }).catch((e) => { if (vigente()) errorEn(C, caja, e, cargar); }); };
    cargar();
  };
})();
