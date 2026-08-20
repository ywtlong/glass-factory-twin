// 相机模块:透视相机,初始机位为全厂鸟瞰视角
import * as THREE from 'three';

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 1000);
  camera.position.set(60, 42, 60);
  return camera;
}
