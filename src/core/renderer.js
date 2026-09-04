// 渲染器模块:抗锯齿 + PCF 软阴影 + ACES 色调映射 + sRGB 输出(渲染质量基线 T-005)
import * as THREE from 'three';
import { ENV } from '../config/factory-layout.js';

export function createRenderer(options = {}) {
  const renderer = new THREE.WebGLRenderer({
    // T-196 低配自动降档:弱设备关 MSAA(上下文级抗锯齿在低档直渲染路径下仍会产生填充开销)
    antialias: options.antialias !== false,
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
  // A3 性能度量修正:关闭 info 自动重置。
  // 原因:项目渲染走 EffectComposer(多 pass),three 默认 renderer.info.autoReset=true
  // 会在每次 renderer.render() 后清零统计,导致 __PERF__ 读到的 drawCalls/triangles
  // 只反映最后一个全屏 pass(实测恒为 1/1),完全失真 —— 而 frame 计数不受重置影响
  // (实测 10706),形成"帧数在涨、draw call 恒为 1"的自相矛盾读数。
  // 改为手动管理:每帧渲染前由主循环调用 renderer.info.reset(),统计累积整帧全部 pass。
  renderer.info.autoReset = false;
  return renderer;
}
