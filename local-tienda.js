/* Tienda del panel local. Comparte la lógica de venta de la caja y la carta del mozo. */
(function (root) {
  "use strict";

  function pintar(w, ctx) {
    var caja = root.PG_APP_CAJERO;
    if (!caja || !caja.iniciar) return false;
    var nodo = ctx.nodo;
    if (!nodo.classList.contains("lc-tienda-venta")) {
      nodo.classList.add("lc-tienda-venta");
      var MZ = ctx.MZ;
      caja.iniciar(Object.assign({}, ctx, {
        contenedor: nodo,
        cartaLocal: function (raiz, cuerpo, carrito) {
          var carta = MZ.h("div", "carta lc-tienda-carta");
          var categorias = MZ.h("nav", "secs");
          categorias.setAttribute("aria-label", "Categorías de tienda");
          cuerpo.classList.add("prods");
          carrito.classList.add("orden");
          carrito.setAttribute("aria-label", "Carrito de tienda");
          carta.append(categorias, cuerpo, carrito);
          raiz.appendChild(carta);
          return categorias;
        },
        cobrarLocal: function (carga, guardada) {
          return MZ.accionMozo(Object.assign({}, carga, { mz: "l_tienda", t: MZ.S.t }),
            "Venta guardada en este equipo", guardada).then(function (r) {
            return ctx.ventaConfirmada(r, carga);
          });
        },
        almacen: { leer: MZ.leer, guardar: MZ.guardar }
      }));
    }
    w.appendChild(nodo);
    return true;
  }

  root.PG_LOCAL_TIENDA = { pintar: pintar };
})(window);
