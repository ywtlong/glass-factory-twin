// 渲染器模块:抗锯齿 + PCF 软阴影 + ACES 色调映射 + sRGB 输出(渲染质量基线 T-005)
import * as THREE from 'three';
import { ENV } from '../config/factory-layout.js';

export function createRenderer() {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance', // 优先独显(集成显卡自动回退),笔记本双显卡场景帧率显著提升
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  // r185 起 PCFSoftShadowMap 已弃用(内部回退 PCFShadowMap 并告警),此处显式使用 PCFShadowMap
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; // 电影级色调映射
  renderer.toneMappingExposure = ENV.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace; // 显式声明 sRGB 输出(默认值,防版本变更)
  // T-056 物理玻璃(transmission)渲染目标:半分辨率采样 —— 全厂玻璃材质共享一次透射
  // 通道(three 按相机复用 transmissionRenderTarget),降采样换性能(肉眼难辨,
  // 60fps 基线保障;精细档位留 T-075 性能档位切换)
  renderer.transmissionResolutionScale = 0.5;
  return renderer;
}
