// The 3D scene both the page and the video use.
import { THREE, setOutlinePx } from './look.js';
import { buildWorld } from './world.js';

export function createScene() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);
  scene.fog = new THREE.Fog('#f8f9fb', 100, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a96aa, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(5, 8, 6); scene.add(sun);
  const world = buildWorld(); scene.add(world.root); world.root.updateMatrixWorld(true);
  return { scene, camera, world };
}
/** One frame of 3D state from the numbers and the director. */
export function poseScene(S, sim, dir, { dpr = 1, outlinePx = 0.0022 } = {}) {
  setOutlinePx(outlinePx);
  const d = dir.dist(), f = dir.look().fog ?? 1; S.scene.fog.near = d * 1.7 * f; S.scene.fog.far = d * 4.2 * f; S.world.setFog(S.scene.fog.near, S.scene.fog.far);
  S.world.pose(sim, { ...dir.look(), dpr });
  S.world.root.updateMatrixWorld();
}
