/* Service worker de Administración (/g): solo hace instalable el panel como app de escritorio.
   No guarda nada en caché ni intercepta pedidos: los datos siempre van directo al servidor. */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
