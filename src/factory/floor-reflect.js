// 地坪镜面抛光区(T-061 纹理细节:地坪反射)
// 说明:
//  ① 采用 three/addons/objects/Reflector.js(Mesh 子类):onBeforeRender 钩子用镜像相机
//     把场景渲染到内部 WebGLRenderTarget(512×512 + MSAA 4),再以 textureMatrix 贴回平面,
//     实现"抛光环氧展示区"的真实倒影(钢化炉/风栅/天窗映于地坪);
//  ② 与 T-058 后处理管线兼容:Reflector 内部会保存/恢复 renderer 当前 RT(composer 的
//     HalfFloat RT 不受影响),反射 RT 是"干净"场景图(无 bloom/ao,视觉更真实);
//  ③ 四周加警示黄框(抛光区安全防护提示),边框会被反射(镜面边缘真实);
//  ④ 性能:每次反射 ≈ 一次小分辨率(512²)全场景渲染;FLOOR.reflect.enabled=false 时
//     直接返回 null(退化为普通地坪,低档机兜底)。
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { FLOOR } from '../config/factory-layout.js';

export function createFloorReflect(scene, cfg = FLOOR) {
  const r = cfg.reflect;
  if (!r || !r.enabled) return null;

  const group = new THREE.Group();
  group.name = '镜面抛光区(T-061)';

  // 镜面平面(Reflector):平铺地面,微抬防 z-fighting
  const reflector = new Reflector(new THREE.PlaneGeometry(r.w, r.d), {
    color: r.color,
    textureWidth: r.textureWidth,
    textureHeight: r.textureHeight,
    clipBias: r.clipBias,
    multisample: r.multisample,
  });
  reflector.name = '镜面抛光地面';
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.set(r.x, r.y, r.z);
  group.add(reflector);

  // 四周警示黄框(细长条,顶面略高于反射面 0.002 防 z-fighting)
  const bMat = new THREE.MeshStandardMaterial({
    color: r.border.color,
    roughness: 0.5,
    metalness: 0.2,
    envMapIntensity: 0.5,
  });
  const bw = r.border.w;
  const hx = r.w / 2;
  const hz = r.d / 2;
  const mk = (len, wid, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.012, wid), bMat);
    m.position.set(x, r.y + 0.002, z);
    m.receiveShadow = true;
    group.add(m);
  };
  mk(r.w + 2 * bw, bw, 0, -hz - bw / 2); // 北边
  mk(r.w + 2 * bw, bw, 0, hz + bw / 2); // 南边
  mk(bw, r.d, -hx - bw / 2, 0); // 西边
  mk(bw, r.d, hx + bw / 2, 0); // 东边

  scene.add(group);
  return {
    group,
    reflector,
    snapshot() {
      return {
        enabled: true,
        x: r.x,
        z: r.z,
        w: r.w,
        d: r.d,
        isReflector: reflector.isReflector === true,
        rtWidth: r.textureWidth,
        rtHeight: r.textureHeight,
        borderColor: `#${r.border.color.toString(16).padStart(6, '0')}`,
        childCount: group.children.length,
      };
    },
  };
}
