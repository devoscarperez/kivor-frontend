/* QR Ruta Cultívate — pantalla de la recepcionista que genera el QR de alta y el QR para otorgar sticker */
(function () {
  "use strict";

  var URL_CREACION = "ruta-cultivate.html?accion=crear";
  var URL_STICKER = "ruta-cultivate.html?accion=sticker";

  document.addEventListener("DOMContentLoaded", function () {
    var btnCrear = document.getElementById("btnGenerarQrCrear");
    var btnSticker = document.getElementById("btnGenerarQrSticker");
    var wrapper = document.getElementById("qrcQrWrapper");
    var contenedor = document.getElementById("qrcCanvas");
    var nota = document.getElementById("qrcQrNota");

    function generarQr(url, textoNota) {
      var urlAbsoluta = new URL(url, window.location.href).href;

      contenedor.innerHTML = "";
      new QRCode(contenedor, {
        text: urlAbsoluta,
        width: 260,
        height: 260
      });
      nota.textContent = textoNota;
      wrapper.hidden = false;
    }

    btnCrear.addEventListener("click", function () {
      generarQr(URL_CREACION, "Pide a la clienta que escanee este código para crear su tarjeta.");
    });

    btnSticker.addEventListener("click", function () {
      generarQr(URL_STICKER, "Pide a la clienta que escanee este código para recibir su sticker.");
    });
  });
})();
