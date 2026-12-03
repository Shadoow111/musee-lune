// Clavier : on lit les touches par position physique (event.code).
// KeyW/KeyA/KeyS/KeyD correspondent donc à ZQSD sur un clavier AZERTY et à WASD en QWERTY.

const enfoncees = new Set<string>();
const pressees = new Set<string>();
const BLOQUER = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

const dansUnChamp = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

addEventListener('keydown', (e) => {
  if (dansUnChamp(e)) return; // on tape du texte : le jeu n'écoute pas
  if (BLOQUER.has(e.code)) e.preventDefault();
  if (!e.repeat) pressees.add(e.code);
  enfoncees.add(e.code);
});
addEventListener('keyup', (e) => enfoncees.delete(e.code));
addEventListener('blur', () => enfoncees.clear());

export const clavier = {
  enfoncee: (...codes: string[]) => codes.some((c) => enfoncees.has(c)),
  /** Vrai si la touche vient d'être pressée pendant cette image. */
  pressee: (...codes: string[]) => codes.some((c) => pressees.has(c)),
  /** À appeler à la fin de chaque image. */
  finImage: () => pressees.clear(),

  /** Direction de déplacement demandée (x vers l'est, z vers le sud). */
  direction() {
    let x = 0, z = 0;
    if (this.enfoncee('KeyA', 'ArrowLeft')) x -= 1;
    if (this.enfoncee('KeyD', 'ArrowRight')) x += 1;
    if (this.enfoncee('KeyW', 'ArrowUp')) z -= 1;
    if (this.enfoncee('KeyS', 'ArrowDown')) z += 1;
    const l = Math.hypot(x, z) || 1;
    return { x: x / l, z: z / l };
  },
};
