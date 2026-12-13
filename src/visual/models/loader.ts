import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { MODEL_REGISTRY, type ModelId, type ProceduralFallback } from './registry';

const gltfLoader = new GLTFLoader();
const modelCache = new Map<ModelId, Promise<THREE.Group | null>>();
const resolvedModels = new Map<ModelId, THREE.Group>();

export function countTriangles(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const geometry = node.geometry;
    total += geometry.index
      ? Math.floor(geometry.index.count / 3)
      : Math.floor((geometry.getAttribute('position')?.count ?? 0) / 3);
  });
  return total;
}

/** Loads once, validates triangle budgets and evicts failed assets for retry. */
export function preloadModel(id: ModelId): Promise<THREE.Group | null> {
  const cached = modelCache.get(id);
  if (cached) return cached;

  const spec = MODEL_REGISTRY[id];
  const pending = gltfLoader.loadAsync(spec.path).then(({ scene }) => {
    const triangles = countTriangles(scene);
    if (triangles > spec.maxTriangles) {
      console.warn(`[ModelLoader] ${id}: ${triangles}/${spec.maxTriangles} triangles; procedural fallback retained.`);
      return null;
    }
    const missing = spec.requiredNodes?.filter((name) => !scene.getObjectByName(name)) ?? [];
    if (missing.length) {
      console.warn(`[ModelLoader] ${id}: missing required nodes: ${missing.join(', ')}`);
      return null;
    }
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    resolvedModels.set(id, scene);
    return scene;
  }).catch((error: unknown) => {
    console.warn(`[ModelLoader] Failed to load ${spec.path}; using procedural fallback.`, error);
    modelCache.delete(id);
    return null;
  });
  modelCache.set(id, pending);
  return pending;
}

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

export async function createModel(id: ModelId, fallback?: ProceduralFallback): Promise<THREE.Object3D> {
  const source = await preloadModel(id);
  if (source) return getCachedModel(id)!;
  if (fallback) return fallback(id, MODEL_REGISTRY[id]);
  throw new Error(`Model asset unavailable and no procedural fallback was supplied: ${id}`);
}

export function clearModelCache(): void {
  for (const source of resolvedModels.values()) {
    source.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
  }
  resolvedModels.clear();
  modelCache.clear();
}
