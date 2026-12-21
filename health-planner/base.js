'use strict';
/* Shared helpers: DOM building, motion, dates, tooltips, confetti, and saving.
   The page sets things up with Store.init({ app, onArrive }) and then reads and writes the D map. */
document.documentElement.classList.add('js');

/* ---------- DOM ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = n => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'value') e.value = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
function s(tag, attrs, text) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
}
const num = (v, lo, hi) => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const str = (v, len) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, len);

/* ---------- motion ---------- */
const outCubic = p => 1 - Math.pow(1 - p, 3);
const outBack = p => 1 + 2.70158 * Math.pow(p - 1, 3) + 1.70158 * Math.pow(p - 1, 2);
const inOut = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
function tween(ms, step, ease, done) {
  if (reduce || ms <= 0) { step(1); if (done) done(); return () => {}; }
  let raf = 0;
  const t0 = performance.now();
  const frame = t => {
    const p = Math.min(1, Math.max(0, (t - t0) / ms));
    step(ease ? ease(p) : p);
    if (p < 1) raf = requestAnimationFrame(frame); else if (done) done();
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
function countTo(el, to, dec = 0, wrap) {      // rolls a number to its new value
  const from = parseFloat(el.dataset.v || '0') || 0;
  el.dataset.v = to;
  tween(600, p => { const v = (from + (to - from) * p).toFixed(dec); el.textContent = wrap ? wrap(v) : v; }, outCubic);
}
function pop(el) {
  if (el && !reduce && el.animate) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.3,1.6,.4,1)' });
}
function leave(el) {
  if (reduce) { el.remove(); return; }
  el.classList.add('out');
  setTimeout(() => el.remove(), 260);
}
const timers = new Map();
function later(key, fn, ms) {
  const old = timers.get(key);
  if (old) clearTimeout(old.t);
  timers.set(key, { fn, t: setTimeout(() => { timers.delete(key); fn(); }, ms) });
}
function flush() {
  while (timers.size) for (const [key, v] of [...timers]) { clearTimeout(v.t); timers.delete(key); v.fn(); }
}
// One-line text that wraps instead of being cut off: a textarea that grows, where Enter means "done".
const fit = el => { el.style.height = 'auto'; if (el.scrollHeight) el.style.height = el.scrollHeight + 'px'; };
const fitSoon = () => requestAnimationFrame(() => $$('textarea.gt').forEach(fit));
function editable(txt, get, set) {
  txt.addEventListener('input', () => fit(txt));
  txt.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); txt.blur(); } });
  txt.addEventListener('change', () => {
    const t = txt.value.replace(/\s*\n\s*/g, ' ').trim();
    txt.value = t || get();
    if (t) set(t);
    fit(txt);
  });
}

/* ---------- dates ---------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DOWL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const mk = (y, m, d) => new Date(y, m, d);
const today0 = () => { const n = new Date(); return mk(n.getFullYear(), n.getMonth(), n.getDate()); };
const dkey = d => '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());          // YYYYMMDD
const fromKey = k => mk(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
const validKey = k => typeof k === 'string' && /^\d{8}$/.test(k) && +k.slice(0, 4) >= 2000 && dkey(fromKey(k)) === k;
const isoOf = k => k.slice(0, 4) + '-' + k.slice(4, 6) + '-' + k.slice(6, 8);                // for <input type="date">
const keyOfIso = v => { const k = String(v || '').replace(/-/g, ''); return validKey(k) ? k : ''; };
const addDays = (d, n) => mk(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dowOf = d => (d.getDay() + 6) % 7;                                                    // 0 = Monday
const mondayOf = d => addDays(d, -dowOf(d));
const utc = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
function isoWeekOf(d) {
  const t = new Date(utc(d));
  t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7 + 3);
  const first = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t - first) / 864e5 - 3 + (first.getUTCDay() + 6) % 7) / 7);
}
const isToday = d => dkey(d) === dkey(today0());
const fmtShort = d => DOW[dowOf(d)] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + (d.getFullYear() === today0().getFullYear() ? '' : ' ' + d.getFullYear());
const fmtDay = d => d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + (d.getFullYear() === today0().getFullYear() ? '' : ' ' + d.getFullYear());

/* ---------- toast and tooltip ---------- */
let toastTimer = 0;
function toast(msg, action, label) {
  const t = $('#toast'), b = t.lastElementChild;
  t.firstElementChild.textContent = msg;
  b.hidden = !action;
  b.textContent = label || 'Undo';
  b.onclick = () => { t.classList.remove('show'); if (action) action(); };
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 6500);
}
// A chart mark shows its value on hover and on keyboard focus. The value leads, the label follows.
function tipBind(el, lines) {
  const show = () => {
    const tip = $('#tip'), [value, label] = lines();
    tip.textContent = '';
    tip.append(h('b', { text: value }), h('span', { text: label }));
    tip.hidden = false;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
  };
  const hide = () => { $('#tip').hidden = true; };
  el.addEventListener('pointerenter', show); el.addEventListener('focus', show);
  el.addEventListener('pointerleave', hide); el.addEventListener('blur', hide);
}

/* ---------- confetti, ripples, reveals ---------- */
const fx = (() => {
  let ctx = null, W = 0, H = 0, parts = [], raf = 0;
  function size() {
    const cv = $('#fx');
    if (!cv) return;
    const d = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = W * d; cv.height = H * d;
    ctx = cv.getContext('2d');
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  function tick() {
    ctx.clearRect(0, 0, W, H);
    parts = parts.filter(p => p.life > 0 && p.y < H + 20);
    for (const p of parts) {
      p.vy += .3; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6));
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      if (p.shape) { ctx.beginPath(); ctx.arc(0, 0, p.r * .7, 0, 6.283); ctx.fill(); } else ctx.fillRect(-p.r, -p.r * .5, p.r * 2, p.r);
      ctx.restore();
    }
    raf = parts.length ? requestAnimationFrame(tick) : 0;
  }
  function burst(el, n, colors) {
    if (reduce || !el) return;
    if (!ctx) size();
    if (!ctx) return;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    colors = colors || fx.colors;
    for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - .5) * 10, vy: -Math.random() * 8 - 2, r: Math.random() * 4 + 2.5, rot: Math.random() * 6.28, vr: (Math.random() - .5) * .4, life: 1, decay: Math.random() * .012 + .012, c: colors[i % colors.length], shape: i % 3 === 0 });
    if (!raf) raf = requestAnimationFrame(tick);
  }
  addEventListener('resize', size);
  return { burst, colors: ['#f3b5c0', '#f6cf8f', '#a9d4b5', '#c3b4ea'] };
})();
function initChrome() {
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest ? e.target.closest('.btn,.nav,.chip,.pill') : null;
    if (!b || reduce || b.disabled) return;
    const r = b.getBoundingClientRect(), dot = h('span', { class: 'rip' });
    dot.style.left = (e.clientX - r.left) + 'px';
    dot.style.top = (e.clientY - r.top) + 'px';
    b.append(dot);
    setTimeout(() => dot.remove(), 620);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  const reveal = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); } }), { threshold: .08 });
  $$('.rise').forEach(el => reveal.observe(el));
  // the section in view lights up in the top bar
  const links = $$('.tabs a');
  if (links.length) {
    const tabs = $('.tabs'), ink = $('.tabs .ink');
    let on = null;
    const set = a => {
      if (!a) return;
      on = a;
      links.forEach(l => l.classList.toggle('on', l === a));
      if (ink) { ink.style.width = a.offsetWidth + 'px'; ink.style.transform = 'translateX(' + a.offsetLeft + 'px)'; }
      if (tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: a.offsetLeft - 24, behavior: reduce ? 'auto' : 'smooth' });
    };
    const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) set(links.find(l => l.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
    $$('main section[id]').forEach(sec => spy.observe(sec));
    set(links[0]);
    addEventListener('resize', () => set(on));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => set(on));
  }
}
// Re-draw without losing the field being typed in or any half-written additions.
function keepFocus(draw) {
  const act = document.activeElement, actId = act && act.id;
  const sel = act && typeof act.selectionStart === 'number' ? [act.selectionStart, act.selectionEnd] : null;
  const drafts = Object.fromEntries($$('.draft').map(i => [i.id, i.value]));
  draw();
  for (const id in drafts) { const el = document.getElementById(id); if (el && el.value !== drafts[id]) el.value = drafts[id]; }
  const again = actId && document.getElementById(actId);
  if (again && again !== document.activeElement) {
    again.focus({ preventScroll: true });
    if (sel && again.setSelectionRange) { try { again.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text field */ } }
  }
}

/* ---------- saving ----------
   D holds one small document per item. Each is stored on its own in the viewer's private collection.
   The page works from the first moment: edits made before the saved data arrives are kept and merged with it. */
const D = {};
const Store = (() => {
  let app = 'app', onArrive = () => {};
  let mode = 'load';             // load: saved data not here yet | cloud | local: this browser is the store
  let col = null, saveErr = false, slow = false, connecting = false;
  const dirty = new Set(), busy = new Set();
  let touched = {};              // before arrival only: id -> '*' (whole document) or { field: 'set' | amount added }
  const LS = () => app + '.v1', PEND = () => app + '.pending';
  const docOf = id => { const d = D[id]; return d && typeof d === 'object' && Object.keys(d).length ? d : null; };
  const clone = d => JSON.parse(JSON.stringify(d));

  function mark(id, field, added) {
    if (mode !== 'load') return;
    if (field == null) { touched[id] = '*'; return; }
    if (touched[id] === '*') return;
    const t = touched[id] || (touched[id] = {});
    t[field] = added == null ? 'set' : (typeof t[field] === 'number' ? t[field] : 0) + added;
  }
  function save(id) {
    if (mode === 'local') later('ls', saveLocal, 250);
    else if (mode === 'cloud') { dirty.add(id); pump(id); }
    else later('stash', stash, 250);                        // held in this browser until the store answers
  }
  function put(id, doc) { D[id] = doc; mark(id); save(id); }
  function del(id) { delete D[id]; mark(id); save(id); }
  function patch(id, fields) {                              // set some fields; null or '' removes one
    const d = D[id] || (D[id] = {});
    for (const k in fields) { if (fields[k] == null || fields[k] === '') delete d[k]; else d[k] = fields[k]; mark(id, k); }
    if (!Object.keys(d).length) delete D[id];
    save(id);
  }
  function add(id, field, n) {                              // a counter: saved data that arrives later is added to, not replaced
    const d = D[id] || (D[id] = {});
    d[field] = Math.max(0, (+d[field] || 0) + n);
    if (!d[field]) delete d[field];
    if (!Object.keys(d).length) delete D[id];
    mark(id, field, n); save(id);
  }
  function stash() {
    if (mode !== 'load') return;
    const docs = {};
    for (const id in touched) docs[id] = D[id] || null;
    try { localStorage.setItem(PEND(), JSON.stringify({ docs, touched })); } catch (e) { /* storage may be unavailable */ }
  }
  function unstash() {
    try {
      const raw = JSON.parse(localStorage.getItem(PEND()) || 'null');
      if (!raw || typeof raw !== 'object') return;
      for (const id in raw.touched || {}) { touched[id] = raw.touched[id]; if (raw.docs && raw.docs[id]) D[id] = raw.docs[id]; }
    } catch (e) { /* nothing held */ }
  }
  function clearStash() { try { localStorage.removeItem(PEND()); } catch (e) { /* nothing to clear */ } }
  function readLocal() { try { return JSON.parse(localStorage.getItem(LS()) || '{}') || {}; } catch (e) { return {}; } }
  function saveLocal() {
    const out = {};
    for (const id in D) { const d = docOf(id); if (d) out[id] = d; }
    try { localStorage.setItem(LS(), JSON.stringify(out)); clearStash(); } catch (e) { /* storage may be unavailable */ }
  }
  async function pump(id) {                                 // one write at a time per document
    if (busy.has(id)) return;
    busy.add(id); syncUI();
    while (dirty.has(id) && mode === 'cloud') {
      dirty.delete(id);
      try { await writeDoc(id, docOf(id), false); saveErr = false; }
      catch (e) { saveFailed(e, id); break; }
    }
    busy.delete(id); syncUI();
    if (mode === 'cloud' && !busy.size && !dirty.size && !saveErr) clearStash();
  }
  async function writeDoc(id, d, again) {
    const ref = col.doc(id);
    try { if (d) await ref.set(clone(d)); else await ref.delete(); }
    catch (e) {
      const fixed = ['invalid_argument', 'transform_error', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'resource_exhausted'];
      if (!again && !fixed.includes(e && e.code)) { await new Promise(r => setTimeout(r, 500 + Math.random() * 1000)); return writeDoc(id, d, true); }
      throw e;
    }
  }
  function saveFailed(e, id) {
    const c = e && e.code;
    if (c === 'invalid_argument' || c === 'transform_error') {     // this view may not write to the account: keep working in this browser
      mode = 'load';
      touched[id] = '*';
      for (const x of dirty) touched[x] = '*';
      dirty.clear();
      arrive(readLocal(), 'local');
      toast('This view cannot save to your Claude account. Changes are kept in this browser instead.');
    }
    else if (c === 'quota_exceeded') { saveErr = true; toast('Storage is full. Remove a few entries, then edit again.'); }
    else { saveErr = true; toast('Your last change was not saved. Edit it again to retry.'); }
  }
  function syncUI() {
    let st, text;
    if (mode === 'load') { st = 'load'; text = slow ? 'Not connected yet' : 'Connecting'; }
    else if (mode === 'local') { st = 'saved'; text = 'Saved in this browser'; }
    else if (busy.size || dirty.size) { st = 'saving'; text = 'Saving'; }
    else if (saveErr) { st = 'err'; text = 'Not saved'; }
    else { st = 'saved'; text = 'Saved'; }
    const el = $('#sync');
    if (!el) return;
    el.dataset.s = st;
    el.lastElementChild.textContent = text;
  }
  function connect() {
    const c = window.claude;
    if (!c || typeof c.use !== 'function') { arrive(readLocal(), 'local'); return; }
    if (connecting) return;
    connecting = true; slow = false; syncUI();
    const timer = setTimeout(() => {
      if (mode !== 'load') return;
      slow = true; syncUI();
      toast('Your saved data has not loaded yet. Keep going: changes are held in this browser and saved once it connects.');
    }, 10000);
    Promise.all([c.use('db'), c.use('user')])
      .then(async ([db, user]) => ({ db, id: user ? await user.id() : null }))
      .catch(() => ({}))
      .then(({ db, id }) => {
        try { col = db && id ? db.collection('data/users/' + id) : null; } catch (e) { col = null; }
        if (!col) { clearTimeout(timer); connecting = false; arrive(readLocal(), 'local'); return; }
        let settled = false, stop = null;
        const end = () => { settled = true; connecting = false; clearTimeout(timer); if (stop) stop(); else setTimeout(() => stop && stop(), 0); };
        stop = col.onSnapshot(snap => {
          if (settled || snap.metadata.fromCache) return;        // only the store's own answer counts as what is saved
          end();
          const docs = {};
          for (const d of snap.docs) docs[d.id] = d.data();
          arrive(docs, 'cloud');
        }, () => {
          if (settled) return;
          end();
          slow = true; syncUI();
          toast('Your saved data could not be reached. Changes are held in this browser for now.', connect, 'Try again');
        });
      });
  }
  // Saved data has arrived: keep what the person did while waiting, take everything else from the store.
  function arrive(docs, newMode) {
    const mine = Object.keys(touched), local = {};
    for (const id of mine) local[id] = D[id];
    for (const id in D) delete D[id];
    let stored = 0;
    for (const id in docs) if (docs[id] && typeof docs[id] === 'object' && !Array.isArray(docs[id])) { D[id] = clone(docs[id]); stored++; }
    for (const id of mine) {
      const t = touched[id];
      if (t === '*') { if (local[id] === undefined) delete D[id]; else D[id] = local[id]; continue; }
      const d = D[id] || (D[id] = {});
      for (const f in t) {
        if (typeof t[f] === 'number') d[f] = Math.max(0, (+d[f] || 0) + t[f]);
        else if (local[id] && local[id][f] != null) d[f] = local[id][f];
        else delete d[f];
        if (d[f] === 0) delete d[f];
      }
      if (!Object.keys(d).length) delete D[id];
    }
    touched = {};
    mode = newMode;
    onArrive(stored > 0 || mine.length > 0);
    syncUI();
    if (mine.length) mine.forEach(id => save(id)); else clearStash();
  }
  function init(o) {
    app = o.app; onArrive = o.onArrive;
    unstash();
  }
  return { init, connect, put, del, patch, add, mode: () => mode, syncUI };
})();

/* ---------- starting up ----------
   A new version reloads the page: half-typed additions are handed across and put back. */
function boot(start) {
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ drafts: Object.fromEntries($$('.draft').filter(i => i.value).map(i => [i.id, i.value])) }));
  let started = false;
  const begin = data => {
    if (started) return;
    started = true;
    start();
    const drafts = (data && typeof data === 'object' && data.drafts) || {};
    for (const id in drafts) { const el = document.getElementById(id); if (el && el.classList.contains('draft')) el.value = drafts[id]; }
  };
  if (hot && hot.ready) {
    try { hot.ready(begin); } catch (e) { /* start without restored state */ }
    setTimeout(() => begin({}), 1500);         // never wait on the host to start the page
  } else begin((hot && hot.data) || {});
}
