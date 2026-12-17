// Draws every card twice (light and dark) into profile/cards/ and writes README.md.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const here = new URL('./', import.meta.url);
const require = createRequire(import.meta.url);
const config = JSON.parse(await readFile(new URL('config.json', here), 'utf8'));
const fontFile = (w) => readFile(require.resolve(`@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`));
const fonts = { 400: await fontFile(400), 700: await fontFile(700) };

// ---------- themes ----------
const THEMES = {
  red: {
    light: { card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A', sq: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'] },
    dark: { card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B', sq: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'] },
  },
  green: {
    light: { card: '#F2F6F1', border: '#CFDFCB', text: '#0C1A0F', sub: '#566A5A', sq: ['#E2ECDF', '#B3D3AB', '#6BA864', '#2E7D32', '#1A4D1F'] },
    dark: { card: '#0A120C', border: '#1C2E20', text: '#EEF6EE', sub: '#8BA38F', sq: ['#11201A', '#17432A', '#1F6638', '#2E8B47', '#5CC27A'] },
  },
  blue: {
    light: { card: '#F2F7FB', border: '#CFDFEB', text: '#0A1822', sub: '#536B7B', sq: ['#DFEAF2', '#B5D8EE', '#70B7E3', '#1580C4', '#0B4A78'] },
    dark: { card: '#0A1218', border: '#1B2C38', text: '#F0F7FC', sub: '#8AA3B3', sq: ['#12212C', '#0F3C5A', '#14658F', '#2A9ADB', '#6CCBFF'] },
  },
};
const themeName = THEMES[process.env.THEME ?? config.theme] ? (process.env.THEME ?? config.theme) : 'red';
const outDir = process.env.OUT ? new URL(process.env.OUT, here) : new URL('cards/', here);

// ---------- data ----------
let data, sample = false;
try {
  data = JSON.parse(await readFile(new URL('data/github.json', here), 'utf8'));
} catch {
  sample = true;
  const r = rng(7), days = [];
  const start = Date.UTC(2026, 0, 4);
  for (let i = 0; i < 365; i++) {
    const level = r() < 0.45 ? 0 : 1 + Math.floor(r() * 4);
    days.push({ date: new Date(start + i * 864e5).toISOString().slice(0, 10), count: level * 2, level });
  }
  data = { commits: 320, pullRequests: 24, issues: 11, stars: 6, repos: 9, contributions: days.reduce((s, d) => s + d.count, 0), languages: { Python: 60, SQL: 30, Shell: 10 }, days };
}

// ---------- helpers ----------
function rng(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n2 = (n) => +n.toFixed(2);
const hash = (s) => { let h = 0x811c9dc5; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7); };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
// rounded square as a path, so many squares can share one element
const sq = (x, y, s, r = s * 0.2) => `M${n2(x + r)} ${n2(y)}h${n2(s - 2 * r)}q${n2(r)} 0 ${n2(r)} ${n2(r)}v${n2(s - 2 * r)}q0 ${n2(r)} ${n2(-r)} ${n2(r)}h${n2(2 * r - s)}q${n2(-r)} 0 ${n2(-r)} ${n2(-r)}v${n2(2 * r - s)}q0 ${n2(-r)} ${n2(r)} ${n2(-r)}z`;
const CH = 0.6; // JetBrains Mono glyph width in em
const wrap = (s, max) => s.split(' ').reduce((l, w) => { const last = l[l.length - 1]; if (last && (last + ' ' + w).length <= max) l[l.length - 1] = last + ' ' + w; else l.push(w); return l; }, []);
const fmtDay = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const LOOP = 14;
const CSS = `
.p,.f,.r,.d,.x{animation-duration:${LOOP}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:ease-out;transform-box:fill-box;transform-origin:center}
.p{animation-name:p}.f{animation-name:f}.r{animation-name:r}.d{animation-name:d}.x{animation-name:x}
@keyframes p{0%{opacity:0;transform:scale(.2)}2.4%{opacity:1;transform:scale(1.1)}3.6%,93%{opacity:1;transform:scale(1)}95.5%,100%{opacity:0;transform:scale(.2)}}
@keyframes f{0%{opacity:0}2.4%,93%{opacity:1}95.5%,100%{opacity:0}}
@keyframes r{0%{opacity:0;transform:translateX(-14px)}3%,93%{opacity:1;transform:none}95.5%,100%{opacity:0;transform:none}}
@keyframes d{0%{opacity:0;transform:translateY(-60px)}2%{opacity:1}3%{transform:translateY(3px)}3.8%,93%{opacity:1;transform:none}95.5%,100%{opacity:0;transform:none}}
@keyframes x{0%{opacity:0;transform:scaleX(0)}3.4%,93%{opacity:1;transform:none}95.5%,100%{opacity:0;transform:scaleX(0)}}
`;
const dl = (s) => `style="animation-delay:${n2(s)}s"`;

// ---------- card shell ----------
class Card {
  constructor(w, h, c, title) { Object.assign(this, { w, h, c, title, body: [], css: '', defs: '', chars: { 400: new Set(), 700: new Set() } }); }
  add(s) { this.body.push(s); return this; }
  text(x, y, s, { size = 20, bold = false, fill = this.c.text, anchor = 'start', cls = '', delay, spacing } = {}) {
    for (const ch of String(s)) this.chars[bold ? 700 : 400].add(ch);
    return this.add(`<text x="${n2(x)}" y="${n2(y)}" font-size="${size}"${bold ? ' font-weight="700"' : ''} fill="${fill}"${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}${spacing ? ` letter-spacing="${spacing}"` : ''}${cls ? ` class="${cls}"` : ''}${delay !== undefined ? ' ' + dl(delay) : ''}>${esc(s)}</text>`);
  }
  heading(s) { this.add(`<path d="${sq(40, 34, 14)}" fill="${this.c.sq[3]}"/>`); return this.text(66, 48, s, { size: 21, bold: true }); }
  sampleTag() { return sample ? this.text(this.w - 36, 48, 'Sample data', { size: 17, fill: this.c.sub, anchor: 'end' }) : this; }
  async svg() {
    let faces = '';
    for (const w of [400, 700]) {
      if (!this.chars[w].size) continue;
      const f = await subsetFont(fonts[w], [...this.chars[w]].join(''), { targetFormat: 'woff2' });
      faces += `@font-face{font-family:J;font-weight:${w};src:url(data:font/woff2;base64,${f.toString('base64')}) format("woff2")}`;
    }
    const { w, h, c } = this;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(this.title)}"><title>${esc(this.title)}</title><style>${faces}text{font-family:J,ui-monospace,Menlo,Consolas,monospace;white-space:pre}${CSS}${this.css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>${this.defs ? `<defs>${this.defs}</defs>` : ''}<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>${this.body.join('')}</svg>`;
  }
}

// ---------- pixel font (5x7) ----------
const FONT = { A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000', G: '01110 10001 10000 10111 10001 10001 01110', H: '10001 10001 10001 11111 10001 10001 10001', I: '11111 00100 00100 00100 00100 00100 11111', J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111', M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 10001 01010 00100 01010 10001 10001', Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111', ' ': '00000 00000 00000 00000 00000 00000 00000' };

// ---------- portrait: photo to a grid of squares ----------
// config.portrait: "color" keeps the photo's own colours (64x64), "shades" uses 7 theme shades (40x40)
const COLOR = config.portrait === 'color', N = COLOR ? 64 : 40;
async function portrait() {
  const img = sharp(await readFile(new URL('avatar.jpg', here))).rotate();
  const { width, height } = await img.metadata();
  const side = Math.min(width, height), { left, top, size } = config.photoCrop;
  const s = Math.round(side * size);
  const { data: px } = await img.extract({ left: Math.round(width * left), top: Math.round(height * top), width: Math.min(s, width - Math.round(width * left)), height: Math.min(s, height - Math.round(height * top)) })
    .flop(config.photoFlip === true).resize(N, N, { fit: 'fill', kernel: 'cubic' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const at = (i) => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
  // flood fill the plain background from the top and upper side edges
  const bg = at(0), bgSet = new Set(), queue = [];
  for (let k = 0; k < N; k++) { queue.push(k); if (k < N * 0.7) queue.push(k * N, k * N + N - 1); }
  while (queue.length) {
    const i = queue.pop();
    if (bgSet.has(i) || Math.hypot(...at(i).map((v, j) => v - bg[j])) > 38) continue;
    bgSet.add(i);
    const x = i % N, y = (i / N) | 0;
    if (x) queue.push(i - 1); if (x < N - 1) queue.push(i + 1); if (y) queue.push(i - N); if (y < N - 1) queue.push(i + N);
  }
  if (COLOR) {
    // drop background-tinted pixels left around the head outline
    for (let pass = 0; pass < 2; pass++) {
      const edge = [];
      for (let i = N; i < N * N * 0.78; i++) { const [R, , B] = at(i); if (!bgSet.has(i) && B > R + 10 && [i - 1, i + 1, i - N, i + N].some((q) => bgSet.has(q))) edge.push(i); }
      edge.forEach((i) => bgSet.add(i));
    }
    // reduce to 20 colours (k-means, fixed start) so squares can be grouped
    const cells = [...Array(N * N).keys()].filter((i) => !bgSet.has(i));
    const sorted = [...cells].sort((a, b) => at(a)[0] + at(a)[1] + at(a)[2] - at(b)[0] - at(b)[1] - at(b)[2]);
    let pal = Array.from({ length: 20 }, (_, k) => at(sorted[Math.floor(((k + 0.5) / 20) * sorted.length)]));
    const near = (c) => pal.reduce((b, q, k) => { const d = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; return d < b[0] ? [d, k] : b; }, [Infinity, 0])[1];
    for (let t = 0; t < 12; t++) {
      const sum = pal.map(() => [0, 0, 0, 0]);
      for (const i of cells) { const q = sum[near(at(i))]; at(i).forEach((v, j) => (q[j] += v)); q[3]++; }
      pal = pal.map((q, k) => (sum[k][3] ? [0, 1, 2].map((j) => sum[k][j] / sum[k][3]) : q));
    }
    const ramp = pal.map((q) => '#' + q.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''));
    return { cells: Array.from({ length: N * N }, (_, i) => (bgSet.has(i) ? -1 : near(at(i)))), ramp };
  }
  const lum = Array.from({ length: N * N }, (_, i) => { const [r, g, b] = at(i); return 0.299 * r + 0.587 * g + 0.114 * b; });
  const fg = lum.filter((_, i) => !bgSet.has(i)).sort((a, b) => a - b);
  const lo = fg[Math.floor(fg.length * 0.04)], hi = fg[Math.floor(fg.length * 0.97)];
  return { cells: lum.map((l, i) => (bgSet.has(i) ? -1 : Math.max(0, Math.min(6, Math.floor(((l - lo) / (hi - lo)) * 7))))) };
}
const face = await portrait();

// ---------- cards ----------
const ICONS = {};
for (const ic of Object.values(icons)) if (ic?.title) ICONS[ic.title.toLowerCase()] = ic.path;
ICONS.airflow = ICONS['apache airflow'];
const line = (d) => ({ line: d });
const CUSTOM = {
  sql: line('M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'),
  dbt: line('M12 3v6M12 15v6M3 12h6M15 12h6M9 9h6v6H9zM3 3l6 6M21 3l-6 6M3 21l6-6M21 21l-6-6'),
  'vs code': line('M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16'),
  linkedin: line('M3 3h18v18H3zM8 11v6M8 7.4v.2M12 17v-6M12 13.5c0-1.5 1-2.5 2.3-2.5s2.2 1 2.2 2.5V17'),
  photoshop: { mark: 'Ps' }, illustrator: { mark: 'Ai' }, indesign: { mark: 'Id' },
};
function icon(card, name, x, y, size, fill) {
  const key = name.toLowerCase(), custom = CUSTOM[key];
  const tf = `transform="translate(${n2(x)} ${n2(y)}) scale(${n2(size / 24)})"`;
  if (custom?.mark) {
    card.add(`<rect x="${n2(x + 1.5)}" y="${n2(y + 1.5)}" width="${size - 3}" height="${size - 3}" rx="9" fill="none" stroke="${fill}" stroke-width="3"/>`);
    card.text(x + size / 2, y + size * 0.66, custom.mark, { size: size * 0.46, bold: true, fill, anchor: 'middle' });
  } else if (custom?.line) card.add(`<path ${tf} d="${custom.line}" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`);
  else if (ICONS[key]) card.add(`<path ${tf} d="${ICONS[key]}" fill="${fill}"/>`);
  else card.add(`<path ${tf} d="M4 4h16v16H4zM9 9h6v6H9z" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linejoin="round"/>`);
}

function header(c, dark) {
  const k = new Card(1280, 420, c, `${config.fullName}. ${config.role}. ${config.location}.`);
  const r = rng(11);
  // portrait
  const P = 340 / N, px = 40, py = 40, S = P * (COLOR ? 0.92 : 0.835);
  const stops = dark ? [c.sq[1], c.sq[2], c.sq[3], c.sq[4], mix(c.sq[4], '#ffffff', 0.55)] : [c.sq[4], mix(c.sq[3], c.sq[4], 0.4), c.sq[3], c.sq[2], c.sq[1]];
  const ramp = face.ramp ?? Array.from({ length: 7 }, (_, i) => { const t = (i / 6) * 4, a = Math.min(3, Math.floor(t)); return mix(stops[a], stops[a + 1], t - a); });
  let empty = ''; const groups = {};
  face.cells.forEach((v, i) => {
    const x = i % N, y = (i / N) | 0, d = COLOR ? `M${n2(px + x * P)} ${n2(py + y * P)}h${n2(S)}v${n2(S)}h${n2(-S)}z` : sq(px + x * P, py + y * P, S, S * 0.22);
    if (v < 0) { empty += d; return; }
    const g = Math.floor(((x * 0.35 + (N - 1 - y)) * 40 * 0.55) / N + r() * 5);
    ((groups[g] ??= {})[v] ??= []).push(d);
  });
  k.add(`<path d="${empty}" fill="${COLOR ? c.sq[1] : c.sq[0]}"/>`);
  for (const [g, shades] of Object.entries(groups)) k.add(`<g class="f" ${dl(g * 0.075)}>${Object.entries(shades).map(([v, d]) => `<path d="${d.join('')}" fill="${ramp[v]}"/>`).join('')}</g>`);
  // name grid
  const name = config.name.toUpperCase().slice(0, 8), cols = Math.max(45, name.length * 6 + 3), rows = 11;
  const gx = 430, gp = 810 / cols, gs = gp * 0.82, gy = 46;
  const start = Math.floor((cols - (name.length * 6 - 1)) / 2), lit = new Set();
  [...name].forEach((ch, i) => (FONT[ch] ?? FONT[' ']).split(' ').forEach((row, y) => [...row].forEach((b, x) => { if (b === '1') lit.add(`${start + i * 6 + x},${y + 2}`); })));
  let base = '', clip = '';
  for (let x = 0; x < cols; x++) {
    const noise = {}; let on = '';
    for (let y = 0; y < rows; y++) {
      const d = sq(gx + x * gp, gy + y * gp, gs);
      base += d;
      if (lit.has(`${x},${y}`)) { on += d; clip += d; }
      const q = r(); if (q < 0.55) (noise[q < 0.25 ? 1 : q < 0.43 ? 2 : 3] ??= []).push(d);
    }
    k.noise = (k.noise ?? '') + `<g class="n" ${dl(x * 0.045)}>${Object.entries(noise).map(([v, d]) => `<path d="${d.join('')}" fill="${c.sq[v]}"/>`).join('')}</g>`;
    if (on) k.on = (k.on ?? '') + `<path class="l" ${dl(x * 0.045)} d="${on}" fill="${dark ? c.sq[4] : c.sq[3]}"/>`;
  }
  k.add(`<path d="${base}" fill="${c.sq[0]}"/>${k.noise}${k.on}`);
  k.defs = `<clipPath id="n"><path d="${clip}"/></clipPath><linearGradient id="s"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  k.add(`<g clip-path="url(#n)"><rect class="w" x="${gx}" y="${gy}" width="170" height="${rows * gp}" fill="url(#s)" opacity="0"/></g>`);
  k.css = `.n,.l,.w{animation:n ${LOOP}s infinite both}.n{opacity:0}.l{animation-name:l}.w{animation-name:w;animation-timing-function:linear}
@keyframes n{0%{opacity:0}2%,10%{opacity:1}13%,100%{opacity:0}}
@keyframes l{0%,10%{opacity:0}12.5%,93%{opacity:1}95.5%,100%{opacity:0}}
@keyframes w{0%,34%{opacity:0;transform:translateX(-170px)}35%{opacity:1;transform:translateX(-170px)}49%{opacity:1;transform:translateX(820px)}50%,100%{opacity:0;transform:translateX(820px)}}`;
  const ty = gy + rows * gp + 58;
  k.text(gx, ty, config.role, { size: 27, bold: true, cls: 'r', delay: 2.4 });
  k.text(gx, ty + 42, [config.education, config.location].filter(Boolean).join('  /  '), { size: 22, fill: c.sub, cls: 'r', delay: 2.7 });
  return k;
}

function about(c, dark) {
  const items = config.about, RH = 54, top = 102, H = top + items.length * RH + 6;
  const k = new Card(1280, H, c, 'About: ' + items.map((i) => `${i.message} (${i.date})`).join('; '));
  k.heading('git log --graph');
  const y1 = top, y2 = top + (items.length - 1) * RH;
  k.add(`<path class="g" d="M52 ${y1}V${y2}" stroke="${c.sq[2]}" stroke-width="4" stroke-dasharray="${y2 - y1}" fill="none"/>`);
  k.css = `.g{animation:g ${LOOP}s infinite both}@keyframes g{0%{stroke-dashoffset:${y2 - y1}}${n2((items.length * 0.38 * 100) / LOOP)}%,93%{stroke-dashoffset:0;opacity:1}95.5%{opacity:0;stroke-dashoffset:0}100%{opacity:0;stroke-dashoffset:${y2 - y1}}}`;
  items.forEach((it, i) => {
    const y = top + i * RH, t = 0.1 + i * 0.38;
    k.add(`<path class="p" ${dl(t)} d="${sq(41, y - 11, 22)}" fill="${i ? c.sq[3] : c.sq[4]}" stroke="${c.card}" stroke-width="3"/>`);
    k.add(`<g class="r" ${dl(t + 0.1)}>`);
    k.text(92, y + 7, hash(it.message), { size: 22, fill: c.sub });
    let x = 92 + 8.5 * 22 * CH;
    if (!i) { k.text(x, y + 7, '(HEAD -> main)', { size: 22, bold: true, fill: dark ? c.sq[4] : c.sq[3] }); x += 15 * 22 * CH; }
    k.text(x, y + 7, it.message, { size: 22 });
    k.text(1240, y + 7, it.date, { size: 20, fill: c.sub, anchor: 'end' });
    k.add('</g>');
  });
  return k;
}

function stack(c, dark) {
  const items = config.stack.slice(0, 16), G = 14, T = (1200 - 7 * G) / 8, top = 78, rows = Math.ceil(items.length / 8);
  const k = new Card(1280, Math.round(top + rows * (T + G) - G + 40), c, 'Stack: ' + items.join(', '));
  k.heading('ls ./stack');
  items.forEach((name, i) => {
    const x = 40 + (i % 8) * (T + G), y = top + ((i / 8) | 0) * (T + G);
    k.add(`<g class="x" ${dl(0.1 + i * 0.13)}><path d="${sq(x, y, T, 16)}" fill="${c.sq[0]}"/>`);
    icon(k, name, x + T / 2 - 25, y + 27, 50, dark ? c.sq[4] : c.sq[3]);
    k.text(x + T / 2, y + T - 20, name, { size: name.length > 13 ? 14 : 17, anchor: 'middle', bold: true });
    k.add('</g>');
  });
  return k;
}

function stats(c) {
  const active = data.days.filter((d) => d.count).length, best = Math.max(0, ...data.days.map((d) => d.count));
  // main five first; a zero is swapped for another real number until it grows
  const main = [['commits', data.commits], ['PRs', data.pullRequests], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
  const spare = [['contribs', data.contributions], ['active days', active], ['best day', best]].filter((s) => s[1]);
  const list = main.map((m) => (m[1] ? m : spare.shift() ?? m));
  const k = new Card(630, 420, c, 'GitHub stats: ' + list.map(([l, v]) => `${v} ${l}`).join(', '));
  k.heading('git shortlog').sampleTag();
  const W = 110, B = 19, P = 22, floor = 356;
  list.forEach(([label, v], i) => {
    const x = 40 + i * W, blocks = v ? Math.min(10, Math.max(1, Math.round(Math.log10(v + 1) * 5.6))) : 0;
    k.add(`<path d="${[0, 1, 2].map((b) => sq(x + 22 + b * P, floor, B)).join('')}" fill="${c.sq[0]}"/>`);
    for (let b = 0; b < blocks; b++) {
      const shade = c.sq[Math.min(4, 1 + Math.floor((b / Math.max(1, blocks - 1)) * 3))];
      k.add(`<path class="d" ${dl(0.2 + i * 0.22 + b * 0.11)} d="${[0, 1, 2].map((q) => sq(x + 22 + q * P, floor - (b + 1) * P, B)).join('')}" fill="${shade}"/>`);
    }
    k.text(x + 54, floor - blocks * P - 14, v.toLocaleString('en-US'), { size: 27, bold: true, anchor: 'middle', cls: 'f', delay: 0.4 + i * 0.22 + blocks * 0.11 });
    k.text(x + 54, 400, label, { size: 16, fill: c.sub, anchor: 'middle' });
  });
  return k;
}

function languages(c) {
  const total = Object.values(data.languages).reduce((a, b) => a + b, 0);
  const P = 29, S = 24, gx = 40, gy = 92;
  if (!total) {
    // no code languages on GitHub yet: show the focus as a database drawn in squares
    const f = config.focus;
    const k = new Card(630, 420, c, 'Focus: ' + f.map((x) => `${x.label}, ${x.text}`).join('; '));
    k.heading('cat pipeline.sql');
    const art = ['..######..', '.########.', '.########.', '..........', '.########.', '.########.', '..........', '.########.', '.########.', '..######..'];
    const band = (y) => (y < 3 ? 0 : y < 6 ? 1 : 2), shade = [c.sq[2], c.sq[3], c.sq[4]];
    let empty = '';
    art.forEach((row, y) => [...row].forEach((ch, x) => { const d = sq(gx + x * P, gy + y * P, S); if (ch === '#') k.add(`<path class="p" ${dl(0.2 + band(y) * 0.8 + x * 0.05 + (y % 3) * 0.08)} d="${d}" fill="${shade[band(y)]}"/>`); empty += d; }));
    k.body.splice(2, 0, `<path d="${empty}" fill="${c.sq[0]}"/>`);
    f.forEach((x, i) => {
      const y = gy + 32 + i * 96;
      k.add(`<g class="r" ${dl(0.5 + i * 0.8)}><path d="${sq(362, y - 15, 18)}" fill="${shade[i]}"/>`);
      k.text(392, y, x.label, { size: 23, bold: true });
      k.text(362, y + 32, x.text, { size: 17.5, fill: c.sub });
      k.add('</g>');
    });
    return k;
  }
  let list = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
  if (list.length > 5) list = [...list.slice(0, 4), ['Other', list.slice(4).reduce((s, l) => s + l[1], 0)]];
  const exact = list.map(([, v]) => (v / total) * 100), pct = exact.map(Math.floor);
  exact.map((v, i) => [v - pct[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 100 - pct.reduce((a, b) => a + b, 0)).forEach(([, i]) => pct[i]++);
  const shade = [c.sq[3], c.sq[4], c.sq[2], c.sq[1], c.sub];
  const k = new Card(630, 420, c, 'Languages: ' + list.map(([l], i) => `${l} ${pct[i]}%`).join(', '));
  k.heading('languages').sampleTag();
  let n = 0;
  list.forEach(([l], i) => {
    for (let j = 0; j < pct[i]; j++, n++) k.add(`<path class="p" ${dl(0.1 + n * 0.028)} d="${sq(gx + (n % 10) * P, gy + ((n / 10) | 0) * P, S)}" fill="${shade[i]}"/>`);
    const y = gy + 22 + i * 56;
    k.add(`<g class="r" ${dl(0.3 + i * 0.4)}><path d="${sq(362, y - 15, 18)}" fill="${shade[i]}"/>`);
    k.text(392, y, l.slice(0, 11), { size: 20, bold: true }).text(592, y, pct[i] + '%', { size: 20, fill: c.sub, anchor: 'end' }).add('</g>');
  });
  return k;
}

function streak(c, dark) {
  const days = data.days; let best = [0, 0], run = 0;
  days.forEach((d, i) => { run = d.count ? run + 1 : 0; if (run > best[0]) best = [run, i]; });
  let i = days.length - 1; if (i >= 0 && !days[i].count) i--; // today may still be empty
  const end = i; while (i >= 0 && days[i].count) i--; const cur = end - i;
  const range = (a, b) => (a === b ? fmtDay(days[a].date) : `${fmtDay(days[a].date)} to ${fmtDay(days[b].date)}`);
  const rowsR = [['contributions', data.contributions, 'last 12 months'], ['current streak', cur, cur ? range(i + 1, end) : 'commit to start one'], ['longest streak', best[0], best[0] ? range(best[1] - best[0] + 1, best[1]) : '']];
  const k = new Card(1280, 330, c, 'Contributions: ' + rowsR.map(([l, v, d]) => `${l} ${v} (${d})`).join(', '));
  k.heading('contribution graph').sampleTag();
  const off = new Date(days[0].date + 'T00:00:00Z').getUTCDay(), P = 16.6, S = 13.6, gx = 40, gy = 128;
  const pos = (n) => [gx + Math.floor((n + off) / 7) * P, gy + ((n + off) % 7) * P];
  const weeks = {}; let empty = '', lastM = -9;
  days.forEach((d, n) => {
    const [x, y] = pos(n); empty += sq(x, y, S);
    if (d.level) ((weeks[Math.floor((n + off) / 7)] ??= []).push(`<path d="${sq(x, y, S)}" fill="${c.sq[d.level]}"/>`));
    if (d.date.endsWith('-01') && x - lastM > 45) { k.text(x, gy - 14, new Date(d.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), { size: 16, fill: c.sub }); lastM = x; }
  });
  k.add(`<path d="${empty}" fill="${c.sq[0]}"/>`);
  for (const [w, s] of Object.entries(weeks)) k.add(`<g class="f" ${dl(0.1 + w * 0.035)}>${s.join('')}</g>`);
  const step = Math.min(0.35, 4 / Math.max(1, best[0]));
  for (let n = best[1] - best[0] + 1, q = 0; best[0] && n <= best[1]; n++, q++) { const [x, y] = pos(n); k.add(`<path class="p" ${dl(2.4 + q * step)} d="${sq(x - 1.5, y - 1.5, S + 3)}" fill="${dark ? '#fff' : c.text}"/><path class="p" ${dl(2.5 + q * step)} d="${sq(x + 2, y + 2, S - 4)}" fill="${c.sq[3]}"/>`); }
  k.add(`<path d="${sq(gx, 276, S)}" fill="${dark ? '#fff' : c.text}"/><path d="${sq(gx + 3.5, 279.5, S - 7)}" fill="${c.sq[3]}"/>`).text(gx + 24, 288, 'longest streak', { size: 16, fill: c.sub });
  rowsR.forEach(([l, v, d], r) => {
    const y = 92 + r * 80;
    k.add(`<g class="r" ${dl(0.6 + r * 0.5)}>`).text(962, y + 24, String(v), { size: 42, bold: true, fill: dark ? c.sq[4] : c.sq[3] });
    const x = 962 + Math.max(3, String(v).length) * 42 * CH + 14;
    k.text(x, y + 6, l, { size: 19, bold: true }).text(x, y + 30, d, { size: 15.5, fill: c.sub }).add('</g>');
  });
  return k;
}

function projectsHead(c) {
  const k = new Card(1280, 84, c, 'Projects');
  k.heading('ls ./projects');
  const r = rng(5);
  for (let i = 0; i < 40; i++) k.add(`<path class="p" ${dl(i * 0.05)} d="${sq(1240 - 40 * 19 + i * 19, 34, 15)}" fill="${c.sq[Math.floor(r() * 5)]}"/>`);
  return k;
}

function project(c, p, idx) {
  const k = new Card(630, 270, c, `${p.name}: ${p.description}`);
  const t = idx * 0.15;
  k.add(`<g class="r" ${dl(t)}><path d="${sq(36, 36, 11)}${sq(50, 36, 11)}${sq(36, 50, 11)}" fill="${c.sq[3]}"/><path d="${sq(50, 50, 11)}" fill="${c.sq[2]}"/>`);
  k.text(78, 57, p.name, { size: 25, bold: true }).add('</g>');
  wrap(p.description, 46).slice(0, 3).forEach((l, i) => k.text(36, 106 + i * 30, l, { size: 20, fill: c.sub, cls: 'r', delay: t + 0.3 + i * 0.18 }));
  const y = 232;
  k.add(`<g class="f" ${dl(t + 0.9)}><path d="${sq(36, y - 14, 17)}" fill="${c.sq[3]}"/>`).text(62, y, p.language, { size: 19, bold: true }).add('</g>');
  let x = 62 + p.language.length * 19 * CH + 22;
  p.tags.slice(0, 3).forEach((tag, i) => {
    const w = tag.length * 17 * CH + 24;
    k.add(`<g class="p" ${dl(t + 1.05 + i * 0.15)}><rect x="${n2(x)}" y="${y - 22}" width="${n2(w)}" height="32" rx="7" fill="${c.sq[0]}"/>`).text(x + 12, y, tag, { size: 17 }).add('</g>');
    x += w + 10;
  });
  return k;
}

function link(c, l, idx, dark) {
  const k = new Card(300, 92, c, `${config.fullName} on ${l.label}`);
  k.add(`<g class="p" ${dl(idx * 0.2)}><path d="${sq(22, 22, 48, 10)}" fill="${c.sq[0]}"/>`);
  icon(k, l.label, 33, 33, 26, dark ? c.sq[4] : c.sq[3]);
  k.add('</g>').text(90, 54, l.label, { size: 26, bold: true, cls: 'r', delay: idx * 0.2 + 0.2 });
  return k;
}

function footer(c) {
  const k = new Card(1280, 176, c, 'git push origin main. Everything up-to-date.');
  k.text(40, 54, '$ git push origin main', { size: 22, bold: true, cls: 'f', delay: 0 });
  const N = 60; let empty = '';
  for (let i = 0; i < N; i++) empty += sq(40 + i * 20, 78, 16.5);
  k.add(`<path d="${empty}" fill="${c.sq[0]}"/>`);
  for (let i = 0; i < N; i++) k.add(`<path class="p" ${dl(0.5 + i * 0.045)} d="${sq(40 + i * 20, 78, 16.5)}" fill="${c.sq[1 + Math.min(3, Math.floor((i / N) * 4))]}"/>`);
  k.text(40, 140, 'Everything up-to-date', { size: 22, fill: c.sub, cls: 'f', delay: 3.4 });
  return k;
}

// ---------- write everything ----------
const list = [
  ['header', header], ['about', about], ['stack', stack], ['stats', stats], ['languages', languages], ['streak', streak], ['projects', projectsHead],
  ...config.projects.slice(0, 4).map((p, i) => [`project-${i + 1}`, (c) => project(c, p, i)]),
  ...config.links.filter((l) => l.url).map((l, i) => [`link-${i + 1}`, (c, d) => link(c, l, i, d)]),
  ['footer', footer],
];
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
const alt = {};
for (const [name, draw] of list) for (const mode of ['light', 'dark']) {
  const card = draw(THEMES[themeName][mode], mode === 'dark');
  alt[name] = card.title;
  await writeFile(new URL(`${name}-${mode}.svg`, outDir), await card.svg());
}
const pic = (name, width, url) => {
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt[name])}"></picture>`;
  return url ? `<a href="${esc(url)}">${img}</a>` : img;
};
const pair = (a) => `<p align="center">\n${a.map((x) => '  ' + x).join('\n')}\n</p>`;
const pr = config.projects.slice(0, 4).map((p, i) => pic(`project-${i + 1}`, '49%', p.url));
const readme = [
  '<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->',
  ...['header', 'about', 'stack'].map((n) => pair([pic(n, '100%')])),
  pair([pic('stats', '49%'), pic('languages', '49%')]),
  pair([pic('streak', '100%')]), pair([pic('projects', '100%')]),
  ...[pr.slice(0, 2), pr.slice(2, 4)].filter((x) => x.length).map(pair),
  pair(config.links.filter((l) => l.url).map((l, i) => pic(`link-${i + 1}`, '23%', l.url))),
  pair([pic('footer', '100%')]),
].join('\n\n');
if (!process.env.OUT) await writeFile(new URL('../README.md', here), readme + '\n');
console.log(`Drew ${list.length * 2} cards (${themeName})${sample ? ' with sample data' : ''}.`);
