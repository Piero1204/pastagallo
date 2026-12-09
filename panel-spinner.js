(function () {
  "use strict";
  window.PG_SPINNER = function (contenedor, etiqueta) {
    var rueda = document.createElement("span");
    rueda.className = "pg-spinner";
    rueda.setAttribute("role", "status");
    rueda.setAttribute("aria-label", etiqueta || "En espera");
    if (!contenedor) return rueda;
    contenedor.replaceChildren(rueda);
    return contenedor;
  };
})();
