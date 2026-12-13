/* Panel de administración · vistas nativas de Caja y Operaciones (reemplazan las secciones antiguas del panel completo).
   Registra: cajaEfectivo, conciliacion, histCaja, cierre, emitir, delivery, cocinaCfg.
   Mismas acciones de servidor que las secciones antiguas (ExtCaja*, ExtDelivery*, ExtCocina*, Panel.html: cierre y comprobantes). */
(() => {
  'use strict';
  const V = window.PGA_V = window.PGA_V || {};
  const LIMA = 5 * 3600000, CORTE = 10 * 3600000;
  const hoyOp = () => new Date(Date.now() - LIMA - CORTE).toISOString().slice(0, 10);
  const sumar = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const r2 = n => Math.round(Number(n || 0) * 100) / 100;
  const num = v => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : NaN; };
  const fmtN = (n, d) => n == null || isNaN(n) ? '—' : Number(n).toLocaleString('es-PE', { maximumFractionDigits: d == null ? 1 : d });
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  /* ---------- estilos propios (prefijo cj-) ---------- */
  if (!document.getElementById('cj-estilo')) {
    const s = document.createElement('style'); s.id = 'cj-estilo';
    s.textContent = '.cj-den{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin:8px 0}' +
      '.cj-den .campo{margin:0}.cj-den input{height:40px}' +
      '.cj-res{padding:10px;border-radius:10px;font-weight:700;text-align:center;border:2px solid var(--linea);margin:8px 0}' +
      '.cj-res.ok{border-color:var(--ok,#1f7a45);color:var(--ok,#1f7a45)}.cj-res.mal{border-color:var(--mal);color:var(--mal)}' +
      '.cj-fila{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}' +
      '.cj-tab{overflow-x:auto}.cj-tab .tabla{min-width:560px}.cj-anu{opacity:.5;text-decoration:line-through}' +
      '.cj-pos{color:#1d5c37;font-weight:700}.cj-neg{color:var(--mal);font-weight:700}' +
      '.cj-acc{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.cj-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}' +
      '.cj-mapa{height:420px;border:1px solid var(--linea);border-radius:12px;background:#efe9dc;overflow:hidden;margin:8px 0}.cj-mapa svg{width:100%;height:100%;display:block}' +
      '.cj-area{display:grid;grid-template-columns:44px minmax(140px,1fr) auto auto;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--linea)}' +
      '.cj-area input[type=text]{height:40px}.cj-area input[type=color]{width:44px;height:40px;padding:2px}' +
      '@media(max-width:700px){.cj-area{grid-template-columns:44px minmax(0,1fr)}.cj-area>:nth-child(n+3){grid-column:1/-1}}' +
      '.cj-det{display:grid;grid-template-columns:140px 1fr auto;gap:6px 10px;align-items:center;margin:4px 0}.cj-det span{color:var(--txt2);font-size:.82rem}' +
      '.cj-cp{cursor:copy}.cj-lin input{height:36px;width:100%;padding:0 8px}.cj-aviso{background:#fff6dc;border:1px solid #ecd28c;color:#5b4210;border-radius:10px;padding:8px 12px;margin:8px 0;font-weight:600}';
    document.head.appendChild(s);
  }

  /* ---------- piezas ---------- */
  function ayudas(C) {
    const h = C.h;
    const A = {};
    A.btn = (t, fn, cls) => { const b = h('button', cls || 'btn', t); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
    A.kpi = (e, v, d, cls) => { const c = h('div', 'kpi' + (cls ? ' ' + cls : '')); c.append(h('div', 'kpi__e', e), h('div', 'kpi__v', v == null ? '—' : v)); if (d) c.append(h('div', 'kpi__d', d)); return c; };
    A.tarj = (t, extra) => { const c = h('section', 'tarj'), hd = h('div', 'tarj__c'); hd.append(h('h2', null, t)); if (extra != null) hd.append(typeof extra === 'string' ? h('span', 'tarj__n', extra) : extra); c.append(hd); return c; };
    A.kv = (k, v, cls) => { const f = h('div', 'kv' + (cls ? ' ' + cls : '')); f.append(h('span', null, k), h('b', null, v)); return f; };
    A.vacio = t => h('p', 'vacio', t);
    A.chip = (t, cls) => h('span', 'chip' + (cls ? ' ' + cls : ''), t);
    A.sol = n => n == null ? '—' : C.soles(n);
    A.inp = (tipo, val, at) => { const i = h('input'); i.type = tipo || 'text'; if (val != null) i.value = val; Object.entries(at || {}).forEach(([k, v]) => i.setAttribute(k, v)); return i; };
    A.sel = (ops, val) => { const s = h('select'); ops.forEach(o => { const x = h('option', null, o[1]); x.value = o[0]; if (String(o[0]) === String(val)) x.selected = true; s.append(x); }); return s; };
    A.campo = (t, el, ayuda) => { const l = h('label', 'campo'); l.append(h('span', null, t), el); if (ayuda) l.append(h('small', null, ayuda)); return l; };
    A.seg = (ops, val, cb, et) => {
      const g = h('div', 'seg'); g.setAttribute('role', 'radiogroup'); if (et) g.setAttribute('aria-label', et);
      ops.forEach(o => { const b = h('button', o[0] === val ? 'on' : '', o[1]); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', o[0] === val ? 'true' : 'false'); b.addEventListener('click', () => { if (o[0] !== val) cb(o[0]); }); g.append(b); });
      return g;
    };
    A.espera = () => { const d = h('div', 'vacio'); if (window.PG_SPINNER) window.PG_SPINNER(d); else d.textContent = 'Cargando…'; return d; };
    A.error = (caja, e, reintentar) => {
      caja.textContent = ''; const p = h('div', 'aviso-err'); p.append(h('p', null, String(e && e.message || e)));
      if (reintentar) p.append(A.btn('Reintentar', reintentar)); caja.append(p);
    };
    A.tabla = (cols, filas, opc) => {
      opc = opc || {};
      const w = h('div', 'cj-tab tarj tarj--tabla'), t = h('table', 'tabla'), th = h('thead'), tr = h('tr');
      cols.forEach((x, i) => { const c = h('th', (opc.num || []).includes(i) ? 'num' : '', x); c.scope = 'col'; tr.append(c); });
      th.append(tr); t.append(th);
      const tb = h('tbody');
      filas.forEach(f => {
        const r = h('tr', f.cls || ''); f.celdas.forEach((v, i) => {
          const c = h('td', (opc.num || []).includes(i) ? 'num' : '');
          if (v instanceof Node) c.append(v); else c.textContent = v == null ? '' : String(v);
          r.append(c);
        }); tb.append(r);
      });
      t.append(tb); w.append(t); return w;
    };
    /* ventana (diálogo) */
    A.ventana = (titulo, nodos, botones, ancha, alCerrar) => {
      const fondo = h('div', 'vent__fondo'), d = h('div', 'vent' + (ancha ? ' vent--ancha' : ''));
      d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', titulo);
      const hd = h('div', 'vent__c'); hd.append(h('h2', null, titulo));
      const x = h('button', 'vent__x'); x.type = 'button'; x.setAttribute('aria-label', 'Cerrar'); x.append(C.ico('cerrar')); hd.append(x); d.append(hd);
      const cu = h('div', 'vent__b'); (nodos || []).forEach(n => { if (n) cu.append(n); }); d.append(cu);
      if (botones && botones.length) { const p = h('div', 'vent__p'); botones.forEach(b => { if (b) p.append(b); }); d.append(p); }
      fondo.append(d); document.body.append(fondo);
      const previo = document.activeElement;
      const cerrar = () => {
        if (!fondo.isConnected) return;
        fondo.remove(); document.removeEventListener('keydown', tecla);
        if (alCerrar) alCerrar();
        if (previo && previo.focus) previo.focus();
      };
      function tecla(e) { if (e.key !== 'Escape') return; const t = document.querySelectorAll('.vent__fondo'); if (t[t.length - 1] === fondo) { e.stopImmediatePropagation(); cerrar(); } }
      d.addEventListener('keydown', e => {
        if (e.key !== 'Tab') return;
        const f = d.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select,textarea'); if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      });
      x.addEventListener('click', cerrar); fondo.addEventListener('click', e => { if (e.target === fondo) cerrar(); });
      document.addEventListener('keydown', tecla);
      setTimeout(() => { const f = d.querySelector('input,select,textarea,button:not(.vent__x)'); (f || x).focus(); }, 30);
      return { cerrar, cuerpo: cu, d };
    };
    A.confirmar = (titulo, texto, etiqueta, mal) => new Promise(ok => {
      let fin = false;
      const v = A.ventana(titulo, [h('p', null, texto)], [
        A.btn('Cancelar', () => v.cerrar()),
        A.btn(etiqueta || 'Aceptar', () => { fin = true; v.cerrar(); ok(true); }, mal ? 'btn btn--p' : 'btn btn--p')
      ], false, () => { if (!fin) ok(false); });
    });
    A.pedirTexto = (titulo, etiqueta, obligatorio, max = 200) => new Promise(ok => {
      const i = A.inp('text', '', { maxlength: max }); let fin = false;
      const v = A.ventana(titulo, [A.campo(etiqueta, i)], [
        A.btn('Cancelar', () => v.cerrar()),
        A.btn('Aceptar', () => { if (obligatorio && !i.value.trim()) { C.toast('Escribe el dato.'); i.focus(); return; } fin = true; v.cerrar(); ok(i.value.trim()); }, 'btn btn--p')
      ], false, () => { if (!fin) ok(null); });
    });
    /* contraseña de administrador (zona sensible) */
    let clavePend = null;
    A.pedirClave = () => {
      if (clavePend) return clavePend;
      clavePend = new Promise((ok, ko) => {
        const i = A.inp('password', '', { autocomplete: 'current-password' }), err = h('p', 'err'); let fin = false;
        const cancelar = () => {
          clavePend = null;
          if (!fin) { fin = true; ko(new Error('Acceso cancelado.')); }
        };
        const v = A.ventana('Confirma tu contraseña', [h('p', 'nota', 'Esta zona tiene datos sensibles. Escribe de nuevo la contraseña de administrador.'), A.campo('Contraseña', i), err], [
          A.btn('Cancelar', () => v.cerrar()),
          A.btn('Confirmar', async (e) => {
            if (!i.value) { i.focus(); return; }
            const b = e.currentTarget; b.disabled = true;
            try {
              const r = await C.llamar('confirmarSensible', [i.value]);
              if (fin) return;
              if (r && r.ok === false) throw new Error('La contraseña no fue aceptada.');
              fin = true; v.cerrar(); ok(true);
            } catch (e) { err.textContent = String(e && e.message || e); }
            finally { b.disabled = false; }
          }, 'btn btn--p')
        ], false, cancelar);
        i.addEventListener('keydown', e => { if (e.key === 'Enter') v.d.querySelector('.vent__p .btn--p').click(); });
      });
      return clavePend;
    };
    A.llamar = async (fn, args) => {
      try { return await C.llamar(fn, args || []); }
      catch (e) {
        if (!/SENSIBLE_REQUERIDO/.test(String(e && e.message))) throw e;
        await A.pedirClave();
        return C.llamar(fn, args || []);
      }
    };
    /* botón que se bloquea mientras corre la acción */
    A.accion = (b, fn) => async () => { b.disabled = true; try { await fn(); } catch (e) { C.toast(String(e && e.message || e).replace(/^Error:\s*/, '')); } finally { b.disabled = false; } };
    A.csv = (nombre, texto) => {
      const t = String(texto || '').charCodeAt(0) === 0xFEFF ? texto : '﻿' + texto;
      const a = h('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' })); a.download = nombre; document.body.append(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    };
    A.copiar = (t, msg) => { try { navigator.clipboard.writeText(t).then(() => C.toast(msg || 'Copiado'), () => C.toast('No se pudo copiar.')); } catch (e) { C.toast('No se pudo copiar.'); } };
    A.selectorDia = (dia, cb) => {
      const hoy = hoyOp(), w = h('div', 'rango');
      w.append(A.seg([[hoy, 'Hoy'], [sumar(hoy, -1), 'Ayer']], dia, cb, 'Día'));
      const f = A.inp('date', dia, { 'aria-label': 'Día' }); f.className = 'fecha'; f.max = hoy;
      f.addEventListener('change', () => { if (f.value) cb(f.value); }); w.append(f); return w;
    };
    A.rangoFechas = (R, cb) => {
      const hoy = hoyOp(), w = h('div', 'rango');
      w.append(A.seg([['7', '7 días'], ['30', '30 días'], ['90', '90 días'], ['mes', 'Este mes']], R.atajo, a => {
        const d = a === 'mes' ? hoy.slice(0, 8) + '01' : sumar(hoy, -(Number(a) - 1)); cb({ atajo: a, desde: d, hasta: hoy });
      }, 'Periodo'));
      const f = h('div', 'rango__f'), a = A.inp('date', R.desde, { 'aria-label': 'Desde' }), b = A.inp('date', R.hasta, { 'aria-label': 'Hasta' });
      a.className = b.className = 'fecha'; a.max = b.max = hoy;
      const cambio = () => { if (!a.value || !b.value) return; let d = a.value, x = b.value; if (d > x) [d, x] = [x, d]; cb({ atajo: '', desde: d, hasta: x }); };
      a.addEventListener('change', cambio); b.addEventListener('change', cambio);
      f.append(a, h('span', null, 'a'), b); w.append(f); return w;
    };
    return A;
  }

  /* conteo por denominaciones (billetes y monedas) */
  function conteo(C, A, denominaciones, onCambio) {
    const h = C.h, campos = {}, tot = h('div', 'cj-res', 'Total contado: S/ 0.00'), caja = h('div', 'cj-den');
    (denominaciones || []).forEach(d => {
      const i = A.inp('text', '', { inputmode: 'numeric', placeholder: '0', 'aria-label': 'Cantidad de S/ ' + d });
      i.addEventListener('input', calc); campos[d] = i; caja.append(A.campo('S/ ' + Number(d).toFixed(2), i));
    });
    const valores = () => { const o = {}; Object.keys(campos).forEach(k => { const v = campos[k].value.trim(); if (v !== '') o[k] = v; }); return o; };
    const total = () => r2(Object.keys(campos).reduce((t, k) => t + (Number(campos[k].value) || 0) * Number(k), 0));
    function calc() { tot.textContent = 'Total contado: ' + C.soles(total()); if (onCambio) onCambio(total()); }
    const nodo = h('div'); nodo.append(caja, tot);
    return { nodo, valores, total };
  }
  const resultadoCierre = (C, x) => 'Esperado ' + C.soles(x.esperado) + ' · contado ' + C.soles(x.contado) + ' · ' + (x.resultado === 'Cuadra' ? 'cuadra' : String(x.resultado).toLowerCase() + ' ' + C.soles(Math.abs(x.diferencia)));

  /* tablas compartidas de caja */
  function tablaMovs(C, A, lista, alAnular) {
    if (!lista.length) return A.vacio('Sin movimientos.');
    return A.tabla(['Hora', 'Caja', 'Tipo', 'Monto', 'Motivo', 'Quién', 'Comp.', ''], lista.map(m => {
      const neg = 0 > m.efecto;
      const monto = C.h('span', neg ? 'cj-neg' : 'cj-pos', (neg ? '-' : '+') + C.soles(Math.abs(m.efecto)));
      let acc = '';
      if (alAnular && !m.anulado && !/^(compra|cpago|cierre):/.test(m.ref || '')) {
        acc = A.btn('Anular', async () => {
          const mo = await A.pedirTexto('Anular movimiento', 'Motivo de la anulación', true); if (!mo) return;
          try { await A.llamar('cajaAnular', [m.id, mo]); C.toast('Anulado.'); alAnular(); } catch (e) { C.toast(String(e && e.message || e)); }
        }, 'btn btn--chico btn--mal');
      }
      return { cls: m.anulado ? 'cj-anu' : '', celdas: [m.hora || m.dia, m.caja, m.tipo + (m.categoria ? ' · ' + m.categoria : ''), monto, m.motivo, m.responsable, m.comprobante || (m.foto ? 'foto' : ''), acc] };
    }));
  }
  function tablaCierres(C, A, lista) {
    if (!lista || !lista.length) return null;
    return A.tabla(['Cierre', 'Caja', 'Esperado', 'Contado', 'Diferencia', 'Quién', 'Observación'], lista.map(c => ({
      celdas: [c.id + ' ' + (c.hora || ''), c.caja, C.soles(c.esperado), c.contado == null ? '' : C.soles(c.contado),
        c.diferencia == null ? '' : (c.resultado === 'Cuadra' ? 'Cuadra' : c.resultado + ' ' + C.soles(Math.abs(c.diferencia))), c.responsable, c.observacion]
    })));
  }

  /* =========================================================================================
     EFECTIVO Y ARQUEOS — cajaEstado + cajaAbrir / cajaMovimiento / cajaTransferir / cajaCerrar /
     cajaArqueoGrande / cajaAnular / cajaConfig  (pestañas «Hoy» y «Límites» de la caja antigua)
     ========================================================================================= */
  V.cajaEfectivo = function (zona, cab, C) {
    const h = C.h, A = ayudas(C), cuerpo = h('div'); zona.append(cuerpo);
    let D = null;
    const nota = h('p', 'cab__sub act'); cab.firstChild.after(nota);
    async function cargar() {
      if (!D) { cuerpo.textContent = ''; cuerpo.append(A.espera()); }
      try { D = await A.llamar('cajaEstado', []); nota.textContent = 'Actualizado ' + C.hhmm(Date.now()); pintar(); }
      catch (e) { if (!D) A.error(cuerpo, e, cargar); else C.toast(String(e && e.message || e)); }
    }
    function pintar() {
      const d = D; cuerpo.textContent = '';
      if (d.abiertaVieja) { const a = h('div', 'avisos'), x = h('div', 'alerta'); x.append(C.ico('alerta'), h('span', null, 'La caja chica sigue abierta desde ' + d.base.desde + ' (' + d.base.quien + '). Hay que cerrarla.')); a.append(x); cuerpo.append(a); }
      const k = h('section', 'kpis');
      k.append(A.kpi('Efectivo en caja chica ahora', C.soles(d.chica.saldo), d.abierta ? 'Abierta ' + d.base.desde + ' por ' + d.base.quien : (d.sinBase ? 'Sin abrir todavía' : 'Cerrada (quedó ' + C.soles(d.base.monto) + ')'), 0 > d.chica.saldo ? 'kpi--mal' : ''),
        A.kpi('Caja grande (reserva)', C.soles(d.grande.saldo), 'Acumulado'));
      cuerpo.append(k);
      const c = d.chica, v = c.ventas;
      cuerpo.append(h('p', 'nota', 'Base ' + C.soles(c.apertura) + ' + ventas en efectivo ' + C.soles(v.total) + ' (tienda ' + C.soles(v.tienda) + ', mesas ' + C.soles(v.mesa) + ', delivery ' + C.soles(v.reparto) + ', recojo ' + C.soles(v.recojo) + ') + ingresos ' + C.soles(c.ingresos) + ' - retiros ' + C.soles(c.retiros) + ' - compras ' + C.soles(c.compras) + ' + transferencias ' + C.soles(c.transfEntra - c.transfSale) + (c.ajustes ? ' + ajustes ' + C.soles(c.ajustes) : '') + '.'));
      const acc = h('div', 'cj-acc');
      if (!d.abierta) acc.append(A.btn('Abrir caja', formAbrir, 'btn btn--p'));
      acc.append(A.btn('Ingreso', () => formMov('ingreso')), A.btn('Retiro', () => formMov('retiro')), A.btn('Transferir chica / grande', formTransf));
      if (d.abierta || d.sinBase) acc.append(A.btn('Arquear o cerrar caja chica', formCierre, 'btn btn--p'));
      acc.append(A.btn('Arqueo caja grande', formGrande));
      cuerpo.append(acc);
      const ci = tablaCierres(C, A, d.cierresHoy || []);
      if (ci) { const t = A.tarj('Cierres de hoy'); t.append(ci); cuerpo.append(t); }
      const t2 = A.tarj('Movimientos de hoy', String((d.movimientos || []).length)); t2.append(tablaMovs(C, A, d.movimientos || [], cargar)); cuerpo.append(t2);
      cuerpo.append(limites(d));
    }
    function limites(d) {
      const l = d.limites, a = A.inp('text', String(l.retiroMax), { inputmode: 'decimal' }), b = A.inp('text', String(l.ingresoMax), { inputmode: 'decimal' });
      const t = A.tarj('Límites del cajero');
      const g = A.btn('Guardar límites', null, 'btn btn--p'); g.addEventListener('click', A.accion(g, async () => { await A.llamar('cajaConfig', [{ retiroMax: a.value, ingresoMax: b.value }]); C.toast('Límites guardados.'); cargar(); }));
      const f = h('div', 'cj-fila'); f.append(A.campo('Retiro máximo del cajero (S/)', a), A.campo('Ingreso máximo del cajero (S/)', b));
      t.append(h('p', 'nota', 'Un retiro o transferencia mayor al límite lo registra solo el administrador. Retiro a banco, depósito y adelantos al personal siempre son del administrador.'), f, g);
      return t;
    }
    function dialogo(titulo, nodos, etiqueta, guardar, extraPie) {
      const g = A.btn(etiqueta || 'Guardar', null, 'btn btn--p');
      const v = A.ventana(titulo, nodos, [A.btn('Cancelar', () => v.cerrar()), extraPie, g].filter(Boolean), true);
      g.addEventListener('click', A.accion(g, async () => { await guardar(); v.cerrar(); cargar(); }));
      return v;
    }
    function formAbrir() {
      const cn = conteo(C, A, D.denominaciones), nota2 = A.inp('text', '', { maxlength: 100, placeholder: 'Si el conteo no coincide con lo que quedó' });
      dialogo('Abrir caja chica', [h('p', 'nota', 'Cuenta el efectivo con el que empiezas.'), cn.nodo, A.campo('Nota', nota2)], 'Abrir caja',
        async () => { const x = await A.llamar('cajaAbrir', [{ conteo: cn.valores(), nota: nota2.value }]); C.toast('Caja abierta con ' + C.soles(x.monto) + '.'); });
    }
    function formMov(tipo) {
      const cats = tipo === 'ingreso' ? D.categoriasIngreso : D.categoriasRetiro;
      const ops = Object.keys(cats).filter(k => k !== 'a_caja_grande').map(k => [k, cats[k]]);
      const caja = A.sel([['chica', 'Caja chica'], ['grande', 'Caja grande']], 'chica'), cat = A.sel(ops, ops[0] && ops[0][0]);
      const monto = A.inp('text', '', { inputmode: 'decimal', placeholder: '0.00' }), mot = A.inp('text', '', { maxlength: 160, placeholder: 'Obligatorio' });
      const comp = A.inp('text', '', { maxlength: 60, placeholder: 'Opcional' }), foto = A.inp('text', '', { maxlength: 300, placeholder: 'Enlace o nombre (opcional)' });
      const f = h('div', 'cj-fila'); f.append(A.campo('Caja', caja), A.campo('Tipo', cat), A.campo('Monto (S/)', monto), A.campo('Motivo', mot), A.campo('N° de nota o comprobante', comp), A.campo('Foto', foto));
      dialogo(tipo === 'ingreso' ? 'Registrar ingreso de efectivo' : 'Registrar retiro de efectivo', [f], 'Registrar',
        async () => { await A.llamar('cajaMovimiento', [{ tipo, caja: caja.value, categoria: cat.value, monto: monto.value, motivo: mot.value, comprobante: comp.value, foto: foto.value }]); C.toast('Registrado.'); });
    }
    function formTransf() {
      const de = A.sel([['chica', 'De caja chica a caja grande'], ['grande', 'De caja grande a caja chica']], 'chica');
      const monto = A.inp('text', '', { inputmode: 'decimal', placeholder: '0.00' }), mot = A.inp('text', '', { maxlength: 160, placeholder: 'Opcional' });
      const f = h('div', 'cj-fila'); f.append(A.campo('Sentido', de), A.campo('Monto (S/)', monto), A.campo('Motivo', mot));
      dialogo('Transferir efectivo entre cajas', [f], 'Transferir', async () => { await A.llamar('cajaTransferir', [{ de: de.value, monto: monto.value, motivo: mot.value }]); C.toast('Transferencia hecha.'); });
    }
    function formCierre() {
      const res = h('div', 'cj-res', 'Cuenta los billetes y monedas.'), obs = A.inp('text', '', { maxlength: 200, placeholder: 'Obligatoria si no cuadra' }), aG = A.inp('text', '', { inputmode: 'decimal', placeholder: '0.00' });
      let tm = null, seq = 0;
      const previa = async () => {
        const mi = ++seq;
        try { const x = await A.llamar('cajaCerrar', [{ conteo: cn.valores(), aGrande: aG.value }]); if (mi !== seq) return; res.textContent = resultadoCierre(C, x) + ' · queda en caja ' + C.soles(x.queda); res.className = 'cj-res ' + (x.resultado === 'Cuadra' ? 'ok' : 'mal'); }
        catch (e) { if (mi !== seq) return; res.textContent = String(e && e.message || e); res.className = 'cj-res mal'; }
      };
      const prog = () => { clearTimeout(tm); tm = setTimeout(previa, 350); };
      const cn = conteo(C, A, D.denominaciones, prog); aG.addEventListener('input', prog);
      const f = h('div', 'cj-fila'); f.append(A.campo('Pasar a caja grande al cerrar (S/)', aG), A.campo('Observación', obs));
      dialogo('Arqueo y cierre de caja chica', [cn.nodo, res, f], 'Guardar cierre',
        async () => { const x = await A.llamar('cajaCerrar', [{ conteo: cn.valores(), aGrande: aG.value, observacion: obs.value, confirmar: true }]); C.toast('Cierre guardado (' + x.id + '): ' + resultadoCierre(C, x)); });
    }
    function formGrande() {
      const res = h('div', 'cj-res', 'Saldo según el sistema: ' + C.soles(D.grande.saldo)), obs = A.inp('text', '', { maxlength: 200, placeholder: 'Obligatoria si no cuadra' });
      const aj = h('label', 'inter'), ajI = h('input'); ajI.type = 'checkbox'; ajI.setAttribute('role', 'switch'); aj.append(ajI, h('i'), h('span', null, 'Ajustar el saldo del sistema a lo contado'));
      let tm = null, seq = 0;
      const cn = conteo(C, A, D.denominaciones, () => {
        clearTimeout(tm); tm = setTimeout(async () => {
          const mi = ++seq;
          try { const x = await A.llamar('cajaArqueoGrande', [{ conteo: cn.valores() }]); if (mi !== seq) return; res.textContent = resultadoCierre(C, x); res.className = 'cj-res ' + (x.resultado === 'Cuadra' ? 'ok' : 'mal'); }
          catch (e) { if (mi === seq) { res.textContent = String(e && e.message || e); res.className = 'cj-res mal'; } }
        }, 350);
      });
      dialogo('Arqueo de caja grande', [cn.nodo, res, A.campo('Observación', obs), aj], 'Guardar arqueo',
        async () => { const x = await A.llamar('cajaArqueoGrande', [{ conteo: cn.valores(), observacion: obs.value, ajustar: ajI.checked, confirmar: true }]); C.toast('Arqueo guardado (' + x.id + '): ' + resultadoCierre(C, x)); });
    }
    cargar();
  };

  /* =========================================================================================
     CONCILIACIÓN POR MÉTODO — cajaConciliacion(dia)
     ========================================================================================= */
  V.conciliacion = function (zona, cab, C) {
    const h = C.h, A = ayudas(C); let dia = hoyOp();
    const filtros = h('div', 'filtros'), cuerpo = h('div'); zona.append(filtros, cuerpo);
    function filtrar() { filtros.textContent = ''; filtros.append(A.selectorDia(dia, d => { dia = d; filtrar(); pedir(); })); }
    async function pedir() {
      cuerpo.textContent = ''; cuerpo.append(A.espera()); const mi = dia;
      try { const x = await A.llamar('cajaConciliacion', [dia]); if (mi === dia) pintar(x); } catch (e) { if (mi === dia) A.error(cuerpo, e, pedir); }
    }
    function pintar(x) {
      cuerpo.textContent = '';
      cuerpo.append(h('p', 'nota', 'Compara cada total con lo que ves en Yape, Plin, el banco y el POS. «Por verificar» son pedidos cuyo pago aún no se confirma.'));
      if (!x.metodos.length) { cuerpo.append(A.vacio('Sin cobros ese día.')); }
      else {
        const filas = x.metodos.map(m => ({ celdas: [m.metodo, String(m.n), C.soles(m.total), m.porVerificar ? C.soles(m.porVerificar) : ''] }));
        filas.push({ cls: 'kv--tot', celdas: [C.h('b', null, 'Total'), '', C.h('b', null, C.soles(x.total)), ''] });
        cuerpo.append(A.tabla(['Método', 'Cobros', 'Total', 'Por verificar'], filas, { num: [1, 2, 3] }));
        const e = x.efectivoDetalle;
        if (e) cuerpo.append(h('p', 'nota', 'Efectivo del día: tienda ' + C.soles(e.tienda) + ' · mesas ' + C.soles(e.mesa) + ' · delivery ' + C.soles(e.reparto) + ' · recojo ' + C.soles(e.recojo) + '.'));
      }
      const ci = tablaCierres(C, A, x.cierres); if (ci) { const t = A.tarj('Cierres del día'); t.append(ci); cuerpo.append(t); }
    }
    filtrar(); pedir();
  };

  /* =========================================================================================
     HISTORIAL DE CAJA — cajaHistorial(desde, hasta)
     ========================================================================================= */
  V.histCaja = function (zona, cab, C) {
    const h = C.h, A = ayudas(C); const R = { atajo: '7', desde: sumar(hoyOp(), -6), hasta: hoyOp() };
    const filtros = h('div', 'filtros'), cuerpo = h('div'); zona.append(filtros, cuerpo);
    function filtrar() { filtros.textContent = ''; filtros.append(A.rangoFechas(R, r => { Object.assign(R, r); filtrar(); pedir(); })); }
    async function pedir() {
      cuerpo.textContent = ''; cuerpo.append(A.espera()); const k = R.desde + R.hasta;
      try { const x = await A.llamar('cajaHistorial', [R.desde, R.hasta]); if (k === R.desde + R.hasta) pintar(x); } catch (e) { if (k === R.desde + R.hasta) A.error(cuerpo, e, pedir); }
    }
    function pintar(x) {
      cuerpo.textContent = ''; cuerpo.append(h('p', 'nota', 'Del ' + x.desde + ' al ' + x.hasta + '.'));
      if (!x.dias.length) { cuerpo.append(A.vacio('Sin movimientos.')); return; }
      x.dias.forEach(d => {
        const t = A.tarj(d.dia, 'ingresos ' + C.soles(d.ingresos) + ' · retiros ' + C.soles(d.retiros) + ' · compras ' + C.soles(d.compras));
        const ci = tablaCierres(C, A, d.cierres); if (ci) t.append(ci);
        t.append(tablaMovs(C, A, (d.aperturas || []).concat(d.movimientos || []), null)); cuerpo.append(t);
      });
    }
    filtrar(); pedir();
  };

  /* =========================================================================================
     HACER EL CIERRE — cierrePanel(fecha) + cierreGuardarPanel + movDetallePanel
     ========================================================================================= */
  V.cierre = function (zona, cab, C) {
    const h = C.h, A = ayudas(C); let fecha = '';
    const filtros = h('div', 'filtros'), cuerpo = h('div'); zona.append(filtros, cuerpo);
    function filtrar(d) {
      filtros.textContent = '';
      const f = A.inp('date', d || fecha || hoyOp(), { 'aria-label': 'Día' }); f.className = 'fecha'; f.max = hoyOp();
      f.addEventListener('change', () => { fecha = f.value; pedir(); });
      filtros.append(f, A.btn('Actualizar', () => pedir(), 'btn'));
    }
    async function pedir() {
      cuerpo.textContent = ''; cuerpo.append(A.espera()); const mi = fecha;
      try { const d = await A.llamar('cierrePanel', [fecha]); if (mi === fecha) { filtrar(d.fecha); pintar(d); } } catch (e) { if (mi === fecha) A.error(cuerpo, e, pedir); }
    }
    function detalle(m, dia) {
      const cu = h('div'); cu.append(A.espera());
      A.ventana(m.etiqueta, [cu], null);
      A.llamar('movDetallePanel', [m.ref, dia || '']).then(d => {
        if (!d.ok) throw new Error(d.error); cu.textContent = '';
        const l = (e, v) => { if (v) cu.append(h('p', null, e + ' · ' + v)); };
        l(d.entrega.tipo, [d.estado, d.zona, d.mozo].filter(Boolean).join(' · '));
        l('Cliente', [d.cliente.nombre, d.cliente.telefono, d.cliente.doc].filter(Boolean).join(' · '));
        l('Entrega', [d.entrega.direccion, d.entrega.referencia, d.entrega.distrito, d.entrega.hora_programada].filter(Boolean).join(' · '));
        l('Pedido', d.horas.pedido); l('Entregado', d.horas.entregado); l('Cobrado', d.horas.cobrado);
        d.items.forEach(i => l(i.cant + ' × ' + i.nombre, [i.tamano, i.notas, C.soles(i.subtotal)].filter(Boolean).join(' · ')));
        l('Subtotal', C.soles(d.subtotal)); if (d.descuentos) l('Descuentos', C.soles(d.descuentos)); if (d.delivery_costo) l('Envío', C.soles(d.delivery_costo));
        l('Total', C.soles(d.total)); if (d.propina) l('Propinas', C.soles(d.propina));
        d.pagos.forEach(p => l(p.metodo, [p.hora, C.soles(p.monto), p.propina ? 'Propina ' + C.soles(p.propina) : ''].filter(Boolean).join(' · ')));
        (d.comprobantes || []).forEach(c => l(c.tipo, c.serie + '-' + c.numero + ' · ' + c.estado)); l('Notas', d.notas);
      }).catch(e => { cu.textContent = String(e && e.message || e); });
    }
    function pintar(d) {
      cuerpo.textContent = '';
      const v = d.ventas || {}, pc = v.porCanal || {}, ef = d.efectivo || {};
      const k = h('section', 'kpis');
      k.append(A.kpi('Vendido', A.sol(v.total), (d.pedidos || 0) + ' pedidos' + (d.ticketPromedio ? ' · ticket ' + C.soles(d.ticketPromedio) : '')), A.kpi('Efectivo en caja', A.sol(ef.esperado), 'lo que debe haber'));
      if (d.propinas) k.append(A.kpi('Propinas', C.soles(d.propinas)));
      if (d.descuentos) k.append(A.kpi('Descuentos', C.soles(d.descuentos)));
      if (d.anulaciones) k.append(A.kpi('Anulado', C.soles(d.anulaciones), '', 'kpi--mal'));
      cuerpo.append(k);
      const av = [];
      if (d.mesasAbiertas) av.push('Quedan ' + d.mesasAbiertas + (d.mesasAbiertas === 1 ? ' mesa abierta' : ' mesas abiertas'));
      if (d.pendientesCobro) av.push(d.pendientesCobro + ' pedido(s) sin cobrar');
      if (d.cpe && d.cpe.pendientes) av.push(d.cpe.pendientes + ' comprobante(s) por emitir');
      if (d.guardado) av.push('Cierre guardado ' + (d.guardado.hora || '') + ' · contado ' + C.soles(d.guardado.contado) + (Math.abs(d.guardado.diferencia || 0) >= 0.05 ? ' · diferencia ' + C.soles(d.guardado.diferencia) : ' · cuadró'));
      if (d.autoCierre) { const a = d.autoCierre; av.push((a.completo ? 'Cierre automático' : 'Cierre automático incompleto') + ' · ' + a.mesas + ' mesas cerradas · ' + a.emitidas + ' boletas emitidas · ' + a.fallidas + ' fallidas'); }
      if (av.length) { const a = h('div', 'avisos'); av.forEach(t => { const x = h('div', 'alerta'); x.append(C.ico('alerta'), h('span', null, t)); a.append(x); }); cuerpo.append(a); }

      const r = h('div', 'rejilla');
      const t1 = A.tarj('Por método de pago');
      (v.metodos || []).forEach(m => {
        let t = m.metodo + (m.n ? ' · ' + m.n + ' movimientos' : ''); if (m.propinas) t += ' · Propinas ' + C.soles(m.propinas);
        if (!(m.movimientos || []).length) { t1.append(A.kv(t, C.soles(m.total))); return; }
        const det = h('details'); det.append(h('summary', null, t + ' · ' + C.soles(m.total)));
        m.movimientos.forEach(x => det.append(A.btn([x.hora, x.etiqueta, C.soles(x.monto), x.propina ? 'Propina ' + C.soles(x.propina) : ''].filter(Boolean).join(' · '), () => detalle(x, d.fecha), 'btn btn--chico')));
        t1.append(det);
      });
      if (!(v.metodos || []).length) t1.append(A.vacio('Sin cobros'));
      r.append(t1);
      const t2 = A.tarj('Por canal');
      [['mesa', 'Salón'], ['llevar', 'Para llevar y recojo'], ['delivery', 'Delivery'], ['tienda', 'Tienda']].filter(x => pc[x[0]] != null).forEach(x => t2.append(A.kv(x[1], C.soles(pc[x[0]]))));
      r.append(t2);
      const t5 = A.tarj('Lo más vendido');
      (d.topProductos || []).slice(0, 10).forEach((x, i) => t5.append(A.kv((i + 1) + '. ' + x.nombre + ' ×' + x.cant, C.soles(x.total))));
      if (!(d.topProductos || []).length) t5.append(A.vacio('Sin ventas'));
      r.append(t5);

      const t3 = A.tarj('Cuadre de caja');
      [['Fondo inicial', ef.fondo], ['Ventas en efectivo', ef.ventas], ['Otros ingresos', ef.ingresos], ['Retiros', ef.retiros && -Math.abs(ef.retiros)], ['Compras pagadas de caja', ef.compras && -Math.abs(ef.compras)], ['Ajustes y transferencias', ef.ajustes]]
        .filter(x => x[1] != null && x[1] !== 0).forEach(x => t3.append(A.kv(x[0], C.soles(x[1]))));
      t3.append(A.kv('Debe haber', A.sol(ef.esperado), 'kv--tot'));
      if (d.puedeGuardar === true) {
        const inC = A.inp('number', '', { step: '0.10', inputmode: 'decimal', placeholder: '¿Cuánto se contó?' }), dif = h('div', 'cj-res'); dif.hidden = true;
        inC.addEventListener('input', () => {
          const c = Number(inC.value); if (inC.value === '' || !isFinite(c)) { dif.hidden = true; return; }
          const x = r2(c - (ef.esperado || 0)); dif.hidden = false; dif.textContent = Math.abs(x) < 0.05 ? 'Cuadra exacto' : x > 0 ? 'Sobra ' + C.soles(x) : 'Falta ' + C.soles(-x); dif.className = 'cj-res ' + (Math.abs(x) < 0.05 ? 'ok' : 'mal');
        });
        let destino = 'queda'; const zR = h('div'), inR = A.inp('number', '', { step: '0.10', placeholder: 'Monto que pasa a la caja grande' }); zR.append(A.campo('Monto a caja grande', inR)); zR.hidden = true;
        const segW = h('div'); const pintSeg = () => { segW.textContent = ''; segW.append(A.seg([['queda', 'Se queda en la caja'], ['caja_grande', 'Pasa a la caja grande']], destino, v2 => { destino = v2; zR.hidden = v2 !== 'caja_grande'; if (v2 === 'caja_grande' && !inR.value && inC.value) inR.value = inC.value; pintSeg(); }, 'Destino')); }; pintSeg();
        const nt = A.inp('text', '', { placeholder: 'Obligatoria si no cuadra', maxlength: 200 }), err = h('p', 'err');
        const bG = A.btn('Cerrar el día', null, 'btn btn--p');
        bG.addEventListener('click', async () => {
          if (inC.value === '') { err.textContent = 'Escribe cuánto efectivo se contó.'; inC.focus(); return; }
          if (Math.abs(Number(inC.value) - (ef.esperado || 0)) >= 0.05 && !nt.value.trim()) { err.textContent = 'No cuadra: escribe en la nota por qué.'; nt.focus(); return; }
          if (!(await A.confirmar('Cerrar el día', 'Se guardará el cierre con S/ ' + Number(inC.value).toFixed(2) + ' contados.', 'Cerrar el día'))) return;
          err.textContent = ''; bG.disabled = true;
          try { await A.llamar('cierreGuardarPanel', [{ fecha: d.fecha || '', contado: Number(inC.value), destino, monto_retirado: destino === 'caja_grande' ? Number(inR.value || inC.value) : 0, nota: nt.value.trim() }]); C.toast('Cierre guardado' + (destino === 'caja_grande' ? ' · pasó a la caja grande' : '')); pedir(); }
          catch (e) { bG.disabled = false; err.textContent = String(e && e.message || e).replace(/^Error:\s*/, ''); }
        });
        t3.append(A.campo('Efectivo contado', inC), dif, h('p', 'nota', '¿Qué se hace con la plata?'), segW, zR, A.campo('Nota', nt), err, bG);
      } else t3.append(A.vacio(d.guardado ? 'El cierre ya está guardado.' : 'Solo lectura.'));
      r.append(t3);
      const st = d.stockSinCocina || [], t4 = A.tarj('Queda en tienda (sin cocina)');
      if (!st.length) t4.append(A.vacio('Sin productos con stock registrado.'));
      st.forEach(x => t4.append(A.kv((x.bajo ? 'Bajo · ' : '') + x.nombre, r2(x.stock || 0) + ' ' + (x.unidad || ''), x.bajo ? 'kv--aviso' : '')));
      r.append(t4); cuerpo.append(r);
    }
    filtrar(); pedir();
  };

  /* =========================================================================================
     EMITIR COMPROBANTES — listarComprobantes, datosEmision, registrarComprobante, emitirElectronico,
     actualizarComprobante, marcarComprobante, comprobanteImpreso, comprobantePdf, cpeRegla*, guardarSunatConfig
     ========================================================================================= */
  const valorUnit = (cant, precio, tasa) => {
    const obj = Math.round(cant * precio * 100), t = tasa / 100;
    for (let dec = 2; dec <= 10; dec++) { const v = Number((precio / (1 + t)).toFixed(dec)); if (Math.round(cant * v * (1 + t) * 100 + 1e-6) === obj) return v.toFixed(dec); }
    return (precio / (1 + t)).toFixed(10);
  };
  const calcLineas = L => {
    const t = { gravada: 0, igv: 0, total: 0 };
    L.forEach(l => { const imp = r2((Number(l.cantidad) || 0) * (Number(l.precio) || 0)), tasa = Number(l.tasa) || 0, v = r2(imp / (1 + tasa / 100)); l._imp = imp; t.gravada += v; t.igv += r2(imp - v); t.total += imp; });
    ['gravada', 'igv', 'total'].forEach(k => { t[k] = r2(t[k]); }); return t;
  };
  const nro = p => p && p.nd != null && p.nd !== '' ? p.nd : (p ? p.numero : '');
  const telWa = t => { let d = String(t || '').replace(/\D/g, ''); if (d.length === 9) d = '51' + d; return d; };

  V.emitir = function (zona, cab, C) {
    const h = C.h, A = ayudas(C);
    let COMP = { comprobantes: [], pendientes: [], series: [], hoy: '' }, per = 'hoy', tipo = '', busca = '';
    const barra = h('div', 'filtros'), cuerpo = h('div'); zona.append(barra, cuerpo);
    const modoReal = () => ((COMP.sunat || {}).modo === 'produccion');
    async function cargar() { cuerpo.textContent = ''; cuerpo.append(A.espera()); try { COMP = await A.llamar('listarComprobantes', []); pintar(); } catch (e) { A.error(cuerpo, e, cargar); } }
    async function asegurar() { if (!COMP.hoy) COMP = await A.llamar('listarComprobantes', []); }
    function enPeriodo(c) {
      if (per === 'todo' || !COMP.hoy) return true;
      if (per === 'hoy') return c.dia === COMP.hoy;
      if (per === 'mes') return c.dia.slice(0, 7) === COMP.hoy.slice(0, 7);
      return c.dia >= sumar(COMP.hoy, -6) && c.dia <= COMP.hoy;
    }
    function filtrados() {
      const q = norm(busca);
      return COMP.comprobantes.filter(c => enPeriodo(c) && (!tipo || c.tipo === tipo) && (!q || norm([c.codigo, c.doc, c.razon, c.correo, c.pedido].join(' ')).includes(q)));
    }
    function pintarBarra() {
      barra.textContent = '';
      barra.append(A.seg([['hoy', 'Hoy'], ['7', '7 días'], ['mes', 'Este mes'], ['todo', 'Todo']], per, v => { per = v; pintarBarra(); pintar(); }, 'Periodo'));
      barra.append(A.seg([['', 'Todos'], ['Boleta', 'Boletas'], ['Factura', 'Facturas']], tipo, v => { tipo = v; pintarBarra(); pintar(); }, 'Tipo'));
      const q = A.inp('search', busca, { placeholder: 'Número, DNI/RUC, cliente…', 'aria-label': 'Buscar' }); q.className = 'fecha';
      q.addEventListener('input', () => { busca = q.value; pintar(); }); barra.append(q);
      barra.append(A.btn('Descargar para Excel', excel), A.btn('SUNAT', () => asegurar().then(configSunat).catch(e => C.toast(e.message))), A.btn('Regla automática', regla), A.btn('Nuevo comprobante', () => emitir({ comprobante: 'Boleta' }), 'btn btn--p'));
    }
    function excel() {
      const f = [['Fecha', 'Tipo', 'Serie', 'Numero', 'DNI/RUC', 'Cliente', 'Correo', 'WhatsApp', 'Total', 'Pedido', 'Estado', 'Enviado', 'Notas']];
      filtrados().forEach(c => f.push([c.fecha, c.tipo, c.serie, c.numero, c.doc, c.razon, c.correo, c.whatsapp, Number(c.total).toFixed(2), c.pedido, c.estado, c.enviado, c.notas]));
      A.csv('comprobantes-pasta-gallo-' + (COMP.hoy || 'hoy') + '.csv', f.map(r => r.map(x => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"').join(',')).join('\r\n'));
    }
    function pintar() {
      pintarBarra(); cuerpo.textContent = '';
      const lista = filtrados(), validos = lista.filter(c => c.estado !== 'Anulado' && c.estado !== 'Prueba');
      const SM = (COMP.sunat || {}).modo || 'apagado';
      cuerpo.append(h('p', 'nota', SM === 'produccion' ? 'Emisión electrónica activa: «Emitir» envía la boleta o factura directo a SUNAT, con PDF e impresión.' : 'Por ahora las boletas y facturas se emiten en SOL (SUNAT). «Ver datos» muestra lo que dio el cliente y cada producto con su valor sin IGV, listo para pasarlo a SOL. Después anota aquí la serie y el número.'));
      const k = h('section', 'kpis');
      k.append(A.kpi('Boletas', String(validos.filter(c => c.tipo === 'Boleta').length)), A.kpi('Facturas', String(validos.filter(c => c.tipo === 'Factura').length)), A.kpi('Total emitido', C.soles(validos.reduce((a, c) => a + c.total, 0))),
        A.kpi('Anulados', String(lista.filter(c => c.estado === 'Anulado').length)), A.kpi('Por emitir', String(COMP.pendientes.length), '', COMP.pendientes.length ? 'kpi--aviso' : ''));
      cuerpo.append(k);
      const tp = A.tarj(COMP.pendientes.length ? 'Pedidos que pidieron comprobante y falta emitir (' + COMP.pendientes.length + ')' : 'No hay comprobantes por emitir');
      COMP.pendientes.forEach(p => {
        const f = h('div', 'kv'), t = h('span'); t.append(h('b', null, '#' + nro(p)), document.createTextNode(' · ' + (p.canal === 'mesa' ? 'Mesa ' + p.mesa : p.canal) + ' · ' + p.fecha + ' · ' + p.comprobante + ': ' + p.doc + ' — ' + p.razon + (p.correo ? ' · ' + p.correo : '') + (p.telefono ? ' · ' + p.telefono : '')));
        const acc = h('div', 'acc'); acc.append(h('b', null, C.soles(p.total)), A.btn('Ver datos', () => verDatos(p), 'btn btn--chico'),
          modoReal() ? A.btn('Emitir', () => emitir(p), 'btn btn--chico btn--p') : null,
          A.btn('Ya emitido', async () => {
            if (!(await A.confirmar('Marcar como emitido', '¿Marcar el comprobante del pedido #' + nro(p) + ' como ya emitido? Sale de esta lista.', 'Marcar'))) return;
            try { await A.llamar('marcarComprobante', [p.numero, 'Emitido']); C.toast('Pedido #' + nro(p) + ': comprobante marcado como emitido'); cargar(); } catch (e) { C.toast(e.message); }
          }, 'btn btn--chico'));
        f.append(t, acc); tp.append(f);
      });
      cuerpo.append(tp);
      const tr = A.tarj('Registrados', String(lista.length));
      if (!lista.length) tr.append(A.vacio('No hay comprobantes registrados en este periodo.'));
      else tr.append(A.tabla(['Fecha', 'Comprobante', 'Cliente', 'Total', 'Pedido', 'Enviado', ''], lista.map(c => {
        const anul = c.estado === 'Anulado', electronico = c.electronico || !!c.hash;
        const cod = h('a', 'mono', c.codigo); cod.href = '#'; cod.addEventListener('click', e => { e.preventDefault(); verComp(c); });
        const cc = h('span'); cc.append(cod, h('br'), h('small', 'nota', c.tipo + (anul ? ' · anulado' : '') + (c.estado === 'Prueba' ? ' · prueba' : '') + (electronico ? ' · panel' : ' · SOL') + (c.estado === 'Anulación enviada' ? ' · anulación enviada' : '')));
        const cl = h('span'); cl.append(document.createTextNode(c.razon || '—'), h('br'), h('small', 'nota', c.doc || 'sin documento'));
        const acc = h('div', 'acc');
        if (c.electronico) acc.append(A.btn('Imprimir', () => imprimir(c), 'btn btn--chico'), A.btn('PDF', () => pdf(c), 'btn btn--chico'));
        if (c.whatsapp && !anul) acc.append(A.btn('WhatsApp', () => enviar(c, 'wa'), 'btn btn--chico'));
        if (c.correo && !anul) acc.append(A.btn('Correo', () => enviar(c, 'correo'), 'btn btn--chico'));
        acc.append(A.btn('Ver', () => verComp(c), 'btn btn--chico'));
        if (!electronico || (!anul && c.estado !== 'Anulación enviada')) {
          acc.append(A.btn(anul ? 'Reactivar' : 'Anular', async (e) => {
            const b = e.currentTarget; b.disabled = true;
            try {
              if (electronico) {
                const motivo = await A.pedirTexto('Anular ' + c.codigo + ' ante SUNAT', 'Motivo de anulación', true, 100);
                if (motivo === null) return;
                const r = await A.llamar('cpeAnular', [c.id, motivo]);
                C.toast(r.ok ? r.estado : r.error);
                await cargar();
              } else {
                if (!anul && !(await A.confirmar('Anular en el registro', '¿Marcar ' + c.codigo + ' como anulado en este registro? La anulación fiscal se tramita en SUNAT.', 'Anular', true))) return;
                COMP = await A.llamar('actualizarComprobante', [c.id, { estado: anul ? 'Emitido' : 'Anulado' }]); pintar();
              }
            } catch (e) { C.toast(e.message); }
            finally { b.disabled = false; }
          }, 'btn btn--chico' + (anul ? '' : ' btn--mal')));
        }
        return { cls: anul ? 'cj-anu' : '', celdas: [c.fecha, cc, cl, C.soles(c.total), c.pedido ? (/^\d+$/.test(c.pedido) ? '#' + c.pedido : c.pedido) : '—', c.enviado || '—', acc] };
      }), { num: [3] }));
      cuerpo.append(tr);
    }
    function htmlImprimir(html) {
      const fr = h('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0'; document.body.append(fr);
      const d = fr.contentDocument; d.open(); d.write(html); d.close();
      setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { /* sin impresora */ } setTimeout(() => fr.remove(), 2000); }, 300);
    }
    async function imprimir(c) { try { htmlImprimir(await A.llamar('comprobanteImpreso', [c.id])); } catch (e) { C.toast(e.message); } }
    async function pdf(c) {
      C.toast('Preparando PDF…');
      try {
        const r = await A.llamar('comprobantePdf', [c.id]), bin = atob(r.b64), arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const a = h('a'); a.href = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' })); a.download = r.nombre; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      } catch (e) { C.toast(e.message); }
    }
    const mensaje = c => 'Hola' + (c.razon ? ' ' + c.razon : '') + ', gracias por tu compra en Pasta Gallo. Te enviamos tu ' + c.tipo.toLowerCase() + ' electrónica ' + c.codigo + ' por ' + C.soles(c.total) + '. ¡Te esperamos pronto!';
    function enviar(c, via) {
      if (via === 'wa') window.open('https://wa.me/' + telWa(c.whatsapp) + '?text=' + encodeURIComponent(mensaje(c)), '_blank', 'noopener');
      else { const a = h('a'); a.href = 'mailto:' + encodeURIComponent(c.correo) + '?subject=' + encodeURIComponent(c.tipo + ' electrónica ' + c.codigo + ' · Pasta Gallo') + '&body=' + encodeURIComponent(mensaje(c) + '\n\nAdjuntamos el PDF.\n\nPasta Gallo'); document.body.append(a); a.click(); a.remove(); }
      A.llamar('actualizarComprobante', [c.id, { enviado: via === 'wa' ? 'WhatsApp' : 'Correo' }]).then(r => { COMP = r; pintar(); }).catch(() => {});
    }
    /* ficha con los datos para SOL */
    function ficha(o, extras) {
      const doc = String(o.doc || ''), esRuc = doc.length === 11, nodos = [];
      const fd = (lbl, val, copiable) => {
        if (!val) return null; const f = h('div', 'cj-det'); f.append(h('span', null, lbl), h('b', null, String(val)));
        f.append(copiable ? A.btn('Copiar', () => A.copiar(String(val), lbl + ' copiado'), 'btn btn--chico') : h('i'));
        return f;
      };
      nodos.push(fd(esRuc ? 'RUC' : 'DNI', doc || (o.tipo === 'Factura' ? '' : 'Sin documento (boleta simple)'), !!doc), fd(o.tipo === 'Factura' ? 'Razón social' : 'Nombre', o.razon, true));
      const L = (o.lineas || []).filter(l => Number(l.cantidad) > 0 && Number(l.precio) > 0), tasas = []; L.forEach(l => { if (!tasas.includes(l.tasa)) tasas.push(l.tasa); });
      nodos.push(h('h3', null, 'Productos'), h('p', 'nota', 'En SOL escribe el valor unitario sin IGV (toca el número para copiarlo). SUNAT calcula el IGV y debe llegar al mismo importe.'));
      if (tasas.length > 1 && o.porEmitir) nodos.push(h('p', 'cj-aviso', 'Tiene productos con IGV distinto: SUNAT pide un comprobante por cada tasa. Emite uno por cada grupo.'));
      const tg = { gravada: 0, igv: 0, total: 0 };
      tasas.forEach((t, gi) => {
        const Lt = L.filter(l => l.tasa === t), tot = calcLineas(Lt); tg.gravada += tot.gravada; tg.igv += tot.igv; tg.total += tot.total;
        if (tasas.length > 1) nodos.push(h('b', null, (o.porEmitir ? 'Comprobante ' + (gi + 1) + ' · ' : '') + 'IGV ' + t + '%'));
        nodos.push(A.tabla(['Cant.', 'Descripción', 'V. unit. sin IGV', 'IGV', 'Importe'], Lt.map(l => {
          const vu = valorUnit(Number(l.cantidad), Number(l.precio), Number(l.tasa));
          const d = h('span', 'cj-cp', String(l.descripcion || '').toUpperCase()); d.addEventListener('click', () => A.copiar(String(l.descripcion || '').toUpperCase(), 'Descripción copiada'));
          const v = h('span', 'cj-cp', vu); v.addEventListener('click', () => A.copiar(vu, 'Valor sin IGV copiado: ' + vu));
          return { celdas: [String(l.cantidad), d, v, l.tasa + '%', C.soles(l._imp)] };
        }), { num: [0, 2, 3, 4] }), h('p', 'nota', 'Op. gravada ' + C.soles(tot.gravada) + ' · IGV ' + C.soles(tot.igv) + ' · Total ' + C.soles(tot.total)));
      });
      if (o.sinDetalle && o.detalleTxt) { const pre = h('pre', null, o.detalleTxt); pre.style.cssText = 'white-space:pre-wrap;font-size:13px'; nodos.push(pre); }
      const total = r2(tg.total) || Number(o.total) || 0;
      nodos.push(fd('Total', C.soles(total)), fd('Correo', o.correo, true), fd('WhatsApp', o.whatsapp, true), fd('Dirección', o.direccion), fd('Pago', o.pago), fd('Pedido', o.pedido), fd('Fecha', o.fecha), fd('Enviado', o.enviado), fd('Respuesta SUNAT', o.sunatTxt), fd('Notas', o.notas));
      const todo = () => {
        const out = [o.tipo.toUpperCase()]; if (doc) out.push((esRuc ? 'RUC: ' : 'DNI: ') + doc); if (o.razon) out.push((o.tipo === 'Factura' ? 'Razón social: ' : 'Nombre: ') + o.razon); out.push('');
        tasas.forEach((t, gi) => { if (tasas.length > 1) out.push('— Comprobante ' + (gi + 1) + ' (IGV ' + t + '%) —'); L.filter(l => l.tasa === t).forEach(l => out.push(l.cantidad + ' x ' + String(l.descripcion || '').toUpperCase() + ' · valor unit. sin IGV ' + valorUnit(Number(l.cantidad), Number(l.precio), Number(l.tasa)) + ' · IGV ' + l.tasa + '%')); });
        out.push('', 'TOTAL: ' + C.soles(total)); if (o.correo) out.push('Correo: ' + o.correo); if (o.whatsapp) out.push('WhatsApp: ' + o.whatsapp); return out.join('\n');
      };
      const v = A.ventana(o.titulo, nodos, [A.btn('Copiar todo', () => A.copiar(todo(), 'Datos copiados'))].concat((extras || []).map(f => f(() => v.cerrar()))).concat([A.btn('Cerrar', () => v.cerrar(), 'btn btn--p')]), true);
    }
    async function verDatos(p) {
      const ref = p.cobro ? { cobro: p.cobro } : p.numero ? { numero: p.numero } : (/^Mesa /.test(p.pedidoRef || '') ? { mesa: String(p.pedidoRef).replace(/^Mesa /, '') } : null);
      try {
        const d = ref ? await A.llamar('datosEmision', [ref, /^(Boleta|Factura)$/.test(p.comprobante) ? p.comprobante : '']) : { lineas: [] }, cli = d.cliente || {};
        const L = (d.lineas || []).map(l => ({ descripcion: l.descripcion, cantidad: Number(l.cantidad), precio: Number(l.precio), tasa: Number(l.tasa) }));
        const t = (p.comprobante || cli.comprobante) === 'Factura' ? 'Factura' : 'Boleta';
        ficha({ titulo: t + ' por emitir · ' + (p.numero ? 'pedido #' + nro(p) : (p.pedidoRef || '')), tipo: t, doc: p.doc || cli.doc || '', razon: p.razon || cli.razon || p.nombre || '', correo: p.correo || cli.correo || '',
          whatsapp: p.telefono || cli.whatsapp || '', direccion: p.direccion || '', pago: p.pago || '', fecha: p.fecha || '', porEmitir: true, lineas: L, sinDetalle: !L.length, detalleTxt: p.detalle || '' }, [
          cerrar => A.btn('Ya lo emití en SOL: anotar serie y número', () => { cerrar(); formulario(p, Object.assign({}, d, { sunat: Object.assign({}, d.sunat || COMP.sunat, { modo: 'apagado' }) })); }),
          cerrar => modoReal() ? A.btn('Emitir en SUNAT', () => { cerrar(); emitir(p); }, 'btn btn--p') : null]);
      } catch (e) { C.toast(e.message); }
    }
    function verComp(c) {
      let L = []; try { L = JSON.parse(c.itemsJson || '[]').map(x => ({ descripcion: x.d, cantidad: Number(x.c), precio: Number(x.p), tasa: Number(x.t) })); } catch (e) { L = []; }
      ficha({ titulo: c.tipo + ' ' + c.codigo + (c.estado === 'Anulado' ? ' · anulado' : c.estado === 'Prueba' ? ' · prueba' : ''), tipo: c.tipo, doc: c.doc, razon: c.razon, correo: c.correo, whatsapp: c.whatsapp, fecha: c.fecha,
        pedido: c.pedido ? (/^\d+$/.test(c.pedido) ? 'Pedido #' + c.pedido : c.pedido) : '', lineas: L, sinDetalle: !L.length, detalleTxt: c.detalle, total: c.total, sunatTxt: c.sunat, enviado: c.enviado, notas: c.notas },
        c.electronico ? [() => A.btn('Imprimir', () => imprimir(c)), () => A.btn('PDF', () => pdf(c))] : []);
    }
    async function emitir(p) {
      p = p || {};
      try {
        await asegurar();
        const ref = p.cobro ? { cobro: p.cobro } : p.numero ? { numero: p.numero } : (/^Mesa /.test(p.pedidoRef || '') ? { mesa: String(p.pedidoRef).replace(/^Mesa /, '') } : null);
        const d = ref ? await A.llamar('datosEmision', [ref, /^(Boleta|Factura)$/.test(p.comprobante) ? p.comprobante : '']) : { lineas: [], sunat: COMP.sunat, cliente: {} };
        formulario(p, d || {});
      } catch (e) { C.toast(e.message); }
    }
    const serieSug = t => { const s = (COMP.series || []).filter(x => x.tipo === t).sort((a, b) => String(b.ultimaFecha).localeCompare(String(a.ultimaFecha)))[0]; return s ? { serie: s.serie, numero: s.siguiente } : { serie: '', numero: '' }; };
    function formulario(p, d) {
      const S = d.sunat || COMP.sunat || { modo: 'apagado' }, electronico = S.modo === 'beta' || S.modo === 'produccion', tRest = Number(S.tasaRestaurante), cli = d.cliente || {};
      const tipo0 = (p.comprobante || cli.comprobante) === 'Factura' ? 'Factura' : 'Boleta', sug = serieSug(tipo0);
      const I = {
        tipo: A.sel([['Boleta', 'Boleta de venta'], ['Factura', 'Factura']], tipo0), doc: A.inp('text', p.doc || cli.doc || ''), razon: A.inp('text', p.razon || cli.razon || p.nombre || ''),
        direccion: A.inp('text', ''), correo: A.inp('email', p.correo || cli.correo || ''), whatsapp: A.inp('tel', p.telefono || cli.whatsapp || ''), serie: A.inp('text', sug.serie), numero: A.inp('number', sug.numero)
      };
      const f = h('div', 'cj-fila');
      f.append(A.campo('Tipo', I.tipo), A.campo('DNI o RUC', I.doc, 'Factura: RUC de 11 dígitos. Boleta: DNI obligatorio si el cobro supera S/ 700.'), A.campo('Nombre o razón social', I.razon),
        A.campo('Dirección del cliente (opcional)', I.direccion), A.campo('Correo del cliente', I.correo), A.campo('WhatsApp del cliente', I.whatsapp));
      const manual = h('div', 'cj-fila'); manual.append(A.campo('Serie (de SOL)', I.serie, 'Ej.: EB01 (boleta) · E001 (factura).'), A.campo('Número que dio SUNAT', I.numero, sug.numero ? 'Sugerido: el último + 1.' : 'Solo el número.'));
      manual.hidden = electronico;
      let L = (d.lineas || []).map(l => ({ descripcion: l.descripcion, cantidad: l.cantidad, precio: l.precio, tienda: l.tienda }));
      if (!L.length) L = [{ descripcion: '', cantidad: 1, precio: '' }];
      const box = h('div', 'cj-lin');
      const esMixta = () => I.tipo.value === 'Boleta' && d.canal === 'mesa' && L.some(l => l.tienda) && L.some(l => !l.tienda);
      function pintarL() {
        box.textContent = ''; L.forEach(l => { l.tasa = I.tipo.value === 'Boleta' && d.canal === 'mesa' && !l.tienda ? tRest : 18; });
        const tot = calcLineas(L);
        const filas = L.map((l, i) => {
          const en = (k, tp) => { const e = A.inp(tp || 'text', l[k] == null ? '' : l[k]); e.addEventListener('change', () => { l[k] = tp === 'number' ? Number(e.value) : e.value; pintarL(); }); return e; };
          return { celdas: [en('cantidad', 'number'), en('descripcion'), en('precio'), l.tasa + '%', Number(l.cantidad) > 0 && Number(l.precio) > 0 ? valorUnit(Number(l.cantidad), Number(l.precio), Number(l.tasa)) : '—', C.soles(l._imp),
            A.btn('Quitar', () => { L.splice(i, 1); if (!L.length) L.push({ descripcion: '', cantidad: 1, precio: '' }); pintarL(); }, 'btn btn--chico')] };
        });
        box.append(A.tabla(['Cant.', 'Descripción', 'Precio unit. (con IGV)', 'IGV', 'V. unit. sin IGV', 'Importe', ''], filas, { num: [4, 5] }),
          A.btn('Agregar línea', () => { L.push({ descripcion: '', cantidad: 1, precio: '' }); pintarL(); }, 'btn btn--chico'), h('p', 'nota', 'Op. gravada ' + C.soles(tot.gravada) + ' · IGV ' + C.soles(tot.igv) + ' · Total ' + C.soles(tot.total)));
        if (esMixta()) box.append(h('p', 'cj-aviso', 'Esta mesa requiere dos boletas. La emisión electrónica genera ambas.'));
      }
      I.tipo.addEventListener('change', pintarL); pintarL();
      const validas = () => L.filter(l => String(l.descripcion || '').trim() && Number(l.cantidad) > 0 && Number(l.precio) > 0);
      const datos = () => { const o = {}; Object.keys(I).forEach(k => { o[k] = I[k].value; }); return o; };
      const textoSol = () => {
        const o = datos(), tot = calcLineas(validas()), out = [o.tipo.toUpperCase() + (o.doc ? ' · ' + (String(o.doc).length === 11 ? 'RUC ' : 'DNI ') + o.doc : '') + (o.razon ? ' · ' + o.razon : '')];
        validas().forEach((l, i) => out.push((i + 1) + ') ' + l.cantidad + ' UNIDAD · ' + String(l.descripcion).toUpperCase() + ' · valor unit. sin IGV ' + valorUnit(Number(l.cantidad), Number(l.precio), Number(l.tasa)) + ' · IGV ' + l.tasa + '% · importe ' + C.soles(l._imp)));
        out.push('Op. gravada ' + C.soles(tot.gravada) + ' · IGV ' + C.soles(tot.igv) + ' · TOTAL ' + C.soles(tot.total)); return out.join('\n');
      };
      const pedidoRef = p.numero ? String(p.numero) : (p.pedidoRef || '');
      const avisos = [];
      if (S.modo === 'beta') avisos.push(h('p', 'cj-aviso', 'MODO PRUEBA: se envía al ambiente de pruebas de SUNAT. No tiene validez tributaria.'));
      if (!electronico) avisos.push(h('p', 'nota', '1) Copia el detalle y emítelo en SOL (el valor unitario ya va sin IGV). 2) Escribe aquí la serie y el número que te dio SUNAT y guarda.'));
      const bGuardar = A.btn(electronico ? 'Lo emití en SOL: registrar' : 'Guardar comprobante', null, electronico ? 'btn' : 'btn btn--p');
      bGuardar.addEventListener('click', async () => {
        if (esMixta()) { C.toast('Usa la emisión electrónica para generar las dos boletas.'); return; }
        if (manual.hidden) { manual.hidden = false; I.serie.focus(); C.toast('Escribe la serie y el número que te dio SOL, y vuelve a guardar.'); return; }
        const o = datos(), tot = calcLineas(validas());
        o.total = tot.total.toFixed(2); o.pedido = pedidoRef; o.detalle = textoSol();
        o.referenciaFiscal = d.cobro ? { cobro: d.cobro } : p.numero ? { numero: p.numero } : null;
        o.items = validas().map(l => ({ descripcion: l.descripcion, cantidad: Number(l.cantidad), precio: Number(l.precio), tasa: Number(l.tasa) }));
        bGuardar.disabled = true;
        try { COMP = await A.llamar('registrarComprobante', [o]); v.cerrar(); exito(COMP.comprobantes[0]); pintar(); } catch (e) { C.toast(String(e.message).replace(/^Error:\s*/, '')); } finally { bGuardar.disabled = false; }
      });
      const bEmitir = electronico ? A.btn(S.modo === 'beta' ? 'Emitir prueba en SUNAT' : 'Emitir en SUNAT', null, 'btn btn--p') : null;
      if (bEmitir) bEmitir.addEventListener('click', async () => {
        const o = datos(), Lv = validas();
        if (!Lv.length) { C.toast('Agrega al menos un producto con precio.'); return; }
        if (d.canal === 'mesa' && !d.cobro) { C.toast('Cobra la mesa antes de emitir.'); return; }
        const tot = calcLineas(Lv);
        if (!(await A.confirmar('Emitir en SUNAT', (S.modo === 'beta' ? '[PRUEBA] ' : '') + (esMixta() ? '¿Emitir 2 boletas' : '¿Emitir ' + o.tipo.toUpperCase()) + ' por ' + C.soles(tot.total) + ' en total?', 'Emitir'))) return;
        o.items = Lv.map(l => ({ descripcion: l.descripcion, cantidad: Number(l.cantidad), precio: Number(l.precio) })); o.pedido = pedidoRef; o.cobro = d.cobro || '';
        bEmitir.disabled = true; bEmitir.textContent = 'Enviando a SUNAT…';
        try {
          const r = await A.llamar('emitirElectronico', [o]); COMP = r.lista;
          if (!r.ok) { pintar(); const em = (r.cpes || []).filter(c => c.ok).map(c => c.serie + '-' + c.numero); throw new Error((em.length ? 'Emitidos ' + em.join(', ') + '. ' : '') + r.error); }
          v.cerrar(); exitoE(r); pintar();
        } catch (e) { C.toast(String(e.message).replace(/^Error:\s*/, '')); bEmitir.disabled = false; bEmitir.textContent = S.modo === 'beta' ? 'Emitir prueba en SUNAT' : 'Emitir en SUNAT'; }
      });
      const v = A.ventana((electronico ? 'Emitir boleta o factura' : 'Boleta o factura (SOL)') + (pedidoRef ? ' · ' + (p.numero ? 'pedido #' + nro(p) : pedidoRef) : ''), avisos.concat([f, manual, box]),
        [A.btn('Copiar detalle para SOL', () => A.copiar(textoSol(), 'Detalle copiado (valor unitario sin IGV)')), A.btn('Cancelar', () => v.cerrar()), bGuardar, bEmitir], true);
    }
    function exito(c) {
      const v = A.ventana(c.tipo + ' ' + c.codigo + ' registrada', [h('p', null, (c.razon || 'Cliente') + (c.doc ? ' · ' + c.doc : '') + ' · ' + C.soles(c.total)), h('p', 'nota', 'Ahora envíasela al cliente. Al abrir WhatsApp o el correo, adjunta el PDF que descargaste de SUNAT.')],
        [c.whatsapp ? A.btn('Enviar por WhatsApp', () => enviar(c, 'wa')) : null, c.correo ? A.btn('Enviar por correo', () => enviar(c, 'correo')) : null, A.btn('Listo', () => v.cerrar(), 'btn btn--p')]);
    }
    function exitoE(r) {
      const c = r.comprobante, seg = (r.cpes || [])[1];
      const v = A.ventana(c.tipo + ' ' + c.codigo + (c.modo === 'produccion' ? ' aceptada por SUNAT' : ' · prueba aceptada por SUNAT (sin validez)'), [
        h('p', null, (c.razon || 'Clientes varios') + (c.doc ? ' · ' + c.doc : '') + ' · ' + C.soles(c.total)),
        r.observaciones && r.observaciones.length ? h('p', 'nota', 'Observaciones de SUNAT: ' + r.observaciones.join(' · ')) : null,
        seg ? (() => { const x = h('p', 'nota'); x.append(document.createTextNode(seg.tipo + ' ' + seg.serie + '-' + seg.numero + ' · ' + C.soles(seg.total) + ' · '), A.btn('PDF', () => pdf(seg), 'btn btn--chico')); return x; })() : null],
        [A.btn('Imprimir', () => htmlImprimir(r.html)), A.btn('PDF', () => pdf(c)), c.whatsapp ? A.btn('WhatsApp', () => enviar(c, 'wa')) : null, c.correo ? A.btn('Correo', () => enviar(c, 'correo')) : null, A.btn('Listo', () => v.cerrar(), 'btn btn--p')]);
    }
    /* regla automática */
    async function regla() {
      const cu = h('div'); cu.append(A.espera()); const v = A.ventana('Regla automática de comprobantes', [h('p', 'nota', 'Elige qué cobros pasan solos a boleta simple sin DNI (clientes varios). Lo que no entra se emite uno por uno como siempre. Nunca imprime: queda en Comprobantes con su PDF.'), cu], null);
      try {
        const r = await A.llamar('cpeReglaLeer', []); cu.textContent = '';
        const MET = ['Efectivo', 'Yape', 'Plin', 'Tarjeta', 'Transferencia']; let sel = {}, todos = r.cpe_auto_metodos === 'todos', modo = r.cpe_auto_modo || 'lote';
        String(r.cpe_auto_metodos || '').split(',').forEach(m => { m = m.trim(); if (m && m !== 'todos') sel[m] = 1; });
        const chips = h('div', 'seg seg--multi'), segW = h('div');
        const pintChips = () => {
          chips.textContent = '';
          [['todos', 'Todos los cobros']].concat(MET.map(m => [m, m])).forEach(x => {
            const on = x[0] === 'todos' ? todos : (!todos && sel[x[0]]), b = h('button', on ? 'on' : '', x[1]); b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
            b.addEventListener('click', () => { if (x[0] === 'todos') { todos = !todos; if (todos) sel = {}; } else { todos = false; if (sel[x[0]]) delete sel[x[0]]; else sel[x[0]] = 1; } pintChips(); }); chips.append(b);
          });
        };
        const pintSeg = () => { segW.textContent = ''; segW.append(A.seg([['lote', 'Yo los emito en lote'], ['al_cobrar', 'Automático al cobrar']], modo, m => { modo = m; pintSeg(); }, 'Cuándo')); };
        pintChips(); pintSeg();
        const g = A.btn('Guardar regla', null, 'btn btn--p');
        g.addEventListener('click', A.accion(g, async () => { const x = await A.llamar('cpeReglaGuardar', [{ cpe_auto_metodos: todos ? 'todos' : Object.keys(sel).join(','), cpe_auto_modo: modo }]); if (x && x.ok === false) throw new Error(x.error); C.toast('Regla guardada'); v.cerrar(); }));
        cu.append(h('b', null, '¿Qué cobros pasan a comprobante?'), chips, h('b', null, '¿Cuándo?'), segW, h('p', 'nota', 'Por encima de S/ 700 la boleta lleva DNI: esas siempre se emiten una por una. Si no eliges ningún método, no pasa nada solo.'), g);
      } catch (e) { cu.textContent = ''; cu.append(h('p', 'err', String(e.message))); }
    }
    /* configuración SUNAT */
    function cargarForge() {
      if (window.forge) return Promise.resolve(window.forge);
      return new Promise((ok, ko) => {
        const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/forge/1.3.1/forge.min.js';
        s.onload = () => window.forge ? ok(window.forge) : ko(new Error('No se pudo cargar el lector de certificados.'));
        s.onerror = () => ko(new Error('No se pudo cargar el lector de certificados (revisa el internet).')); document.head.append(s);
      });
    }
    async function leerP12(inp, pass) {
      const file = inp.files && inp.files[0]; if (!file) return null;
      if (!pass.value) throw new Error('Escribe la contraseña del certificado.');
      const [forge, buf] = await Promise.all([cargarForge(), new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(new Error('No se pudo leer el archivo.')); r.readAsArrayBuffer(file); })]);
      let bin = ''; new Uint8Array(buf).forEach(b => { bin += String.fromCharCode(b); });
      let p12; try { p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(bin), false, pass.value); } catch (e) { throw new Error(/mac|password|invalid/i.test(String(e && e.message)) ? 'La contraseña del certificado no es correcta.' : 'No se pudo abrir el certificado: ' + (e && e.message || e)); }
      const O = forge.pki.oids, bags = (p12.getBags({ bagType: O.pkcs8ShroudedKeyBag })[O.pkcs8ShroudedKeyBag] || []).concat(p12.getBags({ bagType: O.keyBag })[O.keyBag] || []), key = bags.length ? bags[0].key : null;
      if (!key || !key.n) throw new Error('El archivo no trae la llave privada (descárgalo de nuevo de SUNAT como .p12 o .pfx).');
      const certs = (p12.getBags({ bagType: O.certBag })[O.certBag] || []).map(b => b.cert).filter(Boolean), cert = certs.filter(c => c.publicKey && c.publicKey.n && c.publicKey.n.equals(key.n))[0];
      if (!cert) throw new Error('El certificado no corresponde a la llave del archivo.');
      if (cert.validity.notAfter < new Date()) throw new Error('El certificado está vencido.');
      const pem = forge.pki.privateKeyInfoToPem(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(key))).replace(/\r/g, ''), b64 = forge.util.encode64(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes());
      const cn = cert.subject.getField('CN'), ve = cert.validity.notAfter;
      return { key: pem, cert: b64, info: (cn ? cn.value : 'certificado') + ' · vence ' + ('0' + ve.getDate()).slice(-2) + '/' + ('0' + (ve.getMonth() + 1)).slice(-2) + '/' + ve.getFullYear() };
    }
    function configSunat() {
      const S = COMP.sunat || {}, I = {};
      const defs = [['modo', 'Modo', 'sel', S.modo || 'apagado'], ['ruc', 'RUC'], ['razon', 'Razón social (como en SUNAT)'], ['comercial', 'Nombre comercial'], ['direccion', 'Dirección fiscal'], ['ubigeo', 'Ubigeo', 'Trujillo = 130101'], ['distrito', 'Distrito'], ['provincia', 'Provincia'], ['departamento', 'Departamento'],
        ['serieBoleta', 'Serie de boletas (panel)', 'Distinta a la de SOL (EB01). Ej.: B001'], ['serieFactura', 'Serie de facturas (panel)', 'Distinta a la de SOL (E001). Ej.: F001']];
      const f = h('div', 'cj-fila');
      defs.forEach(d => {
        const i = d[0] === 'modo' ? A.sel([['apagado', 'Apagado (emitir en SOL)'], ['beta', 'Pruebas (ambiente de pruebas de SUNAT)'], ['produccion', 'Real (producción)']], S.modo || 'apagado') : A.inp('text', S[d[0]] == null ? '' : S[d[0]]);
        I[d[0]] = i; f.append(A.campo(d[1], i, d[0] === 'modo' ? '' : d[2]));
      });
      I.usuario = A.inp('text', S.usuario || ''); I.clave = A.inp('password', '', { autocomplete: 'new-password' });
      const f2 = h('div', 'cj-fila'); f2.append(A.campo('Usuario secundario SOL (sin el RUC)', I.usuario), A.campo('Clave del usuario secundario', I.clave, S.tieneClave ? 'Ya guardada. Déjala vacía para no cambiarla.' : 'Todavía no hay clave guardada.'));
      const arch = A.inp('file', null, { accept: '.p12,.pfx' }), pass = A.inp('password', '', { autocomplete: 'new-password' });
      const g = A.btn('Guardar', null, 'btn btn--p');
      const v = A.ventana('Facturación electrónica (SUNAT)', [h('p', 'nota', 'Apagado: se emite en SOL y aquí solo se registra. Pruebas: envía al ambiente de pruebas de SUNAT (sin validez). Real: comprobantes válidos; necesita el certificado digital y el usuario secundario SOL.'), f,
        h('p', 'nota', 'IGV automático: mesa (restaurante) ' + S.tasaRestaurante + '% este año. Tienda, llevar, delivery y factura 18%. Si la mesa tiene productos de Tienda se emiten 2 boletas.'), h('h3', null, 'Solo para modo real'), f2,
        h('p', 'nota', 'Certificado digital: ' + (S.tieneCert ? 'cargado ' + (S.certInfo || '') : 'todavía no cargado')), A.campo((S.tieneCert ? 'Reemplazar certificado' : 'Subir certificado') + ' (.p12 o .pfx)', arch),
        A.campo('Contraseña del certificado', pass, 'No se guarda: solo se usa en este equipo para abrir el archivo.')], [A.btn('Cancelar', () => v.cerrar()), g], true);
      g.addEventListener('click', A.accion(g, async () => {
        const c = await leerP12(arch, pass), o = {}; Object.keys(I).forEach(k => { o[k] = I[k].value; });
        if (c) { o.key = c.key; o.cert = c.cert; o.certInfo = c.info; }
        const s = await A.llamar('guardarSunatConfig', [o]); COMP.sunat = s; pass.value = '';
        C.toast(s && s.tieneCert ? 'Configuración de SUNAT guardada · certificado ' + (s.certInfo || 'cargado') : 'Configuración de SUNAT guardada'); v.cerrar(); pintar();
      }));
    }
    pintarBarra(); cargar();
  };

  /* =========================================================================================
     DELIVERY Y ZONAS — deliveryResumen / deliveryClientes / deliveryCsv
     ========================================================================================= */
  const LEAF = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
  let leafEstado = 0;
  function cargarLeaflet() {
    if (window.L) return Promise.resolve(true);
    if (leafEstado === -1) return Promise.resolve(false);
    return new Promise(ok => {
      let listo = false; const fin = v => { if (listo) return; listo = true; if (!v) leafEstado = -1; ok(v); };
      try {
        const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAF + 'leaflet.css';
        css.integrity = 'sha512-Zcn6bjR/8RZbLEpLIeOwNtzREBAJnUKESxces60Mpoj+2okopSAcSUIUOseddDm0cxnGQzxIR7vJgsLZbdLE3w=='; css.crossOrigin = 'anonymous'; css.referrerPolicy = 'no-referrer'; document.head.append(css);
        const sc = document.createElement('script'); sc.src = LEAF + 'leaflet.js';
        sc.integrity = 'sha512-BwHfrr4c9kmRkLw6iXFdzcdWV/PGkVgiIyIWLLlTSXzWQzxuSg4DiQUCpauz/EWjgk5TYQqX/kvn9pG1NpYfqg=='; sc.crossOrigin = 'anonymous'; sc.referrerPolicy = 'no-referrer';
        sc.onload = () => fin(!!window.L); sc.onerror = () => fin(false); document.head.append(sc); setTimeout(() => fin(!!window.L), 9000);
      } catch (e) { fin(false); }
    });
  }
  const colorZona = i => ['#6a2229', '#2d5d8a', '#a9803f', '#1f7a45', '#6b4fa5', '#b8760b', '#3b4128', '#74665f'][i % 8];
  const horaPico = x => x == null || 0 > x ? '—' : ('0' + x).slice(-2) + ':00';

  V.delivery = function (zona, cab, C) {
    const h = C.h, A = ayudas(C), R = { atajo: '30', desde: sumar(hoyOp(), -29), hasta: hoyOp() };
    let modo = 'puntos', seg = '', rev = false, RES = null, CLI = null, mapa = null, capa = null, seqV = 0;
    const filtros = h('div', 'filtros'), cuerpo = h('div'); zona.append(filtros, cuerpo);
    function filtrar() { filtros.textContent = ''; filtros.append(A.rangoFechas(R, r => { Object.assign(R, r); filtrar(); ver(); })); }
    const csv = tipo => async () => { try { const r = await A.llamar('deliveryCsv', [R.desde, R.hasta, tipo]); A.csv(r.nombre, r.csv); } catch (e) { C.toast(e.message); } };
    async function ver() {
      const mi = ++seqV; cuerpo.textContent = ''; cuerpo.append(A.espera());
      try {
        const [r, c] = await Promise.all([A.llamar('deliveryResumen', [R.desde, R.hasta, false]), A.llamar('deliveryClientes', [R.desde, R.hasta, rev])]);
        if (mi !== seqV) return; RES = r; CLI = c; pintar();
      } catch (e) { if (mi === seqV) A.error(cuerpo, e, ver); }
    }
    function pintar() {
      if (mapa) { try { mapa.remove(); } catch (e) { /* ya quitado */ } mapa = null; capa = null; }
      cuerpo.textContent = ''; const r = RES, k = r.kpis;
      cuerpo.append(h('p', 'nota', 'Pedidos de delivery con ubicación guardada. Los puntos del mapa se redondean (unos 110 m) para no mostrar la casa exacta. Solo el administrador ve esto.'));
      const kp = h('section', 'kpis');
      kp.append(A.kpi('Pedidos delivery', String(k.pedidos)), A.kpi('Ventas', C.soles(k.ventas)), A.kpi('Ticket promedio', C.soles(k.ticket)), A.kpi('Delivery cobrado', C.soles(k.costoCobrado)),
        A.kpi('Clientes', String(k.clientes), k.clientesNuevos + ' nuevos'), A.kpi('Con ubicación', fmtN(k.conCoordenadasPct) + '%', 'de los pedidos'), A.kpi('Zona principal', k.zonaTop || '—'));
      cuerpo.append(kp);
      const tm = A.tarj('Mapa'), info = h('p', 'nota'), cont = h('div', 'cj-mapa'); cont.setAttribute('role', 'img'); cont.setAttribute('aria-label', 'Mapa de pedidos de delivery');
      const segW = h('div'); const pSeg = () => { segW.textContent = ''; segW.append(A.seg([['puntos', 'Puntos'], ['calor', 'Calor'], ['zonas', 'Zonas']], modo, m => { modo = m; pSeg(); dibujar(); }, 'Modo del mapa')); }; pSeg();
      tm.append(segW, info, cont); cuerpo.append(tm);
      const dibujar = async () => {
        const ok = await cargarLeaflet().catch(() => false);
        if (!cont.isConnected) return;
        if (ok) dibLeaflet(cont, info); else dibSvg(cont, info);
      };
      const tz = A.tarj('Ranking de zonas', A.btn('CSV', csv('zonas'), 'btn btn--chico'));
      tz.append(r.zonas.length ? A.tabla(['Zona', 'Pedidos', 'Ventas', 'Delivery cobrado', 'Ticket', 'Clientes', 'Nuevos / recurrentes', 'Hora pico', 'Entrega (min)'], r.zonas.map(z => ({
        celdas: [C.h('b', null, z.k), String(z.pedidos), C.soles(z.ventas) + ' (' + fmtN(z.pctVentas) + '%)', C.soles(z.costo), C.soles(z.ticket), String(z.clientes), z.pedidosNuevos + ' / ' + z.pedidosRecurrentes, horaPico(z.horaPico), z.entregaMin == null ? '—' : fmtN(z.entregaMin)] })), { num: [1, 2, 3, 4, 5] }) : A.vacio('Sin pedidos de delivery en este rango.'));
      cuerpo.append(tz); pintarClientes(); dibujar();
    }
    function dibLeaflet(cont, info) {
      const r = RES;
      if (!mapa) { cont.textContent = ''; mapa = window.L.map(cont, { zoomControl: true }).setView([-8.11, -79.03], 12); window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa); }
      if (capa) capa.remove(); capa = window.L.layerGroup().addTo(mapa);
      const pts = [], zi = {}; r.zonas.forEach((z, i) => { zi[z.k] = i; });
      if (modo === 'zonas') r.zonas.forEach((z, i) => {
        if (z.lat == null || z.lng == null) return;
        const m = window.L.circleMarker([z.lat, z.lng], { radius: 8 + Math.sqrt(z.pedidos) * 4, color: colorZona(i), weight: 2, fillColor: colorZona(i), fillOpacity: 0.35 });
        m.bindTooltip(z.k + ': ' + z.pedidos + ' pedidos · ' + C.soles(z.ventas)); m.addTo(capa); pts.push([z.lat, z.lng]);
      });
      else r.puntos.forEach(p => {
        const m = modo === 'calor' ? window.L.circle([p.lat, p.lng], { radius: 350, stroke: false, fillColor: '#b3261e', fillOpacity: 0.14 }) : window.L.circleMarker([p.lat, p.lng], { radius: 5, color: colorZona(zi[p.z] || 0), weight: 1, fillColor: colorZona(zi[p.z] || 0), fillOpacity: 0.7 });
        if (modo !== 'calor') m.bindTooltip('#' + p.n + ' · ' + p.z + ' · ' + C.soles(p.t) + ' · ' + p.d);
        m.addTo(capa); pts.push([p.lat, p.lng]);
      });
      info.textContent = pts.length ? (modo === 'zonas' ? r.zonas.length + ' zonas' : r.puntos.length + ' pedidos con ubicación') : 'Todavía no hay pedidos con ubicación en este rango.';
      setTimeout(() => { try { mapa.invalidateSize(); if (pts.length) mapa.fitBounds(pts, { padding: [24, 24], maxZoom: 15 }); } catch (e) { /* mapa aún no visible */ } }, 80);
    }
    function dibSvg(cont, info) {
      const r = RES; if (mapa) { try { mapa.remove(); } catch (e) { /* ya quitado */ } mapa = null; } cont.textContent = '';
      const items = modo === 'zonas' ? r.zonas.filter(z => z.lat != null).map((z, i) => ({ lat: z.lat, lng: z.lng, rad: 8 + Math.sqrt(z.pedidos) * 4, c: colorZona(i), t: z.k + ': ' + z.pedidos + ' pedidos' }))
        : r.puntos.map(p => ({ lat: p.lat, lng: p.lng, rad: modo === 'calor' ? 14 : 4, c: modo === 'calor' ? '#b3261e' : '#6a2229', op: modo === 'calor' ? 0.15 : 0.7, t: '#' + p.n + ' ' + p.z }));
      if (!items.length) { cont.append(h('p', 'nota', 'Todavía no hay pedidos con ubicación en este rango.')); info.textContent = ''; return; }
      const la = items.map(x => x.lat), lo = items.map(x => x.lng), mnLa = Math.min(...la), mxLa = Math.max(...la), mnLo = Math.min(...lo), mxLo = Math.max(...lo);
      const k = Math.cos((mnLa + mxLa) / 2 * Math.PI / 180), W = 800, H = 440, pad = 30, an = Math.max((mxLo - mnLo) * k, 0.002), al = Math.max(mxLa - mnLa, 0.002), esc = Math.min((W - 2 * pad) / an, (H - 2 * pad) / al);
      const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      items.forEach(x => {
        const c = document.createElementNS(NS, 'circle'), t = document.createElementNS(NS, 'title');
        c.setAttribute('cx', (W / 2 + ((x.lng - (mnLo + mxLo) / 2) * k) * esc).toFixed(1)); c.setAttribute('cy', (H / 2 - (x.lat - (mnLa + mxLa) / 2) * esc).toFixed(1));
        c.setAttribute('r', x.rad); c.setAttribute('fill', x.c); c.setAttribute('fill-opacity', x.op || 0.4); c.setAttribute('stroke', x.c); t.textContent = x.t; c.append(t); svg.append(c);
      });
      cont.append(svg); info.textContent = 'Mapa simple (no se pudo cargar el mapa de calles). Norte arriba.';
    }
    /* clientes de delivery */
    let tablaCli = null, infoCli = null, qCli = '';
    function pintarClientes() {
      const c = CLI, s = c.resumen, t = A.tarj('Clientes de delivery');
      const kp = h('section', 'kpis');
      kp.append(A.kpi('Clientes', String(s.clientes)), A.kpi('Recompra', fmtN(s.recompraPct) + '%', 'Con 2 o más pedidos'), A.kpi('Pedidos por cliente', fmtN(s.pedidosPorCliente)), A.kpi('Gasto por cliente', C.soles(s.gastoPorCliente)),
        A.kpi('Días entre pedidos', s.diasEntrePedidos == null ? '—' : fmtN(s.diasEntrePedidos)), A.kpi('Top 10% de clientes', fmtN(s.top10pctGasto) + '%', 'de las ventas'));
      t.append(kp);
      const segs = h('div', 'seg seg--multi'); const pSegs = () => {
        segs.textContent = ''; [['', 'Todos (' + c.total + ')']].concat(c.segmentos.map(x => [x.k, x.k + ' (' + x.clientes + ')'])).forEach(x => { const b = h('button', seg === x[0] ? 'on' : '', x[1]); b.type = 'button'; b.addEventListener('click', () => { seg = x[0]; pSegs(); tabla(); }); segs.append(b); });
      }; pSegs();
      const q = A.inp('search', qCli, { placeholder: 'Buscar por nombre, zona o producto', 'aria-label': 'Buscar cliente' }); q.className = 'fecha'; q.style.minWidth = '220px'; let tq;
      q.addEventListener('input', () => { clearTimeout(tq); tq = setTimeout(() => { qCli = q.value; tabla(); }, 200); });
      const bar = h('div', 'cj-barra');
      const bRev = A.btn(rev ? 'Ocultar teléfonos y direcciones' : 'Mostrar teléfonos y direcciones', null);
      bRev.addEventListener('click', async () => {
        bRev.disabled = true; const nuevo = !rev;
        try { CLI = await A.llamar('deliveryClientes', [R.desde, R.hasta, nuevo]); rev = nuevo; pintar(); } catch (e) { C.toast(e.message); bRev.disabled = false; }
      });
      bar.append(q, bRev, A.btn('Exportar clientes (CSV)', csv('clientes')), A.btn('Exportar puntos (CSV)', csv('puntos')));
      infoCli = h('p', 'nota'); tablaCli = h('div');
      t.append(segs, bar, infoCli, tablaCli, h('p', 'nota', 'RFM: R = qué tan reciente compró, F = cuántas veces, M = cuánto gastó (5 es lo mejor, comparado con los demás clientes del rango). «En riesgo»: compró 2 o más veces y lleva mucho más tiempo sin pedir que su ritmo habitual.'));
      cuerpo.append(t); tabla();
    }
    function tabla() {
      const c = CLI, q = qCli.trim().toLowerCase(); tablaCli.textContent = '';
      const lista = c.clientes.filter(x => (!seg || x.segmento === seg) && (!q || (x.nombre + ' ' + x.zona + ' ' + x.top.join(' ')).toLowerCase().includes(q)));
      infoCli.textContent = c.total + ' cliente(s) con pedidos en el rango' + (c.total > c.mostrados ? ' (se muestran los ' + c.mostrados + ' que más gastaron)' : '') + (c.revelado ? '. Teléfonos y direcciones visibles.' : '. Teléfonos enmascarados; usa «Mostrar» para verlos.');
      if (!lista.length) { tablaCli.append(A.vacio('Sin clientes para este filtro.')); return; }
      tablaCli.append(A.tabla(['Cliente', 'Teléfono', 'Dirección reciente', 'Zona', 'Pedidos', 'Gasto', 'Ticket', 'Última compra', 'Cada (días)', 'Lo que más pide', 'RFM', 'Segmento'], lista.map(x => ({
        celdas: [C.h('b', null, x.nombre), x.tel, x.direccion || (c.revelado ? '' : '—'), x.zona, String(x.pedidos), C.soles(x.gasto), C.soles(x.ticket), x.ultimo + ' (hace ' + x.recencia + ' d)', x.frecuencia == null ? '—' : fmtN(x.frecuencia), x.top.join(', ') || '—', x.R + '-' + x.F + '-' + x.M, x.segmento] })), { num: [4, 5, 6, 8] }));
    }
    filtrar(); ver();
  };

  /* =========================================================================================
     AJUSTES DE COCINA — cocinaConfigListar / cocinaTiempos / cocinaConfigGuardar / cocinaArea*
     ========================================================================================= */
  V.cocinaCfg = function (zona, cab, C) {
    const h = C.h, A = ayudas(C), cuerpo = h('div'); zona.append(cuerpo);
    let D = null, T = null, reglas = {}, dias = 14, filtro = '';
    const tk = (s, i) => (s.area === '' ? 'ninguna' : s.area);
    function aplicar(d) { D = d; reglas = {}; d.secciones.forEach(s => { if (s.propia) reglas['seccion|' + s.id] = tk(s); }); d.productos.forEach(p => { if (p.propia) reglas['producto|' + p.id] = tk(p); }); }
    async function cargar() {
      if (!D) { cuerpo.textContent = ''; cuerpo.append(A.espera()); }
      try { aplicar(await A.llamar('cocinaConfigListar', [])); T = await A.llamar('cocinaTiempos', [dias]); pintar(); } catch (e) { A.error(cuerpo, e, cargar); }
    }
    const recargar = x => { if (x && x.areas) { aplicar(x); pintar(); } else cargar(); };
    const opArea = (conNinguna) => D.areas.map(a => [a.id, a.nombre]).concat(conNinguna ? [['ninguna', 'Ninguna (no va a cocina)']] : []);
    function selArea(valor, cb, extra) {
      const s = A.sel((extra ? [['', extra]] : []).concat(opArea(true)), valor); s.setAttribute('aria-label', 'Área'); s.addEventListener('change', () => cb(s.value)); return s;
    }
    function pintar() {
      cuerpo.textContent = ''; const d = D, aj = d.ajustes;
      cuerpo.append(areas());
      const ticket = A.sel([['SEPARADO', 'Un ticket por área (recomendado)'], ['UNICO', 'Un solo ticket, con encabezado de cada área'], ['ANTERIOR', 'Como antes (un ticket por sección)']], aj.ticket);
      const tarde = A.inp('number', aj.tarde, { min: '5', max: '240' }), lm = A.inp('number', aj.listoMin, { min: '1', max: '180' });
      const vn = A.sel([['NO', 'No: solo los confirmados'], ['SI', 'Sí: también los nuevos con pago al día']], aj.verNuevos ? 'SI' : 'NO'), ad = A.sel(d.areas.map(a => [a.id, a.nombre]), aj.areaDefecto);
      const t = A.tarj('Cómo se imprime y se ve en cocina'), f = h('div', 'cj-fila');
      f.append(A.campo('Comanda impresa', ticket), A.campo('Minutos para marcar «tarde» (rojo)', tarde), A.campo('Minutos que un «Listo» sigue en pantalla', lm), A.campo('Pedidos «Nuevo» en la pantalla de cocina', vn), A.campo('Área para secciones nuevas', ad));
      const g = A.btn('Guardar áreas y ajustes', null, 'btn btn--p');
      g.addEventListener('click', A.accion(g, async () => {
        const filas = Object.keys(reglas).map(k => { const p = k.split('|'); return { tipo: p[0], clave: p.slice(1).join('|'), area: reglas[k] }; });
        await A.llamar('cocinaConfigGuardar', [filas, { ticket: ticket.value, tarde: Number(tarde.value), listoMin: Number(lm.value), verNuevos: vn.value === 'SI', areaDefecto: ad.value }]); C.toast('Cocina guardada.'); cargar();
      }));
      t.append(f, h('p', 'nota', 'Las pantallas de cocina usan el enlace del rol «cocina» (Personal). Si la persona tiene áreas asignadas solo ve esas; si no tiene, ve todas.'), g); cuerpo.append(t);
      /* secciones → área */
      const ts = A.tarj('Secciones y área', 'Con * = cambiado a mano');
      ts.append(h('p', 'nota', 'Cada producto va al área de su sección. Un producto con nombre «ensalada» va a Bebidas y ensaladas (si esa área existe) salvo que lo cambies abajo.'));
      ts.append(A.tabla(['Sección', 'Área'], d.secciones.map(s => {
        const cur = reglas['seccion|' + s.id], dfl = s.defecto === '' ? 'ninguna' : s.defecto, valor = cur !== undefined ? cur : dfl;
        return { celdas: [C.h(cur !== undefined ? 'b' : 'span', null, s.titulo + (cur !== undefined ? ' *' : '')), selArea(valor, v => { if (dfl === v) delete reglas['seccion|' + s.id]; else reglas['seccion|' + s.id] = v; })] };
      }))); cuerpo.append(ts);
      /* productos con área propia */
      const tp = A.tarj('Productos con área propia'), q = A.inp('search', filtro, { placeholder: 'Buscar producto para cambiarle el área…', 'aria-label': 'Buscar producto' }); q.className = 'fecha'; q.style.minWidth = '260px';
      const lista = h('div');
      const pLista = () => {
        lista.textContent = ''; filtro = q.value; const tq = norm(filtro).trim(), filas = []; let n = 0;
        d.productos.forEach(p => {
          const cur = reglas['producto|' + p.id]; if (!(cur !== undefined || (tq && norm(p.nombre + ' ' + p.seccion).includes(tq)))) return; if (++n > 60) return;
          const valor = cur !== undefined ? cur : tk(p);
          filas.push({ celdas: [C.h(cur !== undefined ? 'b' : 'span', null, p.nombre + ' · ' + p.seccion + (p.pasa ? '' : ' (no pasa por cocina)')), selArea(valor, v => { reglas['producto|' + p.id] = v; pLista(); }, cur !== undefined ? '' : null),
            cur !== undefined ? A.btn('Quitar', () => { delete reglas['producto|' + p.id]; pLista(); }, 'btn btn--chico') : ''] });
        });
        lista.append(filas.length ? A.tabla(['Producto', 'Área', ''], filas) : A.vacio(tq ? 'Sin resultados.' : 'No hay productos con área propia. Busca uno para cambiarle el área.'));
      };
      q.addEventListener('input', pLista); tp.append(q, lista, h('p', 'nota', 'Recuerda pulsar «Guardar áreas y ajustes» arriba.')); cuerpo.append(tp); pLista();
      /* tiempos */
      const dsel = A.seg([['7', '7 días'], ['14', '14 días'], ['30', '30 días']], String(dias), v => { dias = Number(v); cargar(); }, 'Periodo');
      const tt = A.tarj('Tiempos reales por área'); tt.append(dsel);
      tt.append(T.areas.length ? A.tabla(['Área', 'Pedidos', 'Espera', 'Preparación', 'Total', 'El 90 % sale en', 'Pasan de ' + T.umbralTarde + ' min', 'En curso'], T.areas.map(a => ({
        celdas: [a.nombre, String(a.n), a.espera == null ? '—' : a.espera + ' min', a.prep == null ? '—' : a.prep + ' min', a.total == null ? '—' : a.total + ' min', a.p90 == null ? '—' : a.p90 + ' min', a.pctTarde == null ? '—' : a.pctTarde + ' %', String(a.pendientes)] })), { num: [1, 2, 3, 4, 5, 6, 7] }) : A.vacio('Sin datos'));
      tt.append(h('p', 'nota', 'Espera = desde que cocina recibe el pedido hasta que empiezan; Preparación = hasta que lo marcan listo. Salen de lo que marca la pantalla de cocina.')); cuerpo.append(tt);
    }
    function areas() {
      const t = A.tarj('Áreas de cocina'); t.append(h('p', 'nota', 'Cada área es una pantalla de cocina y un ticket aparte. Cambia el nombre y pulsa Guardar: los productos y las personas asignadas se mantienen. El orden es el de las pestañas y los tickets.'));
      D.areas.forEach((a, i) => {
        const nom = A.inp('text', a.nombre, { maxlength: '40', 'aria-label': 'Nombre del área' }), col = A.inp('color', a.color || '#a9803f', { 'aria-label': 'Color de ' + a.nombre });
        const g = A.btn('Guardar', null, 'btn btn--p btn--chico'); g.disabled = true;
        const cambio = () => { g.disabled = nom.value.trim() === a.nombre && col.value === a.color; }; nom.addEventListener('input', cambio); col.addEventListener('input', cambio);
        g.addEventListener('click', async () => { g.disabled = true; try { const x = await A.llamar('cocinaAreaGuardar', [{ id: a.id, nombre: nom.value, color: col.value }]); C.toast(x && nom.value !== a.nombre ? 'Área renombrada: ' + nom.value : 'Área guardada'); recargar(x); } catch (e) { g.disabled = false; C.toast(e.message); } });
        nom.addEventListener('keydown', e => { if (e.key === 'Enter' && !g.disabled) g.click(); });
        const mover = (dir) => async () => { try { recargar(await A.llamar('cocinaAreaMover', [a.id, dir])); } catch (e) { C.toast(e.message); } };
        const sube = A.btn('Subir', mover(-1), 'btn btn--chico'), baja = A.btn('Bajar', mover(1), 'btn btn--chico'), del = A.btn('Borrar', () => borrar(a), 'btn btn--chico btn--mal');
        sube.disabled = i === 0; baja.disabled = i === D.areas.length - 1; del.disabled = D.areas.length === 1; sube.setAttribute('aria-label', 'Subir ' + a.nombre); baja.setAttribute('aria-label', 'Bajar ' + a.nombre); del.setAttribute('aria-label', 'Borrar ' + a.nombre);
        const acc = h('span', 'acc'); acc.append(sube, baja, g, del);
        const fila = h('div', 'cj-area'); fila.append(col, nom, h('span', 'nota', a.productos + ' producto(s) · ' + a.personas + ' persona(s)'), acc); t.append(fila);
      });
      const nn = A.inp('text', '', { placeholder: 'Nueva área (ej.: Postres)', maxlength: '40', 'aria-label': 'Nombre de la nueva área' }), nc = A.inp('color', '#2d5f8a', { 'aria-label': 'Color de la nueva área' });
      const nb = A.btn('Crear área', null, 'btn');
      nb.addEventListener('click', async () => {
        if (!nn.value.trim()) { C.toast('Escribe el nombre del área.'); nn.focus(); return; }
        nb.disabled = true; try { const x = await A.llamar('cocinaAreaGuardar', [{ nombre: nn.value, color: nc.value }]); C.toast('Área creada: ' + nn.value); recargar(x); } catch (e) { nb.disabled = false; C.toast(e.message); }
      });
      nn.addEventListener('keydown', e => { if (e.key === 'Enter') nb.click(); });
      const fn = h('div', 'cj-area'); fn.append(nc, nn, h('span'), nb); t.append(fn); return t;
    }
    function borrar(a) {
      const otras = D.areas.filter(x => x.id !== a.id), s = A.sel(otras.map(x => [x.id, x.nombre]).concat([['ninguna', 'Ninguna (dejan de ir a cocina)']]), otras[0] ? otras[0].id : 'ninguna');
      const b = A.btn('Borrar área', null, 'btn btn--p');
      const v = A.ventana('Borrar el área «' + a.nombre + '»', [h('p', null, 'Tiene ' + a.productos + ' producto(s) y ' + a.personas + ' persona(s) asignadas. Las personas dejan de tener esta área (si no les queda ninguna, ven todas).'), A.campo('¿A qué área pasan sus productos?', s)], [A.btn('Cancelar', () => v.cerrar()), b]);
      b.addEventListener('click', async () => { b.disabled = true; try { const x = await A.llamar('cocinaAreaBorrar', [a.id, s.value]); v.cerrar(); C.toast('Área borrada'); recargar(x); } catch (e) { b.disabled = false; C.toast(e.message); } });
    }
    cargar();
  };
})();
