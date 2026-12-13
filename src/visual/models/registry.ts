import type * as THREE from 'three';

export type ModelCategory = 'environment' | 'machines' | 'vehicles' | 'props' | 'characters' | 'docks';
export type ModelId =
  | 'floor-module' | 'wall-module' | 'dock' | 'pallet-rack'
  | 'production-machine' | 'workbench' | 'laboratory'
  | 'truck' | 'forklift-gas' | 'forklift-electric'
  | 'pallet' | 'box' | 'finance-stack' | 'desk' | 'worker'
  | 'env:wall' | 'env:pillar' | 'env:rack' | 'dock:bay' | 'vehicle:forklift';

export interface ModelDefinition {
  id: ModelId;
  category: ModelCategory;
  path: string;
  scale: readonly [number, number, number];
  pivot: 'bottom-center';
  forward: '+Z';
  maxTriangles: number;
  requiredNodes?: readonly string[];
  fallback: 'procedural';
}

const define = (
  id: ModelId,
  category: ModelCategory,
  file: string,
  maxTriangles = 800,
  requiredNodes?: readonly string[],
): ModelDefinition => ({
  id, category, path: `/models/${category}/${file}.glb`,
  scale: [1, 1, 1], pivot: 'bottom-center', forward: '+Z',
  maxTriangles, requiredNodes, fallback: 'procedural',
});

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
  'env:wall': define('env:wall', 'environment', 'wall_segment', 150, ['wall_segment']),
  'env:pillar': define('env:pillar', 'environment', 'pillar', 150, ['pillar']),
  'env:rack': define('env:rack', 'environment', 'rack_bay', 150, ['rack_bay']),
  'dock:bay': define('dock:bay', 'docks', 'dock', 400, ['dock_platform', 'dock_shelter', 'dock_accent']),
  'vehicle:forklift': define('vehicle:forklift', 'vehicles', 'forklift', 500, ['body', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr', 'mast_carriage', 'cargo_slot']),
};

export type ProceduralFallback = (id: ModelId, definition: ModelDefinition) => THREE.Object3D;
