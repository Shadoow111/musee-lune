// « Ta réussite de 2046 » : l'œuvre voxel que le joueur construit dans le dôme final.
// Elle tient entièrement dans un lien : grille de 12 × 12 × 12 cases, compressée (plages de cases identiques),
// avec son nom et sa description, en base64 dans l'ancre de l'URL. Aucun serveur.

import * as THREE from 'three';
import { Modele } from '../engine/voxel';

export const N = 12;
const CLE = 'musee-lune-oeuvre';
export const LONGUEUR_NOM = 40;
export const LONGUEUR_DESC = 160;

/** Palette de l'atelier : les 3 dernières couleurs sont lumineuses (elles brillent dans le musée). */
export const PALETTE: { c: number; nom: string; lumiere?: boolean }[] = [
  { c: 0xf2f4f7, nom: 'Blanc' }, { c: 0x9aa2ab, nom: 'Gris' }, { c: 0x3a3d44, nom: 'Anthracite' }, { c: 0x1d1a16, nom: 'Noir' },
  { c: 0xe8453c, nom: 'Rouge' }, { c: 0xff8a2a, nom: 'Orange' }, { c: 0xffd23a, nom: 'Jaune' }, { c: 0x45c06a, nom: 'Vert' },
  { c: 0x2a8f5a, nom: 'Vert sapin' }, { c: 0x2a5aa8, nom: 'Bleu' }, { c: 0x7a4f9a, nom: 'Violet' }, { c: 0xd2557a, nom: 'Rose' },
  { c: 0x8a5a30, nom: 'Bois' }, { c: 0x2fe6ff, nom: 'Cyan lumineux', lumiere: true }, { c: 0xffe03a, nom: 'Or lumineux', lumiere: true },
  { c: 0xff3fa4, nom: 'Magenta lumineux', lumiere: true },
];

export interface Oeuvre {
  nom: string;
  desc: string;
  cases: Uint8Array; // 0 : vide ; sinon indice dans PALETTE + 1
}

export const indice = (x: number, y: number, z: number) => x + z * N + y * N * N;
export const oeuvreVide = (): Oeuvre => ({ nom: '', desc: '', cases: new Uint8Array(N * N * N) });
export const nbCubes = (o: Oeuvre) => o.cases.reduce((n, v) => n + (v ? 1 : 0), 0);

/** Texte saisi ou reçu par lien : longueur bornée, sans caractères de contrôle ni chevrons. */
const nettoyer = (s: string, max: number) => s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

export function encoder(o: Oeuvre) {
  const te = new TextEncoder();
  const nom = te.encode(nettoyer(o.nom, LONGUEUR_NOM)).slice(0, 255);
  const desc = te.encode(nettoyer(o.desc, LONGUEUR_DESC)).slice(0, 255);
  const octets: number[] = [1, nom.length, ...nom, desc.length, ...desc];
  // Plages : (longueur 1 à 255, valeur)
  for (let i = 0; i < o.cases.length; ) {
    const v = o.cases[i];
    let n = 1;
    while (i + n < o.cases.length && o.cases[i + n] === v && n < 255) n++;
    octets.push(n, v);
    i += n;
  }
  let bin = '';
  for (const b of octets) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decoder(code: string): Oeuvre | null {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const o = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    if (o[0] !== 1) return null;
    const td = new TextDecoder();
    let p = 1;
    const ln = o[p++], nom = td.decode(o.slice(p, p + ln));
    p += ln;
    const ld = o[p++], desc = td.decode(o.slice(p, p + ld));
    p += ld;
    const cases = new Uint8Array(N * N * N);
    let i = 0;
    while (p + 1 < o.length && i < cases.length) {
      const n = o[p++], v = o[p++];
      if (v > PALETTE.length) return null;
      cases.fill(v, i, Math.min(cases.length, i + n));
      i += n;
    }
    return { nom: nettoyer(nom, LONGUEUR_NOM), desc: nettoyer(desc, LONGUEUR_DESC), cases };
  } catch {
    return null;
  }
}

export function sauver(o: Oeuvre) {
  try {
    localStorage.setItem(CLE, encoder(o));
  } catch {
    /* stockage indisponible : l'œuvre reste exposée jusqu'au rechargement */
  }
}

export function chargerOeuvre(): Oeuvre | null {
  try {
    const c = localStorage.getItem(CLE);
    return c ? decoder(c) : null;
  } catch {
    return null;
  }
}

/** Œuvre reçue par lien (#oeuvre=…), s'il y en a une. */
export function oeuvreDuLien(): Oeuvre | null {
  const m = location.hash.match(/oeuvre=([A-Za-z0-9_-]+)/);
  return m ? decoder(m[1]) : null;
}

export const lienPartage = (o: Oeuvre) => `${location.origin}${location.pathname}#oeuvre=${encoder(o)}`;

/** L'œuvre en voxels, prête à poser sur un socle (posée sur sa base, centrée). */
export function modeleOeuvre(o: Oeuvre) {
  const m = new Modele();
  for (let y = 0; y < N; y++)
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const v = o.cases[indice(x, y, z)];
        if (!v) continue;
        const p = PALETTE[v - 1];
        (p.lumiere ? m.lumiere : m.mat).set(x, y, z, p.c);
      }
  return nbCubes(o) ? m.groupe() : new THREE.Group();
}
