/* QR Creación Tarjeta Cultívate — pantalla de la recepcionista que genera el QR de alta */
(function () {
  "use strict";

  var URL_CREACION = "ruta-cultivate.html?accion=crear";

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("btnGenerarQr");
    var wrapper = document.getElementById("qrcQrWrapper");
    var contenedor = document.getElementById("qrcCanvas");

    btn.addEventListener("click", function () {
      var urlAbsoluta = new URL(URL_CREACION, window.location.href).href;

      contenedor.innerHTML = "";
      new QRCode(contenedor, {
        text: urlAbsoluta,
        width: 260,
        height: 260
      });
      wrapper.hidden = false;
    });
  });
})();
