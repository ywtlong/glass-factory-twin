// MP-21(P2 注释级溯源 + 急停国标合规)冒烟测试:
// node scripts/test-p2-provenance.mjs
const ctxStub = {
  fillRect() {}, clearRect() {}, fillText() {}, measureText: () => ({ width: 0 }),
  beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {},
  save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
  putImageData() {},
};
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, toDataURL: () => '' }) };

const THREE = await import('three');
const fs = await import('node:fs');
const { createOperatorConsole, createPushButtonStation } = await import('../src/factory/equipment/operator-console.js');

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-21 过桥溯源锚点(reality-plan §1.2)');
const br = fs.readFileSync('src/factory/equipment/conveyor-bridge.js', 'utf8');
ok(br.includes('docs/reality-upgrade-plan.md §1.2'), '头注释引 reality-plan §1.2');
ok(br.includes('切割-磨边-清洗常连成一线') || br.includes('切割-磨边-清洗'), '含 §1.2 原文要点(切磨洗连线)');
ok(br.includes('输送线连接') && br.includes('过桥'), '含"过桥输送线连接"原文要点(跨行注释,分片段校验)');
ok(br.includes('首尾相接'), '含"首尾相接"原文');
ok(br.includes('docs/modeling-provenance.md'), '含台账路径锚点');

console.log('② MP-21 HMI 溯源锚点(GB/T 16754-2021)');
const oc = fs.readFileSync('src/factory/equipment/operator-console.js', 'utf8');
ok(oc.includes('GB/T 16754-2021'), '头注释引 GB/T 16754-2021');
ok(oc.includes('ISO 13850'), '含等同国际标准 ISO 13850');
ok(oc.includes('黄色背景'), '含"黄色背景"强制项');
ok(oc.includes('0.6m~1.7m'), '含安装高度区间 0.6m~1.7m');
ok(oc.includes('机械锁闩的直接断开原理'), '含机械锁闩直接断开原理');
ok(oc.includes('手动') && oc.includes('复位') && oc.includes('禁止自动复位'), '含手动复位要求(跨行注释,分片段校验)');
ok(oc.includes('IEC 60204-1'), '含 IEC 60204-1 电气设备要求');
ok(oc.includes('docs/modeling-provenance.md'), '含台账路径锚点');

console.log('③ 急停国标合规(结构核验:红致动器 + 黄背景 + 高度区间)');
const scene = new THREE.Scene();
const station = createPushButtonStation({ label: '测试设备' });
scene.add(station);
let red = null, yellow = null;
station.traverse((q) => {
  if (!q.isMesh || !q.material || !q.material.color) return;
  const hex = q.material.color.getHex();
  if (hex === 0xd93a2f && !red) red = q;          // 急停红(estopColor 默认)
  if (hex === 0xf0c419 && !yellow) yellow = q;    // 急停黄背景
});
ok(!!red, '急停红色致动器存在');
ok(!!yellow, '急停黄色背景板存在(GB/T 16754 强制项)');
if (red && yellow) {
  const yRed = red.getWorldPosition(new THREE.Vector3()).y;
  const yYel = yellow.getWorldPosition(new THREE.Vector3()).y;
  ok(Math.abs(yRed - yYel) < 0.02, `红/黄同高(Δ=${Math.abs(yRed - yYel).toFixed(3)}m)`);
  ok(yRed >= 0.6 && yRed <= 1.7, `急停致动器高 ${yRed.toFixed(3)}m 落在规范 0.6~1.7m`);
  const rY = yellow.geometry.parameters.radiusTop || 0;
  const rR = red.geometry.parameters.radiusTop || 0;
  ok(rY > rR, `黄底板半径 ${rY} > 红蘑菇头 ${rR}(背景可见)`);
}

console.log('④ 落地操作台仍可正常构建');
const console1 = createOperatorConsole({ label: '测试设备' });
scene.add(console1);
let n = 0;
console1.traverse((q) => { if (q.isMesh) n += 1; });
ok(n > 5, `操作台构件 ${n} 件(可构建)`);

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
