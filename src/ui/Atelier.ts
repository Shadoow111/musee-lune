// Atelier du futur : éditeur voxel 3D pour créer « ta réussite de 2046 ».
// Clic : poser (ou effacer / pipette selon l'outil) · clic droit : effacer · glisser : tourner · molette : zoom.
// Symétrie gauche-droite, annulation (Ctrl+Z), puis « Exposer » : l'œuvre rejoint le musée.

import * as THREE from 'three';
import { N, PALETTE, LONGUEUR_DESC, LONGUEUR_NOM, indice, nbCubes, oeuvreVide, type Oeuvre } from '../systems/Oeuvre';
import { ui } from './Interface';

type Outil = 'poser' | 'effacer' | 'pipette';

export function ouvrirAtelier(depart: Oeuvre | null): Promise<Oeuvre | null> {
  return new Promise((resoudre) => {
    const oeuvre: Oeuvre = depart ? { ...depart, cases: depart.cases.slice() } : oeuvreVide();
    let couleur = 6, outil: Outil = 'poser', symetrie = true;
    const historique: Uint8Array[] = [];

    // ---- Interface
    ui.enDialogue = true;
    const racine = document.createElement('section');
    racine.className = 'atelier';
    racine.setAttribute('role', 'dialog');
    racine.setAttribute('aria-label', 'Atelier du futur');
    racine.innerHTML = `
      <header><h2>Atelier du futur</h2><p>Construis la réussite que tu iras accomplir. Elle sera exposée dans le musée de 2046.</p></header>
      <div class="scene"><p class="aide">Clic : poser · Clic droit : effacer · Glisser : tourner · Molette : zoom</p></div>
      <aside>
        <label>Nom de ta réussite<input class="nom" maxlength="${LONGUEUR_NOM}" placeholder="Ex. : la batterie éternelle"></label>
        <label>Ce qu'elle change pour l'humanité<textarea class="desc" maxlength="${LONGUEUR_DESC}" rows="3" placeholder="Ex. : plus personne ne cherche de prise."></textarea></label>
        <fieldset class="palette"><legend>Couleur</legend></fieldset>
        <fieldset class="outils"><legend>Outil</legend>
          <button type="button" data-outil="poser">Poser</button><button type="button" data-outil="effacer">Effacer</button><button type="button" data-outil="pipette">Pipette</button>
        </fieldset>
        <label class="case"><input type="checkbox" class="symetrie" checked> Symétrie gauche-droite</label>
        <div class="ligne"><button type="button" class="annuler">Annuler (Ctrl+Z)</button><button type="button" class="vider">Tout effacer</button></div>
        <p class="compte"></p>
        <div class="ligne actions"><button type="button" class="quitter">Fermer (Échap)</button><button type="button" class="exposer">Exposer dans le musée</button></div>
      </aside>`;
    document.getElementById('interface')!.append(racine);
    const $ = <T extends HTMLElement>(s: string) => racine.querySelector(s) as T;
    const champNom = $<HTMLInputElement>('.nom'), champDesc = $<HTMLTextAreaElement>('.desc');
    champNom.value = oeuvre.nom;
    champDesc.value = oeuvre.desc;
    const palette = $<HTMLFieldSetElement>('.palette');
    const boutonsCouleur = PALETTE.map((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = p.nom;
      b.setAttribute('aria-label', p.nom);
      b.style.background = `#${p.c.toString(16).padStart(6, '0')}`;
      if (p.lumiere) b.classList.add('lumineux');
      b.addEventListener('click', () => choisirCouleur(i));
      palette.append(b);
      return b;
    });
    const choisirCouleur = (i: number) => {
      couleur = i;
      boutonsCouleur.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
      if (outil === 'pipette') choisirOutil('poser');
    };
    const boutonsOutil = [...racine.querySelectorAll<HTMLButtonElement>('[data-outil]')];
    const choisirOutil = (o: Outil) => {
      outil = o;
      boutonsOutil.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.outil === o)));
    };
    boutonsOutil.forEach((b) => b.addEventListener('click', () => choisirOutil(b.dataset.outil as Outil)));
    choisirCouleur(couleur);
    choisirOutil('poser');
    $<HTMLInputElement>('.symetrie').addEventListener('change', (e) => (symetrie = (e.target as HTMLInputElement).checked));
    $('.annuler').addEventListener('click', () => annuler());
    $('.vider').addEventListener('click', () => {
      memoriser();
      oeuvre.cases.fill(0);
      reconstruire();
    });

    // ---- Scène 3D (son propre rendu, détruit à la fermeture)
    const zone = $('.scene');
    const rendu = new THREE.WebGLRenderer({ antialias: true });
    rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
    rendu.toneMapping = THREE.ACESFilmicToneMapping;
    zone.prepend(rendu.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f1c);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2440, 1.4));
    const soleil = new THREE.DirectionalLight(0xffffff, 1.6);
    soleil.position.set(8, 16, 10);
    scene.add(soleil);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    const orbite = { theta: 0.7, phi: 1.05, r: 24 };
    const cibleCam = new THREE.Vector3(0, N * 0.35, 0);

    // Socle, grille et volume de travail
    const socle = new THREE.Mesh(new THREE.BoxGeometry(N + 1, 0.5, N + 1), new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.8 }));
    socle.position.y = -0.25;
    scene.add(socle);
    const grille = new THREE.GridHelper(N, N, 0x59626c, 0x3a4150);
    grille.position.y = 0.01;
    scene.add(grille);
    const cadre = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(N, N, N)), new THREE.LineBasicMaterial({ color: 0x2fe6ff, transparent: true, opacity: 0.18 }));
    cadre.position.y = N / 2;
    scene.add(cadre);
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(N, N).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
    scene.add(sol);

    // Cubes : un seul maillage instancié
    const cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.98, 0.98), new THREE.MeshStandardMaterial({ roughness: 0.7 }), N * N * N);
    scene.add(cubes);
    let caseDeLInstance: number[] = [];
    const m4 = new THREE.Matrix4(), coul = new THREE.Color();
    const centreCase = (x: number, y: number, z: number, v = new THREE.Vector3()) => v.set(x - N / 2 + 0.5, y + 0.5, z - N / 2 + 0.5);
    function reconstruire() {
      caseDeLInstance = [];
      let n = 0;
      const v = new THREE.Vector3();
      for (let i = 0; i < oeuvre.cases.length; i++) {
        const c = oeuvre.cases[i];
        if (!c) continue;
        const x = i % N, z = Math.floor(i / N) % N, y = Math.floor(i / (N * N));
        m4.setPosition(centreCase(x, y, z, v));
        cubes.setMatrixAt(n, m4);
        coul.setHex(PALETTE[c - 1].c);
        if (PALETTE[c - 1].lumiere) coul.multiplyScalar(1.6);
        cubes.setColorAt(n, coul);
        caseDeLInstance.push(i);
        n++;
      }
      cubes.count = n;
      cubes.instanceMatrix.needsUpdate = true;
      if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
      cubes.computeBoundingSphere();
      const total = nbCubes(oeuvre);
      $('.compte').textContent = `${total} cube${total > 1 ? 's' : ''} sur ${N * N * N} possibles`;
    }

    // Fantôme : où le clic va agir
    const fantome = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.02, 1.02), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
    fantome.visible = false;
    scene.add(fantome);

    // ---- Édition
    function memoriser() {
      historique.push(oeuvre.cases.slice());
      if (historique.length > 60) historique.shift();
    }
    function annuler() {
      const h = historique.pop();
      if (!h) return;
      oeuvre.cases.set(h);
      reconstruire();
    }
    const dedans = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N;
    function ecrire(x: number, y: number, z: number, v: number) {
      oeuvre.cases[indice(x, y, z)] = v;
      if (symetrie) oeuvre.cases[indice(N - 1 - x, y, z)] = v;
    }

    /** Case visée : `pleine` = le cube touché, `libre` = la case voisine où poser. */
    const rayon = new THREE.Raycaster(), souris = new THREE.Vector2();
    function viser(e: PointerEvent) {
      const r = rendu.domElement.getBoundingClientRect();
      souris.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      rayon.setFromCamera(souris, camera);
      const touche = rayon.intersectObjects([cubes, sol])[0];
      if (!touche) return null;
      if (touche.object === cubes && touche.instanceId !== undefined) {
        const i = caseDeLInstance[touche.instanceId];
        const x = i % N, z = Math.floor(i / N) % N, y = Math.floor(i / (N * N));
        const n = touche.face!.normal;
        return { pleine: [x, y, z], libre: [x + Math.round(n.x), y + Math.round(n.y), z + Math.round(n.z)] };
      }
      const x = Math.floor(touche.point.x + N / 2), z = Math.floor(touche.point.z + N / 2);
      return dedans(x, 0, z) ? { pleine: null, libre: [x, 0, z] } : null;
    }

    function agir(e: PointerEvent, droit: boolean) {
      const v = viser(e);
      if (!v) return;
      const o: Outil = droit ? 'effacer' : outil;
      if (o === 'pipette' && v.pleine) {
        const [x, y, z] = v.pleine;
        choisirCouleur(oeuvre.cases[indice(x, y, z)] - 1);
      } else if (o === 'effacer' && v.pleine) {
        memoriser();
        ecrire(v.pleine[0], v.pleine[1], v.pleine[2], 0);
      } else if (o === 'poser' && dedans(v.libre[0], v.libre[1], v.libre[2])) {
        memoriser();
        ecrire(v.libre[0], v.libre[1], v.libre[2], couleur + 1);
      }
      reconstruire();
    }

    // Souris / tactile : un clic agit, un glissé fait tourner
    const toile = rendu.domElement;
    let appui: { x: number; y: number; bouton: number; glisse: boolean } | null = null;
    toile.addEventListener('contextmenu', (e) => e.preventDefault());
    toile.addEventListener('pointerdown', (e) => {
      toile.setPointerCapture(e.pointerId);
      appui = { x: e.clientX, y: e.clientY, bouton: e.button, glisse: false };
    });
    toile.addEventListener('pointermove', (e) => {
      if (appui) {
        const dx = e.clientX - appui.x, dy = e.clientY - appui.y;
        if (!appui.glisse && Math.hypot(dx, dy) > 5) appui.glisse = true;
        if (appui.glisse) {
          orbite.theta -= dx * 0.008;
          orbite.phi = Math.max(0.2, Math.min(1.5, orbite.phi - dy * 0.008));
          appui.x = e.clientX;
          appui.y = e.clientY;
        }
        fantome.visible = false;
        return;
      }
      const v = viser(e);
      const cible = outil === 'poser' ? v?.libre : v?.pleine;
      fantome.visible = !!cible && dedans(cible[0], cible[1], cible[2]);
      if (cible && fantome.visible) {
        centreCase(cible[0], cible[1], cible[2], fantome.position);
        (fantome.material as THREE.MeshBasicMaterial).color.setHex(outil === 'poser' ? PALETTE[couleur].c : outil === 'effacer' ? 0xff3030 : 0xffffff);
      }
    });
    toile.addEventListener('pointerup', (e) => {
      if (appui && !appui.glisse) agir(e, appui.bouton === 2);
      appui = null;
    });
    toile.addEventListener('pointerleave', () => (fantome.visible = false));
    toile.addEventListener('wheel', (e) => {
      e.preventDefault();
      orbite.r = Math.max(12, Math.min(40, orbite.r * (e.deltaY > 0 ? 1.1 : 0.9)));
    }, { passive: false });

    const clavier = (e: KeyboardEvent) => {
      const champ = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === 'Escape') fermer(null);
      else if (!champ && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ') annuler();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', clavier, true);

    // ---- Boucle de rendu de l'atelier
    let actif = true;
    const taille = () => {
      const r = zone.getBoundingClientRect();
      rendu.setSize(r.width, r.height, false);
      rendu.domElement.style.width = '100%';
      rendu.domElement.style.height = '100%';
      camera.aspect = r.width / Math.max(1, r.height);
      camera.updateProjectionMatrix();
    };
    const observateur = new ResizeObserver(taille);
    observateur.observe(zone);
    const boucle = () => {
      if (!actif) return;
      camera.position.set(
        cibleCam.x + orbite.r * Math.sin(orbite.phi) * Math.sin(orbite.theta),
        cibleCam.y + orbite.r * Math.cos(orbite.phi),
        cibleCam.z + orbite.r * Math.sin(orbite.phi) * Math.cos(orbite.theta),
      );
      camera.lookAt(cibleCam);
      rendu.render(scene, camera);
      requestAnimationFrame(boucle);
    };
    taille();
    reconstruire();
    boucle();
    champNom.focus();

    function fermer(resultat: Oeuvre | null) {
      actif = false;
      observateur.disconnect();
      removeEventListener('keydown', clavier, true);
      rendu.dispose();
      rendu.forceContextLoss();
      racine.remove();
      ui.enDialogue = false;
      resoudre(resultat);
    }
    $('.quitter').addEventListener('click', () => fermer(null));
    $('.exposer').addEventListener('click', () => {
      oeuvre.nom = champNom.value.trim() || 'Réussite sans nom';
      oeuvre.desc = champDesc.value.trim();
      if (!nbCubes(oeuvre)) {
        $('.compte').textContent = 'Pose au moins un cube avant d’exposer ton œuvre.';
        return;
      }
      fermer(oeuvre);
    });
    // Pour les tests automatisés
    (window as unknown as { __atelier: unknown }).__atelier = { oeuvre, ecrire, reconstruire, fermer, $ };
  });
}
