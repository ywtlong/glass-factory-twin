// 场景模块:场景、天空环境色、雾(大气透视)
import * as THREE from 'three';
import { ENV } from '../config/factory-layout.js';

export function createScene() {
  const scene = new THREE.Scene();
  // 天空环境色:工业冷灰蓝,与雾色一致,远处景物渐隐融入背景
  scene.background = new THREE.Color(ENV.skyColor);
  scene.fog = new THREE.Fog(ENV.skyColor, ENV.fog.near, ENV.fog.far);
  return scene;
}
