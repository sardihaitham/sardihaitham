// Writes preview.html: the README at GitHub's width, in light/dark and in both color themes.
import { readFile, writeFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const readme = await readFile(new URL('../README.md', here), 'utf8');
const { theme } = JSON.parse(await readFile(new URL('config.json', here), 'utf8'));
const cards = {};
for (const t of ['green', 'red', 'blue']) {
  execFileSync(process.execPath, [fileURLToPath(new URL('render.mjs', here))], { env: { ...process.env, THEME: t, OUT: `data/${t}/` } });
  for (const [, name] of readme.matchAll(/src="profile\/cards\/(.+?)-light\.svg"/g)) for (const m of ['light', 'dark'])
    cards[`${t}/${name}/${m}`] = (await readFile(new URL(`data/${t}/${name}-${m}.svg`, here))).toString('base64');
  await rm(new URL(`data/${t}/`, here), { recursive: true });
}
const body = readme.replace(/<!--.*?-->/s, '').replace(/<picture><source[^>]*><img src="profile\/cards\/(.+?)-light\.svg"([^>]*)><\/picture>/g, '<img data-card="$1"$2>').replace(/<a href/g, '<a target="_blank" rel="noopener" href');
await writeFile(new URL('../preview.html', here), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>GitHub profile preview</title><style>
body{margin:0;font:15px system-ui,sans-serif;background:#0d1117;color:#e6edf3}body.light{background:#fff;color:#1f2328}
nav{position:sticky;top:0;display:flex;gap:8px;justify-content:center;padding:12px;background:inherit;border-bottom:1px solid #8884;z-index:1}
button{font:inherit;color:inherit;background:none;border:1px solid #8886;border-radius:6px;padding:6px 14px;cursor:pointer}button:hover{border-color:currentColor}
main{max-width:846px;margin:auto;padding:24px}main p{margin:0 0 16px}img{max-width:100%;vertical-align:bottom}</style></head><body>
<nav><button id="m"></button><button id="t"></button></nav><main>${body}</main>
<script>const C=${JSON.stringify(cards)};let t=${JSON.stringify(theme)},m='dark';
function draw(){document.body.className=m;document.querySelectorAll('[data-card]').forEach(i=>i.src='data:image/svg+xml;base64,'+C[t+'/'+i.dataset.card+'/'+m]);
document.getElementById('m').textContent='Switch to '+(m=='dark'?'light':'dark')+' mode';document.getElementById('t').textContent='Switch to '+{green:'red',red:'blue',blue:'green'}[t]}
document.getElementById('m').onclick=()=>{m=m=='dark'?'light':'dark';draw()};document.getElementById('t').onclick=()=>{t={green:'red',red:'blue',blue:'green'}[t];draw()};draw()</script></body></html>`);
console.log('Open preview.html in your browser.');
