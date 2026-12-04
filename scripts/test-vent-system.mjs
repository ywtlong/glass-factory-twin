// T-179 车间通风与排烟系统可视化层 —— 纯函数/几何冒烟测试(node 可跑)
// 校验 normalizeVentSystem 配置归一化 + createVentSystem 几何构建(与 VENT 配置契约一致)
import { normalizeVentSystem, createVentSystem } from '../src/fx/vent-system.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

// —— normalizeVentSystem ——
const cfg = {
  enabled: true,
  ventColor: 0x9fb4c4, fanColor: 0x39434c, ductColor: 0x7a8590, stackColor: 0x8a939b, frpColor: 0xbfe0ef, labelColor: 0x9fe6c8,
  ridge: { y: 17, z: -30, zs: [-30, -10, 10, 30], xs: [-48, -34, -20, -6, 8, 22, 36, 50], baseW: 3.2, baseD: 1.7, h: 0.95, louverGap: 0.22 },
  wallFans: [
    { x: -59.6, z: -30, y: 11, face: '+x' },
    { x: -59.6, z: -10, y: 11, face: '+x' },
    { x: 59.6, z: 10, y: 11, face: '-x' },
    { x: 59.6, z: 30, y: 11, face: '-x' },
  ],
  furnaceFlue: { x: 0, z: 7.6, hoodTop: 4.6, roofY: 16.1, stackTop: 21, stackR: 0.32, ductR: 0.26 },
};
const n = normalizeVentSystem(cfg);
ok(n.enabled === true, 'enabled 透传 true');
ok(n.ventColor === 0x9fb4c4 && n.fanColor === 0x39434c, '颜色字段透传(壳体银灰/排风扇深灰)');
ok(n.ridge.y === 17 && n.ridge.zs.length === 4 && n.ridge.zs[1] === -10 && n.ridge.xs.length === 8, '屋脊通风器多脊字段透传(y=17/4 脊线/脊[1]=-10/8 台沿 X)');
ok(n.ridge.baseW === 3.2 && n.ridge.baseD === 1.7, '屋脊基座尺寸透传');
ok(n.wallFans.length === 4, `墙面排风扇 4 台(实际 ${n.wallFans.length})`);
ok(n.wallFans[0].face === '+x' && n.wallFans[3].face === '-x', '排风扇朝向透传(西 +x / 东 -x)');
ok(n.flue.x === 0 && n.flue.z === 7.6 && n.flue.stackTop === 21, '钢化炉排气筒字段透传(同址进气/顶 21)');

// 防御:空配置
const e = normalizeVentSystem(null);
ok(e.enabled === true && e.wallFans.length === 4 && e.flue.stackTop === 21, '空配置回退默认(enabled/排风扇/排气筒)');
ok(e.ridge.xs.length === 8 && e.ridge.y === 17 && e.ridge.zs.length === 4, '空配置屋脊回退默认(8 台/y=17/4 脊线)');

// 防御:非法 y 与非法颜色回退
const bad = normalizeVentSystem({ ventColor: -1, fanColor: 'x', ridge: { y: -5 }, flue: { stackTop: -1 } });
ok(bad.ventColor === 0x9fb4c4 && bad.fanColor === 0x39434c, '非法颜色回退默认');
ok(bad.ridge.y === 17 && bad.flue.stackTop === 21, '非法 y/stackTop 回退默认');

// 防御:非法排风扇过滤
const badd = normalizeVentSystem({ wallFans: [ { x: 1 }, { x: 2, z: 2, y: 11, face: '+x' }, null ] });
ok(badd.wallFans.length === 1, `非法排风扇过滤(剩余 ${badd.wallFans.length})`);

// —— createVentSystem(假 scene,不触 DOM)——
const fakeScene = { added: 0, add(g) { this.added++; this.root = g; } };
const inst = createVentSystem(fakeScene, cfg);
const st = inst.stats;
ok(fakeScene.added === 1, 'createVentSystem 把通风层加入场景(1 次)');
ok(inst.root && inst.root.name === '通风与排烟系统层', '根组名=通风与排烟系统层');
ok(st.ridgeUnits === 8 * 4, `屋脊通风器 8×4=32 台(4 脊线各 8 台,实际 ${st.ridgeUnits})`);
ok(st.wallFans === 4, `墙面排风扇 4 台(实际 ${st.wallFans})`);
ok(st.flues === 1, `钢化炉烟气排放 1 套(实际 ${st.flues})`);
ok(st.parts > 100, `构件总数 > 100(实际 ${st.parts})`);
// 所有构件标记 diagram(拾取辨识读作"通风与排烟系统(示意)"而非漂浮)
let diagramCount = 0, titleOk = 0;
inst.root.traverse((o) => {
  if (o.userData && o.userData.diagram) { diagramCount++; if (o.userData.diagramTitle === '通风与排烟系统(示意)') titleOk++; }
});
ok(diagramCount > 100, `diagram 标记构件 (实际 ${diagramCount})`);
ok(titleOk === diagramCount, '全部 diagram 构件带统一中文标题(拾取辨识一致)');
// 名称含合法高空 token(屋面/风口/风管),场景普查豁免漂浮
let floatSafe = 0;
inst.root.traverse((o) => {
  if (o.name && /(屋面|风口|风管|排气筒)/.test(o.name)) floatSafe++;
});
ok(floatSafe > 0, `构件名含合法高空 token(屋面/风口/风管/排气筒,实际 ${floatSafe})`);

console.log(`---`);
console.log(`test-vent-system: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
