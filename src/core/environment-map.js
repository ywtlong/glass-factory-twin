// 环境贴图模块(T-005 渲染质量基线):PMREM + RoomEnvironment 生成图像基光照(IBL)
// 作用:为场景内所有 PBR 材质(MeshStandardMaterial)提供真实的环境反射与间接光,
//      钢结构/金属件的质感与立体感显著提升;参数在 config/factory-layout.js ENV.ibl 段集中可调。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ENV } from '../config/factory-layout.js';

export function createEnvironmentMap(scene, renderer) {
  // PMREM 预滤波:把 RoomEnvironment 渲染为环境贴图(含各粗糙度级别的预模糊)
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader(); // 预编译着色器,避免首帧卡顿
  const envScene = new RoomEnvironment();
  const rt = pmrem.fromScene(envScene, ENV.ibl.sigma);
  pmrem.dispose(); // 生成后立即释放 PMREM 资源

  scene.environment = rt.texture; // 全场景 PBR 材质自动获得环境反射
  scene.environmentIntensity = ENV.ibl.intensity; // IBL 强度(0=关闭,1=全量)
  return rt.texture;
}
