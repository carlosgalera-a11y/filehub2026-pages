// Aplica el tema (claro u oscuro) antes de pintar la página, para que no parpadee.
(function () {
  try {
    var t = localStorage.getItem('ph-theme') || localStorage.getItem('fh_cal_tema');
    if (t !== 'dark' && t !== 'light') t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
  }
})();
