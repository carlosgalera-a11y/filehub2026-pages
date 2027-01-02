/* Pestaña «Hablar con Hermes» del centro de agentes (agentes.html): el chat y los fallos que han contado otras personas.
 *  - Chat: cada pregunta es una fila de hermes_chat. El PC la recoge (chat-web.py), se la pasa a Hermes y va escribiendo la
 *    respuesta en esa misma fila; aquí se relee cada segundo mientras crece. Hermes no está abierto a internet.
 *  - Fallos: el PC sube a fallos_reportados lo que se cuenta en el grupo Egs-tek y en las valoraciones de la app
 *    (fallos-reportados.py). «Reparar» lo pasa a Claude Code en una rama aparte; no publica nada.
 * Todo el texto se pinta escapado: el de los fallos lo escriben terceros. */
window.Hermes = (function () {
  const ESTADO_FALLO = { nuevo: ['nuevo', 'ambar'], reparar: ['esperando al PC', 'acento'], en_marcha: ['reparándose', 'acento'], hecho: ['arreglo listo para revisar', 'verde'],
    sin_cambios: ['no hacía falta cambiar nada', 'verde'], error: ['no se pudo reparar', 'rojo'] };
  const TURNO = 'id,conversacion,pregunta,respuesta,actividad,estado,parar,created_at';
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
  const nodo = document.createElement('div');
  nodo.className = 'hermes';
  let sb, demo, esc, turnos = [], conv = uuid(), fallos = [], aviso = '', avisoFallos = '', enviando = false, reloj = null, ocupado = null, listo = false;
  const $ = s => nodo.querySelector(s);
  const vivo = t => t.estado === 'pendiente' || t.estado === 'escribiendo';
  const hora = iso => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  // Negrita, código, listas y enlaces; nada más. Se escapa antes de dar formato.
  function formato(texto) {
    return esc(texto).split(/```(?:[\w-]*\n)?/).map((trozo, i) => i % 2 ? `<pre>${trozo.replace(/\n$/, '')}</pre>` : trozo
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
      .replace(/^#{1,4} +(.+)$/gm, '<b>$1</b>')
      .replace(/^[-*] +/gm, '• ')
      .replace(/https?:\/\/[^\s<)]+[^\s<).,;:]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`)).join('');
  }
  function pintaTurno(t) {
    let pie = '';
    if (t.estado === 'pendiente') pie = Date.now() - new Date(t.created_at) > 45000 ? 'El PC aún no la ha recogido. Si está apagado, contestará al encenderse.' : 'Enviada a Hermes';
    else if (t.estado === 'escribiendo') pie = t.parar ? 'Parando' : t.actividad || 'Pensando';
    else if (t.estado === 'error') pie = t.actividad || 'No ha podido contestar.';
    return `<div class="hm yo">${esc(t.pregunta)}</div>
      ${t.respuesta ? `<div class="hm el">${formato(t.respuesta)}</div>` : ''}
      ${pie ? `<div class="hm-pie ${t.estado === 'error' ? 'mal' : ''}">${vivo(t) ? '<span class="hm-late"></span>' : ''}${esc(pie)}</div>` : ''}`;
  }
  function pintaChat() {
    const log = $('.hm-log'), abajo = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    log.innerHTML = turnos.map(pintaTurno).join('') || (listo ? `<div class="hm-vacio"><b>Pregúntale o encárgale algo</b><p class="nota">Conoce tus proyectos, el tablero y los fallos reportados. Por ejemplo: «¿qué se ha cambiado esta semana en EGS TeK?» o «arregla que el calendario no guarda la hora».</p></div>` : '<p class="nota">Cargando la conversación…</p>');
    if (abajo) log.scrollTop = log.scrollHeight;
    const activo = turnos.find(vivo);
    $('[data-hm=parar]').hidden = !activo || activo.estado !== 'escribiendo' || activo.parar;
    $('[data-hm=nueva]').hidden = !turnos.length || !!activo;
    $('.hm-enviar').disabled = enviando || !!activo;
    $('.hm-aviso').textContent = aviso;
  }
  function pintaFallos() {
    const notas = {};
    nodo.querySelectorAll('textarea[data-nota]').forEach(x => { notas[x.dataset.nota] = x.value; });
    if (nodo.querySelector('textarea[data-nota]:focus')) return;   // no se repinta mientras escribes
    $('.hm-fallos').innerHTML = (avisoFallos ? `<p class="aviso mal">${esc(avisoFallos)}</p>` : '') + (fallos.length ? `<ul class="lista">${fallos.map(f => {
      const [txt, color] = ESTADO_FALLO[f.estado] || [f.estado, ''], id = esc(f.id), no = ocupado === f.id ? 'disabled' : '';
      const decide = f.estado === 'nuevo' || f.estado === 'error';
      return `<li><div class="linea"><span class="titulo">${esc(f.autor || 'Alguien')}</span><span class="chip ${color}">${esc(txt)}</span></div>
        <div class="meta">${f.origen === 'whatsapp' ? 'Grupo Egs-tek' : 'Correo'} · ${esc(hora(f.reportado_at || f.created_at))}</div>
        <div class="motivo">${esc(f.texto)}</div>
        ${f.resumen ? `<details class="mas" ${f.estado === 'nuevo' ? '' : 'open'}><summary>Qué ha pasado</summary><div class="motivo">${formato(f.resumen)}</div></details>` : ''}
        ${f.rama && f.estado === 'hecho' ? `<div class="meta">Sin publicar, en la rama ${esc(f.rama)}</div>` : ''}
        ${decide ? `<label class="solo-lector" for="nota-${id}">Nota para la reparación</label>
          <textarea class="resp" id="nota-${id}" data-nota="${id}" maxlength="1000" placeholder="Añade algo si quieres (opcional)">${esc(notas[f.id] ?? f.nota ?? '')}</textarea>` : ''}
        ${f.estado === 'en_marcha' ? '' : `<div class="fila-botones">${decide ? `<button class="mini fuerte" data-hm="reparar" data-id="${id}" ${no}>${f.estado === 'error' ? 'Volver a intentarlo' : 'Reparar'}</button>` : ''}
          <button class="mini" data-hm="descartar" data-id="${id}" ${no}>${f.estado === 'reparar' ? 'Cancelar' : decide ? 'Descartar' : 'Quitar de la lista'}</button></div>`}</li>`;
    }).join('')}</ul>` : avisoFallos ? '' : '<p class="nota">Nadie ha contado ningún fallo. Cuando alguien lo haga en el grupo Egs-tek o en una valoración de la app, saldrá aquí.</p>');
  }

  async function leeChat() {
    if (demo) return;
    if (!listo) {
      const u = await sb.from('hermes_chat').select('conversacion').order('created_at', { ascending: false }).limit(1);
      if (u.error) throw u.error;
      if (u.data.length) conv = u.data[0].conversacion;
    }
    const mia = conv;
    const r = await sb.from('hermes_chat').select(TURNO).eq('conversacion', mia).order('created_at', { ascending: false }).limit(40);
    if (r.error) throw r.error;
    if (mia === conv) turnos = r.data.reverse();
  }
  async function leeFallos() {
    if (demo) return;
    const r = await sb.from('fallos_reportados').select('id,origen,autor,texto,estado,nota,rama,resumen,reportado_at,created_at')
      .neq('estado', 'descartado').order('created_at', { ascending: false }).limit(20);
    avisoFallos = r.error ? 'No he podido leer los fallos: ' + r.error.message : '';
    if (!r.error) fallos = r.data;
  }
  // Cada segundo mientras Hermes contesta; si no, cada 20 (por si escribes desde otro aparato) y los fallos cada 30.
  let ultimoChat = 0, ultimoFallos = 0, leyendo = false;
  async function late() {
    if (leyendo || enviando || document.hidden || !nodo.isConnected) return;
    leyendo = true;
    try {
      if (turnos.some(vivo) || !listo || Date.now() - ultimoChat > 20000) {
        ultimoChat = Date.now();
        try { await leeChat(); listo = true; if (aviso.startsWith('No he podido leer')) aviso = ''; }
        catch (e) { aviso = 'No he podido leer la conversación: ' + (e.message || e); }
        pintaChat();
      }
      if (Date.now() - ultimoFallos > 30000) { ultimoFallos = Date.now(); await leeFallos(); pintaFallos(); }
    } finally { leyendo = false; }
  }

  async function envia() {
    const caja = $('.hm-texto'), pregunta = caja.value.trim().slice(0, 8000);
    if (!pregunta || enviando || turnos.some(vivo)) return;
    enviando = true; aviso = ''; pintaChat();
    if (demo) {
      turnos.push({ id: uuid(), pregunta, respuesta: 'Esto es un ejemplo: **aquí contestará Hermes**.\n- Con listas\n- Y `código`', estado: 'listo', created_at: new Date().toISOString() });
      caja.value = '';
    } else {
      const r = await sb.from('hermes_chat').insert({ conversacion: conv, pregunta }).select(TURNO).single();
      if (r.error) aviso = 'No se ha podido enviar: ' + r.error.message;
      else { turnos.push(r.data); caja.value = ''; }
    }
    enviando = false; pintaChat();
    const log = $('.hm-log'); log.scrollTop = log.scrollHeight;
  }
  async function decide(id, estado) {
    const f = fallos.find(x => x.id === id), caja = nodo.querySelector(`textarea[data-nota="${CSS.escape(id)}"]`);
    if (!f) return;
    ocupado = id; if (caja) caja.blur(); pintaFallos();
    const nota = caja ? caja.value.trim() || null : f.nota;
    if (demo) { f.estado = estado; f.nota = nota; if (estado === 'descartado') fallos = fallos.filter(x => x !== f); }
    else {
      const r = await sb.from('fallos_reportados').update({ estado, nota }).eq('id', id);
      await leeFallos();
      if (r.error) avisoFallos = 'No se ha podido guardar: ' + r.error.message;
    }
    ocupado = null; pintaFallos();
  }

  function crea() {
    nodo.innerHTML = `<div class="rejilla hm-rejilla">
      <section class="tarjeta" aria-labelledby="t-hermes">
        <h2 id="t-hermes">Hermes <button class="mini" type="button" data-hm="nueva" hidden>Nueva conversación</button></h2>
        <div class="hm-log" role="log" aria-live="off" aria-label="Conversación con Hermes" tabindex="0"></div>
        <form class="hm-form">
          <label class="solo-lector" for="hm-texto">Mensaje para Hermes</label>
          <textarea class="hm-texto" id="hm-texto" maxlength="8000" rows="2" placeholder="Escribe a Hermes"></textarea>
          <div class="fila-botones"><button class="principal hm-enviar" type="submit">Enviar</button>
            <button type="button" data-hm="parar" hidden>Parar</button><span class="hm-aviso" role="status"></span></div>
        </form>
      </section>
      <section class="tarjeta" aria-labelledby="t-fallos">
        <h2 id="t-fallos">Fallos reportados</h2>
        <p class="nota hm-nota">«Reparar» prepara el arreglo en una rama aparte. No se publica nada sin ti.</p>
        <div class="hm-fallos"></div>
      </section></div>`;
    $('.hm-form').addEventListener('submit', e => { e.preventDefault(); e.stopPropagation(); envia(); });
    $('.hm-texto').addEventListener('keydown', e => {   // Intro envía con teclado de verdad; en el móvil hace un salto de línea
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); envia(); }
    });
    nodo.addEventListener('click', async e => {
      const b = e.target.closest('[data-hm]'); if (!b) return;
      const act = b.dataset.hm;
      if (act === 'nueva') { conv = uuid(); turnos = []; aviso = ''; ultimoChat = Date.now() + 1e9; pintaChat(); $('.hm-texto').focus(); }
      if (act === 'parar') {
        const t = turnos.find(vivo); if (!t) return;
        t.parar = true; pintaChat();
        const r = await sb.from('hermes_chat').update({ parar: true }).eq('id', t.id);
        if (r.error) { aviso = 'No se ha podido parar: ' + r.error.message; pintaChat(); }
      }
      if (act === 'reparar') decide(b.dataset.id, 'reparar');
      if (act === 'descartar') decide(b.dataset.id, 'descartado');
    });
  }

  // agentes.html rehace su contenido entero al repintar: este nodo se conserva y se vuelve a colgar, con lo que estés escribiendo.
  function monta(donde, opciones) {
    if (!reloj) {
      ({ sb, demo, esc } = opciones);
      crea();
      if (demo) {
        listo = true;
        fallos = [{ id: 'f1', origen: 'whatsapp', autor: 'Persona de ejemplo', texto: 'Os reporto un fallo\nAl abrir el caso de hoy se reinicia la app', estado: 'nuevo', created_at: new Date().toISOString() },
          { id: 'f2', origen: 'correo', autor: 'Valoración de la app', texto: 'No carga el vídeo de la lección 3', estado: 'hecho', rama: 'voz/20270102-ejemplo', resumen: 'La lección apuntaba a un vídeo que ya no existe. He corregido el enlace.', created_at: new Date().toISOString() }];
      }
      reloj = setInterval(late, 1000);
    }
    const log = $('.hm-log'), antes = log.scrollTop;
    donde.appendChild(nodo);
    pintaChat(); pintaFallos();
    log.scrollTop = antes || log.scrollHeight;
    late();
  }
  return { monta };
})();
