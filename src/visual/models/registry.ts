import type * as THREE from 'three';

export type ModelCategory = 'environment' | 'machines' | 'vehicles' | 'props' | 'characters';
export type ModelId =
  | 'floor-module' | 'wall-module' | 'dock' | 'pallet-rack'
  | 'production-machine' | 'workbench' | 'laboratory'
  | 'truck' | 'forklift-gas' | 'forklift-electric'
  | 'pallet' | 'box' | 'finance-stack' | 'desk'
  | 'worker';

export interface ModelDefinition {
  id: ModelId;
  category: ModelCategory;
  path: `/models/${ModelCategory}/${string}.glb`;
  /** World scale. Assets are authored at 1 unit = 1 floorPlan metre. */
  scale: readonly [number, number, number];
  /** Required asset origin: centre of the bottom face at y = 0. */
  pivot: 'bottom-center';
  /** Required asset forward axis. */
  forward: '+Z';
  /** CPU Canvas renderer budget, including all visible triangles. */
  maxTriangles: 800;
  fallback: 'procedural';
}

const define = (
  id: ModelId,
  category: ModelCategory,
  file: string,
): ModelDefinition => ({
  id,
  category,
  path: `/models/${category}/${file}.glb`,
  scale: [1, 1, 1],
  pivot: 'bottom-center',
  forward: '+Z',
  maxTriangles: 800,
  fallback: 'procedural',
});

/** Paths are stable public URLs; procedural geometry remains the runtime fallback
 * until the corresponding optimized GLB is committed. */
export const MODEL_REGISTRY: Readonly<Record<ModelId, ModelDefinition>> = {
  'floor-module': define('floor-module', 'environment', 'floor-module'),
  'wall-module': define('wall-module', 'environment', 'wall-module'),
  dock: define('dock', 'environment', 'dock'),
  'pallet-rack': define('pallet-rack', 'environment', 'pallet-rack'),
  'production-machine': define('production-machine', 'machines', 'production-machine'),
  workbench: define('workbench', 'machines', 'workbench'),
  laboratory: define('laboratory', 'machines', 'laboratory'),
  truck: define('truck', 'vehicles', 'truck'),
  'forklift-gas': define('forklift-gas', 'vehicles', 'forklift-gas'),
  'forklift-electric': define('forklift-electric', 'vehicles', 'forklift-electric'),
  pallet: define('pallet', 'props', 'pallet'),
  box: define('box', 'props', 'box'),
  'finance-stack': define('finance-stack', 'props', 'finance-stack'),
  desk: define('desk', 'props', 'desk'),
  worker: define('worker', 'characters', 'worker'),
};

export type ProceduralFallback = (id: ModelId, definition: ModelDefinition) => THREE.Object3D;
