import * as THREE from 'three';
import { getCachedModel } from './loader';

export interface ForkliftRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  mast: THREE.Object3D | null;
}

const WHEEL_NAMES = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'] as const;

export function createForkliftRig(): ForkliftRig {
  const model = getCachedModel('vehicle:forklift');
  if (model) {
    const wheels = WHEEL_NAMES.map((name) => model.getObjectByName(name))
      .filter((node): node is THREE.Object3D => Boolean(node));
    return { root: model as THREE.Group, wheels, mast: model.getObjectByName('mast_carriage') ?? null };
  }

  const root = new THREE.Group();
  const yellow = new THREE.MeshLambertMaterial({ color: 0xe6a12a });
  const dark = new THREE.MeshLambertMaterial({ color: 0x28343a });
  const steel = new THREE.MeshLambertMaterial({ color: 0x8b9da5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, .72, 1.55), yellow);
  body.position.y = .62; root.add(body);
  const mast = new THREE.Group(); mast.position.set(0, .25, .72); root.add(mast);
  const upright = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.65, .16), steel);
  upright.position.set(0, .85, .35); mast.add(upright);
  const fork = new THREE.Mesh(new THREE.BoxGeometry(.8, .08, .95), steel);
  fork.position.set(0, .12, .65); mast.add(fork);
  const wheelGeometry = new THREE.CylinderGeometry(.22, .22, .16, 10); wheelGeometry.rotateZ(Math.PI / 2);
  const wheels: THREE.Object3D[] = [];
  for (const [x, z] of [[-.52, .48], [.52, .48], [-.52, -.52], [.52, -.52]]) {
    const wheel = new THREE.Mesh(wheelGeometry, dark); wheel.position.set(x, .23, z); root.add(wheel); wheels.push(wheel);
  }
  return { root, wheels, mast };
}

export function updateForkliftRig(
  rig: ForkliftRig,
  x: number,
  z: number,
  heading: number,
  progress: number,
  elapsed: number,
): void {
  rig.root.position.set(x, 0, z);
  rig.root.rotation.y = heading;
  const wheelAngle = elapsed / .22;
  rig.wheels.forEach((wheel) => { wheel.rotation.x = wheelAngle; });
  if (rig.mast) rig.mast.position.y = .25 + Math.max(0, Math.min(1, progress < .15 ? 1 - progress / .15 : progress > .85 ? (progress - .85) / .15 : 0)) * .55;
}

export class ForkliftFleetManager {
  private readonly active = new Map<string, ForkliftRig>();
  constructor(private readonly layer: THREE.Group) {}

  syncPosition(id: string, x: number, z: number, heading: number, progress: number, elapsed: number, loadHeight?: number): void {
    let rig = this.active.get(id);
    if (!rig) { rig = createForkliftRig(); this.active.set(id, rig); this.layer.add(rig.root); }
    updateForkliftRig(rig, x, z, heading, progress, elapsed);
    if(rig.mast && loadHeight!==undefined)rig.mast.position.y=Math.max(0,loadHeight-.06);
  }

  // Keep the vehicle transform and identity when the GLB replaces its placeholder.
  refreshModels(): void {
    for (const rig of this.active.values()) {
      if (rig.root.getObjectByName('cargo_slot')) continue;
      const model = createForkliftRig();
      if (!model.root.getObjectByName('cargo_slot')) continue;
      rig.root.clear();
      rig.root.add(model.root);
      rig.wheels = model.wheels;
      rig.mast = model.mast;
    }
  }

  clear(): void {
    for (const rig of this.active.values()) this.layer.remove(rig.root);
    this.active.clear();
  }
}
