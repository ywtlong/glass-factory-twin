// asset-manifest 测试(DT-201):schema 校验 + LOD 规则 + 选级滞回
// 运行:node scripts/test-asset-manifest.mjs
import {
  createAssetManifest,
  validateAssetManifest,
  selectLodByScreen,
  findLod,
  DEFAULT_LOD_THRESHOLDS,
  MANIFEST_ERROR,
} from '../src/core/asset-manifest.js';

let pass = 0;
let fail = 0;
function assert(cond, label) {
  if (cond) pass++;
  else { fail++; console.error('  x', label); }
}
function hasCode(errors, code) {
  return errors.some((e) => e.code === code);
}
function clone(v) {
  return JSON.parse(JSON.stringify(v));
}
function codes(errors) {
  return errors.map((e) => e.code).join(',');
}

// 合法清单基准(对齐 05 文档 3 节 + 03 文档 5 节)
const SHA_A = `sha256:${'a'.repeat(64)}`;
const BASE = {
  schemaVersion: 1,
  assetId: 'tempering_furnace',
  devKey: 'furnace',
  revision: '1.0.0',
  checksum: SHA_A,
  units: 'm',
  upAxis: 'Y',
  anchor: 'ground_center',
  rootTransform: {
    translation: [0, 0, 0],
    rotation: [0, 0, 0, 1],
    scale: [1, 1, 1],
  },
  lod: [
    { level: 2, url: '/assets/furnace/furnace_lod2.glb', maxTriangles: 6000, maxBytes: 800000 },
    { level: 1, url: '/assets/furnace/furnace_lod1.glb', maxTriangles: 24000, maxBytes: 3000000 },
    { level: 0, url: '/assets/furnace/furnace_lod0.glb', maxTriangles: 120000, maxBytes: 12000000 },
  ],
  joints: {
    topLift: { nodeId: 'joint_top_lift' },
    rearDoor: { nodeId: 'joint_rear_door' },
  },
  pickProxy: 'proxy_furnace',
  layers: ['tempering'],
  materials: { immutable: ['paint_body', 'metal_frame'], mutable: ['screen', 'status_lamp', 'fault_glow'] },
  fallback: 'procedural',
};

// ---------- 1. 合法清单 ----------
const r1 = validateAssetManifest(clone(BASE));
assert(r1.ok === true, `合法清单通过(errors: ${codes(r1.errors)})`);
assert(r1.errors.length === 0, `合法清单 0 错误(实测 ${r1.errors.length})`);

// ---------- 2. createAssetManifest 规范化 ----------
const created = createAssetManifest({
  assetId: 'upstacker',
  devKey: 'upstacker',
  checksum: SHA_A,
  lod: clone(BASE.lod),
});
assert(created.schemaVersion === 1, 'createAssetManifest 补 schemaVersion=1');
assert(created.units === 'm' && created.upAxis === 'Y' && created.anchor === 'ground_center',
  'createAssetManifest 补 m/Y/ground_center');
assert(created.revision === '1.0.0', 'createAssetManifest 补 revision');
assert(created.lod[0].level === 0 && created.lod[2].level === 2, 'createAssetManifest 按 level 升序排序 LOD');
assert(JSON.stringify(created.rootTransform.scale) === '[1,1,1]', 'createAssetManifest 补单位 scale');

// ---------- 3. 缺 LOD ----------
const missLod2 = clone(BASE);
missLod2.lod = missLod2.lod.filter((e) => e.level !== 2);
const r3 = validateAssetManifest(missLod2);
assert(r3.ok === false && hasCode(r3.errors, MANIFEST_ERROR.LOD_LEVEL_MISSING), '缺 LOD2 报 LOD_LEVEL_MISSING');
assert(r3.errors.some((e) => e.message.includes('LOD2')), '缺 LOD 错误信息指出 LOD2');

// ---------- 4. 三角面倒挂 ----------
const inverted = clone(BASE);
// 按 level 定位后倒挂:LOD0 最少、LOD2 最多
inverted.lod.find((e) => e.level === 0).maxTriangles = 6000;
inverted.lod.find((e) => e.level === 1).maxTriangles = 24000;
inverted.lod.find((e) => e.level === 2).maxTriangles = 120000;
const r4 = validateAssetManifest(inverted);
assert(hasCode(r4.errors, MANIFEST_ERROR.LOD_TRIANGLES_NOT_DECREASING), '三角面倒挂报 LOD_TRIANGLES_NOT_DECREASING');
assert(r4.errors.filter((e) => e.code === MANIFEST_ERROR.LOD_TRIANGLES_NOT_DECREASING).length === 2,
  '两处倒挂各报一次(LOD0/LOD1 与 LOD1/LOD2)');

// ---------- 5. joint 缺少 nodeId ----------
const noNode = clone(BASE);
delete noNode.joints.rearDoor.nodeId;
const r5 = validateAssetManifest(noNode);
assert(hasCode(r5.errors, MANIFEST_ERROR.JOINT_NODE_MISSING), 'joint 缺 nodeId 报 JOINT_NODE_MISSING');

// ---------- 6. joint 跨 LOD 不一致 ----------
const jointMismatch = clone(BASE);
jointMismatch.lod[2].joints = ['topLift']; // 少一个
jointMismatch.lod[1].joints = ['topLift', 'rearDoor'];
jointMismatch.lod[0].joints = ['topLift', 'rearDoor'];
const r6 = validateAssetManifest(jointMismatch);
assert(hasCode(r6.errors, MANIFEST_ERROR.JOINT_SET_MISMATCH), 'LOD joint 集合不一致报 JOINT_SET_MISMATCH');
const jointPartial = clone(BASE);
jointPartial.lod[0].joints = ['topLift', 'rearDoor'];
const r6b = validateAssetManifest(jointPartial);
assert(hasCode(r6b.errors, MANIFEST_ERROR.JOINT_SET_MISMATCH), '部分 LOD 声明 joints 视为不一致');
const jointOk = clone(BASE);
jointOk.lod.forEach((e) => { e.joints = ['topLift', 'rearDoor']; });
assert(validateAssetManifest(jointOk).ok === true, '全 LOD 声明一致 joints 时通过');

// ---------- 7. checksum 格式 ----------
const badSum = clone(BASE);
badSum.checksum = 'sha256:xyz';
const r7 = validateAssetManifest(badSum);
assert(hasCode(r7.errors, MANIFEST_ERROR.CHECKSUM_FORMAT), 'checksum 短/非十六进制报 CHECKSUM_FORMAT');
const md5 = clone(BASE);
md5.checksum = `md5:${'a'.repeat(32)}`;
assert(hasCode(validateAssetManifest(md5).errors, MANIFEST_ERROR.CHECKSUM_FORMAT), '非 sha256 前缀报 CHECKSUM_FORMAT');

// ---------- 8. 绝对 URL ----------
for (const bad of [
  'https://cdn.example.com/furnace_lod0.glb',
  'file:///C:/assets/furnace_lod0.glb',
  'C:/assets/furnace_lod0.glb',
  '//cdn.example.com/furnace_lod0.glb',
  '\\\\nas\\share\\furnace_lod0.glb',
  '/assets/../secret/furnace.glb',
]) {
  const m = clone(BASE);
  m.lod[2].url = bad;
  const r = validateAssetManifest(m);
  assert(hasCode(r.errors, MANIFEST_ERROR.ASSET_URL_ABSOLUTE), `绝对/穿越路径被拒:${bad}`);
}
const relative = clone(BASE);
relative.lod.forEach((e, i) => { e.url = `assets/furnace/lod${e.level}-v1.glb`; });
assert(validateAssetManifest(relative).ok === true, '同源相对路径通过');

// ---------- 9. 单位/轴/锚点 ----------
const mm = clone(BASE);
mm.units = 'mm';
assert(hasCode(validateAssetManifest(mm).errors, MANIFEST_ERROR.UNITS_INVALID), 'units=mm 报 UNITS_INVALID');
const zUp = clone(BASE);
zUp.upAxis = 'Z';
assert(hasCode(validateAssetManifest(zUp).errors, MANIFEST_ERROR.UP_AXIS_INVALID), 'upAxis=Z 报 UP_AXIS_INVALID');
const badAnchor = clone(BASE);
badAnchor.anchor = 'center_of_mass';
assert(hasCode(validateAssetManifest(badAnchor).errors, MANIFEST_ERROR.ANCHOR_INVALID), '未知 anchor 报 ANCHOR_INVALID');
const badQuat = clone(BASE);
badQuat.rootTransform.rotation = [0, 0, 0, 2];
assert(hasCode(validateAssetManifest(badQuat).errors, MANIFEST_ERROR.ROOT_TRANSFORM_INVALID), '非单位四元数报 ROOT_TRANSFORM_INVALID');

// ---------- 10. 集合唯一性 ----------
const dupAsset = clone(BASE);
const dupDev = clone(BASE);
dupDev.assetId = 'other_asset';
const r10 = validateAssetManifest([clone(BASE), dupAsset, dupDev]);
assert(hasCode(r10.errors, MANIFEST_ERROR.ASSET_ID_DUPLICATE), 'assetId 重复报 ASSET_ID_DUPLICATE');
assert(hasCode(r10.errors, MANIFEST_ERROR.DEV_KEY_DUPLICATE), 'devKey 重复报 DEV_KEY_DUPLICATE');
const uniquePair = validateAssetManifest([clone(BASE), { ...clone(BASE), assetId: 'quench_section', devKey: 'quench' }]);
assert(uniquePair.ok === true, 'assetId/devKey 均唯一时通过');

// ---------- 11. 材质槽冲突 / fallback ----------
const clash = clone(BASE);
clash.materials.mutable = ['screen', 'paint_body'];
assert(hasCode(validateAssetManifest(clash).errors, MANIFEST_ERROR.MATERIAL_SLOT_CONFLICT), '同一材质槽既 immutable 又 mutable 报冲突');
const badFallback = clone(BASE);
badFallback.fallback = 'gltf';
assert(hasCode(validateAssetManifest(badFallback).errors, MANIFEST_ERROR.FALLBACK_INVALID), 'fallback 非法报 FALLBACK_INVALID');

// ---------- 12. createAssetManifest 抛错带 errors ----------
let thrown = null;
try {
  createAssetManifest({ assetId: 'x', devKey: 'x', checksum: 'sha256:short', lod: [] });
} catch (e) {
  thrown = e;
}
assert(thrown !== null, 'createAssetManifest 非法输入抛错');
assert(thrown && thrown.code === 'ASSET_MANIFEST_INVALID', '抛错 code=ASSET_MANIFEST_INVALID');
assert(thrown && Array.isArray(thrown.errors) && thrown.errors.length > 0, '抛错携带 errors 明细');

// ---------- 13. findLod ----------
assert(findLod(BASE, 1).maxTriangles === 24000, 'findLod 取 LOD1 三角面上限');
assert(findLod(BASE, 5) === null, 'findLod 不存在档位返回 null');

// ---------- 14. selectLodByScreen:基础分档 ----------
const pick = (i) => selectLodByScreen(i);
assert(pick({ screenHeight: 0.5 }).level === 0, '屏幕高度 50% → LOD0');
assert(pick({ screenHeight: 0.2 }).level === 1, '屏幕高度 20% → LOD1');
assert(pick({ screenHeight: 0.05 }).level === 2, '屏幕高度 5% → LOD2');
assert(pick({ screenHeight: 0.02, distanceM: 9 }).level === 0, '距离 9m → LOD0(近距优先)');
assert(pick({ screenHeight: 0.02, distanceM: 25 }).level === 2, '距离 25m + 高度 2% → LOD2');

// ---------- 15. 边界值 ----------
assert(pick({ screenHeight: 0.35 }).level === 1, '屏幕高度恰 35% 归 LOD1(>35% 才是 LOD0)');
assert(pick({ screenHeight: 0.351 }).level === 0, '屏幕高度 35.1% → LOD0');
assert(pick({ screenHeight: 0.12 }).level === 1, '屏幕高度恰 12% 归 LOD1');
assert(pick({ screenHeight: 0.119 }).level === 2, '屏幕高度 11.9% → LOD2');
assert(pick({ screenHeight: 0.05, distanceM: DEFAULT_LOD_THRESHOLDS.nearDistanceM }).level === 2,
  '距离恰 10m 不触发近距 LOD0');
assert(pick({ screenHeight: 0.05, distanceM: 9.99 }).level === 0, '距离 9.99m 触发近距 LOD0');

// ---------- 16. 滞回 ----------
const h = DEFAULT_LOD_THRESHOLDS.hysteresis; // 0.15
const stayHigh = pick({ screenHeight: 0.37, currentLevel: 1, dwellMs: 1000 });
assert(stayHigh.level === 1 && stayHigh.reason === 'hysteresis',
  `LOD1 在 37% 处保持(升档需 >${(0.35 * (1 + h)).toFixed(4)})`);
assert(pick({ screenHeight: 0.41, currentLevel: 1, dwellMs: 1000 }).level === 0, '屏幕高度 41% → 升到 LOD0');
const stayLow = pick({ screenHeight: 0.32, currentLevel: 0, dwellMs: 1000 });
assert(stayLow.level === 0 && stayLow.reason === 'hysteresis', 'LOD0 在 32% 处保持(降档需 <=29.75%)');
assert(pick({ screenHeight: 0.29, currentLevel: 0, dwellMs: 1000 }).level === 1, '屏幕高度 29% → 降到 LOD1');
const stayMid = pick({ screenHeight: 0.125, currentLevel: 2, dwellMs: 1000 });
assert(stayMid.level === 2, 'LOD2 在 12.5% 处保持(升档需 >13.8%)');
assert(pick({ screenHeight: 0.14, currentLevel: 2, dwellMs: 1000 }).level === 1, '屏幕高度 14% → 升到 LOD1');
assert(pick({ screenHeight: 0.105, currentLevel: 1, dwellMs: 1000 }).level === 1, 'LOD1 在 10.5% 处保持');
assert(pick({ screenHeight: 0.10, currentLevel: 1, dwellMs: 1000 }).level === 2, '屏幕高度 10% → 降到 LOD2');

// ---------- 17. 最小驻留 ----------
const dwellBlock = pick({ screenHeight: 0.6, currentLevel: 2, dwellMs: 100 });
assert(dwellBlock.level === 2 && dwellBlock.reason === 'dwell', '驻留 100ms < 300ms 不切档');
assert(pick({ screenHeight: 0.6, currentLevel: 2, dwellMs: 300 }).level === 0, '驻留满 300ms 允许切到 LOD0');
assert(dwellBlock.changed === false, '驻留锁定档位 changed=false');
const changedFlag = pick({ screenHeight: 0.6, currentLevel: 1, dwellMs: 800 });
assert(changedFlag.changed === true && changedFlag.previousLevel === 1, '切档标记 changed=true 且保留 previousLevel');

// ---------- 18. 预取提示 ----------
const pf1 = pick({ screenHeight: 0.25, distanceM: 30 });
assert(pf1.level === 1 && pf1.prefetchLevels.includes(0), 'LOD1 在 25% 处提示预取 LOD0');
const pf2 = pick({ screenHeight: 0.09, distanceM: 30 });
assert(pf2.level === 2 && pf2.prefetchLevels.includes(1), 'LOD2 在 9% 处提示预取 LOD1');
const pf3 = pick({ screenHeight: 0.02, distanceM: 30 });
assert(!pf3.prefetchLevels.includes(1) && !pf3.prefetchLevels.includes(0), 'LOD2 远景不预取任何档位');
const pf4 = pick({ screenHeight: 0.5, distanceM: 30 });
assert(pf4.level === 0 && pf4.prefetchLevels.length === 0, '已在 LOD0 时无预取');

// ---------- 19. 非法输入 ----------
let typeErr = false;
try { selectLodByScreen({ screenHeight: Number.NaN }); } catch { typeErr = true; }
assert(typeErr, 'screenHeight=NaN 抛 TypeError');
let typeErr2 = false;
try { selectLodByScreen(); } catch { typeErr2 = true; }
assert(typeErr2, '缺参抛 TypeError');

// ---------- 20. 自定义阈值 ----------
const custom = selectLodByScreen({ screenHeight: 0.5, thresholds: { lod0Screen: 0.6 } });
assert(custom.level === 1, '自定义先验阈值 0.6 时 50% 归 LOD1');

console.log(`\nasset-manifest: ${pass} 通过, ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
