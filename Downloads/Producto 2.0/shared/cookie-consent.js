/* Aviso de cookies: muestra un banner hasta que el usuario acepte o rechace,
   guardando la decisión en localStorage para no volver a preguntar. */
(function () {
  var STORAGE_KEY = 'comfama-cookie-consent';

  function initCookieBanner(policyHref) {
    if (localStorage.getItem(STORAGE_KEY)) return;

    var banner = document.createElement('div');
    banner.className = 'cookie-banner';
    banner.innerHTML =
      '<p>Usamos cookies propias para recordar tus preferencias y mejorar tu experiencia en este sitio. ' +
      'Puedes ver más en nuestra <a href="' + policyHref + '">Política de Cookies</a>.</p>' +
      '<div class="cookie-banner-actions">' +
      '<button type="button" class="cookie-reject">Rechazar</button>' +
      '<button type="button" class="cookie-accept">Aceptar</button>' +
      '</div>';
    document.body.appendChild(banner);

    requestAnimationFrame(function () {
      banner.classList.add('show');
    });

    function dismiss(value) {
      localStorage.setItem(STORAGE_KEY, value);
      banner.classList.remove('show');
      setTimeout(function () { banner.remove(); }, 400);
    }

    banner.querySelector('.cookie-accept').addEventListener('click', function () {
      dismiss('accepted');
    });
    banner.querySelector('.cookie-reject').addEventListener('click', function () {
      dismiss('rejected');
    });
  }

  window.initCookieBanner = initCookieBanner;
})();
