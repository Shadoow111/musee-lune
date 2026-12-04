// Arrière-plan : de temps en temps, un missile (sigle radioactif) jaillit de derrière l'horizon,
// depuis l'autre face de la Lune, monte dans le ciel en laissant une traînée de fumée et disparaît vers l'espace.
// Les missiles font partie du ciel : ils suivent la caméra et ne subissent pas la courbure du sol,
// ce qui les fait toujours apparaître au loin, derrière l'horizon. Pour les retirer : ACTIF = false.

import * as THREE from 'three';
import { missile } from './models';
import { sansCourbure } from '../engine/courbure';

export const ACTIF = false;

interface Vol { objet: THREE.Group; p: THREE.Vector3; v: THREE.Vector3; t: number; fumee: number }
interface Bouffee { mesh: THREE.Mesh; vie: number; max: number }

const DISTANCE = 260; // loin derrière l'horizon

export class Missiles {
  groupe = new THREE.Group(); // à placer dans le groupe du ciel (qui suit la caméra)
  private vols: Vol[] = [];
  private bouffees: Bouffee[] = [];
  private prochain = 4;
  private geoBouffee = new THREE.BoxGeometry(1, 1, 1);

  update(dt: number) {
    if (!ACTIF) return;
    if ((this.prochain -= dt) <= 0) {
      this.prochain = 3 + Math.random() * 5;
      this.lancer();
    }
    for (let i = this.vols.length - 1; i >= 0; i--) {
      const v = this.vols[i];
      v.t += dt;
      v.v.y += (8 + v.t * 10) * dt; // il accélère
      v.p.addScaledVector(v.v, dt);
      v.objet.position.copy(v.p);
      // Le nez suit la trajectoire
      v.objet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.v.clone().normalize());
      if ((v.fumee -= dt) <= 0) {
        v.fumee = 0.05;
        this.bouffee(v.p.clone().addScaledVector(v.v.clone().normalize(), -3), v.t < 1.5 ? 0xffb04a : 0xd9d9de);
      }
      if (v.t > 9) {
        v.objet.removeFromParent();
        this.vols.splice(i, 1);
      }
    }
    for (let i = this.bouffees.length - 1; i >= 0; i--) {
      const b = this.bouffees[i];
      b.vie -= dt;
      const k = 1 - b.vie / b.max;
      b.mesh.scale.setScalar(2.5 + k * 8);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
      if (b.vie <= 0) {
        b.mesh.removeFromParent();
        (b.mesh.material as THREE.Material).dispose();
        this.bouffees.splice(i, 1);
      }
    }
  }

  /** Un missile part de derrière l'horizon, quelque part vers le nord. */
  private lancer() {
    const lacet = (Math.random() - 0.5) * 1.2;
    const tangage = -0.72 - Math.random() * 0.06; // juste sous la ligne d'horizon visible
    const dir = new THREE.Vector3(Math.sin(lacet) * Math.cos(tangage), Math.sin(tangage), -Math.cos(lacet) * Math.cos(tangage));
    const objet = missile();
    objet.scale.setScalar(7);
    objet.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = sansCourbure(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }));
    });
    this.groupe.add(objet);
    const p = dir.multiplyScalar(DISTANCE);
    this.vols.push({ objet, p, v: new THREE.Vector3((Math.random() - 0.5) * 6, 12, 0), t: 0, fumee: 0 });
  }

  private bouffee(p: THREE.Vector3, couleur: number) {
    const mesh = new THREE.Mesh(this.geoBouffee, sansCourbure(new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.7, fog: false, depthWrite: false })));
    mesh.position.copy(p);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.groupe.add(mesh);
    this.bouffees.push({ mesh, vie: 2.2, max: 2.2 });
  }
}
