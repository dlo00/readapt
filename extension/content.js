// ReAdapt overlay
(() => {
if (window.__readapt) { window.__readapt.destroy(); return; }

// find article
const root = document.querySelector('#mw-content-text .mw-parser-output') || document.querySelector('article') || document.querySelector('main') || document.body;
const BAD = 'table,.infobox,.navbox,.reflist,.references,figure,.thumb,.hatnote,.mw-references-wrap,nav,aside,footer,.sidebar,.toc,#toc';
const paras = [...root.querySelectorAll('p')].filter(p => !p.closest(BAD) && p.innerText.trim().split(/\s+/).length >= 25);

// text analysis
const STOP = new Set("a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not now of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours one two may might must many much like even new well way said says first also however".split(' '));
const toks = t => (t.toLowerCase().match(/[a-z][a-z'’-]+/g) || []).filter(w => !STOP.has(w) && w.length > 2);
const clean = t => t.replace(/\[(\d+|[a-z]|citation needed|note \d+)\]/gi, '').replace(/\s+/g, ' ').trim();

function textMap(p) {
  const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('sup.reference,sup,style,script') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  let t = '', m = [];
  while (w.nextNode()) { m.push([w.currentNode, t.length]); t += w.currentNode.data; }
  return { t, m };
}
function rangeAt(m, s, e) {
  const pos = i => { let k = m.length - 1; while (k > 0 && m[k][1] > i) k--; return [m[k][0], Math.min(Math.max(0, i - m[k][1]), m[k][0].data.length)]; };
  const r = document.createRange(); r.setStart(...pos(s)); r.setEnd(...pos(e)); return r;
}

// sections from headings in document order
let secName = 'Introduction';
const secOf = new Map();
root.querySelectorAll('h2,h3,p').forEach(el => {
  if (/^H[23]$/.test(el.tagName)) secName = ((el.querySelector('.mw-headline') || el).textContent || '').replace(/\[edit\]/gi, '').trim() || secName;
  else secOf.set(el, secName);
});

const freq = {};
const maps = paras.map(p => { const tm = textMap(p); toks(tm.t).forEach(w => freq[w] = (freq[w] || 0) + 1); return tm; });
const fmax = Math.max(1, ...Object.values(freq));
const P = paras.map((p, i) => {
  const { t, m } = maps[i];
  const sents = [];
  const re = /[^.!?]+(?:[.!?]+["”’)\]]*|$)/g; let x;
  while ((x = re.exec(t)) && x[0]) {
    let s = x.index, e = x.index + x[0].length;
    while (s < e && /\s/.test(t[s])) s++; while (e > s && /\s/.test(t[e - 1])) e--;
    if (e - s > 2) sents.push([s, e]);
    if (re.lastIndex === x.index) re.lastIndex++;
  }
  const sc = sents.map(([s, e], j) => { const w = toks(t.slice(s, e)); return { j, v: w.reduce((a, q) => a + freq[q] / fmax, 0) / Math.sqrt(Math.max(4, w.length)) + (j === 0 ? .15 : 0) }; });
  const n = sents.length > 5 ? 2 : 1;
  const top = new Set(sc.sort((a, b) => b.v - a.v).slice(0, n).map(o => o.j));
  const key = [], rest = [];
  sents.forEach(([s, e], j) => (top.has(j) ? key : rest).push(rangeAt(m, s, e)));
  const words = clean(t).split(/\s+/).length;
  const cw = clean(t), aw = cw.replace(/[^a-z]/gi, '').length / Math.max(1, words), sl = words / Math.max(1, sents.length);
  const diff = Math.min(1.35, Math.max(.85, .8 + (aw - 4.5) * .15 + (sl - 15) * .01));
  return { el: p, sec: secOf.get(p) || 'Introduction', key, rest, words, diff, dwell: 0, seen: false };
});
const SECS = [...new Set(P.map(p => p.sec))];

// highlights over the text, doesn't change the DOM and is not blocked by strict page policies
let sheet = null, pageStyle = null;
try { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; } catch (e) { pageStyle = document.createElement('style'); document.head.append(pageStyle); }
const hasHL = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';
if (hasHL) {
  CSS.highlights.set('readapt-key', new Highlight(...P.flatMap(p => p.key)));
  CSS.highlights.set('readapt-rest', new Highlight(...P.flatMap(p => p.rest)));
}
let lastStyle = '';
function paint(eff) {
  const a = (eff * .62).toFixed(2), dim = eff > .05 ? `::highlight(readapt-rest){color:rgba(32,33,36,${(1 - eff * .5).toFixed(2)})}` : '';
  const css = `::highlight(readapt-key){background-color:rgba(255,214,10,${a})}${dim}.readapt-flash{animation:readaptFlash 1.8s}@keyframes readaptFlash{0%,40%{background:rgba(255,214,10,.45)}100%{background:transparent}}`;
  if (css !== lastStyle) { if (sheet) sheet.replaceSync(css); else pageStyle.textContent = css; lastStyle = css; }
}

// overlay UI in a shadow root
const host = document.createElement('div');
host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483646';
document.documentElement.append(host);
const sh = host.attachShadow({ mode: 'open' });
sh.innerHTML = `<style>
*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
button,select{font:600 13px/1 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;cursor:pointer}
button:focus-visible,select:focus-visible{outline:3px solid #2343b0;outline-offset:2px}
.bar{position:fixed;right:34px;bottom:16px;pointer-events:auto;background:#1b1d22;color:#f3f4f6;border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;box-shadow:0 10px 30px rgba(0,0,0,.3);width:470px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.brand{font-weight:800;font-size:15px;margin-right:auto}
.pill{display:flex;align-items:center;gap:8px;background:#2c2f36;border-radius:99px;padding:6px 10px;font-size:13px;font-weight:700;min-width:170px}
.pill.skim{background:#5a4a00}
.meter{flex:1;height:5px;border-radius:3px;background:#444;overflow:hidden;min-width:40px}.meter i{display:block;height:100%;width:0;background:#ffd60a;transition:width .25s}
.seg{display:flex;border:1px solid #444;border-radius:9px;overflow:hidden}
.seg button{background:none;border:0;color:#f3f4f6;padding:0 10px;min-height:32px}
.seg button[aria-pressed=true]{background:#f3f4f6;color:#1b1d22}
.lab{font-size:12px;color:#aab0bb}
select{background:#2c2f36;color:#f3f4f6;border:1px solid #444;border-radius:8px;min-height:32px;padding:0 6px;max-width:150px}
.btn{background:#2c2f36;color:#f3f4f6;border:1px solid #444;border-radius:9px;padding:0 10px;min-height:32px}
.btn.on{background:#ffd60a;color:#1b1d22;border-color:#ffd60a}
.x{background:none;border:0;color:#aab0bb;font-size:18px;min-height:32px;padding:0 4px}
.trail{position:fixed;right:6px;top:70px;bottom:16px;width:14px;border-radius:7px;background:#e3e5e8;overflow:hidden;pointer-events:auto;cursor:pointer;box-shadow:0 0 0 1px rgba(0,0,0,.08)}
.trail i{position:absolute;left:0;right:0;background:#e3e5e8;border-bottom:1px solid #fff}
.trail i.read{background:#2343b0}.trail i.part{background:#8b7d3a}.trail i.skim{background:#f2b705}
.view{position:absolute;left:-1px;right:-1px;border:2px solid #1b1d22;border-radius:6px;pointer-events:none}
.panel{position:fixed;right:34px;top:70px;bottom:156px;width:380px;pointer-events:auto;background:#fff;color:#1b1d22;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden}
.panel.on{display:flex}
.ph{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #e3e5e8;font-weight:800;font-size:16px}
.pb{overflow:auto;padding:6px 16px 16px;font-size:14px;line-height:1.45}
.pb h4{margin:14px 0 6px;font-size:14px}
.kp{display:flex;gap:8px;align-items:flex-start;padding:6px 8px;margin:0 -8px;border-radius:8px;cursor:pointer;background:none;border:0;text-align:left;font:400 14px/1.45 system-ui,sans-serif;color:#1b1d22;width:calc(100% + 16px)}
.kp:hover{background:#f3f4f6}
.dot{flex:none;width:10px;height:10px;border-radius:50%;margin-top:5px;background:#d5d7dc}.dot.read{background:#2343b0}.dot.part{background:#8b7d3a}.dot.skim{background:#f2b705}
.ol{display:flex;align-items:center;gap:10px;width:100%;padding:8px;margin:0 -8px;border:0;background:none;border-radius:8px;font:600 14px/1.3 system-ui,sans-serif;color:#1b1d22;text-align:left;cursor:pointer}
.ol:hover{background:#f3f4f6}.ol span{flex:1}
.mini{width:70px;height:6px;border-radius:3px;background:#e3e5e8;overflow:hidden;display:flex}.mini b{display:block;height:100%}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}.stats div{background:#f3f4f6;border-radius:10px;padding:8px 10px;color:#555;font-size:12px}.stats b{display:block;font-size:22px;color:#1b1d22}
.rev{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid #e3e5e8}
.rev button,.copy{background:#fff;border:1px solid #cfd2d8;border-radius:8px;min-height:30px;padding:0 10px;color:#1b1d22}
.note{color:#666;font-size:12px}
.toast{position:fixed;right:34px;bottom:156px;transform:translateY(16px);width:470px;background:#2343b0;color:#fff;border-radius:14px;padding:14px 16px;font-size:15px;line-height:1.4;box-shadow:0 10px 30px rgba(0,0,0,.3);opacity:0;pointer-events:none;transition:opacity .25s,transform .25s}
.toast.on{opacity:1;transform:none;pointer-events:auto}
.toast .row{margin-top:10px}.toast button{background:none;color:#fff;border:1px solid #fff;border-radius:9px;min-height:34px;padding:0 12px}.toast button:first-child{background:#fff;color:#2343b0}
textarea{width:100%;height:120px;font:11px monospace;margin-top:8px}
</style>
<div class="trail" title="ReAdapt reading trail: click to jump"><div class="view"></div></div>
<div class="panel" role="dialog" aria-label="ReAdapt panel"><div class="ph"><span id="pt"></span><button class="x" id="pc" aria-label="Close panel">✕</button></div><div class="pb" id="pbody"></div></div>
<div class="toast" role="status" aria-live="polite"></div>
<div class="bar">
  <div class="row"><span class="brand">ReAdapt</span><span class="pill" id="pill" role="status"><span id="ml">Reading closely</span><span class="meter"><i id="mt"></i></span></span><button class="x" id="close" aria-label="Turn off ReAdapt">✕</button></div>
  <div class="row"><span class="lab">Adapt</span><div class="seg" id="ov"><button data-o="auto" aria-pressed="true">Auto</button><button data-o="skim" aria-pressed="false">Skim</button><button data-o="close" aria-pressed="false">Close</button></div>
    <button class="btn" data-p="key">Key points</button><button class="btn" data-p="outline">Outline</button></div>
  <div class="row"><span class="lab">Goal</span><select id="goal" aria-label="Reading goal"><option value="">Not set</option><option value="find">Find something specific</option><option value="study">Study it closely</option><option value="gist">Get the gist</option><option value="browse">Just browsing</option></select>
    <span class="lab">Speed</span><select id="wpm" aria-label="Your reading speed"><option value="180">Slow reader</option><option value="230" selected>Average</option><option value="300">Fast reader</option><option value="400">Very fast</option></select>
    <button class="btn" id="fin">Finish</button></div>
</div>`;
const $ = s => sh.querySelector(s);

// state
const GOALS = { find: { zoomAt: .55, nudge: false, label: 'Find something specific' }, study: { zoomAt: null, nudge: true, label: 'Study it closely' }, gist: { zoomAt: .55, nudge: false, label: 'Get the gist' }, browse: { zoomAt: .85, nudge: false, label: 'Just browsing' } };
let base = 230, over = 'auto', k = 0, live = 0, mode = 'close', goal = '', panel = '', skimFor = 0, lastToast = -1e9, toastT = 0, t0 = Date.now(), lastInput = Date.now();
try { const s = JSON.parse(localStorage.getItem('readapt') || '{}'); if (s.wpm) base = +s.wpm; if (s.goal) goal = s.goal; } catch (e) {}
$('#wpm').value = String(base); $('#goal').value = goal;
const save = () => { try { localStorage.setItem('readapt', JSON.stringify({ wpm: base, goal })); } catch (e) {} };
const log = []; const L = (type, val) => log.push({ t: +((Date.now() - t0) / 1000).toFixed(1), type, val });
const inZone = new Set(), samples = [], nudged = new Set();

const ratio = p => p.dwell / (p.words / base * 60 * p.diff);
const status = p => !p.seen && p.dwell < .3 ? '' : ratio(p) >= .75 ? 'read' : ratio(p) >= .4 ? 'part' : 'skim';

// tracking
const io = new IntersectionObserver(es => es.forEach(e => { const i = P.findIndex(p => p.el === e.target); if (i < 0) return; if (e.isIntersecting) { inZone.add(i); P[i].seen = true; } else inZone.delete(i); }), { rootMargin: '-30% 0px -35% 0px' });
P.forEach(p => io.observe(p.el));
const onInput = () => lastInput = Date.now();
['scroll', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, onInput, { passive: true }));

// trail
const trail = $('.trail'), view = $('.view'); let segs = [], tTop = 0, tH = 1;
function layout() {
  if (!P.length) return;
  tTop = P[0].el.getBoundingClientRect().top + scrollY;
  const last = P[P.length - 1].el.getBoundingClientRect();
  tH = Math.max(1, last.bottom + scrollY - tTop);
  trail.querySelectorAll('i').forEach(x => x.remove());
  segs = P.map(p => { const r = p.el.getBoundingClientRect(), s = document.createElement('i'); s.style.top = ((r.top + scrollY - tTop) / tH * 100) + '%'; s.style.height = Math.max(.4, r.height / tH * 100) + '%'; trail.insertBefore(s, view); return s; });
  paintView();
}
function paintView() { const a = (scrollY - tTop) / tH, b = (scrollY + innerHeight - tTop) / tH; view.style.display = b <= 0 || a >= 1 ? 'none' : 'block'; view.style.top = Math.max(0, a) * 100 + '%'; view.style.height = Math.max(.02, Math.min(1, b) - Math.max(0, a)) * 100 + '%'; }
trail.addEventListener('click', e => { const r = trail.getBoundingClientRect(); scrollTo({ top: tTop + (e.clientY - r.top) / r.height * tH - innerHeight * .4, behavior: 'smooth' }); });
const ro = new ResizeObserver(() => layout()); ro.observe(root);
addEventListener('scroll', paintView, { passive: true });

// panel: key points / outline
const keyText = p => clean(p.key.map(r => r.toString()).join(' '));
function jump(i) { const el = P[i].el; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('readapt-flash'); void el.offsetWidth; el.classList.add('readapt-flash'); L('jump', i); }
function openPanel(which, src) {
  panel = which; sh.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === which));
  $('.panel').style.bottom = ($('.bar').offsetHeight + 28) + 'px'; $('.panel').classList.toggle('on', !!which); if (which) { renderPanel(); L('panel', which + (src ? ' (' + src + ')' : '')); }
}
function renderPanel() {
  const body = $('#pbody'); body.textContent = '';
  const add = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  if (panel === 'key') {
    $('#pt').textContent = 'Key points';
    SECS.forEach(sn => { const ids = P.map((p, i) => p.sec === sn ? i : -1).filter(i => i >= 0); const items = ids.filter(i => keyText(P[i]));
      if (!items.length) return; body.append(add('h4', '', sn));
      items.forEach(i => { const b = add('button', 'kp'); b.dataset.i = i; const d = add('span', 'dot ' + status(P[i])); b.append(d, add('span', '', keyText(P[i]))); body.append(b); }); });
  } else if (panel === 'outline') {
    $('#pt').textContent = 'Outline';
    SECS.forEach(sn => { const ids = P.map((p, i) => p.sec === sn ? i : -1).filter(i => i >= 0); const b = add('button', 'ol'); b.dataset.i = ids[0];
      const mini = add('span', 'mini'); const c = x => ids.filter(i => status(P[i]) === x).length;
      [['read', '#2343b0'], ['part', '#8b7d3a'], ['skim', '#f2b705']].forEach(([x, col]) => { const s = add('b'); s.style.width = (c(x) / ids.length * 100) + '%'; s.style.background = col; mini.append(s); });
      b.append(add('span', '', sn), mini); body.append(b); });
  } else if (panel === 'recap') {
    $('#pt').textContent = 'Your reading trail';
    const st = P.map(status), c = x => st.filter(s => s === x).length;
    const stats = add('div', 'stats'); [['read', c('read') + c('part'), 'paragraphs read'], ['', c('skim'), 'skimmed'], ['', c(''), 'not seen']].forEach(([, n, l]) => { const d = add('div'); d.append(add('b', '', n), l); stats.append(d); });
    body.append(stats);
    const bad = SECS.map(sn => ({ sn, ids: P.map((p, i) => p.sec === sn && (st[i] === 'skim' || st[i] === '') ? i : -1).filter(i => i >= 0) })).filter(s => s.ids.length);
    body.append(add('p', '', bad.length ? 'You moved quickly through these sections. Want to revisit them?' : 'You read every section closely.'));
    bad.forEach(s => { const r = add('div', 'rev'); const b = add('button', '', 'Revisit'); b.dataset.i = s.ids[0]; r.append(add('span', '', s.sn), b); body.append(r); });
    if (goal) body.append(add('p', 'note', 'Your goal: ' + GOALS[goal].label + '.' + (goal === 'study' && bad.length ? ' Some sections were skimmed, which may not match it.' : '')));
    body.append(add('p', 'note', `About ${Math.max(1, Math.round((Date.now() - t0) / 60000))} min. Reading speed setting: ${base} wpm.`));
    const cp = add('button', 'copy', 'Copy session log'); body.append(cp); const ta = add('textarea'); ta.style.display = 'none'; ta.readOnly = true; body.append(ta);
    cp.onclick = async () => { const t = JSON.stringify({ url: location.href, goal, wpm: base, paragraphs: P.map((p, i) => ({ n: i + 1, section: p.sec, words: p.words, dwellSec: +p.dwell.toFixed(1), ratio: +ratio(p).toFixed(2), status: status(p) || 'unseen' })), events: log }, null, 1); ta.value = t; ta.style.display = 'block'; try { await navigator.clipboard.writeText(t); cp.textContent = 'Copied'; } catch (e) { ta.select(); cp.textContent = 'Select and copy below'; } };
  }
}
$('#pbody').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) jump(+b.dataset.i); });
$('#pc').onclick = () => openPanel('');
sh.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openPanel(panel === b.dataset.p ? '' : b.dataset.p, 'user'));
$('#fin').onclick = () => openPanel('recap', 'finish');
sh.querySelectorAll('#ov button').forEach(b => b.onclick = () => { over = b.dataset.o; sh.querySelectorAll('#ov button').forEach(x => x.setAttribute('aria-pressed', x === b)); L('override', over); });
$('#goal').onchange = e => { goal = e.target.value; save(); L('goal', goal); };
$('#wpm').onchange = e => { base = +e.target.value; save(); L('wpm', base); };
$('#close').onclick = () => destroy();

const toastEl = $('.toast');
function toast(msg, acts) {
  toastEl.textContent = ''; const m = document.createElement('div'); m.textContent = msg; const r = document.createElement('div'); r.className = 'row';
  acts.forEach(([l, f]) => { const b = document.createElement('button'); b.textContent = l; b.onclick = () => { toastEl.classList.remove('on'); f && f(); }; r.append(b); });
  toastEl.style.bottom = ($('.bar').offsetHeight + 28) + 'px'; toastEl.append(m, r); toastEl.classList.add('on'); lastToast = Date.now(); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 12000);
}

// main loop
let last = performance.now();
const timer = setInterval(() => {
  const now = performance.now(), dt = (now - last) / 1000; last = now;
  const active = !document.hidden && Date.now() - lastInput < 15000;
  if (active && inZone.size) inZone.forEach(i => P[i].dwell += dt / inZone.size);
  samples.push([now, scrollY]); while (samples.length && now - samples[0][0] > 5000) samples.shift();
  const span = (now - samples[0][0]) / 1000, dist = Math.abs(scrollY - samples[0][1]);
  const wpp = P.reduce((a, p) => a + p.words, 0) / tH;
  live = span > .5 ? dist / span * wpp * 60 : 0;
  const raw = active ? Math.min(1, Math.max(0, (live / base - 1.4) / 2)) : 0;
  k += (raw - k) * .12;
  const eff = over === 'skim' ? 1 : over === 'close' ? 0 : k;
  paint(eff);
  const nm = eff > .5 ? 'skim' : eff < .3 ? 'close' : mode; if (nm !== mode) { mode = nm; L('mode', mode); }
  $('#ml').textContent = (mode === 'skim' ? 'Skimming' : 'Reading closely') + (over !== 'auto' ? ' (manual)' : '');
  $('#pill').classList.toggle('skim', mode === 'skim'); $('#mt').style.width = eff * 100 + '%';
  segs.forEach((s, i) => s.className = status(P[i]));
  const free = !toastEl.classList.contains('on') && Date.now() - lastToast > 40000;
  const thr = goal ? GOALS[goal].zoomAt : .8;
  skimFor = (over === 'auto' && panel !== 'key' && thr !== null && eff > thr) ? skimFor + dt : 0;
  if (skimFor > 3 && free) { skimFor = 0; L('suggest', 'key points'); toast("Looks like you're skimming. Open the key points?", [['Open key points', () => openPanel('key', 'suggestion')], ['Not now', () => L('suggest', 'declined')]]); }
  if (goal && GOALS[goal].nudge && free) SECS.forEach(sn => {
    if (nudged.has(sn) || toastEl.classList.contains('on')) return;
    const ids = P.map((p, i) => p.sec === sn ? i : -1).filter(i => i >= 0);
    if (ids.every(i => P[i].seen && !inZone.has(i)) && P[ids[ids.length - 1]].el.getBoundingClientRect().bottom < innerHeight * .25) {
      nudged.add(sn);
      if (ids.filter(i => status(P[i]) === 'skim').length * 2 > ids.length) { L('nudge', sn); toast(`You said you're studying, but you skimmed "${sn}".`, [['Go back', () => { jump(ids[0]); L('nudge', 'went back'); }], ['Later', () => L('nudge', 'later')]]); }
    }
  });
  if (panel && panel !== 'recap' && Math.round(now / 250) % 8 === 0) { const pb = $('#pbody'), y = pb.scrollTop; renderPanel(); pb.scrollTop = y; }
}, 250);

function destroy() {
  clearInterval(timer); io.disconnect(); ro.disconnect(); removeEventListener('scroll', paintView);
  ['scroll', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(ev => removeEventListener(ev, onInput));
  if (hasHL) { CSS.highlights.delete('readapt-key'); CSS.highlights.delete('readapt-rest'); }
  if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter(x => x !== sheet); if (pageStyle) pageStyle.remove(); host.remove(); delete window.__readapt;
}
window.__readapt = { destroy };
layout();
if (!P.length) toast('ReAdapt could not find article text on this page. Try a Wikipedia or news article.', [['OK', () => destroy()]]);
else if (!hasHL) toast('This browser does not support text highlights. Please use a recent version of Chrome.', [['OK', null]]);
})();
