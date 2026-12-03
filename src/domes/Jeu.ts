// Ce que le jeu met à disposition des modules de dômes (src/domes/*).
// Chaque dôme installe ses objets, ses interactions et ses actions de dialogue à travers cette interface.

import type * as THREE from 'three';
import type { Carte } from '../world/MapBuilder';
import type { Player } from '../entities/Player';
import type { Anthica } from '../entities/Anthica';
import type { Replique } from '../systems/DialogueManager';

/** Un point du décor avec lequel le joueur peut interagir (touche E). */
export interface Interactif {
  x: number;
  z: number;
  rayon: number;
  texte: string;
  actif: () => boolean;
  agir: () => Promise<void> | void;
}

export interface Jeu {
  racine: THREE.Group;
  carte: Carte;
  joueur: Player;
  anthica: Anthica | null;
  /** Vrai quand le joueur a la main (pas de dialogue ni de cinématique). */
  readonly libre: boolean;

  ajouterInteractif(it: Interactif): void;
  ajouterObstacle(x: number, z: number, r: number): void;
  chaqueImage(f: (dt: number, t: number) => void): void;
  /** Associe une action de dialogue (ex. « calcul ») à une fonction. */
  action(nom: string, f: (valeur: string) => Promise<void> | void): void;

  jouer(id: string): Promise<void>;
  jouerRepliques(repliques: Replique[]): Promise<void>;
  ouvrirPorte(id: string, anime: boolean): Promise<void>;
  etincelles(x: number, y: number, z: number, couleurs: number[], nombre?: number, vy?: number): void;
  creerAnthica(x: number, z: number): Anthica;
  garerMiniFusee(x: number, z: number, angle: number): void;
  majCommandes(): void;
  surGouffre(x: number, z: number): boolean;
  centreDe(cases: [number, number][]): { x: number; z: number };
}
