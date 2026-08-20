// 拟真生产数据中枢回归测试(U-02~U-09 数据底座)
// 纯逻辑断言:确定性 / 套料不重叠不越界 / 刀路有效 / 计划装配 / 派生数据。
import assert from 'node:assert';
import {
  mulberry32,
  generateOrders,
  nestPieces,
  rectsToPath,
  walkPath,
  buildCuttingPlan,
  temperParams,
  autoclaveCurve,
  shifts,
  anomalyTemplates,
  qcResult,
  createProductionData,
  DEFAULT_SHEET,
} from '../src/simulation/production-data.js';

let ok = 0;
let fail = 0;
function test(name, fn) {
  try {
    fn();
    ok++;
    console.log(`  ok  - ${name}`);
  } catch (e) {
    fail++;
    console.log(`  FAIL- ${name}\n        ${e.message}`);
  }
}
// 矩形重叠判定(中心坐标)
function overlap(a, b, eps = 1e-4) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 - eps && Math.abs(a.z - b.z) < (a.h + b.h) / 2 - eps;
}

console.log('production-data 回归测试');

// ① 确定性 RNG
test('mulberry32 同 seed 序列一致', () => {
  const a = mulberry32(123);
  const b = mulberry32(123);
  for (let i = 0; i < 8; i++) assert.strictEqual(a(), b(), '同 seed 第' + i + '个值应一致');
});

// ② 订单生成
test('generateOrders 数量/规格/确定性', () => {
  const r1 = mulberry32(20260819);
  const r2 = mulberry32(20260819);
  const o1 = generateOrders(r1, 8);
  const o2 = generateOrders(r2, 8);
  assert.strictEqual(o1.length, 8);
  assert.deepStrictEqual(o1, o2, '同 seed 订单应完全一致');
  for (const o of o1) {
    assert.ok(o.items.length >= 1 && o.items.length <= 3, '每单规格 1~3');
    for (const it of o.items) {
      assert.ok(it.w > 0 && it.h > 0 && it.count >= 1, '规格有效');
      assert.ok(['中空', '夹胶'].includes(o.type), '订单类型合法');
    }
  }
});

// ③ 套料:不重叠、不越界、利用率∈(0,1]
test('nestPieces 不重叠/不越界/利用率合法', () => {
  const r = mulberry32(7);
  const orders = generateOrders(r, 8);
  const order = orders[0];
  const pieces = [];
  for (const it of order.items) for (let k = 0; k < it.count; k++) pieces.push({ w: it.w, h: it.h });
  const sheets = nestPieces(DEFAULT_SHEET, pieces);
  assert.ok(sheets.length >= 1, '至少 1 张板');
  const W = DEFAULT_SHEET.x, H = DEFAULT_SHEET.z;
  for (const s of sheets) {
    // 不越界
    for (const rc of s.rects) {
      assert.ok(Math.abs(rc.x) + rc.w / 2 <= W / 2 + 1e-3, 'X 不越界');
      assert.ok(Math.abs(rc.z) + rc.h / 2 <= H / 2 + 1e-3, 'Z 不越界');
    }
    // 两两不重叠
    for (let i = 0; i < s.rects.length; i++)
      for (let j = i + 1; j < s.rects.length; j++)
        assert.ok(!overlap(s.rects[i], s.rects[j]), `片 ${i} 与 ${j} 不应重叠`);
    // 利用率
    assert.ok(s.utilization > 0 && s.utilization <= 1 + 1e-6, '利用率∈(0,1]');
    assert.ok(Math.abs(s.utilization - s.usedArea / (W * H)) < 1e-3, '利用率自洽');
  }
});

// ④ 刀路生成
test('rectsToPath 顶点/标记合法', () => {
  const sheets = nestPieces(DEFAULT_SHEET, [{ w: 1.8, h: 2.4 }, { w: 1.5, h: 2.1 }]);
  const path = rectsToPath(sheets[0].rects);
  assert.ok(path.length >= 5, '路径非空');
  assert.strictEqual(path[0].cut, false, '首点为空程入场');
  for (const p of path) {
    assert.ok(typeof p.x === 'number' && typeof p.z === 'number', '坐标数值');
    assert.strictEqual(typeof p.cut, 'boolean', 'cut 为布尔');
  }
  // 应至少含一段切割段
  assert.ok(path.some((p) => p.cut), '存在切割段');
});

// ⑤ 刀路行走器
test('walkPath 边界/确定性/切割段', () => {
  const sheets = nestPieces(DEFAULT_SHEET, [{ w: 1.8, h: 2.4 }, { w: 1.5, h: 2.1 }]);
  const path = rectsToPath(sheets[0].rects);
  const p1 = walkPath(3.2, path, 0.2);
  const p2 = walkPath(3.2, path, 0.2);
  assert.deepStrictEqual(p1, p2, '同 t 同结果(确定性)');
  assert.ok(typeof p1.cut === 'boolean', 'cut 布尔');
  // 边界:位置不超出路径包络
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of path) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  assert.ok(p1.x >= minX - 1e-6 && p1.x <= maxX + 1e-6, 'X 在包络内');
  assert.ok(p1.z >= minZ - 1e-6 && p1.z <= maxZ + 1e-6, 'Z 在包络内');
});

// ⑥ 切割计划装配
test('buildCuttingPlan 字段自洽', () => {
  const r = mulberry32(42);
  const order = generateOrders(r, 1)[0];
  const plan = buildCuttingPlan(order, DEFAULT_SHEET);
  assert.ok(plan.path.length > 0, '刀路非空');
  assert.ok(plan.stats.pieces > 0, '片数>0');
  assert.ok(plan.stats.sheetsUsed >= 1, '用板≥1');
  assert.ok(plan.stats.utilization > 0 && plan.stats.utilization <= 1, '综合利用率∈(0,1]');
  assert.ok(typeof plan.tint === 'number', 'tint 为色值');
  assert.ok(plan.sheet.rects.length >= 1, '排版含片');
  assert.strictEqual(plan.order.id, order.id, '订单号一致');
});

// ⑦ 工艺参数
test('temperParams 随厚度变化 / autoclaveCurve 三段', () => {
  const a = temperParams(5);
  const b = temperParams(12);
  assert.ok(b.soakTime > a.soakTime, '厚玻璃加热更久');
  assert.ok(a.quenchPressure > 0 && b.quenchPressure > 0, '风压为正');
  const ac = autoclaveCurve();
  assert.strictEqual(ac.stages.length, 3, '高压釜三段');
  assert.strictEqual(ac.stages[0].from, 0, '升压起点 0');
  assert.strictEqual(ac.stages[2].to, 0, '泄压终点 0');
});

// ⑧ 班制 / 异常 / 质检
test('shifts / anomalyTemplates / qcResult', () => {
  assert.strictEqual(shifts().length, 2, '两班制');
  assert.strictEqual(anomalyTemplates().length, 4, '4 类异常模板');
  const r = mulberry32(99);
  const qc = qcResult(r, { id: 'G-001' });
  assert.strictEqual(typeof qc.pass, 'boolean', '合格布尔');
  assert.ok(qc.pass || qc.defect, '不合格须有缺陷');
});

// ⑨ 数据中枢装配
test('createProductionData 装配 + 换单', () => {
  const pd = createProductionData(20260819);
  assert.strictEqual(pd.orders.length, 8, '生成 8 单');
  assert.ok(pd.plan && pd.plan.path.length > 0, '当前作业有切割计划');
  const other = pd.orders[1];
  const np = pd.setCurrent(other.id);
  assert.strictEqual(pd.currentOrder.id, other.id, '换单生效');
  assert.strictEqual(np.order.id, other.id, '换单返回新 plan');
  // planFor 任意订单
  const pf = pd.planFor(pd.orders[2]);
  assert.ok(pf.path.length > 0, 'planFor 有效');
});

console.log(`\n结果: ${ok} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
