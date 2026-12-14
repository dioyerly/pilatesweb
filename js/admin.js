// Ara Trainer · panel privado (PHP + MySQL en Hostinger, sesión del servidor)
import { EJERCICIOS_DB } from './ejercicios.js';

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const views = { login: $('#viewLogin'), boot: $('#viewBoot'), app: $('#viewApp'), list: $('#viewList'), settings: $('#viewSettings'), detail: $('#viewDetail') };
function show(v) {
  views.boot.hidden = v !== 'boot';
  views.login.hidden = v !== 'login';
  views.app.hidden = !['list', 'detail', 'settings'].includes(v);
  views.list.hidden = v !== 'list';
  views.settings.hidden = v !== 'settings';
  views.detail.hidden = v !== 'detail';
  $$('#topNav button').forEach(b => b.classList.toggle('is-on', b.dataset.go === (v === 'settings' ? 'settings' : 'list')));
  window.scrollTo(0, 0);
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 3200);
}

/* ── etiquetas ── */
const ITEM = {
  'plan-principiante': 'Plan Principiante', 'plan-intermedio': 'Plan Intermedio', 'plan-avanzado': 'Plan Avanzado',
  'servicio-pilates': 'Pilates personalizado', 'servicio-nutricion': 'Asesoría nutricional',
  'plan-combinado': 'Pilates + Nutrición', 'clase-prueba': 'Clase de prueba',
};
const STATUS = { pending: 'Pendiente', in_progress: 'En curso', completed: 'Enviada' };
const GOAL = {
  es: { 'weight-loss': 'Pérdida de peso y tonificación', strength: 'Fuerza y resistencia', flexibility: 'Flexibilidad y movilidad', posture: 'Corrección postural', general: 'Bienestar general' },
  it: { 'weight-loss': 'Perdita di peso e tonificazione', strength: 'Forza e resistenza', flexibility: 'Flessibilità e mobilità', posture: 'Correzione posturale', general: 'Benessere generale' },
};
const TYPE = {
  es: { mat: 'Pilates Mat', reformer: 'Pilates Reformer', mixed: 'Mixto (Mat + Reformer)' },
  it: { mat: 'Pilates Mat', reformer: 'Pilates Reformer', mixed: 'Misto (Mat + Reformer)' },
};
const PLAN = { es: { principiante: 'Principiante', intermedio: 'Intermedio', avanzado: 'Avanzado' }, it: { principiante: 'Principiante', intermedio: 'Intermedio', avanzado: 'Avanzato' } };
const MODE = { es: { online: 'Online', presencial: 'Presencial (Italia)', mixta: 'Online y presencial' }, it: { online: 'Online', presencial: 'In presenza (Italia)', mixta: 'Online e in presenza' } };
const DAYS = { es: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'], it: ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'] };
const normType = v => ({ mixto: 'mixed', mixed: 'mixed', mat: 'mat', reformer: 'reformer' }[v] || 'mat');
const planFromItems = c => {
  const it = (c.items || []).find(i => /^plan-(principiante|intermedio|avanzado)$/.test(i));
  return it ? it.replace('plan-', '') : (['principiante', 'intermedio', 'avanzado'].includes(c.plan) ? c.plan : 'principiante');
};
const wantsNutrition = c => (c.items || []).some(i => i === 'servicio-nutricion' || i === 'plan-combinado');
const dateOf = c => (c.createdAt instanceof Date ? c.createdAt : (typeof c.createdAt === 'number' && c.createdAt > 0 ? new Date(c.createdAt) : null));
const fmtDate = d => d ? d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : 'Sin fecha';

/* ── dinero ── */
const CUR = { EUR: { pre: '', post: ' €' }, USD: { pre: 'US$ ', post: '' }, ARS: { pre: 'AR$ ', post: '' } };
function money(n, cur) {
  const c = CUR[cur] || CUR.EUR;
  const s = (Math.round(n * 100) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return c.pre + s + c.post;
}
function calc(p) {
  const sessions = p.days * 4;
  const perSession = p.rate * p.duration / 60;
  const pilates = sessions * perSession;
  const subtotal = pilates + p.nutrition;
  const discount = subtotal * p.discount / 100;
  return { sessions, perSession, pilates, subtotal, discount, total: subtotal - discount };
}

/* ── estado ── */
let all = [];
let filter = 'all', search = '';
let current = null;
let demo = false;
let CSRF = '';
let poll = null;
/* ajustes (se cargan del servidor; estos son de respaldo y para el modo demo) */
let S = {
  currency: 'EUR', rate: 50, nutrition: 60, discount: 0, lang: 'auto', routine: true,
  signature: 'Aranirca Marcano', whatsapp: '+39 389 1131525', email: 'aranircamar1@gmail.com', web: 'pilates.estrategia.site',
  intro_es: '', intro_it: '',
  mail_subject_es: 'Tu propuesta personalizada · Ara Trainer', mail_subject_it: 'La tua proposta personalizzata · Ara Trainer',
  mail_body_es: 'Hola {nombre}:\n\nTe envío tu propuesta personalizada de Pilates en el PDF adjunto. El total mensual es de {total}.\n\nCualquier duda, responde este email o escríbeme por WhatsApp al {whatsapp}.\n\nUn abrazo,\n{firma}',
  mail_body_it: 'Ciao {nombre},\n\nti invio la tua proposta personalizzata di Pilates nel PDF allegato. Il totale mensile è di {total}.\n\nPer qualsiasi dubbio rispondi a questa email o scrivimi su WhatsApp al {whatsapp}.\n\nUn abbraccio,\n{firma}',
  wa_es: 'Hola {nombre}, te envío tu propuesta personalizada de Pilates. Total mensual: {total}. ¿Coordinamos los días y horarios?',
  wa_it: 'Ciao {nombre}, ti invio la tua proposta personalizzata di Pilates. Totale mensile: {total}. Concordiamo giorni e orari?',
};

/* ── API del servidor ── */
async function api(action, body) {
  const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF }, body: JSON.stringify(body) } : {};
  const r = await fetch('api/admin.php?a=' + action, { credentials: 'same-origin', cache: 'no-store', ...opt });
  let d = {}; try { d = await r.json(); } catch (e) {}
  if (r.status === 401 && action !== 'login') { stopPoll(); show('login'); }
  if (!r.ok || d.ok === false) { const err = new Error(d.error || ('Error ' + r.status)); err.status = r.status; throw err; }
  if (d.csrf) CSRF = d.csrf;
  return d;
}
async function loadList(first) {
  const d = await api('list');
  all = d.items || [];
  if (current) { const fresh = all.find(c => c.id === current.id); if (fresh) current = fresh; }
  render();
  if (first) route();
}
function startPoll() { stopPoll(); poll = setInterval(() => { if (!document.hidden && !demo) loadList(false).catch(() => {}); }, 30000); }
function stopPoll() { if (poll) clearInterval(poll); poll = null; }
async function enter(email) {
  $('#whoEmail').textContent = email || '';
  show('list');
  try { const d = await api('settings'); if (d.settings) S = d.settings; } catch (e) {}
  try { await loadList(true); startPoll(); } catch (err) { toast(err.message); }
}

/* ── acceso ── */
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('#loginMsg'); msg.className = 'form-msg'; msg.textContent = '';
  const btn = $('#loginBtn'); btn.disabled = true; btn.textContent = 'Entrando…';
  try {
    const d = await api('login', { email: $('#loginEmail').value.trim(), password: $('#loginPass').value });
    $('#loginPass').value = '';
    await enter(d.email);
  } catch (err) {
    msg.textContent = err.status ? err.message : 'Sin conexión. Revisa internet y vuelve a probar.';
  } finally { btn.disabled = false; btn.textContent = 'Entrar'; }
});
$('#forgotBtn').addEventListener('click', () => {
  const msg = $('#loginMsg'); msg.className = 'form-msg ok';
  msg.textContent = 'La contraseña se cambia desde la página setup.php con la clave de instalación guardada en el servidor.';
});
$('#logoutBtn').addEventListener('click', async () => {
  stopPoll();
  if (!demo) { try { await api('logout', {}); } catch (e) {} }
  location.href = 'admin-panel.html';
});

function startDemo() {
  demo = true;
  const now = Date.now();
  all = [
    { id: 'd1', consultationId: 'CONS-DEMO-1', items: ['plan-intermedio', 'servicio-nutricion'], presencial: false, note: 'Prefiero horario de tarde.', language: 'es', dias: '3', duracion: '45', ejercicios: 'reformer', objetivo: 'posture', peso: '64', altura: '165', notasPersonalizacion: 'Molestia leve en zona lumbar.', clientMessage: 'Hola Ara! Vi tu página y me interesa consultar por:\n\n*Mi Interés:*\nPlan Intermedio\n3 días/semana - 45 min sesión', status: 'pending', createdAt: now - 3600e3 },
    { id: 'd2', consultationId: 'CONS-DEMO-2', items: ['plan-principiante'], presencial: true, note: '', language: 'it', dias: '2', duracion: '60', ejercicios: 'mat', objetivo: 'general', peso: '71', altura: '170', status: 'in_progress', createdAt: now - 86400e3 * 2 },
    { id: 'd3', consultationId: 'CONS-DEMO-3', items: ['plan-avanzado'], presencial: false, note: '', language: 'es', dias: '4', duracion: '60', ejercicios: 'mixto', objetivo: 'strength', peso: '58', altura: '160', status: 'completed', createdAt: now - 86400e3 * 6, proposal: { name: 'Lucía', rate: 45 } },
  ];
  $('#whoEmail').textContent = 'modo demo (sin servidor)';
  show('list'); render(); route();
}


/* ── lista ── */
function render() {
  all.sort((a, b) => (dateOf(b)?.getTime() || 0) - (dateOf(a)?.getTime() || 0));
  const st = c => c.status || 'pending';
  $('#kTotal').textContent = all.length;
  $('#kPending').textContent = all.filter(c => st(c) === 'pending').length;
  $('#kProgress').textContent = all.filter(c => st(c) === 'in_progress').length;
  $('#kDone').textContent = all.filter(c => st(c) === 'completed').length;
  const q = search.toLowerCase();
  const list = all.filter(c => (filter === 'all' || st(c) === filter) && (!q || [c.consultationId, c.proposal?.name, ...(c.items || []).map(i => ITEM[i] || i), GOAL.es[c.objetivo], c.note, c.notasPersonalizacion].join(' ').toLowerCase().includes(q)));
  $('#cards').innerHTML = list.map((c, i) => {
    const plan = PLAN.es[planFromItems(c)];
    const name = c.proposal?.name ? esc(c.proposal.name) : 'Plan ' + plan;
    const tags = (c.items || []).map(i2 => `<span class="tag">${esc(ITEM[i2] || i2)}</span>`).join('');
    const extra = [c.origin === 'manual' ? 'Manual' : (c.presencial ? 'Presencial' : 'Online'), (c.language || 'es').toUpperCase()].map(x => `<span class="tag line">${x}</span>`).join('');
    const total = c.proposal?.total != null ? `<b>${money(c.proposal.total, c.proposal.currency)}</b>` : '<span>Sin presupuesto</span>';
    return `<button class="card" data-id="${esc(c.id)}" style="animation-delay:${Math.min(i * 40, 400)}ms">
      <div class="card-top"><span class="card-date">${fmtDate(dateOf(c))}</span><span class="pill ${st(c)}">${STATUS[st(c)]}</span></div>
      <h3>${name}</h3>
      <p class="card-sub">${c.origin === 'manual' ? 'Presupuesto creado por ti' + (c.proposal?.days ? ' · ' + c.proposal.days + ' días/semana · ' + c.proposal.duration + ' min' : '') : `${esc(c.dias || '?')} días/semana · ${esc(c.duracion || '?')} min · ${esc(TYPE.es[normType(c.ejercicios)])} · ${esc(GOAL.es[c.objetivo] || 'Sin objetivo')}`}</p>
      <div class="tags">${tags}${extra}</div>
      <div class="card-foot"><span>${esc(c.consultationId || c.id)}</span>${total}</div>
    </button>`;
  }).join('');
  $('#emptyMsg').hidden = list.length > 0;
}
$('#filterChips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  filter = b.dataset.f; $$('.chip').forEach(x => x.classList.toggle('is-on', x === b)); render();
});
$('#searchInput').addEventListener('input', e => { search = e.target.value; render(); });
$('#cards').addEventListener('click', e => {
  const b = e.target.closest('.card'); if (!b) return;
  history.pushState({}, '', '?id=' + encodeURIComponent(b.dataset.id)); route();
});
window.addEventListener('popstate', route);
$('#backBtn').addEventListener('click', () => { history.pushState({}, '', 'admin-panel.html'); route(); });

function go(url) { history.pushState({}, '', url); route(); }
$('#topNav').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  go(b.dataset.go === 'settings' ? '?view=settings' : 'admin-panel.html');
});
function route() {
  const qs = new URLSearchParams(location.search);
  if (qs.get('view') === 'settings') { current = null; openSettings(); return; }
  const id = qs.get('id');
  if (!id) { current = null; show('list'); return; }
  // admite el ID de Firestore o el código CONS-… del enlace de WhatsApp
  const c = all.find(x => x.id === id || x.consultationId === id);
  if (!c) { show('list'); if (all.length) toast('No se encontró esa consulta.'); return; }
  openDetail(c);
}

/* ── detalle ── */
const F = { name: $('#fName'), phone: $('#fPhone'), email: $('#fEmail'), lang: $('#fLang'), plan: $('#fPlan'), type: $('#fType'), days: $('#fDays'), dur: $('#fDur'), goal: $('#fGoal'), mode: $('#fMode'), routine: $('#fRoutine'), cur: $('#fCur'), rate: $('#fRate'), nutri: $('#fNutri'), disc: $('#fDisc'), note: $('#fNote') };
const weekBtns = $$('#fWeek button');

function openDetail(c) {
  current = c;
  const st = c.status || 'pending';
  $('#dTitle').textContent = c.proposal?.name ? c.proposal.name : 'Plan ' + PLAN.es[planFromItems(c)];
  $('#dMeta').textContent = (c.consultationId || c.id) + ' · ' + fmtDate(dateOf(c));
  $('#dStatusPill').className = 'pill ' + st; $('#dStatusPill').textContent = STATUS[st];
  $('#dStatus').value = st;
  const manual = c.origin === 'manual';
  $('#dItems').innerHTML = manual ? '<span>Presupuesto creado por ti</span>' : (c.items || []).map(i => `<span>${esc(ITEM[i] || i)}</span>`).join('') + (c.presencial ? '<span>Prefiere presencial</span>' : '');
  const facts = manual ? [['Cliente', c.proposal?.name], ['Idioma', (c.language || 'es') === 'it' ? 'Italiano' : 'Español'], ['WhatsApp', c.proposal?.phone], ['Email', c.proposal?.email]] : [['Días / semana', c.dias], ['Duración', c.duracion ? c.duracion + ' min' : ''], ['Tipo', TYPE.es[normType(c.ejercicios)]], ['Objetivo', GOAL.es[c.objetivo]], ['Peso', c.peso ? c.peso + ' kg' : ''], ['Altura', c.altura ? c.altura + ' cm' : ''], ['Idioma', (c.language || 'es') === 'it' ? 'Italiano' : 'Español'], ['Modalidad', c.presencial ? 'Presencial' : 'Online']];
  $('#dFacts').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v || '—')}</dd></div>`).join('');
  $('#dNoteWrap').hidden = !c.note; $('#dNote').textContent = c.note || '';
  $('#dNotes2Wrap').hidden = !c.notasPersonalizacion; $('#dNotes2').textContent = c.notasPersonalizacion || '';
  $('#dMsg').textContent = c.clientMessage || 'Sin mensaje guardado.';
  $('#dMsg').closest('details').hidden = manual;
  if (manual) { $('#dNoteWrap').querySelector('.label').textContent = 'Tu nota'; } else { $('#dNoteWrap').querySelector('.label').textContent = 'Comentario del cliente'; }

  // propuesta guardada o valores sugeridos a partir de la consulta
  const p = c.proposal || {};
  const fresh = p.total == null; // todavía sin propuesta guardada: se usan tus ajustes
  F.name.value = p.name || '';
  F.phone.value = p.phone || c.phone || '';
  F.email.value = p.email || c.email || '';
  F.lang.value = (!fresh && p.lang) ? p.lang : (S.lang && S.lang !== 'auto' ? S.lang : (p.lang || (c.language === 'it' ? 'it' : 'es')));
  F.plan.value = p.plan || planFromItems(c);
  F.type.value = p.type || normType(c.ejercicios);
  F.days.value = String(p.days || c.dias || 3);
  F.dur.value = String(p.duration || c.duracion || 60);
  F.goal.value = p.goal || c.objetivo || 'general';
  F.mode.value = p.mode || (c.presencial ? 'presencial' : 'online');
  F.routine.checked = fresh ? S.routine !== false : p.routine !== false;
  F.cur.value = p.currency || S.currency || 'EUR';
  F.rate.value = p.rate ?? S.rate ?? 50;
  F.nutri.value = p.nutrition ?? ((wantsNutrition(c) || manual) ? (S.nutrition ?? 60) : 0);
  F.disc.value = p.discount ?? S.discount ?? 0;
  F.note.value = p.note || '';
  const wd = p.weekdays || [];
  weekBtns.forEach(b => b.classList.toggle('is-on', wd.includes(+b.dataset.d)));
  $('#propMsg').textContent = ''; $('#sendMsg').textContent = '';
  $('#delConfirm').hidden = true; $('#delBtn').hidden = false;
  dirty.mail = dirty.wa = false;
  $('#mTo').value = ''; $('#wTo').value = '';
  updateQuote();
  renderSent();
  show('detail');
}
function readProposal() {
  const p = {
    name: F.name.value.trim(), phone: F.phone.value.trim(), email: F.email.value.trim(), lang: F.lang.value, plan: F.plan.value, type: F.type.value,
    days: +F.days.value, duration: +F.dur.value, goal: F.goal.value, mode: F.mode.value, routine: F.routine.checked,
    weekdays: weekBtns.filter(b => b.classList.contains('is-on')).map(b => +b.dataset.d),
    currency: F.cur.value, rate: Math.max(0, +F.rate.value || 0), nutrition: Math.max(0, +F.nutri.value || 0),
    discount: Math.min(100, Math.max(0, +F.disc.value || 0)), note: F.note.value.trim(),
  };
  const q = calc(p);
  p.total = Math.round(q.total * 100) / 100;
  return p;
}
function updateQuote() {
  const p = readProposal(); const q = calc(p);
  $('#qSesLabel').textContent = `Sesiones de Pilates (${q.sessions} × ${money(q.perSession, p.currency)})`;
  $('#qPil').textContent = money(q.pilates, p.currency);
  $('#qNutRow').hidden = !p.nutrition; $('#qNut').textContent = money(p.nutrition, p.currency);
  $('#qDiscRow').hidden = !p.discount; $('#qDiscLabel').textContent = `Descuento (${p.discount}%)`; $('#qDisc').textContent = '− ' + money(q.discount, p.currency);
  $('#qTotal').textContent = money(q.total, p.currency);
  fillCompose();
}
Object.values(F).forEach(el => el.addEventListener('input', updateQuote));
weekBtns.forEach(b => b.addEventListener('click', () => { b.classList.toggle('is-on'); updateQuote(); }));

async function save(extra = {}) {
  if (!current) return;
  const proposal = readProposal();
  if (demo) { Object.assign(current, { proposal, ...extra }); render(); return; }
  await api('save', { id: current.id, proposal, ...extra });
  Object.assign(current, { proposal, ...extra });
  render();
}
$('#saveBtn').addEventListener('click', async () => {
  try { await save(current.status === 'completed' ? {} : { status: 'in_progress' }); $('#dStatus').value = current.status === 'completed' ? 'completed' : 'in_progress'; toast('Propuesta guardada'); }
  catch (err) { $('#propMsg').textContent = 'No se pudo guardar: ' + err.message; }
});
$('#dStatus').addEventListener('change', async e => {
  const v = e.target.value;
  try {
    if (!demo) await api('save', { id: current.id, status: v });
    current.status = v; render();
    $('#dStatusPill').className = 'pill ' + v; $('#dStatusPill').textContent = STATUS[v];
    toast('Estado: ' + STATUS[v]);
  } catch (err) { toast('No se pudo cambiar el estado: ' + err.message); }
});

/* ── PDF ── */
let iconData = null;
async function loadIcons() {
  if (iconData) return iconData;
  try {
    const r = await fetch('assets/img/pdf-iconos.jpg');
    const b = await r.blob();
    iconData = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
  } catch (e) { iconData = ''; }
  return iconData;
}
const TX = {
  es: {
    sub: 'PROPUESTA PERSONALIZADA · PILATES Y NUTRICIÓN', for: 'Para', ref: 'Ref.', date: 'Fecha',
    title: 'Tu plan, pensado para ti.',
    intro: 'Esta propuesta parte de lo que me contaste: tu objetivo, tu disponibilidad y tu nivel. La ajustamos juntas en la primera clase para que cada sesión tenga sentido para tu cuerpo.',
    summary: 'Resumen del plan', plan: 'Plan', freq: 'Frecuencia', dur: 'Duración por sesión', type: 'Tipo de clase', goal: 'Objetivo', mode: 'Modalidad',
    perWeek: n => `${n} ${n === 1 ? 'día' : 'días'} por semana`, min: m => `${m} minutos`,
    days: 'Días propuestos', routine: 'Rutina de referencia', rcol: ['Ejercicio', 'Series × reps', 'Tiempo'],
    routineNote: 'Es una base orientativa: en clase adapto cada ejercicio a tu nivel y a cómo responde tu cuerpo.',
    invest: 'Inversión mensual', ses: (n, v) => `Sesiones de Pilates (${n} × ${v})`, nut: 'Asesoría nutricional', subt: 'Subtotal', disc: d => `Descuento (${d}%)`, total: 'Total mensual',
    calcNote: 'Calculado sobre 4 semanas por mes.',
    next: 'Cómo seguimos', steps: ['Respóndeme por WhatsApp para confirmar los días y horarios.', 'Coordinamos el pago y la fecha de inicio.', 'Empezamos tu primera clase.'],
    contact: 'Contacto', foot: 'Pilates y Nutrición', page: (a, b) => `Página ${a} de ${b}`,
  },
  it: {
    sub: 'PROPOSTA PERSONALIZZATA · PILATES E NUTRIZIONE', for: 'Per', ref: 'Rif.', date: 'Data',
    title: 'Il tuo piano, pensato per te.',
    intro: 'Questa proposta nasce da ciò che mi hai raccontato: il tuo obiettivo, la tua disponibilità e il tuo livello. La rifiniamo insieme nella prima lezione, perché ogni sessione abbia senso per il tuo corpo.',
    summary: 'Riepilogo del piano', plan: 'Piano', freq: 'Frequenza', dur: 'Durata della sessione', type: 'Tipo di lezione', goal: 'Obiettivo', mode: 'Modalità',
    perWeek: n => `${n} ${n === 1 ? 'giorno' : 'giorni'} a settimana`, min: m => `${m} minuti`,
    days: 'Giorni proposti', routine: 'Routine di riferimento', rcol: ['Esercizio', 'Serie × rip.', 'Tempo'],
    routineNote: 'È una base indicativa: in lezione adatto ogni esercizio al tuo livello e a come risponde il tuo corpo.',
    invest: 'Investimento mensile', ses: (n, v) => `Sessioni di Pilates (${n} × ${v})`, nut: 'Consulenza nutrizionale', subt: 'Subtotale', disc: d => `Sconto (${d}%)`, total: 'Totale mensile',
    calcNote: 'Calcolato su 4 settimane al mese.',
    next: 'Come proseguiamo', steps: ['Rispondimi su WhatsApp per confermare giorni e orari.', 'Concordiamo il pagamento e la data di inizio.', 'Iniziamo la tua prima lezione.'],
    contact: 'Contatti', foot: 'Pilates e Nutrizione', page: (a, b) => `Pagina ${a} di ${b}`,
  },
};

async function buildPDF(forceLang) {
  if (!window.jspdf) throw new Error('No se cargó el generador de PDF');
  const p = readProposal(); const q = calc(p);
  const lang = forceLang || (p.lang === 'it' ? 'it' : 'es'); const L = TX[lang];
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 18, CW = W - M * 2;
  const C = { forest: [21, 28, 23], forest2: [37, 49, 42], olive: [94, 106, 86], sand: [220, 197, 145], ivory: [243, 239, 230], paper: [250, 248, 242], ink: [20, 26, 22], muted: [108, 116, 102], line: [222, 218, 206] };
  const fill = c => pdf.setFillColor(...c), color = c => pdf.setTextColor(...c), draw = c => pdf.setDrawColor(...c);
  const font = (f, s, sz) => { pdf.setFont(f, s); pdf.setFontSize(sz); };
  let y = 0;

  const header = (first) => {
    fill(C.forest); pdf.rect(0, 0, W, first ? 62 : 20, 'F');
    font('times', 'bold', first ? 24 : 13); color(C.ivory);
    pdf.text('ARA', M, first ? 24 : 13, { charSpace: first ? 1.6 : .8 });
    const wAra = pdf.getTextWidth('ARA') + (first ? 6.5 : 3.4);
    color(C.sand); pdf.text('TRAINER', M + wAra, first ? 24 : 13, { charSpace: first ? 1.6 : .8 });
    if (!first) return;
    font('helvetica', 'normal', 7.5); color(C.sand); pdf.text(L.sub, M, 32, { charSpace: .9 });
    font('helvetica', 'normal', 9); color([200, 196, 184]);
    const d = new Date().toLocaleDateString(lang === 'it' ? 'it-IT' : 'es-ES', { day: '2-digit', month: 'long', year: 'numeric' });
    const ref = (current?.consultationId || current?.id || '').replace(/^CONS-/, '').slice(0, 20);
    pdf.text(`${L.date}: ${d}`, W - M, 18, { align: 'right' });
    if (ref) pdf.text(`${L.ref} ${ref}`, W - M, 23, { align: 'right' });
    if (p.name) { font('times', 'italic', 15); color(C.ivory); pdf.text(`${L.for} ${p.name}`, M, 50); }
    if (iconData) { const iw = 64, ih = iw * 200 / 1160; try { pdf.addImage(iconData, 'JPEG', W - M - iw, 44, iw, ih); } catch (e) {} }
  };
  const ensure = h => { if (y + h > H - 22) { pdf.addPage(); header(false); y = 32; } };
  const section = t => {
    ensure(16); y += 4;
    font('helvetica', 'bold', 8); color(C.olive); pdf.text(t.toUpperCase(), M, y, { charSpace: 1.1 });
    draw(C.sand); pdf.setLineWidth(.4); pdf.line(M, y + 2.5, M + 14, y + 2.5);
    y += 9;
  };

  header(true);
  y = 78;
  font('times', 'italic', 24); color(C.forest); pdf.text(L.title, M, y); y += 8;
  font('helvetica', 'normal', 10.5); color(C.muted);
  const intro = pdf.splitTextToSize(p.note || S['intro_' + lang] || L.intro, CW);
  pdf.text(intro, M, y + 2, { lineHeightFactor: 1.5 }); y += intro.length * 5.6 + 8;

  // resumen
  section(L.summary);
  const rows = [[L.plan, PLAN[lang][p.plan]], [L.freq, L.perWeek(p.days)], [L.dur, L.min(p.duration)], [L.type, TYPE[lang][p.type]], [L.goal, GOAL[lang][p.goal]], [L.mode, MODE[lang][p.mode]]];
  const boxH = 3 * 15 + 6; ensure(boxH);
  fill(C.paper); draw(C.line); pdf.setLineWidth(.3); pdf.roundedRect(M, y, CW, boxH, 3, 3, 'FD');
  rows.forEach((r, i) => {
    const cx = M + 8 + (i % 2) * (CW / 2), cy = y + 10 + Math.floor(i / 2) * 15;
    font('helvetica', 'normal', 7); color(C.muted); pdf.text(r[0].toUpperCase(), cx, cy, { charSpace: .6 });
    font('helvetica', 'bold', 11); color(C.ink); pdf.text(String(r[1] || '-'), cx, cy + 5.5);
  });
  y += boxH + 8;

  // días
  if (p.weekdays.length) {
    section(L.days); ensure(12);
    let x = M; font('helvetica', 'bold', 9.5);
    p.weekdays.sort((a, b) => a - b).forEach(d => {
      const t = DAYS[lang][d]; const w = pdf.getTextWidth(t) + 10;
      fill(C.olive); pdf.roundedRect(x, y - 5, w, 8, 4, 4, 'F'); color([255, 255, 255]); pdf.text(t, x + 5, y + .6);
      x += w + 3;
    });
    y += 10;
  }

  // rutina
  const list = p.routine ? (EJERCICIOS_DB[p.plan] && EJERCICIOS_DB[p.plan][p.type]) || [] : [];
  if (list.length) {
    section(L.routine);
    ensure(10);
    font('helvetica', 'bold', 7.5); color(C.muted);
    pdf.text(L.rcol[0].toUpperCase(), M + 8, y); pdf.text(L.rcol[1].toUpperCase(), M + 120, y); pdf.text(L.rcol[2].toUpperCase(), W - M, y, { align: 'right' });
    y += 3; draw(C.line); pdf.line(M, y, W - M, y); y += 6;
    list.forEach((ex, i) => {
      const desc = lang === 'es' && ex.descripcion ? pdf.splitTextToSize(ex.descripcion, 100) : [];
      ensure(8 + desc.length * 4);
      font('helvetica', 'bold', 8); color(C.olive); pdf.text(String(i + 1).padStart(2, '0'), M, y);
      font('helvetica', 'bold', 10); color(C.ink); pdf.text(ex.nombre, M + 8, y);
      font('helvetica', 'normal', 9.5); pdf.text(`${ex.series} × ${ex.repeticiones}`, M + 120, y); pdf.text(ex.duracion || '', W - M, y, { align: 'right' });
      if (desc.length) { font('helvetica', 'normal', 8.5); color(C.muted); pdf.text(desc, M + 8, y + 4.5); }
      y += 6 + desc.length * 4; draw(C.line); pdf.setLineWidth(.2); pdf.line(M + 8, y - 2, W - M, y - 2); y += 3;
    });
    font('helvetica', 'italic', 8.5); color(C.muted); ensure(8);
    pdf.text(pdf.splitTextToSize(L.routineNote, CW), M, y + 1); y += 10;
  }

  // inversión
  section(L.invest);
  const lines = [[L.ses(q.sessions, money(q.perSession, p.currency)), money(q.pilates, p.currency)]];
  if (p.nutrition) lines.push([L.nut, money(p.nutrition, p.currency)]);
  if (p.discount) { lines.push([L.subt, money(q.subtotal, p.currency)]); lines.push([L.disc(p.discount), '- ' + money(q.discount, p.currency)]); }
  ensure(lines.length * 8 + 26);
  lines.forEach(([a, b]) => {
    font('helvetica', 'normal', 10); color(C.ink); pdf.text(a, M, y); pdf.text(b, W - M, y, { align: 'right' });
    y += 3; draw(C.line); pdf.setLineWidth(.2); pdf.line(M, y, W - M, y); y += 5.5;
  });
  y += 1;
  fill(C.forest); pdf.roundedRect(M, y, CW, 17, 3, 3, 'F');
  font('helvetica', 'bold', 8); color([200, 196, 184]); pdf.text(L.total.toUpperCase(), M + 8, y + 10.5, { charSpace: 1 });
  font('helvetica', 'bold', 16); color(C.sand); pdf.text(money(q.total, p.currency), W - M - 8, y + 11, { align: 'right' });
  y += 22;
  font('helvetica', 'italic', 8.5); color(C.muted); pdf.text(L.calcNote, M, y); y += 8;

  // pasos
  section(L.next);
  L.steps.forEach((s, i) => {
    ensure(10);
    fill(C.sand); pdf.circle(M + 3.5, y - 1.3, 3.5, 'F');
    font('helvetica', 'bold', 9); color(C.forest); pdf.text(String(i + 1), M + 3.5, y, { align: 'center' });
    font('helvetica', 'normal', 10.5); color(C.ink); pdf.text(s, M + 11, y);
    y += 9;
  });

  // contacto
  y += 2; ensure(24);
  fill(C.paper); draw(C.line); pdf.roundedRect(M, y, CW, 20, 3, 3, 'FD');
  font('helvetica', 'bold', 7.5); color(C.olive); pdf.text(L.contact.toUpperCase(), M + 8, y + 8, { charSpace: 1 });
  font('helvetica', 'normal', 10); color(C.ink);
  const cparts = [S.whatsapp ? 'WhatsApp  ' + S.whatsapp : '', S.email || '', S.web || location.host || ''].filter(Boolean);
  if (cparts[0]) pdf.text(cparts[0], M + 8, y + 14.5);
  if (cparts[1]) pdf.text(cparts[1], cparts.length === 2 ? W - M - 8 : M + 78, y + 14.5, cparts.length === 2 ? { align: 'right' } : undefined);
  if (cparts[2]) pdf.text(cparts[2], W - M - 8, y + 14.5, { align: 'right' });

  // pie en todas las páginas
  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    pdf.setPage(i);
    draw(C.line); pdf.setLineWidth(.2); pdf.line(M, H - 14, W - M, H - 14);
    font('helvetica', 'normal', 7.5); color(C.muted);
    pdf.text(['Ara Trainer', S.signature, L.foot].filter(Boolean).join(' · '), M, H - 9); pdf.text(L.page(i, n), W - M, H - 9, { align: 'right' });
  }
  return pdf;
}
function fileName(lang) {
  const p = readProposal();
  const who = (p.name || 'cliente').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
  return `Ara-Trainer-${lang === 'it' ? 'proposta' : 'propuesta'}-${who}-${new Date().toISOString().slice(0, 10)}-${lang.toUpperCase()}.pdf`;
}
$('#pdfBtn').addEventListener('click', async () => {
  const btn = $('#pdfBtn'); btn.disabled = true; $('#propMsg').textContent = '';
  try {
    await loadIcons();
    const langs = F.lang.value === 'both' ? ['es', 'it'] : [F.lang.value === 'it' ? 'it' : 'es'];
    for (const l of langs) { const pdf = await buildPDF(l); pdf.save(fileName(l)); await new Promise(r => setTimeout(r, 400)); }
    await save({ status: 'completed' });
    $('#dStatus').value = 'completed'; $('#dStatusPill').className = 'pill completed'; $('#dStatusPill').textContent = STATUS.completed;
    toast((langs.length > 1 ? 'PDF en español e italiano descargados' : 'PDF descargado') + ' · consulta marcada como enviada');
  } catch (err) { $('#propMsg').textContent = 'No se pudo generar el PDF o guardar: ' + err.message; }
  finally { btn.disabled = false; }
});
$('#previewBtn').addEventListener('click', async () => {
  const w = window.open('', '_blank');
  try {
    await loadIcons();
    const pdf = await buildPDF();
    const url = pdf.output('bloburl');
    if (w) w.location.href = url; else location.href = url;
  } catch (err) { if (w) w.close(); $('#propMsg').textContent = 'No se pudo generar la vista previa: ' + err.message; }
});
window.__buildPDF = async l => { await loadIcons(); return buildPDF(l); };


/* ── ajustes ── */
const setForm = $('#setForm');
function openSettings() {
  for (const el of setForm.elements) {
    if (!el.name || !(el.name in S)) continue;
    if (el.type === 'checkbox') el.checked = !!S[el.name]; else el.value = S[el.name] ?? '';
  }
  $('#setMsg').textContent = '';
  setExample();
  show('settings');
}
function readSettings() {
  const o = {};
  for (const el of setForm.elements) {
    if (!el.name) continue;
    o[el.name] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? Math.max(0, +el.value || 0) : el.value.trim());
  }
  return o;
}
function setExample() {
  const o = readSettings();
  const ex = (d, m) => calc({ days: d, duration: m, rate: o.rate, nutrition: 0, discount: o.discount }).total;
  $('#setExample').innerHTML = `Con estos valores: 2 días × 60 min = <b>${money(ex(2, 60), o.currency)}</b> al mes · 3 días × 60 min = <b>${money(ex(3, 60), o.currency)}</b> al mes${o.nutrition ? ` · nutrición suma <b>${money(o.nutrition, o.currency)}</b>` : ''}.`;
}
setForm.addEventListener('input', setExample);
setForm.addEventListener('click', e => {
  const t = e.target.closest('.tab'); if (!t) return;
  $$('#setForm .tab').forEach(x => x.classList.toggle('is-on', x === t));
  $$('#setForm .tl').forEach(x => { x.hidden = x.dataset.tl !== t.dataset.tl; });
});
setForm.addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('#setMsg'); msg.className = 'form-msg'; msg.textContent = '';
  const o = readSettings();
  if (o.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) { msg.textContent = 'El email no es válido.'; return; }
  try {
    if (demo) S = { ...S, ...o }; else { const d = await api('settings_save', { settings: o }); S = d.settings || S; }
    msg.className = 'form-msg ok'; msg.textContent = 'Ajustes guardados. Se usan desde el próximo presupuesto.';
    toast('Ajustes guardados');
  } catch (err) { msg.textContent = 'No se pudieron guardar: ' + err.message; }
});

/* ── nuevo presupuesto sin consulta ── */
const modal = $('#newModal');
function openNew() {
  $('#newForm').reset(); $('#newMsg').textContent = '';
  modal.hidden = false; setTimeout(() => $('#nName').focus(), 50);
}
$('#newBtn').addEventListener('click', openNew);
document.addEventListener('click', e => { if (e.target.closest('[data-new]')) openNew(); });
$('#newCancel').addEventListener('click', () => { modal.hidden = true; });
modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) modal.hidden = true; });
$('#newForm').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('#newMsg'); msg.textContent = '';
  const body = { name: $('#nName').value.trim(), phone: $('#nPhone').value.trim(), email: $('#nEmail').value.trim(), lang: $('#nLang').value, note: $('#nNote').value.trim() };
  if (!body.name) { msg.textContent = 'Escribe el nombre del cliente.'; return; }
  if (body.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email)) { msg.textContent = 'El email no es válido.'; return; }
  const btn = $('#newOk'); btn.disabled = true;
  try {
    let id;
    if (demo) {
      id = 'm' + Date.now();
      all.push({ id, consultationId: 'MAN-DEMO', origin: 'manual', items: [], note: body.note, language: body.lang, status: 'in_progress', createdAt: Date.now(), proposal: { name: body.name, phone: body.phone, email: body.email, lang: body.lang } });
      render();
    } else { id = (await api('create', body)).id; await loadList(false); }
    modal.hidden = true;
    go('?id=' + encodeURIComponent(id));
  } catch (err) { msg.textContent = 'No se pudo crear: ' + err.message; }
  finally { btn.disabled = false; }
});

/* ── enviar por email o WhatsApp ── */
const dirty = { mail: false, wa: false };
$('#mSubject').addEventListener('input', () => { dirty.mail = true; });
$('#mBody').addEventListener('input', () => { dirty.mail = true; });
$('#wBody').addEventListener('input', () => { dirty.wa = true; });
F.email.addEventListener('input', () => { $('#mTo').value = F.email.value.trim(); });
F.phone.addEventListener('input', () => { $('#wTo').value = F.phone.value.trim(); });
const msgLang = () => F.lang.value === 'it' ? 'it' : F.lang.value === 'both' ? ((current?.language === 'it') ? 'it' : 'es') : 'es';
function fillTpl(t) {
  const p = readProposal();
  return String(t || '')
    .replaceAll('{nombre}', p.name || '').replaceAll('{total}', money(p.total, p.currency))
    .replaceAll('{whatsapp}', S.whatsapp || '').replaceAll('{firma}', S.signature || '')
    .replace(/ +([,:.])/g, '$1');
}
function fillCompose() {
  if (!current) return;
  const l = msgLang();
  if (!$('#mTo').value) $('#mTo').value = F.email.value.trim();
  if (!$('#wTo').value) $('#wTo').value = F.phone.value.trim();
  if (!dirty.mail) { $('#mSubject').value = fillTpl(S['mail_subject_' + l]); $('#mBody').value = fillTpl(S['mail_body_' + l]); }
  if (!dirty.wa) $('#wBody').value = fillTpl(S['wa_' + l]);
}
function renderSent() {
  const list = current?.proposal?.sent || [];
  $('#sentWrap').hidden = !list.length;
  $('#sentList').innerHTML = list.slice().reverse().map(s => `<li><span><b>${s.via === 'email' ? 'Email' : 'WhatsApp'}</b> ${esc(s.to || '')}</span><span>${fmtDate(new Date(s.at * 1000))}</span></li>`).join('');
}
const pdfLangs = () => F.lang.value === 'both' ? ['es', 'it'] : [F.lang.value === 'it' ? 'it' : 'es'];
function markSent(entry) {
  current.status = 'completed';
  current.proposal = { ...(current.proposal || {}), ...readProposal(), sent: [...(current.proposal?.sent || []), entry] };
  $('#dStatus').value = 'completed'; $('#dStatusPill').className = 'pill completed'; $('#dStatusPill').textContent = STATUS.completed;
  render(); renderSent();
}
$('#mailBtn').addEventListener('click', async () => {
  const msg = $('#sendMsg'); msg.className = 'form-msg'; msg.textContent = '';
  const to = $('#mTo').value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { msg.textContent = 'Escribe el email del cliente.'; $('#mTo').focus(); return; }
  const btn = $('#mailBtn'); btn.disabled = true; btn.textContent = 'Enviando…';
  try {
    if (!F.email.value.trim()) F.email.value = to;
    await save({});
    await loadIcons();
    const files = [];
    for (const l of pdfLangs()) { const pdf = await buildPDF(l); files.push({ filename: fileName(l), pdf: pdf.output('datauristring').split(',')[1] }); }
    if (!demo) await api('mail', { id: current.id, to, subject: $('#mSubject').value.trim(), body: $('#mBody').value, files });
    markSent({ via: 'email', to, at: Math.floor(Date.now() / 1000) });
    msg.className = 'form-msg ok'; msg.textContent = 'Email enviado a ' + to + '.';
    toast('Propuesta enviada por email');
  } catch (err) { msg.textContent = 'No se pudo enviar: ' + err.message; }
  finally { btn.disabled = false; btn.textContent = 'Enviar por email'; }
});
$('#waBtn').addEventListener('click', async () => {
  const msg = $('#sendMsg'); msg.className = 'form-msg'; msg.textContent = '';
  const to = $('#wTo').value.trim(); const digits = to.replace(/\D/g, '');
  const text = $('#wBody').value.trim();
  const probe = typeof File === 'function' ? [new File(['x'], 'a.pdf', { type: 'application/pdf' })] : null;
  const mobile = matchMedia('(pointer: coarse)').matches;
  const canFiles = !!(mobile && probe && navigator.canShare && navigator.canShare({ files: probe }));
  const w = canFiles ? null : window.open('', '_blank');
  try {
    if (!F.phone.value.trim() && to) F.phone.value = to;
    await loadIcons();
    const pdfs = [];
    for (const l of pdfLangs()) pdfs.push({ name: fileName(l), pdf: await buildPDF(l) });
    if (canFiles) {
      const files = pdfs.map(x => new File([x.pdf.output('blob')], x.name, { type: 'application/pdf' }));
      try { await navigator.share({ files, text }); }
      catch (e) { if (e.name === 'AbortError') { msg.textContent = 'Envío cancelado.'; return; } throw e; }
    } else {
      pdfs.forEach(x => x.pdf.save(x.name));
      const url = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text);
      if (w) w.location.href = url; else location.href = url;
    }
    await save({});
    if (!demo) await api('sent', { id: current.id, to });
    markSent({ via: 'whatsapp', to, at: Math.floor(Date.now() / 1000) });
    msg.className = 'form-msg ok';
    msg.textContent = canFiles ? 'Listo. Elige el chat en WhatsApp y envía.' : 'Se descargó el PDF y se abrió WhatsApp: adjúntalo con el clip y envía.';
  } catch (err) { if (w) w.close(); msg.textContent = 'No se pudo preparar el envío: ' + err.message; }
});

/* ── eliminar ── */
$('#delBtn').addEventListener('click', () => { $('#delBtn').hidden = true; $('#delConfirm').hidden = false; });
$('#delNo').addEventListener('click', () => { $('#delBtn').hidden = false; $('#delConfirm').hidden = true; });
$('#delYes').addEventListener('click', async () => {
  try {
    if (!demo) await api('delete', { id: current.id });
    all = all.filter(c => c !== current); current = null;
    go('admin-panel.html'); render(); toast('Consulta eliminada');
  } catch (err) { toast('No se pudo eliminar: ' + err.message); }
});

(async function boot() {
  show('boot');
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('demo');
  if (local) { startDemo(); return; }
  try {
    const d = await api('me');
    if (d.auth) enter(d.email);
    else {
      show('login');
      if (d.setup) { const m = $('#loginMsg'); m.className = 'form-msg ok'; m.textContent = 'Todavía no hay acceso creado: ábrelo primero desde setup.php.'; }
    }
  } catch (err) {
    show('login');
    $('#loginMsg').textContent = err.message || 'No se pudo conectar con el servidor.';
  }
})();
