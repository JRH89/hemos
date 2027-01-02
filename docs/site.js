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

/* ---------- Icons: the same artwork the desktop draws (gui/look.blood) ---------- */
const ICONS = {
  "file-text": "M 13 3 L 6 3 L 5 4 L 5 20 L 6 21 L 18 21 L 19 20 L 19 9 L 13 3 L 13 9 L 19 9 M 9 13 L 15 13 M 9 17 L 15 17",
  "code": "M 8 7 L 3 12 L 8 17 M 16 7 L 21 12 L 16 17 M 13.5 5 L 10.5 19",
  "undo": "M 8 4 L 3.5 8.5 L 8 13 M 3.5 8.5 L 14 8.5 Q 20.5 8.5 20.5 14 Q 20.5 19.5 14 19.5 L 10 19.5",
  "redo": "M 16 4 L 20.5 8.5 L 16 13 M 20.5 8.5 L 10 8.5 Q 3.5 8.5 3.5 14 Q 3.5 19.5 10 19.5 L 14 19.5",
  "search": "M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0 M 15.5 15.5 L 21 21",
  "plus": "M 12 5 L 12 19 M 5 12 L 19 12",
  "left": "M 15 5 L 8 12 L 15 19",
  "right": "M 9 5 L 16 12 L 9 19",
  "arrow-up": "M 12 20 L 12 4 M 5 11 L 12 4 L 19 11",
  "rotate-right": "M 20 4 L 20 9.5 L 14.5 9.5 M 20 9.5 Q 17.5 4.5 12 4.5 Q 4.5 4.5 4.5 12 Q 4.5 19.5 12 19.5 Q 18 19.5 19.3 14",
  "flip-h": "M 12 3 L 12 21 M 9 7 L 3 18 L 9 18 Z M 15 7 L 21 18 L 15 18 Z",
  "crop": "M 7 2 L 7 17 L 22 17 M 2 7 L 17 7 L 17 22",
  "filters": "M3.5 9a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0 M9.5 9a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0 M6.5 14.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0",
  "images": "M9 3h10q2 0 2 2v9q0 2 -2 2h-10q-2 0 -2 -2v-9q0 -2 2 -2 M 17 20 L 5 20 Q 3 20 3 18 L 3 8 M10.2 7.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0 M 8 15 L 12.5 11 L 20 15.5",
  "home": "M 3.5 11 L 12 4 L 20.5 11 M 6 9.5 L 6 20 L 18 20 L 18 9.5 M 10 20 L 10 14 L 14 14 L 14 20",
  "briefcase": "M5 7.5h14q2 0 2 2v8.5q0 2 -2 2h-14q-2 0 -2 -2v-8.5q0 -2 2 -2 M 9 7.5 L 9 4 L 15 4 L 15 7.5 M 3 13 L 21 13",
  "video": "M5 6h8.5q2 0 2 2v8q0 2 -2 2h-8.5q-2 0 -2 -2v-8q0 -2 2 -2 M 15.5 11 L 21 7.5 L 21 16.5 L 15.5 13",
  "grid": "M5.5 4h3.5q1.5 0 1.5 1.5v3.5q0 1.5 -1.5 1.5h-3.5q-1.5 0 -1.5 -1.5v-3.5q0 -1.5 1.5 -1.5 M15 4h3.5q1.5 0 1.5 1.5v3.5q0 1.5 -1.5 1.5h-3.5q-1.5 0 -1.5 -1.5v-3.5q0 -1.5 1.5 -1.5 M5.5 13.5h3.5q1.5 0 1.5 1.5v3.5q0 1.5 -1.5 1.5h-3.5q-1.5 0 -1.5 -1.5v-3.5q0 -1.5 1.5 -1.5 M15 13.5h3.5q1.5 0 1.5 1.5v3.5q0 1.5 -1.5 1.5h-3.5q-1.5 0 -1.5 -1.5v-3.5q0 -1.5 1.5 -1.5",
  "list": "M 9 6 L 20 6 M 9 12 L 20 12 M 9 18 L 20 18 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01",
  "cut": "M3.3 6.5a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0 M3.3 17.5a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0 M 8.3 8 L 20 17 M 8.3 16 L 20 7",
  "copy": "M10.5 8.5h8q2 0 2 2v8q0 2 -2 2h-8q-2 0 -2 -2v-8q0 -2 2 -2 M 15.5 8.5 L 15.5 5.5 Q 15.5 3.5 13.5 3.5 L 5.5 3.5 Q 3.5 3.5 3.5 5.5 L 3.5 13.5 Q 3.5 15.5 5.5 15.5 L 8.5 15.5",
  "folder-open": "M 3 19 L 3 6 Q 3 4 5 4 L 9 4 L 11 7 L 17 7 Q 19 7 19 9 L 19 10 M 3 19 L 6 10.5 L 22 10.5 L 19 19 L 3 19",
  "wrap": "M 3 6 L 21 6 M 3 12 L 17 12 Q 21 12 21 15 Q 21 18 17 18 L 12 18 M 15 15 L 12 18 L 15 21 M 3 18 L 8 18",
  "wifi": "M 2.5 9.5 Q 12 1.5 21.5 9.5 M 6 13.3 Q 12 8 18 13.3 M 9 16.8 Q 12 14.3 15 16.8 M12 19.8h.01",
  "sound": "M 4 9.5 L 4 14.5 L 7.5 14.5 L 12 18.5 L 12 5.5 L 7.5 9.5 Z M 15.5 9 Q 18 12 15.5 15 M 18 6.5 Q 22.5 12 18 17.5",
  "power": "M 12 3 L 12 11.5 M 7.5 6 Q 4 8.5 4 13 Q 4 20.5 12 20.5 Q 20 20.5 20 13 Q 20 8.5 16.5 6",
  "cpu": "M8 6h8q2 0 2 2v8q0 2 -2 2h-8q-2 0 -2 -2v-8q0 -2 2 -2 M10.5 10h3q0.5 0 0.5 0.5v3q0 0.5 -0.5 0.5h-3q-0.5 0 -0.5 -0.5v-3q0 -0.5 0.5 -0.5 M 9 2.5 L 9 6 M 15 2.5 L 15 6 M 9 18 L 9 21.5 M 15 18 L 15 21.5 M 2.5 9 L 6 9 M 2.5 15 L 6 15 M 18 9 L 21.5 9 M 18 15 L 21.5 15"
};
function sym(name, size = 17) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(svg.namespaceURI, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true, class: 'sym' })) svg.setAttribute(k, v);
  p.setAttribute('d', ICONS[name]);
  svg.append(p);
  return svg;
}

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
function open(kind, at = space, arg) {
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
  app.build(w.el, w, arg);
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
const home = {
  Documents: ['Welcome-to-hemOS.md'],
  Images: ['Desert dusk.jpg', 'Ice mountains.jpg', 'Red sun.jpg', 'Night hills.jpg'],
  Projects: ['hello.blood', 'notes.md'], Videos: ['hemOS-preview.mp4'], Work: []
};
const photos = { 'Desert dusk.jpg': 'dusk', 'Ice mountains.jpg': 'nord', 'Red sun.jpg': 'paper', 'Night hills.jpg': 'obsidian' };
const texts = {
  'hello.blood': `/// Says hello to everyone in the list.
pub fn greet(names: Vec<str>) -> u64 {
    let count: u64 = 0
    for name in names {
        print("Hello, $name")
        count += 1
    }
    count
}

test "greets everyone" {
    assert(greet(["Ada", "Linus"]) == 2)
}
`,
  'notes.md': '# Today\n\n- Try every theme\n- Crop a picture\n- Press Super + Space\n',
  'Welcome-to-hemOS.md': '# Welcome to hemOS\n\nThis editor really works. Type something.\n\n- Super + Space opens the launcher\n- Super + Enter opens a terminal\n- Super + E opens Files\n'
};
const label = (el, text) => { el.setAttribute('aria-label', text); el.title = text; return el; };
const toolBtn = (icon, text, fn) => label(make('button', { type: 'button', className: 'tool', onclick: fn || null, disabled: !fn }, sym(icon)), text);
const sep = () => make('i', { className: 'sep' });
function calculate(src) {
  const t = src.replace(/(\d+\.?\d*|\.\d+)%/g, '($1/100)').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').match(/\d*\.?\d+|\d+\.|[-+*/()]/g) || [];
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
      else if (cmd === 'help') out = 'ls        list folders\ntheme     next theme, or name one\nfiles     open Files\npictures  edit a picture\nedit      write some code\ncalc      open Calculator\nclear     clear the screen\nexit      close this terminal';
      else if (cmd === 'theme' || (cmd === 'hemos' && args[0] === 'theme')) {
        if (!arg || arg === 'next' || arg === 'theme') nextTheme();
        else if (themes.some(t => t[0] === arg)) setTheme(arg);
        out = !arg || ['next', 'theme', root.dataset.theme].includes(arg) ? 'theme: ' + root.dataset.theme : 'Try: ' + themes.map(t => t[0]).join(', ');
      }
      else if (cmd === 'files' || cmd === 'calc') open(cmd);
      else if (cmd === 'edit') open('editor');
      else if (cmd === 'pictures') open('image');
      else if (cmd === 'clear') return log.replaceChildren();
      else if (cmd === 'exit') return close(w);
      else if (cmd === 'echo') out = args.join(' ');
      else if (cmd) out = cmd + ': not in this demo. Try help.';
      if (out) log.append(out + '\n');
      el.scrollTop = el.scrollHeight;
    };
    if (!wins.some(o => o.kind === 'terminal')) { run('help'); }
    const form = make('form', {}, make('span', {}, ...prompt().slice(0, 2), make('b', { textContent: '$' })), input);
    form.onsubmit = e => { e.preventDefault(); const v = input.value; input.value = ''; run(v); };
    el.onclick = () => { if (!getSelection().toString()) input.focus({ preventScroll: true }); };
    el.append(log, form);
  } },
  files: { cls: 'files', build(el, w, start = '') {
    const places = [['', 'Home', 'home'], ['Work', 'Work', 'briefcase'], ['Projects', 'Projects', 'code'], ['Documents', 'Documents', 'file-text'], ['Images', 'Images', 'images'], ['Videos', 'Videos', 'video']];
    const past = [], next = [];
    let dir = start, list = false;
    const tools = make('div', { className: 'tools' }), side = make('nav', { ariaLabel: 'Folders' }), grid = make('div', { className: 'grid' }), status = make('div', { className: 'status' });
    const go = to => { past.push(dir); next.length = 0; dir = to; draw(); };
    const art = name => {
      if (!dir) return make('span', { className: 'folder' });
      if (photos[name]) return make('img', { src: `assets/wallpapers/${photos[name]}.webp`, alt: '' });
      return make('span', { className: 'page' + (/blood$/.test(name) ? ' blue' : '') }, sym(/blood$/.test(name) ? 'code' : /mp4$/.test(name) ? 'video' : 'file-text', 22));
    };
    const launch = name => {
      if (!dir) go(name);
      else if (photos[name]) open('image', space, name);
      else if (texts[name]) open('editor', space, name);
      else location.hash = '#demo-video';
    };
    const draw = () => {
      const crumb = make('div', { className: 'crumb' }, make('button', { type: 'button', textContent: 'Home', onclick: () => dir && go('') }));
      if (dir) crumb.append('/', make('button', { type: 'button', textContent: dir }));
      tools.replaceChildren(
        toolBtn('left', 'Back', past.length && (() => { next.push(dir); dir = past.pop(); draw(); })),
        toolBtn('right', 'Forward', next.length && (() => { past.push(dir); dir = next.pop(); draw(); })),
        toolBtn('arrow-up', 'Up one folder', dir && (() => go(''))), crumb,
        toolBtn(list ? 'grid' : 'list', list ? 'Show as icons' : 'Show as a list', () => { list = !list; draw(); }));
      side.replaceChildren(...places.map(([to, name, icon]) => {
        const b = make('button', { type: 'button', onclick: () => to !== dir && go(to) }, sym(icon, 16), name);
        if (to === dir) b.setAttribute('aria-current', 'true');
        return b;
      }));
      const items = dir ? home[dir] : Object.keys(home);
      grid.className = list ? 'grid rows' : 'grid';
      grid.replaceChildren(...(items.length ? items.map(n => make('button', { type: 'button', onclick: () => launch(n) }, art(n), make('span', { textContent: n }))) : [make('p', {}, sym('folder-open', 34), 'This folder is empty')]));
      status.textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;
    };
    el.append(tools, side, grid, status);
    draw();
  } },
  image: { cls: 'image', build(el, w, name = 'Desert dusk.jpg') {
    const names = Object.keys(photos), looks = { Original: '', Vivid: 'saturate(1.7) contrast(1.1)', Warm: 'sepia(.35) saturate(1.5)', Mono: 'grayscale(1)', Noir: 'grayscale(1) contrast(1.6) brightness(.8)', Sepia: 'sepia(.9)' };
    let look = 'Original', turn = 0, flip = false, square = false, showing = false;
    const pic = make('img', { alt: '' }), stage = make('div', { className: 'stage' }, pic), strip = make('div', { className: 'strip' }), side = make('div', { className: 'looks' }), status = make('div', { className: 'status' }), tools = make('div', { className: 'tools' });
    const reset = () => { look = 'Original'; turn = 0; flip = square = false; };
    const draw = () => {
      pic.src = `assets/wallpapers/${photos[name]}.webp`;
      pic.alt = name;
      pic.style.filter = looks[look];
      pic.style.transform = `rotate(${turn}deg) scaleX(${flip ? -1 : 1})`;
      pic.classList.toggle('turned', turn % 180 !== 0);
      pic.classList.toggle('square', square);
      const edited = look !== 'Original' || turn % 360 || flip || square;
      status.replaceChildren(make('b', { textContent: name }), edited ? ' • edited' : '', make('span', { textContent: `${names.indexOf(name) + 1} of ${names.length}` }));
      tools.replaceChildren(
        toolBtn('undo', 'Undo every change', edited && (() => { reset(); draw(); })), sep(),
        toolBtn('rotate-right', 'Rotate right', () => { turn += 90; draw(); }), toolBtn('flip-h', 'Flip', () => { flip = !flip; draw(); }), sep(),
        toolBtn('crop', 'Crop to a square', () => { square = !square; draw(); }), toolBtn('filters', 'Filters', () => { showing = !showing; draw(); }));
      tools.querySelector('[title^=Crop]').classList.toggle('lit', square);
      tools.querySelector('[title=Filters]').classList.toggle('lit', showing);
      side.hidden = !showing;
      side.replaceChildren(...Object.keys(looks).map(l => {
        const b = make('button', { type: 'button', onclick: () => { look = l; draw(); } }, make('img', { src: pic.src, alt: '', style: `filter:${looks[l] || 'none'}` }), l);
        b.setAttribute('aria-pressed', l === look);
        return b;
      }));
      strip.replaceChildren(...names.map(n => {
        const b = label(make('button', { type: 'button', onclick: () => { name = n; reset(); draw(); } }, make('img', { src: `assets/wallpapers/${photos[n]}.webp`, alt: '' })), n);
        b.setAttribute('aria-pressed', n === name);
        return b;
      }));
    };
    el.append(tools, stage, side, strip, status);
    draw();
  } },
  editor: { cls: 'editor', build(el, w, name = 'hello.blood') {
    const files = new Map([[name, texts[name]]]);
    const tabs = make('div', { className: 'tabs' }), tools = make('div', { className: 'tools' }), gutter = make('pre', { className: 'gutter' }), paint = make('pre', { className: 'paint' }), area = make('textarea', { spellcheck: false, autocapitalize: 'off', autocomplete: 'off', wrap: 'off' }), status = make('div', { className: 'status' });
    area.setAttribute('aria-label', 'Text editor');
    const rule = /(\/\/.*|^#.*)|("[^"\n]*")|\b(pub|fn|let|for|in|if|else|return|test|struct|match|mut)\b|\b(u64|str|Vec|bool|true|false|\d+)\b|(\w+)(?=\()/gm;
    const color = () => {
      const src = area.value, out = [];
      let at = 0;
      for (const m of src.matchAll(rule)) {
        out.push(src.slice(at, m.index), make('span', { className: 'x' + [1, 2, 3, 4, 5].find(i => m[i] !== undefined), textContent: m[0] }));
        at = m.index + m[0].length;
      }
      paint.replaceChildren(...out, src.slice(at) + '\n');
      const lines = src.split('\n').length;
      gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
      const before = src.slice(0, area.selectionStart).split('\n');
      status.replaceChildren(`Ln ${before.length}, Col ${before.at(-1).length + 1}`, make('span', { textContent: `${lines} lines   ${/blood$/.test(name) ? 'Blood' : 'Markdown'}   UTF-8` }));
      paint.style.transform = `translate(${-area.scrollLeft}px,${-area.scrollTop}px)`;
      gutter.style.transform = `translateY(${-area.scrollTop}px)`;
    };
    const show = to => {
      name = to;
      area.value = files.get(name);
      area.setSelectionRange(0, 0);
      area.scrollTop = 0;
      tabs.replaceChildren(...[...files.keys()].map(n => {
        const b = make('button', { type: 'button', onclick: () => show(n) }, sym(/blood$/.test(n) ? 'code' : 'file-text', 14), n);
        b.setAttribute('aria-pressed', n === name);
        return b;
      }), toolBtn('plus', 'Open the next file', () => {
        const more = Object.keys(texts).find(n => !files.has(n));
        if (more) files.set(more, texts[more]);
        show(more || name);
      }));
      color();
    };
    const edit = cmd => () => { area.focus({ preventScroll: true }); document.execCommand(cmd); };
    tools.append(toolBtn('undo', 'Undo', edit('undo')), toolBtn('redo', 'Redo', edit('redo')), sep(), toolBtn('cut', 'Cut', edit('cut')), toolBtn('copy', 'Copy', edit('copy')), sep(),
      toolBtn('wrap', 'Wrap long lines', e => { const on = el.classList.toggle('wrapped'); area.wrap = on ? 'soft' : 'off'; e.currentTarget.classList.toggle('lit', on); color(); }));
    area.oninput = () => { files.set(name, area.value); color(); };
    area.onscroll = area.onkeyup = area.onclick = color;
    el.append(tabs, tools, make('div', { className: 'code' }, gutter, make('div', {}, paint, area)), status);
    show(name);
  } },
  calc: { cls: 'calc', float: true, build(el, w) {
    const out = make('output', { textContent: '0' }), pad = make('div'), sum = make('small');
    let fresh = true;
    w.press = k => {
      const now = out.textContent === 'Error' ? '0' : out.textContent;
      if (k === '( )') k = (now.match(/\(/g) || []).length > (now.match(/\)/g) || []).length && /[\d)]$/.test(now) ? ')' : '(';
      if (k === 'C') { out.textContent = '0'; sum.textContent = ''; }
      else if (k === '⌫') out.textContent = now.slice(0, -1) || '0';
      else if (k === '=') { try { out.textContent = calculate(now); sum.textContent = now + ' ='; } catch { out.textContent = 'Error'; } fresh = true; return; }
      else out.textContent = (now === '0' && k !== '.' && !'÷×−+%'.includes(k)) || (fresh && /[\d(]/.test(k)) ? k : now + k;
      fresh = false;
      out.scrollLeft = out.scrollWidth;
    };
    for (const k of ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '( )', '0', '.', '='])
      pad.append(make('button', { type: 'button', textContent: k, className: k === '=' ? 'eq' : /[÷×−+]/.test(k) ? 'op' : '', onclick: () => w.press(k) }));
    el.append(sum, out, pad);
  } },
  hub: { cls: 'hub', float: true, build(el) {
const cards = themes.map(t => {
      const b = picker(t);
      b.style.cssText = `--c:${t[2]};--t:${t[3]};--a:${t[4]}`;
      b.replaceChildren(make('i', {}, make('u'), make('s'), make('b')), make('span', { textContent: t[1].split(' ')[0] }));
      return b;
    });
    const stat = (icon, name, value, part) => make('section', {}, make('small', {}, sym(icon, 14), name), make('strong', { textContent: value }), make('meter', { value: part, ariaLabel: name }));
    el.append(make('h4', { textContent: 'Control center' }), make('div', { className: 'stats' }, stat('grid', 'Memory', '9%', .09), stat('cpu', 'Processor', '6%', .06), stat('power', 'Power', 'Mains', 1)), make('h5', { textContent: 'Theme' }), make('div', { className: 'cards' }, ...cards));
  } },
  launcher: { cls: 'launch', float: true, build(el, w) {
    const all = [['Terminal', 'terminal', 'terminal'], ['Files', 'files', 'files'], ['Calculator', 'calculator', 'calc'], ['hemOS AI Hub', 'hub', 'hub'], ['Next Theme', 'theme', 'theme'],
      ['Text Editor', 'editor', 'editor'], ['Images', 'images', 'image'], ['Browser', 'browser'], ['Neovim', 'neovim'], ['PDF Viewer', 'pdf'], ['Setup', 'setup'], ['Htop', 'htop'], ['mpv Media Player', 'video']];
    const input = make('input', { placeholder: 'Search apps', autocomplete: 'off', spellcheck: false }), grid = make('div'), count = make('span');
    input.setAttribute('aria-label', 'Search apps');
    const start = kind => {
      if (!kind) { input.value = ''; input.placeholder = 'That one needs the real hemOS'; draw(); return; }
      close(w);
      if (kind === 'theme') nextTheme(); else open(kind);
    };
    let hits = all;
    const draw = () => {
      hits = all.filter(a => a[0].toLowerCase().includes(input.value.trim().toLowerCase()));
      grid.replaceChildren(...hits.map(([name, icon, kind]) => make('button', { type: 'button', onclick: () => start(kind) }, make('img', { src: `assets/icons/${icon}.webp`, alt: '' }), name)));
      count.textContent = `${hits.length} app${hits.length === 1 ? '' : 's'}`;
    };
    input.oninput = draw;
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (hits[0]) start(hits[0][2]); } };
    draw();
    el.append(make('label', {}, sym('search', 19), input), grid, make('footer', {}, count, make('span', { textContent: 'Enter to open   Esc to close' })));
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
$('#tray').append(sym('wifi', 15), sym('sound', 15), sym('power', 15));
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
desk.addEventListener('click', e => { if (!e.target.closest('input,textarea,.term')) desk.focus({ preventScroll: true }); });
addEventListener('keydown', e => {
  const inDesk = desk.contains(e.target), max = hero.classList.contains('max');
  if (!inDesk && !(max && e.target === document.body)) {
    if (max && e.key === 'Escape') fill(false);
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') {
    if (focused?.modal) close();
    else if (e.target.matches('input,textarea')) desk.focus({ preventScroll: true });
    else if (max) fill(false);
    else desk.blur();
    return;
  }
  if (e.target.matches('input,textarea') || (e.target.matches('button') && (e.key === 'Enter' || e.key === ' '))) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (focused?.press) {
    const map = { '*': '×', '/': '÷', '-': '−', Enter: '=', Backspace: '⌫' };
    const c = map[k] || k;
    if (/^[\d().+=×÷−⌫%]$/.test(c)) { e.preventDefault(); return focused.press(c); }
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
  $('#clock').textContent = `${p({ weekday: 'short' })} ${p({ month: 'short' })} ${p({ day: 'numeric' })}   ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
tick();
setInterval(tick, 10000);

setTheme(root.dataset.theme, false);
open('files', 0, 'Images');
open('calc', 1);
open('editor', 2);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
// Show the tiling once, unless the visitor has already started driving.
const opening = (kind, count, ms) => setTimeout(() => { if (space === 0 && here().length === count) open(kind); }, still ? 0 : ms);
opening('image', 1, 500);
opening('terminal', 2, 1100);
new ResizeObserver(render).observe(desk);

/* ---------- Film ---------- */
const video = $('video');
for (const [s, name] of [[0, 'Intro'], [10, 'What it is'], [27, 'Launcher'], [32, 'Files'], [40, 'Image editor'], [55, 'Text editor'], [62, 'Tiling'], [67, 'Themes'], [79, 'Setup']])
  $('#chapters').append(make('button', { type: 'button', onclick() { video.currentTime = s; video.play().catch(() => video.focus()); } }, make('time', { textContent: Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }), name));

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
