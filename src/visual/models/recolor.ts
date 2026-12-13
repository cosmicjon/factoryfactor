import * as THREE from 'three';
import { ROLE_COLORS } from '../model';

/** Clone materials before tinting so one worker never changes another worker's color. */
export function recolorModel(
  root: THREE.Object3D,
  options: { role?: keyof typeof ROLE_COLORS; sectorColor?: string },
): void {
  const roleColor = options.role ? ROLE_COLORS[options.role] : undefined;
  const sectorColor = options.sectorColor;

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const tint = node.name === 'role_tint' ? roleColor
      : node.name === 'sector_tint' ? sectorColor
      : undefined;
    if (!tint) return;

    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const recolored = materials.map((source) => {
      const material = source.clone();
      if ('color' in material && material.color instanceof THREE.Color) {
        material.color.set(tint);
      }
      return material;
    });
    node.material = Array.isArray(node.material) ? recolored : recolored[0];
  });
}
