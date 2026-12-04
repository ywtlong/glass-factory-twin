// DT-203 语义根解析 + 外观根绑定 + 故障兼容层(对应 03-实景资产与混合渲染详细设计 第 7 节)
// ---------------------------------------------------------------------------
// 背景:同一批设备在运行时有三种形态(见 03 文档 2 节"当前资产现状"):
//   ① 原生 Equipment 实例 —— 基类持有 root(THREE.Group)并已 addTo(scene);
//   ② wrapEq 包装设备     —— 场景根组存在 devRoot,而 eq.root 只是模块内部子组;
//   ③ 纯 Object3D/Group   —— 少数设施直接用 Group 建根(ambient 设备/过桥等)。
// 三者取"语义根"的口径必须唯一,否则显隐、剖视、拾取归属、故障包裹会各走一套。
//
// 本模块只做**纯逻辑解析**,不 import three、不碰 DOM、不创建对象 —— 目的是让
// 判断规则可被 node 直接单测(与 src/core/auto-instance.js 的关节闭包同风格)。
// 一切对象只按鸭子类型判定(isObject3D / traverse / add / children / parent)。
//
// 核心纪律(03 文档 1.2 原则 1):
//   **语义根永不替换**。外观根(glTF/高精度网格)只能作为语义根的子节点挂进来,
//   bindVisualRoot 永远不修改 semanticRoot.parent,也不接受"把语义根挂到外观根下"。
// ---------------------------------------------------------------------------

// 关节闭包递归深度上限(与 auto-instance.collectJointClosure 同口径:设备 joints
// 表通常是 {name: Object3D} 或 {组名: {rig, liftH, speed}} 的一两层嵌套,
// 4 层足够覆盖,过深只可能是异常结构或环引用)
export const JOINT_CLOSURE_MAX_DEPTH = 4;

// 外观节点角色标记(03 文档 7.3):拾取/合批/实例化看到这个角色就跳过
export const VISUAL_ROOT_ROLE = 'gltfVisual';

// 校验错误/告警码(测试与面板按码断言,不依赖文案)
export const VALIDATE_CODES = Object.freeze({
  EQUIPMENT_MISSING: 'EQUIPMENT_MISSING', // 未传设备实例
  ROOT_MISSING: 'ROOT_MISSING', // 未传语义根
  ROOT_NOT_OBJECT3D: 'ROOT_NOT_OBJECT3D', // 根不是 Object3D(传了数字/字符串/普通对象)
  ROOT_NOT_TRAVERSABLE: 'ROOT_NOT_TRAVERSABLE', // 根不可 traverse(空壳桩)
  ROOT_IS_VISUAL: 'ROOT_IS_VISUAL', // 把外观根当语义根用(语义根被替换的典型症状)
  ROOT_UNPARENTED: 'ROOT_UNPARENTED', // 根尚未挂父(未 addTo 场景)
  ROOT_FOREIGN: 'ROOT_FOREIGN', // 根既不是 eq.root 也不是 eq.devRoot
  DEVKEY_MISMATCH: 'DEVKEY_MISMATCH', // 根上 userData.devKey 与期望不一致
});

// 绑定结果原因码
export const BIND_REASONS = Object.freeze({
  INVALID_OBJECT: 'INVALID_OBJECT', // 语义根或外观根不是可用 Object3D
  SAME_OBJECT: 'SAME_OBJECT', // 语义根与外观根同一对象(自挂自会破坏根)
  WOULD_CYCLE: 'WOULD_CYCLE', // 外观根是语义根祖先,挂上去成环
  NOT_ADDABLE: 'NOT_ADDABLE', // 目标父不可 add
  OK: 'OK',
});

// ---------------------------------------------------------------------------
// 鸭子类型判定(不依赖 three 类名,兼容极简桩与跨 bundle 实例)
// ---------------------------------------------------------------------------

/** 是否可当 Object3D 用:真实 three 实例带 isObject3D;极简桩只暴露 traverse/add/children */
export function isObject3DLike(v) {
  if (!v || typeof v !== 'object') return false;
  if (v.isObject3D === true) return true;
  return typeof v.traverse === 'function' && typeof v.add === 'function' && Array.isArray(v.children);
}

/**
 * 是否为外观根(glTF/高精度视觉节点)。
 * 语义根判定与故障包裹都必须能识别它,避免"视觉根被当成语义根"。
 */
export function isVisualRoot(v) {
  const ud = v && typeof v === 'object' ? v.userData : null;
  return !!(ud && typeof ud === 'object' && ud.assetRole === VISUAL_ROOT_ROLE);
}

/** a 是否为 b 的严格祖先(沿 parent 链上溯,带步数上限防环) */
export function isAncestorOf(a, b) {
  if (!a || !b || a === b) return false;
  let cur = b.parent;
  let guard = 0;
  while (cur && guard < 1000) {
    if (cur === a) return true;
    cur = cur.parent;
    guard += 1;
  }
  return false;
}

// ---------------------------------------------------------------------------
// 语义根解析
// ---------------------------------------------------------------------------

/**
 * 语义根解析(03 文档 7.1 唯一口径):
 *   eq.root 已挂父(说明它就是场景内的根组) → 用 eq.root;
 *   否则(wrapEq 包装设备:root 只是模块内部子组) → 回退 eq.devRoot。
 * @param {Object} eq 设备实例(Equipment 或 wrapEq 包装对象)
 * @returns {Object|null} 语义根 Object3D;两者都不可用时返回 null(不抛错)
 */
export function resolveSemanticRoot(eq) {
  if (!eq || typeof eq !== 'object') return null;
  const root = eq.root;
  if (isObject3DLike(root) && root.parent) return root;
  const devRoot = eq.devRoot;
  if (isObject3DLike(devRoot)) return devRoot;
  return null;
}

/**
 * 宽松根解析:把任意"根样"输入(Equipment 实例 / Group / Object3D)统一成
 * 一个可 traverse 的 Object3D。与 resolveSemanticRoot 的差别:
 *   - 语义根解析讲**身份选择**(没挂父就算未解析,返回 null);
 *   - 根对象解析讲**可用性**(没挂父也照样返回,只要它能遍历)。
 * 故障包裹/材质扫描用后者 —— 设备刚建好尚未 addTo 场景时也应能取到网格。
 * @param {Object} rootLike Equipment 实例 / Object3D / 装有 root|devRoot 的包装对象
 * @returns {Object|null}
 */
export function resolveRootObject(rootLike) {
  if (!rootLike || typeof rootLike !== 'object') return null;
  // 直接就是 Object3D(普通 Group / Mesh / Scene)
  if (isObject3DLike(rootLike)) return rootLike;
  // 兼容只暴露 traverse 的极简桩/旧测试夹具:故障包裹只需要"能遍历材质",
  // 不要求它一定带 add/children(真实 Object3D 仍走上面的严格分支)。
  if (typeof rootLike.traverse === 'function') return rootLike;
  const root = rootLike.root;
  if (isObject3DLike(root)) {
    // Equipment/包装对象:口径与语义根一致,但允许"未挂父"也返回 root
    if (root.parent) return root;
    const devRoot = rootLike.devRoot;
    if (isObject3DLike(devRoot)) return devRoot;
    return root;
  }
  const devRoot = rootLike.devRoot;
  if (isObject3DLike(devRoot)) return devRoot;
  return null;
}

/**
 * 关节闭包收集:递归 joints 表(数组/嵌套对象/直接 Object3D),返回关节根集合。
 * 只收"关节根"(不含其子孙)—— 合批排除判定沿 parent 链上溯即可命中,集合更小。
 * 数值/字符串/函数/材质等非对象值一律跳过;容器级环引用由 seen 集合拦住。
 * @param {*} joints      关节表或任意混合结构
 * @param {number} maxDepth 深度上限(默认 4;depth > maxDepth 的层不再下钻)
 * @returns {Set<Object>}
 */
export function collectJointClosure(joints, maxDepth = JOINT_CLOSURE_MAX_DEPTH) {
  const out = new Set();
  const seen = new WeakSet(); // 只登记"容器对象",防环引用
  const limit = Number.isFinite(maxDepth) ? maxDepth : JOINT_CLOSURE_MAX_DEPTH;
  const stack = [{ value: joints, depth: 0 }];
  while (stack.length) {
    const { value, depth } = stack.pop();
    if (value == null || depth > limit) continue;
    // 关节根:登记后不再下钻(子孙不是关节)
    if (isObject3DLike(value)) {
      out.add(value);
      continue;
    }
    if (typeof value !== 'object') continue; // 数值/字符串/布尔/函数:跳过
    if (seen.has(value)) continue; // 环引用
    seen.add(value);
    if (Array.isArray(value)) {
      for (const item of value) stack.push({ value: item, depth: depth + 1 });
      continue;
    }
    for (const key of Object.keys(value)) {
      const item = value[key];
      if (typeof item === 'function') continue; // 关节表里偶尔混方法/回调
      stack.push({ value: item, depth: depth + 1 });
    }
  }
  return out;
}

/**
 * 语义根健康校验:绑定外观根、注入故障、装配 LOD 前后都可调,只报不改。
 * @param {{equipment?:Object, root?:Object, devKey?:string}} input
 * @returns {{ok:boolean, root:(Object|null), devKey:(string|null), errors:Array, warnings:Array}}
 */
export function validateSemanticRoot(input = {}) {
  const { equipment, root, devKey } = input || {};
  const errors = [];
  const warnings = [];
  const push = (list, code, message) => list.push({ code, message });

  if (!equipment || typeof equipment !== 'object') {
    push(errors, VALIDATE_CODES.EQUIPMENT_MISSING, '未提供设备实例,无法判断根归属');
  }
  if (root === undefined || root === null) {
    push(errors, VALIDATE_CODES.ROOT_MISSING, '未提供语义根');
  } else {
    if (typeof root !== 'object' || !isObject3DLike(root)) {
      push(errors, VALIDATE_CODES.ROOT_NOT_OBJECT3D, '语义根不是 Object3D');
    } else if (typeof root.traverse !== 'function') {
      push(errors, VALIDATE_CODES.ROOT_NOT_TRAVERSABLE, '语义根不可 traverse,显隐与故障无法下发');
    }
    // 语义根绝不允许是外观根(03 文档 1.2 原则 1:语义根永不替换)
    if (isVisualRoot(root)) {
      push(errors, VALIDATE_CODES.ROOT_IS_VISUAL, '语义根被外观根顶替(语义根永不替换)');
    }
    if (equipment && typeof equipment === 'object' && !isObject3DLike(equipment)) {
      const isOwn = root === equipment.root || root === equipment.devRoot;
      if (!isOwn) push(warnings, VALIDATE_CODES.ROOT_FOREIGN, '语义根既非 eq.root 也非 eq.devRoot');
    }
    if (!root.parent) {
      push(warnings, VALIDATE_CODES.ROOT_UNPARENTED, '语义根尚未挂父,显隐/世界坐标可能未生效');
    }
    const udKey = root.userData && typeof root.userData === 'object' ? root.userData.devKey : undefined;
    if (devKey && udKey && udKey !== devKey) {
      push(warnings, VALIDATE_CODES.DEVKEY_MISMATCH, `根上 devKey=${udKey} 与期望 ${devKey} 不一致`);
    }
  }

  return {
    ok: errors.length === 0,
    root: isObject3DLike(root) ? root : null,
    devKey: typeof devKey === 'string' && devKey ? devKey : null,
    errors,
    warnings,
  };
}

/**
 * 绑定外观根:把 visualRoot **挂成** semanticRoot(或其子树内 anchor)的子节点。
 * 硬约束:本函数不修改 semanticRoot 的 parent/transform,语义根身份保持不变。
 * 外观节点会打上 noMerge / noInstance / assetRole='gltfVisual'(03 文档 7.3),
 * 让 auto-instance 合批与场景级实例化跳过它。
 * @param {{semanticRoot:Object, visualRoot:Object, anchor?:Object}} input
 * @returns {{ok:boolean, reason:string, added:boolean, alreadyBound:boolean,
 *            parent:(Object|null), anchor:(Object|null), semanticRootParent:(Object|null)}}
 */
export function bindVisualRoot(input = {}) {
  const { semanticRoot, visualRoot, anchor } = input || {};
  const fail = (reason) => ({
    ok: false,
    reason,
    added: false,
    alreadyBound: false,
    parent: null,
    anchor: null,
    semanticRootParent: isObject3DLike(semanticRoot) ? semanticRoot.parent || null : null,
  });

  if (!isObject3DLike(semanticRoot) || !isObject3DLike(visualRoot)) {
    return fail(BIND_REASONS.INVALID_OBJECT);
  }
  // 自挂自:three 会抛 "object can't be added as a child of itself",这里先拦
  if (semanticRoot === visualRoot) return fail(BIND_REASONS.SAME_OBJECT);
  // 外观根是语义根祖先 → 挂进去成环,等于把语义根塞到外观根下面(语义根被替换)
  if (isAncestorOf(visualRoot, semanticRoot)) return fail(BIND_REASONS.WOULD_CYCLE);
  if (typeof semanticRoot.add !== 'function') return fail(BIND_REASONS.NOT_ADDABLE);

  // 锚点只在语义根子树内生效:anchor 越界就不能绕过语义根身份
  let parent = semanticRoot;
  let anchorUsed = null;
  if (isObject3DLike(anchor) && anchor !== visualRoot && !isAncestorOf(visualRoot, anchor)) {
    if (anchor === semanticRoot || isAncestorOf(semanticRoot, anchor)) {
      parent = anchor;
      anchorUsed = anchor;
    }
  }
  if (typeof parent.add !== 'function') return fail(BIND_REASONS.NOT_ADDABLE);

  const alreadyBound = visualRoot.parent === parent;
  if (!alreadyBound) parent.add(visualRoot);

  // 外观节点标记(幂等,不覆盖调用方已有的 assetId 等字段)
  if (!visualRoot.userData || typeof visualRoot.userData !== 'object') visualRoot.userData = {};
  visualRoot.userData.noMerge = true;
  visualRoot.userData.noInstance = true;
  visualRoot.userData.assetRole = VISUAL_ROOT_ROLE;

  return {
    ok: true,
    reason: BIND_REASONS.OK,
    added: !alreadyBound,
    alreadyBound,
    parent,
    anchor: anchorUsed,
    semanticRootParent: semanticRoot.parent || null,
  };
}
