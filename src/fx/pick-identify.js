// 任意建模组件点击辨识 · 纯逻辑(T-149)
// 说明:用户需求"页面上点击的任何一个建模组件都应能显示是什么"—— 既避免观众对
//   漂浮 / 孤立构件的困惑,也把"未标识构件"暴露出来(疑似无效 / 漂浮元素,便于系统化清理)。
//   本模块只做纯逻辑(零 DOM 零副作用,node 冒烟可测);浏览器装配(辨识卡 DOM + 点击事件)
//   在 src/main.js。命中归属:
//     · 设备(devKey)      → 沿用 T-049 设备参数面板(由 main.js 的 handleDevicePick 处理);
//     · 环境设备(ambientKey)→ 返回"名称 + 编号 + 功能"三要素(与 T-125 名称牌同源);
//     · 其余             → 沿父链取最近"有语义名称"的祖先组;无任何名称标记 →
//                          判定"未标识构件"并附世界坐标(便于定位疑似孤立 / 漂浮元素)。
//   另含场景普查 sceneAudit:枚举顶层场景组 + 包围盒,标记"疑似漂浮"组,供自动化 / 人工
//   定位无效漂浮元素。
import * as THREE from 'three';

// 默认名(Three.js 自动命名或无名)—— 这类名不构成"语义标识"
const GENERIC_NAMES = /^(Mesh|Group|Object3D|Scene|Points|Line|LineSegments|Sprite)$/;

// HTML 转义(辨识卡 innerHTML 拼接,防构件名含特殊字符破坏结构)
export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// 沿父链向上取最近"非默认名"祖先(默认名 = Mesh/Group/Object3D/Scene/Points/Line 或空)
export function findComponentLabel(obj) {
  let o = obj;
  while (o) {
    const nm = (o.name || '').trim();
    if (nm && !GENERIC_NAMES.test(nm)) return { name: nm, object: o };
    o = o.parent;
  }
  return null;
}

// 合法高空结构名称(底部离地属正常受力,非漂浮)—— 厂房顶 / 灯 / 管道 / 桥架 / 行车等
const FLOAT_ALLOW = /(灯|管道|桥架|行车|风管|桥|标识|天花|吊顶|屋面|桁架|母线|电缆|线槽|走线|喷淋|风口|烟感|监控|摄像机|指示|牌|棚|母线槽|屋架|采光|天窗|雨棚|卷帘|门|栏|网|辊道|输送|转运|过桥|台)/;
// 合法"悬浮特效"名称(非实体构件,靠离地悬浮呈现工艺语义,非无效漂浮)——
//   热浪(炉口热辐射)/ 粒子(切割火花·磨边水雾·除尘气流)/ 气流 / 火花 / 水雾 / 雾 / 尘 等
const EFFECT_ALLOW = /(热浪|粒子|气流|火花|水雾|特效|尘|浪|雾|辉|光晕|光幕|烟|标签)/;

// 漂浮判定(纯函数,冒烟可测):底部离地 >0.4m 且非合法高空结构 且 非合法悬浮特效 且 有一定体量 → 疑似漂浮
export function classifyFloating(name, minY, sizeY) {
  const n = (name || '').trim();
  if (!(minY > 0.4)) return 0;
  if (FLOAT_ALLOW.test(n)) return 0;
  if (EFFECT_ALLOW.test(n)) return 0;
  if (!(sizeY > 0.3)) return 0;
  return 1;
}

// 工厂:闭合运行期查找函数与登记表,返回 identifyAt(object) —— 纯逻辑与运行期数据解耦,
// 便于 node 冒烟用假登记表断言辨识分支(device / ambient / generic / 未标识)。
export function makeIdentify({ findDevKey, findAmbientKey, ambientMap, deviceReg }) {
  function devName(key) {
    const d = deviceReg && deviceReg[key];
    return d && d.name ? d.name : (key || '');
  }
  return function identifyAt(object) {
    if (!object) return { kind: 'generic', title: '未标识构件', sub: '疑似孤立 / 漂浮元素', flagged: true, position: { x: 0, y: 0, z: 0 } };
    // T-14x 智能连线示意层:连线/箭头/站节点均标记 userData.diagram,点击读作"物流流向示意"而非孤立漂浮
    if (object.userData && object.userData.diagram) {
      return {
        kind: 'diagram',
        title: object.userData.diagramTitle || '智能连线(物流流向示意)',
        sub: object.userData.diagramSub || '玻璃深加工全厂智能连线 · 原片→切割→磨边→钢化→中空/夹胶→成品',
        flagged: false,
        position: { x: 0, y: 0, z: 0 },
      };
    }
    const devKey = findDevKey(object);
    const ambKey = findAmbientKey(object);
    if (devKey) return { kind: 'device', key: devKey, title: devName(devKey), sub: '可点击设备 · 详见左侧参数面板' };
    if (ambKey) {
      const e = (ambientMap && ambientMap[ambKey]) || {};
      return { kind: 'ambient', key: ambKey, title: e.name || ambKey, sub: e.sub || '环境承接设备', no: e.no || '', desc: e.desc || '' };
    }
    const label = findComponentLabel(object);
    const wp = new THREE.Vector3();
    if (typeof object.getWorldPosition === 'function') object.getWorldPosition(wp);
    const pos = { x: +wp.x.toFixed(1), y: +wp.y.toFixed(1), z: +wp.z.toFixed(1) };
    if (label) return { kind: 'generic', title: label.name, sub: '厂房构件', flagged: false, position: pos };
    return { kind: 'generic', title: '未标识构件', sub: '疑似孤立 / 漂浮元素', flagged: true, position: pos };
  };
}

// 场景普查(纯 THREE 数学,零 WebGL,node 可测):枚举顶层场景组 + 包围盒,标记疑似漂浮组
export function sceneAudit(root) {
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  const out = [];
  if (!root || !root.children) return out;
  for (const g of root.children) {
    if (!g || !g.isObject3D) continue;
    box.setFromObject(g);
    if (box.isEmpty()) continue;
    box.getSize(size); box.getCenter(center);
    const name = (g.name || '').trim() || (g.type || 'Object3D');
    out.push({
      name, type: g.type,
      minY: +box.min.y.toFixed(2), maxY: +box.max.y.toFixed(2),
      cx: +center.x.toFixed(1), cz: +center.z.toFixed(1),
      children: g.children ? g.children.length : 0,
      floating: classifyFloating(name, box.min.y, size.y),
    });
  }
  return out;
}
