'use strict';
const $ = s => document.querySelector(s);
const native = typeof window.NL_PORT !== 'undefined';
const KEY = 'pomolife';
const MODES = ['focus', 'short', 'long'];
const DEFAULTS = {
  focus: 25, short: 5, long: 15, interval: 4, autoBreak: false, autoFocus: false, autoCheck: false, autoSwitch: true,
  alarm: 'bell', volume: 60, repeat: 1, ticking: 'none', tickVolume: 40,
  cFocus: '#5b4385', cShort: '#2f6b52', cLong: '#8a5230', hour24: true, dim: false, notify: true, remind: 0
};
let S = { set: { ...DEFAULTS }, tasks: [], active: null, templates: [], log: [], mode: 'focus', count: 0, left: 1500, endAt: null, reminded: false };

async function load() {
  let raw = null;
  try { raw = native ? await Neutralino.storage.getData(KEY) : localStorage.getItem(KEY); } catch (e) { /* first run */ }
  if (raw) {
    try { const d = JSON.parse(raw); S = { ...S, ...d, set: { ...DEFAULTS, ...d.set } }; }
    catch (e) { toast('Saved data could not be read'); }
  } else S.left = S.set.focus * 60;
}
let saving = Promise.resolve();
function save() {
  const data = JSON.stringify(S);
  saving = saving.then(() => native ? Neutralino.storage.setData(KEY, data) : localStorage.setItem(KEY, data))
    .catch(() => toast('Could not save your data'));
  return saving;
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 3500); }
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* sound, generated so no audio files are needed */
let ac;
function audio() { ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume(); return ac; }
function tone(freq, at, dur, vol, type = 'sine') {
  const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(Math.max(vol, .0001), t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
}
function alarm() {
  const { alarm: kind, volume, repeat } = S.set, v = volume / 100 * .5;
  if (kind === 'none' || !v) return;
  for (let r = 0; r < repeat; r++) {
    const b = r * 1.6;
    if (kind === 'bell') [880, 1318, 1760].forEach(f => tone(f, b, 1.4, v / 2));
    if (kind === 'chime') [523, 659, 784, 1047].forEach((f, i) => tone(f, b + i * .22, .8, v, 'triangle'));
    if (kind === 'digital') [0, .2, .4, .8, 1, 1.2].forEach(d => tone(1000, b + d, .12, v / 2, 'square'));
  }
}
function tickSound() {
  const { ticking, tickVolume } = S.set, v = tickVolume / 100 * .25;
  if (ticking === 'soft') tone(600, 0, .04, v);
  if (ticking === 'clock') tone(2200, 0, .025, v, 'square');
}

/* timer */
const dur = m => S.set[m] * 60;
const remaining = () => S.endAt ? Math.max(0, Math.ceil((S.endAt - Date.now()) / 1000)) : S.left;
let lastSec = null;
function start() { if (S.endAt) return; audio(); S.endAt = Date.now() + S.left * 1000; lastSec = S.left; save(); draw(); }
function pause() { if (!S.endAt) return; S.left = remaining(); S.endAt = null; save(); draw(); }
function setMode(m) { S.mode = m; S.endAt = null; S.left = dur(m); S.reminded = false; save(); draw(); }
const started = () => S.endAt || S.left < dur(S.mode);
async function switchMode(m) { if (started() && !await ask('The timer is in progress. Switch anyway?')) return; setMode(m); }

function finish(skipped, silent) {
  const was = S.mode, spent = dur(was) - remaining();
  let next = 'focus';
  if (was === 'focus') {
    S.count++;
    const t = S.tasks.find(t => t.id === S.active);
    if (spent >= 1) S.log.push({ at: Date.now(), sec: spent, task: t ? t.name : '', project: t ? t.project : '' });
    if (t && !t.done) {
      t.act++;
      if (S.set.autoCheck && t.act >= t.est) t.done = true;
      if (S.set.autoSwitch && t.done) S.active = (S.tasks.find(x => !x.done) || t).id;
    }
    next = S.count % S.set.interval === 0 ? 'long' : 'short';
  }
  const auto = !skipped && !silent && (next === 'focus' ? S.set.autoFocus : S.set.autoBreak);
  setMode(next);
  if (!skipped && !silent) {
    alarm();
    notify(was === 'focus' ? 'Pomodoro done. Time for a break!' : 'Break over. Time to focus!');
  }
  if (auto) start();
}
function notify(msg) {
  toast(msg);
  if (native && S.set.notify) { Neutralino.os.showNotification('PomoLife', msg).catch(() => {}); Neutralino.window.focus().catch(() => {}); }
}
function tick() {
  if (!S.endAt) return;
  const s = remaining();
  if (s === 0) return finish(false, false);
  if (s !== lastSec) {
    lastSec = s;
    if (S.mode === 'focus') tickSound();
    if (S.set.remind && !S.reminded && s <= S.set.remind * 60 && dur(S.mode) > S.set.remind * 60) { S.reminded = true; notify(S.set.remind + ' min left'); save(); }
    drawTimer();
  }
}

/* drawing */
const fmt = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
let title = '';
function drawTimer() {
  const s = remaining();
  $('#time').textContent = fmt(s);
  $('#bar').style.width = (100 - s / dur(S.mode) * 100) + '%';
  const t = fmt(s) + ' - ' + (S.mode === 'focus' ? 'Focus' : 'Break') + ' | PomoLife';
  if (t !== title) { title = document.title = t; if (native) Neutralino.window.setTitle(t).catch(() => {}); }
}
function draw() {
  const run = !!S.endAt;
  document.documentElement.style.setProperty('--bg', S.set[{ focus: 'cFocus', short: 'cShort', long: 'cLong' }[S.mode]]);
  document.body.classList.toggle('dim', run && S.set.dim);
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.mode === S.mode));
  $('#start').textContent = run ? 'PAUSE' : 'START';
  $('#start').classList.toggle('running', run);
  $('#count').textContent = '#' + (S.mode === 'focus' ? S.count + 1 : Math.max(S.count, 1));
  const a = S.tasks.find(t => t.id === S.active);
  $('#now').textContent = a ? a.name : (S.mode === 'focus' ? 'Time to focus!' : 'Time for a break!');
  drawTimer(); drawTasks();
}
function drawTasks() {
  $('#list').replaceChildren(...S.tasks.map(t => {
    const box = el('input', { type: 'checkbox', checked: t.done, ariaLabel: 'Done' });
    box.onclick = e => { e.stopPropagation(); t.done = box.checked; if (t.done && S.set.autoSwitch && S.active === t.id) S.active = (S.tasks.find(x => !x.done) || t).id; save(); draw(); };
    const name = el('div', { className: 'name', textContent: t.name });
    const info = [t.project, t.note].filter(Boolean).join('\n');
    if (info) name.append(el('small', { textContent: info }));
    const edit = el('button', { className: 'edit', textContent: 'Edit' });
    edit.onclick = e => { e.stopPropagation(); editTask(t); };
    const li = el('li', { className: (t.id === S.active ? 'on ' : '') + (t.done ? 'done' : ''), draggable: true }, box, name, el('b', { textContent: t.act + ' / ' + t.est }), edit);
    li.onclick = () => { S.active = t.id; save(); draw(); };
    li.ondragstart = e => e.dataTransfer.setData('text/plain', t.id);
    li.ondragover = e => e.preventDefault();
    li.ondrop = e => {
      e.preventDefault();
      const from = S.tasks.findIndex(x => x.id === e.dataTransfer.getData('text/plain')), to = S.tasks.indexOf(t);
      if (from < 0) return;
      S.tasks.splice(to, 0, ...S.tasks.splice(from, 1)); save(); draw();
    };
    return li;
  }));
  drawSummary();
}
function drawSummary() {
  const box = $('#summary');
  box.hidden = !S.tasks.length;
  if (box.hidden) return;
  const act = S.tasks.reduce((n, t) => n + t.act, 0), est = S.tasks.reduce((n, t) => n + t.est, 0);
  const todo = S.tasks.reduce((n, t) => n + (t.done ? 0 : Math.max(t.est - t.act, 0)), 0);
  let secs = todo * dur('focus');
  for (let i = 1; i < todo; i++) secs += dur((S.count + i) % S.set.interval === 0 ? 'long' : 'short');
  const end = new Date(Date.now() + secs * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !S.set.hour24 });
  box.textContent = `Pomos: ${act} / ${est}` + (todo ? `   •   Finish at: ${end} (${(secs / 3600).toFixed(1)}h)` : '');
}

/* dialogs */
function ask(text, { input, options } = {}) {
  const d = $('#ask'), i = $('#askInput'), list = $('#askList');
  $('#askText').textContent = text; i.hidden = !input; i.value = ''; list.replaceChildren();
  let picked = null;
  (options || []).forEach((o, n) => list.append(el('button', { type: 'button', textContent: o, onclick: () => { picked = n; d.close('yes'); } })));
  d.returnValue = ''; d.showModal();
  return new Promise(res => d.addEventListener('close', () => res(d.returnValue !== 'yes' ? null : input ? i.value.trim() : options ? picked : true), { once: true }));
}
let editing = null;
function editTask(t) {
  editing = t;
  $('#tName').value = t ? t.name : ''; $('#tEst').value = t ? t.est : 1; $('#tAct').value = t ? t.act : 0;
  $('#tProject').value = t ? t.project : ''; $('#tNote').value = t ? t.note : '';
  $('#actRow').hidden = !t; $('#tDelete').style.visibility = t ? 'visible' : 'hidden';
  $('#taskDlg').returnValue = ''; $('#taskDlg').showModal();
}
$('#taskDlg').addEventListener('close', () => {
  const name = $('#tName').value.trim();
  if ($('#taskDlg').returnValue !== 'save' || !name) return;
  const data = { name, est: Math.max(1, parseInt($('#tEst').value) || 1), act: Math.max(0, parseInt($('#tAct').value) || 0), project: $('#tProject').value.trim(), note: $('#tNote').value.trim() };
  if (editing) Object.assign(editing, data);
  else { const t = { id: uid(), done: false, ...data, act: 0 }; S.tasks.push(t); if (!S.active) S.active = t.id; }
  save(); draw();
});
$('#tDelete').onclick = () => { S.tasks = S.tasks.filter(t => t !== editing); if (S.active === editing.id) S.active = null; $('#taskDlg').close(); save(); draw(); };

function buildSettings() {
  const body = $('#setBody'); body.replaceChildren();
  const head = t => body.append(el('h4', { textContent: t }));
  const apply = (key, value) => {
    const untouched = !S.endAt && S.left === dur(S.mode);
    S.set[key] = value;
    if (MODES.includes(key) && key === S.mode && untouched) S.left = dur(S.mode);
    save(); draw();
  };
  const num = (key, label, min, max) => {
    const i = el('input', { type: 'number', min, max, value: S.set[key] });
    i.onchange = () => { const v = Math.min(max, Math.max(min, parseInt(i.value) || DEFAULTS[key])); i.value = v; apply(key, v); };
    return el('label', { className: 'line' }, label, i);
  };
  const check = (key, label) => { const i = el('input', { type: 'checkbox', checked: S.set[key] }); i.onchange = () => apply(key, i.checked); body.append(el('label', { className: 'line' }, label, i)); };
  const select = (key, label, opts, test) => {
    const i = el('select', {}, ...opts.map(([v, t]) => el('option', { value: v, textContent: t }))); i.value = S.set[key];
    i.onchange = () => { apply(key, i.value); test(); }; body.append(el('label', { className: 'line' }, label, i));
  };
  const range = (key, label, test) => { const i = el('input', { type: 'range', min: 0, max: 100, value: S.set[key] }); i.onchange = () => { apply(key, +i.value); test(); }; body.append(el('label', { className: 'line' }, label, i)); };
  head('Timer (minutes)');
  body.append(el('div', { className: 'grid3' }, ...[['focus', 'Pomodoro'], ['short', 'Short break'], ['long', 'Long break']].map(([k, l]) => { const n = num(k, l, 1, 180); n.className = ''; return n; })));
  check('autoBreak', 'Auto start breaks'); check('autoFocus', 'Auto start pomodoros'); body.append(num('interval', 'Long break interval', 1, 12));
  head('Tasks'); check('autoCheck', 'Auto check tasks'); check('autoSwitch', 'Auto switch tasks');
  head('Sound');
  select('alarm', 'Alarm sound', [['bell', 'Bell'], ['chime', 'Chime'], ['digital', 'Digital'], ['none', 'None']], alarm);
  range('volume', 'Alarm volume', alarm); body.append(num('repeat', 'Alarm repeats', 1, 5));
  select('ticking', 'Ticking sound', [['none', 'None'], ['soft', 'Soft'], ['clock', 'Clock']], tickSound);
  range('tickVolume', 'Ticking volume', tickSound);
  head('Look');
  [['cFocus', 'Pomodoro color'], ['cShort', 'Short break color'], ['cLong', 'Long break color']].forEach(([k, l]) => {
    const i = el('input', { type: 'color', value: S.set[k] }); i.oninput = () => apply(k, i.value); body.append(el('label', { className: 'line' }, l, i));
  });
  check('hour24', '24-hour clock'); check('dim', 'Dark mode while running');
  head('Notifications'); check('notify', 'Desktop notifications'); body.append(num('remind', 'Remind me N minutes before the end (0 = off)', 0, 60));
}

const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; };
let week = 0;
function buildReport() {
  const body = $('#repBody'), days = new Set(S.log.map(e => dayKey(e.at)));
  const d = new Date(); let streak = 0;
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
  const hrs = sec => (sec / 3600).toFixed(1);
  const stat = (v, l) => el('div', {}, el('b', { textContent: v }), l);
  const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7 + week * 7);
  const cols = [...Array(7)].map((_, i) => { const x = new Date(mon); x.setDate(x.getDate() + i); return { x, sec: S.log.filter(e => dayKey(e.at) === dayKey(x)).reduce((n, e) => n + e.sec, 0) }; });
  const max = Math.max(3600, ...cols.map(c => c.sec));
  const nextMon = new Date(mon); nextMon.setDate(nextMon.getDate() + 7);
  const inWeek = S.log.filter(e => e.at >= +mon && e.at < +nextMon);
  const projects = {};
  inWeek.forEach(e => { const k = e.project || 'No project'; projects[k] = (projects[k] || 0) + e.sec; });
  const table = rows => el('table', {}, ...rows.map(r => el('tr', {}, ...r.map(c => el('td', { textContent: c })))));
  const nav = (text, step) => el('button', { textContent: text, onclick: () => { week = Math.min(0, week + step); buildReport(); } });
  body.replaceChildren(
    el('div', { className: 'stats' }, stat(hrs(S.log.reduce((n, e) => n + e.sec, 0)), 'hours focused'), stat(days.size, 'days active'), stat(streak, 'day streak')),
    el('div', { className: 'pager' }, nav('‹ Previous', -1), el('b', { textContent: 'Week of ' + mon.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) }), nav('Next ›', 1)),
    el('div', { className: 'chart' }, ...cols.map(c => el('div', {}, c.sec ? hrs(c.sec) + 'h' : '', el('i', { style: `height:${c.sec / max * 75}%` }), c.x.toLocaleDateString([], { weekday: 'short' })))),
    el('h4', { textContent: 'By project' }), table(Object.entries(projects).map(([k, v]) => [k, hrs(v) + 'h'])),
    el('h4', { textContent: 'Sessions' }), inWeek.length
      ? table(inWeek.slice().reverse().map(e => [new Date(e.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: !S.set.hour24 }), e.task || 'No task', Math.max(1, Math.round(e.sec / 60)) + ' min']))
      : el('p', { textContent: 'No sessions this week.' })
  );
}
async function exportCsv() {
  const q = v => { let s = String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const csv = '\ufeffdate,minutes,task,project\r\n' + S.log.map(e => [new Date(e.at).toLocaleString('sv'), (e.sec / 60).toFixed(1), e.task, e.project || ''].map(q).join(',')).join('\r\n');
  if (native) {
    try {
      const path = await Neutralino.os.showSaveDialog('Export report', { defaultPath: 'pomolife-report.csv', filters: [{ name: 'CSV', extensions: ['csv'] }] });
      if (path) { await Neutralino.filesystem.writeFile(path, csv); toast('Report saved'); }
    } catch (e) { toast('Export failed'); }
  } else el('a', { href: 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv), download: 'pomolife-report.csv' }).click();
}

/* wiring */
$('#start').onclick = () => S.endAt ? pause() : start();
$('#skip').onclick = async () => { if (await ask('Skip to the next session?')) finish(true, false); };
$('#reset').onclick = () => setMode(S.mode);
$('#count').onclick = async () => { if (await ask('Reset the pomodoro count?')) { S.count = 0; save(); draw(); } };
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { if (b.dataset.mode !== S.mode) switchMode(b.dataset.mode); });
$('#add').onclick = () => editTask(null);
$('#csv').onclick = exportCsv;
document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { if (b.dataset.open === 'report') { week = 0; buildReport(); } else buildSettings(); $('#' + b.dataset.open).showModal(); });
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close('cancel'));
$('#menuBtn').onclick = e => { e.stopPropagation(); $('#menu').hidden = !$('#menu').hidden; };
document.addEventListener('click', () => $('#menu').hidden = true);
const change = fn => () => { fn(); if (!S.tasks.some(t => t.id === S.active)) S.active = null; save(); draw(); };
$('#clearDone').onclick = change(() => S.tasks = S.tasks.filter(t => !t.done));
$('#clearActs').onclick = change(() => S.tasks.forEach(t => t.act = 0));
$('#clearAll').onclick = async () => { if (await ask('Delete all tasks?')) change(() => S.tasks = [])(); };
$('#saveTpl').onclick = async () => {
  if (!S.tasks.length) return toast('Add some tasks first');
  const name = await ask('Template name', { input: true });
  if (name) { S.templates.push({ name, tasks: S.tasks.map(({ name, est, project, note }) => ({ name, est, project, note })) }); save(); toast('Template saved'); }
};
$('#useTpl').onclick = async () => {
  if (!S.templates.length) return toast('No templates saved yet');
  const n = await ask('Choose a template', { options: S.templates.map(t => t.name) });
  if (n !== null) change(() => S.tasks.push(...S.templates[n].tasks.map(t => ({ ...t, id: uid(), act: 0, done: false }))))();
};
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  if (e.code === 'Space') { e.preventDefault(); $('#start').click(); }
  if (e.key === 's') $('#skip').click();
  if (e.key === 'r') $('#reset').click();
});

(async () => {
  if (native) {
    Neutralino.init();
    Neutralino.events.on('windowClose', async () => { await save(); Neutralino.app.exit(); });
  }
  await load();
  if (S.endAt && S.endAt <= Date.now()) { S.left = 0; const end = S.endAt; S.endAt = null; finish(false, true); if (S.log.length && S.log[S.log.length - 1].at > end) S.log[S.log.length - 1].at = end; save(); }
  draw();
  new Worker('tick.js').onmessage = tick;
})();
