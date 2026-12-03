// Courbure de la Lune : chaque sommet descend avec le carré de sa distance au point regardé.
// Le sol « tombe » vers l'horizon et on voit l'espace au-dessus, comme sur une petite planète.
//
// On modifie le morceau de shader commun « begin_vertex » : tous les matériaux de Three.js en profitent,
// y compris le calcul des ombres (via customDepthMaterial). Les objets du ciel en sont exclus (SANS_COURBE).

import * as THREE from 'three';

export const COURBURE = {
  uCentreCourbe: { value: new THREE.Vector3() },
  uCourbure: { value: 0.012 },
};

THREE.ShaderChunk.common += `
uniform vec3 uCentreCourbe;
uniform float uCourbure;
`;
THREE.ShaderChunk.begin_vertex += `
#if !defined(SANS_COURBE) && !defined(USE_INSTANCING)
{
  vec4 mondeC = modelMatrix * vec4(transformed, 1.0);
  vec2 dC = mondeC.xz - uCentreCourbe.xz;
  mondeC.y -= dot(dC, dC) * uCourbure;
  transformed = (inverse(modelMatrix) * mondeC).xyz;
}
#endif
`;

/** Hauteur à soustraire en (x, z) : utile pour viser le sol courbé à la souris. */
export function chute(x: number, z: number) {
  const c = COURBURE.uCentreCourbe.value;
  return ((x - c.x) ** 2 + (z - c.z) ** 2) * COURBURE.uCourbure.value;
}

const brancher = (shader: { uniforms: Record<string, THREE.IUniform> }) => Object.assign(shader.uniforms, COURBURE);

/** Matériau de profondeur courbé, pour que les ombres suivent la courbure. */
const profondeur = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
profondeur.onBeforeCompile = brancher;

/** Branche la courbure sur tous les matériaux de la scène (à rappeler quand on ajoute des objets). */
export function courberScene(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.material) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (m.userData.courbe) continue;
      m.userData.courbe = true;
      m.onBeforeCompile = brancher;
      m.needsUpdate = true;
    }
    if (mesh.castShadow && !(mesh as THREE.Mesh).customDepthMaterial) mesh.customDepthMaterial = profondeur;
  });
}

/** Exclut un matériau de la courbure (étoiles, Terre). */
export function sansCourbure(m: THREE.Material) {
  m.defines = { ...(m.defines ?? {}), SANS_COURBE: '' };
  m.userData.courbe = true;
  return m;
}
