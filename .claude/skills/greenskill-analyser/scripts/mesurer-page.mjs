#!/usr/bin/env node
// GreenSkill — mesure de la consommation CPU d'une page web (Chrome sans interface, protocole DevTools).
// Usage : node mesurer-page.mjs <url> [secondes=20] [répétitions=3] [chemin de chrome]
// Sortie : temps CPU de script et de tâches (ms par seconde), mémoire JS, images par seconde.
// Nécessite Node 22+ (WebSocket intégré) et Google Chrome.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, secondes = '20', repetitions = '3', cheminChrome] = process.argv.slice(2);
if (!url) {
  console.error('Usage : node mesurer-page.mjs <url> [secondes] [répétitions] [chemin de chrome]');
  process.exit(1);
}
const CHROMES = [cheminChrome, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
const chrome = CHROMES.find((c) => existsSync(c));
if (!chrome) throw new Error('Chrome introuvable : passer son chemin en 4e argument.');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function uneMesure(port) {
  const profil = mkdtempSync(join(tmpdir(), 'greenskill-'));
  const proc = spawn(chrome, ['--headless=new', '--no-first-run', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, '--window-size=1280,720', 'about:blank']);
  let cibles;
  for (let i = 0; i < 40 && !cibles; i++) {
    try { cibles = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await pause(250); }
  }
  const ws = new WebSocket(cibles.find((c) => c.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const attente = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && attente.has(m.id)) { attente.get(m.id)(m.result); attente.delete(m.id); }
  });
  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; attente.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const metriques = async () => Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));

  await cdp('Performance.enable');
  await cdp('Page.navigate', { url });
  await pause(8000); // chargement et stabilisation
  // Compteur d'images par seconde
  await cdp('Runtime.evaluate', { expression: 'window.__images = 0; (function f(){ window.__images++; requestAnimationFrame(f); })();' });
  const a = await metriques();
  const i0 = (await cdp('Runtime.evaluate', { expression: 'window.__images', returnByValue: true })).result.value;
  await pause(Number(secondes) * 1000);
  const b = await metriques();
  const i1 = (await cdp('Runtime.evaluate', { expression: 'window.__images', returnByValue: true })).result.value;
  ws.close();
  proc.kill();
  await pause(500);
  try { rmSync(profil, { recursive: true, force: true }); } catch { /* profil encore verrouillé */ }
  const duree = b.Timestamp - a.Timestamp;
  return {
    scriptMsParS: ((b.ScriptDuration - a.ScriptDuration) / duree) * 1000,
    tacheMsParS: ((b.TaskDuration - a.TaskDuration) / duree) * 1000,
    tasJsMo: b.JSHeapUsedSize / 1048576,
    imagesParS: (i1 - i0) / duree,
  };
}

const mesures = [];
for (let r = 0; r < Number(repetitions); r++) mesures.push(await uneMesure(9400 + r));
const stat = (cle) => {
  const v = mesures.map((m) => m[cle]).sort((x, y) => x - y);
  return { mediane: v[Math.floor(v.length / 2)], min: v[0], max: v[v.length - 1] };
};
const resume = Object.fromEntries(['scriptMsParS', 'tacheMsParS', 'tasJsMo', 'imagesParS'].map((k) => [k, stat(k)]));
console.log(JSON.stringify({ url, secondes: Number(secondes), repetitions: Number(repetitions), resume, mesures }, null, 2));
