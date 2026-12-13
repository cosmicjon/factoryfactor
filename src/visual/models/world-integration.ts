import * as THREE from 'three';
import { getCachedModel } from './loader';
import type { DockPoint } from '../dock-layout';

export function buildEnvironmentProp(
  id: 'env:wall' | 'env:pillar' | 'env:rack',
  position: { x: number; y?: number; z: number },
  rotationY = 0,
): THREE.Group | null {
  const model = getCachedModel(id);
  if (!model) return null;
  model.position.set(position.x, position.y ?? 0, position.z);
  model.rotation.y = rotationY;
  return model as THREE.Group;
}

export interface DockVisualData {
  number: number;
  color: string;
  point: readonly [number, number];
  street: readonly [number, number];
}

export function buildDockVisual(dock: DockVisualData): THREE.Group | null {
  const model = getCachedModel('dock:bay');
  if (!model) return null;
  const [x, z] = dock.point;
  const [sx, sz] = dock.street;
  model.position.set(x, 0, z);
  model.rotation.y = Math.atan2(sx - x, sz - z);
  const accent = model.getObjectByName('dock_accent');
  accent?.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const cloned = materials.map((material) => {
      const copy = material.clone();
      if ('color' in copy && copy.color instanceof THREE.Color) copy.color.set(dock.color);
      return copy;
    });
    node.material = Array.isArray(node.material) ? cloned : cloned[0];
  });
  return model as THREE.Group;
}
