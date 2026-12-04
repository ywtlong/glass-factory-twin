// pick-proxy 测试(DT-206):代理注册表 + 语义拾取合并排序 + 隐藏层剔除
// 运行:node scripts/test-pick-proxy.mjs
import {
  createPickProxyRegistry,
  pickSemanticScene,
  createPickMiss,
  isVisibleDeep,
  resolveDevKeyByWalk,
  PICK_SOURCE,
} from '../src/core/pick-proxy.js';

let pass = 0;
let fail = 0;
function assert(cond, label) {
  if (cond) pass++;
  else { fail++; console.error('  x', label); }
}

// 极简 Object3D 桩:只需要 visible / userData / children / parent / add
function makeNode(name, opts = {}) {
  const node = {
    name,
    visible: opts.visible !== false,
    userData: opts.userData || {},
    children: [],
    parent: null,
    isMesh: opts.isMesh === true,
    isObject3D: true,
  };
  if (opts.isInstancedMesh) node.isInstancedMesh = true;
  node.add = (child) => {
    if (child === node) throw new Error('object 不能作为自身子节点');
    child.parent = node;
    node.children.push(child);
    return node;
  };
  return node;
}

function makeGroup(name, opts = {}) {
  const group = makeNode(name, opts);
  group.isMesh = false;
  return group;
}

// 收集目标及其子孙,模拟 recursive raycast 的命中集合
function collectTree(obj, out = []) {
  out.push(obj);
  for (const child of obj.children || []) collectTree(child, out);
  return out;
}

// 假 raycaster:hits 里声明期望命中,按 targets 子树过滤
function makeRaycaster(hits) {
  return {
    calls: 0,
    intersectObjects(targets) {
      this.calls += 1;
      const allowed = new Set();
      for (const t of targets) for (const n of collectTree(t)) allowed.add(n);
      return hits.filter((h) => allowed.has(h.object));
    },
  };
}

// ---------- 1. 注册表基本行为 ----------
const reg = createPickProxyRegistry();
const furnaceBody = makeGroup('furnaceBody', { userData: { devKey: 'furnace' } });
const handle = reg.register({ devKey: 'furnace', partId: 'body', object: furnaceBody });
assert(handle.devKey === 'furnace' && handle.partId === 'body', 'register 返回含 devKey/partId 的句柄');
assert(reg.size() === 1, '注册后 size=1');
assert(reg.get(handle).object === furnaceBody, 'get(handle) 取回代理对象');

let regThrow = false;
try { reg.register({ partId: 'x', object: furnaceBody }); } catch { regThrow = true; }
assert(regThrow, '缺少 devKey 注册抛 TypeError');

const batch = reg.registerMany([
  { devKey: 'furnace', partId: 'door', object: makeGroup('doorProxy') },
  { devKey: 'washer', partId: 'body', object: makeGroup('washerProxy') },
]);
assert(batch.length === 2 && reg.size() === 3, 'registerMany 注册 2 条,总 size=3');

// ---------- 2. 可见列表与层过滤 ----------
const hiddenProxy = makeGroup('hiddenProxy', { visible: false });
reg.register({ devKey: 'hidden', object: hiddenProxy });
assert(reg.visible().length === 3, 'visible() 剔除了 visible=false 的代理');
assert(reg.list().length === 4, 'list() 仍包含隐藏代理(便于审计)');

reg.setLayerVisible('tempering', false);
reg.register({ devKey: 'furnace', partId: 'lamp', object: makeGroup('lampProxy'), layers: ['tempering'] });
assert(reg.visible().length === 3, '层关闭后该层代理不参与拾取');
assert(reg.isLayerVisible('tempering') === false, 'isLayerVisible 记录关闭状态');
reg.setLayerVisible('tempering', true);
assert(reg.isLayerVisible('tempering') === true && reg.isLayerVisible('unknown') === true, '层默认可见,可重新打开');

// 优先级排序:priority 大的排前面
reg.register({ devKey: 'priorityHigh', object: makeGroup('priorityHighProxy'), priority: 10 });
assert(reg.visible()[0].devKey === 'priorityHigh', 'visible() 按 priority 降序');

// ---------- 3. 移除 ----------
assert(reg.unregister(handle) === 1, '按句柄移除 1 条');
assert(reg.unregister('furnace') === 2, '按 devKey 移除该设备剩余全部代理');
assert(reg.unregister('nothing') === 0, '移除不存在的 devKey 返回 0');

// ---------- 4. 空场景 / 未命中 ----------
const empty = pickSemanticScene({ raycaster: makeRaycaster([]), proxies: null, meshes: [] });
assert(empty.devKey === null && empty.distance === Infinity, '无目标时返回 miss(distance=Infinity)');
assert(empty.hits === 0 && Array.isArray(empty.candidates), 'miss 带 hits=0 与空 candidates');
const miss = createPickMiss(3);
assert(miss.hits === 3 && miss.object === null, 'createPickMiss 保留命中数');

// ---------- 5. 普通网格命中:沿 parent 链解析 devKey ----------
const scene = makeGroup('scene');
const eqRoot = makeGroup('furnaceRoot', { userData: { devKey: 'furnace', ambientKey: 'tempering' } });
const bodyMesh = makeNode('bodyMesh', { isMesh: true, userData: { partId: 'shell' } });
eqRoot.add(bodyMesh);
scene.add(eqRoot);
assert(resolveDevKeyByWalk(bodyMesh) === 'furnace', 'resolveDevKeyByWalk 沿 parent 链找到 devKey');
assert(isVisibleDeep(bodyMesh) === true, '祖先全可见时 isVisibleDeep=true');

const meshPick = pickSemanticScene({
  raycaster: makeRaycaster([{ object: bodyMesh, distance: 4.5 }]),
  meshes: [bodyMesh],
});
assert(meshPick.devKey === 'furnace' && meshPick.partId === 'shell', '网格命中解析 devKey + partId');
assert(meshPick.source === PICK_SOURCE.MESH && meshPick.distance === 4.5, '来源为 mesh 且距离被保留');
assert(meshPick.ambientKey === 'tempering', '沿 parent 链带回 ambientKey');
assert(meshPick.hits === 1 && meshPick.candidates.length === 1, '单次命中 candidates 长度 1');

// ---------- 6. 代理命中 ----------
const proxyReg = createPickProxyRegistry();
const proxyGroup = makeGroup('proxyFurnace');
const proxyChild = makeNode('proxyChild', { isMesh: true });
proxyGroup.add(proxyChild);
proxyReg.register({ devKey: 'furnace', partId: 'proxy_body', object: proxyGroup });
const proxyPick = pickSemanticScene({
  raycaster: makeRaycaster([{ object: proxyChild, distance: 9 }]),
  proxies: proxyReg,
  meshes: [],
});
assert(proxyPick.devKey === 'furnace' && proxyPick.partId === 'proxy_body', '代理命中用条目上的 devKey/partId');
assert(proxyPick.source === PICK_SOURCE.PROXY, '来源标记为 proxy');

// ---------- 7. 距离排序:近者胜 ----------
const near = pickSemanticScene({
  raycaster: makeRaycaster([
    { object: proxyChild, distance: 5 },
    { object: bodyMesh, distance: 2 },
  ]),
  proxies: proxyReg,
  meshes: [bodyMesh],
});
assert(near.source === PICK_SOURCE.MESH && near.distance === 2, '更近的真实网格胜过更远的 proxy');
const near2 = pickSemanticScene({
  raycaster: makeRaycaster([
    { object: proxyChild, distance: 1 },
    { object: bodyMesh, distance: 3 },
  ]),
  proxies: proxyReg,
  meshes: [bodyMesh],
});
assert(near2.source === PICK_SOURCE.PROXY && near2.distance === 1, '更近的 proxy 胜过更远的网格');
assert(near2.hits === 2, '两类命中都计入 hits');
const ordered = pickSemanticScene({
  raycaster: makeRaycaster([
    { object: bodyMesh, distance: 7 },
    { object: proxyChild, distance: 3 },
  ]),
  proxies: proxyReg,
  meshes: [bodyMesh],
  limit: 1,
});
assert(ordered.candidates.length === 1 && ordered.candidates[0].distance === 3, 'limit 截断 candidates 且保留最近者');

// ---------- 8. 隐藏对象/祖先不参与 ----------
const hiddenMesh = makeNode('hiddenMesh', { isMesh: true, visible: false });
eqRoot.add(hiddenMesh);
const hiddenPick = pickSemanticScene({
  raycaster: makeRaycaster([{ object: hiddenMesh, distance: 1 }]),
  meshes: [hiddenMesh],
});
assert(hiddenPick.devKey === null && hiddenPick.distance === Infinity, 'visible=false 的网格不参与拾取');

const hiddenGroup = makeGroup('hiddenGroup', { visible: false });
const insideHidden = makeNode('insideHidden', { isMesh: true });
hiddenGroup.add(insideHidden);
scene.add(hiddenGroup);
assert(isVisibleDeep(insideHidden) === false, '祖先隐藏时子孙 isVisibleDeep=false');
const ancestorPick = pickSemanticScene({
  raycaster: makeRaycaster([{ object: insideHidden, distance: 1 }]),
  meshes: [insideHidden],
});
assert(ancestorPick.hits === 0, '祖先隐藏时命中被剔除(hits=0)');

// ---------- 9. 外观根不直接拾取 ----------
const visualMesh = makeNode('gltfBody', {
  isMesh: true,
  userData: { assetRole: 'gltfVisual', devKey: 'furnace' },
});
eqRoot.add(visualMesh);
const visualPick = pickSemanticScene({
  raycaster: makeRaycaster([{ object: visualMesh, distance: 1 }]),
  meshes: [visualMesh],
});
assert(visualPick.devKey === null, 'assetRole=gltfVisual 的高精度网格不进拾取目标');

// ---------- 10. InstancedMesh 实例 devKey ----------
const instanced = makeNode('andonMesh', {
  isMesh: true,
  isInstancedMesh: true,
  userData: { instanceDevKeys: ['anton_a', 'anton_b'] },
});
scene.add(instanced);
const instPick = pickSemanticScene({
  raycaster: makeRaycaster([{ object: instanced, distance: 6, instanceId: 1 }]),
  meshes: [instanced],
});
assert(instPick.devKey === 'anton_b' && instPick.instanceId === 1, 'InstancedMesh 按 instanceId 取实例 devKey');
assert(instPick.source === PICK_SOURCE.INSTANCED, 'InstancedMesh 来源标记为 instanced');

// ---------- 11. 自定义 findDevKey 优先 ----------
const customPick = pickSemanticScene({
  raycaster: makeRaycaster([{ object: bodyMesh, distance: 2 }]),
  meshes: [bodyMesh],
  findDevKey: (obj) => (obj === bodyMesh ? 'custom_dev' : null),
});
assert(customPick.devKey === 'custom_dev', '自定义 findDevKey 生效');

// ---------- 12. requireDevKey 过滤无归属命中 ----------
const orphan = makeNode('orphanMesh', { isMesh: true });
scene.add(orphan);
const orphanLoose = pickSemanticScene({
  raycaster: makeRaycaster([{ object: orphan, distance: 0.5 }]),
  meshes: [orphan],
});
assert(orphanLoose.devKey === null && orphanLoose.hits === 1, '默认保留无归属命中');
const orphanStrict = pickSemanticScene({
  raycaster: makeRaycaster([{ object: orphan, distance: 0.5 }]),
  meshes: [orphan],
  requireDevKey: true,
});
assert(orphanStrict.devKey === null && orphanStrict.hits === 0, 'requireDevKey=true 丢弃无归属命中');

// ---------- 13. 非法入参 ----------
let p1 = false;
try { pickSemanticScene({ meshes: [] }); } catch { p1 = true; }
assert(p1, '缺少 raycaster 抛 TypeError');
let p2 = false;
try { pickSemanticScene({ raycaster: makeRaycaster([]), meshes: 'bad' }); } catch { p2 = true; }
assert(p2, 'meshes 非数组抛 TypeError');

// ---------- 14. 注册表副本隔离 ----------
const copyReg = createPickProxyRegistry();
copyReg.register({ devKey: 'iso', object: makeGroup('isoProxy') });
const listed = copyReg.list();
listed[0].devKey = 'tampered';
listed[0].layers.push('tempering');
assert(copyReg.get('iso') !== null && copyReg.get('iso').devKey === 'iso', 'list() 返回副本,改副本不影响注册表');
assert(copyReg.visible()[0].layers.length === 0, 'visible() 的 layers 是副本');

// ---------- 15. clear ----------
assert(copyReg.clear() === 1 && copyReg.size() === 0, 'clear 返回清除条数并清空');

console.log(`\npick-proxy: ${pass} 通过, ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
