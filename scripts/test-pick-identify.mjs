// T-149 任意建模组件点击辨识 — 冒烟测试
// 纯逻辑覆盖(src/fx/pick-identify.js,零 DOM 零 WebGL,node 直接运行):
//   ① escapeHtml 转义 / 空值守卫
//   ② findComponentLabel 沿父链取最近语义祖先(默认名视为无名)
//   ③ classifyFloating 漂浮判定(离地 + 非合法高空 + 有体量)
//   ④ makeIdentify 四分支:设备 / 环境设备三要素 / 通用构件取祖先名 / 未标识构件 + 坐标
//   ⑤ sceneAudit 真实 THREE 包围盒普查(着地 / 离地孤儿 / 高空灯 标记正确)
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  escapeHtml, findComponentLabel, classifyFloating, makeIdentify, sceneAudit,
} from '../src/fx/pick-identify.js';

let n = 0;
function ok(cond, msg) { assert.ok(cond, msg); n++; }

// ① escapeHtml
ok(escapeHtml('<a>&"\'') === '&lt;a&gt;&amp;&quot;&#39;', '01 特殊字符转义');
ok(escapeHtml(null) === '', '02 null → 空串');
ok(escapeHtml('正常文本') === '正常文本', '03 普通文本不变');

// ② findComponentLabel
const lab = findComponentLabel({ name: '', parent: { name: '钢化炉加热段', parent: null } });
ok(lab && lab.name === '钢化炉加热段', '04 取最近语义祖先');
ok(findComponentLabel({ name: 'Mesh', parent: null }) === null, '05 默认名视为无名');
ok(findComponentLabel(null) === null, '06 null 安全');

// ③ classifyFloating
ok(classifyFloating('Orphan', 1.2, 0.8) === 1, '07 离地无支撑 → 漂浮');
ok(classifyFloating('顶灯', 5.0, 0.3) === 0, '08 高空灯 → 不判漂浮');
ok(classifyFloating('Box', 0.1, 0.8) === 0, '09 着地 → 不判漂浮');
ok(classifyFloating('Small', 2.0, 0.1) === 0, '10 体量过小 → 不判漂浮');
ok(classifyFloating('钢化炉口热浪', 0.55, 2.0) === 0, '10b 悬浮特效热浪 → 不判漂浮');
ok(classifyFloating('除尘气流粒子', 1.18, 6.0) === 0, '10c 悬浮粒子气流 → 不判漂浮');

// ④ makeIdentify 分支
const fakeFindDev = (o) => (o && o.userData && o.userData.devKey) || null;
const fakeFindAmb = (o) => (o && o.userData && o.userData.ambientKey) || null;
const deviceReg = { cutting: { name: 'CNC 玻璃切割机' } };
const ambientMap = { transfer: { name: '过渡输送机', sub: 'X · 转送', no: 'JJ-09', desc: '转送' } };
const identifyAt = makeIdentify({ findDevKey: fakeFindDev, findAmbientKey: fakeFindAmb, ambientMap, deviceReg });

const d = identifyAt({ userData: { devKey: 'cutting' }, getWorldPosition() {} });
ok(d.kind === 'device' && d.title === 'CNC 玻璃切割机', '11 设备归属 + 中文名');

const a = identifyAt({ userData: { ambientKey: 'transfer' }, getWorldPosition() {} });
ok(a.kind === 'ambient' && a.title === '过渡输送机' && a.sub === 'X · 转送', '12 环境设备三要素');

const g = identifyAt({ name: '', parent: { name: '钢化炉加热段', parent: null }, getWorldPosition(v) { v.set(1, 2, 3); } });
ok(g.kind === 'generic' && g.title === '钢化炉加热段' && g.flagged === false, '13 通用构件取祖先名');

const u = identifyAt({ name: 'Mesh', parent: null, getWorldPosition(v) { v.set(4, 5, 6); } });
ok(u.kind === 'generic' && u.title === '未标识构件' && u.flagged === true && u.position.z === 6, '14 未标识构件 + 世界坐标');

// ⑤ sceneAudit(真实 THREE 包围盒)
const root = new THREE.Group();
const grounded = new THREE.Group(); grounded.name = '厂房地面';
const gm = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10)); gm.position.y = 0.1; grounded.add(gm);
root.add(grounded);
const floater = new THREE.Group(); floater.name = 'OrphanBox';
const fm = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); fm.position.y = 3; floater.add(fm);
root.add(floater);
const light = new THREE.Group(); light.name = '顶灯';
const lm = new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 1)); lm.position.y = 8; light.add(lm);
root.add(light);

const audit = sceneAudit(root);
ok(audit.length === 3, `15 普查 3 个顶层组(实际 ${audit.length})`);
const byName = {}; audit.forEach((r) => { byName[r.name] = r; });
ok(byName['OrphanBox'].floating === 1, '16 离地孤儿 → 漂浮标记');
ok(byName['厂房地面'].floating === 0, '17 着地 → 不漂浮');
ok(byName['顶灯'].floating === 0, '18 高空灯 → 不漂浮');
ok(byName['OrphanBox'].minY > 2 && byName['OrphanBox'].maxY > 3, '19 包围盒坐标正确');

console.log(`✓ test-pick-identify 通过 ${n} 项`);
