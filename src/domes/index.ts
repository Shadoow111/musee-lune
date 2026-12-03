// Installe le contenu de chaque dôme, dans l'ordre de la visite.
import type { Jeu } from './Jeu';
import * as d2006 from './dome2006';
import * as d2016 from './dome2016';
import * as d2026 from './dome2026';
import * as d2036 from './dome2036';
import * as d2046 from './dome2046';
import * as hub from './hub';
import * as final from './final';

export function installerDomes(jeu: Jeu) {
  [hub, d2006, d2016, d2026, d2036, d2046, final].forEach((d) => d.installer(jeu));
}
