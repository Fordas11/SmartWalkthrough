import * as THREE from 'three';
import type { Rect } from '../domain/space.ts';

/**
 * WebXR immersive-AR placement.
 *
 * 1. A hit-test reticle follows the real floor; a footprint outline previews the building.
 * 2. Tap to place the entrance threshold on the floor, with the door facing you.
 * 3. Walk (physically) into the building. The landscape is only drawn through the windows
 *    (stencil portal), everything else is your real surroundings.
 */
interface ARHooks {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; world: THREE.Group; overlay: HTMLElement; footprint: Rect;
  onStart: () => void; onEnd: () => void; onState: (state: 'placing' | 'placed') => void;
}

export class ARSession {
  private hooks: ARHooks;
  private session: XRSession | null = null;
  private hitSource: XRHitTestSource | null = null;
  private placing = false;
  private scale = 1;
  private reticle: THREE.Mesh;
  private ghost: THREE.Group;

  constructor(hooks: ARHooks) {
    this.hooks = hooks;

    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.12, 0.16, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.reticle.matrixAutoUpdate = false;
    this.reticle.visible = false;

    // outline of the home + an arrow showing where the door is
    const { x0, x1, z0, z1 } = hooks.footprint;
    const pts = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]].map(([x, z]) => new THREE.Vector3(x, 0.01, z));
    this.ghost = new THREE.Group();
    this.ghost.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x7fe3c1 })));
    this.ghost.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.01, 1.8), new THREE.Vector3(0, 0.01, 0), new THREE.Vector3(0.3, 0.01, 0.5), new THREE.Vector3(0, 0.01, 0), new THREE.Vector3(-0.3, 0.01, 0.5)]),
        new THREE.LineBasicMaterial({ color: 0x7fe3c1 })
      )
    );
    this.ghost.visible = false;
    hooks.scene.add(this.reticle, this.ghost);
  }

  static async supported() {
    try {
      return !!navigator.xr && (await navigator.xr.isSessionSupported('immersive-ar'));
    } catch {
      return false;
    }
  }

  async start() {
    const { renderer, world, overlay, onStart, onState } = this.hooks;
    const session = await navigator.xr!.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['local-floor', 'dom-overlay'],
      domOverlay: { root: overlay },
    });
    this.session = session;
    renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);

    const viewer = await session.requestReferenceSpace('viewer');
    this.hitSource = (await session.requestHitTestSource!({ space: viewer })) ?? null;
    session.addEventListener('select', () => this._place());
    session.addEventListener('end', () => this._cleanup());

    world.visible = false;
    this.placing = true;
    onStart();
    onState('placing');
  }

  end() {
    this.session?.end();
  }

  replace() {
    this.placing = true;
    this.hooks.world.visible = false;
    this.hooks.onState('placing');
  }

  setScale(s: number) {
    this.scale = s;
    this.hooks.world.scale.setScalar(s);
  }

  /** Call once per XR frame. */
  update(frame?: XRFrame) {
    if (!this.placing || !this.hitSource || !frame) return;
    const results = frame.getHitTestResults(this.hitSource);
    const refSpace = this.hooks.renderer.xr.getReferenceSpace()!;
    // take the first level surface facing up: a floor, not a wall or a ceiling
    let pose: XRPose | null | undefined = null;
    for (const r of results) {
      const q = r.getPose(refSpace);
      if (q && q.transform.matrix[5]! > 0.9) { pose = q; break; }
    }
    this.reticle.visible = this.ghost.visible = !!pose;
    if (!pose) return;
    this.reticle.matrix.fromArray(pose.transform.matrix);
    const p = new THREE.Vector3().setFromMatrixPosition(this.reticle.matrix);
    this.ghost.position.copy(p);
    this.ghost.rotation.y = this._yawTowardViewer(p);
    this.ghost.scale.setScalar(this.scale);
  }

  private _yawTowardViewer(p: THREE.Vector3) {
    const cam = this.hooks.renderer.xr.getCamera().position;
    return Math.atan2(cam.x - p.x, cam.z - p.z);
  }

  private _place() {
    if (!this.placing || !this.reticle.visible) return;
    const p = new THREE.Vector3().setFromMatrixPosition(this.reticle.matrix);
    const { world, onState } = this.hooks;
    world.position.copy(p);
    world.rotation.y = this._yawTowardViewer(p);
    world.scale.setScalar(this.scale);
    world.visible = true;
    this.placing = false;
    this.reticle.visible = this.ghost.visible = false;
    onState('placed');
  }

  private _cleanup() {
    const { world, onEnd } = this.hooks;
    this.hitSource?.cancel();
    this.hitSource = null;
    this.session = null;
    this.placing = false;
    this.reticle.visible = this.ghost.visible = false;
    world.position.set(0, 0, 0);
    world.rotation.set(0, 0, 0);
    world.scale.setScalar(1);
    world.visible = true;
    this.scale = 1;
    onEnd();
  }
}
