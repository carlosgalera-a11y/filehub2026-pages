/* Work — interfaz. La misma en las dos direcciones (ver README, «Dos direcciones») */

const app = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastEl = document.getElementById('toast');

// Con data-personal="1" muestra la parte personal del dueño (calendario.html, en un marco). Así está en calendario.win,
// que solo enseña lo suyo. Si además lleva data-api="https://proyectoshub.com", enseña también la parte del equipo.
const PERSONAL = document.documentElement.dataset.personal === '1';
const API = (PERSONAL && document.documentElement.dataset.api) || '';
const SOLO_MIO = PERSONAL && !API;
const TEAM_INI = SOLO_MIO ? 'sin-acceso' : 'espera';

// Estado de la parte personal: qué vista enseña el marco y de quién es la sesión
const MIO = { listo: false, vista: null, pide: null, uid: null, access: '', nombre: '', agentes: false, pantalla: false };

const S = {
  cfg: null,
  team: PERSONAL ? TEAM_INI : 'ok', // espera | ok | sin-conexion | sin-acceso
  me: null,
  data: null,
  raw: '',
  stale: false,
  loginMsg: '',
  ui: { taskView: 'persona', taskProject: '', showDone: false, showArchived: false, ideaStatus: '', qStatus: 'abierta' },
  pal: [],
};

/* ---------- Utilidades ---------- */

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const byId = (list, id) => list.find((x) => x.id === id) || null;
const member = (id) => byId(S.data.members, id);
const project = (id) => byId(S.data.projects, id);
const isArchived = (pid) => !!(pid && project(pid)?.archived);
// Nombres de las personas. Si dos comparten nombre, se distinguen (inicial del apellido o su correo).
const baseName = (m) => (m.name || m.email.split('@')[0]).trim();
const firstOf = (s) => s.split(/\s+/)[0];
const mailTag = (m) => m.email.split('@')[0];
const twinsOf = (m, key) => (S.data?.members || []).some((x) => x.id !== m.id && key(x).toLowerCase() === key(m).toLowerCase());
const initialName = (m) => {
  const w = baseName(m).split(/\s+/);
  return w.length > 1 && /^[\p{L}]/u.test(w[1]) ? `${w[0]} ${w[1][0].toUpperCase()}.` : '';
};
const fullName = (m) => (twinsOf(m, baseName) ? `${baseName(m)} (${mailTag(m)})` : baseName(m));
const shortName = (m) => {
  const f = firstOf(baseName(m));
  if (!twinsOf(m, (x) => firstOf(baseName(x)))) return f;
  const c = initialName(m);
  if (c && !twinsOf(m, initialName)) return c;
  return `${f} (${mailTag(m)})`;
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const ST_PROJECT = { activo: 'Activo', pausado: 'En pausa', completado: 'Completado' };
const ST_TASK = { pendiente: 'Pendiente', en_curso: 'En curso', hecho: 'Hecho' };
const ST_IDEA = { nueva: 'Nueva', en_estudio: 'En estudio', aprobada: 'Aprobada', descartada: 'Descartada' };
const ST_Q = { abierta: 'Abierta', respondida: 'Respondida', resuelta: 'Resuelta' };
const PRIO = { alta: 'Alta', media: 'Media', baja: 'Baja' };
const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_L = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const COLORS = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#dc2626', '#db2777', '#7c3aed', '#475569'];

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoDate(new Date());
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const todayWd = () => ((new Date().getDay() + 6) % 7) + 1;
const fmtDate = (s) => {
  if (!s) return '';
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return `${d} ${MESES[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`;
};
const fmtUtc = (s) => (s ? fmtDate(isoDate(new Date(s.replace(' ', 'T') + 'Z'))) : '');
const dayDiff = (iso) => Math.round((new Date(today() + 'T00:00') - new Date(iso.slice(0, 10) + 'T00:00')) / 86400e3);
const agoDays = (n) => (n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} d`);
const ago = (utc) => agoDays(dayDiff(isoDate(new Date(utc.replace(' ', 'T') + 'Z'))));
const lines = (s) => String(s || '').split('\n').map((x) => x.replace(/^\s*[-•*·]\s*/, '').trim()).filter(Boolean);
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
const prettyUrl = (u) => u.replace(/^https?:\/\//i, '').replace(/\/$/, '');

const ICONS = {
  compass: '<path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/><circle cx="12" cy="12" r="10"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  takeoff: '<path d="M2 22h20"/><path d="M6.36 17.4 4 17l-2-4 1.1-.55a2 2 0 0 1 1.8 0l.17.1a2 2 0 0 0 1.8 0L8 12 5 6l.9-.45a2 2 0 0 1 2.09.2l4.02 3a2 2 0 0 0 2.1.2l4.19-2.06a2.41 2.41 0 0 1 1.73-.17L21 7a1.4 1.4 0 0 1 .87 1.99l-.38.76c-.23.46-.6.84-1.07 1.08L7.58 17.2a2 2 0 0 1-1.22.18Z"/>',
  book: '<path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9.5 8h5"/><path d="M9.5 12H16"/><path d="M9.5 16H14"/>',
  steth: '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
  bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  building: '<path d="M10 12h4"/><path d="M10 8h4"/><path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2"/><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/>',
  headset: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
  puzzle: '<path d="M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z"/>',
  screen: '<path d="M12 17v4"/><path d="M8 21h8"/><rect width="20" height="14" x="2" y="3" rx="2"/><circle cx="12" cy="10" r="2.5"/>',
  check2: '<path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/>',
  clip: '<path d="m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"/>',
  chain: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  sunrise: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  upload: '<path d="M12 16V5m0 0-4 4m4-4 4 4M5 19h14"/>',
  download: '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5-9 9"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  link: '<path d="M14 5h5v5M19 5l-8 8M11 7H6a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-5"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  tick: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  logout: '<path d="M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H9"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
  spark: '<path d="M11 3l1.9 5.6L18.5 10.5l-5.6 1.9L11 18l-1.9-5.6L3.5 10.5l5.6-1.9zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  alert: '<path d="M12 4 2.5 20h19zM12 10v4M12 17h.01"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
};
const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

function avatar(m, size = 28) {
  if (!m) return `<span class="av none" style="--s:${size}px" title="Sin asignar">?</span>`;
  const label = esc(fullName(m));
  if (m.picture) {
    return `<img class="av" style="--s:${size}px" src="${esc(m.picture)}" alt="${label}" title="${label}" referrerpolicy="no-referrer">`;
  }
  const ini = baseName(m).split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return `<span class="av" style="--s:${size}px;background:${esc(m.color)}" title="${label}">${esc(ini)}</span>`;
}
const pill = (value, labels) => `<span class="pill ${esc(value)}">${esc(labels[value] || value)}</span>`;
const projTag = (p) => (p ? `<span class="chip proj" style="--c:${esc(p.color)}">${esc(p.name)}</span>` : '');
const botAvatar = (size = 28) => `<span class="av bot" style="--s:${size}px" title="Agente">${icon('spark')}</span>`;
const empty = (title, text = '', action = '') =>
  `<div class="empty"><b>${esc(title)}</b>${esc(text)}${action ? `<div>${action}</div>` : ''}</div>`;

// El título y las acciones de cada página se pintan en la barra superior.
let PAGE = null;
const head = (title, sub, actions = '') => {
  PAGE = { title, sub, actions };
  return '';
};

function ring(pct, color, size = 46) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 44 44" style="--c:${esc(color)}" aria-label="${pct}%">
    <circle cx="22" cy="22" r="${r}" class="ring-bg"/>
    <circle cx="22" cy="22" r="${r}" class="ring-fg" stroke-dasharray="${((c * pct) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 22 22)"/>
    <text x="22" y="25.5" text-anchor="middle">${pct}%</text></svg>`;
}

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastEl.classList.remove('show'), 3200);
}

/* ---------- Comunicación con el servidor ---------- */

// Llave del equipo cuando la página no está en el servidor del equipo. Va con la cuenta a la que pertenece.
const TEAM_KEY = 'work_equipo';
const teamKey = () => {
  if (!PERSONAL) return null;
  try { return JSON.parse(localStorage.getItem(TEAM_KEY)); } catch { return null; }
};
const authHeaders = () => { const k = teamKey(); return k?.token ? { Authorization: `Bearer ${k.token}` } : {}; };
const call = (path, opt = {}) => fetch(`${API}/api${path}`, {
  ...opt, headers: { ...opt.headers, ...authHeaders() }, credentials: PERSONAL ? 'omit' : 'same-origin',
});

async function api(method, path, body) {
  const r = await call(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data.error || 'Algo ha fallado');
    e.status = r.status;
    throw e;
  }
  return data;
}

async function run(fn) {
  try {
    await fn();
  } catch (e) {
    if (e.status === 401) {
      S.me = null;
      S.data = null;
      closeModal();
      if (PERSONAL) { localStorage.removeItem(TEAM_KEY); S.team = TEAM_INI; connectTeam(); }
      render();
    } else {
      toast(e.message || 'Algo ha fallado');
    }
  }
}

const isTyping = () => {
  const a = document.activeElement;
  // El cuadro del chat no cuenta: su borrador se guarda y se recupera al volver a pintar.
  return !!(a && a.closest('.main') && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value && a.id !== 'chat-input');
};

// Vuelve a pedir los datos. force = repinta aunque el usuario esté escribiendo.
// Cada petición lleva un número: si llega tarde una respuesta más antigua que la última aplicada,
// se descarta (así un mensaje recién enviado no desaparece por una respuesta vieja del sondeo).
let reqSeq = 0;
let appliedSeq = 0;

async function refresh(force = false) {
  const seq = ++reqSeq;
  const r = await call('/state');
  if (r.status === 401) {
    const e = new Error('Sesión no iniciada');
    e.status = 401;
    throw e;
  }
  if (!r.ok) throw new Error('No se pudieron cargar los datos');
  const raw = await r.text();
  if (seq < appliedSeq) return;
  appliedSeq = seq;
  if (raw === S.raw && !force) return;
  S.raw = raw;
  const data = JSON.parse(raw);
  for (const m of data.meetings) {
    try { m.attendees = JSON.parse(m.attendees || '[]'); } catch { m.attendees = []; }
  }
  data.questions ||= [];
  data.answers ||= [];
  data.agentKeys ||= [];
  data.notifications ||= [];
  data.accessRequests ||= [];
  data.contacts ||= [];
  data.opportunities ||= [];
  data.opportunityNotes ||= [];
  data.activity ||= [];
  data.chat ||= [];
  data.contactFiles ||= [];
  data.documents ||= [];
  // Mensaje nuevo en el chat mientras estás en otra pantalla
  const lastChat = data.chat[data.chat.length - 1];
  if (S.lastChatId !== undefined && lastChat && lastChat.id > S.lastChatId && lastChat.member_id !== data.me.id && route().page !== 'chat') {
    const who = data.members.find((x) => x.id === lastChat.member_id);
    toast(`Chat · ${who ? (who.name || who.email.split('@')[0]).split(' ')[0] : 'Alguien'}: ${lastChat.body.slice(0, 80)}`);
  }
  S.lastChatId = lastChat ? lastChat.id : 0;
  // Aviso nuevo mientras la app está abierta
  const newest = data.notifications.find((n) => !n.read_at);
  if (S.lastNotif !== undefined && newest && newest.id > S.lastNotif) toast(`Aviso: ${newest.title}`);
  S.lastNotif = data.notifications.length ? data.notifications[0].id : 0;
  // Versión nueva publicada: se ofrece recargar
  if (S.version === undefined) S.version = data.version || '';
  else if (data.version && data.version !== S.version && !$('#update')) {
    document.body.insertAdjacentHTML('beforeend', '<div id="update">Hay una versión nueva.<button class="btn small primary" data-act="reloadApp">Actualizar</button></div>');
  }
  S.data = data;
  S.me = data.me;
  S.team = 'ok';
  sendTeam();
  if (!force && (isTyping() || modalRoot.firstChild || TD?.active)) {
    S.stale = true;
    return;
  }
  render();
}

/* ---------- Datos derivados ---------- */

const stepsOf = (pid) => S.data.steps.filter((s) => s.project_id === pid);

function projStats(pid) {
  const steps = stepsOf(pid);
  const done = steps.filter((s) => s.status === 'hecho');
  const last = done.length ? done.reduce((a, b) => ((b.done_at || '') >= (a.done_at || '') ? b : a)) : null;
  return {
    total: steps.length,
    done: done.length,
    pct: steps.length ? Math.round((done.length / steps.length) * 100) : 0,
    last,
    current: steps.find((s) => s.status === 'en_curso') || null,
    next: steps.find((s) => s.status === 'pendiente') || null,
    openTasks: S.data.tasks.filter((t) => t.project_id === pid && t.status !== 'hecho').length,
  };
}

const PRIO_N = { alta: 0, media: 1, baja: 2 };
const STATUS_N = { en_curso: 0, pendiente: 1, hecho: 2 };
const sortTasks = (list) =>
  [...list].sort(
    (a, b) =>
      STATUS_N[a.status] - STATUS_N[b.status] ||
      (a.due_date || '9999').localeCompare(b.due_date || '9999') ||
      PRIO_N[a.priority] - PRIO_N[b.priority] ||
      b.id - a.id,
  );
const visibleTasks = () => S.data.tasks.filter((t) => !isArchived(t.project_id));

/* ---------- Navegación y pintado ---------- */

const NAV = [
  ['panel', 'Inicio', 'home', 'General'],
  ['novedades', 'Novedades', 'bell', 'General'],
  ['chat', 'Chat', 'chat', 'General'],
  ['proyectos', 'Proyectos', 'folder', 'General'],
  ['contactos', 'Contactos', 'phone', 'General'],
  ['documentos', 'Documentos', 'file', 'General'],
  ['becas', 'Becas y eventos', 'spark', 'General'],
  ['tareas', 'Tareas', 'list', 'General'],
  ['calendario', 'Calendario', 'calendar', 'General'],
  ['horarios', 'Horarios', 'clock', 'General'],
  ['reuniones', 'Reuniones', 'video', 'Equipo'],
  ['ideas', 'Ideas', 'bulb', 'Equipo'],
  ['dudas', 'Dudas', 'help', 'Equipo'],
  ['equipo', 'Personas', 'users', 'Equipo'],
];

// Secciones de la parte personal: cada una es una vista de calendario.html
const MIO_NAV = [
  ['inicio', 'Inicio', 'home', ''],
  ['cal', 'Calendario', 'calendar', ''],
  ['crono', 'Cronograma', 'compass', ''],
  ['tareas', 'Tareas', 'check2', ''],
  ['viajes', 'Viajes', 'plane', ''],
  ['cap', 'Pendientes CAP', 'steth', ''],
  ['agentes', 'Agentes', 'bot', ''],
  ['resumen', 'Resumen', 'sunrise', 'Y además'],
  ['proyectos', 'Mis proyectos', 'puzzle', 'Y además'],
  ['egs', 'Tareas EGS', 'building', 'Y además'],
  ['contactos', 'Mis contactos', 'user', 'Y además'],
  ['anotaciones', 'Mis documentos', 'clip', 'Y además'],
  ['enlaces', 'Enlaces', 'chain', 'Y además'],
  ['vuelos', 'Vuelos', 'takeoff', 'Y además'],
  ['cuaderno', 'Cuaderno de viaje', 'book', 'Y además'],
  ['podcast', 'Podcast', 'headset', 'Y además'],
];
const CAL_VIEWS = ['mes', 'semana', 'tres', 'dia'];
const mioKey = (v) => (CAL_VIEWS.includes(v) ? 'cal' : v);
const mioNav = () => MIO_NAV.filter((n) => n[0] !== 'agentes' || MIO.agentes);

// Secciones fijas en la barra inferior del móvil (el resto va en «Más»)
const MIO_MOBILE = ['inicio', 'cal', 'crono', 'viajes'];
const MOBILE_NAV = ['panel', 'chat', 'tareas', 'proyectos'];
const shortLabel = (l) => l.split(' ')[0];
const navLabel = (k) => NAV.find((n) => n[0] === k)?.[1] || 'Documentos';

// Secciones a las que se puede subir contenido (todas menos Inicio y Novedades, que se llenan solas)
const UPLOAD_TO = NAV.map((n) => n[0]).filter((k) => k !== 'panel' && k !== 'novedades');
// Secciones con fichas: lo que se sube desde una ficha se queda en ella
const ITEM_PAGES = ['reuniones', 'becas', 'dudas'];

function route() {
  const [page, id] = (location.hash.replace(/^#\/?/, '') || (PERSONAL ? 'mi' : 'panel')).split('/');
  if (PERSONAL && (page === 'mi' || S.team === 'sin-acceso')) {
    const v = page === 'mi' && id ? id : 'inicio';
    return { page: 'mi', id: null, vista: MIO_NAV.some((n) => n[0] === mioKey(v)) ? v : 'inicio' };
  }
  return { page: NAV.some((n) => n[0] === page) ? page : 'panel', id: id ? Number(id) : null };
}

function view(r) {
  switch (r.page) {
    case 'proyectos': return r.id ? vProyecto(r.id) : vProyectos();
    case 'tareas': return vTareas();
    case 'calendario': return vCalendario();
    case 'contactos': return vContactos();
    case 'documentos': return vDocumentos();
    case 'becas': return r.id ? vBeca(r.id) : vBecas();
    case 'novedades': return vNovedades();
    case 'chat': return vChat();
    case 'horarios': return vHorarios();
    case 'ideas': return vIdeas();
    case 'reuniones': return r.id ? vReunion(r.id) : vReuniones();
    case 'dudas': return r.id ? vDuda(r.id) : vDudas();
    case 'equipo': return vEquipo();
    default: return vPanel();
  }
}

function navBadges() {
  return {
    novedades: newsUnread().length,
    chat: chatUnread().length,
    tareas: visibleTasks().filter((t) => t.assignee_id === S.me.id && t.status !== 'hecho').length,
    dudas: S.data.questions.filter((q) => q.status === 'abierta').length,
    equipo: S.data.accessRequests.length,
  };
}

// Páginas del equipo cuando todavía no hay datos (solo en calendario.win)
function teamOffline() {
  if (!MIO.uid && MIO.listo) return empty('Entra con tu cuenta para ver el equipo', '', '<a class="btn primary" href="#/mi/inicio">Ir a entrar</a>');
  if (S.team === 'espera') return '<div class="boot">Conectando con el equipo…</div>';
  return empty('No se ha podido conectar con el equipo', 'Tu calendario y lo demás de «Mío» siguen funcionando. Lo vuelvo a intentar cada minuto.',
    '<button class="btn" data-act="retryTeam">Reintentar ahora</button>');
}

// Conmutador entre la parte personal y la del equipo
function swapHtml(mine, n) {
  if (!PERSONAL && !S.data?.personalUrl) return '';
  if (S.team === 'sin-acceso' || (PERSONAL && !MIO.uid)) return '';
  const mio = PERSONAL ? '#/mi/inicio' : S.data.personalUrl;
  return `<div class="swap" role="group" aria-label="Qué parte de Work ves">
    <a href="${esc(mio)}" ${mine ? 'class="on" aria-current="true"' : ''}>Mío</a>
    <a href="#/panel" ${mine ? '' : 'class="on" aria-current="true"'}>Equipo${n ? `<span class="badge" title="Sin leer">${n}</span>` : ''}</a></div>`;
}

const navHtmlOf = (list, mobile, base, current, badges) => {
  let section = '';
  const links = list.map(([k, label, ic, sec]) => {
    const label0 = sec && sec !== section ? `<div class="nav-label">${sec}</div>` : '';
    section = sec;
    const cls = [current === k ? 'on' : '', mobile.includes(k) ? '' : 'mhide'].join(' ').trim();
    return `${label0}<a href="${base}${k}" class="${cls}" ${current === k ? 'aria-current="page"' : ''} title="${label}">${icon(ic)}<span>${label}</span>${badges[k] ? `<span class="badge ${k === 'novedades' || k === 'chat' ? 'red' : ''}">${badges[k]}</span>` : ''}</a>`;
  }).join('');
  // En el móvil solo caben unas pocas secciones: el resto se abre desde «Más»
  const hidden = list.filter((n) => !mobile.includes(n[0]));
  const n = hidden.reduce((t, [k]) => t + (badges[k] || 0), 0);
  const cur = hidden.find((x) => x[0] === current);
  return `${links}<button type="button" class="nav-more ${cur ? 'on' : ''}" data-act="moreNav" aria-label="Más secciones">${icon(cur ? cur[2] : 'grid')}<span>${cur ? shortLabel(cur[1]) : 'Más'}</span>${n ? `<span class="badge">${n}</span>` : ''}</button>`;
};

function render(resetScroll = false) {
  S.stale = false;
  const hasTeam = !!(S.me && S.data);
  if (!hasTeam && !PERSONAL) return renderLogin();
  const r = route();
  const mine = r.page === 'mi';
  const y = resetScroll ? 0 : window.scrollY;
  const boardX = $('.board')?.scrollLeft || 0;
  // Chat: conservar la posición de lectura y el cursor del cuadro de texto
  const box0 = $('#chat-box');
  const chatAtBottom = !box0 || box0.scrollHeight - box0.scrollTop - box0.clientHeight < 80;
  const chatTop = box0 ? box0.scrollTop : 0;
  const ci = document.activeElement?.id === 'chat-input' ? document.activeElement : null;
  const caret = ci ? [ci.selectionStart, ci.selectionEnd] : null;
  const badges = hasTeam ? navBadges() : {};
  const dark = document.documentElement.dataset.theme === 'dark';
  const unread = hasTeam ? S.data.notifications.filter((n) => !n.read_at).length : 0;
  const sideY = $('.side nav')?.scrollTop || 0;
  // En el chat, mientras está abierto, solo se cambia la lista de mensajes: el cuadro de texto no se
  // vuelve a crear, para que no se cierre el teclado del móvil ni se corte lo que se está escribiendo.
  const soft = hasTeam && r.page === 'chat' && S.renderedPage === 'chat' && !!$('#chat-box') && !!$('#chat-input');
  PAGE = null;
  const body = mine ? '' : !hasTeam ? teamOffline() : soft ? chatListHtml() : view(r) + sectionFiles(r);
  const nav = mine ? MIO_NAV.find((n) => n[0] === mioKey(r.vista)) : NAV.find((n) => n[0] === r.page);
  const pg = mine ? { title: nav[1], sub: '', actions: MIO.uid ? `<button class="btn primary" data-act="mioAdd">${icon('plus')}Añadir</button>` : '' }
    : PAGE || { title: nav[1], sub: '', actions: '' };
  const navHtml = mine ? navHtmlOf(mioNav(), MIO_MOBILE, '#/mi/', nav[0], {}) : navHtmlOf(NAV, MOBILE_NAV, '#/', r.page, badges);
  const swap = swapHtml(mine, (badges.novedades || 0) + (badges.chat || 0));
  const who = hasTeam ? { av: avatar(S.me, 34), name: fullName(S.me), sub: S.me.role === 'admin' ? 'Administrador' : 'Miembro' }
    : MIO.uid ? { av: `<span class="av" style="--s:34px">${esc((MIO.nombre || '?')[0].toUpperCase())}</span>`, name: MIO.nombre, sub: SOLO_MIO ? '' : 'Parte personal' } : null;
  const sideHtml = `<aside class="side">
      <a class="brand" href="${PERSONAL ? '#/mi/inicio' : '#/panel'}" aria-label="Work, ir al inicio"><img src="/favicon.svg" alt="" width="30" height="30"><span>Work</span></a>
      ${swap}
      <nav aria-label="Secciones">${navHtml}</nav>
      ${who ? `<div class="side-foot">${who.av}
        <div class="who"><b>${esc(who.name)}</b><small>${who.sub}</small></div>
        <button class="icon-btn" data-act="logout" title="Cerrar sesión" aria-label="Cerrar sesión">${icon('logout')}</button></div>` : ''}
    </aside>`;
  const topHtml = `<header class="topbar">
        <i class="tb-break"></i><div class="tb-title"><h1>${esc(pg.title)}</h1>${pg.sub ? `<span>${esc(pg.sub)}</span>` : ''}</div>
        ${swap}
        <span class="grow"></span>
        <button class="tb-go" data-act="openPalette" title="Buscar e ir a cualquier sitio" aria-label="Buscar e ir a cualquier sitio">${icon('search')}<span>Ir a…</span><kbd>${IS_MAC ? '⌘' : 'Ctrl'} K</kbd></button>
        ${!mine && hasTeam ? `<button class="btn tb-up" data-act="newDoc" title="Subir un archivo, un enlace o una nota" aria-label="Subir contenido">${icon('upload')}<span>Subir</span></button>` : ''}
        <button class="icon-btn tb-refresh" data-act="refreshNow" title="Actualizar" aria-label="Actualizar">${icon('refresh')}</button>
        ${mine ? `<button class="icon-btn tb-screen" data-act="mioPantalla" aria-pressed="${MIO.pantalla}" title="Pantalla siempre encendida" aria-label="Pantalla siempre encendida">${icon('screen')}</button>` : ''}
        <button class="icon-btn tb-guide" data-act="openGuide" title="Guía rápida" aria-label="Guía rápida">${icon('help')}</button>
        <button class="icon-btn" data-act="toggleTheme" title="${dark ? 'Tema claro' : 'Tema oscuro'}" aria-label="${dark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}">${icon(dark ? 'sun' : 'moon')}</button>
        ${hasTeam ? `<button class="icon-btn tb-bell" data-act="openNotifs" title="Avisos" aria-label="Avisos${unread ? ` (${unread} sin leer)` : ''}">${icon('bell')}${unread ? `<span class="dot">${unread}</span>` : ''}</button>` : ''}
        <div class="actions">${pg.actions}</div>
      </header>`;
  document.title = `${pg.title} · Work`;
  if (soft) {
    $('.side').outerHTML = sideHtml;
    $('.topbar').outerHTML = topHtml;
    $('#chat-box').innerHTML = body;
  } else {
    app.innerHTML = `<div class="shell">${sideHtml}<div class="content">${topHtml}<main class="main">${body}</main></div></div>`;
    window.scrollTo(0, y);
    if (boardX && $('.board')) $('.board').scrollLeft = boardX;
  }
  S.renderedPage = r.page;
  if ($('.side nav')) $('.side nav').scrollTop = sideY;
  showMio(mine ? r.vista : null);
  loadImages();
  const box = $('#chat-box');
  if (box) box.scrollTop = chatAtBottom ? box.scrollHeight : chatTop;
  if (!soft && caret && $('#chat-input')) {
    const el = $('#chat-input');
    el.focus();
    el.setSelectionRange(caret[0], caret[1]);
  }
  if (!soft) autoGrow($('#chat-input'));
}

function autoGrow(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden';
}

/* ---------- Acceso ---------- */

function renderLogin() {
  const cfg = S.cfg || {};
  app.innerHTML = `<div class="login"><div class="login-card">
    <img src="/favicon.svg" alt="">
    <h1>Work</h1>
    <p>El espacio del equipo para proyectos, tareas, horarios, ideas y reuniones.</p>
    <div id="gbtn"></div>
    ${cfg.googleClientId ? '' : '<div class="login-msg info">El acceso con Google todavía no está configurado en este entorno.</div>'}
    ${S.loginMsg ? `<div class="login-msg">${esc(S.loginMsg)}</div>` : ''}
    ${cfg.devLogin ? `<form class="dev-login" data-form="devLogin"><small>Modo de pruebas en local</small>
      <div class="inline-form"><input type="text" name="email" placeholder="correo del equipo"><button class="btn">Entrar</button></div></form>` : ''}
    <p style="margin:22px 0 0;font-size:13px"><a href="/privacidad" style="text-decoration:underline">Privacidad y condiciones</a></p>
  </div></div>`;
  if (cfg.googleClientId) initGoogle(0);
}

function initGoogle(tries) {
  const box = $('#gbtn');
  if (!box) return;
  if (!window.google?.accounts?.id) {
    if (tries < 50) setTimeout(() => initGoogle(tries + 1), 200);
    return;
  }
  window.google.accounts.id.initialize({
    client_id: S.cfg.googleClientId,
    ux_mode: 'popup',
    callback: async (resp) => {
      try {
        await api('POST', '/auth/google', { credential: resp.credential });
        S.loginMsg = '';
        await refresh(true);
      } catch (e) {
        S.loginMsg = e.message;
        renderLogin();
      }
    },
  });
  window.google.accounts.id.renderButton(box, {
    theme: 'filled_blue', size: 'large', shape: 'rectangular', text: 'signin_with', locale: 'es', width: 280,
  });
}

/* ---------- Panel ---------- */

function projectRow(p) {
  const st = projStats(p.id);
  const line = st.current ? `En curso: ${st.current.title}` : st.next ? `Siguiente: ${st.next.title}` : 'Sin pasos definidos';
  return `<a class="prj" href="#/proyectos/${p.id}" style="--c:${esc(p.color)}">
    ${ring(st.pct, p.color)}
    <div><b>${esc(p.name)}</b><small>${esc(line)}</small><small>${plural(st.openTasks, 'tarea pendiente', 'tareas pendientes')}, ${st.done} de ${st.total} pasos</small></div>
  </a>`;
}

const statTile = (n, label, cls = '') =>
  `<div class="card stat ${cls}"><div><b>${n}</b><small>${label}</small></div></div>`;

function vPanel() {
  const d = S.data;
  const t0 = today();
  const active = d.projects.filter((p) => !p.archived);
  const allMine = visibleTasks().filter((t) => t.assignee_id === S.me.id);
  const mine = sortTasks(allMine.filter((t) => t.status !== 'hecho'));
  const late = mine.filter((t) => t.due_date && t.due_date < t0);
  const dueToday = mine.filter((t) => t.due_date === t0);
  const next = mine.filter((t) => t.due_date && t.due_date > t0);
  const noDate = mine.filter((t) => !t.due_date);
  const weekAgo = isoDate(new Date(Date.now() - 7 * 86400e3));
  const done7 = allMine.filter((t) => t.status === 'hecho' && (t.done_at || '').slice(0, 10) >= weekAgo).length;
  const openQ = d.questions.filter((q) => q.status === 'abierta');
  const needHuman = openQ.filter((q) => q.needs_human).length;
  const meetToday = d.meetings.filter((m) => m.held_at.slice(0, 10) === t0);
  const wd = todayWd();
  const now = nowHM();
  const todayPeople = d.members
    .map((m) => ({ m, blocks: blocksFor(m.id, t0) }))
    .filter((x) => x.blocks.length);
  const h = new Date().getHours();
  const hello = h >= 6 && h < 13 ? 'Buenos días' : h >= 6 && h < 21 ? 'Buenas tardes' : 'Buenas noches';
  const dateLabel = `${DAYS[wd - 1].toLowerCase()}, ${new Date().getDate()} de ${MESES_L[new Date().getMonth()].toLowerCase()}`;

  // Tu semana: lo que vencía de lunes a domingo, más lo que has terminado estos días
  const monday = new Date();
  monday.setDate(monday.getDate() - (wd - 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const [w0, w1] = [isoDate(monday), isoDate(sunday)];
  const weekTasks = allMine.filter((t) => (t.due_date && t.due_date >= w0 && t.due_date <= w1)
    || (t.status === 'hecho' && (t.done_at || '').slice(0, 10) >= w0));
  const weekDone = weekTasks.filter((t) => t.status === 'hecho').length;
  const weekPct = weekTasks.length ? Math.round((weekDone / weekTasks.length) * 100) : 0;

  // Los grupos con «key» admiten soltar tareas para cambiarles la fecha
  const group = (label, cls, list, key) => (list.length || key
    ? `<div class="tgroup" ${key ? `data-drop="date" data-key="${key}"` : ''}><div class="tgroup-head ${cls}"><i></i>${label}<span>${list.length}</span></div>
        ${list.length ? `<div class="tcards">${list.map((t) => taskRow(t, { hideAssignee: true })).join('')}</div>` : '<div class="tgroup-empty">Suelta aquí una tarea.</div>'}</div>`
    : '');

  head('Inicio', '', `<button class="btn primary" data-act="newTask">${icon('plus')}Nueva tarea</button>`);
  return `<section class="hero">
   <div class="hero-main">
    <h1>${hello}, ${esc(shortName(S.me))}</h1>
    <p class="hero-sum">Es ${dateLabel}. Tienes ${plural(mine.length, 'tarea pendiente', 'tareas pendientes')} y ${plural(meetToday.length, 'reunión', 'reuniones')} hoy.</p>
    <div class="hero-lines">
      ${late.length ? `<div class="hl danger">${icon('alert')}<b>${plural(late.length, 'tarea vencida', 'tareas vencidas')}:</b><span>${esc(late.slice(0, 3).map((t) => t.title).join(', '))}${late.length > 3 ? ' …' : ''}</span></div>` : ''}
      ${openQ.length ? `<div class="hl">${icon('help')}<b>${plural(openQ.length, 'duda abierta', 'dudas abiertas')}${needHuman ? ':' : '.'}</b>${needHuman ? `<span>${needHuman === 1 ? '1 necesita' : needHuman + ' necesitan'} que conteste una persona.</span>` : ''}</div>` : ''}
      ${active.length ? `<div class="hl">${icon('folder')}<b>Proyectos:</b><span>${esc(active.map((p) => `${p.name} ${projStats(p.id).pct}%`).join(', '))}</span></div>` : ''}
    </div>
   </div>
   <div class="week">${ring(weekPct, 'var(--accent)', 66)}<div><b>Tu semana</b><small>${weekDone} de ${plural(weekTasks.length, 'tarea hecha', 'tareas hechas')}</small></div></div>
  </section>

  <div class="stats">
    ${statTile(mine.length, 'pendientes')}
    ${statTile(done7, 'hechas (7 días)')}
    ${statTile(late.length, 'vencidas', late.length ? 'danger' : '')}
    ${statTile(meetToday.length, meetToday.length === 1 ? 'reunión hoy' : 'reuniones hoy')}
    ${statTile(openQ.length, openQ.length === 1 ? 'duda abierta' : 'dudas abiertas')}
  </div>

  <div class="cols2">
    <section class="card pad">
      <div class="card-head"><h2>${icon('tick')}Mis tareas <span class="hint">Arrastra una tarea a otro grupo para cambiar su fecha</span></h2><a class="link-btn" href="#/tareas">ver todas</a></div>
      ${mine.length
        ? group('Vencidas', 'late', late) + group('Hoy', 'today', dueToday, 'hoy') + group('Próximas', 'next', next, 'proximas') + group('Sin fecha', '', noDate, 'sin')
        : '<div class="empty small">No tienes tareas pendientes.</div>'}
      <form class="inline-form" data-form="quickTask" data-key="panel">
        <input type="text" name="title" placeholder="Añadir una tarea para mí…" autocomplete="off" aria-label="Nueva tarea"><button class="btn">Añadir</button>
      </form>
    </section>
    <div class="stack">
      <section class="card pad">
        <div class="card-head"><h2>${icon('folder')}Proyectos</h2><a class="link-btn" href="#/proyectos">abrir</a></div>
        ${active.length ? active.map(projectRow).join('') : `<div class="empty small">Aún no hay proyectos. <button class="link-btn" data-act="newProject">Crear el primero</button></div>`}
      </section>
      <section class="card pad">
        <div class="card-head"><h2>${icon('help')}Dudas abiertas</h2><a class="link-btn" href="#/dudas">abrir</a></div>
        ${openQ.length
          ? openQ.slice(0, 5).map((q) => `<a class="mini" href="#/dudas/${q.id}">${icon(q.needs_human ? 'user' : 'help')}<span>${esc(q.title)}</span><small>${ago(q.created_at)}</small></a>`).join('')
          : '<div class="empty small">No hay dudas sin contestar.</div>'}
        <div style="margin-top:10px"><button class="btn small" data-act="newQuestion">${icon('plus')}Apuntar una duda</button></div>
      </section>
      <section class="card pad">
        <div class="card-head"><h2>${icon('clock')}Hoy en el equipo</h2><a class="link-btn" href="#/horarios">horarios</a></div>
        ${todayPeople.length ? todayPeople.map(({ m, blocks }) => {
          const on = blocks.some(blockBusyNow);
          const txt = blocks.map((b) => (b.all_day ? b.label || 'Todo el día' : `${b.start_time}–${b.end_time}`)).join(' · ');
          return `<div class="today-row">${avatar(m, 28)}<div><b>${esc(shortName(m))}</b> ${on ? '<span class="live">Ahora</span>' : ''}</div><span class="t">${esc(txt)}</span></div>`;
        }).join('') : '<div class="empty small">Nadie tiene horario marcado para hoy.</div>'}
      </section>
      <section class="card pad">
        <div class="card-head"><h2>${icon('video')}Últimas reuniones</h2><a class="link-btn" href="#/reuniones">abrir</a></div>
        ${d.meetings.length
          ? d.meetings.slice(0, 4).map((m) => `<a class="mini" href="#/reuniones/${m.id}">${icon('video')}<span>${esc(m.title)}</span><small>${fmtDate(m.held_at)}</small></a>`).join('')
          : '<div class="empty small">Sin reuniones registradas.</div>'}
      </section>
    </div>
  </div>`;
}

/* ---------- Proyectos ---------- */

function projectCard(p) {
  const st = projStats(p.id);
  const owner = member(p.owner_id);
  return `<a class="card pcard" href="#/proyectos/${p.id}" style="--c:${esc(p.color)}">
    <div class="pcard-top"><span class="pname">${esc(p.name)}</span>${p.archived ? '<span class="pill archivado">Archivado</span>' : pill(p.status, ST_PROJECT)}</div>
    ${p.description ? `<p class="muted clamp2">${esc(p.description)}</p>` : ''}
    <div class="progress"><div class="bar"><i style="width:${st.pct}%"></i></div><b>${st.pct}%</b></div>
    <dl>
      <div><dt>Último paso dado</dt><dd>${esc(st.last?.title || '—')}</dd></div>
      <div><dt>${st.current ? 'En curso' : 'Siguiente paso'}</dt><dd>${esc((st.current || st.next)?.title || 'Sin definir')}</dd></div>
    </dl>
    <div class="pcard-foot"><span>${st.done}/${st.total} pasos</span><span>${plural(st.openTasks, 'tarea abierta', 'tareas abiertas')}</span>${owner ? avatar(owner, 24) : ''}</div>
  </a>`;
}

function vProyectos() {
  const arch = S.ui.showArchived;
  const all = S.data.projects;
  const nArch = all.filter((p) => p.archived).length;
  const list = all.filter((p) => !!p.archived === arch);
  return `${head('Proyectos', arch ? 'Proyectos archivados' : 'Todo lo que tenemos en marcha',
    `${nArch || arch ? `<button class="btn" data-act="toggleArchived">${arch ? 'Ver en marcha' : `${icon('archive')}Archivados (${nArch})`}</button>` : ''}
     <button class="btn primary" data-act="newProject">${icon('plus')}Nuevo proyecto</button>`)}
  ${list.length ? `<div class="grid cards">${list.map(projectCard).join('')}</div>`
    : `<div class="card">${arch ? empty('No hay proyectos archivados') : empty('Aún no hay proyectos', 'Crea el primero para empezar.', `<button class="btn primary" data-act="newProject">Nuevo proyecto</button>`)}</div>`}`;
}

function stepItem(s, i, n) {
  let meta = '';
  if (s.status === 'hecho') meta = `Hecho${s.done_at ? ' el ' + fmtUtc(s.done_at) : ''}`;
  else if (s.status === 'en_curso') meta = `<b>En curso</b>${s.due_date ? ' · previsto ' + fmtDate(s.due_date) : ''}`;
  else meta = s.due_date ? `Previsto ${fmtDate(s.due_date)}` : 'Pendiente';
  return `<li class="step ${s.status}">
    <button class="step-dot" data-act="cycleStep" data-id="${s.id}" title="Cambiar estado: pendiente → en curso → hecho" aria-label="Cambiar estado del paso">${s.status === 'hecho' ? icon('tick') : ''}</button>
    <div class="step-body" data-act="editStep" data-id="${s.id}">
      <div class="step-title">${esc(s.title)}</div>
      <div class="step-meta">${meta}${s.notes ? ' · ' + esc(s.notes.split('\n')[0].slice(0, 90)) : ''}</div>
    </div>
    <div class="step-tools">
      ${i > 0 ? `<button class="icon-btn" data-act="moveStep" data-id="${s.id}" data-dir="-1" title="Subir" aria-label="Subir">${icon('up')}</button>` : ''}
      ${i < n - 1 ? `<button class="icon-btn" data-act="moveStep" data-id="${s.id}" data-dir="1" title="Bajar" aria-label="Bajar">${icon('down')}</button>` : ''}
    </div>
  </li>`;
}

function vProyecto(id) {
  const p = project(id);
  if (!p) return `<a class="back" href="#/proyectos">← Proyectos</a><div class="card">${empty('Proyecto no encontrado')}</div>`;
  const st = projStats(id);
  const steps = stepsOf(id);
  const tasks = S.data.tasks.filter((t) => t.project_id === id);
  const openT = sortTasks(tasks.filter((t) => t.status !== 'hecho'));
  const doneT = tasks.filter((t) => t.status === 'hecho');
  const meetings = S.data.meetings.filter((m) => m.project_id === id);
  const ideas = S.data.ideas.filter((i) => i.project_id === id);
  const owner = member(p.owner_id);
  const url = safeUrl(p.url);

  return `<a class="back" href="#/proyectos">← Proyectos</a>
  <div class="phead" style="--c:${esc(p.color)}">
    <div>
      <h1><span class="dot"></span>${esc(p.name)} ${p.archived ? '<span class="pill archivado">Archivado</span>' : pill(p.status, ST_PROJECT)}</h1>
      <div class="sub">
        ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(prettyUrl(url))} ${icon('link')}</a>` : ''}
        ${owner ? `<span>Responsable: ${esc(fullName(owner))}</span>` : ''}
        ${p.target_date ? `<span>Objetivo: ${fmtDate(p.target_date)}</span>` : ''}
      </div>
      ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
    </div>
    <div class="actions">
      <button class="btn" data-act="editProject" data-id="${id}">${icon('edit')}Editar</button>
      ${p.archived
        ? `<button class="btn" data-act="unarchiveProject" data-id="${id}">Recuperar</button><button class="btn danger-ghost" data-act="deleteProject" data-id="${id}">Eliminar</button>`
        : `<button class="btn" data-act="archiveProject" data-id="${id}">${icon('archive')}Archivar</button>`}
    </div>
  </div>

  <div class="now3">
    <div class="now done"><small>${icon('tick')}Último paso dado</small><b>${esc(st.last?.title || 'Aún ninguno')}</b>${st.last?.done_at ? `<span>${fmtUtc(st.last.done_at)}</span>` : ''}</div>
    <div class="now cur"><small>En curso ahora</small><b>${esc(st.current?.title || 'Nada en curso')}</b>${st.current?.due_date ? `<span>Previsto ${fmtDate(st.current.due_date)}</span>` : ''}</div>
    <div class="now next"><small>Siguiente paso</small><b>${esc(st.next?.title || 'Sin definir')}</b>${st.next?.due_date ? `<span>Previsto ${fmtDate(st.next.due_date)}</span>` : ''}</div>
  </div>

  <div class="cols2">
    <section class="card pad" style="--c:${esc(p.color)}">
      <div class="card-head"><h2>Hoja de ruta<span class="count">${st.done} de ${st.total} pasos</span></h2></div>
      <div class="progress" style="margin-bottom:16px"><div class="bar"><i style="width:${st.pct}%"></i></div><b>${st.pct}%</b></div>
      ${steps.length ? `<ol class="steps">${steps.map((s, i) => stepItem(s, i, steps.length)).join('')}</ol>`
        : '<div class="empty small">Escribe los pasos del proyecto en orden. Pulsa el círculo de cada paso para marcarlo en curso o hecho.</div>'}
      <form class="inline-form" data-form="quickStep" data-key="p${id}" data-project="${id}">
        <input type="text" name="title" placeholder="Añadir un paso…" autocomplete="off" aria-label="Nuevo paso"><button class="btn">Añadir</button>
      </form>
    </section>
    <div class="stack">
      <section class="card pad">
        <div class="card-head"><h2>Tareas<span class="count">${openT.length} abiertas</span></h2>
          ${doneT.length ? `<button class="link-btn" data-act="toggleDone">${S.ui.showDone ? 'Ocultar hechas' : `Ver hechas (${doneT.length})`}</button>` : ''}</div>
        ${openT.map((t) => taskRow(t, { hideProject: true })).join('')}
        ${S.ui.showDone ? doneT.map((t) => taskRow(t, { hideProject: true })).join('') : ''}
        ${!openT.length ? '<div class="empty small">Sin tareas abiertas.</div>' : ''}
        <form class="inline-form" data-form="quickTask" data-key="proj${id}" data-project="${id}">
          <input type="text" name="title" placeholder="Añadir una tarea…" autocomplete="off" aria-label="Nueva tarea"><button class="btn">Añadir</button>
        </form>
      </section>
      <section class="card pad">
        <div class="card-head"><h2>Reuniones<span class="count">${meetings.length}</span></h2><button class="link-btn" data-act="newMeeting" data-project="${id}">+ Registrar</button></div>
        ${meetings.length ? meetings.slice(0, 5).map((m) => `<a class="trow" href="#/reuniones/${m.id}"><span class="trow-main"><span class="trow-title">${esc(m.title)}</span></span><span class="due">${fmtDate(m.held_at)}</span></a>`).join('') : '<div class="empty small">Sin reuniones registradas.</div>'}
      </section>
      <section class="card pad">
        <div class="card-head"><h2>Ideas<span class="count">${ideas.length}</span></h2><button class="link-btn" data-act="newIdea" data-project="${id}">+ Añadir</button></div>
        ${ideas.length ? ideas.slice(0, 5).map((i) => `<div class="trow" data-act="editIdea" data-id="${i.id}"><span class="trow-main"><span class="trow-title">${esc(i.title)}</span></span>${pill(i.status, ST_IDEA)}</div>`).join('') : '<div class="empty small">Sin ideas todavía.</div>'}
      </section>
      <section class="card pad">
        <div class="card-head"><h2>Archivos, enlaces y notas<span class="count">${docsOf(id).length}</span></h2><button class="link-btn" data-act="newDoc" data-project="${id}">+ Subir</button></div>
        ${docsOf(id).length ? docsOf(id).slice(0, 6).map(docLine).join('')
          + (docsOf(id).length > 6 ? `<button type="button" class="link-btn" data-act="docsOfProject" data-id="${id}">Ver los ${docsOf(id).length}</button>` : '') : '<div class="empty small">Nada subido todavía.</div>'}
      </section>
    </div>
  </div>`;
}

/* ---------- Tareas ---------- */

function taskRow(t, o = {}) {
  const p = project(t.project_id);
  const m = member(t.assignee_id);
  const done = t.status === 'hecho';
  const late = t.due_date && !done && t.due_date < today();
  const meta = [
    !o.hideProject ? projTag(p) : '',
    !o.hideAssignee ? `<span class="chip who">${icon('user')}${m ? esc(m.id === S.me.id ? 'Yo' : shortName(m)) : 'Sin asignar'}</span>` : '',
    t.due_date ? `<span class="chip date ${late ? 'late' : ''}">${icon('calendar')}${late ? agoDays(dayDiff(t.due_date)) : fmtDate(t.due_date)}</span>` : '',
    t.status === 'en_curso' ? '<span class="chip blue">En curso</span>' : '',
    t.priority === 'alta' && !done ? '<span class="chip prio">alta</span>' : '',
  ].join('');
  const label = done ? 'Volver a abrir' : 'Marcar como hecha';
  return `<div class="trow ${done ? 'is-done' : ''} ${late ? 'is-late' : ''}" draggable="true" data-task="${t.id}">
    <button class="chk ${t.status}" data-act="toggleTask" data-id="${t.id}" title="${label}" aria-label="${label}">${done ? icon('tick') : ''}</button>
    <div class="trow-main" data-act="editTask" data-id="${t.id}">
      <span class="trow-title">${esc(t.title)}</span>
      <span class="trow-meta">${meta}</span>
    </div>
  </div>`;
}

function vTareas() {
  const ui = S.ui;
  const d = S.data;
  let tasks = visibleTasks();
  if (ui.taskProject) tasks = tasks.filter((t) => String(t.project_id) === ui.taskProject);
  const shown = (list) => sortTasks(list.filter((t) => ui.showDone || t.status !== 'hecho'));
  const nDone = tasks.filter((t) => t.status === 'hecho').length;

  let cols;
  if (ui.taskView === 'persona') {
    cols = d.members.map((m) => ({
      drop: 'assignee', key: m.id, title: `${avatar(m, 28)}<span>${esc(fullName(m))}</span>`,
      items: shown(tasks.filter((t) => t.assignee_id === m.id)), form: { assignee: m.id }, hideAssignee: true,
    }));
    cols.push({
      drop: 'assignee', key: '', title: `${avatar(null, 28)}<span>Sin asignar</span>`,
      items: shown(tasks.filter((t) => !t.assignee_id)), form: { assignee: '' }, hideAssignee: true,
    });
  } else {
    cols = ['pendiente', 'en_curso', 'hecho'].map((s) => ({
      drop: 'status', key: s, title: `<span>${ST_TASK[s]}</span>`,
      items: sortTasks(tasks.filter((t) => t.status === s)), form: s === 'hecho' ? null : { status: s },
    }));
  }

  return `${head('Tareas', 'Lo que tiene pendiente cada persona', `<button class="btn primary" data-act="newTask">${icon('plus')}Nueva tarea</button>`)}
  <div class="toolbar">
    <div class="seg" role="tablist">
      <button class="${ui.taskView === 'persona' ? 'on' : ''}" data-act="setTaskView" data-v="persona">Por persona</button>
      <button class="${ui.taskView === 'estado' ? 'on' : ''}" data-act="setTaskView" data-v="estado">Por estado</button>
    </div>
    <select data-change="taskProject" aria-label="Filtrar por proyecto">
      <option value="">Todos los proyectos</option>
      ${d.projects.filter((p) => !p.archived).map((p) => `<option value="${p.id}"${ui.taskProject === String(p.id) ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}
    </select>
    ${ui.taskView === 'persona' ? `<label class="check-label"><input type="checkbox" data-change="showDone"${ui.showDone ? ' checked' : ''}> Mostrar hechas (${nDone})</label>` : ''}
  </div>
  <div class="board">
    ${cols.map((c) => `<div class="col" data-drop="${c.drop}" data-key="${c.key}">
      <div class="col-head">${c.title}<span class="n">${c.items.filter((t) => c.key === 'hecho' || t.status !== 'hecho').length}</span></div>
      ${c.items.map((t) => taskRow(t, { hideAssignee: c.hideAssignee })).join('') || '<div class="col-empty">Nada por aquí</div>'}
      ${c.form ? `<form class="inline-form" data-form="quickTask" data-key="col${c.key}" ${c.form.assignee !== undefined ? `data-assignee="${c.form.assignee}"` : ''} ${c.form.status ? `data-status="${c.form.status}"` : ''}>
        <input type="text" name="title" placeholder="+ Añadir tarea" autocomplete="off" aria-label="Nueva tarea"></form>` : ''}
    </div>`).join('')}
  </div>`;
}

/* ---------- Horarios ---------- */

const CATS = {
  trabajo: ['Trabajo', '#2563eb'],
  reunion: ['Reunión', '#7c3aed'],
  viaje: ['Fuera / viaje', '#ea580c'],
  libre: ['Libre', '#059669'],
  otro: ['Otro', '#64748b'],
};
const weekdayOf = (iso) => ((new Date(iso + 'T00:00').getDay() + 6) % 7) + 1;
const mondayOf = (iso) => {
  const x = new Date(iso + 'T00:00');
  x.setDate(x.getDate() - (weekdayOf(iso) - 1));
  return isoDate(x);
};
const addDays = (iso, n) => {
  const x = new Date(iso + 'T00:00');
  x.setDate(x.getDate() + n);
  return isoDate(x);
};

// Horario de una persona un día concreto: si tiene algo apuntado para esa fecha,
// eso sustituye a su horario habitual de ese día de la semana.
function blocksFor(memberId, iso) {
  const sort = (a, b) => b.all_day - a.all_day || a.start_time.localeCompare(b.start_time);
  const mine = S.data.blocks.filter((b) => b.member_id === memberId);
  const dated = mine.filter((b) => b.on_date === iso);
  if (dated.length) return dated.sort(sort);
  return mine.filter((b) => !b.on_date && b.weekday === weekdayOf(iso)).sort(sort);
}
const blockBusyNow = (b) => !b.all_day && b.start_time <= nowHM() && nowHM() < b.end_time;

function blockHtml(b, m) {
  const cat = CATS[b.category];
  const color = cat ? cat[1] : m.color;
  const when = b.all_day ? 'Todo el día' : `${b.start_time}–${b.end_time}`;
  return `<button class="blk ${b.on_date ? 'dated' : ''}" style="--c:${esc(color)}" data-act="editBlock" data-id="${b.id}" title="${b.on_date ? 'Solo este día' : 'Se repite cada semana'}">
    <b>${b.label && b.all_day ? esc(b.label) : when}</b>${b.label && !b.all_day ? `<span>${esc(b.label)}</span>` : ''}${b.all_day && b.label ? '' : b.all_day ? '<span>Todo el día</span>' : ''}</button>`;
}

function vHorarios() {
  const d = S.data;
  const t0 = today();
  const mon = S.ui.schedWeek || mondayOf(t0);
  const dates = DAYS.map((_, i) => addDays(mon, i));
  const isThisWeek = dates.includes(t0);
  const rows = d.members.map((m) => {
    const on = isThisWeek && blocksFor(m.id, t0).some(blockBusyNow);
    return `<tr>
      <th><div class="person">${avatar(m, 32)}<div><div>${esc(shortName(m))}</div>${on ? '<span class="live">Ahora</span>' : ''}</div></div></th>
      ${dates.map((iso, i) => `<td class="${iso === t0 ? 'today' : ''}">
          ${blocksFor(m.id, iso).map((b) => blockHtml(b, m)).join('')}
          <button class="blk-add" data-act="newBlock" data-member="${m.id}" data-day="${i + 1}" data-date="${iso}" title="Añadir horario" aria-label="Añadir horario de ${esc(shortName(m))} el ${DAYS[i]} ${fmtDate(iso)}">+</button>
        </td>`).join('')}
    </tr>`;
  }).join('');
  const [, m1, d1] = dates[0].split('-').map(Number);
  const [, m2, d2] = dates[6].split('-').map(Number);
  const range = m1 === m2 ? `${d1}–${d2} de ${MESES_L[m1 - 1].toLowerCase()}` : `${d1} ${MESES[m1 - 1]} – ${d2} ${MESES[m2 - 1]}`;

  head('Horarios', 'Cuándo está disponible cada persona', `<button class="btn primary" data-act="newBlock" data-week="${mon}">${icon('plus')}Añadir horario</button>`);
  return `<div class="toolbar cal-nav">
    <button class="btn small" data-act="schedMove" data-d="-7" aria-label="Semana anterior">‹</button>
    <b>Semana del ${range}</b>
    <button class="btn small" data-act="schedMove" data-d="7" aria-label="Semana siguiente">›</button>
    ${isThisWeek ? '' : '<button class="btn small" data-act="schedMove" data-d="0">Esta semana</button>'}
  </div>
  <div class="card sched-wrap"><table class="sched">
    <thead><tr><th></th>${dates.map((iso, i) => `<th class="${iso === t0 ? 'today' : ''}">${DAYS[i]} ${Number(iso.slice(8))}${iso === t0 ? ' · hoy' : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody>
  </table></div>
  <div class="sched-legend">
    ${Object.values(CATS).map(([l, c]) => `<span><i style="--c:${c}"></i>${l}</span>`).join('')}
    <span class="muted">Lo apuntado para un día concreto sustituye ese día al horario habitual, que se repite cada semana.</span>
  </div>`;
}

/* ---------- Ideas ---------- */

function ideaCard(i) {
  const votes = S.data.votes.filter((v) => v.idea_id === i.id);
  const voted = votes.some((v) => v.member_id === S.me.id);
  const author = member(i.author_id);
  return `<div class="card idea">
    <button class="vote ${voted ? 'on' : ''}" data-act="voteIdea" data-id="${i.id}" title="${voted ? 'Quitar mi voto' : 'Votar esta idea'}" aria-pressed="${voted}">▲<b>${votes.length}</b>votos</button>
    <div class="idea-main" data-act="editIdea" data-id="${i.id}">
      <h3>${esc(i.title)}</h3>
      ${i.body ? `<p class="clamp3">${esc(i.body)}</p>` : ''}
      <div class="idea-foot">${pill(i.status, ST_IDEA)}${projTag(project(i.project_id))}<span>${author ? esc(shortName(author)) + ' · ' : ''}${fmtUtc(i.created_at)}</span></div>
    </div>
  </div>`;
}

function vIdeas() {
  const f = S.ui.ideaStatus;
  const nVotes = (i) => S.data.votes.filter((v) => v.idea_id === i.id).length;
  const list = S.data.ideas
    .filter((i) => (f ? i.status === f : i.status !== 'descartada'))
    .sort((a, b) => nVotes(b) - nVotes(a) || b.id - a.id);
  return `${head('Ideas', 'Cualquier idea cuenta: apúntala y que el equipo la vote', `<button class="btn primary" data-act="newIdea">${icon('plus')}Nueva idea</button>`)}
  <div class="toolbar"><div class="seg">
    <button class="${f === '' ? 'on' : ''}" data-act="setIdeaStatus" data-v="">Activas</button>
    ${Object.entries(ST_IDEA).map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-act="setIdeaStatus" data-v="${k}">${l}</button>`).join('')}
  </div></div>
  ${list.length ? `<div class="ideas">${list.map(ideaCard).join('')}</div>`
    : `<div class="card">${empty('No hay ideas aquí todavía', 'Empieza apuntando la primera.', `<button class="btn primary" data-act="newIdea">Nueva idea</button>`)}</div>`}`;
}

/* ---------- Reuniones ---------- */

function meetingCard(m) {
  const d = new Date(m.held_at);
  const keys = lines(m.key_points);
  const nAct = S.data.tasks.filter((t) => t.meeting_id === m.id).length;
  return `<a class="card mrow" href="#/reuniones/${m.id}">
    <div class="mdate"><b>${d.getDate()}</b><span>${MESES[d.getMonth()]}</span></div>
    <div class="mmain">
      <h3>${esc(m.title)}</h3>
      <div class="meta"><span>${m.held_at.slice(11, 16)} h</span>${projTag(project(m.project_id))}${nAct ? `<span>${plural(nAct, 'acción', 'acciones')}</span>` : ''}</div>
      ${keys.length ? `<ul class="keys">${keys.slice(0, 3).map((k) => `<li>${esc(k)}</li>`).join('')}${keys.length > 3 ? `<li class="muted">y ${keys.length - 3} más…</li>` : ''}</ul>` : ''}
    </div>
    <div class="mside"><div class="avs">${m.attendees.map((id) => member(id)).filter(Boolean).slice(0, 6).map((x) => avatar(x, 26)).join('')}</div></div>
  </a>`;
}

function vReuniones() {
  const list = S.data.meetings;
  let html = '';
  let lastMonth = '';
  for (const m of list) {
    const key = m.held_at.slice(0, 7);
    if (key !== lastMonth) {
      const [y, mo] = key.split('-').map(Number);
      html += `<div class="month">${MESES_L[mo - 1]} ${y}</div>`;
      lastMonth = key;
    }
    html += meetingCard(m);
  }
  return `${head('Reuniones', 'Las claves de cada reunión, para que nada se pierda', `<a class="btn" href="https://meet.google.com/new" target="_blank" rel="noopener">${icon('video')}Abrir un Meet</a><button class="btn primary" data-act="newMeeting">${icon('plus')}Registrar reunión</button>`)}
  ${list.length ? `<div class="mlist">${html}</div>`
    : `<div class="card">${empty('Aún no hay reuniones registradas', 'Después de cada Google Meet, apunta aquí las claves, las decisiones y quién hace qué.', `<button class="btn primary" data-act="newMeeting">Registrar reunión</button>`)}</div>`}`;
}

function vReunion(id) {
  const m = byId(S.data.meetings, id);
  if (!m) return `<a class="back" href="#/reuniones">← Reuniones</a><div class="card">${empty('Reunión no encontrada')}</div>`;
  const d = new Date(m.held_at);
  const keys = lines(m.key_points);
  const decs = lines(m.decisions);
  const actions = sortTasks(S.data.tasks.filter((t) => t.meeting_id === id));
  const people = m.attendees.map((x) => member(x)).filter(Boolean);
  const meet = safeUrl(m.meet_link);
  return `<a class="back" href="#/reuniones">← Reuniones</a>
  <div class="phead">
    <div>
      <h1>${esc(m.title)}</h1>
      <div class="sub">
        <span>${DAYS[(d.getDay() + 6) % 7]}, ${fmtDate(m.held_at)} · ${m.held_at.slice(11, 16)} h</span>
        ${projTag(project(m.project_id))}
        ${meet ? `<a href="${esc(meet)}" target="_blank" rel="noopener">${icon('video')}Abrir Google Meet</a>` : ''}
      </div>
      ${people.length ? `<div class="sub"><div class="avs">${people.map((x) => avatar(x, 28)).join('')}</div><span>${esc(people.map(shortName).join(', '))}</span></div>` : ''}
    </div>
    <div class="actions"><button class="btn" data-act="editMeeting" data-id="${id}">${icon('edit')}Editar</button></div>
  </div>
  <div class="cols-m">
    <section class="card pad">
      <div class="card-head"><h2>Claves de la reunión</h2></div>
      ${keys.length ? `<ul class="points">${keys.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : `<div class="empty small">Sin claves apuntadas. <button class="link-btn" data-act="editMeeting" data-id="${id}">Añadir</button></div>`}
    </section>
    <section class="card pad">
      <div class="card-head"><h2>Decisiones</h2></div>
      ${decs.length ? `<ul class="points dec">${decs.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : `<div class="empty small">Sin decisiones apuntadas. <button class="link-btn" data-act="editMeeting" data-id="${id}">Añadir</button></div>`}
    </section>
    <section class="card pad wide">
      <div class="card-head"><h2>Acciones y siguientes pasos<span class="count">${actions.filter((t) => t.status !== 'hecho').length} abiertas</span></h2></div>
      ${actions.map((t) => taskRow(t)).join('') || '<div class="empty small">Apunta quién hace qué. Cada acción se convierte en una tarea de esa persona.</div>'}
      <form class="inline-form" data-form="quickAction" data-key="m${id}" data-meeting="${id}" data-project="${m.project_id || ''}">
        <input type="text" name="title" placeholder="Añadir una acción…" autocomplete="off" aria-label="Nueva acción">
        <select name="assignee" aria-label="Responsable"><option value="">Sin asignar</option>${S.data.members.map((x) => `<option value="${x.id}">${esc(shortName(x))}</option>`).join('')}</select>
        <button class="btn">Añadir</button>
      </form>
    </section>
    <section class="card pad wide">
      <div class="card-head"><h2>${icon('spark')}Importar de Google Meet</h2></div>
      <p class="muted" style="margin-bottom:4px">Pega aquí la transcripción o las notas de Gemini del Meet. La IA saca las claves, las decisiones y las acciones (como tareas) y las añade a esta reunión.</p>
      <form class="inline-form answer-form" data-form="importMeet" data-key="imp${id}" data-meeting="${id}">
        <textarea name="title" placeholder="Pega aquí el texto de la reunión…" aria-label="Texto de la reunión"></textarea>
        <button class="btn primary">${icon('spark')}Ordenar con IA</button>
      </form>
    </section>
  </div>`;
}

/* ---------- Becas, jornadas y eventos ---------- */

const OPP_KIND = { beca: 'Beca', jornada: 'Jornada', evento: 'Evento', convocatoria: 'Convocatoria', otro: 'Otro' };
const OPP_ST = { interesa: 'Nos interesa', en_marcha: 'Preparándola', presentada: 'Presentada', descartada: 'Descartada' };
const notesOf = (oid) => S.data.opportunityNotes.filter((n) => n.opportunity_id === oid);

// Texto con enlaces: se buscan las direcciones en el texto original y se escapa cada trozo por separado,
// para que ni las comillas ni «» queden dentro del enlace.
const URL_RE = /\bhttps?:\/\/[^\s<>"'«»“”‘’]*[^\s<>"'«»“”‘’.,;:!?)\]]/g;
function linkify(s) {
  const text = String(s ?? '');
  let out = '';
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    out += esc(text.slice(last, m.index)) + `<a href="${esc(m[0])}" target="_blank" rel="noopener">${esc(m[0])}</a>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

function deadlineChip(o) {
  if (!o.deadline) return '';
  const days = -dayDiff(o.deadline);
  const cls = days < 0 ? '' : days <= 7 ? 'late' : '';
  const txt = days < 0 ? `Plazo cerrado (${fmtDate(o.deadline)})` : days === 0 ? 'El plazo acaba hoy' : `Plazo: ${fmtDate(o.deadline)}${days <= 14 ? ` · quedan ${days} d` : ''}`;
  return `<span class="chip date ${cls}">${icon('clock')}${txt}</span>`;
}

function oppCard(o) {
  const author = member(o.author_id);
  const n = notesOf(o.id).length;
  return `<a class="card qcard opp ${o.status}" href="#/becas/${o.id}">
    <div class="qicon">${icon(o.kind === 'beca' || o.kind === 'convocatoria' ? 'spark' : 'calendar')}</div>
    <div class="qmain">
      <h3>${esc(o.title)}</h3>
      ${o.organizer ? `<p>${esc(o.organizer)}</p>` : ''}
      <div class="trow-meta">
        <span class="pill opp-${o.kind}">${OPP_KIND[o.kind]}</span>
        <span class="pill opp-st-${o.status}">${OPP_ST[o.status]}</span>
        ${o.event_date ? `<span class="chip date">${icon('calendar')}${fmtDate(o.event_date)}</span>` : ''}
        ${deadlineChip(o)}
        ${o.place ? `<span class="chip who">${esc(o.place)}</span>` : ''}
        ${projTag(project(o.project_id))}
        <span class="chip who">${icon('chat')}${n}</span>
        ${author ? `<span class="chip who">${icon('user')}${esc(shortName(author))}</span>` : ''}
      </div>
    </div>
  </a>`;
}

function vBecas() {
  const f = S.ui.oppKind || '';
  const showOld = !!S.ui.oppShowOld;
  const all = S.data.opportunities;
  const list = all
    .filter((o) => (!f || o.kind === f) && (showOld || o.status !== 'descartada'))
    .sort((a, b) => (a.deadline || a.event_date || '9999').localeCompare(b.deadline || b.event_date || '9999') || b.id - a.id);
  const nOld = all.filter((o) => o.status === 'descartada').length;
  const tabs = [['', 'Todas'], ...Object.entries(OPP_KIND).filter(([k]) => k !== 'otro')];
  head('Becas y eventos', 'Becas, jornadas y eventos que nos pueden interesar', `<button class="btn primary" data-act="newOpp">${icon('plus')}Añadir</button>`);
  return `<div class="toolbar">
    <div class="seg">${tabs.map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-act="setOppKind" data-v="${k}">${l}</button>`).join('')}</div>
    ${nOld ? `<label class="check-label"><input type="checkbox" data-change="oppShowOld"${showOld ? ' checked' : ''}> Ver descartadas (${nOld})</label>` : ''}
  </div>
  ${list.length ? `<div class="qlist">${list.map(oppCard).join('')}</div>`
    : `<div class="card">${empty('Aún no hay nada apuntado', 'Cualquiera del equipo puede añadir una beca, una jornada o un evento que nos pueda interesar, y dejar notas.', `<button class="btn primary" data-act="newOpp">Añadir</button>`)}</div>`}`;
}

function vBeca(id) {
  const o = byId(S.data.opportunities, id);
  if (!o) return `<a class="back" href="#/becas">← Becas y eventos</a><div class="card">${empty('No encontrado', 'Puede que alguien lo haya eliminado.')}</div>`;
  const notes = notesOf(id);
  const author = member(o.author_id);
  const url = safeUrl(o.url);
  return `<a class="back" href="#/becas">← Becas y eventos</a>
  <div class="phead">
    <div>
      <h1>${esc(o.title)} <span class="pill opp-${o.kind}">${OPP_KIND[o.kind]}</span></h1>
      <div class="sub">
        ${o.organizer ? `<span>${esc(o.organizer)}</span>` : ''}
        ${o.event_date ? `<span>${icon('calendar')} ${DAYS[weekdayOf(o.event_date) - 1]}, ${fmtDate(o.event_date)}</span>` : ''}
        ${o.place ? `<span>${esc(o.place)}</span>` : ''}
        ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(prettyUrl(url))} ${icon('link')}</a>` : ''}
      </div>
      <div class="sub">${deadlineChip(o)} <span class="pill opp-st-${o.status}">${OPP_ST[o.status]}</span> ${projTag(project(o.project_id))}
        <span>Añadido por ${author ? esc(shortName(author)) : 'alguien'} · ${ago(o.created_at)}</span></div>
      ${o.description ? `<p class="desc">${linkify(o.description)}</p>` : ''}
    </div>
    <div class="actions">
      <button class="btn" data-act="editOpp" data-id="${id}">${icon('edit')}Editar</button>
      <button class="btn danger-ghost" data-act="deleteOpp" data-id="${id}">Eliminar</button>
    </div>
  </div>
  <section class="card pad">
    <div class="card-head"><h2>${icon('chat')}Notas del equipo<span class="count">${notes.length}</span></h2></div>
    ${notes.length ? `<div class="thread">${notes.map((n) => {
      const m = member(n.author_id);
      const mine = n.author_id === S.me.id;
      return `<div class="msg">
        ${avatar(m, 34)}
        <div class="msg-body">
          <div class="msg-head"><b>${esc(m ? fullName(m) : 'Alguien')}</b><small>${ago(n.created_at)}</small>
            ${mine || S.me.role === 'admin' ? `<button class="link-btn msg-del" data-act="deleteOppNote" data-id="${n.id}">Borrar</button>` : ''}</div>
          <div class="msg-text">${linkify(n.body)}</div>
        </div>
      </div>`;
    }).join('')}</div>` : '<div class="empty small">Todavía no hay notas. Cuenta qué te parece, si vamos, quién se encarga…</div>'}
    <form class="inline-form answer-form" data-form="oppNote" data-key="o${id}" data-opp="${id}">
      <textarea name="title" placeholder="Escribe una nota para el equipo…" aria-label="Nota"></textarea>
      <button class="btn primary">Añadir nota</button>
    </form>
  </section>`;
}

/* ---------- Novedades ---------- */

const newsUnread = () => S.data.activity.filter((a) => a.id > (S.me.news_seen_id || 0) && a.actor_id !== S.me.id);
const chatUnread = () => S.data.chat.filter((c) => c.id > (S.me.chat_seen_id || 0) && c.member_id !== S.me.id);

// Marca como leído hasta el último elemento (sin quitar el resaltado de lo que se está viendo ahora).
function markSeen(kind, list) {
  const maxId = list.reduce((mx, x) => Math.max(mx, x.id), 0);
  const key = kind === 'news' ? 'news_seen_id' : 'chat_seen_id';
  if (!maxId || maxId <= (S.me[key] || 0)) return;
  S.me[key] = maxId;
  api('POST', kind === 'news' ? '/news/seen' : '/chat/seen', { id: maxId }).catch(() => {});
  setTimeout(() => { if (S.me && !modalOpts) render(); }, 0); // quita el aviso rojo del menú
}

const NEWS_ICON = {
  projects: 'folder', steps: 'folder', paso: 'tick', tasks: 'list', meetings: 'video', ideas: 'bulb', questions: 'help',
  respuesta: 'chat', contacts: 'phone', contacto: 'phone', opportunities: 'spark', nota: 'chat', documento: 'file',
};

function vNovedades() {
  if (S.ui.newsFrom === undefined) S.ui.newsFrom = S.me.news_seen_id || 0;
  const list = S.data.activity;
  const fresh = list.filter((a) => a.id > S.ui.newsFrom && a.actor_id !== S.me.id).length;
  markSeen('news', list);
  let html = '';
  let lastDay = '';
  for (const a of list) {
    const day = isoDate(new Date(a.created_at.replace(' ', 'T') + 'Z'));
    if (day !== lastDay) {
      const dd = dayDiff(day);
      html += `<div class="month">${dd === 0 ? 'Hoy' : dd === 1 ? 'Ayer' : `${DAYS[weekdayOf(day) - 1]}, ${fmtDate(day)}`}</div>`;
      lastDay = day;
    }
    const m = member(a.actor_id);
    const isNew = a.id > S.ui.newsFrom && a.actor_id !== S.me.id;
    const time = new Date(a.created_at.replace(' ', 'T') + 'Z').toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    html += `<a class="news ${isNew ? 'unread' : ''}" href="${esc(String(a.link || '').startsWith('#/') ? a.link : '#/novedades')}">
      ${a.actor_id ? avatar(m, 34) : /\(agente\)$/.test(a.actor_name || '') ? botAvatar(34) : avatar(null, 34)}
      <div><b>${esc(m ? (m.id === S.me.id ? 'Tú' : shortName(m)) : a.actor_name || 'Alguien')}</b> ${esc(a.title)}</div>
      <small>${isNew ? '<span class="dot-new">Nuevo</span>' : ''}${time}</small>
      <i class="news-ic">${icon(NEWS_ICON[a.kind] || 'spark')}</i>
    </a>`;
  }
  head('Novedades', fresh ? `${plural(fresh, 'novedad', 'novedades')} sin leer` : 'Lo último que ha hecho el equipo');
  return list.length ? `<div class="card news-list">${html}</div>`
    : `<div class="card">${empty('Todavía no hay novedades', 'Aquí aparecerá lo que vaya haciendo el equipo: tareas, reuniones, pasos, contactos, becas…')}</div>`;
}

/* ---------- Chat ---------- */

// En pantallas táctiles Intro hace un salto de línea y se envía con el botón (no hay Mayús+Intro).
const touchKeyboard = () => matchMedia('(pointer: coarse)').matches;

// Solo la lista de mensajes: se puede volver a pintar sin tocar el cuadro de texto.
function chatListHtml() {
  if (S.ui.chatFrom === undefined) S.ui.chatFrom = S.me.chat_seen_id || 0;
  const list = S.data.chat;
  markSeen('chat', list);
  head('Chat', 'Para hablar entre el equipo');
  let html = '';
  let lastDay = '';
  let prev = null;
  let newMarked = false;
  for (const c of list) {
    const d = new Date(c.created_at.replace(' ', 'T') + 'Z');
    const day = isoDate(d);
    if (day !== lastDay) {
      const dd = dayDiff(day);
      html += `<div class="chat-day"><span>${dd === 0 ? 'Hoy' : dd === 1 ? 'Ayer' : `${DAYS[weekdayOf(day) - 1]}, ${fmtDate(day)}`}</span></div>`;
      lastDay = day;
      prev = null;
    }
    const m = member(c.member_id);
    const mine = c.member_id === S.me.id;
    const grouped = prev && prev.member_id === c.member_id && (d - new Date(prev.created_at.replace(' ', 'T') + 'Z')) < 5 * 60e3;
    if (!mine && c.id > S.ui.chatFrom && !newMarked) { html += '<div class="chat-new"><span>Mensajes nuevos</span></div>'; newMarked = true; }
    html += `<div class="bubble-row ${mine ? 'mine' : ''} ${grouped ? 'grouped' : ''}">
      ${mine ? '' : grouped ? '<span class="av-space"></span>' : avatar(m, 32)}
      <div class="bubble">
        ${!mine && !grouped ? `<b>${esc(m ? shortName(m) : 'Alguien')}</b>` : ''}
        ${byId(S.data.documents, c.document_id) ? chatDoc(byId(S.data.documents, c.document_id)) : `<div class="bubble-text">${linkify(c.body)}</div>`}
        <small>${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
          ${mine || S.me.role === 'admin' ? `<button class="bubble-del" data-act="deleteChat" data-id="${c.id}" title="Borrar mensaje" aria-label="Borrar mensaje">${icon('close')}</button>` : ''}</small>
      </div>
    </div>`;
    prev = c;
  }
  return html || '<div class="empty">Todavía no hay mensajes. ¡Escribe el primero!</div>';
}

function vChat() {
  const list = chatListHtml();
  const hint = touchKeyboard() ? 'Escribe un mensaje…' : 'Escribe un mensaje… (Intro para enviar, Mayús+Intro para salto de línea)';
  return `<div class="card chat-card">
    <div class="chat-box" id="chat-box">${list}</div>
    <form class="chat-form" data-form="chat">
      <textarea id="chat-input" name="body" rows="1" enterkeyhint="${touchKeyboard() ? 'enter' : 'send'}" placeholder="${hint}" aria-label="Mensaje">${esc(S.ui.chatDraft || '')}</textarea>
      <button class="btn primary" aria-label="Enviar">Enviar</button>
    </form>
  </div>`;
}

/* ---------- Contactos ---------- */

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const filesOf = (cid) => S.data.contactFiles.filter((f) => f.contact_id === cid);
// Las imágenes del equipo piden sesión. En calendario.win se bajan con la llave y se muestran desde la memoria.
const imgCache = new Map();
const imgSrc = (url) => (PERSONAL ? `${imgCache.get(url) ? `src="${imgCache.get(url)}"` : ''} data-img="${url}"` : `src="${url}"`);
function loadImages() {
  if (!PERSONAL) return;
  for (const el of document.querySelectorAll('img[data-img]:not([src])')) {
    const url = el.dataset.img;
    if (imgCache.has(url)) { if (imgCache.get(url)) el.src = imgCache.get(url); continue; }
    imgCache.set(url, '');
    call(url.slice(4)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status)))).then((b) => {
      imgCache.set(url, URL.createObjectURL(b));
      document.querySelectorAll(`img[data-img="${url}"]`).forEach((x) => { x.src = imgCache.get(url); });
    }).catch(() => imgCache.delete(url));
  }
}
const fileUrl = (f) => `/api/contact_files/${f.id}`;

// Imágenes adjuntas: las que ya son pequeñas se suben tal cual; las grandes (o en formatos raros,
// como las fotos HEIC del iPhone) se pasan a JPG y se reducen hasta que caben en 1,4 MB.
const MAX_IMAGE = 1_400_000;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

const blobToB64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(new Error('No se ha podido leer la imagen'));
  r.readAsDataURL(blob);
});

async function prepareImage(file) {
  const baseName = (file.name || 'captura').replace(/\.[^.]+$/, '') || 'captura';
  if (IMAGE_TYPES.includes(file.type) && file.size <= MAX_IMAGE) {
    return { name: file.name || `${baseName}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`, mime: file.type, data: await blobToB64(file) };
  }
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('No se puede leer esa imagen. Prueba con una PNG o JPG.');
  }
  const canvas = document.createElement('canvas');
  for (const [side, q] of [[2400, 0.85], [2000, 0.8], [1600, 0.75], [1200, 0.7], [900, 0.65]]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff'; // las zonas transparentes de una PNG quedan en blanco, no en negro
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));
    if (blob && blob.size <= MAX_IMAGE) return { name: `${baseName}.jpg`, mime: 'image/jpeg', data: await blobToB64(blob) };
  }
  throw new Error('La imagen es demasiado grande');
}

async function uploadContactFile(cid, file) {
  if (!file) return;
  if (S.uploading) return toast('Espera a que termine la subida anterior');
  S.uploading = true;
  const zone = $('#dropzone');
  if (zone) zone.classList.add('busy');
  try {
    await run(async () => {
      if (file.type && !file.type.startsWith('image/')) throw new Error('Solo se pueden adjuntar imágenes');
      const img = await prepareImage(file);
      await api('POST', `/contacts/${cid}/files`, img);
      if (modalOpts && modalOpts.attachTo === cid) closeModal();
      toast('Imagen adjuntada');
      await refresh(true);
    });
  } finally {
    S.uploading = false;
    $('#dropzone')?.classList.remove('busy');
  }
}

const CHANNELS = { email: 'Correo', telefono: 'Teléfono', reunion: 'Reunión', whatsapp: 'WhatsApp', presencial: 'En persona', otro: 'Otro' };

function contactCard(c) {
  const p = project(c.project_id);
  const owner = member(c.owner_id);
  const future = c.status === 'futuro';
  const late = future && c.contact_date && c.contact_date < today();
  return `<div class="card qcard contact ${c.status}">
    <div class="qicon">${icon(future ? 'calendar' : 'phone')}</div>
    <div class="qmain" data-act="editContact" data-id="${c.id}">
      <h3>${esc(c.entity)}</h3>
      ${c.person ? `<p>${esc(c.person)}</p>` : ''}
      <div class="trow-meta">
        ${projTag(p)}
        ${c.proposed_time ? `<span class="chip blue">${icon('clock')}Hora propuesta: ${esc(c.proposed_time)}</span>` : ''}
        <span class="chip date ${late ? 'late' : ''}">${icon('calendar')}${c.contact_date ? (late ? `Pendiente desde el ${fmtDate(c.contact_date)}` : fmtDate(c.contact_date)) : 'Sin fecha'}</span>
        ${c.channel ? `<span class="chip who">${esc(CHANNELS[c.channel] || c.channel)}</span>` : ''}
        ${owner ? `<span class="chip who">${icon('user')}${esc(shortName(owner))}</span>` : ''}
      </div>
      ${c.next_step ? `<p class="next"><b>Siguiente paso:</b> ${esc(c.next_step)}</p>` : ''}
      ${c.notes ? `<p class="notes">${esc(c.notes)}</p>` : ''}
    </div>
    ${future
      ? `<button class="btn small" data-act="setContactStatus" data-id="${c.id}" data-v="realizado" title="Marcar como realizado">${icon('tick')}Hecho</button>`
      : `<button class="btn small" data-act="followUpContact" data-id="${c.id}" title="Planificar el siguiente contacto con esta entidad">${icon('plus')}Seguimiento</button>`}
    <div class="cfiles">
      ${filesOf(c.id).map((f) => `<button type="button" class="cfile" data-act="viewContactFile" data-id="${f.id}" title="Ver en grande">
        <img ${imgSrc(fileUrl(f))} alt="${esc(f.name)}" loading="lazy" decoding="async"></button>`).join('')}
      <button type="button" class="cfile-add" data-act="attachContactFile" data-id="${c.id}" title="Adjuntar una imagen: la captura de un correo, una respuesta…">${icon('image')}Adjuntar imagen</button>
    </div>
  </div>`;
}

function vContactos() {
  const pf = S.ui.contactProject || '';
  const list = S.data.contacts.filter((c) => !pf || String(c.project_id) === pf);
  const done = list.filter((c) => c.status === 'realizado')
    .sort((a, b) => (b.contact_date || '').localeCompare(a.contact_date || '') || b.id - a.id);
  const next = list.filter((c) => c.status === 'futuro')
    .sort((a, b) => (a.contact_date || '9999').localeCompare(b.contact_date || '9999') || a.id - b.id);
  head('Contactos', 'Con quién hemos hablado y con quién toca hablar', `<button class="btn primary" data-act="newContact" data-status="futuro">${icon('plus')}Nuevo contacto</button>`);
  return `<div class="toolbar">
    <select data-change="contactProject" aria-label="Filtrar por proyecto">
      <option value="">Todos los proyectos</option>
      ${S.data.projects.filter((p) => !p.archived).map((p) => `<option value="${p.id}"${pf === String(p.id) ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}
    </select>
  </div>
  <div class="cols-m contacts-cols">
    <section>
      <div class="card-head"><h2>${icon('calendar')}Contactos futuros<span class="count">${next.length}</span></h2>
        <button class="link-btn" data-act="newContact" data-status="futuro">+ Añadir</button></div>
      <div class="qlist">${next.map(contactCard).join('') || `<div class="card">${empty('Nada pendiente', 'Apunta aquí a quién hay que contactar y cuándo.')}</div>`}</div>
    </section>
    <section>
      <div class="card-head"><h2>${icon('phone')}Contactos realizados<span class="count">${done.length}</span></h2>
        <button class="link-btn" data-act="newContact" data-status="realizado">+ Añadir</button></div>
      <div class="qlist">${done.map(contactCard).join('') || `<div class="card">${empty('Aún no hay contactos realizados')}</div>`}</div>
    </section>
  </div>`;
}

/* ---------- Documentos ---------- */

// En la app instalada en iPhone/iPad, un enlace que se abre en otra pestaña va a Safari, que no tiene
// la sesión de la app. Ahí los archivos se descargan con la sesión y se muestran dentro de la app.
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const fileAttrs = (name, mime) => `data-file data-fname="${esc(name || 'archivo')}" data-mime="${esc(mime || '')}"`;

async function openFileInApp(a) {
  const url = a.getAttribute('href');
  const name = a.dataset.fname || 'archivo';
  const r = await call(url.replace(/^\/api/, ''));
  if (r.status === 401) { const e = new Error('Sesión no iniciada'); e.status = 401; throw e; }
  if (!r.ok) throw new Error('No se ha podido abrir el archivo');
  const blob = await r.blob();
  const obj = URL.createObjectURL(blob);
  const type = blob.type || a.dataset.mime || '';
  const file = new File([blob], name, { type });
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const body = type.startsWith('image/') ? `<img src="${obj}" alt="${esc(name)}">`
    : type.startsWith('video/') ? `<video src="${obj}" controls playsinline></video>`
    : type.startsWith('audio/') ? `<audio src="${obj}" controls></audio>`
    : type === 'application/pdf' ? `<iframe class="pdf-frame" src="${obj}" title="${esc(name)}"></iframe>`
    : `<p class="hint">Este archivo no se puede ver aquí. Guárdalo o compártelo para abrirlo con otra app.</p>`;
  rawModal(`<header><h2>${esc(name)}</h2><button type="button" class="icon-btn" data-act="closeModal" aria-label="Cerrar">${icon('close')}</button></header>
    <div class="modal-body plain viewer">${body}</div>
    <footer><span class="grow"></span>
      ${canShare ? '<button type="button" class="btn" data-act="shareFile">Compartir o guardar</button>' : ''}
      <a class="btn" href="${obj}" download="${esc(name)}">${icon('download')}Descargar</a>
      <button type="button" class="btn primary" data-act="closeModal">Cerrar</button></footer>`, 'wide');
  modalOpts.file = file;
  modalOpts.onClose = () => URL.revokeObjectURL(obj);
}

// En calendario.win un enlace directo al archivo no llevaría la llave: se baja con ella y se abre o se guarda
async function downloadInApp(a) {
  const r = await call(a.getAttribute('href').slice(4));
  if (!r.ok) throw new Error('No se ha podido descargar');
  const name = a.dataset.fname || ((r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/) || [])[1] || `${a.getAttribute('href').split('/').pop().split('?')[0]}.json`;
  const obj = URL.createObjectURL(await r.blob());
  Object.assign(document.createElement('a'), { href: obj, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(obj), 60000);
}
if (PERSONAL) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/api/"]');
    if (!a) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    run(() => (a.hasAttribute('download') ? downloadInApp(a) : openFileInApp(a)));
  }, true);
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-file]');
  if (!a || !STANDALONE || e.defaultPrevented) return;
  if (a.closest('.overlay') && a.getAttribute('href').startsWith('blob:')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  run(() => openFileInApp(a));
}, true);

const docsOf = (pid) => S.data.documents.filter((d) => d.project_id === pid);
const docUrl = (d, download = false) => `/api/documents/${d.id}/file${download ? '?download=1' : ''}`;
// Archivo, enlace o nota
const docKind = (d) => (d.name ? 'file' : d.url ? 'link' : 'note');
const docExt = (d) => ({ link: 'WEB', note: 'NOTA' }[docKind(d)] || ((d.name.match(/\.([a-z0-9]+)$/i) || [, 'archivo'])[1].toUpperCase()));
// Atributos para abrirlo: el archivo, la web del enlace o (en una nota) su ficha
const docOpen = (d) => (docKind(d) === 'file' ? `href="${docUrl(d)}" target="_blank" rel="noopener" ${fileAttrs(d.name, d.mime)}`
  : docKind(d) === 'link' ? `href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener"`
  : `href="#" data-act="editDoc" data-id="${d.id}"`);
const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const MAX_DOC = 95 * 1024 * 1024;

const docLine = (d) => `<a class="trow" ${docOpen(d)}><span class="trow-main"><span class="trow-title">${esc(d.title)}</span></span><span class="doc-ext">${esc(docExt(d))}</span></a>`;
const chatDoc = (d) => `<a class="chat-doc" ${docOpen(d)}>${/^image\//.test(d.mime) ? `<img ${imgSrc(docUrl(d))} alt="" loading="lazy" decoding="async">` : icon(docKind(d) === 'link' ? 'link' : 'file')}<span><b>${esc(d.title)}</b><small>${esc(docExt(d))}${d.name ? ` · ${fmtSize(d.size)}` : ''}</small></span></a>${d.notes ? `<div class="bubble-text">${linkify(d.notes)}</div>` : ''}`;

// Al final de cada sección (y de cada ficha) sale lo que el equipo ha subido a ella
function sectionFiles(r) {
  if (!UPLOAD_TO.includes(r.page) || r.page === 'documentos' || r.page === 'chat' || (r.id && !ITEM_PAGES.includes(r.page))) return '';
  const list = S.data.documents.filter((d) => d.section === r.page && (!r.id || d.item_id === r.id));
  return `<section class="sec-files">
    <div class="card-head"><h2>${icon('file')}Archivos, enlaces y notas<span class="count">${list.length}</span></h2>
      <button class="link-btn" data-act="newDoc">+ Subir</button></div>
    ${list.length ? `<div class="qlist">${list.map(docCard).join('')}</div>` : '<div class="empty small">Todavía no hay nada subido aquí.</div>'}
  </section>`;
}

function docCard(d) {
  const by = member(d.created_by);
  const ext = docExt(d);
  const kind = ext === 'PDF' ? 'pdf' : /^(DOCX?|ODT|TXT|MD)$/.test(ext) ? 'doc' : /^(XLSX?|ODS|CSV)$/.test(ext) ? 'xls'
    : /^(PPTX?|ODP)$/.test(ext) ? 'ppt' : /^(image|video|audio)\//.test(d.mime) ? 'img' : docKind(d) === 'file' ? '' : `k-${docKind(d)}`;
  const isFile = docKind(d) === 'file';
  return `<div class="card qcard docrow">
    <a class="doc-ic ${kind}" ${docOpen(d)} title="Abrir">${esc(ext.slice(0, 4))}</a>
    <div class="qmain" data-act="editDoc" data-id="${d.id}">
      <h3>${esc(d.title)}</h3>
      ${d.notes ? `<p class="doc-text">${linkify(d.notes)}</p>` : ''}
      <div class="trow-meta">
        ${projTag(project(d.project_id))}
        ${route().page === 'documentos' && d.section !== 'documentos' ? `<span class="chip blue">${esc(navLabel(d.section))}</span>` : ''}
        ${docKind(d) === 'note' ? '' : `<span class="chip doc-name"><span>${esc(isFile ? `${d.name} · ${fmtSize(d.size)}` : prettyUrl(d.url))}</span></span>`}
        <span class="chip who">${icon('user')}${by ? esc(shortName(by)) : 'Alguien'} · ${fmtDate(String(d.created_at).slice(0, 10))}</span>
      </div>
    </div>
    <div class="doc-actions">
      ${!isFile || /^(image|video|audio)\/|\/pdf$/.test(d.mime) ? `<a class="btn small" ${docOpen(d)}>${icon('link')}Abrir</a>` : ''}
      ${isFile ? `<a class="btn small" href="${docUrl(d, true)}" download ${fileAttrs(d.name, d.mime)}>${icon('download')}Descargar</a>` : ''}
    </div>
  </div>`;
}

function vDocumentos() {
  const pf = S.ui.docProject || '';
  const sf = S.ui.docSection || '';
  const list = S.data.documents.filter((d) => !sf || d.section === sf).filter((d) => !pf || (pf === 'none' ? !d.project_id : String(d.project_id) === pf));
  head('Documentos', 'Todo lo que sube el equipo, en un solo sitio');
  return `<div class="toolbar">
    <select data-change="docProject" aria-label="Filtrar por proyecto">
      <option value="">Todos los proyectos</option>
      ${S.data.projects.filter((p) => !p.archived || S.data.documents.some((d) => d.project_id === p.id))
        .map((p) => `<option value="${p.id}"${pf === String(p.id) ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}
      <option value="none"${pf === 'none' ? ' selected' : ''}>Sin proyecto</option>
    </select>
    <select data-change="docSection" aria-label="Filtrar por sección">
      <option value="">Todas las secciones</option>
      ${UPLOAD_TO.map((k) => `<option value="${k}"${sf === k ? ' selected' : ''}>${esc(navLabel(k))}</option>`).join('')}
    </select>
  </div>
  ${list.length ? `<div class="qlist">${list.map(docCard).join('')}</div>`
    : `<div class="card">${empty(pf || sf ? 'Nada con ese filtro' : 'Aún no hay documentos', 'Cualquiera del equipo puede subir archivos de cualquier tipo, enlaces y notas.', `<button class="btn primary" data-act="newDoc">Subir</button>`)}</div>`}`;
}

/* ---------- Calendario ---------- */

function calItems() {
  const d = S.data;
  const t0 = today();
  const items = [];
  for (const t of visibleTasks()) {
    if (t.due_date) {
      items.push({
        date: t.due_date, kind: 'task', id: t.id, label: t.title, color: project(t.project_id)?.color,
        done: t.status === 'hecho', late: t.status !== 'hecho' && t.due_date < t0,
      });
    }
  }
  for (const m of d.meetings) {
    items.push({ date: m.held_at.slice(0, 10), kind: 'meet', id: m.id, label: `${m.held_at.slice(11, 16)} ${m.title}` });
  }
  for (const s of d.steps) {
    const p = project(s.project_id);
    if (s.due_date && p && !p.archived) {
      items.push({ date: s.due_date, kind: 'step', id: p.id, label: `${p.name}: ${s.title}`, color: p.color, done: s.status === 'hecho' });
    }
  }
  for (const p of d.projects) {
    if (p.target_date && !p.archived) items.push({ date: p.target_date, kind: 'goal', id: p.id, label: `Objetivo de ${p.name}`, color: p.color });
  }
  for (const o of d.opportunities) {
    if (o.status === 'descartada') continue;
    if (o.event_date) items.push({ date: o.event_date, kind: 'opp', id: o.id, label: `${OPP_KIND[o.kind]}: ${o.title}` });
    if (o.deadline) items.push({ date: o.deadline, kind: 'opp', id: o.id, label: `Fin de plazo: ${o.title}`, late: o.deadline < t0 });
  }
  for (const c of d.contacts) {
    if (c.contact_date) {
      items.push({
        date: c.contact_date, kind: 'contact', id: c.id, color: project(c.project_id)?.color,
        label: `${c.status === 'futuro' ? 'Contactar' : 'Contacto'}: ${c.entity}${c.proposed_time ? ` (${c.proposed_time})` : ''}`,
        done: c.status === 'realizado', late: c.status === 'futuro' && c.contact_date < t0,
      });
    }
  }
  return items;
}

function calItemHtml(x) {
  const ic = { task: 'tick', meet: 'video', step: 'folder', goal: 'folder', contact: 'phone', opp: 'spark' }[x.kind];
  const attrs = x.kind === 'task' ? `data-act="editTask" data-id="${x.id}"`
    : x.kind === 'contact' ? `data-act="editContact" data-id="${x.id}"`
    : x.kind === 'opp' ? `data-act="go" data-href="#/becas/${x.id}"`
    : `data-act="go" data-href="#/${x.kind === 'meet' ? 'reuniones' : 'proyectos'}/${x.id}"`;
  return `<button class="cal-item ${x.kind} ${x.done ? 'done' : ''} ${x.late ? 'late' : ''}" ${x.color ? `style="--c:${esc(x.color)}"` : ''} ${attrs} title="${esc(x.label)}">${icon(ic)}<span>${esc(x.label)}</span></button>`;
}

function vCalendario() {
  const ym = S.ui.calMonth || today().slice(0, 7);
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const start = new Date(y, m - 1, 1 - ((first.getDay() + 6) % 7));
  const items = calItems();
  const t0 = today();
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    if (i === 35 && day.getMonth() !== m - 1) break;
    const iso = isoDate(day);
    const list = items.filter((x) => x.date === iso);
    cells += `<div class="cal-day ${day.getMonth() !== m - 1 ? 'out' : ''} ${iso === t0 ? 'today' : ''}">
      <div class="cal-num"><b>${day.getDate()}</b><button class="cal-add" data-act="newTask" data-due="${iso}" title="Nueva tarea para este día" aria-label="Nueva tarea el día ${day.getDate()}">+</button></div>
      ${list.slice(0, 4).map(calItemHtml).join('')}${list.length > 4 ? `<div class="cal-more">+${list.length - 4} más</div>` : ''}
    </div>`;
  }
  const monthItems = items.filter((x) => x.date.slice(0, 7) === ym).sort((a, b) => a.date.localeCompare(b.date));
  head('Calendario', 'Fechas de tareas, reuniones y proyectos', `<button class="btn primary" data-act="newTask">${icon('plus')}Nueva tarea</button>`);
  return `<div class="toolbar cal-nav">
    <button class="btn small" data-act="calMove" data-d="-1" aria-label="Mes anterior">‹</button>
    <b>${MESES_L[m - 1]} ${y}</b>
    <button class="btn small" data-act="calMove" data-d="1" aria-label="Mes siguiente">›</button>
    <button class="btn small" data-act="calMove" data-d="0">Hoy</button>
  </div>
  <div class="card" style="overflow:hidden"><div class="cal">${DAYS.map((n) => `<div class="cal-head">${n.slice(0, 3)}</div>`).join('')}${cells}</div></div>
  <section class="card pad cal-agenda">
    <div class="card-head"><h2>${icon('calendar')}Este mes</h2></div>
    ${monthItems.length ? monthItems.map((x) => `<div class="agenda-row"><small>${fmtDate(x.date)}</small>${calItemHtml(x)}</div>`).join('') : '<div class="empty small">Nada con fecha este mes.</div>'}
  </section>`;
}

/* ---------- Dudas ---------- */

const answersOf = (qid) => S.data.answers.filter((a) => a.question_id === qid);
const askedBy = (q) => {
  const a = member(q.author_id);
  return a ? shortName(a) : q.via_agent ? `${q.via_agent} (agente)` : '—';
};

function agentNote() {
  const k = S.data.agentKeys[0];
  if (!k) {
    return `<div class="note off">${icon('spark')}<div>El agente Hermes todavía no está conectado. Las dudas las contesta el equipo${S.me.role === 'admin' ? ' · <a class="link-btn" href="#/equipo">Conectarlo</a>' : ''}.</div></div>`;
  }
  return `<div class="note">${icon('spark')}<div><b>${esc(k.name)} está conectado.</b> Revisa las dudas abiertas, contesta lo que sabe con la información de los proyectos y marca para una persona lo que no puede resolver.${k.last_used_at ? ` Última revisión: ${ago(k.last_used_at)}.` : ''}</div></div>`;
}

function questionCard(q) {
  const as = answersOf(q.id);
  const last = as[as.length - 1];
  return `<a class="card qcard ${q.status}" href="#/dudas/${q.id}">
    <div class="qicon">${icon(q.status === 'resuelta' ? 'tick' : 'help')}</div>
    <div class="qmain">
      <h3>${esc(q.title)}</h3>
      ${q.body ? `<p class="clamp2">${esc(q.body)}</p>` : ''}
      <div class="trow-meta">
        ${pill(q.status, ST_Q)}
        ${q.needs_human && q.status === 'abierta' ? '<span class="chip amber">Necesita a una persona</span>' : ''}
        ${projTag(project(q.project_id))}
        <span class="chip who">${icon('user')}${esc(askedBy(q))}</span>
        <span class="chip date">${icon('calendar')}${ago(q.created_at)}</span>
        <span class="chip who">${icon('chat')}${as.length}</span>
        ${last?.agent_name ? `<span class="chip agent">${icon('spark')}Contestó ${esc(last.agent_name)}</span>` : ''}
      </div>
    </div>
  </a>`;
}

function vDudas() {
  const f = S.ui.qStatus;
  const all = S.data.questions;
  const list = all.filter((q) => f === 'todas' || q.status === f);
  const n = (s) => all.filter((q) => q.status === s).length;
  const tabs = [['abierta', `Abiertas (${n('abierta')})`], ['respondida', `Respondidas (${n('respondida')})`], ['resuelta', 'Resueltas'], ['todas', 'Todas']];
  head('Dudas', 'Ninguna pregunta se queda sin contestar', `<button class="btn primary" data-act="newQuestion">${icon('plus')}Nueva duda</button>`);
  return `${agentNote()}
  <div class="toolbar"><div class="seg">${tabs.map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-act="setQStatus" data-v="${k}">${l}</button>`).join('')}</div></div>
  ${list.length ? `<div class="qlist">${list.map(questionCard).join('')}</div>`
    : `<div class="card">${f === 'abierta'
      ? empty('No hay dudas abiertas', 'Cuando alguien tenga una pregunta, que la apunte aquí para que no se pierda.', `<button class="btn primary" data-act="newQuestion">Nueva duda</button>`)
      : empty('No hay dudas en este apartado')}</div>`}`;
}

function vDuda(id) {
  const q = byId(S.data.questions, id);
  if (!q) return `<a class="back" href="#/dudas">← Dudas</a><div class="card">${empty('Duda no encontrada')}</div>`;
  const as = answersOf(id);
  const to = member(q.assignee_id);
  return `<a class="back" href="#/dudas">← Dudas</a>
  <div class="phead">
    <div>
      <h1>${esc(q.title)} ${pill(q.status, ST_Q)}</h1>
      <div class="sub">
        <span>Pregunta ${esc(askedBy(q))} · ${ago(q.created_at)}</span>
        ${projTag(project(q.project_id))}
        ${to ? `<span>Dirigida a ${esc(shortName(to))}</span>` : ''}
        ${q.needs_human && q.status === 'abierta' ? '<span class="chip amber">Necesita a una persona</span>' : ''}
      </div>
      ${q.body ? `<p class="desc">${esc(q.body)}</p>` : ''}
    </div>
    <div class="actions">
      <button class="btn" data-act="editQuestion" data-id="${id}">${icon('edit')}Editar</button>
      <button class="btn" data-act="questionToTask" data-id="${id}">Convertir en tarea</button>
      ${q.status === 'resuelta'
        ? `<button class="btn" data-act="setQuestion" data-id="${id}" data-v="abierta">Reabrir</button>`
        : `<button class="btn primary" data-act="setQuestion" data-id="${id}" data-v="resuelta">${icon('tick')}Marcar como resuelta</button>`}
    </div>
  </div>
  <section class="card pad">
    <div class="card-head"><h2>${icon('chat')}Respuestas<span class="count">${as.length}</span></h2></div>
    ${as.length ? `<div class="thread">${as.map((a) => {
      const m = member(a.author_id);
      return `<div class="msg ${a.agent_name ? 'bot' : ''}">
        ${a.agent_name ? botAvatar(34) : avatar(m, 34)}
        <div class="msg-body">
          <div class="msg-head"><b>${esc(a.agent_name ? `${a.agent_name} · agente` : m ? fullName(m) : 'Alguien')}</b><small>${ago(a.created_at)}</small></div>
          <div class="msg-text">${esc(a.body)}</div>
        </div>
      </div>`;
    }).join('')}</div>` : '<div class="empty small">Todavía no hay respuestas.</div>'}
    ${q.status !== 'resuelta' ? `<form class="inline-form answer-form" data-form="answer" data-key="q${id}" data-question="${id}">
      <textarea name="title" placeholder="Escribe una respuesta…" aria-label="Respuesta"></textarea>
      <button class="btn primary">Responder</button>
    </form>` : ''}
  </section>`;
}

/* ---------- Equipo ---------- */

function vEquipo() {
  const admin = S.me.role === 'admin';
  const tasks = visibleTasks();
  const keys = S.data.agentKeys;
  if (admin && S.backups === undefined && !S.backupsLoading) {
    S.backupsLoading = true;
    api('GET', '/backups').then((r) => { S.backups = r.copias; }).catch(() => { S.backups = []; }).finally(() => {
      S.backupsLoading = false;
      if (route().page === 'equipo' && !modalOpts) render();
    });
  }
  const copies = S.backups === undefined
    ? '<div class="keyrow"><div><small>Cargando copias…</small></div></div>'
    : S.backups.length
      ? S.backups.slice(0, 7).map((n) => `<div class="keyrow"><div><b>${fmtDate(n.slice(6))}</b><small>Copia automática de esa noche</small></div><a class="btn small" href="/api/backups/${esc(n)}" download>Descargar</a></div>`).join('')
      : '<div class="keyrow"><div><small>Aún no hay copias automáticas: la primera se hará esta noche.</small></div></div>';
  head('Personas', admin ? 'Solo quien está en esta lista puede entrar' : 'Las personas que forman el equipo',
    `<button class="btn" data-act="logout">${icon('logout')}Cerrar sesión</button>${admin ? `<button class="btn primary" data-act="newMember">${icon('plus')}Añadir persona</button>` : ''}`);
  const reqs = admin ? S.data.accessRequests : [];
  return `${reqs.length ? `<section class="card pad agent-card" style="margin:0 0 18px;border-color:var(--accent-line)">
    <div class="card-head"><h2>${icon('user')}Quieren entrar<span class="count">${reqs.length}</span></h2></div>
    <p>Estas cuentas de Google han intentado entrar y todavía no están en el equipo. Dales acceso solo si las conoces.</p>
    ${reqs.map((q) => `<div class="keyrow">
      ${q.picture ? `<img class="av" style="--s:38px" src="${esc(q.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av none" style="--s:38px">?</span>`}
      <div><b>${esc(q.name || q.email.split('@')[0])}</b><small>${esc(q.email)} · ${q.attempts > 1 ? `lo ha intentado ${q.attempts} veces, la última ` : ''}${ago(q.last_at)}</small></div>
      <button class="btn small danger-ghost" data-act="discardAccess" data-id="${q.id}">Descartar</button>
      <button class="btn small primary" data-act="approveAccess" data-id="${q.id}">Dar acceso</button>
    </div>`).join('')}
  </section>` : ''}
  <div class="card people">
    ${S.data.members.map((m) => {
      const n = tasks.filter((t) => t.assignee_id === m.id && t.status !== 'hecho').length;
      const can = admin || m.id === S.me.id;
      return `<div class="prow">
        ${avatar(m, 42)}
        <div class="person-main"><b>${esc(fullName(m))}${m.role === 'admin' ? '<span class="pill admin">Administrador</span>' : ''}${m.id === S.me.id ? '<span class="pill">Tú</span>' : ''}</b><small>${esc(m.email)}</small></div>
        <div class="person-side"><div>${plural(n, 'tarea pendiente', 'tareas pendientes')}</div><div>${m.last_login ? 'Último acceso ' + fmtUtc(m.last_login) : 'Aún no ha entrado'}</div></div>
        ${can ? `<button class="icon-btn" data-act="editMember" data-id="${m.id}" title="Editar" aria-label="Editar a ${esc(fullName(m))}">${icon('edit')}</button>` : '<span style="width:36px"></span>'}
      </div>`;
    }).join('')}
  </div>
  ${admin ? `<section class="card pad agent-card">
    <div class="card-head"><h2>${icon('spark')}Agente Hermes</h2><button class="btn small" data-act="newAgentKey">${icon('plus')}Generar clave</button></div>
    <p>Tu agente local puede leer un resumen de proyectos, tareas, reuniones y horarios, y encargarse de las dudas: contestarlas, apuntar nuevas y avisar cuando hace falta una persona. No puede cambiar proyectos, tareas ni personas.</p>
    ${keys.length ? keys.map((k) => `<div class="keyrow">${botAvatar(34)}
      <div><b>${esc(k.name)}</b><small>Clave creada el ${fmtUtc(k.created_at)} · ${k.last_used_at ? 'último uso ' + ago(k.last_used_at) : 'aún sin usar'}</small></div>
      <button class="btn small danger-ghost" data-act="revokeAgentKey" data-id="${k.id}">Revocar</button></div>`).join('')
      : '<div class="keyrow"><div><small>Todavía no hay ninguna clave. Genera una para conectar el agente.</small></div></div>'}
  </section>
  <section class="card pad agent-card">
    <div class="card-head"><h2>${icon('archive')}Copias de seguridad</h2><a class="btn small" href="/api/backup" download>Descargar copia ahora</a></div>
    <p>Cada noche se guarda sola una copia de todo el contenido del equipo y se conserva 35 días. Descarga una de vez en cuando para tenerla también en tu ordenador.</p>
    ${copies}
  </section>` : ''}`;
}

/* ---------- Formularios (ventana modal) ---------- */

function fieldHtml(f, v) {
  const val = v[f.name] ?? f.default ?? '';
  const cls = `field${f.half ? ' half' : ''}`;
  const lab = `<span>${esc(f.label)}</span>`;
  const hint = f.hint ? `<small>${esc(f.hint)}</small>` : '';
  const req = f.required ? ' required' : '';
  const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '';
  switch (f.type) {
    case 'textarea':
      return `<label class="${cls}">${lab}<textarea name="${f.name}" rows="${f.rows || 4}"${ph}${req}>${esc(val)}</textarea>${hint}</label>`;
    case 'select':
      return `<label class="${cls}">${lab}<select name="${f.name}"${req}>${f.options.map(([k, l]) =>
        `<option value="${esc(k)}"${String(k) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>${hint}</label>`;
    case 'color':
      return `<div class="${cls}">${lab}<div class="swatches">${COLORS.map((c) =>
        `<label title="${c}"><input type="radio" name="${f.name}" value="${c}"${c === (val || COLORS[0]) ? ' checked' : ''}><i style="--c:${c}"></i></label>`).join('')}</div></div>`;
    case 'members': {
      const sel = new Set(val || []);
      return `<div class="${cls}">${lab}<div class="chips">${S.data.members.map((m) =>
        `<label><input type="checkbox" name="${f.name}" value="${m.id}"${sel.has(m.id) ? ' checked' : ''}><span>${avatar(m, 24)}${esc(shortName(m))}</span></label>`).join('')}</div></div>`;
    }
    case 'days': {
      const sel = new Set(val || []);
      return `<div class="${cls}">${lab}<div class="chips days">${DAYS.map((n, i) =>
        `<label><input type="checkbox" name="${f.name}" value="${i + 1}"${sel.has(i + 1) ? ' checked' : ''}><span>${n.slice(0, 3)}</span></label>`).join('')}</div>${hint}</div>`;
    }
    default:
      return `<label class="${cls}">${lab}<input type="${f.type || 'text'}" name="${f.name}" value="${esc(val)}"${ph}${req} autocomplete="off">${hint}</label>`;
  }
}

let modalOpts = null;

function formModal(o) {
  modalOpts = o;
  const v = o.values || {};
  modalRoot.innerHTML = `<div class="overlay" data-act="closeModal">
    <form class="modal" id="mform" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
      <header><h2>${esc(o.title)}</h2><button type="button" class="icon-btn" data-act="closeModal" aria-label="Cerrar">${icon('close')}</button></header>
      <div class="modal-body">${o.fields.map((f) => fieldHtml(f, v)).join('')}</div>
      <footer>
        ${o.onDelete ? `<button type="button" class="btn danger-ghost" data-act="modalDelete">${esc(o.deleteLabel || 'Eliminar')}</button>` : ''}
        <span class="grow"></span>
        ${(o.extra || []).map((x, i) => `<button type="button" class="btn" data-act="modalExtra" data-i="${i}">${esc(x.label)}</button>`).join('')}
        <button type="button" class="btn" data-act="closeModal">Cancelar</button>
        <button class="btn primary">${esc(o.submitLabel || 'Guardar')}</button>
      </footer>
    </form>
  </div>`;
  const first = $('#mform input:not([type=radio]):not([type=checkbox]), #mform textarea');
  if (first) {
    first.focus();
    if (first.select && !v[o.fields[0].name]) first.select();
  }
}

function closeModal() {
  if (modalOpts && modalOpts.onClose) modalOpts.onClose();
  modalOpts = null;
  modalRoot.innerHTML = '';
  if (S.stale && S.me) render();
}

function modalValues() {
  const form = $('#mform');
  const out = {};
  for (const f of modalOpts.fields) {
    if (f.type === 'members' || f.type === 'days') {
      out[f.name] = [...form.querySelectorAll(`[name="${f.name}"]:checked`)].map((i) => Number(i.value));
    } else if (f.type === 'color') {
      out[f.name] = form.querySelector(`[name="${f.name}"]:checked`)?.value || (modalOpts.values || {})[f.name] || COLORS[0];
    } else {
      let val = form.elements[f.name].value;
      if (f.int) val = val === '' ? null : Number(val);
      out[f.name] = val;
    }
  }
  return out;
}

const memberOpts = (nullLabel = 'Sin asignar') => [['', nullLabel], ...S.data.members.map((m) => [m.id, fullName(m)])];
const projectOpts = (currentId) => [
  ['', 'General (sin proyecto)'],
  ...S.data.projects.filter((p) => !p.archived || p.id === currentId).map((p) => [p.id, p.name]),
];
const opts = (labels) => Object.entries(labels);

const F = {
  project: () => [
    { name: 'name', label: 'Nombre del proyecto', required: true, placeholder: 'Ej. Medikai' },
    { name: 'url', label: 'Web o enlace', placeholder: 'medikai.es' },
    { name: 'description', label: 'Descripción', type: 'textarea', rows: 3, placeholder: '¿De qué va y cuál es el objetivo?' },
    { name: 'status', label: 'Estado', type: 'select', options: opts(ST_PROJECT), half: true, default: 'activo' },
    { name: 'owner_id', label: 'Responsable', type: 'select', options: memberOpts('Sin responsable'), int: true, half: true },
    { name: 'target_date', label: 'Fecha objetivo', type: 'date', half: true },
    { name: 'color', label: 'Color', type: 'color', half: true },
  ],
  step: () => [
    { name: 'title', label: 'Paso', required: true },
    { name: 'status', label: 'Estado', type: 'select', options: opts(ST_TASK), half: true },
    { name: 'due_date', label: 'Fecha prevista', type: 'date', half: true },
    { name: 'notes', label: 'Notas', type: 'textarea', rows: 3 },
  ],
  task: (t) => [
    { name: 'title', label: 'Tarea', required: true, placeholder: '¿Qué hay que hacer?' },
    { name: 'assignee_id', label: 'Responsable', type: 'select', options: memberOpts(), int: true, half: true },
    { name: 'project_id', label: 'Proyecto', type: 'select', options: projectOpts(t?.project_id), int: true, half: true },
    { name: 'status', label: 'Estado', type: 'select', options: opts(ST_TASK), half: true, default: 'pendiente' },
    { name: 'priority', label: 'Prioridad', type: 'select', options: opts(PRIO), half: true, default: 'media' },
    { name: 'due_date', label: 'Fecha límite', type: 'date', half: true },
    { name: 'description', label: 'Detalles', type: 'textarea', rows: 3 },
  ],
  idea: (i) => [
    { name: 'title', label: 'Idea', required: true, placeholder: 'Resúmela en una frase' },
    { name: 'body', label: 'Explicación', type: 'textarea', rows: 4, placeholder: '¿Por qué merece la pena? ¿Cómo sería?' },
    { name: 'project_id', label: 'Proyecto', type: 'select', options: projectOpts(i?.project_id), int: true, half: true },
    { name: 'status', label: 'Estado', type: 'select', options: opts(ST_IDEA), half: true, default: 'nueva' },
  ],
  meeting: (m) => [
    { name: 'title', label: 'Título de la reunión', required: true, placeholder: 'Ej. Seguimiento semanal' },
    { name: 'held_at', label: 'Fecha y hora', type: 'datetime-local', required: true, half: true },
    { name: 'project_id', label: 'Proyecto', type: 'select', options: projectOpts(m?.project_id), int: true, half: true },
    { name: 'meet_link', label: 'Enlace de Google Meet', placeholder: 'meet.google.com/abc-defg-hij' },
    { name: 'attendees', label: 'Asistentes', type: 'members' },
    { name: 'key_points', label: 'Claves de la reunión', type: 'textarea', rows: 5, hint: 'Una clave por línea.' },
    { name: 'decisions', label: 'Decisiones', type: 'textarea', rows: 3, hint: 'Una decisión por línea.' },
  ],
  opportunity: (o) => [
    { name: 'title', label: 'Nombre', required: true, placeholder: 'Ej. Beca de innovación en Atención Primaria' },
    { name: 'kind', label: 'Tipo', type: 'select', options: Object.entries(OPP_KIND), half: true, default: 'beca' },
    { name: 'status', label: 'Estado', type: 'select', options: Object.entries(OPP_ST), half: true, default: 'interesa' },
    { name: 'organizer', label: 'Quién lo organiza o convoca', half: true },
    { name: 'place', label: 'Lugar', placeholder: 'Ciudad, en línea…', half: true },
    { name: 'event_date', label: 'Fecha del evento', type: 'date', half: true },
    { name: 'deadline', label: 'Fin del plazo (solicitud o inscripción)', type: 'date', half: true },
    { name: 'url', label: 'Enlace', placeholder: 'https://…' },
    { name: 'project_id', label: 'Proyecto relacionado', type: 'select', options: projectOpts(o?.project_id), int: true },
    { name: 'description', label: 'Descripción', type: 'textarea', rows: 4, placeholder: 'De qué va, requisitos, importe, por qué nos interesa…' },
  ],
  contact: (c) => [
    { name: 'entity', label: 'Entidad', required: true, placeholder: 'Ej. SEMERGEN Cataluña' },
    { name: 'person', label: 'Persona de contacto', placeholder: 'Nombre, cargo, teléfono o correo' },
    { name: 'status', label: 'Estado', type: 'select', options: [['futuro', 'Por hacer (futuro)'], ['realizado', 'Realizado']], half: true },
    { name: 'contact_date', label: 'Fecha', type: 'date', half: true },
    { name: 'proposed_time', label: 'Hora propuesta', placeholder: 'Ej. 9:00 o «por la mañana»', half: true },
    { name: 'channel', label: 'Vía', type: 'select', options: [['', '—'], ...Object.entries(CHANNELS)], half: true },
    { name: 'project_id', label: 'Proyecto', type: 'select', options: projectOpts(c?.project_id), int: true, half: true },
    { name: 'owner_id', label: 'Responsable', type: 'select', options: memberOpts('Sin responsable'), int: true, half: true },
    { name: 'next_step', label: 'Siguiente paso', placeholder: '¿Qué queda pendiente con esta entidad?' },
    { name: 'notes', label: 'Notas', type: 'textarea', rows: 3 },
  ],
  question: (q) => [
    { name: 'title', label: 'Duda', required: true, placeholder: '¿Qué necesitas saber?' },
    { name: 'body', label: 'Detalles', type: 'textarea', rows: 4, placeholder: 'Contexto, qué has probado, para cuándo lo necesitas…' },
    { name: 'project_id', label: 'Proyecto', type: 'select', options: projectOpts(q?.project_id), int: true, half: true },
    { name: 'assignee_id', label: '¿A quién va dirigida?', type: 'select', options: memberOpts('A cualquiera'), int: true, half: true },
  ],
};

/* ---------- Ventanas informativas, buscador y guía ---------- */

function rawModal(html, cls = '') {
  modalOpts = { raw: true };
  modalRoot.innerHTML = `<div class="overlay" data-act="closeModal"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
}

function infoModal(title, bodyHtml, footHtml = '') {
  rawModal(`<header><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-act="closeModal" aria-label="Cerrar">${icon('close')}</button></header>
    <div class="modal-body plain">${bodyHtml}</div>
    <footer><span class="grow"></span>${footHtml}<button type="button" class="btn primary" data-act="closeModal">Entendido</button></footer>`);
}

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function paletteItems(query) {
  const d = S.data;
  const mio = PERSONAL ? mioNav().map(([k, label, ic]) => ({ ic, label, sub: SOLO_MIO ? 'Sección' : 'Mío', href: `#/mi/${k}` })) : [];
  if (!d) {
    const q = norm(query.trim());
    return mio.filter((x) => norm(x.label).includes(q));
  }
  const all = [
    ...mio,
    ...NAV.map(([k, label, ic]) => ({ ic, label, sub: PERSONAL ? 'Equipo' : 'Sección', href: `#/${k}` })),
    ...d.projects.filter((p) => !p.archived).map((p) => ({ ic: 'folder', label: p.name, sub: 'Proyecto', href: `#/proyectos/${p.id}` })),
    ...visibleTasks().filter((t) => t.status !== 'hecho').map((t) => ({ ic: 'list', label: t.title, sub: 'Tarea', act: 'editTask', id: t.id })),
    ...d.questions.map((q) => ({ ic: 'help', label: q.title, sub: 'Duda', href: `#/dudas/${q.id}` })),
    ...d.opportunities.map((o) => ({ ic: 'spark', label: o.title, sub: OPP_KIND[o.kind], href: `#/becas/${o.id}` })),
    ...d.documents.map((x) => ({ ic: 'file', label: x.title, sub: `${navLabel(x.section)} · ${docExt(x)}`, act: 'editDoc', id: x.id })),
    ...d.contacts.map((c) => ({ ic: 'phone', label: c.entity, sub: c.status === 'futuro' ? 'Contacto por hacer' : 'Contacto realizado', act: 'editContact', id: c.id })),
    ...d.meetings.map((m) => ({ ic: 'video', label: m.title, sub: `Reunión · ${fmtDate(m.held_at)}`, href: `#/reuniones/${m.id}` })),
    ...d.ideas.map((i) => ({ ic: 'bulb', label: i.title, sub: 'Idea', act: 'editIdea', id: i.id })),
  ];
  const f = norm(query.trim());
  return (f ? all.filter((x) => norm(x.label).includes(f)) : all.slice(0, NAV.length)).slice(0, 14);
}

function paletteList(query) {
  S.pal = paletteItems(query);
  return S.pal.length
    ? S.pal.map((x, i) => `<button type="button" class="pal-item" data-act="palGo" data-i="${i}">${icon(x.ic)}<span>${esc(x.label)}</span><small>${esc(x.sub)}</small></button>`).join('')
    : '<div class="empty small">Sin resultados.</div>';
}

const GUIDE_MIO = [
  ['home', 'Mío', 'Tu parte personal: calendario, tareas, viajes, documentos y agentes. Solo la ves tú; el equipo no.'],
  ['users', 'Equipo', 'Proyectos, tareas, chat y reuniones compartidos. Tus tareas y las reuniones del equipo salen también en tu calendario.'],
];
const GUIDE_SOLO = [
  ['home', 'Inicio', 'Tu día de un vistazo: lo de hoy, lo próximo, tus tareas y tus notas.'],
  ['plus', 'Añadir', 'El botón de arriba apunta una cita o una tarea en la sección que estás viendo.'],
  ['search', 'Ir a…', 'Busca cualquier sección por su nombre. También se abre con Ctrl K (⌘ K en el Mac).'],
  ['screen', 'Pantalla encendida', 'Evita que se apague la pantalla mientras tienes Work abierta.'],
];
const GUIDE = [
  ['home', 'Inicio', 'Tu día de un vistazo: tus tareas, las vencidas, las dudas abiertas y cómo va cada proyecto.'],
  ['folder', 'Proyectos', 'Cada proyecto tiene su hoja de ruta. Pulsa el círculo de un paso para marcarlo en curso o hecho. Se pueden archivar y recuperar.'],
  ['list', 'Tareas', 'Lo pendiente de cada persona. Arrastra una tarea a otra columna para reasignarla o cambiarle el estado.'],
  ['upload', 'Subir', 'El botón de arriba, en cualquier sección: archivos de cualquier tipo, enlaces o notas. Se quedan en la sección que elijas y todo se ve también en Documentos.'],
  ['bell', 'Novedades', 'Lo último que ha hecho el equipo. Sale en rojo en el menú cuando hay algo que todavía no has visto.'],
  ['chat', 'Chat', 'Un chat interno para hablar entre el equipo. Intro envía el mensaje; también sale en rojo si tienes mensajes sin leer.'],
  ['spark', 'Becas y eventos', 'Becas, jornadas, eventos o convocatorias que nos pueden interesar. Cualquiera puede añadirlos, dejar notas y eliminarlos. Si tienen plazo, la campana avisa a todos 30, 14, 7, 3 y 1 días antes, y el último día.'],
  ['phone', 'Contactos', 'Entidades con las que hemos hablado (realizados) y con las que toca hablar (futuros), con la hora propuesta y el siguiente paso. «Hecho» pasa un contacto a realizados; «Seguimiento» planifica el siguiente.'],
  ['calendar', 'Calendario', 'Todas las fechas en un mes: tareas que vencen, reuniones y objetivos de los proyectos.'],
  ['clock', 'Horarios', 'Cuándo está disponible cada uno durante la semana.'],
  ['bell', 'Avisos', 'La campana te avisa cuando te asignan una tarea, te preguntan algo o contestan a una duda tuya. Actívalos en cada dispositivo para recibirlos con la app cerrada.'],
  ['video', 'Reuniones', 'Tras cada Google Meet, apunta las claves, las decisiones y quién hace qué. Las acciones se convierten en tareas.'],
  ['bulb', 'Ideas', 'Apunta ideas y votadlas. Una idea aprobada se puede convertir en tarea.'],
  ['help', 'Dudas', 'Cualquier pregunta se apunta aquí para que no se pierda. El agente Hermes contesta lo que sabe y avisa cuando hace falta una persona.'],
  ['search', 'Ir a… (Ctrl K)', 'Busca cualquier proyecto, tarea, duda, reunión o idea y salta directamente.'],
];

const save = (method, path, after) => async (v) => {
  const row = await api(method, path, v);
  await refresh(true);
  if (after) after(row);
};
const remove = (path, after) => async () => {
  await api('DELETE', path);
  if (after) after();
  await refresh(true);
};

function taskModal(values = {}) {
  formModal({ title: 'Nueva tarea', fields: F.task(values), values, submitLabel: 'Crear tarea', onSubmit: save('POST', '/tasks') });
}

/* ---------- Acciones ---------- */

const ACT = {
  closeModal: (ds, el, e) => {
    if (el.classList.contains('overlay') && e.target !== el) return;
    closeModal();
  },
  modalDelete: () => {
    const o = modalOpts;
    if (!confirm(o.deleteConfirm || '¿Seguro que quieres eliminarlo?')) return;
    run(async () => {
      await o.onDelete();
      closeModal();
    });
  },
  modalExtra: (ds) => {
    const x = modalOpts.extra[Number(ds.i)];
    const vals = modalValues();
    closeModal();
    x.onClick(vals);
  },
  logout: () => run(async () => {
    if (PERSONAL) {
      // Cierra las dos: la del equipo (si contesta) y la del calendario en este navegador
      if (S.me) await api('POST', '/auth/logout').catch(() => {});
      localStorage.removeItem(TEAM_KEY);
      S.me = null; S.data = null; S.raw = ''; S.team = TEAM_INI;
      tellMio({ tipo: 'salir' });
      location.hash = '#/mi/inicio';
      render();
      return;
    }
    await api('POST', '/auth/logout');
    window.google?.accounts?.id?.disableAutoSelect?.();
    S.me = null;
    S.data = null;
    S.raw = '';
    render();
  }),

  // Proyectos
  newProject: () => formModal({
    title: 'Nuevo proyecto', fields: F.project(), values: { owner_id: S.me.id, color: COLORS[S.data.projects.length % COLORS.length] },
    submitLabel: 'Crear proyecto', onSubmit: save('POST', '/projects', (p) => { location.hash = `#/proyectos/${p.id}`; }),
  }),
  editProject: (ds) => formModal({ title: 'Editar proyecto', fields: F.project(), values: project(+ds.id), onSubmit: save('PATCH', `/projects/${ds.id}`) }),
  archiveProject: (ds) => {
    if (!confirm('¿Archivar este proyecto? Dejará de aparecer en el panel y podrás recuperarlo cuando quieras.')) return;
    run(async () => {
      await api('PATCH', `/projects/${ds.id}`, { archived: true });
      toast('Proyecto archivado');
      location.hash = '#/proyectos';
      await refresh(true);
    });
  },
  unarchiveProject: (ds) => run(async () => {
    await api('PATCH', `/projects/${ds.id}`, { archived: false });
    toast('Proyecto recuperado');
    await refresh(true);
  }),
  deleteProject: (ds) => {
    if (!confirm('¿Eliminar el proyecto para siempre? Se borrarán también sus pasos y tareas. No se puede deshacer.')) return;
    run(async () => {
      await api('DELETE', `/projects/${ds.id}`);
      location.hash = '#/proyectos';
      await refresh(true);
    });
  },
  toggleArchived: () => { S.ui.showArchived = !S.ui.showArchived; render(); },

  // Hoja de ruta
  cycleStep: (ds) => run(async () => {
    const s = byId(S.data.steps, +ds.id);
    const next = { pendiente: 'en_curso', en_curso: 'hecho', hecho: 'pendiente' }[s.status];
    await api('PATCH', `/steps/${s.id}`, { status: next });
    await refresh(true);
  }),
  editStep: (ds) => formModal({
    title: 'Editar paso', fields: F.step(), values: byId(S.data.steps, +ds.id),
    onSubmit: save('PATCH', `/steps/${ds.id}`), onDelete: remove(`/steps/${ds.id}`),
  }),
  moveStep: (ds) => run(async () => {
    const s = byId(S.data.steps, +ds.id);
    const list = stepsOf(s.project_id);
    const i = list.indexOf(s);
    const j = i + Number(ds.dir);
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((x, k) => (x.position === k + 1 ? null : api('PATCH', `/steps/${x.id}`, { position: k + 1 }))));
    await refresh(true);
  }),

  // Tareas
  newTask: (ds) => taskModal({
    assignee_id: ds.assignee ? Number(ds.assignee) : S.me.id,
    project_id: ds.project ? Number(ds.project) : S.ui.taskProject && route().page === 'tareas' ? Number(S.ui.taskProject) : null,
    due_date: ds.due || null,
  }),
  editTask: (ds) => {
    const t = byId(S.data.tasks, +ds.id);
    formModal({
      title: 'Editar tarea', fields: F.task(t), values: t,
      onSubmit: save('PATCH', `/tasks/${t.id}`), onDelete: remove(`/tasks/${t.id}`),
    });
  },
  toggleTask: (ds) => run(async () => {
    const t = byId(S.data.tasks, +ds.id);
    await api('PATCH', `/tasks/${t.id}`, { status: t.status === 'hecho' ? 'pendiente' : 'hecho' });
    await refresh(true);
  }),
  setTaskView: (ds) => { S.ui.taskView = ds.v; render(); },
  toggleDone: () => { S.ui.showDone = !S.ui.showDone; render(); },

  // Horarios
  newBlock: (ds) => {
    const mon = ds.date ? mondayOf(ds.date) : ds.week || S.ui.schedWeek || mondayOf(today());
    formModal({
      title: 'Añadir horario',
      fields: [
        { name: 'member_id', label: 'Persona', type: 'select', options: S.data.members.map((m) => [m.id, fullName(m)]), int: true },
        { name: 'repeat', label: '¿Se repite?', type: 'select', options: [['fecha', `Solo la semana del ${fmtDate(mon)}`], ['semana', 'Todas las semanas (horario habitual)']] },
        { name: 'days', label: 'Días', type: 'days', hint: 'Puedes marcar varios días a la vez.' },
        { name: 'span', label: 'Duración', type: 'select', options: [['horas', 'Con horario'], ['dia', 'Todo el día']], half: true },
        { name: 'category', label: 'Tipo', type: 'select', options: [['', '—'], ...Object.entries(CATS).map(([k, [l]]) => [k, l])], half: true },
        { name: 'start_time', label: 'Desde', type: 'time', half: true, hint: 'No hace falta si es todo el día.' },
        { name: 'end_time', label: 'Hasta', type: 'time', half: true },
        { name: 'label', label: 'Nota (opcional)', placeholder: 'Ej. Oficina, remoto, reunión, de viaje…' },
      ],
      values: {
        member_id: ds.member ? Number(ds.member) : S.me.id,
        repeat: ds.date ? 'fecha' : 'semana',
        days: ds.day ? [Number(ds.day)] : [1, 2, 3, 4, 5],
        span: 'horas', category: '', start_time: '09:00', end_time: '14:00',
      },
      onSubmit: async (v) => {
        if (!v.days.length) throw new Error('Marca al menos un día');
        const { days, repeat, span, ...rest } = v;
        const base = { ...rest, all_day: span === 'dia' };
        await Promise.all(days.map((day) => api('POST', '/schedule_blocks',
          repeat === 'fecha' ? { ...base, on_date: addDays(mon, day - 1) } : { ...base, weekday: day })));
        await refresh(true);
      },
    });
  },
  editBlock: (ds) => {
    const b = byId(S.data.blocks, +ds.id);
    formModal({
      title: b.on_date ? `Horario del ${DAYS[weekdayOf(b.on_date) - 1].toLowerCase()} ${fmtDate(b.on_date)}` : 'Editar horario habitual',
      fields: [
        { name: 'member_id', label: 'Persona', type: 'select', options: S.data.members.map((m) => [m.id, fullName(m)]), int: true, half: true },
        b.on_date
          ? { name: 'on_date', label: 'Fecha', type: 'date', required: true, half: true }
          : { name: 'weekday', label: 'Día (cada semana)', type: 'select', options: DAYS.map((n, i) => [i + 1, n]), int: true, half: true },
        { name: 'span', label: 'Duración', type: 'select', options: [['horas', 'Con horario'], ['dia', 'Todo el día']], half: true },
        { name: 'category', label: 'Tipo', type: 'select', options: [['', '—'], ...Object.entries(CATS).map(([k, [l]]) => [k, l])], half: true },
        { name: 'start_time', label: 'Desde', type: 'time', half: true },
        { name: 'end_time', label: 'Hasta', type: 'time', half: true },
        { name: 'label', label: 'Nota (opcional)' },
      ],
      values: { ...b, span: b.all_day ? 'dia' : 'horas', ...(b.all_day ? { start_time: '', end_time: '' } : {}) },
      onSubmit: async (v) => {
        const { span, ...rest } = v;
        await api('PATCH', `/schedule_blocks/${b.id}`, { ...rest, all_day: span === 'dia' });
        await refresh(true);
      },
      onDelete: remove(`/schedule_blocks/${b.id}`),
    });
  },
  schedMove: (ds) => {
    const d = Number(ds.d);
    S.ui.schedWeek = d ? addDays(S.ui.schedWeek || mondayOf(today()), d) : mondayOf(today());
    render();
  },

  // Ideas
  newIdea: (ds) => formModal({
    title: 'Nueva idea', fields: F.idea(), values: { project_id: ds.project ? Number(ds.project) : null },
    submitLabel: 'Guardar idea', onSubmit: save('POST', '/ideas'),
  }),
  editIdea: (ds) => {
    const i = byId(S.data.ideas, +ds.id);
    formModal({
      title: 'Idea', fields: F.idea(i), values: i,
      onSubmit: save('PATCH', `/ideas/${i.id}`), onDelete: remove(`/ideas/${i.id}`),
      extra: [{ label: 'Convertir en tarea', onClick: (v) => taskModal({ title: v.title, description: v.body, project_id: v.project_id, assignee_id: S.me.id }) }],
    });
  },
  voteIdea: (ds) => run(async () => {
    await api('POST', `/ideas/${ds.id}/vote`, {});
    await refresh(true);
  }),
  setIdeaStatus: (ds) => { S.ui.ideaStatus = ds.v; render(); },

  // Reuniones
  newMeeting: (ds) => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    formModal({
      title: 'Registrar reunión', fields: F.meeting(),
      values: {
        held_at: `${isoDate(d)}T${pad(d.getHours())}:00`,
        project_id: ds.project ? Number(ds.project) : null,
        attendees: S.data.members.map((m) => m.id),
      },
      submitLabel: 'Guardar reunión',
      onSubmit: save('POST', '/meetings', (m) => { location.hash = `#/reuniones/${m.id}`; }),
    });
  },
  editMeeting: (ds) => {
    const m = byId(S.data.meetings, +ds.id);
    formModal({
      title: 'Editar reunión', fields: F.meeting(m), values: m,
      onSubmit: save('PATCH', `/meetings/${m.id}`),
      onDelete: remove(`/meetings/${m.id}`, () => { location.hash = '#/reuniones'; }),
      deleteConfirm: '¿Eliminar esta reunión? Las tareas que salieron de ella se conservan.',
    });
  },

  // Dudas
  newQuestion: (ds) => formModal({
    title: 'Nueva duda', fields: F.question(), values: { project_id: ds.project ? Number(ds.project) : null },
    submitLabel: 'Apuntar duda', onSubmit: save('POST', '/questions', (q) => { location.hash = `#/dudas/${q.id}`; }),
  }),
  editQuestion: (ds) => {
    const q = byId(S.data.questions, +ds.id);
    formModal({
      title: 'Editar duda', fields: F.question(q), values: q,
      onSubmit: save('PATCH', `/questions/${q.id}`),
      onDelete: remove(`/questions/${q.id}`, () => { location.hash = '#/dudas'; }),
      deleteConfirm: '¿Eliminar esta duda y sus respuestas?',
    });
  },
  setQuestion: (ds) => run(async () => {
    await api('PATCH', `/questions/${ds.id}`, { status: ds.v });
    toast(ds.v === 'resuelta' ? 'Duda resuelta' : 'Duda reabierta');
    await refresh(true);
  }),
  questionToTask: (ds) => {
    const q = byId(S.data.questions, +ds.id);
    taskModal({ title: q.title, description: q.body, project_id: q.project_id, assignee_id: q.assignee_id || S.me.id });
  },
  setQStatus: (ds) => { S.ui.qStatus = ds.v; render(); },

  // Agente
  newAgentKey: () => run(async () => {
    const k = await api('POST', '/agent_keys', { name: 'Hermes' });
    await refresh(true);
    infoModal('Clave del agente', `<p><b>Cópiala ahora: no se volverá a mostrar.</b> Quien tenga esta clave puede leer el resumen del equipo y gestionar las dudas, así que trátala como una contraseña.</p>
      <code class="secret" id="agent-secret">${esc(k.token)}</code>
      <p style="margin-top:12px">Para conectar tu agente, pega la clave cuando te la pida este comando en tu ordenador:</p>
      <code class="secret">python %USERPROFILE%\\hermes-proyectoshub\\proyectoshub.py conectar</code>`,
      `<button type="button" class="btn" data-act="copySecret">Copiar clave</button>`);
  }),
  copySecret: () => run(async () => {
    await navigator.clipboard.writeText($('#agent-secret').textContent);
    toast('Clave copiada');
  }),
  revokeAgentKey: (ds) => {
    if (!confirm('¿Revocar esta clave? El agente dejará de poder entrar hasta que generes otra.')) return;
    run(async () => {
      await api('DELETE', `/agent_keys/${ds.id}`);
      await refresh(true);
    });
  },

  // Becas, jornadas y eventos
  newOpp: () => formModal({
    title: 'Añadir beca, jornada o evento', fields: F.opportunity(),
    values: { kind: S.ui.oppKind || 'beca', status: 'interesa' },
    submitLabel: 'Guardar', onSubmit: save('POST', '/opportunities', (o) => { location.hash = `#/becas/${o.id}`; }),
  }),
  editOpp: (ds) => {
    const o = byId(S.data.opportunities, +ds.id);
    formModal({
      title: 'Editar', fields: F.opportunity(o), values: o,
      onSubmit: save('PATCH', `/opportunities/${o.id}`),
      onDelete: remove(`/opportunities/${o.id}`, () => { location.hash = '#/becas'; }),
      deleteConfirm: `¿Eliminar «${o.title}» y sus notas?`,
    });
  },
  deleteOpp: (ds) => {
    const o = byId(S.data.opportunities, +ds.id);
    if (!o || !confirm(`¿Eliminar «${o.title}» y sus notas? No se puede deshacer.`)) return;
    run(async () => {
      await api('DELETE', `/opportunities/${o.id}`);
      location.hash = '#/becas';
      await refresh(true);
    });
  },
  deleteOppNote: (ds) => {
    if (!confirm('¿Borrar esta nota?')) return;
    run(async () => {
      await api('DELETE', `/opportunity_notes/${ds.id}`);
      await refresh(true);
    });
  },
  setOppKind: (ds) => { S.ui.oppKind = ds.v; render(); },

  // Chat
  deleteChat: (ds) => {
    if (!confirm('¿Borrar este mensaje para todos?')) return;
    run(async () => {
      await api('DELETE', `/chat/${ds.id}`);
      await refresh(true);
    });
  },

  // Contactos
  newContact: (ds) => formModal({
    title: ds.status === 'realizado' ? 'Apuntar contacto realizado' : 'Nuevo contacto por hacer',
    fields: F.contact(),
    values: {
      status: ds.status || 'futuro', owner_id: S.me.id,
      project_id: S.ui.contactProject ? Number(S.ui.contactProject) : (S.data.projects.find((p) => !p.archived)?.id ?? null),
      contact_date: ds.status === 'realizado' ? today() : '',
    },
    submitLabel: 'Guardar contacto', onSubmit: save('POST', '/contacts'),
  }),
  editContact: (ds) => {
    const c = byId(S.data.contacts, +ds.id);
    formModal({
      title: c.entity, fields: F.contact(c), values: c,
      onSubmit: save('PATCH', `/contacts/${c.id}`), onDelete: remove(`/contacts/${c.id}`),
      deleteConfirm: `¿Eliminar el contacto con ${c.entity}?${filesOf(c.id).length ? ` También se borrarán sus ${filesOf(c.id).length === 1 ? 'imagen adjunta' : `${filesOf(c.id).length} imágenes adjuntas`}.` : ''}`,
    });
  },
  setContactStatus: (ds) => run(async () => {
    const c = byId(S.data.contacts, +ds.id);
    await api('PATCH', `/contacts/${c.id}`, { status: ds.v, ...(ds.v === 'realizado' && !c.contact_date ? { contact_date: today() } : {}) });
    toast(ds.v === 'realizado' ? `${c.entity}: contacto realizado` : 'Contacto pendiente de nuevo');
    await refresh(true);
  }),
  followUpContact: (ds) => {
    const c = byId(S.data.contacts, +ds.id);
    formModal({
      title: `Siguiente contacto con ${c.entity}`, fields: F.contact(c),
      values: { entity: c.entity, person: c.person, project_id: c.project_id, owner_id: c.owner_id || S.me.id, status: 'futuro', proposed_time: c.proposed_time, next_step: c.next_step },
      submitLabel: 'Guardar contacto', onSubmit: save('POST', '/contacts'),
    });
  },

  // Documentos
  newDoc: (ds) => {
    const r = route();
    const num = (v) => (v && v !== 'none' ? Number(v) : null);
    const pid = num(ds.project) ?? (r.page === 'proyectos' ? r.id
      : num({ documentos: S.ui.docProject, tareas: S.ui.taskProject, contactos: S.ui.contactProject }[r.page]));
    const section = UPLOAD_TO.includes(r.page) ? r.page : 'documentos';
    const item = ITEM_PAGES.includes(r.page) && r.id ? r.id : '';
    rawModal(`<form data-form="uploadDoc" class="docform" data-kind="file" data-section="${section}" data-item="${item}">
      <header><h2>Subir contenido</h2><button type="button" class="icon-btn" data-act="closeModal" aria-label="Cerrar">${icon('close')}</button></header>
      <div class="modal-body">
        <div class="seg up-kind">${[['file', 'Archivo'], ['link', 'Enlace'], ['note', 'Nota']].map(([k, l], i) =>
          `<button type="button" class="${i ? '' : 'on'}" data-act="upKind" data-v="${k}" aria-pressed="${!i}">${l}</button>`).join('')}</div>
        <label class="field" data-for="file"><span>Archivos</span><input type="file" name="file" multiple data-change="docFile">
          <small>Cualquier tipo: PDF, Word, Excel, fotos, vídeos, audios, ZIP… Puedes elegir varios, arrastrarlos aquí o pegar una captura. Hasta 95 MB cada uno.</small></label>
        <label class="field" data-for="link" hidden><span>Enlace</span><input type="text" inputmode="url" name="url" placeholder="https://…" autocomplete="off"></label>
        ${fieldHtml({ name: 'title', label: 'Título (opcional)', placeholder: 'Ej.: Carta de intenciones con la CAMFiC' }, {})}
        ${fieldHtml({ name: 'section', label: 'Sección', type: 'select', half: true, options: UPLOAD_TO.map((k) => [k, navLabel(k)]), hint: item ? 'Se guardará en la ficha que tienes abierta.' : '' }, { section })}
        ${fieldHtml({ name: 'project_id', label: 'Proyecto', type: 'select', half: true, options: projectOpts(pid) }, { project_id: pid ?? '' })}
        ${fieldHtml({ name: 'notes', label: 'Texto', type: 'textarea', rows: 3, placeholder: 'Para qué es, en qué estado está, quién lo tiene que ver…' }, {})}
      </div>
      <footer><span class="grow"></span><button type="button" class="btn" data-act="closeModal">Cancelar</button><button class="btn primary">Subir</button></footer>
    </form>`);
  },
  upKind: (ds, el) => {
    const form = el.closest('form');
    form.dataset.kind = ds.v;
    form.querySelectorAll('.up-kind button').forEach((b) => {
      b.classList.toggle('on', b === el);
      b.setAttribute('aria-pressed', b === el);
    });
    form.querySelectorAll('[data-for]').forEach((x) => { x.hidden = x.dataset.for !== ds.v; });
    syncUploadTitle(form);
    if (ds.v !== 'file') form.elements[ds.v === 'link' ? 'url' : 'notes'].focus();
  },
  docsOfProject: (ds) => {
    S.ui.docProject = String(ds.id);
    S.ui.docSection = '';
    location.hash = '#/documentos';
  },
  editDoc: (ds) => {
    const d = byId(S.data.documents, +ds.id);
    if (!d) return;
    const canDelete = d.created_by === S.me.id || S.me.role === 'admin';
    formModal({
      title: d.title,
      fields: [
        { name: 'title', label: 'Título', required: true },
        ...(docKind(d) === 'link' ? [{ name: 'url', label: 'Enlace', required: true }] : []),
        { name: 'section', label: 'Sección', type: 'select', options: UPLOAD_TO.map((k) => [k, navLabel(k)]), half: true },
        { name: 'project_id', label: 'Proyecto', type: 'select', options: projectOpts(d.project_id), int: true, half: true },
        { name: 'notes', label: 'Texto', type: 'textarea', rows: docKind(d) === 'note' ? 8 : 3, required: docKind(d) === 'note' },
      ],
      values: d,
      // Si cambia de sección, deja de pertenecer a la ficha en la que estaba
      onSubmit: (v) => save('PATCH', `/documents/${d.id}`)(v.section === d.section ? v : { ...v, item_id: null }),
      ...(canDelete ? { onDelete: remove(`/documents/${d.id}`), deleteConfirm: `¿Eliminar «${d.title}»? No se puede deshacer.` } : {}),
    });
  },

  // Imágenes de un contacto
  moreNav: () => {
    const r = route();
    const mine = r.page === 'mi';
    const b = mine || !S.me ? {} : navBadges();
    const page = mine ? mioKey(r.vista) : r.page;
    const [list, bar, base] = mine ? [mioNav(), MIO_MOBILE, '#/mi/'] : [NAV, MOBILE_NAV, '#/'];
    const items = list.filter((n) => !bar.includes(n[0])).map(([k, label, ic]) =>
      `<a href="${base}${k}" class="${page === k ? 'on' : ''}">${icon(ic)}<span>${label}</span>${b[k] ? `<span class="badge">${b[k]}</span>` : ''}</a>`).join('');
    rawModal(`<header><h2>Secciones</h2><button type="button" class="icon-btn" data-act="closeModal" aria-label="Cerrar">${icon('close')}</button></header>
      <div class="modal-body plain"><nav class="more-grid">${items}<button type="button" data-act="openGuide">${icon('help')}<span>Guía</span></button></nav></div>`, 'sheet');
    // Si se toca la sección en la que ya estás, no cambia la dirección: se cierra a mano
    $('.more-grid').addEventListener('click', (e) => { if (e.target.closest('a')) setTimeout(closeModal, 0); });
  },
  attachContactFile: (ds) => {
    const c = byId(S.data.contacts, +ds.id);
    if (!c) return;
    rawModal(`<header><h2>Adjuntar imagen · ${esc(c.entity)}</h2><button type="button" class="icon-btn" data-act="closeModal" aria-label="Cerrar">${icon('close')}</button></header>
      <div class="modal-body plain">
        <div class="dropzone" id="dropzone">
          ${icon('image')}
          <p class="dz-desk">Pega aquí una captura con <kbd>${IS_MAC ? '⌘' : 'Ctrl'}</kbd>+<kbd>V</kbd> o arrastra la imagen</p>
          <textarea class="paste-target" aria-label="Pega aquí la imagen" tabindex="-1"></textarea>
          <button type="button" class="btn primary" data-act="pickContactFile" data-id="${c.id}">Elegir imagen</button>
          <p class="dz-busy">Subiendo…</p>
        </div>
        <p class="hint">PNG, JPG, WebP o GIF. Las imágenes grandes se reducen solas. Solo la ve el equipo.</p>
      </div>
      <footer><span class="grow"></span><button type="button" class="btn" data-act="closeModal">Cancelar</button></footer>`);
    modalOpts.attachTo = c.id;
    // Safari solo avisa de «pegar» si hay algo con el foco que admita texto
    if (matchMedia('(hover: hover)').matches) $('.paste-target')?.focus({ preventScroll: true });
  },
  pickContactFile: (ds) => {
    const cid = +ds.id;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.hidden = true;
    document.body.append(input);
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      input.remove();
      uploadContactFile(cid, file);
    }, { once: true });
    input.click();
  },
  viewContactFile: (ds) => {
    const f = byId(S.data.contactFiles, +ds.id);
    if (!f) return;
    const c = byId(S.data.contacts, f.contact_id);
    const who = member(f.created_by);
    const canDelete = f.created_by === S.me.id || S.me.role === 'admin';
    rawModal(`<header><h2>${esc(c ? c.entity : 'Imagen')}</h2><button type="button" class="icon-btn" data-act="closeModal" aria-label="Cerrar">${icon('close')}</button></header>
      <div class="modal-body plain viewer">
        <a href="${fileUrl(f)}" target="_blank" rel="noopener" title="Abrir a tamaño completo" ${fileAttrs(f.name, f.mime)}><img ${imgSrc(fileUrl(f))} alt="${esc(f.name)}"></a>
        <p class="hint">${esc(f.name)}${who ? ` · subida por ${esc(shortName(who))}` : ''} · ${fmtDate(String(f.created_at).slice(0, 10))}</p>
      </div>
      <footer>
        ${canDelete ? `<button type="button" class="btn danger-ghost" data-act="delContactFile" data-id="${f.id}">Eliminar</button>` : ''}
        <span class="grow"></span>
        <a class="btn" href="${fileUrl(f)}" target="_blank" rel="noopener" ${fileAttrs(f.name, f.mime)}>${icon('link')}Abrir a tamaño completo</a>
        <button type="button" class="btn primary" data-act="closeModal">Cerrar</button>
      </footer>`, 'wide');
  },
  shareFile: () => {
    const f = modalOpts && modalOpts.file;
    if (f) navigator.share({ files: [f], title: f.name }).catch(() => {});
  },
  delContactFile: (ds) => {
    if (!confirm('¿Eliminar esta imagen del contacto?')) return;
    run(async () => {
      await api('DELETE', `/contact_files/${+ds.id}`);
      closeModal();
      toast('Imagen eliminada');
      await refresh(true);
    });
  },

  // Solicitudes de acceso
  approveAccess: (ds) => {
    const q = S.data.accessRequests.find((x) => x.id === +ds.id);
    if (!q || !confirm(`¿Dar acceso a ${q.email}? Podrá ver y editar todo el contenido del equipo.`)) return;
    run(async () => {
      await api('POST', `/access_requests/${q.id}/approve`, {});
      toast(`${q.email} ya puede entrar con Google`);
      await refresh(true);
    });
  },
  discardAccess: (ds) => run(async () => {
    await api('DELETE', `/access_requests/${ds.id}`);
    await refresh(true);
  }),

  // Navegación, tema y avisos
  go: (ds) => {
    closeModal();
    if (String(ds.href || '').startsWith('#/')) location.hash = ds.href;
  },
  calMove: (ds) => {
    const d = Number(ds.d);
    if (!d) S.ui.calMonth = today().slice(0, 7);
    else {
      const [y, m] = (S.ui.calMonth || today().slice(0, 7)).split('-').map(Number);
      const x = new Date(y, m - 1 + d, 1);
      S.ui.calMonth = `${x.getFullYear()}-${pad(x.getMonth() + 1)}`;
    }
    render();
  },
  toggleTheme: () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('ph-theme', next); if (PERSONAL) localStorage.setItem('fh_cal_tema', next); } catch { /* sin almacenamiento */ }
    tellMio({ tipo: 'tema', tema: next });
    render();
  },
  reloadApp: () => location.reload(),
  openNotifs: () => {
    const list = S.data.notifications;
    const kinds = { tarea: 'list', duda: 'help', reunion: 'video', prueba: 'spark', acceso: 'user' };
    rawModal(`<header><h2>Avisos</h2><button type="button" class="icon-btn" data-act="closeModal" aria-label="Cerrar">${icon('close')}</button></header>
      <div class="nlist">${list.length ? list.map((n) => `<button type="button" class="nitem ${n.read_at ? '' : 'unread'}" data-act="go" data-href="${esc(n.link)}">
        <i>${icon(kinds[n.kind] || 'bell')}</i><div><b>${esc(n.title)}</b><p>${esc(n.body)}</p></div><small>${ago(n.created_at)}</small></button>`).join('')
        : '<div class="empty small">No tienes avisos. Te llegará uno cuando te asignen una tarea, te pregunten algo o contesten a una duda tuya.</div>'}</div>
      <footer>${PERSONAL ? `<a class="btn small" href="${API}/#/panel" target="_blank" rel="noopener">${icon('bell')}Activar avisos en ${esc(API.replace('https://', ''))}</a>`
        : `<button type="button" class="btn small" data-act="enablePush">${icon('bell')}Activar avisos en este dispositivo</button>
        <button type="button" class="btn small" data-act="testPush">Probar</button>`}<span class="grow"></span>
        <button type="button" class="btn primary" data-act="closeModal">Cerrar</button></footer>`);
    if (list.some((n) => !n.read_at)) api('POST', '/notifications/read', {}).then(() => refresh()).catch(() => {});
  },
  enablePush: () => run(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !S.cfg.vapidKey) {
      throw new Error('Este navegador no admite avisos. En iPhone, instala antes la app en la pantalla de inicio.');
    }
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('No has dado permiso para las notificaciones.');
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(S.cfg.vapidKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('POST', '/push/subscribe', { endpoint: sub.endpoint });
    toast('Avisos activados en este dispositivo');
  }),
  testPush: () => run(async () => {
    const r = await api('POST', '/push/test', {});
    const sent = r.dispositivos.filter((x) => x >= 200 && x < 300).length;
    toast(!r.dispositivos.length ? 'Aviso creado. Activa los avisos para recibirlo también en este dispositivo.'
      : sent ? `Aviso de prueba enviado a ${plural(sent, 'dispositivo', 'dispositivos')}`
        : `No se pudo enviar el aviso al dispositivo (respuesta: ${r.dispositivos.join(', ')})`);
    await refresh();
  }),

  // Barra superior
  retryTeam: () => { S.team = TEAM_INI; render(); connectTeam(); },
  mioAdd: () => tellMio({ tipo: 'anadir' }),
  mioPantalla: () => tellMio({ tipo: 'pantalla' }),
  refreshNow: () => run(async () => {
    if (route().page === 'mi') tellMio({ tipo: 'recargar' });
    if (PERSONAL && !S.me) { connectTeam(); return; }
    await refresh(true);
    toast('Actualizado');
  }),
  openPalette: () => {
    rawModal(`<div class="pal-in">${icon('search')}<input id="pal-input" type="text" placeholder="${SOLO_MIO ? 'Ir a una sección…' : 'Ir a un proyecto, tarea, duda, reunión…'}" autocomplete="off" aria-label="Buscar"></div>
      <div class="pal-list" id="pal-list">${paletteList('')}</div>`, 'palette');
    $('#pal-input').focus();
  },
  palGo: (ds) => {
    const x = S.pal[Number(ds.i)];
    closeModal();
    if (!x) return;
    if (x.href) location.hash = x.href;
    else ACT[x.act]({ id: String(x.id) });
  },
  openGuide: () => infoModal('Guía rápida',
    `<div class="guide">${[...(SOLO_MIO ? GUIDE_SOLO : PERSONAL ? [...GUIDE_MIO, ...GUIDE] : GUIDE)].map(([ic, t, d]) => `<div>${icon(ic)}<span><b>${t}</b>${d}</span></div>`).join('')}</div>`),

  // Equipo
  newMember: () => formModal({
    title: 'Añadir persona al equipo',
    fields: [
      { name: 'email', label: 'Correo de Google (Gmail)', type: 'email', required: true, placeholder: 'nombre@gmail.com', hint: 'Podrá entrar con esta cuenta de Google.' },
      { name: 'name', label: 'Nombre', placeholder: 'Si lo dejas vacío, se toma de su cuenta de Google' },
      { name: 'role', label: 'Permisos', type: 'select', options: [['member', 'Miembro'], ['admin', 'Administrador']], half: true },
      { name: 'color', label: 'Color', type: 'color', half: true },
    ],
    values: { color: COLORS[S.data.members.length % COLORS.length] },
    submitLabel: 'Añadir', onSubmit: save('POST', '/members'),
  }),
  editMember: (ds) => {
    const m = member(+ds.id);
    const admin = S.me.role === 'admin';
    formModal({
      title: m.id === S.me.id ? 'Mi perfil' : 'Editar persona',
      fields: [
        { name: 'name', label: 'Nombre' },
        ...(admin ? [
          { name: 'email', label: 'Correo de Google (Gmail)', type: 'email', required: true },
          { name: 'role', label: 'Permisos', type: 'select', options: [['member', 'Miembro'], ['admin', 'Administrador']], half: true },
        ] : []),
        { name: 'color', label: 'Color', type: 'color', half: admin },
      ],
      values: m,
      onSubmit: save('PATCH', `/members/${m.id}`),
      ...(admin && m.id !== S.me.id ? {
        onDelete: remove(`/members/${m.id}`), deleteLabel: 'Quitar del equipo',
        deleteConfirm: `¿Quitar a ${fullName(m)} del equipo? Dejará de poder entrar y sus tareas quedarán sin asignar.`,
      } : {}),
    });
  },
};

/* ---------- Eventos ---------- */

document.addEventListener('click', (e) => {
  if (Date.now() - lastTouchDrop < 500) return e.preventDefault(); // el clic que sigue a soltar con el dedo
  const el = e.target.closest('[data-act]');
  if (!el) return;
  // Un control propio del navegador (botón de enviar, casilla, enlace, desplegable…) dentro de una zona
  // con acción —por ejemplo, el fondo de una ventana, que la cierra— tiene que funcionar con normalidad:
  // no se intercepta su clic.
  const native = e.target.closest('button, a[href], input, select, textarea, label, summary');
  if (native && native !== el && el.contains(native)) return;
  if (el.classList.contains('overlay') && e.target !== el) return; // clic dentro de la ventana, no en el fondo
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  fn(el.dataset, el, e);
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  if (el.dataset.change === 'docFile') {
    syncUploadTitle(el.form);
    const big = [...el.files].find((f) => f.size > MAX_DOC);
    if (big) toast(`«${big.name}» pasa de 95 MB. Súbelo a Drive y comparte aquí el enlace.`);
    return;
  }
  if (el.dataset.change === 'docProject') S.ui.docProject = el.value;
  if (el.dataset.change === 'docSection') S.ui.docSection = el.value;
  if (el.dataset.change === 'taskProject') S.ui.taskProject = el.value;
  if (el.dataset.change === 'contactProject') S.ui.contactProject = el.value;
  if (el.dataset.change === 'oppShowOld') S.ui.oppShowOld = el.checked;
  if (el.dataset.change === 'showDone') S.ui.showDone = el.checked;
  render();
});

// Con varios archivos, cada uno lleva su nombre como título
function syncUploadTitle(form) {
  const t = form.elements.title;
  const many = form.dataset.kind === 'file' && form.elements.file.files.length > 1;
  t.closest('.field').hidden = many;
}

const titleFromFile = (name) => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || name;

// Sube un archivo tal cual e informa del avance (fetch no lo da; XMLHttpRequest sí)
const uploadFile = (file, onProgress) => new Promise((resolve, reject) => {
  const x = new XMLHttpRequest();
  x.open('PUT', `${API}/api/uploads`);
  for (const [k, v] of Object.entries(authHeaders())) x.setRequestHeader(k, v);
  x.setRequestHeader('Content-Type', 'application/octet-stream');
  x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
  x.onerror = () => reject(new Error('se ha cortado la conexión'));
  x.onload = () => {
    let data = {};
    try { data = JSON.parse(x.responseText); } catch { /* respuesta vacía */ }
    if (x.status === 201) return resolve(data.upload);
    const e = new Error(data.error || 'no se ha podido subir');
    e.status = x.status;
    reject(e);
  };
  x.send(file);
});

async function submitUpload(form) {
  const el = form.elements;
  const kind = form.dataset.kind;
  const files = kind === 'file' ? [...el.file.files] : [];
  const url = el.url.value.trim();
  const notes = el.notes.value.trim();
  const title = el.title.value.trim();
  if (kind === 'file' && !files.length) return toast('Elige al menos un archivo');
  if (kind === 'link' && !url) return toast('Pega el enlace');
  if (kind === 'note' && !notes) return toast('Escribe la nota');
  const bad = files.find((f) => f.size > MAX_DOC || !f.size);
  if (bad) return toast(bad.size ? `«${bad.name}» pasa de 95 MB` : `«${bad.name}» está vacío`);
  const meta = {
    section: el.section.value,
    item_id: form.dataset.item && el.section.value === form.dataset.section ? Number(form.dataset.item) : null,
    project_id: el.project_id.value ? Number(el.project_id.value) : null,
    notes,
  };
  const btn = form.querySelector('.btn.primary');
  const o = modalOpts;
  btn.disabled = true;
  btn.textContent = 'Subiendo…';
  let done = 0;
  await run(async () => {
    try {
      if (kind === 'link') await api('POST', '/documents', { ...meta, url, title: title || prettyUrl(url).slice(0, 120) });
      if (kind === 'note') await api('POST', '/documents', { ...meta, title: title || notes.split('\n')[0].slice(0, 80) });
      for (const f of files) {
        const n = files.length > 1 ? ` ${done + 1} de ${files.length}` : '';
        try {
          const upload = await uploadFile(f, (p) => { btn.textContent = `Subiendo${n}… ${p} %`; });
          await api('POST', '/documents', { ...meta, upload, name: f.name, title: (files.length === 1 && title) || titleFromFile(f.name) });
        } catch (err) {
          err.message = `«${f.name}»: ${err.message}`;
          throw err;
        }
        done++;
      }
    } catch (err) {
      // Lo que ya se ha subido no se repite al reintentar
      if (done) {
        const rest = new DataTransfer();
        files.slice(done).forEach((f) => rest.items.add(f));
        el.file.files = rest.files;
        syncUploadTitle(form);
        refresh().catch(() => {});
      }
      btn.disabled = false;
      btn.textContent = done ? 'Reintentar el resto' : 'Subir';
      throw err;
    }
    if (modalOpts === o) closeModal();
    const where = meta.section === 'chat' ? 'el chat' : navLabel(meta.section);
    toast(`${files.length > 1 ? `${files.length} archivos subidos` : 'Subido'} a ${where}`);
    await refresh(true);
  });
}

async function quickSubmit(form, body) {
  const input = form.elements.title;
  const title = input.value.trim();
  if (!title) return;
  const sel = `form[data-form="${form.dataset.form}"][data-key="${form.dataset.key}"] input[name=title]`;
  input.value = '';
  await run(async () => {
    await api('POST', body.path, { title, ...body.data });
    await refresh(true);
    $(sel)?.focus();
  });
}

document.addEventListener('submit', (e) => {
  const form = e.target;
  e.preventDefault();

  if (form.id === 'mform') {
    const o = modalOpts;
    const btn = form.querySelector('.btn.primary');
    btn.disabled = true;
    Promise.resolve()
      .then(() => o.onSubmit(modalValues()))
      .then(() => { if (modalOpts === o) closeModal(); })
      .catch((err) => {
        btn.disabled = false;
        if (err.status === 401) { S.me = null; closeModal(); render(); } else toast(err.message || 'Algo ha fallado');
      });
    return;
  }

  const ds = form.dataset;
  const num = (v) => (v ? Number(v) : null);
  switch (ds.form) {
    case 'quickStep':
      return quickSubmit(form, { path: '/steps', data: { project_id: Number(ds.project) } });
    case 'quickTask':
      return quickSubmit(form, {
        path: '/tasks',
        data: {
          project_id: ds.project ? Number(ds.project) : num(S.ui.taskProject),
          assignee_id: ds.assignee !== undefined ? num(ds.assignee) : S.me.id,
          status: ds.status || 'pendiente',
        },
      });
    case 'quickAction':
      return quickSubmit(form, {
        path: '/tasks',
        data: { meeting_id: Number(ds.meeting), project_id: num(ds.project), assignee_id: num(form.elements.assignee.value) },
      });
    case 'answer': {
      const box = form.elements.title;
      const text = box.value.trim();
      if (!text) return;
      box.value = '';
      return run(async () => {
        await api('POST', '/answers', { question_id: Number(ds.question), body: text });
        await refresh(true);
      });
    }
    case 'uploadDoc':
      return submitUpload(form);
    case 'oppNote': {
      const box = form.elements.title;
      const text = box.value.trim();
      if (!text) return;
      box.value = '';
      return run(async () => {
        await api('POST', '/opportunity_notes', { opportunity_id: Number(ds.opp), body: text });
        await refresh(true);
      });
    }
    case 'chat': {
      const box = form.elements.body;
      const text = box.value.trim();
      if (!text) return;
      box.value = '';
      S.ui.chatDraft = '';
      autoGrow(box);
      return run(async () => {
        try {
          await api('POST', '/chat', { body: text });
        } catch (err) {
          // No se pierde lo escrito si falla: se devuelve al cuadro que está en pantalla ahora
          S.ui.chatDraft = text;
          const cur = $('#chat-input');
          if (cur && !cur.value) { cur.value = text; autoGrow(cur); }
          throw err;
        }
        await refresh(true);
        const b = $('#chat-box');
        if (b) b.scrollTop = b.scrollHeight;
      });
    }
    case 'importMeet': {
      const box = form.elements.title;
      const text = box.value.trim();
      if (text.length < 40) return toast('Pega la transcripción o las notas de la reunión.');
      const btn = form.querySelector('button');
      btn.disabled = true;
      btn.textContent = 'Ordenando…';
      return run(async () => {
        try {
          const r = await api('POST', `/meetings/${ds.meeting}/import`, { text });
          box.value = '';
          toast(`Añadido: ${plural(r.claves, 'clave', 'claves')}, ${plural(r.decisiones, 'decisión', 'decisiones')} y ${plural(r.acciones, 'acción', 'acciones')}.`);
          await refresh(true);
        } finally {
          btn.disabled = false;
          btn.textContent = 'Ordenar con IA';
        }
      });
    }
    case 'devLogin':
      return run(async () => {
        try {
          await api('POST', '/auth/dev', { email: form.elements.email.value.trim() });
          S.loginMsg = '';
          await refresh(true);
        } catch (err) {
          S.loginMsg = err.message;
          renderLogin();
        }
      });
  }
});

// Arrastrar tareas entre columnas (cambia responsable o estado)
document.addEventListener('dragstart', (e) => {
  const card = e.target.closest?.('[data-task]');
  if (!card) return;
  e.dataTransfer.setData('text/plain', card.dataset.task);
  e.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', (e) => {
  const col = e.target.closest?.('[data-drop]');
  if (!col) return;
  e.preventDefault();
  col.classList.add('drop-on');
});
document.addEventListener('dragleave', (e) => {
  const col = e.target.closest?.('[data-drop]');
  if (col && !col.contains(e.relatedTarget)) col.classList.remove('drop-on');
});
document.addEventListener('drop', (e) => {
  const col = e.target.closest?.('[data-drop]');
  if (!col) return;
  e.preventDefault();
  col.classList.remove('drop-on');
  const id = Number(e.dataTransfer.getData('text/plain'));
  if (id) applyDrop(id, col);
});

// Soltar una tarea en una zona: cambia responsable, estado o fecha según la zona.
function applyDrop(id, zone) {
  const k = zone.dataset.key;
  const t = byId(S.data.tasks, id);
  if (!t) return;
  let patch;
  if (zone.dataset.drop === 'assignee') patch = { assignee_id: k ? Number(k) : null };
  else if (zone.dataset.drop === 'status') patch = { status: k };
  else {
    if (k === 'proximas' && t.due_date && t.due_date > today()) return;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    patch = { due_date: k === 'hoy' ? today() : k === 'proximas' ? isoDate(tomorrow) : null };
  }
  run(async () => {
    await api('PATCH', `/tasks/${id}`, patch);
    await refresh(true);
  });
}

// Lo mismo con el dedo: mantener pulsada una tarea un momento y arrastrarla.
let TD = null;
let lastTouchDrop = 0;
function endTouchDrag() {
  if (!TD) return;
  clearTimeout(TD.timer);
  TD.ghost?.remove();
  TD.card.classList.remove('dragging');
  document.querySelectorAll('.drop-on').forEach((z) => z.classList.remove('drop-on'));
  TD = null;
  if (S.stale && S.me && !modalOpts) render();
}
document.addEventListener('touchstart', (e) => {
  const card = e.target.closest?.('[data-task]');
  if (!card || e.touches.length !== 1) return;
  const p = e.touches[0];
  const state = { card, id: Number(card.dataset.task), x: p.clientX, y: p.clientY, active: false, ghost: null, timer: 0 };
  state.timer = setTimeout(() => {
    if (TD !== state) return;
    const r = card.getBoundingClientRect();
    state.active = true;
    state.dx = state.x - r.left;
    state.dy = state.y - r.top;
    state.ghost = card.cloneNode(true);
    state.ghost.classList.add('drag-ghost');
    state.ghost.style.width = `${r.width}px`;
    state.ghost.style.left = `${r.left}px`;
    state.ghost.style.top = `${r.top}px`;
    document.body.appendChild(state.ghost);
    card.classList.add('dragging');
    navigator.vibrate?.(12);
  }, 380);
  TD = state;
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!TD) return;
  const p = e.touches[0];
  if (!TD.active) {
    if (Math.hypot(p.clientX - TD.x, p.clientY - TD.y) > 10) endTouchDrag(); // es un desplazamiento normal
    return;
  }
  e.preventDefault();
  TD.ghost.style.left = `${p.clientX - TD.dx}px`;
  TD.ghost.style.top = `${p.clientY - TD.dy}px`;
  document.querySelectorAll('.drop-on').forEach((z) => z.classList.remove('drop-on'));
  document.elementFromPoint(p.clientX, p.clientY)?.closest('[data-drop]')?.classList.add('drop-on');
  const board = $('.board');
  if (board) { // al acercar el dedo al borde, el tablero se desplaza
    if (p.clientX > window.innerWidth - 44) board.scrollLeft += 14;
    else if (p.clientX < 44) board.scrollLeft -= 14;
  }
}, { passive: false });
document.addEventListener('touchend', (e) => {
  if (!TD) return;
  if (TD.active) {
    const p = e.changedTouches[0];
    const zone = document.elementFromPoint(p.clientX, p.clientY)?.closest('[data-drop]');
    const { id, card } = TD;
    lastTouchDrop = Date.now();
    if (zone && !zone.contains(card)) applyDrop(id, zone);
    e.preventDefault();
  }
  endTouchDrag();
}, { passive: false });
document.addEventListener('touchcancel', endTouchDrag);
document.addEventListener('contextmenu', (e) => {
  if (TD && e.target.closest?.('[data-task]')) e.preventDefault();
});

// Avisos push: registro del servicio y navegación al pulsar un aviso
if (!PERSONAL && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && String(e.data.go || '').startsWith('#/')) location.hash = e.data.go;
    if (S.me) refresh().catch(() => {});
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalOpts) closeModal();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && (S.me || MIO.uid)) {
    e.preventDefault();
    if (!modalOpts) ACT.openPalette();
  }
  // Chat con teclado físico: Intro envía y Mayús+Intro hace un salto de línea.
  // En pantallas táctiles Intro hace salto de línea y se envía con el botón. No se envía a mitad de
  // escribir un carácter compuesto (keyCode 229 en Safari).
  if (e.key === 'Enter' && e.target.id === 'chat-input' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && !touchKeyboard()) {
    e.preventDefault();
    const f = e.target.form;
    if (f.requestSubmit) f.requestSubmit();
    else f.querySelector('button.primary').click();
  }
  if (e.key === 'Enter' && e.target.id === 'pal-input') {
    e.preventDefault();
    if (S.pal.length) ACT.palGo({ i: '0' });
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'pal-input') $('#pal-list').innerHTML = paletteList(e.target.value);
  if (e.target.id === 'chat-input') {
    S.ui.chatDraft = e.target.value;
    autoGrow(e.target);
  }
});
// Ventana «Subir»: soltar archivos en cualquier punto o pegar una captura
const addUploadFiles = (list) => {
  const form = $('form[data-form="uploadDoc"]');
  if (!form || !list || !list.length) return false;
  if (form.querySelector('.btn.primary').disabled) return true;
  if (form.dataset.kind !== 'file') form.querySelector('.up-kind [data-v="file"]').click();
  const all = new DataTransfer();
  for (const f of [...form.elements.file.files, ...list]) all.items.add(f);
  form.elements.file.files = all.files;
  form.elements.file.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
};
document.addEventListener('paste', (e) => { if (addUploadFiles(e.clipboardData?.files)) e.preventDefault(); });
document.addEventListener('dragover', (e) => { if ($('form[data-form="uploadDoc"]')) e.preventDefault(); });
document.addEventListener('drop', (e) => {
  if (!$('form[data-form="uploadDoc"]') || !e.dataTransfer?.files.length) return;
  e.preventDefault();
  addUploadFiles(e.dataTransfer.files);
});
// Ventana «Adjuntar imagen»: pegar una captura o soltar un archivo
const imageFrom = (items) => [...(items || [])].find((x) => x.kind === 'file' && x.type.startsWith('image/'))?.getAsFile();
document.addEventListener('paste', (e) => {
  if (!modalOpts || !modalOpts.attachTo) return;
  e.preventDefault();
  const file = imageFrom(e.clipboardData && e.clipboardData.items);
  if (!file) return toast('No hay ninguna imagen copiada');
  uploadContactFile(modalOpts.attachTo, file);
});
document.addEventListener('dragover', (e) => {
  if (!modalOpts || !modalOpts.attachTo) return;
  e.preventDefault();
  $('#dropzone')?.classList.add('over');
});
document.addEventListener('dragleave', (e) => {
  if (e.target.id === 'dropzone') e.target.classList.remove('over');
});
document.addEventListener('drop', (e) => {
  if (!modalOpts || !modalOpts.attachTo) return;
  e.preventDefault();
  $('#dropzone')?.classList.remove('over');
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (file) uploadContactFile(modalOpts.attachTo, file);
});
document.addEventListener('focusout', () => {
  setTimeout(() => { if (S.stale && S.me && !isTyping() && !modalOpts) render(); }, 150);
});
window.addEventListener('hashchange', () => {
  closeModal();
  // Al entrar de nuevo en Novedades o en el chat, se resalta lo que no habías visto
  if (route().page !== 'novedades') S.ui.newsFrom = undefined;
  if (route().page !== 'chat') S.ui.chatFrom = undefined;
  if (S.me || PERSONAL) render(true);
});

// Mantiene los datos al día con lo que hace el resto del equipo.
const poll = () => { if (S.me && !document.hidden) refresh().catch(() => {}); };
setInterval(poll, 25000);
// En el chat se mira más a menudo si hay mensajes nuevos
setInterval(() => { if (S.me && !document.hidden && route().page === 'chat') refresh().catch(() => {}); }, 5000);
document.addEventListener('visibilitychange', poll);

/* ---------- Parte personal (solo en calendario.win) ---------- */

async function connectTeam() {
  if (SOLO_MIO || connectTeam.busy) return;
  connectTeam.busy = true;
  try {
    for (let i = 0; i < 2; i++) {
      if (!teamKey()?.token) {
        if (!MIO.access) return; // aún no se sabe quién es: lo dirá el calendario
        const uid = MIO.uid;
        const { token } = await api('POST', '/auth/work', { access_token: MIO.access });
        if (MIO.uid !== uid) return;
        localStorage.setItem(TEAM_KEY, JSON.stringify({ uid, token }));
      }
      try {
        await refresh(true);
        return;
      } catch (e) {
        if (e.status !== 401) throw e;
        localStorage.removeItem(TEAM_KEY); // llave caducada: se pide otra
      }
    }
    S.team = 'sin-conexion';
  } catch (e) {
    S.team = e.status === 403 ? 'sin-acceso' : 'sin-conexion';
  } finally {
    connectTeam.busy = false;
  }
  render();
}

function tellMio(msg) {
  const f = document.getElementById('mio');
  if (f && MIO.listo) f.contentWindow.postMessage({ work: 1, ...msg }, location.origin);
}

// Muestra una vista del calendario, o esconde el marco si se está en el equipo (sigue cargado)
function showMio(vista) {
  if (!PERSONAL) return;
  document.body.classList.toggle('en-mio', !!vista);
  const f = document.getElementById('mio');
  f.inert = !vista;
  if (vista && MIO.vista !== vista) {
    MIO.pide = vista;
    tellMio({ tipo: 'ir', vista });
  }
}

// Lo del equipo que interesa en el calendario personal: mis tareas, reuniones, plazos y avisos
function sendTeam() {
  if (!PERSONAL || !S.data) return;
  const mineTasks = visibleTasks().filter((t) => t.assignee_id === S.me.id && t.status !== 'hecho');
  const ids = new Set(mineTasks.map((t) => t.id));
  const page = { task: 'tareas', meet: 'reuniones', step: 'proyectos', goal: 'proyectos', opp: 'becas', contact: 'contactos' };
  const eventos = calItems().filter((x) => !x.done && (x.kind !== 'task' || ids.has(x.id))).map((x) => {
    const m = x.kind === 'meet' && byId(S.data.meetings, x.id);
    return {
      fecha: x.date, hora: m ? m.held_at.slice(11, 16) : '', titulo: m ? m.title : x.label, tipo: x.kind, id: x.id,
      enlace: `#/${page[x.kind]}${['meet', 'step', 'goal', 'opp'].includes(x.kind) ? `/${x.id}` : ''}`,
    };
  });
  const now = `${today()}T${nowHM()}`;
  const next = S.data.meetings.filter((m) => m.held_at.replace(' ', 'T') >= now).sort((a, b) => a.held_at.localeCompare(b.held_at))[0];
  tellMio({
    tipo: 'equipo',
    datos: {
      eventos,
      tareas: sortTasks(mineTasks).slice(0, 6).map((t) => ({ id: t.id, titulo: t.title, fecha: t.due_date || '', proyecto: project(t.project_id)?.name || '' })),
      total: mineTasks.length,
      reunion: next ? { id: next.id, titulo: next.title, cuando: next.held_at } : null,
      chat: chatUnread().length,
      novedades: newsUnread().length,
    },
  });
}

window.addEventListener('message', (e) => {
  const f = document.getElementById('mio');
  if (!PERSONAL || e.origin !== location.origin || !f || e.source !== f.contentWindow || e.data?.work !== 1) return;
  const m = e.data;
  if (m.tipo === 'listo') {
    MIO.listo = true;
    MIO.vista = m.vista;
    const r = route();
    if (r.page === 'mi' && r.vista !== m.vista) tellMio({ tipo: 'ir', vista: r.vista });
    sendTeam();
  } else if (m.tipo === 'vista') {
    const r = route();
    MIO.vista = m.vista;
    // La vista pedida puede traducirse («cal» abre la última que usaste): se cambia la dirección sin dejar rastro
    const pedida = MIO.pide;
    MIO.pide = null;
    if (r.page !== 'mi' || r.vista === m.vista) return;
    if (pedida) { history.replaceState(null, '', `#/mi/${m.vista}`); render(); } else location.hash = `#/mi/${m.vista}`;
  } else if (m.tipo === 'sesion') {
    const antes = MIO.uid;
    MIO.access = m.token || '';
    MIO.uid = m.uid || null;
    MIO.nombre = m.nombre || '';
    MIO.agentes = !!m.agentes;
    const k = teamKey();
    // La llave del equipo es de una cuenta concreta: si cambia, se tira
    if (k && k.uid !== MIO.uid) localStorage.removeItem(TEAM_KEY);
    if (antes !== MIO.uid && (!k || k.uid !== MIO.uid)) { S.me = null; S.data = null; S.raw = ''; S.team = TEAM_INI; }
    if (MIO.uid && !S.me) connectTeam();
    render();
  } else if (m.tipo === 'pantalla') {
    MIO.pantalla = !!m.activa;
    render();
  } else if (m.tipo === 'abrir') {
    if (!String(m.enlace || '').startsWith('#/')) return;
    location.hash = m.enlace;
    if (m.tarea) setTimeout(() => { if (S.data && byId(S.data.tasks, Number(m.tarea))) ACT.editTask({ id: String(m.tarea) }); }, 60);
  } else if (m.tipo === 'hecha') {
    run(async () => { await api('PATCH', `/tasks/${Number(m.id)}`, { status: 'hecho' }); await refresh(true); toast('Tarea del equipo hecha'); });
  } else if (m.tipo === 'buscar') {
    if (!modalOpts) ACT.openPalette();
  }
});

/* ---------- Arranque ---------- */

function bootPersonal() {
  const q = new URLSearchParams(location.search);
  const f = document.createElement('iframe');
  f.id = 'mio';
  f.title = 'Tu parte personal';
  f.allow = 'screen-wake-lock; fullscreen; microphone; clipboard-write; autoplay';
  // Vuelta de Google: las credenciales vienen en la dirección y las lee el calendario
  const vuelta = /access_token=|error_description=/.test(location.hash) ? location.hash : '';
  const vista = q.get('vista');
  if (vuelta || vista || q.size) history.replaceState(null, '', `/${vuelta || vista ? `#/mi/${vista || 'inicio'}` : location.hash}`);
  const p = new URLSearchParams({ work: '1', vista: route().page === 'mi' ? route().vista : 'inicio' });
  for (const k of ['pantalla', 'ver']) if (q.has(k)) p.set(k, q.get(k));
  f.src = `/calendario.html?${p}${vuelta}`;
  app.after(f);
  let guardada = null;
  try { guardada = JSON.parse(localStorage.getItem('sb-igvadjgjpyuvzailjqwg-auth-token')); } catch { /* sin sesión */ }
  const k = teamKey();
  if (SOLO_MIO || (k && k.uid !== guardada?.user?.id)) localStorage.removeItem(TEAM_KEY);
  else if (k) { MIO.uid = k.uid; connectTeam(); }
  render();
  // Si el equipo no contesta, se reintenta solo
  setInterval(() => { if (!S.me && MIO.uid && S.team === 'sin-conexion' && !document.hidden) connectTeam(); }, 60000);
}

(async function boot() {
  if (PERSONAL) { S.cfg = { googleClientId: '', devLogin: false }; bootPersonal(); return; }
  try {
    S.cfg = await api('GET', '/config');
  } catch {
    S.cfg = { googleClientId: '', devLogin: false };
  }
  try {
    await refresh(true);
  } catch (e) {
    if (e.status !== 401) S.loginMsg = 'No se pudo conectar. Recarga la página.';
    S.me = null;
    render();
  }
})();
