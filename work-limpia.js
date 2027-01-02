// Dentro de Work, los dibujitos que la página pone delante de sus rótulos («🔔 Revisión semanal») sobran, y los que
// hacen de icono se cambian por iconos de línea (Lucide, licencia ISC). Lo que has escrito tú no se toca:
// ni títulos de tareas y eventos, ni el dibujo que eliges para cada viaje.
(function () {
  if (!document.documentElement.classList.contains('work')) return;
  var ICONO = {
    '🤖': '  <path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
    '✏️': '  <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    '🎙️': '  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/>',
    '🎧': '  <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    '✈️': '  <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    '🏨': '  <path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
    '🚄': '  <path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>',
    '🎟️': '  <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
    '📍': '  <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    '🍽️': '  <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    '☑️': '  <rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>',
    '🌙': '  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    '🎭': '  <path d="M10 11h.01"/><path d="M14 6h.01"/><path d="M18 6h.01"/><path d="M6.5 13.1h.01"/><path d="M22 5c0 9-4 12-6 12s-6-3-6-12c0-2 2-3 6-3s6 1 6 3"/><path d="M17.4 9.9c-.8.8-2 .8-2.8 0"/><path d="M10.1 7.1C9 7.2 7.7 7.7 6 8.6c-3.5 2-4.7 3.9-3.7 5.6 4.5 7.8 9.5 8.4 11.2 7.4.9-.5 1.9-2.1 1.9-4.7"/><path d="M9.1 16.5c.3-1.1 1.4-1.7 2.4-1.4"/>',
    '🗑': '  <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
    '🔗': '  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    '📎': '  <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    '📞': '  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    '📧': '  <rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    '📅': '  <path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  };
  var ROTULO = 'button, h1, h2, h3, h4, label, summary, summary span, small, .sub, .sec-t, .turno, .atr, .hora, .vacio, .tareasmini, .dia-chip, .leyenda span,' +
    '.pod-ico, .vj-res-ico, .vj-it-ico, .vj-chip, .vj-ok, .vj-avisos div, .vj-noche, .vj-loc, .pod-estado, .cr-meta span, .b-enc-e, #avisoTxt, #encMsg, #bEncMsg, #encargoCaja .t, #qaMsg, .enc';
  var TUYO = '.vj-emoji, .b-vj-t, .pet-t, .ar-t, .eq-t, .vj-pend-t, .vj-it-t, .vj-res-t, .pod-t, .cr-tit, .fila-nota .cuerpo, .hm-m, .pet-d';
  var DIBUJO = '(?:[\\u{1F300}-\\u{1FAFF}\\u{2600}-\\u{26FF}\\u{2705}\\u{2795}\\u{2728}\\u{2726}\\u{270F}\\u{2708}\\u{23F3}]\\uFE0F?(?:\\u200D[\\u{1F300}-\\u{1FAFF}]\\uFE0F?)*)';
  var DELANTE = new RegExp('^(\\s*)' + DIBUJO + '+\\s+', 'u'), DETRAS = new RegExp('\\s+' + DIBUJO + '+\\s*$', 'u'), SOLO = new RegExp('^\\s*(' + DIBUJO + ')\\s*$', 'u');
  function limpia(el) {
    if (el.closest(TUYO)) return;
    for (var n = el.firstChild; n; n = n && n.nextSibling) {
      if (n.nodeType !== 3) continue;
      var t = n.data, s = t.match(SOLO);
      if (s && !el.childElementCount) {
        var i = ICONO[s[1]] || ICONO[s[1] + '\uFE0F'] || ICONO[s[1].replace('\uFE0F', '')];
        if (i) { el.innerHTML = '<svg class="ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' + i + '</svg>'; return; }
      } else if (s) { n.data = ''; continue; }
      var x = t.replace(DELANTE, '$1').replace(DETRAS, '');
      if (x !== t) n.data = x;
    }
  }
  function repasa(r) {
    if (r.nodeType === 3) r = r.parentElement;
    if (!r || r.nodeType !== 1) return;
    if (r.matches(ROTULO)) limpia(r);
    r.querySelectorAll(ROTULO).forEach(limpia);
  }
  repasa(document.body);
  new MutationObserver(function (l) { l.forEach(function (m) { m.addedNodes.forEach(repasa); if (m.type === 'characterData') repasa(m.target); }); })
    .observe(document.body, { childList: true, characterData: true, subtree: true });
})();
