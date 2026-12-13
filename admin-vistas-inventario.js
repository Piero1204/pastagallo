/* Panel de administración · vistas nativas de Inventario y Carta (12-dic-2026)
   Registra en window.PGA_V (cargar DESPUÉS de admin-vistas.js y ANTES de admin.js):
     insumos, kardex, recetas, compras, tiendaCat, opciones, promos
   Usa exactamente las mismas acciones de servidor que las secciones antiguas (ExtInventarioJs, ExtTiendaJs, Panel.html).
   Los datos siempre se piden frescos al servidor (inventario y carta mueven dinero y stock: nada de caché). */
(function () {
  'use strict';
  var V = window.PGA_V = window.PGA_V || {};

  /* ---------- estilos propios (solo layout; el resto usa las clases de admin.css) ---------- */
  if (!document.getElementById('pgi-css')) {
    var st = document.createElement('style'); st.id = 'pgi-css';
    st.textContent = [
      '.pgi-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px}',
      '.pgi-card{border:1px solid var(--linea,#e5dfd3);border-left:5px solid var(--linea,#e5dfd3);border-radius:12px;background:#fff;padding:12px 14px;display:grid;gap:8px;align-content:start}',
      '.pgi-card.bajo{border-left-color:#d99a1e;background:#fffaf0}.pgi-card.negativo{border-left-color:#c0392b;background:#fff3f1}.pgi-card.ok{border-left-color:#2e7d4f}.pgi-card.off{opacity:.6}',
      '.pgi-top{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.pgi-top b{font-size:17px}',
      '.pgi-big{font-size:22px;font-weight:700}',
      '.pgi-acc{display:flex;flex-wrap:wrap;gap:6px}',
      '.pgi-fila{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end;margin-bottom:10px}',
      '.pgi-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}',
      '.pgi-aviso{border-radius:10px;padding:10px 14px;margin-bottom:12px;background:#fff3f1;border:1px solid #efc2bd;color:#7a1d16;font-weight:600}',
      '.pgi-aviso.suave{background:#fff6dc;border-color:#ecd28c;color:#5b4210}',
      '.pgi-aviso ul{margin:6px 0 0 18px;padding:0;font-weight:400}',
      '.pgi-tw{overflow-x:auto}.pgi-tw table{width:100%;border-collapse:collapse;font-size:14px}',
      '.pgi-tw th,.pgi-tw td{padding:7px 8px;border-bottom:1px solid var(--linea,#e5dfd3);text-align:left;vertical-align:middle}',
      '.pgi-tw th{font-size:12px;color:#6b6258;white-space:nowrap}.pgi-tw td.n,.pgi-tw th.n{text-align:right;white-space:nowrap}',
      '.pgi-neg{color:#c0392b;font-weight:700}',
      '.pgi-lin{border:1px solid var(--linea,#e5dfd3);border-radius:10px;padding:10px;margin-bottom:8px;background:#faf7f0}',
      '.pgi-lin .pgi-fila{margin-bottom:6px}',
      '.pgi-op{display:grid;grid-template-columns:2fr 2fr 1fr auto auto;gap:8px;align-items:center;margin-bottom:6px}',
      '@media(max-width:640px){.pgi-op{grid-template-columns:1fr 1fr}}',
      '.pgi-sub{margin:14px 0 6px;font-size:15px}',
      '.pgi-nota{color:#6b6258;font-size:13px}',
      '.pgi-sem{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}',
      '.pgi-sem>div,.pgi-cal>div{border:1px solid var(--linea,#e5dfd3);border-radius:8px;padding:6px;min-height:54px;background:#fff;font-size:12px}',
      '.pgi-sem>div.cerr,.pgi-cal>div.cerr{background:repeating-linear-gradient(45deg,#f5f1e8,#f5f1e8 6px,#fff 6px,#fff 12px)}',
      '.pgi-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}',
      '.pgi-cal>div{cursor:pointer;min-height:64px}.pgi-cal>div.cab{cursor:default;min-height:0;text-align:center;font-weight:700;border:0;background:none}.pgi-cal>div.fuera{border:0;background:none;cursor:default}',
      '.pgi-cal>div.hoy{outline:2px solid #a9803f}.pgi-cal>div.pas{opacity:.5;cursor:default}',
      '.pgi-chip{display:block;margin-top:3px;padding:2px 6px;border-radius:6px;background:var(--pc,#8a2a2f);color:#fff;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.pgi-chip.ext{background:#fff;color:var(--pc,#8a2a2f);border:1px dashed var(--pc,#8a2a2f)}',
      '@media(max-width:700px){.pgi-sem{grid-template-columns:1fr}}',
      '.pgi-pc{border:1px solid var(--linea,#e5dfd3);border-top:4px solid var(--pc,#8a2a2f);border-radius:12px;background:#fff;padding:12px;display:grid;gap:8px;align-content:start}',
      '.pgi-pc.off{opacity:.6}',
      '.pgi-pc img{width:64px;height:64px;object-fit:cover;border-radius:8px;background:#f1ece2;flex:0 0 auto}',
      '.pgi-dch{display:flex;gap:3px}.pgi-dch i{font-style:normal;width:22px;height:22px;border-radius:50%;background:#eee7d9;color:#8a8070;font-size:11px;display:flex;align-items:center;justify-content:center}.pgi-dch i.si{background:var(--pc,#8a2a2f);color:#fff}',
      '.pgi-checks{display:flex;flex-wrap:wrap;gap:6px 14px}.pgi-checks label{display:flex;gap:6px;align-items:center;font-size:14px}',
      '.pgi-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.pgi-form .anc{grid-column:1/-1}',
      '.pgi-form textarea{min-height:70px}',
      '.pgi-dis{opacity:.6;pointer-events:none}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------- piezas ---------- */
  function n3(n) { return String(Math.round(Number(n || 0) * 1000) / 1000); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : NaN; }
  function msg(e) { return String(e && e.message || e || 'No se pudo completar.'); }
  function ref() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
  function csvDescarga(nombre, filas) {
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + filas.map(function (f) { return f.map(q).join(','); }).join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  }

  function kit(zona, cab, C) {
    var h = C.h, tok = C.token();
    var K = {};
    K.h = h;
    K.vivo = function () { return C.vigente(tok); };
    K.call = function (fn, args) { return C.llamar(fn, args || []); };
    K.btn = function (txt, cls, fn) {
      var b = h('button', cls || 'btn'); b.type = 'button'; b.textContent = txt;
      b.addEventListener('click', function () {
        if (b.disabled) return;
        b.disabled = true;
        var r; try { r = fn(b); } catch (e) { C.toast(msg(e)); b.disabled = false; return; }
        Promise.resolve(r).catch(function (e) { C.toast(msg(e)); }).then(function () { b.disabled = false; });
      });
      return b;
    };
    K.inp = function (tipo, val, attrs) {
      var i = h('input'); i.type = tipo || 'text'; if (val != null) i.value = val;
      Object.keys(attrs || {}).forEach(function (k) { i.setAttribute(k, attrs[k]); }); return i;
    };
    K.sel = function (ops, val) {
      var s = h('select');
      ops.forEach(function (o) { var x = h('option', null, o[1]); x.value = o[0]; if (String(o[0]) === String(val)) x.selected = true; s.appendChild(x); });
      return s;
    };
    K.fld = function (t, el, ayuda) {
      var l = h('label', 'campo'); l.appendChild(h('span', null, t)); l.appendChild(el); if (ayuda) l.appendChild(h('small', null, ayuda)); return l;
    };
    K.chk = function (t, on) {
      var l = h('label', 'inter'), i = h('input'); i.type = 'checkbox'; i.checked = !!on; i.setAttribute('role', 'switch');
      l.appendChild(i); l.appendChild(h('i')); l.appendChild(h('span', null, t)); return { w: l, i: i };
    };
    K.chip = function (t, cls) { return h('span', 'chip' + (cls ? ' ' + cls : ''), t); };
    K.spin = function (caja) { caja.textContent = ''; var d = h('div', 'vacio', 'Cargando…'); if (window.PG_SPINNER) try { window.PG_SPINNER(d); } catch (e) {} caja.appendChild(d); };
    K.err = function (caja, e, reint) {
      caja.textContent = ''; var p = h('div', 'aviso-err'); p.appendChild(h('p', null, msg(e)));
      if (reint) p.appendChild(K.btn('Reintentar', 'btn', reint)); caja.appendChild(p);
    };
    K.aviso = function (t, suave) { var d = h('div', 'pgi-aviso' + (suave ? ' suave' : '')); d.textContent = t; return d; };
    K.tabla = function (cols, filas, num_) {
      var w = h('div', 'pgi-tw'), t = h('table'), th = h('thead'), tr = h('tr');
      cols.forEach(function (c, i) { var e = h('th', num_ && num_.indexOf(i) >= 0 ? 'n' : '', c); tr.appendChild(e); });
      th.appendChild(tr); t.appendChild(th);
      var tb = h('tbody');
      filas.forEach(function (f) {
        var r = h('tr');
        f.forEach(function (v, i) {
          var td = h('td', num_ && num_.indexOf(i) >= 0 ? 'n' : '');
          if (v && v.nodeType) td.appendChild(v); else if (v && typeof v === 'object' && 'txt' in v) { td.textContent = v.txt; if (v.cls) td.className += ' ' + v.cls; } else td.textContent = v == null ? '' : String(v);
          r.appendChild(td);
        });
        tb.appendChild(r);
      });
      t.appendChild(tb); w.appendChild(t); return w;
    };
    K.seg = function (ops, val, fn) {
      var g = h('div', 'seg'); g.setAttribute('role', 'radiogroup');
      ops.forEach(function (o) {
        var b = h('button', o[0] === val ? 'on' : '', o[1]); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', o[0] === val ? 'true' : 'false');
        b.addEventListener('click', function () { if (o[0] !== val) fn(o[0]); }); g.appendChild(b);
      });
      return g;
    };
    /* ventana modal */
    K.vent = function (titulo, nodos, botones) {
      var fondo = h('div', 'vent__fondo'), d = h('div', 'vent vent--ancha'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', titulo);
      var hd = h('div', 'vent__c'); hd.appendChild(h('h2', null, titulo));
      var x = h('button', 'vent__x'); x.type = 'button'; x.setAttribute('aria-label', 'Cerrar'); x.appendChild(C.ico('cerrar')); hd.appendChild(x); d.appendChild(hd);
      var cu = h('div', 'vent__b'); nodos.forEach(function (n) { if (n) cu.appendChild(n); }); d.appendChild(cu);
      var p = h('div', 'vent__p'); d.appendChild(p);
      fondo.appendChild(d); document.body.appendChild(fondo);
      var previo = document.activeElement;
      function cerrar() { fondo.remove(); document.removeEventListener('keydown', tecla); if (previo && previo.focus) try { previo.focus(); } catch (e) {} }
      function tecla(e) { if (e.key !== 'Escape') return; var t = document.querySelectorAll('.vent__fondo'); if (t[t.length - 1] === fondo) { e.stopImmediatePropagation(); cerrar(); } }
      x.addEventListener('click', cerrar); fondo.addEventListener('mousedown', function (e) { if (e.target === fondo) cerrar(); });
      document.addEventListener('keydown', tecla);
      var w = { cerrar: cerrar, cuerpo: cu, pie: p };
      (botones || []).forEach(function (b) { p.appendChild(typeof b === 'function' ? b(w) : b); });
      setTimeout(function () { var f = d.querySelector('input,select,textarea'); if (f) f.focus(); }, 30);
      return w;
    };
    K.cancelar = function (w) { return K.btn('Cancelar', 'btn', function () { w.cerrar(); }); };
    return K;
  }

  /* =====================================================================================
     INSUMOS (Inventario › Insumos) — inventarioListar, inventarioGuardarInsumo, inventarioMovimiento,
     inventarioConfig, inventarioProcesar, inventarioKardex, mermaRegistrar, mermasReporte
     ===================================================================================== */
  var MERMA_T = { vencido: 'Vencido', 'dañado': 'Dañado', desperdicio: 'Desperdicio', consumo_interno: 'Consumo interno', sin_clasificar: 'Sin clasificar' };
  var MERMA_OPS = Object.keys(MERMA_T).filter(function (k) { return k !== 'sin_clasificar'; }).map(function (k) { return [k, MERMA_T[k]]; });
  function rotulo(e) { return e === 'negativo' ? 'Stock negativo' : (e === 'bajo' ? 'Stock bajo' : 'Stock OK'); }

  function pedirInv(K, fn) { return K.call('inventarioListar', []).then(fn); }

  /* Kardex de un insumo (ventana con tabla, lotes y descarga CSV). Compartido por Insumos y Kardex. */
  function abrirKardex(K, C, id) {
    return K.call('inventarioKardex', [id]).then(function (k) {
      var h = K.h, u = k.insumo.unidad;
      var filas = k.filas.slice().reverse().map(function (f) {
        return [f.fecha, f.tipo, f.motivo, f.entrada ? n3(f.entrada) : '', f.salida ? n3(f.salida) : '', f.cu ? C.soles(f.cu) : '', C.soles(f.valor),
          { txt: n3(f.saldo), cls: f.saldo < 0 ? 'pgi-neg' : '' }, C.soles(f.saldoValor)];
      });
      var nodos = [h('p', 'pgi-nota', n3(k.insumo.stock) + ' ' + u + ' · valor ' + C.soles(k.valorizado) + ' · ' + k.total + ' movimiento(s)')];
      if (k.lotes && k.lotes.length) nodos.push(h('p', 'pgi-nota', 'Lotes con saldo: ' + k.lotes.map(function (l) {
        return n3(l.restante) + ' ' + u + ' a ' + C.soles(l.cu) + ' (' + (l.lote ? l.lote + ' · ' : '') + (l.vence ? 'vence ' + l.vence : 'sin vencimiento') + ')';
      }).join(' · ')));
      var cont = h('div'); cont.style.maxHeight = '55vh'; cont.style.overflow = 'auto';
      cont.appendChild(K.tabla(['Fecha', 'Tipo', 'Motivo', 'Entra', 'Sale', 'C. unit.', 'Valor', 'Saldo', 'Saldo S/'], filas, [3, 4, 5, 6, 7, 8]));
      nodos.push(cont);
      K.vent('Kardex · ' + k.insumo.nombre, nodos, [
        K.btn('Descargar Excel (CSV)', 'btn', function () {
          var L = [['Fecha', 'Tipo', 'Motivo', 'Entrada', 'Salida', 'Costo unit.', 'Valor', 'Saldo', 'Saldo valorizado']];
          k.filas.forEach(function (f) { L.push([f.fecha, f.tipo, f.motivo, f.entrada, f.salida, f.cu, f.valor, f.saldo, f.saldoValor]); });
          csvDescarga('kardex-' + k.insumo.nombre.replace(/[^A-Za-z0-9]+/g, '-') + '.csv', L);
        }),
        function (w) { return K.btn('Cerrar', 'btn btn--p', function () { w.cerrar(); }); }
      ]);
    });
  }

  V.insumos = function (zona, cab, C) {
    var K = kit(zona, cab, C), h = K.h, D = null, tab = 'insumos';
    var barra = h('div', 'pgi-barra'), cuerpo = h('div'); zona.appendChild(barra); zona.appendChild(cuerpo);

    function cargar() {
      if (!D) K.spin(cuerpo);
      return pedirInv(K, function (r) {
        if (!K.vivo()) return;
        D = r; pintar();
        var p = r.proceso;
        if (p && p.activo && p.movimientos) C.toast('Inventario: se descontaron ' + p.descontados + ' pedido(s) confirmado(s)' + (p.devueltos ? ' y se devolvieron ' + p.devueltos : '') + '.');
      }).catch(function (e) { if (K.vivo() && !D) K.err(cuerpo, e, cargar); else if (K.vivo()) C.toast(msg(e)); });
    }

    function pintar() {
      barra.textContent = ''; cuerpo.textContent = '';
      barra.appendChild(K.seg([['insumos', 'Insumos'], ['mermas', 'Mermas']], tab, function (t) { tab = t; pintar(); }));
      barra.appendChild(K.btn('Nuevo insumo', 'btn btn--p', function () { formInsumo(null); }));
      var auto = K.chk('Descontar solo al confirmar pedidos', D.descuentoAuto);
      auto.w.title = 'Al confirmarse un pedido, descuenta los insumos de su receta. Nunca bloquea una venta.';
      auto.i.addEventListener('change', function () {
        K.call('inventarioConfig', [{ descuentoAuto: auto.i.checked }]).then(function (x) {
          D.descuentoAuto = x.descuentoAuto;
          C.toast(x.descuentoAuto ? 'Descuento automático encendido: cuenta los pedidos desde ahora.' : 'Descuento automático apagado.');
        }).catch(function (e) { auto.i.checked = !auto.i.checked; C.toast(msg(e)); });
      });
      barra.appendChild(auto.w);
      barra.appendChild(K.btn('Días de aviso de vencimiento', 'btn', function () {
        var d = window.prompt('Días de anticipación (0 a 365)', D.vencimientoDias);
        if (d === null) return;
        return K.call('inventarioConfig', [{ vencimientoDias: d }]).then(cargar);
      }));
      barra.appendChild(K.btn('Revisar pedidos ahora', 'btn', function () {
        return K.call('inventarioProcesar', []).then(function (p) {
          C.toast(p.activo ? 'Revisados los pedidos: ' + p.movimientos + ' movimiento(s) nuevo(s).' : 'El descuento automático está apagado.'); return cargar();
        });
      }));
      /* avisos */
      var alertas = D.insumos.filter(function (i) { return i.activo && i.estado !== 'ok'; });
      if (alertas.length) cuerpo.appendChild(K.aviso('Por reponer: ' + alertas.map(function (i) { return i.nombre + ' (' + n3(i.stock) + ' ' + i.unidad + ')'; }).join(' · ')));
      var venc = D.insumos.filter(function (i) { return i.activo; }).concat(D.productosStock || []).reduce(function (a, i) {
        return a.concat((i.vencimientos || []).map(function (l) { return i.nombre + ' · ' + n3(l.restante) + ' ' + i.unidad + (l.lote ? ' · lote ' + l.lote : '') + ' · ' + l.vence; }));
      }, []);
      if (venc.length) {
        var av = K.aviso('Vencimientos'); var ul = h('ul'); venc.forEach(function (x) { ul.appendChild(h('li', null, x)); }); av.appendChild(ul); cuerpo.appendChild(av);
      }
      if (tab === 'insumos') pintarInsumos(); else pintarMermas();
    }

    function pintarInsumos() {
      if (D.valor && D.valor.total) cuerpo.appendChild(h('p', 'pgi-nota', 'Valor del inventario: ' + C.soles(D.valor.total)));
      if (!D.insumos.length) { cuerpo.appendChild(h('p', 'vacio', 'Aún no hay insumos. Usa «Nuevo insumo» para crear el primero (harina, queso, tomate…).')); return; }
      var g = h('div', 'pgi-grid');
      D.insumos.forEach(function (i) {
        var c = h('div', 'pgi-card ' + i.estado + (i.activo ? '' : ' off'));
        var top = h('div', 'pgi-top'); top.appendChild(h('b', null, i.nombre)); top.appendChild(K.chip(rotulo(i.estado), i.estado === 'ok' ? 'ok' : i.estado === 'bajo' ? 'aviso' : 'mal'));
        if (!i.activo) top.appendChild(K.chip('Inactivo')); c.appendChild(top);
        var d = h('div'); d.appendChild(h('span', 'pgi-big', n3(i.stock) + ' ' + i.unidad));
        d.appendChild(h('span', 'pgi-nota', '  mínimo ' + n3(i.minimo) + (i.costo != null ? ' · costo ' + C.soles(i.costo) : '') + (D.valor && D.valor.porInsumo && D.valor.porInsumo[i.id] ? ' · valor ' + C.soles(D.valor.porInsumo[i.id]) : '')));
        c.appendChild(d);
        var a = h('div', 'pgi-acc');
        [['entrada', 'Entrada'], ['salida', 'Salida'], ['merma', 'Merma'], ['ajuste', 'Contar']].forEach(function (x) {
          a.appendChild(K.btn(x[1], 'btn', function () { formMov(i, x[0]); }));
        });
        a.appendChild(K.btn('Editar', 'btn', function () { formInsumo(i); }));
        a.appendChild(K.btn('Kardex', 'btn', function () { return abrirKardex(K, C, i.id); }));
        c.appendChild(a); g.appendChild(c);
      });
      cuerpo.appendChild(g);
    }

    function formInsumo(i) {
      var nuevo = !i; i = i || {};
      var nom = K.inp('text', i.nombre || '', { maxlength: 80 }), uni = K.inp('text', i.unidad || '', { maxlength: 12, placeholder: 'kg, g, L, ml, unid' });
      var sto = K.inp('text', '', { inputmode: 'decimal', placeholder: '0' }), min = K.inp('text', i.minimo != null ? n3(i.minimo) : '', { inputmode: 'decimal' });
      var cos = K.inp('text', i.costo != null ? String(i.costo) : '', { inputmode: 'decimal', placeholder: 'opcional' }), not = K.inp('text', i.notas || '', { maxlength: 200 });
      var act = K.chk('Activo (si lo desactivas, deja de dar alertas)', i.activo !== false);
      var f = h('div', 'pgi-fila'); f.appendChild(K.fld('Nombre', nom)); f.appendChild(K.fld('Unidad', uni));
      if (nuevo) f.appendChild(K.fld('Stock inicial', sto));
      f.appendChild(K.fld('Mínimo (alerta)', min)); f.appendChild(K.fld('Costo por unidad (opcional)', cos)); f.appendChild(K.fld('Notas', not));
      K.vent(nuevo ? 'Nuevo insumo' : 'Editar insumo', [f, nuevo ? null : act.w], [K.cancelar, function (w) {
        return K.btn('Guardar', 'btn btn--p', function () {
          return K.call('inventarioGuardarInsumo', [{ id: i.id || '', nombre: nom.value, unidad: uni.value, stock: sto.value, minimo: min.value, costo: cos.value, notas: not.value, activo: act.i.checked ? 'SI' : 'NO' }])
            .then(function () { C.toast('Insumo guardado.'); w.cerrar(); return cargar(); });
        });
      }]);
    }

    function formMov(i, tipo) {
      var tit = { entrada: 'Entrada (compra o reposición)', salida: 'Salida (uso)', merma: 'Merma (pérdida o vencido)', ajuste: 'Contar: cuánto hay realmente' }[tipo];
      var cant = K.inp('text', '', { inputmode: 'decimal', placeholder: tipo === 'ajuste' ? 'Cantidad contada' : 'Cantidad' });
      var mot = K.inp('text', '', { maxlength: 160, placeholder: tipo === 'merma' || tipo === 'ajuste' ? 'Motivo (obligatorio)' : 'Motivo (opcional)' });
      var mt = tipo === 'merma' ? K.sel(MERMA_OPS, 'vencido') : null;
      var lote = tipo === 'entrada' ? K.inp('text', '', { maxlength: 60 }) : null, vence = lote ? K.inp('date') : null;
      var rf = ref();   // misma referencia en reintentos: el servidor evita duplicar mermas
      var f = h('div', 'pgi-fila'); f.appendChild(K.fld('Cantidad (' + i.unidad + ')', cant)); f.appendChild(K.fld('Motivo', mot));
      if (mt) f.appendChild(K.fld('Tipo de merma', mt)); if (lote) { f.appendChild(K.fld('Lote (opcional)', lote)); f.appendChild(K.fld('Vencimiento (opcional)', vence)); }
      K.vent(tit + ' · ' + i.nombre, [h('p', 'pgi-nota', 'Hay ' + n3(i.stock) + ' ' + i.unidad), f], [K.cancelar, function (w) {
        function guardar() {
          return K.call('inventarioMovimiento', [{ insumo_id: i.id, tipo: tipo, cantidad: cant.value, motivo: mot.value, merma_tipo: mt ? mt.value : '', ref: tipo === 'merma' ? rf : '',
            lote: lote ? lote.value : '', vence: vence ? vence.value : '' }]).then(function (x) {
            C.toast(x.duplicado ? 'La merma ya estaba registrada.' : x.alerta || (x.sinCambio ? 'Sin cambios: el conteo coincide.' : i.nombre + ': ahora hay ' + n3(x.saldo) + ' ' + i.unidad));
            w.cerrar(); return cargar();
          });
        }
        var b = K.btn('Guardar', 'btn btn--p', guardar);
        cant.addEventListener('keydown', function (e) { if (e.key === 'Enter') b.click(); });
        return b;
      }]);
    }

    function pintarMermas() {
      var prods = D.productosStock || [], rf = ref();
      var prod = K.sel([['', 'Elige un producto']].concat(prods.map(function (p) { return [p.id, p.nombre + ' · ' + (p.stock == null ? 'sin conteo' : n3(p.stock) + ' unid')]; })), '');
      var tipo = K.sel(MERMA_OPS, 'vencido'), cant = K.inp('number', '', { min: '1', step: '1' }), mot = K.inp('text', '', { maxlength: 160 });
      var det = h('p', 'pgi-nota'); det.setAttribute('aria-live', 'polite');
      prod.addEventListener('change', function () {
        var p = prods.filter(function (x) { return x.id === prod.value; })[0], l = p && p.lotes || [];
        det.textContent = l.length ? l.map(function (x) { return (x.lote || 'Sin código de lote') + ' · ' + n3(x.restante) + ' unid · ' + (x.vence ? 'vence ' + x.vence : 'sin vencimiento'); }).join(' / ') : '';
      });
      var t1 = h('section', 'tarj'); t1.appendChild(h('div', 'tarj__c')).appendChild(h('h2', null, 'Merma de producto'));
      var f = h('div', 'pgi-fila'); f.appendChild(K.fld('Producto', prod)); f.appendChild(K.fld('Tipo de merma', tipo)); f.appendChild(K.fld('Unidades', cant)); f.appendChild(K.fld('Motivo', mot));
      t1.appendChild(f); t1.appendChild(det);
      t1.appendChild(K.btn('Registrar merma', 'btn btn--p', function () {
        return K.call('mermaRegistrar', [{ stock_id: prod.value, tipo: tipo.value, cantidad: cant.value, motivo: mot.value, ref: rf }]).then(function (x) {
          C.toast(x.duplicado ? 'La merma ya estaba registrada.' : 'Merma registrada.'); return cargar();
        });
      }));
      cuerpo.appendChild(t1);
      var t2 = h('section', 'tarj'); t2.appendChild(h('div', 'tarj__c')).appendChild(h('h2', null, 'Reporte de mermas'));
      var d1 = K.inp('date'), d2 = K.inp('date'), res = h('div'); res.setAttribute('aria-live', 'polite');
      var f2 = h('div', 'pgi-fila'); f2.appendChild(K.fld('Desde', d1)); f2.appendChild(K.fld('Hasta', d2));
      f2.appendChild(K.btn('Consultar', 'btn', function () {
        return K.call('mermasReporte', [{ desde: d1.value, hasta: d2.value }]).then(function (d) {
          res.textContent = ''; res.appendChild(h('p', null, d.filas.length + ' mermas · Costo total ' + C.soles(d.costoTotal)));
          if (d.filas.length) res.appendChild(K.tabla(['Fecha', 'Producto', 'Tipo', 'Cantidad', 'Motivo', 'Responsable', 'Costo'],
            d.filas.map(function (x) { return [x.fecha, x.nombre, MERMA_T[x.tipo] || x.tipo, n3(x.cantidad), x.motivo, x.responsable, C.soles(x.costo)]; }), [3, 6]));
        });
      }));
      t2.appendChild(f2); t2.appendChild(res); cuerpo.appendChild(t2);
    }
    cargar();
  };

  /* =====================================================================================
     KARDEX (Inventario › Kardex = pestaña Movimientos) — inventarioListar (movimientos) + inventarioKardex por insumo
     ===================================================================================== */
  V.kardex = function (zona, cab, C) {
    var K = kit(zona, cab, C), h = K.h, D = null, q = '', ins = '';
    var barra = h('div', 'pgi-barra'), cuerpo = h('div'); zona.appendChild(barra); zona.appendChild(cuerpo);
    function cargar() {
      K.spin(cuerpo);
      return pedirInv(K, function (r) { if (!K.vivo()) return; D = r; pintar(); }).catch(function (e) { if (K.vivo()) K.err(cuerpo, e, cargar); });
    }
    function pintar() {
      barra.textContent = '';
      var s = K.sel([['', 'Kardex de un insumo…']].concat(D.insumos.map(function (i) { return [i.id, i.nombre]; })), ins);
      s.addEventListener('change', function () { var v = s.value; if (!v) return; ins = ''; s.value = ''; abrirKardex(K, C, v).catch(function (e) { C.toast(msg(e)); }); });
      var b = K.inp('search', q, { placeholder: 'Buscar en movimientos…', 'aria-label': 'Buscar' });
      b.addEventListener('input', function () { q = b.value; lista(); });
      barra.appendChild(K.fld('Kardex valorizado (PEPS)', s)); barra.appendChild(b);
      barra.appendChild(K.btn('Actualizar', 'btn', cargar));
      lista();
    }
    function lista() {
      cuerpo.textContent = '';
      var n = q.toLowerCase(), m = D.movimientos.filter(function (x) { return !n || [x.insumo, x.tipo, x.motivo, x.usuario].join(' ').toLowerCase().indexOf(n) >= 0; });
      if (!m.length) { cuerpo.appendChild(h('p', 'vacio', D.movimientos.length ? 'Sin resultados.' : 'Todavía no hay movimientos.')); return; }
      cuerpo.appendChild(K.tabla(['Fecha', 'Insumo', 'Tipo', 'Cantidad', 'Saldo', 'Motivo', 'Quién'], m.map(function (x) {
        return [x.fecha, x.insumo, x.tipo, (x.cantidad > 0 ? '+' : '') + n3(x.cantidad), { txt: n3(x.saldo), cls: x.saldo < 0 ? 'pgi-neg' : '' }, x.motivo, x.usuario];
      }), [3, 4]));
    }
    cargar();
  };

  /* =====================================================================================
     RECETAS — inventarioRecetas, inventarioGuardarReceta
     ===================================================================================== */
  V.recetas = function (zona, cab, C) {
    var K = kit(zona, cab, C), h = K.h, R = null, pid = '', tam = '', lineas = [];
    var cuerpo = h('div'); zona.appendChild(cuerpo);
    function cargar() {
      if (!R) K.spin(cuerpo);
      return K.call('inventarioRecetas', []).then(function (x) { if (!K.vivo()) return; R = x; pintar(); })
        .catch(function (e) { if (K.vivo() && !R) K.err(cuerpo, e, cargar); else if (K.vivo()) C.toast(msg(e)); });
    }
    function elegir(p, t) {
      pid = p; tam = t;
      var ex = R.recetas.filter(function (x) { return x.producto_id === p && x.tamano === t; })[0];
      lineas = ex ? ex.lineas.map(function (l) { return { insumo_id: l.insumo_id, cantidad: n3(l.cantidad) }; }) : [];
    }
    function pintar() {
      cuerpo.textContent = '';
      cuerpo.appendChild(K.aviso('Aquí defines cuánto insumo lleva cada producto que se prepara. Solo aparecen los que pasan por producción; los que se revenden tal cual descuentan su propio stock.', true));
      var sp = K.sel([['', 'Elige un producto']].concat(R.productos.map(function (p) { return [p.id, p.nombre]; })), pid);
      var prod = R.productos.filter(function (p) { return p.id === pid; })[0];
      var st = K.sel([['', 'Todos los tamaños / único']].concat(((prod && prod.tamanos) || []).map(function (t) { return [t, t]; })), tam);
      sp.addEventListener('change', function () { elegir(sp.value, ''); pintar(); });
      st.addEventListener('change', function () { elegir(pid, st.value); pintar(); });
      var f = h('div', 'pgi-fila'); f.appendChild(K.fld('Producto', sp)); f.appendChild(K.fld('Tamaño', st)); cuerpo.appendChild(f);
      if (!pid) return;
      if (!R.insumos.length) { cuerpo.appendChild(h('p', 'vacio', 'Primero crea los insumos.')); return; }
      var caja = h('section', 'tarj');
      lineas.forEach(function (l, k) {
        var s = K.sel([['', 'Insumo']].concat(R.insumos.map(function (i) { return [i.id, i.nombre + ' (' + i.unidad + ')']; })), l.insumo_id);
        s.addEventListener('change', function () { l.insumo_id = s.value; });
        var c = K.inp('text', l.cantidad, { inputmode: 'decimal', placeholder: 'Cantidad por unidad vendida', 'aria-label': 'Cantidad por unidad vendida' });
        c.addEventListener('input', function () { l.cantidad = c.value; });
        var fila = h('div', 'pgi-op'); fila.style.gridTemplateColumns = '2fr 1fr auto'; fila.appendChild(s); fila.appendChild(c);
        var x = h('button', 'btn', 'Quitar'); x.type = 'button'; x.addEventListener('click', function () { lineas.splice(k, 1); pintar(); }); fila.appendChild(x);
        caja.appendChild(fila);
      });
      var a = h('div', 'pgi-acc');
      a.appendChild(K.btn('Agregar insumo', 'btn', function () { lineas.push({ insumo_id: '', cantidad: '' }); pintar(); }));
      a.appendChild(K.btn('Guardar receta', 'btn btn--p', function () {
        return K.call('inventarioGuardarReceta', [{ producto_id: pid, tamano: tam, lineas: lineas }]).then(function () {
          C.toast('Receta guardada.'); var p0 = pid, t0 = tam;
          return K.call('inventarioRecetas', []).then(function (x) { R = x; pid = p0; tam = t0; elegir(p0, t0); pintar(); });
        });
      }));
      caja.appendChild(a);
      caja.appendChild(h('p', 'pgi-nota', 'Cantidad que se gasta por CADA unidad vendida. Dejarla sin insumos y guardar borra la receta.'));
      cuerpo.appendChild(caja);
    }
    cargar();
  };

  /* =====================================================================================
     COMPRAS — comprasListar, registrarCompra, registrarCompraConLotes, comprasPagar, comprasCambiarPago,
     comprasAnular, proveedorGuardar
     ===================================================================================== */
  V.compras = function (zona, cab, C) {
    var K = kit(zona, cab, C), h = K.h, D = null;
    var barra = h('div', 'pgi-barra'), cuerpo = h('div'); zona.appendChild(barra); zona.appendChild(cuerpo);
    function cargar() {
      if (!D) K.spin(cuerpo);
      return K.call('comprasListar', [{}]).then(function (x) { if (!K.vivo()) return; D = x; pintar(); })
        .catch(function (e) { if (K.vivo() && !D) K.err(cuerpo, e, cargar); else if (K.vivo()) C.toast(msg(e)); });
    }
    var CAJAS = [['chica', 'Sale de caja chica'], ['grande', 'Sale de caja grande'], ['ninguna', 'No sale de caja']];
    function pintar() {
      barra.textContent = ''; cuerpo.textContent = '';
      barra.appendChild(K.btn('Registrar compra', 'btn btn--p', function () { formCompra(); }));
      barra.appendChild(K.btn('Nuevo proveedor', 'btn', function () { formProveedor(); }));
      barra.appendChild(K.chip('Deuda con proveedores: ' + C.soles(D.deudaTotal), D.deudaTotal > 0 ? 'aviso' : 'ok'));
      var pend = D.proveedores.filter(function (p) { return p.saldo > 0; });
      if (pend.length) cuerpo.appendChild(K.aviso('Pendiente: ' + pend.map(function (p) { return p.nombre + ' ' + C.soles(p.saldo); }).join(' · '), true));
      if (!D.compras.length) { cuerpo.appendChild(h('p', 'vacio', 'Aún no hay compras registradas.')); return; }
      var g = h('div', 'pgi-grid');
      D.compras.forEach(function (c) {
        var anul = c.estado === 'Anulada', k = h('div', 'pgi-card ' + (anul ? 'off' : (c.saldo > 0 ? 'bajo' : 'ok')));
        var top = h('div', 'pgi-top'); top.appendChild(h('b', null, c.id + ' · ' + (c.proveedor || 'Sin proveedor')));
        top.appendChild(K.chip(anul ? 'Anulada' : c.estado_pago, anul ? '' : (c.saldo > 0 ? 'aviso' : 'ok'))); k.appendChild(top);
        var d = h('div'); d.appendChild(h('span', 'pgi-big', C.soles(c.total)));
        d.appendChild(h('span', 'pgi-nota', '  ' + c.dia + ' · ' + c.metodo + (c.caja_origen ? ' (caja ' + c.caja_origen + ')' : '') + (c.comprobante ? ' · ' + c.comprobante : ''))); k.appendChild(d);
        k.appendChild(h('div', 'pgi-nota', c.items.map(function (x) { return x.nombre + ' ' + n3(x.cantidad) + ' ' + x.unidad; }).join(', ') + (c.saldo > 0 ? ' · Saldo ' + C.soles(c.saldo) : '') + (anul ? ' · ' + c.anuladaMotivo : '')));
        if (!anul) {
          var a = h('div', 'pgi-acc');
          if (c.saldo > 0) a.appendChild(K.btn('Pagar', 'btn', function () { formPago(c); }));
          a.appendChild(K.btn('Cambiar pago', 'btn', function () { formMetodo(c); }));
          a.appendChild(K.btn('Anular', 'btn', function () {
            var mo = window.prompt('Motivo para anular la compra ' + c.id + ' (devuelve el stock y anula su retiro de caja):'); if (!mo) return;
            return K.call('comprasAnular', [c.id, mo]).then(function () { C.toast('Compra anulada.'); return cargar(); });
          }));
          k.appendChild(a);
        }
        g.appendChild(k);
      });
      cuerpo.appendChild(g);
    }
    function formProveedor() {
      var nom = K.inp('text', '', { maxlength: 80 }), ruc = K.inp('text', '', { maxlength: 20 }), tel = K.inp('text', '', { maxlength: 30 }), con = K.inp('text', '', { maxlength: 60 }), not = K.inp('text', '', { maxlength: 200 });
      var f = h('div', 'pgi-fila'); [['Nombre', nom], ['RUC', ruc], ['Teléfono', tel], ['Contacto', con], ['Notas', not]].forEach(function (x) { f.appendChild(K.fld(x[0], x[1])); });
      K.vent('Nuevo proveedor', [f], [K.cancelar, function (w) {
        return K.btn('Guardar', 'btn btn--p', function () {
          return K.call('proveedorGuardar', [{ nombre: nom.value, ruc: ruc.value, telefono: tel.value, contacto: con.value, notas: not.value }])
            .then(function () { C.toast('Proveedor guardado.'); w.cerrar(); return cargar(); });
        });
      }]);
    }
    function formPago(c) {
      var monto = K.inp('text', String(c.saldo), { inputmode: 'decimal' });
      var met = K.sel(['Efectivo', 'Yape', 'Plin', 'Transferencia', 'Tarjeta'].map(function (m) { return [m, m]; }), 'Efectivo');
      var caja = K.sel(CAJAS, 'chica'), comp = K.inp('text', '', { maxlength: 60, placeholder: 'Comprobante (opcional)' });
      var f = h('div', 'pgi-fila'); f.appendChild(K.fld('Monto', monto)); f.appendChild(K.fld('Método', met)); f.appendChild(K.fld('Caja (si es efectivo)', caja)); f.appendChild(K.fld('Comprobante', comp));
      K.vent('Pagar ' + c.id + ' · ' + c.proveedor + ' (saldo ' + C.soles(c.saldo) + ')', [f], [K.cancelar, function (w) {
        return K.btn('Registrar pago', 'btn btn--p', function () {
          return K.call('comprasPagar', [c.id, { monto: monto.value, metodo: met.value, caja_origen: caja.value, comprobante: comp.value }])
            .then(function () { C.toast('Pago registrado.'); w.cerrar(); return cargar(); });
        });
      }]);
    }
    function formMetodo(c) {
      var actual = c.metodo === 'Efectivo' ? 'Efectivo|' + (c.caja_origen || 'ninguna') : c.metodo;
      var sel = K.sel([['Efectivo|chica', 'Efectivo · caja chica'], ['Efectivo|grande', 'Efectivo · caja grande'], ['Efectivo|ninguna', 'Efectivo · sin retiro de caja'],
        ['Yape', 'Yape'], ['Plin', 'Plin'], ['Transferencia', 'Transferencia'], ['Tarjeta', 'Tarjeta'], ['Crédito', 'Crédito (queda pendiente)']], actual);
      K.vent('Cambiar pago de ' + c.id + ' · ' + (c.proveedor || 'Sin proveedor') + ' · ' + C.soles(c.total), [
        h('p', 'pgi-nota', 'Ahora: ' + c.metodo + (c.caja_origen ? ' (caja ' + c.caja_origen + ')' : '') + '. Si sale de caja se registra el retiro; si antes salió de caja, ese retiro se anula.'),
        K.fld('Cómo se pagó', sel)], [K.cancelar, function (w) {
        return K.btn('Guardar', 'btn btn--p', function () {
          var v = sel.value.split('|');
          return K.call('comprasCambiarPago', [c.id, { metodo: v[0], caja_origen: v[1] || '', esperado: c.metodo + '|' + (c.caja_origen || '') }]).then(function (x) {
            C.toast(x.sinCambios ? 'Sin cambios.' : 'Pago corregido: ' + x.ahora + '.'); (x.alertas || []).forEach(function (a) { C.toast(a); });
            w.cerrar(); return cargar();
          }).catch(function (e) { if (/cambió mientras/.test(msg(e))) { w.cerrar(); cargar(); } throw e; });
        });
      }]);
    }
    function formCompra() {
      var hoy = D.hoy, fiscal = {}, lineas = [{ insumo_id: '', nombre: '', cantidad: '', unidad: '', costo: '' }], rf = ref();
      var prov = K.sel([['', 'Proveedor']].concat(D.proveedores.filter(function (p) { return p.activo; }).map(function (p) { return [p.id, p.nombre]; })), '');
      var provN = K.inp('text', '', { maxlength: 80, placeholder: 'o escribe uno nuevo' }), fecha = K.inp('date', hoy);
      var met = K.sel(D.metodos.map(function (m) { return [m, m]; }), D.metodos[0]), caja = K.sel(CAJAS, 'chica');
      var comp = K.inp('text', '', { maxlength: 60, placeholder: 'N° de factura o boleta' }), foto = K.inp('text', '', { maxlength: 300, placeholder: 'Enlace o nombre de la foto del comprobante' });
      var otros = K.inp('text', '', { inputmode: 'decimal', placeholder: '0.00' }), vence = K.inp('date'), not = K.inp('text', '', { maxlength: 200 });
      var tipo = K.sel([['', 'Sin comprobante'], ['Factura', 'Factura'], ['Boleta', 'Boleta'], ['Otro', 'Otro']], '');
      var total = h('p', 'pgi-big', 'Total: S/ 0.00');
      function recalcular() {
        var t = (num(otros.value) || 0) + (tipo.value ? (num(fiscal.percepcion) || 0) : 0);
        lineas.forEach(function (l) { t += (num(l.cantidad) || 0) * (num(l.costo) || 0); });
        total.textContent = 'Total: ' + C.soles(t);
      }
      otros.addEventListener('input', recalcular);
      var fisc = h('div', 'pgi-fila'); fisc.style.display = 'none';
      [['RUC emisor', 'ruc', 'numeric'], ['Serie', 'serie', 'text'], ['Número', 'numero', 'numeric'], ['Base gravada', 'opGravadas', 'decimal'], ['IGV desglosado', 'igv', 'decimal'], ['Percepción', 'percepcion', 'decimal']].forEach(function (d) {
        var e = K.inp('text', '', { inputmode: d[2] }); e.addEventListener('input', function () { fiscal[d[1]] = e.value; recalcular(); }); fisc.appendChild(K.fld(d[0], e));
      });
      tipo.addEventListener('change', function () { fiscal.tipoComprobante = tipo.value; fisc.style.display = tipo.value ? '' : 'none'; recalcular(); });
      var filas = h('div');
      function pintarLineas() {
        filas.textContent = '';
        lineas.forEach(function (l, k) {
          var s = K.sel([['', 'Otro (sin stock)']].concat(D.insumos.map(function (i) { return [i.id, i.nombre + ' (' + i.unidad + ')']; }))
            .concat((D.productosStock || []).map(function (p) { return ['stock:' + p.id, p.nombre + (p.tam ? ' · ' + p.tam : '')]; })), l.stock_id ? 'stock:' + l.stock_id : l.insumo_id);
          var nom = K.inp('text', l.nombre, { maxlength: 80, placeholder: 'Nombre si es otro' }), can = K.inp('text', l.cantidad, { inputmode: 'decimal', placeholder: 'Cantidad' });
          var uni = K.inp('text', l.unidad, { maxlength: 12, placeholder: 'Unidad' }), cos = K.inp('text', l.costo, { inputmode: 'decimal', placeholder: 'Unitario con IGV' });
          var sinIgv = K.chk('Sin IGV', l.gravada === false), lote = K.inp('text', l.lote || '', { maxlength: 60 }), cad = K.inp('date', l.vence || '');
          s.addEventListener('change', function () {
            l.stock_id = s.value.indexOf('stock:') === 0 ? s.value.slice(6) : ''; l.insumo_id = l.stock_id ? '' : s.value;
            var i = D.insumos.filter(function (x) { return x.id === l.insumo_id; })[0];
            if (l.stock_id) uni.value = l.unidad = 'unid'; else if (i && !uni.value) uni.value = l.unidad = i.unidad;
          });
          nom.addEventListener('input', function () { l.nombre = nom.value; }); can.addEventListener('input', function () { l.cantidad = can.value; recalcular(); });
          uni.addEventListener('input', function () { l.unidad = uni.value; }); cos.addEventListener('input', function () { l.costo = cos.value; recalcular(); });
          sinIgv.i.addEventListener('change', function () { l.gravada = sinIgv.i.checked ? false : undefined; });
          lote.addEventListener('input', function () { l.lote = lote.value; }); cad.addEventListener('input', function () { l.vence = cad.value; });
          var bx = h('button', 'btn', 'Quitar'); bx.type = 'button';
          bx.addEventListener('click', function () { lineas.splice(k, 1); if (!lineas.length) lineas.push({ insumo_id: '', nombre: '', cantidad: '', unidad: '', costo: '' }); pintarLineas(); recalcular(); });
          var b = h('div', 'pgi-lin'), f1 = h('div', 'pgi-fila'), f2 = h('div', 'pgi-fila');
          f1.appendChild(K.fld('Insumo o presentación', s)); f1.appendChild(K.fld('Nombre', nom)); f1.appendChild(K.fld('Cantidad', can)); f1.appendChild(K.fld('Unidad', uni)); f1.appendChild(K.fld('Costo unitario', cos));
          f2.appendChild(sinIgv.w); f2.appendChild(K.fld('Lote (opcional)', lote)); f2.appendChild(K.fld('Vencimiento (opcional)', cad)); f2.appendChild(bx);
          b.appendChild(f1); b.appendChild(f2); filas.appendChild(b);
        });
      }
      pintarLineas();
      var f = h('div', 'pgi-fila');
      [['Fecha', fecha], ['Proveedor', prov], ['Proveedor nuevo', provN], ['Método de pago', met], ['Si es efectivo', caja], ['Tipo de comprobante', tipo], ['Comprobante (referencia)', comp], ['Foto (enlace)', foto], ['Vence (crédito)', vence], ['Notas', not]]
        .forEach(function (x) { f.appendChild(K.fld(x[0], x[1])); });
      var mas = K.btn('Agregar ítem', 'btn', function () { lineas.push({ insumo_id: '', nombre: '', cantidad: '', unidad: '', costo: '' }); pintarLineas(); });
      K.vent('Registrar compra', [f, fisc, h('p', 'pgi-nota', 'Elige un insumo o una presentación de stock. Ingresa el precio unitario con IGV y sin percepción.'), filas, mas, K.fld('Otros (flete, etc.)', otros), total], [K.cancelar, function (w) {
        return K.btn('Guardar compra', 'btn btn--p', function () {
          var conLote = lineas.some(function (l) { return l.lote || l.vence; });
          var cuerpoC = Object.assign({}, tipo.value ? fiscal : {}, { ref: conLote ? 'panel-' + rf : rf, fecha: fecha.value, proveedor_id: prov.value, proveedor: provN.value, metodo: met.value, caja_origen: caja.value,
            comprobante: comp.value, foto: foto.value, otros: otros.value, vence: vence.value, notas: not.value,
            items: lineas.filter(function (l) { return l.insumo_id || l.stock_id || l.nombre || l.cantidad || l.costo; }) });
          return K.call(conLote ? 'registrarCompraConLotes' : 'registrarCompra', [cuerpoC]).then(function (x) {
            C.toast(x.alertas && x.alertas.length ? x.alertas.join(' ') : 'Compra ' + x.id + ' guardada (' + C.soles(x.total) + ').'); w.cerrar(); return cargar();
          });
        });
      }]);
    }
    cargar();
  };

  /* =====================================================================================
     CATÁLOGO DE TIENDA — tiendaCatalogo, tiendaGuardarProducto (guarda al salir de cada casilla)
     ===================================================================================== */
  V.tiendaCat = function (zona, cab, C) {
    var K = kit(zona, cab, C), h = K.h, L = [], q = '', solo = false;
    zona.appendChild(h('p', 'pgi-nota', 'Marca qué productos se venden en el mostrador y su unidad. El precio de tienda es opcional: vacío = se usa el precio de la carta. Los cambios se guardan al salir de cada casilla.'));
    var barra = h('div', 'pgi-barra'), cuerpo = h('div'); zona.appendChild(barra); zona.appendChild(cuerpo);
    var b = K.inp('search', '', { placeholder: 'Buscar producto…', 'aria-label': 'Buscar producto' }), s = K.chk('Solo los de tienda', false);
    b.addEventListener('input', function () { q = b.value; lista(); }); s.i.addEventListener('change', function () { solo = s.i.checked; lista(); });
    barra.appendChild(b); barra.appendChild(s.w);
    function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    function cargar() {
      K.spin(cuerpo);
      return K.call('tiendaCatalogo', []).then(function (l) { if (!K.vivo()) return; L = l; lista(); }).catch(function (e) { if (K.vivo()) K.err(cuerpo, e, cargar); });
    }
    function lista() {
      cuerpo.textContent = '';
      var n = norm(q), f = L.filter(function (p) { return (!solo || p.vende_tienda) && (!n || norm(p.nombre + ' ' + p.sku + ' ' + p.codigo_barras).indexOf(n) >= 0); });
      if (!f.length) { cuerpo.appendChild(h('p', 'vacio', 'No hay productos con ese filtro.')); return; }
      var filas = f.map(function (p) {
        var chk = K.inp('checkbox'); chk.checked = p.vende_tienda; chk.setAttribute('aria-label', 'En tienda: ' + p.nombre);
        var uni = K.sel(['unid', 'kg', 'g', 'lt'].map(function (u) { return [u, u]; }), p.unidad); uni.setAttribute('aria-label', 'Unidad de ' + p.nombre);
        var pt = K.inp('text', p.precio_tienda === '' ? '' : p.precio_tienda, { inputmode: 'decimal', placeholder: 'igual a carta', 'aria-label': 'Precio de tienda de ' + p.nombre }); pt.style.width = '110px';
        var fila = null;
        function guardar() {
          var datos = { sku: p.sku, codigo_barras: p.codigo_barras, unidad: uni.value, vende_tienda: chk.checked, precio_tienda: pt.value };
          if (fila) fila.style.opacity = '.6';
          K.call('tiendaGuardarProducto', [p.id, datos]).then(function () {
            if (fila) fila.style.opacity = '';
            p.unidad = datos.unidad; p.vende_tienda = datos.vende_tienda; p.precio_tienda = String(datos.precio_tienda).trim();
            C.toast(p.nombre + ' guardado');
          }).catch(function (e) { if (fila) fila.style.opacity = ''; C.toast(msg(e)); cargar(); });
        }
        [chk, uni, pt].forEach(function (x) { x.addEventListener('change', guardar); });
        var nm = h('div'); nm.appendChild(h('b', null, p.nombre)); nm.appendChild(h('div', 'pgi-nota', p.seccion + (p.disponible ? '' : ' · agotado')));
        return [nm, p.tamanos ? p.tamanos : (p.precio === '' ? '—' : C.soles(p.precio)), chk, uni, pt];
      });
      var t = K.tabla(['Producto', 'Precio carta', 'En tienda', 'Unidad', 'Precio tienda'], filas);
      cuerpo.appendChild(t);
    }
    cargar();
  };

  /* =====================================================================================
     OPCIONES Y ADICIONALES — listarOpciones, guardarGrupoOpciones, eliminarGrupoOpciones
     ===================================================================================== */
  function avisarPublicar(C) { C.olvidar('adminCatalogo'); var b = document.getElementById('pga-publicar'); if (b) b.hidden = false; }

  V.opciones = function (zona, cab, C) {
    var K = kit(zona, cab, C), h = K.h, G = null;
    zona.appendChild(h('p', 'pgi-nota', 'Un grupo es una pregunta al cliente (término de la carne, nivel de picante, ingredientes extra…). «Una» = elige solo una opción; «Varias» = puede marcar varias (ej.: ingredientes extra, cada uno con su precio). Asigna los grupos a cada producto desde Carta › Catálogo › Editar.'));
    var barra = h('div', 'pgi-barra'), cuerpo = h('div'); zona.appendChild(barra); zona.appendChild(cuerpo);
    barra.appendChild(K.btn('Nuevo grupo', 'btn btn--p', function () { editar({ tipo: 'una', obligatorio: true, ops: [{ activo: true }] }, true); }));
    function cargar() {
      if (!G) K.spin(cuerpo);
      return K.call('listarOpciones', []).then(function (g) { if (!K.vivo()) return; G = g; pintar(); })
        .catch(function (e) { if (K.vivo() && !G) K.err(cuerpo, e, cargar); else if (K.vivo()) C.toast(msg(e)); });
    }
    function pintar() {
      cuerpo.textContent = '';
      if (!G.length) { cuerpo.appendChild(h('p', 'vacio', 'Todavía no hay grupos de opciones.')); return; }
      var g = h('div', 'pgi-grid');
      G.forEach(function (x) {
        var c = h('div', 'pgi-card'), top = h('div', 'pgi-top'); top.appendChild(h('b', null, x.nombre));
        top.appendChild(K.chip(x.tipo === 'varias' ? 'Varias' : 'Una')); top.appendChild(K.chip(x.obligatorio ? 'Obligatorio' : 'Opcional')); c.appendChild(top);
        c.appendChild(h('div', 'pgi-nota', x.ops.map(function (o) { return o.opcion + (o.precio !== '' && o.precio != null ? ' (+' + C.soles(o.precio) + ')' : '') + (o.activo ? '' : ' [apagada]'); }).join(' · ')));
        c.appendChild(h('div', 'pgi-nota', x.usadoEn && x.usadoEn.length ? 'Usado en: ' + x.usadoEn.slice(0, 8).join(', ') + (x.usadoEn.length > 8 ? '…' : '') : 'Ningún producto lo usa todavía.'));
        var a = h('div', 'pgi-acc'); a.appendChild(K.btn('Editar', 'btn', function () { editar(x, false); }));
        a.appendChild(K.btn('Eliminar', 'btn', function () {
          if (!window.confirm('¿Eliminar el grupo "' + x.nombre + '"? Los productos que lo usen dejarán de preguntar esto.')) return;
          return K.call('eliminarGrupoOpciones', [x.id]).then(function (r) { G = r; avisarPublicar(C); C.toast('Grupo eliminado.'); pintar(); });
        }));
        c.appendChild(a); g.appendChild(c);
      });
      cuerpo.appendChild(g);
    }
    function editar(x, nuevo) {
      var id = K.inp('text', x.id || '', { placeholder: 'ej.: extras-pizza' }); if (!nuevo) id.disabled = true;
      var nom = K.inp('text', x.nombre || ''), en = K.inp('text', x.nombre_en || '');
      var tipo = K.sel([['una', 'Una (elige solo una)'], ['varias', 'Varias (puede marcar varias)']], x.tipo || 'una');
      var obl = K.sel([['SI', 'Sí, obligatorio'], ['NO', 'No, opcional']], x.obligatorio === false ? 'NO' : 'SI');
      var f = h('div', 'pgi-fila'); f.appendChild(K.fld('Código', id)); f.appendChild(K.fld('Nombre que ve el cliente', nom)); f.appendChild(K.fld('Nombre en inglés', en)); f.appendChild(K.fld('Tipo', tipo)); f.appendChild(K.fld('¿Obligatorio?', obl));
      var ops = [], lista = h('div');
      function fila(o) {
        var r = { opcion: K.inp('text', o.opcion || '', { 'aria-label': 'Opción' }), en: K.inp('text', o.opcion_en || '', { 'aria-label': 'Opción en inglés' }),
          pr: K.inp('text', o.precio == null ? '' : o.precio, { inputmode: 'decimal', placeholder: '0', 'aria-label': 'Precio extra' }), act: K.chk('Activa', o.activo !== false) };
        var d = h('div', 'pgi-op'); d.appendChild(r.opcion); d.appendChild(r.en); d.appendChild(r.pr); d.appendChild(r.act.w);
        var q = h('button', 'btn', 'Quitar'); q.type = 'button'; q.addEventListener('click', function () { d.remove(); ops.splice(ops.indexOf(r), 1); }); d.appendChild(q);
        lista.appendChild(d); ops.push(r);
      }
      var cab_ = h('div', 'pgi-op'); ['Opción', 'En inglés', 'Precio extra'].forEach(function (t) { cab_.appendChild(h('small', 'pgi-nota', t)); });
      (x.ops || []).forEach(fila);
      K.vent(nuevo ? 'Nuevo grupo' : 'Editar grupo · ' + x.nombre, [f, cab_, lista, K.btn('Agregar opción', 'btn', function () { fila({ activo: true }); })], [K.cancelar, function (w) {
        return K.btn('Guardar grupo', 'btn btn--p', function () {
          var lst = ops.map(function (r) { return { opcion: r.opcion.value, opcion_en: r.en.value, precio: r.pr.value, activo: r.act.i.checked }; });
          return K.call('guardarGrupoOpciones', [{ id: id.value, nombre: nom.value, nombre_en: en.value, tipo: tipo.value, obligatorio: obl.value === 'SI', ops: lst }])
            .then(function (r) { G = r; avisarPublicar(C); C.toast('Grupo guardado y publicado.'); w.cerrar(); pintar(); });
        });
      }]);
    }
    cargar();
  };

  /* =====================================================================================
     PROMOCIONES Y HORARIOS — listarCarta, listarOpciones, panelInicio, cambiarCampoProducto, cambiarFechaPromo,
     guardarProducto, subirFoto
     ===================================================================================== */
  var DIAS_C = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'], DIAS_N = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'], DIAS_L = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  var ORDEN = [1, 2, 3, 4, 5, 6, 0], COLORES = ['#8a2a2f', '#3b6b4a', '#a9803f', '#2d5d8a', '#6b4fa5', '#b8760b', '#2b8a8a', '#7a3311'];
  function nrm(v) { return String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function diasDe(v) {
    var t = nrm(v).trim(); if (!t || t === 'todos') return null;
    var r = []; t.split(/[\s,;|\/]+/).forEach(function (x) { var i = /^[0-6]$/.test(x) ? +x : DIAS_C.indexOf(x.slice(0, 3)); if (i >= 0 && r.indexOf(i) < 0) r.push(i); }); return r;
  }
  function fechasDe(v) { return String(v || '').split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }); }
  function diaSem(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay(); }
  function promoEnFecha(p, iso) {
    if (p.promo_desde && iso < p.promo_desde) return false;
    if (p.promo_hasta && iso > p.promo_hasta) return false;
    if (fechasDe(p.promo_excluir).indexOf(iso) >= 0) return false;
    if (fechasDe(p.promo_extra).indexOf(iso) >= 0) return true;
    var d = diasDe(p.promo_dias); return d == null || d.indexOf(diaSem(iso)) >= 0;
  }
  function esPromo(p) { return String(p.seccion) === 'promociones' || !!(p.promo_dias || p.promo_desde || p.promo_hasta || p.promo_horas || p.promo_excluir || p.promo_extra); }
  function fmtF(iso) { var p = iso.split('-'); return p[2] + '/' + p[1]; }
  function isoDe(a, m, d) { return a + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + d).slice(-2); }
  function cuandoTxt(p) {
    var d = diasDe(p.promo_dias);
    var t = d == null ? 'Todos los días' : ORDEN.filter(function (x) { return d.indexOf(x) >= 0; }).map(function (x) { return DIAS_N[x].slice(0, 3); }).join(' · ');
    if (p.promo_horas) t += ' · ' + String(p.promo_horas).replace('-', ' a ');
    if (p.promo_desde || p.promo_hasta) t += ' · ' + (p.promo_desde ? 'desde ' + fmtF(p.promo_desde) : '') + (p.promo_hasta ? ' hasta ' + fmtF(p.promo_hasta) : '');
    return t;
  }
  /* reduce la foto a cuadrado (misma regla del panel antiguo: recortar al centro) */
  function reducir(file, max, calidad) {
    return new Promise(function (ok, ko) {
      var r = new FileReader();
      r.onload = function () {
        var img = new Image();
        img.onload = function () {
          var c = document.createElement('canvas'), lado = Math.min(img.width, img.height), sal = Math.min(max, lado), cx;
          c.width = c.height = sal; cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, sal, sal);
          var k = sal / lado, w = img.width * k, hh = img.height * k; cx.drawImage(img, (sal - w) / 2, (sal - hh) / 2, w, hh);
          ok(c.toDataURL('image/jpeg', calidad));
        };
        img.onerror = function () { ko(new Error('No se pudo leer la imagen.')); }; img.src = r.result;
      };
      r.onerror = function () { ko(new Error('No se pudo leer el archivo.')); }; r.readAsDataURL(file);
    });
  }

  V.promos = function (zona, cab, C) {
    var K = kit(zona, cab, C), h = K.h, CA = null, GR = [], INFO = {}, PROMOS = [], MES = null;
    var barra = h('div', 'pgi-barra'), avisos = h('div'), lista = h('div', 'pgi-grid'), sem = h('section', 'tarj'), cal = h('section', 'tarj');
    barra.appendChild(h('span', 'pgi-nota', 'Cada cambio se guarda y se publica en la web. La web muestra sola la promo de cada día.'));
    barra.appendChild(K.btn('Nueva promoción', 'btn btn--p', function () { editarPromo(null); }));
    [barra, avisos, lista, sem, cal].forEach(function (n) { zona.appendChild(n); });
    sem.style.marginTop = cal.style.marginTop = '14px';
    function color(p) { var i = PROMOS.indexOf(p); return COLORES[(i < 0 ? 0 : i) % COLORES.length]; }
    function hoy() { return INFO.hoy || isoDe(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()); }
    function foto(f) {
      if (!f) return ''; if (/^https?:|^data:/.test(f)) return f;
      return INFO.repo ? 'https://raw.githubusercontent.com/' + INFO.repo + '/' + (INFO.rama || 'main') + '/' + f : '';
    }
    function cargar() {
      if (!CA) K.spin(lista);
      return Promise.all([K.call('listarCarta', []), K.call('listarOpciones', []), K.call('panelInicio', [])]).then(function (r) {
        if (!K.vivo()) return; CA = r[0]; GR = r[1]; INFO = r[2] || {};
        PROMOS = CA.productos.filter(esPromo).sort(function (a, b) { return (Number(a.orden) || 0) - (Number(b.orden) || 0); }); pintar();
      }).catch(function (e) { if (K.vivo() && !CA) K.err(lista, e, cargar); else if (K.vivo()) C.toast(msg(e)); });
    }
    function interruptor(p, campo, txt) {
      var s = K.chk(txt, p[campo] === 'SI');
      s.i.addEventListener('change', function () {
        var nuevo = s.i.checked; s.i.disabled = true;
        K.call('cambiarCampoProducto', [p.id, campo, nuevo]).then(function () { p[campo] = nuevo ? 'SI' : 'NO'; avisarPublicar(C); pintar(); })
          .catch(function (e) { s.i.checked = !nuevo; C.toast(msg(e)); }).then(function () { s.i.disabled = false; });
      });
      return s.w;
    }
    function pintar() {
      avisos.textContent = '';
      if (!CA.secciones.some(function (s) { return s.id === 'promociones'; }) || !CA.productos.some(function (p) { return 'promo_dias' in p; }))
        avisos.appendChild(K.aviso('Falta ejecutar la actualización v4 (función actualizarV4 en el editor de Apps Script) para crear las columnas de calendario y los combos.'));
      lista.textContent = '';
      if (!PROMOS.length) lista.appendChild(h('p', 'vacio', 'Todavía no hay promociones. Crea la primera con «Nueva promoción».'));
      var hy = hoy(), sitio;
      try {
        var url = new URL(INFO.sitio);
        if (url.protocol === 'http:' || url.protocol === 'https:') sitio = url;
      } catch (e) { /* sin enlace público válido */ }
      PROMOS.forEach(function (p) {
        var activa = p.visible === 'SI', va = activa && promoEnFecha(p, hy) && p.disponible === 'SI';
        var c = h('div', 'pgi-pc' + (activa ? '' : ' off')); c.style.setProperty('--pc', color(p));
        var top = h('div'); top.style.display = 'flex'; top.style.gap = '10px';
        var src = foto(p.foto); if (src) { var im = h('img'); im.src = src; im.alt = ''; im.loading = 'lazy'; top.appendChild(im); }
        var tx = h('div'); tx.style.flex = '1'; tx.style.minWidth = '0';
        var t1 = h('div'); t1.style.display = 'flex'; t1.style.justifyContent = 'space-between'; t1.style.gap = '8px';
        t1.appendChild(h('b', null, p.nombre)); t1.appendChild(h('b', null, p.precio !== '' ? C.soles(Number(p.precio)) : '—')); tx.appendChild(t1);
        tx.appendChild(K.chip(va ? 'Hoy en la web' : (activa ? 'Hoy no va' : 'Apagada'), va ? 'ok' : ''));
        var dias = diasDe(p.promo_dias), dc = h('div', 'pgi-dch'); dc.style.margin = '6px 0 2px';
        ORDEN.forEach(function (d) { var i = h('i', (dias == null || dias.indexOf(d) >= 0) ? 'si' : '', DIAS_L[d]); i.title = DIAS_N[d]; dc.appendChild(i); });
        tx.appendChild(dc); tx.appendChild(h('div', 'pgi-nota', cuandoTxt(p)));
        String(p.incluye || '').split('\n').filter(Boolean).forEach(function (x) { tx.appendChild(h('div', 'pgi-nota', '· ' + x)); });
        top.appendChild(tx); c.appendChild(top);
        var ctl = h('div', 'pgi-acc'); ctl.appendChild(interruptor(p, 'visible', 'Activa')); ctl.appendChild(interruptor(p, 'disponible', 'Hay stock hoy')); c.appendChild(ctl);
        var a = h('div', 'pgi-acc'); a.appendChild(K.btn('Editar', 'btn btn--p', function () { editarPromo(p); }));
        if (sitio) {
          var destino = new URL(sitio.href);
          destino.pathname = destino.pathname.replace(/\/+$/, '') + '/';
          destino.searchParams.set('p', p.id);
          destino.searchParams.delete('o');
          var publico = destino.href;
          destino.searchParams.set('o', 'ig');
          var lk = destino.href;
          a.appendChild(K.btn('Copiar link para historias', 'btn', function () {
            var t = h('textarea'); t.value = lk; document.body.appendChild(t); t.select();
            try { document.execCommand('copy'); C.toast('Link copiado. Pégalo en el sticker de enlace de la historia.'); } catch (e) { window.prompt('Copia:', lk); } t.remove();
          }));
          var ver = h('a', 'btn', 'Ver en la web'); ver.href = publico; ver.target = '_blank'; ver.rel = 'noopener'; a.appendChild(ver);
        }
        c.appendChild(a); lista.appendChild(c);
      });
      pintarSemana(); pintarMes();
    }
    function pintarSemana() {
      sem.textContent = ''; var hd = h('div', 'tarj__c'); hd.appendChild(h('h2', null, 'Semana tipo · qué promo va cada día')); sem.appendChild(hd);
      var g = h('div', 'pgi-sem');
      ORDEN.forEach(function (d) {
        var cerr = INFO.horario && !INFO.horario[d], col = h('div', cerr ? 'cerr' : ''); col.appendChild(h('b', null, DIAS_N[d] + (cerr ? ' · cerrado' : '')));
        PROMOS.filter(function (p) { var x = diasDe(p.promo_dias); return p.visible === 'SI' && (x == null || x.indexOf(d) >= 0); }).forEach(function (p) {
          var ch = h('span', 'pgi-chip', p.nombre + (p.precio !== '' ? ' · S/ ' + p.precio : '')); ch.style.setProperty('--pc', color(p)); ch.style.cursor = 'pointer'; ch.addEventListener('click', function () { editarPromo(p); }); col.appendChild(ch);
        });
        g.appendChild(col);
      });
      sem.appendChild(g); sem.appendChild(h('p', 'pgi-nota', 'Esta es la regla general (los días de cada promo). Para cambiar un día concreto, usa el calendario de abajo.'));
    }
    function pintarMes() {
      var hy = hoy(); if (!MES) MES = { a: +hy.slice(0, 4), m: +hy.slice(5, 7) - 1 };
      cal.textContent = ''; var hd = h('div', 'tarj__c'); hd.appendChild(h('h2', null, 'Calendario de ofertas')); cal.appendChild(hd);
      var nm = new Date(MES.a, MES.m, 1).toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
      var nav = h('div', 'pgi-barra');
      nav.appendChild(K.btn('‹', 'btn', function () { MES.m--; if (MES.m < 0) { MES.m = 11; MES.a--; } pintarMes(); }));
      nav.appendChild(h('b', null, nm.charAt(0).toUpperCase() + nm.slice(1)));
      nav.appendChild(K.btn('›', 'btn', function () { MES.m++; if (MES.m > 11) { MES.m = 0; MES.a++; } pintarMes(); }));
      nav.appendChild(K.btn('Hoy', 'btn', function () { MES = null; pintarMes(); })); cal.appendChild(nav);
      var g = h('div', 'pgi-cal'); ORDEN.forEach(function (d) { g.appendChild(h('div', 'cab', DIAS_N[d].slice(0, 3))); });
      var hueco = (new Date(Date.UTC(MES.a, MES.m, 1)).getUTCDay() + 6) % 7; for (var i = 0; i < hueco; i++) g.appendChild(h('div', 'fuera'));
      var n = new Date(Date.UTC(MES.a, MES.m + 1, 0)).getUTCDate();
      for (var d = 1; d <= n; d++) (function (d) {
        var iso = isoDe(MES.a, MES.m, d), dw = diaSem(iso), cerr = INFO.horario && !INFO.horario[dw], pas = iso < hy;
        var c = h('div', (iso === hy ? 'hoy ' : '') + (pas ? 'pas ' : '') + (cerr ? 'cerr' : '')); c.appendChild(h('b', null, String(d)));
        PROMOS.filter(function (p) { return p.visible === 'SI' && promoEnFecha(p, iso); }).forEach(function (p) {
          var ext = fechasDe(p.promo_extra).indexOf(iso) >= 0, ch = h('span', 'pgi-chip' + (ext ? ' ext' : ''), p.nombre); ch.style.setProperty('--pc', color(p)); ch.title = p.nombre; c.appendChild(ch);
        });
        if (!pas) c.addEventListener('click', function () { editarFecha(iso, cerr); });
        g.appendChild(c);
      })(d);
      cal.appendChild(g);
      cal.appendChild(h('p', 'pgi-nota', 'Toca un día para activar o quitar promociones solo en esa fecha (feriados, días sin stock, un lunes especial…). Borde punteado = agregada solo para ese día. Rayado = el local está cerrado.'));
    }
    function editarFecha(iso, cerr) {
      var p0 = iso.split('-'), nodos = [];
      if (cerr) nodos.push(K.aviso('Ese día el local está cerrado según el horario de Ajustes. Si activas una promo, no se podrá pedir a menos que cambies el horario.'));
      nodos.push(h('p', 'pgi-nota', 'Activa o quita promociones SOLO para esta fecha. La regla general (sus días) no cambia.'));
      PROMOS.forEach(function (p) {
        var est = h('span', 'pgi-nota', p.visible !== 'SI' ? '(la promo está apagada)' : (fechasDe(p.promo_excluir).indexOf(iso) >= 0 ? 'quitada este día' : (fechasDe(p.promo_extra).indexOf(iso) >= 0 ? 'agregada este día' : 'según sus días')));
        var s = K.chk(p.nombre, promoEnFecha(p, iso));
        s.i.addEventListener('change', function () {
          var nuevo = s.i.checked; s.i.disabled = true;
          K.call('cambiarFechaPromo', [p.id, iso, nuevo]).then(function (r) {
            p.promo_excluir = r.promo_excluir; p.promo_extra = r.promo_extra; s.i.checked = promoEnFecha(p, iso); est.textContent = 'guardado'; avisarPublicar(C); pintar();
          }).catch(function (e) { s.i.checked = !nuevo; C.toast(msg(e)); }).then(function () { s.i.disabled = false; });
        });
        var f = h('div', 'pgi-barra'); f.appendChild(s.w); f.appendChild(est); f.appendChild(h('span', 'pgi-nota', cuandoTxt(p))); nodos.push(f);
      });
      if (!PROMOS.length) nodos.push(h('p', 'pgi-nota', 'No hay promociones.'));
      K.vent(DIAS_N[diaSem(iso)] + ' ' + p0[2] + '/' + p0[1] + '/' + p0[0], nodos, [function (w) { return K.btn('Listo', 'btn btn--p', function () { w.cerrar(); }); }]);
    }
    function editarPromo(p) {
      var nuevo = !p; p = p || {};
      var F = {}, f = h('div', 'pgi-form');
      function add(k, t, el, anc, ay) { F[k] = el; var l = K.fld(t, el, ay); if (anc) l.className += ' anc'; f.appendChild(l); }
      function ta(v) { var t = h('textarea'); t.value = v || ''; return t; }
      add('nombre', 'Nombre', K.inp('text', p.nombre || '', { placeholder: 'Combo Famiglia' }));
      add('precio', 'Precio del combo (S/)', K.inp('text', p.precio == null ? '' : p.precio, { inputmode: 'decimal' }));
      add('glosa', 'Subtítulo corto', K.inp('text', p.glosa || ''), true, 'Ej.: pizza familiar + pan al ajo + Pepsi 1.5 L');
      add('descripcion', 'Descripción', ta(p.descripcion), true);
      add('incluye', 'Qué incluye (una cosa por línea)', ta(p.incluye), true, 'Se muestra como lista con marca en la web.');
      add('precio_antes', 'Precio anterior (opcional)', K.inp('text', p.precio_antes == null ? '' : p.precio_antes, { inputmode: 'decimal' }), false, 'Se ve tachado. Úsalo solo si es un precio real que existió.');
      add('canal', '¿Dónde se vende?', K.sel([['delivery', 'Solo delivery / recojo'], ['todos', 'Delivery, recojo y mesas'], ['local', 'Solo en el local (mesas)']], p.canal || 'delivery'));
      f.appendChild(h('h3', 'anc pgi-sub', '¿Cuándo va?'));
      var dias = diasDe(p.promo_dias) || (p.id ? null : []), dSel = h('div', 'pgi-checks');
      ORDEN.forEach(function (d) {
        var c = K.inp('checkbox'); c.value = DIAS_C[d]; c.checked = dias == null || dias.indexOf(d) >= 0;
        var l = h('label'); l.appendChild(c); l.appendChild(document.createTextNode(DIAS_N[d] + (INFO.horario && !INFO.horario[d] ? ' (cerrado)' : ''))); dSel.appendChild(l);
      });
      var ld = K.fld('Días de la semana', dSel, 'Todos marcados = todos los días.'); ld.className += ' anc'; f.appendChild(ld);
      add('promo_desde', 'Desde (opcional)', K.inp('date', p.promo_desde || ''), false, 'Vacío = desde ya.');
      add('promo_hasta', 'Hasta (opcional)', K.inp('date', p.promo_hasta || ''), false, 'Vacío = sin fecha de fin.');
      var hs = String(p.promo_horas || '').split('-'), h1 = K.inp('time', hs[0] || ''), h2 = K.inp('time', hs[1] || '');
      var hw = h('div'); hw.style.display = 'flex'; hw.style.gap = '8px'; hw.style.alignItems = 'center'; hw.appendChild(h1); hw.appendChild(document.createTextNode('a')); hw.appendChild(h2);
      hw.appendChild(K.btn('Sin horario', 'btn', function () { h1.value = ''; h2.value = ''; }));
      var lh = K.fld('Solo en este horario (opcional)', hw, 'Vacío = todo el horario de atención. Ej.: 18:00 a 20:00 para una hora feliz.'); lh.className += ' anc'; f.appendChild(lh);
      add('promo_excluir', 'Fechas en que NO va (opcional)', K.inp('text', p.promo_excluir || ''), true, 'AAAA-MM-DD separadas por coma. También se cambian tocando el calendario.');
      add('promo_extra', 'Fechas extra en que SÍ va (opcional)', K.inp('text', p.promo_extra || ''), true, 'Ej.: un lunes feriado. También desde el calendario.');
      f.appendChild(h('h3', 'anc pgi-sub', 'Qué elige el cliente'));
      var ops = h('div', 'pgi-checks'), marcadas = String(p.opciones || '').split(',').map(function (x) { return x.trim(); });
      GR.forEach(function (g) {
        var c = K.inp('checkbox'); c.value = g.id; c.checked = marcadas.indexOf(g.id) >= 0;
        var l = h('label'); l.title = g.id; l.appendChild(c);
        l.appendChild(document.createTextNode(g.nombre + ' (' + g.ops.filter(function (o) { return o.activo; }).map(function (o) { return o.opcion; }).slice(0, 4).join(', ') + (g.ops.length > 4 ? '…' : '') + ')')); ops.appendChild(l);
      });
      var lo = K.fld('Opciones (sabores de pizza, temperatura…)', ops, 'Para cambiar qué sabores entran en cada combo: Carta › Opciones y adicionales.'); lo.className += ' anc'; f.appendChild(lo);
      f.appendChild(h('h3', 'anc pgi-sub', 'Estado y orden'));
      var si = [['SI', 'Sí'], ['NO', 'No']];
      add('visible', 'Activa', K.sel(si, p.visible || 'SI')); add('disponible', 'Hay stock hoy', K.sel(si, p.disponible || 'SI'));
      add('orden', 'Orden', K.inp('number', p.orden != null && p.orden !== '' ? p.orden : (PROMOS.length + 1) * 10));
      var al = h('div', 'pgi-checks'), marc = String(p.alergenos || '').split(',').map(function (x) { return x.trim(); });
      Object.keys(INFO.alergenos || {}).forEach(function (k) {
        var c = K.inp('checkbox'); c.value = k; c.checked = marc.indexOf(k) >= 0; var l = h('label'); l.appendChild(c); l.appendChild(document.createTextNode(INFO.alergenos[k])); al.appendChild(l);
      });
      var la = K.fld('Alérgenos', al); la.className += ' anc'; f.appendChild(la);
      f.appendChild(h('h3', 'anc pgi-sub', 'Inglés'));
      add('glosa_en', 'Subtítulo en inglés', K.inp('text', p.glosa_en || ''), true);
      add('descripcion_en', 'Descripción en inglés', ta(p.descripcion_en), true);
      add('incluye_en', 'Qué incluye, en inglés (una por línea)', ta(p.incluye_en), true);
      var prev = h('img'); prev.alt = ''; prev.style.cssText = 'width:96px;height:96px;object-fit:cover;border-radius:8px;background:#f1ece2'; if (foto(p.foto)) prev.src = foto(p.foto);
      var arch = K.inp('file', null, { accept: 'image/*' }), est = h('span', 'pgi-nota', p.id ? 'Usa una foto REAL del combo. Se recorta cuadrada.' : 'Guarda la promoción primero para poder subir su foto.');
      if (!p.id) arch.disabled = true;
      arch.addEventListener('change', function () {
        var fi = arch.files[0]; if (!fi) return; est.textContent = 'Subiendo…';
        reducir(fi, 1200, 0.82).then(function (d) { prev.src = d; return K.call('subirFoto', [p.id, d]); })
          .then(function (ruta) { p.foto = ruta; est.textContent = 'Foto subida y publicada.'; avisarPublicar(C); })
          .catch(function (e) { est.textContent = ''; C.toast(msg(e)); });
      });
      var fb = h('div'); fb.style.cssText = 'display:flex;gap:12px;align-items:center'; var fc = h('div'); fc.appendChild(arch); fc.appendChild(h('br')); fc.appendChild(est); fb.appendChild(prev); fb.appendChild(fc);
      var lf = K.fld('Foto', fb); lf.className += ' anc'; f.appendChild(lf);
      K.vent(nuevo ? 'Nueva promoción' : 'Promoción: ' + p.nombre, [f], [K.cancelar, function (w) {
        return K.btn('Guardar y publicar', 'btn btn--p', function () {
          var o = { id: p.id || '', seccion: 'promociones', grupo: p.grupo || '', grupo_nota: p.grupo_nota || '', tipo: 'plato', requiere_salsa: 'NO', tamanos: '', recargo: '', destacado: p.destacado || '', foto: p.foto || '', nombre_en: p.nombre_en || '' };
          Object.keys(F).forEach(function (k) { o[k] = F[k].value; });
          var m = Array.prototype.slice.call(dSel.querySelectorAll('input:checked')).map(function (c) { return c.value; });
          if (!m.length) { C.toast('Marca al menos un día.'); return; }
          o.promo_dias = m.length === 7 ? '' : m.join(', ');
          if ((h1.value && !h2.value) || (!h1.value && h2.value)) { C.toast('Completa las dos horas o deja ambas vacías.'); return; }
          o.promo_horas = h1.value && h2.value ? h1.value + '-' + h2.value : '';
          var el_ = Array.prototype.slice.call(ops.querySelectorAll('input:checked')).map(function (c) { return c.value; });
          var pos = function (id) { var i = marcadas.indexOf(id); return i < 0 ? 999 : i; };
          o.opciones = el_.sort(function (a, b) { return pos(a) - pos(b); }).join(', ');
          o.alergenos = Array.prototype.slice.call(al.querySelectorAll('input:checked')).map(function (c) { return c.value; }).join(', ');
          return K.call('guardarProducto', [o]).then(function () {
            C.toast('Promoción guardada y publicada. La web se actualiza en 1 o 2 minutos.'); avisarPublicar(C); w.cerrar(); return cargar();
          });
        });
      }]);
    }
    cargar();
  };
})();
