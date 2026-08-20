// 灯光模块(T-057 环境光照升级):半球环境光 + 主方向光(唯一投影) + 天窗环境光 + 室内补光
// 层次设计:
//   ① hemi 半球光 —— 天光与地面反射的冷暖基调(基础环境亮度);
//   ② sun 主方向光 —— 全厂唯一 castShadow 光源,负责投影与整体日光立体感(阴影质量 T-057 优化:
//      4096 阴影贴图 + 显式 far 裁剪 + PCF 软阴影);
//   ③ 天窗聚光 ×2 —— 模拟阳光透过屋脊两侧天窗采光带洒入厂房(高天窗环境,暖白光带);
//   ④ 工矿灯点光 ×12 —— 让 T-031 灯架真正"照亮"设备区域(室内补光,消除主光死角暗部)。
// 性能:③④ 全部 castShadow=false(无阴影叠加,仅主光承担投影),2928 网格稳 60fps。
import * as THREE from 'three';
import { ENV, ENVDETAILS } from '../config/factory-layout.js';

// 生成工矿灯点光源位置:与 environment-details.js 灯几何同一数据源(ENVDETAILS.light),
// 按 stepMul 抽稀(每 stepMul 盏灯 1 光源),灯位 = 几何灯位,高度 = 灯芯下方 yOffset。
function worklightPositions() {
  const L = ENVDETAILS.light;
  const step = L.axis.step * ENV.indoor.worklight.stepMul;
  const bulbY = L.chordY - L.rodH - L.hoodH + 0.012; // 灯芯 y(与几何一致)
  const y = bulbY - ENV.indoor.worklight.yOffset;
  const pts = [];
  // 中轴列(钢化线上方,奇偶交替 z=±laneZ)
  for (let x = L.axis.from, i = 0; x <= L.axis.to; x += step, i++) {
    pts.push([x, y, i % 2 === 0 ? L.axis.laneZ : -L.axis.laneZ]);
  }
  // 西区列(切割/磨边/中空线上方,滤掉中柱 z=0)
  for (let z = L.west.from; z <= L.west.to; z += step) {
    if (Math.abs(z) > 0.5) pts.push([L.west.x, y, z]);
  }
  return pts;
}

export function createLights(scene) {
  // ① 半球光:模拟天光与地面反射,冷暖互补
  const hemi = new THREE.HemisphereLight(ENV.hemi.sky, ENV.hemi.ground, ENV.hemi.intensity);
  scene.add(hemi);

  // ② 主光:偏暖的阳光,负责投影与立体感(全厂唯一 castShadow 光源)
  const sun = new THREE.DirectionalLight(ENV.sun.color, ENV.sun.intensity);
  sun.position.set(...ENV.sun.position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(ENV.sun.shadowMapSize, ENV.sun.shadowMapSize);
  const b = ENV.sun.shadowBounds;
  sun.shadow.camera.left = b.left;
  sun.shadow.camera.right = b.right;
  sun.shadow.camera.top = b.top;
  sun.shadow.camera.bottom = b.bottom;
  // T-057 阴影质量:显式 far 裁剪(默认 500 过大,深度精度浪费)
  sun.shadow.camera.far = ENV.sun.shadowFar;
  // 偏置参数(防阴影痤疮/条纹),见 config ENV.sun
  sun.shadow.bias = ENV.sun.shadowBias;
  sun.shadow.normalBias = ENV.sun.shadowNormalBias;
  scene.add(sun);

  // ③ 天窗光(高天窗环境):2 盏聚光灯从天窗上方竖直向下,暖白光带洒入厂房
  const skylights = [];
  const sk = ENV.indoor.skylight;
  if (sk.enabled) {
    sk.positions.forEach(([x, y, z]) => {
      const spot = new THREE.SpotLight(sk.color, sk.intensity, sk.distance, sk.angle, sk.penumbra, sk.decay);
      spot.position.set(x, y, z);
      // 光轴竖直向下指向地坪(默认 target 在原点,补偿 x/z 使光束垂直)
      const target = new THREE.Object3D();
      target.position.set(x, sk.targetY, z);
      scene.add(target);
      spot.target = target;
      scene.add(spot);
      skylights.push(spot);
    });
  }

  // ④ 工矿灯补光(室内补光):抽稀点光源照亮设备区域
  const indoorLights = [];
  const wl = ENV.indoor.worklight;
  if (wl.enabled) {
    worklightPositions().forEach(([x, y, z]) => {
      const pl = new THREE.PointLight(wl.color, wl.intensity, wl.distance, wl.decay);
      pl.position.set(x, y, z);
      scene.add(pl);
      indoorLights.push(pl);
    });
  }

  return { hemi, sun, skylights, indoorLights };
}
