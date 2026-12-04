// Petits sons synthétisés à la volée (Web Audio) : aucun fichier, donc aucun droit d'auteur.

let ctx: AudioContext | null = null;
function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Bruit blanc de `duree` secondes. */
function bruit(a: AudioContext, duree: number) {
  const b = a.createBuffer(1, Math.ceil(a.sampleRate * duree), a.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource();
  s.buffer = b;
  return s;
}

/**
 * Bêlement de chèvre : voix en dents de scie avec le chevrotement caractéristique
 * (modulation rapide de hauteur et de volume vers 18 Hz), filtrée par deux formants « è ».
 */
export function beler() {
  const a = audio(), t = a.currentTime, d = 0.9;
  const voix = a.createOscillator();
  voix.type = 'sawtooth';
  voix.frequency.setValueAtTime(420, t);
  voix.frequency.linearRampToValueAtTime(470, t + 0.15);
  voix.frequency.linearRampToValueAtTime(360, t + d);
  const vibrato = a.createOscillator(), profondeur = a.createGain();
  vibrato.frequency.value = 18;
  profondeur.gain.value = 22;
  vibrato.connect(profondeur).connect(voix.frequency);
  const tremolo = a.createOscillator(), amp = a.createGain(), chevrote = a.createGain();
  tremolo.frequency.value = 18;
  amp.gain.value = 0.35;
  chevrote.gain.value = 0.65;
  tremolo.connect(amp).connect(chevrote.gain);
  const enveloppe = a.createGain();
  enveloppe.gain.setValueAtTime(0, t);
  enveloppe.gain.linearRampToValueAtTime(0.32, t + 0.06);
  enveloppe.gain.setValueAtTime(0.28, t + d - 0.25);
  enveloppe.gain.linearRampToValueAtTime(0, t + d);
  const sortie = a.createGain();
  sortie.gain.value = 0.9;
  for (const [f, q] of [[750, 6], [1250, 8]]) {
    const formant = a.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = f;
    formant.Q.value = q;
    voix.connect(formant).connect(chevrote);
  }
  chevrote.connect(enveloppe).connect(sortie).connect(a.destination);
  for (const o of [voix, vibrato, tremolo]) {
    o.start(t);
    o.stop(t + d);
  }
}

/** Coup de carabine : claquement de bruit filtré, très court. */
export function tir() {
  const a = audio(), t = a.currentTime;
  const s = bruit(a, 0.25), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(3000, t);
  f.frequency.exponentialRampToValueAtTime(300, t + 0.2);
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  s.connect(f).connect(g).connect(a.destination);
  s.start(t);
}

/** Cible touchée : petit « pop » qui descend. */
export function touche(pigeon: boolean) {
  const a = audio(), t = a.currentTime;
  const o = a.createOscillator(), g = a.createGain();
  o.type = pigeon ? 'triangle' : 'square';
  o.frequency.setValueAtTime(pigeon ? 900 : 500, t);
  o.frequency.exponentialRampToValueAtTime(pigeon ? 300 : 80, t + 0.25);
  g.gain.setValueAtTime(0.18, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + 0.3);
}
