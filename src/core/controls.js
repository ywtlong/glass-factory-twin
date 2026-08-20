// 相机控制模块:OrbitControls(轨道控制器,带阻尼惯性)
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createControls(camera, domElement) {
  const controls = new OrbitControls(camera, domElement);
  controls.target.set(0, 4, 0);
  controls.enableDamping = true; // 阻尼,手感平滑
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2.05; // 限制俯仰,防止穿入地下
  return controls;
}
