const $ = s => document.querySelector(s);
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const root = document.documentElement;

// Old links into the kernel page used to live here.
function legacyLinks() {
  if (['#simulator', '#features', '#usage', '#install'].includes(location.hash)) location.replace('kernel.html' + location.hash);
}
legacyLinks();
addEventListener('hashchange', legacyLinks);

/* ---------- Themes ---------- */
const themes = [
  // id, name, background, text, accent
  ['obsidian', 'Obsidian', '#0b0c0e', '#e6e8ec', '#d9485f'],
  ['dusk', 'Dusk', '#0f0a0c', '#f1e8ec', '#e11d48'],
  ['paper', 'Paper', '#f4f2ee', '#1b1d21', '#b91c1c'],
  ['nord', 'Nord', '#13171e', '#e2e8f0', '#88c0d0'],
  ['github-dark', 'GitHub Dark', '#0d1117', '#e6edf3', '#58a6ff'],
  ['catppuccin', 'Catppuccin Mocha', '#1e1e2e', '#cdd6f4', '#cba6f7'],
  ['tokyo-night', 'Tokyo Night', '#1a1b26', '#c0caf5', '#7aa2f7']
];
const walls = {};
function setTheme(id, save = true) {
  root.dataset.theme = id;
  if (save) try { localStorage.setItem('hemos-theme', id); } catch {}
  if (!walls[id]) {
    walls[id] = make('img', { src: `assets/wallpapers/${id}.webp`, alt: '' });
    $('.walls').append(walls[id]);
    walls[id].decode().catch(() => {}).then(paintWall);
  } else paintWall();
  $('#tname').textContent = id;
  document.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pick === id));
}
function paintWall() {
  const now = walls[root.dataset.theme];
  if (now.complete) Object.values(walls).forEach(w => w.classList.toggle('on', w === now));
}
function nextTheme() {
  const i = themes.findIndex(t => t[0] === root.dataset.theme);
  setTheme(themes[(i + 1) % themes.length][0]);
}
const picker = ([id, name]) => {
  const b = make('button', { type: 'button', textContent: name, onclick: () => setTheme(id) });
  b.dataset.pick = id;
  b.setAttribute('aria-pressed', id === root.dataset.theme);
  return b;
};
for (const t of themes) {
  const b = picker(t);
  b.replaceChildren(make('img', { src: `assets/wallpapers/${t[0]}.webp`, alt: '', loading: 'lazy' }), make('span', { textContent: t[1] }));
  b.style.cssText = `--c:${t[2]};--t:${t[3]};--a:${t[4]}`;
  $('#strips').append(b);
}

/* ---------- Desktop: a port of the compositor's split-tree tiling ---------- */
const desk = $('#desk'), GAP = 8;
const trees = Array(5).fill(null);
let wins = [], space = 0, focused = null, pointer = null;
const here = () => wins.filter(w => w.space === space);

function attach(w) {
  const leaf = w.leaf = { win: w };
  let target = trees[w.space];
  if (!target) { trees[w.space] = leaf; return; }
  while (!target.win) target = target.kids[0];
  const tiled = wins.filter(o => o !== w && o.leaf && o.space === w.space);
  const over = pointer && w.space === space && tiled.find(({ box: b }) => b && pointer.x >= b.x && pointer.x < b.x + b.w && pointer.y >= b.y && pointer.y < b.y + b.h);
  if (over) target = over.leaf;
  else if (focused?.leaf && focused !== w && focused.space === w.space) target = focused.leaf;
  const up = target.up, b = target.win.box;
  // Narrow screens stack first. Everything else follows the compositor.
  const vertical = up ? !up.vertical : desk.clientWidth < 600;
  const after = !over || (vertical ? pointer.y >= b.y + b.h / 2 : pointer.x >= b.x + b.w / 2);
  const branch = { up, vertical, kids: after ? [target, leaf] : [leaf, target] };
  if (up) up.kids[up.kids.indexOf(target)] = branch; else trees[w.space] = branch;
  target.up = leaf.up = branch;
}
function detach(w) {
  if (!w.leaf) return;
  const up = w.leaf.up;
  if (!up) trees[w.space] = null;
  else {
    const sibling = up.kids[up.kids[0] === w.leaf ? 1 : 0];
    sibling.up = up.up;
    if (up.up) up.up.kids[up.up.kids.indexOf(up)] = sibling; else trees[w.space] = sibling;
  }
  w.leaf = null;
}
function place(node, x, y, w, h) {
  if (!node) return;
  if (node.win) {
    node.win.box = { x, y, w, h };
    Object.assign(node.win.el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  } else if (node.vertical) {
    const half = (h - GAP) / 2;
    place(node.kids[0], x, y, w, half);
    place(node.kids[1], x, y + half + GAP, w, half);
  } else {
    const half = (w - GAP) / 2;
    place(node.kids[0], x, y, half, h);
    place(node.kids[1], x + half + GAP, y, half, h);
  }
}
const empty = make('div', { className: 'empty', hidden: true }, make('span', { textContent: 'Empty workspace. Enter opens a terminal.' }));
desk.append(empty);
function render() {
  trees.forEach(t => place(t, 0, 0, desk.clientWidth, desk.clientHeight));
  for (const w of wins) {
    w.el.hidden = w.space !== space;
    w.el.classList.toggle('on', w === focused);
  }
  empty.style.display = here().length ? 'none' : '';
  empty.hidden = here().length > 0;
  [...$('#spaces').children].forEach((b, i) => {
    b.setAttribute('aria-pressed', i === space);
    b.classList.toggle('used', wins.some(w => w.space === i));
  });
}
function focusWin(w) { focused = w; render(); }
function open(kind, at = space) {
  const app = apps[kind];
  if (app.float) {
    const old = wins.find(w => w.kind === kind && w.space === at);
    if (old) return kind === 'calc' ? focusWin(old) : close(old);
  } else if (wins.filter(w => w.leaf && w.space === at).length >= (desk.clientWidth < 600 ? 4 : 8)) return;
  const w = { kind, space: at };
  w.el = make('div', { className: `win ${app.cls}${app.float ? ' float' : ''}` });
  w.el.onpointerenter = e => { if (e.pointerType === 'mouse' && focused !== w && !focused?.modal) focusWin(w); };
  w.el.onpointerdown = () => { if (focused !== w) focusWin(w); };
  w.modal = kind === 'launcher' || kind === 'hub';
  app.build(w.el, w);
  wins.push(w);
  if (!app.float) attach(w);
  desk.append(w.el);
  if (at === space) focused = w;
  render();
  if (kind === 'launcher') w.el.querySelector('input').focus({ preventScroll: true });
}
function close(w = focused) {
  if (!w) return;
  const hadFocus = w.el.contains(document.activeElement);
  detach(w);
  w.el.remove();
  wins = wins.filter(o => o !== w);
  if (focused === w) focused = here().at(-1) || null;
  if (hadFocus) desk.focus({ preventScroll: true });
  render();
}
function goSpace(i, carry) {
  if (carry && focused && i !== space) {
    const w = focused;
    detach(w);
    w.space = i;
    if (!apps[w.kind].float) attach(w);
  }
  space = i;
  focused = here().at(-1) || null;
  render();
}
function focusToward(dx, dy) {
  if (!focused?.box) return;
  const mid = b => [b.x + b.w / 2, b.y + b.h / 2], [fx, fy] = mid(focused.box);
  const best = here().filter(w => w !== focused && w.leaf).map(w => {
    const [x, y] = mid(w.box), along = (x - fx) * dx + (y - fy) * dy, off = Math.abs((x - fx) * dy) + Math.abs((y - fy) * dx);
    return { w, along, score: along + off * 2 };
  }).filter(c => c.along > 1).sort((a, b) => a.score - b.score)[0];
  if (best) focusWin(best.w);
}

/* ---------- Apps ---------- */
const home = { Documents: ['Welcome-to-hemOS.md'], Images: ['hemOS-wallpaper.jpg'], Projects: [], Videos: ['hemOS-preview.mp4'], Work: [] };
function calculate(src) {
  const t = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').match(/\d*\.?\d+|\d+\.|[-+*/()]/g) || [];
  let i = 0;
  const atom = () => {
    if (t[i] === '-') { i++; return -atom(); }
    if (t[i] === '(') { i++; const v = sum(); if (t[i++] !== ')') throw 0; return v; }
    const v = parseFloat(t[i++]);
    if (Number.isNaN(v)) throw 0;
    return v;
  };
  const product = () => { let v = atom(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * atom() : v / atom(); return v; };
  const sum = () => { let v = product(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + product() : v - product(); return v; };
  const v = sum();
  if (i < t.length || !Number.isFinite(v)) throw 0;
  return String(+v.toPrecision(12));
}
const apps = {
  terminal: { cls: 'term', build(el, w) {
    const log = make('pre');
    const input = make('input', { autocomplete: 'off', spellcheck: false, autocapitalize: 'off' });
    input.setAttribute('aria-label', 'Terminal command');
    const prompt = () => [make('b', { textContent: 'hemOS' }), make('i', { textContent: ' ~ ' }), make('b', { textContent: '$ ' })];
    const run = line => {
      const [cmd, ...args] = line.trim().split(/\s+/);
      const arg = args.at(-1) || '';
      log.append(...prompt(), line + '\n');
      let out = '';
      if (cmd === 'ls') out = (home[arg] || Object.keys(home)).join('  ');
      else if (cmd === 'help') out = 'ls        list folders\ntheme     next theme, or name one\nfiles     open Files\ncalc      open Calculator\nclear     clear the screen\nexit      close this terminal';
      else if (cmd === 'theme' || (cmd === 'hemos' && args[0] === 'theme')) {
        if (!arg || arg === 'next' || arg === 'theme') nextTheme();
        else if (themes.some(t => t[0] === arg)) setTheme(arg);
        out = !arg || ['next', 'theme', root.dataset.theme].includes(arg) ? 'theme: ' + root.dataset.theme : 'Try: ' + themes.map(t => t[0]).join(', ');
      }
      else if (cmd === 'files' || cmd === 'calc') open(cmd);
      else if (cmd === 'clear') return log.replaceChildren();
      else if (cmd === 'exit') return close(w);
      else if (cmd === 'echo') out = args.join(' ');
      else if (cmd) out = cmd + ': not in this demo. Try help.';
      if (out) log.append(out + '\n');
      el.scrollTop = el.scrollHeight;
    };
    if (!wins.length) { run('ls'); run('help'); }
    const form = make('form', {}, make('span', {}, ...prompt().slice(0, 2), make('b', { textContent: '$' })), input);
    form.onsubmit = e => { e.preventDefault(); const v = input.value; input.value = ''; run(v); };
    el.onclick = () => { if (!getSelection().toString()) input.focus({ preventScroll: true }); };
    el.append(log, form);
  } },
  files: { cls: 'files', build(el) {
    const list = make('div', { className: 'list' });
    const btn = (text, fn) => make('button', { type: 'button', textContent: text, onclick: fn });
    const go = dir => {
      const crumb = make('div', { className: 'crumb' }, btn('/', () => go()), btn('home', () => go()), btn('hemos', () => go()));
      if (dir) crumb.append(btn(dir, () => go(dir)));
      const items = (dir ? home[dir] : Object.keys(home)).map(n => {
        const b = btn('', dir ? null : () => go(n));
        b.append(make('small', { textContent: dir ? 'File' : 'Folder' }), n);
        return b;
      });
      list.replaceChildren(crumb, ...(items.length ? items : [make('small', { textContent: 'This folder is empty.' })]));
    };
    el.append(make('nav', { ariaLabel: 'Folders' }, make('h4', { textContent: 'Files' }), btn('Home', () => go()), ...['Work', 'Projects', 'Documents', 'Images', 'Videos'].map(d => btn(d, () => go(d)))), list);
    go();
  } },
  calc: { cls: 'calc', float: true, build(el, w) {
    const out = make('output', { textContent: '0' }), pad = make('div');
    let fresh = true;
    w.press = k => {
      const now = out.textContent === 'Error' ? '0' : out.textContent;
      if (k === 'AC') out.textContent = '0';
      else if (k === '⌫') out.textContent = now.slice(0, -1) || '0';
      else if (k === '=') { try { out.textContent = calculate(now); } catch { out.textContent = 'Error'; } fresh = true; return; }
      else out.textContent = (now === '0' && k !== '.' && !'÷×−+'.includes(k)) || (fresh && /[\d(]/.test(k)) ? k : now + k;
      fresh = false;
      out.scrollLeft = out.scrollWidth;
    };
    for (const k of ['AC', '(', ')', '⌫', '7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'])
      pad.append(make('button', { type: 'button', textContent: k, className: k === '=' ? 'eq' : /[\d.]/.test(k) ? '' : 'op', onclick: () => w.press(k) }));
    el.append(make('h4', { textContent: 'Calculator' }), out, pad);
  } },
  hub: { cls: 'hub', float: true, build(el) {
    el.append(make('h4', { textContent: 'hemOS Control Center' }), make('p', { textContent: 'Desktop and developer theme' }), make('div', {}, ...themes.map(picker)));
  } },
  launcher: { cls: 'launch', float: true, build(el, w) {
    const all = [['Terminal', 'terminal', 'terminal'], ['Files', 'files', 'files'], ['Calculator', 'calculator', 'calc'], ['hemOS AI Hub', 'hub', 'hub'], ['Next Theme', 'theme', 'theme'],
      ['Browser', 'browser'], ['Neovim', 'neovim'], ['Text Editor', 'editor'], ['Images', 'images'], ['PDF Viewer', 'pdf'], ['Setup', 'setup'], ['Htop', 'htop'], ['mpv Media Player', 'video']];
    const input = make('input', { placeholder: 'Search applications...', autocomplete: 'off', spellcheck: false }), grid = make('div');
    input.setAttribute('aria-label', 'Search applications');
    const start = kind => {
      if (!kind) { input.value = ''; input.placeholder = 'That one needs the real hemOS'; draw(); return; }
      close(w);
      if (kind === 'theme') nextTheme(); else open(kind);
    };
    let hits = all;
    const draw = () => {
      hits = all.filter(a => a[0].toLowerCase().includes(input.value.trim().toLowerCase()));
      grid.replaceChildren(...hits.map(([name, icon, kind]) => make('button', { type: 'button', onclick: () => start(kind) }, make('img', { src: `assets/icons/${icon}.webp`, alt: '' }), name)));
    };
    input.oninput = draw;
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (hits[0]) start(hits[0][2]); } };
    draw();
    el.append(input, grid);
  } }
};

/* ---------- Controls ---------- */
const actions = {
  Enter: ['Terminal', () => open('terminal')], ' ': ['Launcher', () => open('launcher')], e: ['Files', () => open('files')],
  a: ['Hub', () => open('hub')], t: ['Theme', nextTheme], q: ['Close', () => close()]
};
for (const [key, [label, fn]] of Object.entries(actions))
  $('#acts').append(make('button', { type: 'button', onclick: fn }, make('kbd', { textContent: key === ' ' ? 'Space' : key.length > 1 ? key : key.toUpperCase() }), label));
for (let i = 0; i < 5; i++) {
  const b = make('button', { type: 'button', textContent: i + 1, onclick: () => goSpace(i) });
  b.setAttribute('aria-label', 'Workspace ' + (i + 1));
  $('#spaces').append(b);
}
$('#logo').onclick = () => open('launcher');
$('#tname').onclick = nextTheme;
const hero = $('.hero');
function fill(on) {
  hero.classList.toggle('max', on);
  if (on) desk.focus({ preventScroll: true }); else $('#max').focus({ preventScroll: true });
  $('#hint').textContent = on ? 'Esc returns to the page' : 'Click the desktop to use your keyboard';
}
$('#max').onclick = () => fill(true);
desk.onpointermove = e => { const r = desk.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top }; };
desk.onpointerleave = () => { pointer = null; };
desk.addEventListener('focusin', () => { if (!hero.classList.contains('max')) $('#hint').textContent = 'Keyboard is live. Esc leaves.'; });
desk.addEventListener('focusout', e => { if (!desk.contains(e.relatedTarget) && !hero.classList.contains('max')) $('#hint').textContent = 'Click the desktop to use your keyboard'; });
// Clicking a plain area or an app button hands the keyboard to the desktop.
desk.addEventListener('click', e => { if (!e.target.closest('input,.term')) desk.focus({ preventScroll: true }); });
addEventListener('keydown', e => {
  const inDesk = desk.contains(e.target), max = hero.classList.contains('max');
  if (!inDesk && !(max && e.target === document.body)) {
    if (max && e.key === 'Escape') fill(false);
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') {
    if (focused?.modal) close();
    else if (e.target.matches('input')) desk.focus({ preventScroll: true });
    else if (max) fill(false);
    else desk.blur();
    return;
  }
  if (e.target.matches('input') || (e.target.matches('button') && (e.key === 'Enter' || e.key === ' '))) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (focused?.press) {
    const map = { '*': '×', '/': '÷', '-': '−', Enter: '=', Backspace: '⌫' };
    const c = map[k] || k;
    if (/^[\d().+=×÷−⌫]$/.test(c)) { e.preventDefault(); return focused.press(c); }
  }
  const digit = /^Digit([1-5])$/.exec(e.code);
  const dir = { h: [-1, 0], j: [0, 1], k: [0, -1], l: [1, 0] }[k];
  if (digit) goSpace(digit[1] - 1, e.shiftKey);
  else if (dir) focusToward(...dir);
  else if (actions[k]) { if (!e.repeat) actions[k][1](); }
  else return;
  e.preventDefault();
});
function tick() {
  const d = new Date(), p = (o) => d.toLocaleDateString('en-GB', o);
  $('#clock').textContent = `${p({ weekday: 'short' })} ${p({ day: '2-digit' })} ${p({ month: 'short' })}  ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
tick();
setInterval(tick, 10000);

setTheme(root.dataset.theme, false);
open('terminal');
open('calc', 1);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
// Show the tiling once, unless the visitor has already started driving.
const opening = (kind, count, ms) => setTimeout(() => { if (space === 0 && here().length === count) open(kind); }, still ? 0 : ms);
opening('files', 1, 500);
opening('terminal', 2, 1100);
new ResizeObserver(render).observe(desk);

/* ---------- Film ---------- */
const video = $('video');
for (const [s, label] of [[0, 'Welcome'], [6, 'Launcher'], [15, 'Tiling'], [25, 'Workspaces'], [35, 'Hub'], [43, 'Themes'], [55, 'Defaults']])
  $('#chapters').append(make('button', { type: 'button', onclick() { video.currentTime = s; video.play().catch(() => video.focus()); } }, make('time', { textContent: '0:' + String(s).padStart(2, '0') }), label));

/* ---------- Keyboard ---------- */
const binds = [
  ['Terminal', 'Enter'], ['Launcher', 'Space'], ['Files', 'E'], ['Browser', 'B'], ['Hub', 'A'], ['Next theme', 'T'],
  ['Switch workspace', '1 – 5', '12345'], ['Move window there', 'Shift 1 – 5', '12345⇧'], ['Focus a neighbor', 'H J K L', 'HJKL'],
  ['Float a window', 'V'], ['Close a window', 'Q'], ['Default agent', 'Shift A', 'A⇧']
];
const wide = { '⌫': 2, Tab: 1.5, '\\': 1.5, Caps: 1.8, Enter: 2.2, '⇧': 2.3, '⇧ ': 2.7, Ctrl: 1.3, Super: 1.5, Alt: 1.3, Space: 6.4, 'Alt ': 1.3, Fn: 1.3, 'Ctrl ': 1.9 };
const bound = new Set(['Enter', 'Space', ...'EBATVQHJKL12345⇧']);
for (const row of ['` 1 2 3 4 5 6 7 8 9 0 - = ⌫', 'Tab Q W E R T Y U I O P [ ] \\', "Caps A S D F G H J K L ; ' Enter", '⇧ Z X C V B N M , . / ⇧_', 'Ctrl Super Alt Space Alt_ Fn Ctrl_']) {
  $('#board').append(make('div', {}, ...row.split(' ').map(raw => {
    const k = raw.replace('_', ' ');
    const el = make('i', { textContent: k.trim(), className: k === 'Super' ? 'sup' : bound.has(k) ? 'b' : '' });
    el.dataset.k = k;
    el.style.flexGrow = wide[k] || 1;
    return el;
  })));
}
for (const [label, keys, hits] of binds) {
  const on = hits ? [...hits] : [keys];
  const light = v => document.querySelectorAll('#board i').forEach(i => i.classList.toggle('hit', v && on.includes(i.dataset.k)));
  const caps = / – /.test(keys) ? [...(keys.startsWith('Shift') ? ['Shift'] : []), '1–5'] : keys.split(' ');
  const li = make('li', { onpointerenter: () => light(true), onpointerleave: () => light(false) }, make('span', { textContent: label }), make('kbd', { textContent: 'Super' }), ...caps.map(c => make('kbd', { textContent: c })));
  $('#binds').append(li);
}

$('#copy').onclick = async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText($('.cmd code').textContent); b.textContent = 'Copied'; }
  catch { getSelection().selectAllChildren($('.cmd code')); b.textContent = 'Selected'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 1600);
};
