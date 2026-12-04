// asset-binder 测试(DT-205 / DT-214):语义根绑定不变性 + 回退码 + 共享几何所有权
// 运行:node scripts/test-asset-binder.mjs
import {
  bindEquipmentAsset,
  mapManifestJoints,
  checkLodJointConsistency,
  createGeometryOwnership,
  BIND_CODE,
} from '../src/core/asset-binder.js';

let pass = 0;
let fail = 0;
function assert(cond, label) {
  if (cond) pass++;
  else { fail++; console.error('  x', label); }
}
function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

// 极简 Object3D 桩:add / traverse / children / parent / userData
function makeNode(name, opts = {}) {
  const node = {
    name,
    visible: opts.visible !== false,
    userData: opts.userData || {},
    children: [],
    parent: null,
    isObject3D: true,
    add(child) {
      if (child === node) throw new Error('不能把对象挂到自己下面');
      child.parent = node;
      node.children.push(child);
      return node;
    },
    traverse(cb) {
      const walk = (n) => {
        cb(n);
        for (const c of n.children || []) walk(c);
      };
      walk(node);
    },
  };
  return node;
}

const SHA = `sha256:${'b'.repeat(64)}`;

function makeManifest(overrides = {}) {
  return {
    schemaVersion: 1,
    assetId: 'tempering_furnace',
    devKey: 'furnace',
    revision: '1.0.0',
    checksum: SHA,
    units: 'm',
    upAxis: 'Y',
    anchor: 'ground_center',
    rootTransform: { translation: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
    lod: [
      {
        level: 0, url: '/assets/furnace/furnace_lod0.glb', maxTriangles: 120000, maxBytes: 12000000,
        joints: ['rearDoor', 'topLift'],
      },
      {
        level: 1, url: '/assets/furnace/furnace_lod1.glb', maxTriangles: 24000, maxBytes: 3000000,
        joints: ['topLift', 'rearDoor'],
      },
      {
        level: 2, url: '/assets/furnace/furnace_lod2.glb', maxTriangles: 6000, maxBytes: 800000,
        joints: ['rearDoor', 'topLift'],
      },
    ],
    joints: {
      topLift: { nodeId: 'joint_top_lift' },
      rearDoor: { nodeId: 'joint_rear_door' },
    },
    pickProxy: 'proxy_furnace',
    layers: ['tempering'],
    materials: { immutable: ['paint_body'], mutable: ['status_lamp', 'fault_glow'] },
    fallback: 'procedural',
    ...overrides,
  };
}

// 视觉根:两个关节节点用 userData.semanticId 标注(不依赖节点名称)
function makeVisualRoot() {
  const root = makeNode('furnaceGltf');
  const topLift = makeNode('nodeA', { userData: { semanticId: 'joint_top_lift' } });
  const rearDoor = makeNode('nodeB', { userData: { semanticId: 'joint_rear_door' } });
  const mesh = makeNode('bodyMesh');
  root.add(topLift);
  root.add(rearDoor);
  root.add(mesh);
  return { root, topLift, rearDoor, mesh };
}

// 设备夹具:eq.root 已挂父(语义根解析走 eq.root)
function makeEquipment(devKey = 'furnace') {
  const scene = makeNode('scene');
  const root = makeNode('furnaceRoot', { userData: { devKey, ambientKey: 'tempering' } });
  scene.add(root);
  const joints = { topLift: makeNode('jointA'), rearDoor: makeNode('jointB') };
  return {
    scene,
    root,
    equipment: { root, devRoot: null, joints, userData: { devKey } },
  };
}

// ---------- 1. 成功绑定 ----------
{
  const { scene, root, equipment } = makeEquipment();
  const visual = makeVisualRoot();
  const loader = {
    calls: 0,
    async load(assetId, level) {
      this.calls += 1;
      return { assetId, level, value: visual.root, fallback: false, fromCache: false };
    },
  };
  const result = await bindEquipmentAsset({ equipment, manifest: makeManifest(), loader });

  assert(result.ok === true && result.code === BIND_CODE.OK, '合法输入绑定成功并返回 OK');
  assert(result.level === 1 && result.loadedFromAsset === true, '默认先绑 LOD1 且来源为真加载');
  assert(loader.calls === 1, 'loader 只被调用一次');
  assert(result.assetId === 'tempering_furnace' && result.devKey === 'furnace', '结果带回 assetId/devKey');

  // ---------- 2. 身份不变(硬约束)----------
  assert(result.identity.rootPreserved === true && equipment.root === root, 'eq.root 引用未变');
  assert(result.identity.devRootPreserved === true && equipment.devRoot === null, 'eq.devRoot 引用未变');
  assert(result.identity.jointsPreserved === true, 'eq.joints 对象引用未变');
  assert(result.identity.userDataPreserved === true, 'equipment.userData 引用未变');
  assert(result.identity.rootParentPreserved === true && root.parent === scene, '语义根父节点仍是场景');
  assert(result.identityOk === true, 'identityOk 汇总为 true');

  // ---------- 3. 外观根挂载与打标 ----------
  assert(visual.root.parent === root, '外观根挂到语义根下');
  assert(visual.root.userData.noMerge === true && visual.root.userData.noInstance === true, '外观根标记 noMerge/noInstance');
  assert(visual.root.userData.assetRole === 'gltfVisual', '外观根标记 assetRole=gltfVisual');
  assert(visual.root.userData.assetId === 'tempering_furnace', '外观根带 assetId');
  assert(visual.mesh.userData.assetLodLevel === 1, '外观根子节点标记 assetLodLevel=1');

  // ---------- 4. joint 映射 ----------
  assert(result.joints.topLift === visual.topLift && result.joints.rearDoor === visual.rearDoor, 'joint 按 semanticId 映射到视觉节点');
  assert(result.missingJoints.length === 0, '成功时没有缺失 joint');
}

// ---------- 5. devKey 不一致 ----------
{
  const { equipment } = makeEquipment('washer');
  const visual = makeVisualRoot();
  const result = await bindEquipmentAsset({
    equipment,
    manifest: makeManifest(),
    loader: { async load() { return { value: visual.root, level: 1, fallback: false }; } },
  });
  assert(result.code === BIND_CODE.MANIFEST_DEVKEY_MISMATCH, 'devKey 不一致返回 MANIFEST_DEVKEY_MISMATCH');
  assert(result.ok === false && result.fallbackApplied === true, '不一致时回退程序化');
  assert(visual.root.parent === null, '回退时外观根未被挂入');
}

// ---------- 6. manifest 非法 ----------
{
  const { equipment } = makeEquipment();
  const bad = makeManifest({ checksum: 'not-a-checksum' });
  const result = await bindEquipmentAsset({ equipment, manifest: bad, visualRoot: makeVisualRoot().root });
  assert(result.code === BIND_CODE.MANIFEST_INVALID, 'checksum 非法返回 MANIFEST_INVALID');
  assert(Array.isArray(result.errors) && result.errors.length > 0, 'MANIFEST_INVALID 带回 errors 明细');
}

// ---------- 7. 加载失败 / 抛错 ----------
{
  const { equipment } = makeEquipment();
  const fallbackResult = await bindEquipmentAsset({
    equipment,
    manifest: makeManifest(),
    loader: { async load() { return { value: null, fallback: true, code: 'ASSET_LOAD_FAILED' }; } },
  });
  assert(fallbackResult.code === BIND_CODE.LOAD_FAILED, 'loader 回退返回 LOAD_FAILED');
  assert(fallbackResult.fallback === 'procedural', '回退语义为 procedural');

  const throwResult = await bindEquipmentAsset({
    equipment,
    manifest: makeManifest(),
    loader: { async load() { throw new Error('404'); } },
  });
  assert(throwResult.code === BIND_CODE.LOAD_FAILED && throwResult.ok === false, 'loader 抛错不 reject,返回 LOAD_FAILED');
}

// ---------- 8. joint 缺失 ----------
{
  const { equipment } = makeEquipment();
  const partial = makeNode('partialGltf');
  partial.add(makeNode('onlyTop', { userData: { semanticId: 'joint_top_lift' } }));
  const result = await bindEquipmentAsset({ equipment, manifest: makeManifest(), visualRoot: partial });
  assert(result.code === BIND_CODE.JOINT_MAPPING_FAILED, '视觉根缺 joint 返回 JOINT_MAPPING_FAILED');
  assert(result.missingJoints.includes('rearDoor'), 'missingJoints 指出缺失的 joint 名');
  assert(partial.parent === null, 'joint 缺失时不挂载外观根');

  const lenient = await bindEquipmentAsset({
    equipment,
    manifest: makeManifest(),
    visualRoot: partial,
    options: { requireJoints: false },
  });
  assert(lenient.ok === true && lenient.missingJoints.includes('rearDoor'), 'requireJoints=false 时允许缺 joint 但如实记录');
}

// ---------- 9. 无 visualRoot 无 loader ----------
{
  const { equipment } = makeEquipment();
  const result = await bindEquipmentAsset({ equipment, manifest: makeManifest() });
  assert(result.code === BIND_CODE.VISUAL_ROOT_MISSING, '无 loader 无 visualRoot 返回 VISUAL_ROOT_MISSING');
}

// ---------- 10. 纯 visualRoot 直绑(不经 loader)----------
{
  const { equipment } = makeEquipment();
  const visual = makeVisualRoot();
  const result = await bindEquipmentAsset({ equipment, manifest: makeManifest(), visualRoot: visual.root });
  assert(result.ok === true && result.loadedFromAsset === false, '直绑 visualRoot 成功且标记非加载来源');
  assert(visual.root.parent === equipment.root, '直绑同样挂到语义根下');
}

// ---------- 11. 设备无效 ----------
{
  const none = await bindEquipmentAsset({ manifest: makeManifest(), visualRoot: makeNode('v') });
  assert(none.code === BIND_CODE.INVALID_EQUIPMENT, '未传设备返回 INVALID_EQUIPMENT');

  const noRoot = await bindEquipmentAsset({ equipment: { joints: {} }, manifest: makeManifest(), visualRoot: makeNode('v') });
  assert(noRoot.code === BIND_CODE.SEMANTIC_ROOT_MISSING, '设备无 root/devRoot 返回 SEMANTIC_ROOT_MISSING');
}

// ---------- 12. 自挂自被拒 ----------
{
  // eq.root 自己就是外观根(语义根被替换的典型错误)
  const scene = makeNode('scene2');
  const root = makeNode('selfRoot', { userData: { devKey: 'furnace' } });
  root.add(makeNode('j1', { userData: { semanticId: 'joint_top_lift' } }));
  root.add(makeNode('j2', { userData: { semanticId: 'joint_rear_door' } }));
  scene.add(root);
  const equipment = { root, devRoot: null, joints: {}, userData: { devKey: 'furnace' } };
  const result = await bindEquipmentAsset({ equipment, manifest: makeManifest(), visualRoot: root });
  assert(result.code === BIND_CODE.BIND_FAILED, '外观根等于语义根时返回 BIND_FAILED');
  assert(result.fallbackApplied === true && root.parent === scene, '拒绝后语义根父节点未被改动');
}

// ---------- 13. LOD joint 集合一致性(数据层直测)----------
{
  const okConsistency = checkLodJointConsistency(makeManifest());
  assert(okConsistency.ok === true && okConsistency.expected.length === 2, '三个 LOD 声明相同 joint 集合视为一致');

  const partialManifest = clone(makeManifest());
  partialManifest.lod[1].joints = ['topLift'];
  const badConsistency = checkLodJointConsistency(partialManifest);
  assert(badConsistency.ok === false && badConsistency.offenders.length === 1, '单个 LOD 少声明 joint 被判定不一致');

  const missingDecl = clone(makeManifest());
  delete missingDecl.lod[2].joints;
  assert(checkLodJointConsistency(missingDecl).ok === false, '部分 LOD 未声明 joints 视为不一致');

  const mapOk = mapManifestJoints(makeManifest(), makeVisualRoot().root);
  assert(mapOk.ok === true && Object.keys(mapOk.joints).length === 2, 'mapManifestJoints 映射出 2 个关节');
  const mapBad = mapManifestJoints(makeManifest(), makeNode('empty'));
  assert(mapBad.ok === false && mapBad.missing.length === 2, '空视觉根导致 2 个 joint 缺失');
}

// ---------- 14. DT-214:共享 geometry 所有权 ----------
{
  let disposedA = 0;
  let disposedB = 0;
  const geoShared = { name: 'shared', dispose() { disposedA += 1; } };
  const geoUnique = { name: 'unique', dispose() { disposedB += 1; } };
  const own = createGeometryOwnership();

  own.own('scene', [geoShared, geoUnique]);
  const exporterOwn = own.own('exporter', [geoShared]);
  assert(exporterOwn.shared === 1, '导出器登记时发现 1 份几何已被场景持有');
  assert(own.refCount(geoShared) === 2 && own.isShared(geoShared) === true, '共享几何引用计数为 2');
  assert(own.ownersOf(geoShared).sort().join(',') === 'exporter,scene', 'ownersOf 列出两个持有者');

  const exporterRelease = own.release('exporter');
  assert(exporterRelease.keep.includes(geoShared) && exporterRelease.dispose.length === 0, '导出器释放只保留不销毁(共享几何不被 dispose)');
  assert(disposedA === 0 && own.refCount(geoShared) === 1, '几何仍存活,引用计数降为 1');

  const sceneRelease = own.release('scene');
  assert(sceneRelease.dispose.length === 2 && disposedA === 1 && disposedB === 1, '最后一个持有者释放时才真正 dispose');
  assert(own.refCount(geoShared) === 0, '全部释放后引用计数归零');

  // 幂等:同一持有者重复登记不叠加计数
  const geoIdem = { dispose() {} };
  const own2 = createGeometryOwnership();
  own2.own('a', [geoIdem]);
  own2.own('a', [geoIdem]);
  assert(own2.refCount(geoIdem) === 1, '同一 owner 重复登记按覆盖处理,计数不叠加');

  let ownThrow = false;
  try { own2.own('', [geoIdem]); } catch { ownThrow = true; }
  assert(ownThrow, 'own 的 ownerKey 为空抛 TypeError');
  let ownThrow2 = false;
  try { own2.own('b', 'not-array'); } catch { ownThrow2 = true; }
  assert(ownThrow2, 'own 的 geometries 非数组抛 TypeError');
}

console.log(`\nasset-binder: ${pass} 通过, ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
