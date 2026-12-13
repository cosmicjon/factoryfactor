import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { MODEL_REGISTRY, type ModelId, type ProceduralFallback } from './registry';

const loader = new GLTFLoader();
const modelCache = new Map<ModelId, Promise<THREE.Group>>();
const resolvedModels = new Map<ModelId, THREE.Group>();

/** Load each GLB once. Failed/missing assets are evicted so a later retry can work. */
export function preloadModel(id: ModelId): Promise<THREE.Group> {
  const cached = modelCache.get(id);
  if (cached) return cached;

  const definition = MODEL_REGISTRY[id];
  const pending = loader.loadAsync(definition.path).then(({ scene }) => {
    scene.traverse((node) => {
      if (node.name === 'role_tint' || node.name === 'sector_tint') {
        node.userData.tintTarget = node.name;
      }
    });
    resolvedModels.set(id, scene);
    return scene;
  }).catch((error: unknown) => {
    modelCache.delete(id);
    throw error;
  });

  modelCache.set(id, pending);
  return pending;
}

/** Synchronous clone access for scene builders; undefined means not loaded yet. */
export function getCachedModel(id: ModelId): THREE.Object3D | undefined {
  const source = resolvedModels.get(id);
  if (!source) return undefined;
  const instance = cloneSkeleton(source);
  instance.scale.set(...MODEL_REGISTRY[id].scale);
  instance.name = id;
  return instance;
}

export async function preloadModels(ids: readonly ModelId[] = Object.keys(MODEL_REGISTRY) as ModelId[]) {
  return Promise.allSettled(ids.map((id) => preloadModel(id)));
}

/** Every placement receives an independent hierarchy; skinned meshes are cloned safely. */
export async function createModel(
  id: ModelId,
  fallback?: ProceduralFallback,
): Promise<THREE.Object3D> {
  const definition = MODEL_REGISTRY[id];
  try {
    const source = await preloadModel(id);
    const instance = cloneSkeleton(source);
    instance.scale.set(...definition.scale);
    instance.name = id;
    return instance;
  } catch {
    if (fallback) return fallback(id, definition);
    throw new Error(`Model asset unavailable and no procedural fallback was supplied: ${id}`);
  }
}

export function clearModelCache() {
  modelCache.clear();
  resolvedModels.clear();
}
