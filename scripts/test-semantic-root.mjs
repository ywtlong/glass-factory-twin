// DT-203 语义根解析守卫(03-实景资产与混合渲染详细设计 第 7 节)
// ---------------------------------------------------------------------------
// 覆盖:
//  ① resolveSemanticRoot:root 已挂父取 root / 未挂父回退 devRoot / 都不可用 null;
//  ② resolveRootObject:Equipment 实例、包装对象、Object3D 三种形态统一取根;
//  ③ collectJointClosure:数组 + 嵌套对象 + 深度上限 + 环引用 + 只收关节根;
//  ④ validateSemanticRoot:正常 / 外观根顶替 / 缺根 / 非 Object3D / 不可遍历 / 未挂父 / devKey 漂移;
//  ⑤ bindVisualRoot:只加子节点、语义根身份不变、noMerge/noInstance 标记、自挂自/成环拦截、锚点越界回退;
//  ⑥ 变异体自证:把三条核心判据换成错误口径,断言必须失败(证明判据非恒真)。
// 本文件零 three 依赖:被测模块是纯鸭子类型逻辑,夹具用最小假 Object3D。
// 退出码即权威:0 全绿,1 有失败。
// ---------------------------------------------------------------------------
import {
  resolveSemanticRoot, resolveRootObject, collectJointClosure,
  validateSemanticRoot, bindVisualRoot,
  isVisualRoot, isAncestorOf,
  VALIDATE_CODES, BIND_REASONS, VISUAL_ROOT_ROLE, JOINT_CLOSURE_MAX_DEPTH,
} from '../src/core/semantic-root.js';

let pass = 0;
const fails = [];
const ok = (cond, msg) => {
  if (cond) { pass += 1; console.log(`  ok   ${msg}`); } else { fails.push(msg); console.error(`  FAIL ${msg}`); }
};
const eq = (a, b, msg) => ok(Object.is(a, b), `${msg}(实际 ${fmt(a)} / 期望 ${fmt(b)})`);
function fmt(v) {
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (v && v.__tag) return v.__tag;
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}
const section = (s) => console.log(`\n${s}`);
const codes = (list) => (list || []).map((x) => x.code);

// ---------- 最小假 Object3D(只实现语义根逻辑真实触碰的成员) ----------
function obj3d(tag, extra = {}) {
  const o = {
    __tag: tag,
    isObject3D: true,
    name: tag,
    parent: null,
    children: [],
    visible: true,
    userData: {},
    add(child) {
      if (!child || child === this) return this;
      if (child.parent) child.parent.remove(child);
      child.parent = this;
      this.children.push(child);
      return this;
    },
    remove(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      if (child.parent === this) child.parent = null;
      return this;
    },
    traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); },
    ...extra,
  };
  return o;
}
const mesh = (tag, extra = {}) => obj3d(tag, { isMesh: true, ...extra });
// Equipment 形态:基类只有 name/root/joints,没有 isObject3D
const equipment = (tag, root, joints = {}) => ({ __tag: tag, name: tag, root, joints });

// ===========================================================================
section('① resolveSemanticRoot:root 已挂父取 root,未挂父回退 devRoot');
{
  const scene = obj3d('scene');
  const root = obj3d('eqRoot');
  scene.add(root);
  const devRoot = obj3d('devRoot');
  eq(resolveSemanticRoot(equipment('furnace', root)) == root, true, 'root 已挂父 → 返回 eq.root');
  eq(resolveSemanticRoot({ root, devRoot }) == root, true, '同时有 devRoot 时仍优先已挂父的 root');
  ok(resolveSemanticRoot({ root, devRoot }) !== devRoot, '已挂父场景下不误取 devRoot');
}
{
  const root = obj3d('innerGroup'); // wrapEq 包装设备:root 是模块内部子组,未挂父
  const devRoot = obj3d('devRoot');
  eq(resolveSemanticRoot({ root, devRoot }) == devRoot, true, 'root 未挂父 → 回退 devRoot');
  eq(resolveSemanticRoot({ root }) == null, true, 'root 未挂父且无 devRoot → null');
}
eq(resolveSemanticRoot(null) == null, true, 'eq 为 null → null');
eq(resolveSemanticRoot('furnace') == null, true, 'eq 为字符串 → null(不抛错)');
eq(resolveSemanticRoot({}) == null, true, '空对象 → null');
{
  const devRoot = obj3d('devRoot');
  eq(resolveSemanticRoot({ root: 42, devRoot }) == devRoot, true, 'root 非 Object3D → 回退 devRoot');
}
{
  // 显隐不参与根解析:隐藏祖先不得改变语义根身份(03 文档 7.5)
  const scene = obj3d('scene');
  const root = obj3d('eqRoot');
  scene.add(root);
  scene.visible = false;
  root.visible = false;
  eq(resolveSemanticRoot({ root }) == root, true, '隐藏祖先/自身 visible=false 不影响语义根解析');
}

// ===========================================================================
section('② resolveRootObject:Equipment / 包装对象 / Object3D 三形态统一取根');
{
  const scene = obj3d('scene');
  const root = obj3d('eqRoot');
  scene.add(root);
  const direct = obj3d('directGroup');
  ok(resolveRootObject(direct) == direct, 'Object3D 直接注入 → 取自身');
  ok(resolveRootObject(equipment('furnace', root)) == root, 'Equipment(root 已挂父) → 取 root');
  ok(resolveRootObject({ root, devRoot: obj3d('other') }) == root, '包装对象(root 已挂父) → 取 root');
}
{
  // 可用性口径:设备刚建好、还没 addTo(scene) 时仍要能取到根做材质扫描
  const root = obj3d('unparentedRoot');
  ok(resolveRootObject(equipment('cutting', root)) == root, 'Equipment(root 未挂父) → 仍返回 root(可用性口径)');
  const devRoot = obj3d('devRoot');
  ok(resolveRootObject({ root, devRoot }) == devRoot, 'root 未挂父但有 devRoot → 取 devRoot');
  ok(resolveRootObject({ devRoot }) == devRoot, '只有 devRoot 的包装对象 → 取 devRoot');
}
ok(resolveRootObject(null) == null, 'null → null');
ok(resolveRootObject(undefined) == null, 'undefined → null');
ok(resolveRootObject({ name: 'plain' }) == null, '普通对象无 root/devRoot → null');
{
  // root 本身不是 Object3D → 不认作可操作根(不可 traverse 的根由 validateSemanticRoot 报码)
  const hollow = { __tag: 'hollow' };
  ok(resolveRootObject(equipment('asrs', hollow)) == null, 'root 不是 Object3D → null');
}

// ===========================================================================
section('③ collectJointClosure:数组/嵌套对象/深度上限/环引用');
{
  const j1 = obj3d('j1');
  const j2 = obj3d('j2');
  const j3 = obj3d('j3');
  const j4 = obj3d('j4');
  const joints = {
    topLift: j1,
    pair: [j2, j3],
    rig: { liftH: j4, speed: 1.2, label: 'x', cb: () => {} },
  };
  const set = collectJointClosure(joints);
  eq(set.size, 4, '混合结构(直挂 + 数组 + 嵌套对象)收集 4 个关节根');
  ok(set.has(j1) && set.has(j2) && set.has(j3) && set.has(j4), '四个关节根全部命中');
  eq(typeof joints.rig.speed, 'number', '数值型关节参数被跳过(不误当关节)');
}
{
  const joint = obj3d('joint');
  const child = obj3d('jointChild');
  joint.add(child);
  const set = collectJointClosure({ joint });
  ok(set.has(joint) && !set.has(child), '只收关节根,不含其子孙');
}
{
  // 深度上限:0 层(根)~4 层可收,5 层超限
  const atDepth4 = obj3d('depth4');
  const atDepth5 = obj3d('depth5');
  const tree = { a: { b: { c: { d: atDepth4 } } }, x: { b: { c: { d: { e: atDepth5 } } } } };
  const set = collectJointClosure(tree);
  eq(set.has(atDepth4), true, `深度 ${JOINT_CLOSURE_MAX_DEPTH} 层内的关节被收集`);
  eq(set.has(atDepth5), false, `超过 ${JOINT_CLOSURE_MAX_DEPTH} 层的关节被丢弃(深度上限生效)`);
  eq(set.size, 1, '深度上限场景只收 1 个');
}
{
  // 环引用:a.self → a;必须有限步内返回,不能栈溢出
  const loopObj = { name: 'loop' };
  loopObj.self = loopObj;
  loopObj.arr = [loopObj];
  const j = obj3d('cycleJoint');
  loopObj.joint = j;
  let threw = false;
  let set = null;
  try { set = collectJointClosure(loopObj); } catch (e) { threw = true; }
  ok(!threw, '环引用容器不抛错/不栈溢出');
  ok(!!set && set.size === 1 && set.has(j), '环引用下仍能取到唯一关节');
}
eq(collectJointClosure(null).size, 0, 'joints 为 null → 空集合');
{
  const single = obj3d('single');
  eq(collectJointClosure(single).size, 1, 'joints 直接是 Object3D → 收集 1 个');
}

// ===========================================================================
section('④ validateSemanticRoot:健康 / 外观根顶替 / 缺根 / 未挂父 / devKey 漂移');
{
  const scene = obj3d('scene');
  const root = obj3d('eqRoot');
  scene.add(root);
  const eqp = equipment('furnace', root);
  const r = validateSemanticRoot({ equipment: eqp, root, devKey: 'furnace' });
  eq(r.ok, true, '正常语义根 → ok');
  eq(r.errors.length, 0, '正常语义根 → 无错误');
  eq(r.root == root, true, '校验结果回带语义根');
  eq(r.devKey, 'furnace', '校验结果回带 devKey');
}
{
  const scene = obj3d('scene');
  const visual = obj3d('visualRoot', { userData: { assetRole: VISUAL_ROOT_ROLE } });
  scene.add(visual);
  const r = validateSemanticRoot({ equipment: equipment('furnace', visual), root: visual, devKey: 'furnace' });
  eq(r.ok, false, '外观根被当语义根 → 不通过');
  ok(codes(r.errors).includes(VALIDATE_CODES.ROOT_IS_VISUAL), '报 ROOT_IS_VISUAL(语义根永不替换)');
}
eq(validateSemanticRoot({ equipment: equipment('x', obj3d('r')) }).ok, false, 'root 缺失 → 不通过');
{
  const r = validateSemanticRoot({ equipment: equipment('x', null), root: null });
  ok(codes(r.errors).includes(VALIDATE_CODES.ROOT_MISSING), '报 ROOT_MISSING');
}
{
  const r = validateSemanticRoot({ equipment: { root: 1 }, root: 'notAnObject3D' });
  ok(codes(r.errors).includes(VALIDATE_CODES.ROOT_NOT_OBJECT3D), '字符串根 → ROOT_NOT_OBJECT3D');
}
{
  const hollow = { __tag: 'hollow', isObject3D: true };
  const r = validateSemanticRoot({ equipment: { root: hollow }, root: hollow });
  ok(codes(r.errors).includes(VALIDATE_CODES.ROOT_NOT_TRAVERSABLE), '不可 traverse 的根 → ROOT_NOT_TRAVERSABLE');
}
{
  const root = obj3d('unparented');
  const r = validateSemanticRoot({ equipment: equipment('x', root), root });
  eq(r.ok, true, '未挂父仅告警,不阻断');
  ok(codes(r.warnings).includes(VALIDATE_CODES.ROOT_UNPARENTED), '报 ROOT_UNPARENTED 告警');
}
{
  const scene = obj3d('scene');
  const root = obj3d('eqRoot', { userData: { devKey: 'edging' } });
  scene.add(root);
  const r = validateSemanticRoot({ equipment: equipment('furnace', root), root, devKey: 'furnace' });
  ok(codes(r.warnings).includes(VALIDATE_CODES.DEVKEY_MISMATCH), '根上 devKey 与期望不一致 → DEVKEY_MISMATCH 告警');
}
{
  const scene = obj3d('scene');
  const own = obj3d('own');
  const foreign = obj3d('foreign');
  scene.add(own);
  scene.add(foreign);
  const r = validateSemanticRoot({ equipment: equipment('furnace', own), root: foreign, devKey: 'furnace' });
  ok(codes(r.warnings).includes(VALIDATE_CODES.ROOT_FOREIGN), '外来根 → ROOT_FOREIGN 告警');
}

// ===========================================================================
section('⑤ bindVisualRoot:只加子节点,语义根身份不变');
const scene5 = obj3d('scene');
const semRoot = obj3d('semanticRoot');
scene5.add(semRoot);
const visualRoot = obj3d('gltfVisual');
{
  const res = bindVisualRoot({ semanticRoot: semRoot, visualRoot, anchor: null });
  eq(res.ok, true, '正常绑定 → ok');
  eq(visualRoot.parent == semRoot, true, '外观根挂到语义根下');
  eq(semRoot.children.includes(visualRoot), true, '语义根 children 含外观根');
  eq(semRoot.parent == scene5, true, '语义根 parent 未被修改(仍挂场景)');
  ok(scene5.children.includes(semRoot), '场景 children 仍含语义根(未被替换)');
  eq(res.semanticRootParent == scene5, true, '绑定结果披露语义根原父');
  eq(visualRoot.userData.noMerge, true, '外观根打 noMerge 标记');
  eq(visualRoot.userData.noInstance, true, '外观根打 noInstance 标记');
  eq(visualRoot.userData.assetRole, VISUAL_ROOT_ROLE, '外观根打 assetRole=gltfVisual');
  eq(isVisualRoot(visualRoot), true, 'isVisualRoot 可识别外观根');
}
{
  const res = bindVisualRoot({ semanticRoot: semRoot, visualRoot });
  eq(res.added, false, '重复绑定不重复添加');
  eq(res.alreadyBound, true, '重复绑定标记 alreadyBound');
  eq(semRoot.children.length, 1, '语义根下外观根仍只有 1 个');
}
{
  const res = bindVisualRoot({ semanticRoot: semRoot, visualRoot: semRoot });
  eq(res.ok, false, '语义根自挂自 → 拒绝');
  eq(res.reason, BIND_REASONS.SAME_OBJECT, '拒绝原因 SAME_OBJECT');
  eq(semRoot.parent == scene5, true, '自挂自被拒后语义根 parent 不变');
}
{
  // 外观根是语义根祖先 → 挂进去会成环(等价于语义根被塞到外观根下)
  const outerVisual = obj3d('outerVisual');
  const innerSem = obj3d('innerSem');
  outerVisual.add(innerSem);
  const res = bindVisualRoot({ semanticRoot: innerSem, visualRoot: outerVisual });
  eq(res.ok, false, '外观根是语义根祖先 → 拒绝(WOULD_CYCLE)');
  eq(res.reason, BIND_REASONS.WOULD_CYCLE, '拒绝原因 WOULD_CYCLE');
  eq(innerSem.parent == outerVisual, true, '被拒后语义根 parent 保持原状');
  eq(isAncestorOf(outerVisual, innerSem), true, 'isAncestorOf 正确识别祖先关系');
}
{
  // 锚点落在语义根子树内 → 挂到锚点
  const anchor = obj3d('groundAnchor');
  semRoot.add(anchor);
  const v2 = obj3d('visual2');
  const res = bindVisualRoot({ semanticRoot: semRoot, visualRoot: v2, anchor });
  eq(res.ok, true, '锚点绑定 → ok');
  eq(v2.parent == anchor, true, '外观根挂到子树锚点');
  eq(res.anchor == anchor, true, '结果披露实际锚点');
  eq(semRoot.parent == scene5, true, '锚点绑定后语义根 parent 仍不变');
}
{
  // 锚点越界(不在语义根子树)→ 回退语义根,不允许绕过根身份
  const outside = obj3d('outsideAnchor');
  scene5.add(outside);
  const v3 = obj3d('visual3');
  const res = bindVisualRoot({ semanticRoot: semRoot, visualRoot: v3, anchor: outside });
  eq(res.anchor, null, '越界锚点被忽略');
  eq(v3.parent == semRoot, true, '越界锚点回退挂语义根');
}
{
  const res = bindVisualRoot({ semanticRoot: null, visualRoot: obj3d('v4') });
  eq(res.ok, false, '语义根缺失 → 拒绝');
  eq(res.reason, BIND_REASONS.INVALID_OBJECT, '拒绝原因 INVALID_OBJECT');
}
{
  // 隐藏祖先不破坏绑定:隐藏语义根后,外观根仍在其下(可见性由 three 继承)
  semRoot.visible = false;
  ok(semRoot.children.includes(visualRoot) && visualRoot.parent == semRoot, '语义根隐藏后外观根仍挂在其下');
  eq(resolveSemanticRoot({ root: semRoot }) == semRoot, true, '隐藏后语义根解析不受影响');
  semRoot.visible = true;
}

// ===========================================================================
section('⑥ 变异体自证:错误口径必须被上述判据检出');
{
  // 变异 A:旧口径忽略 parent,直接取 root(wrapEq 设备会取到模块内部子组)
  const mutant = (e) => (e && (e.root || e.devRoot)) || null;
  const innerRoot = obj3d('innerGroup');
  const devRoot = obj3d('devRoot');
  const fixture = { root: innerRoot, devRoot };
  ok(mutant(fixture) !== resolveSemanticRoot(fixture), '变异 A(忽略 parent)与正确口径结果不同 → 被检出');
  eq(mutant(fixture) == innerRoot, true, '变异 A 确实取到了内部子组(错误可复现)');
}
{
  // 变异 B:把语义根挂到外观根下(语义根被替换)
  const sc = obj3d('scene');
  const sem = obj3d('sem');
  sc.add(sem);
  const vis = obj3d('vis');
  vis.add(sem); // 错误做法
  ok(sem.parent !== sc, '变异 B(语义根挂到外观根下)使 parent 变化 → 被 ⑤ 判据检出');
  ok(!sc.children.includes(sem), '变异 B 下场景 children 不再含语义根');
  sc.add(sem); // 复原
  eq(sem.parent == sc, true, '复原后语义根回到场景');
}
{
  // 变异 C:闭包收集不限深度
  const deep = obj3d('deep5');
  const tree = { a: { b: { c: { d: { e: deep } } } } };
  const mutantClosure = (v, out = new Set(), depth = 0) => {
    if (!v || depth > 99) return out; // 错误:几乎不限深度
    if (v.isObject3D) { out.add(v); return out; }
    if (typeof v === 'object') for (const k of Object.keys(v)) mutantClosure(v[k], out, depth + 1);
    return out;
  };
  const mutantSet = mutantClosure(tree);
  const realSet = collectJointClosure(tree);
  ok(mutantSet.size === 1 && realSet.size === 0, '变异 C(不限深度)与正确口径结果不同 → 深度断言有检出能力');
}

// ===========================================================================
const total = pass + fails.length;
console.log(`\n共同断言 ${total} 项:通过 ${pass},失败 ${fails.length}`);
if (fails.length) {
  console.error('失败项:');
  for (const f of fails) console.error(` - ${f}`);
  process.exit(1);
}
console.log('DT-203 语义根解析:全绿');
