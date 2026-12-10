// Menu on small screens, and the cookie choice (Google Analytics only after "Accept").
(function () {
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      var de = document.documentElement.lang === 'de';
      toggle.textContent = open ? (de ? 'Schließen' : 'Close') : (de ? 'Menü' : 'Menu');
    });
  }

  var GA = 'G-N9VZ3QYV0Y';
  var bar = document.getElementById('consent');
  function choice() {
    var m = document.cookie.match(/(?:^|; )cookieConsent=([^;]*)/);
    return m ? m[1] : null;
  }
  function loadAnalytics() {
    if (window.__gaLoaded) return;
    window.__gaLoaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA, { anonymize_ip: true });
  }
  function remember(value) {
    document.cookie = 'cookieConsent=' + value + ';path=/;max-age=' + 60 * 60 * 24 * 365 + ';SameSite=Lax';
  }
  var c = choice();
  if (c === 'analytics') loadAnalytics();
  else if (c === null && bar) bar.hidden = false;

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-consent],[data-consent-open]');
    if (!t) return;
    if (t.hasAttribute('data-consent-open')) { e.preventDefault(); if (bar) bar.hidden = false; return; }
    var v = t.getAttribute('data-consent');
    remember(v);
    if (bar) bar.hidden = true;
    if (v === 'analytics') loadAnalytics();
    else if (window.__gaLoaded) location.reload(); // stop analytics that already started
  });
})();
