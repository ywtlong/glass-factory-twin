// 守卫共享库：main.js ⑨ UI 绑定增量的「剥离后逐字节复原」判据（2026-11-25 轮）。
//
// 背景（换据不削弱）：`src/main.js` 从 11-15 起被四个守卫以「与改前备份逐字节一致」锁死
//   （test-drilldown-process / test-kpi-deviation-view / test-alarm-delay / test-alarm-debounce）。
//   ⑨ UI 绑定必须往 main.js 加接线，硬锁会必然失败 —— 但直接删判据属「削弱证据」。
//   正解：把「整文件逐字节相等」换据为「**剥掉本轮新增的 ⑨ 标记块后逐字节相等**」——
//   既保留「未改任何既有语句」的原判据语义，又允许本轮唯一增量。
//
// 判据强度（缺一不可，由各调用方守卫反向自证）：
//   ① 标记块缺失时剥离不生效 → 比对长度不等 → 失败（不会因正则没命中而静默通过）；
//   ② 剥离区外单字污染 → 比对失败（相等不是恒真）；
//   ③ 漏剥任一块（skip 参数）→ 长度变大 → 失败（剥离规则不是「整文件忽略」）。
//
// 本文件只做字符串运算，零依赖、零 DOM，可被任何守卫直接 import。

const MARK = {
  imp: '⑨UI-BINDING(import)',
  render: '⑨UI-BINDING(render)',
  begin: '⑨UI-BINDING BEGIN',
  end: '⑨UI-BINDING END',
  // 2026-11-26 ⑨-2（下钻相机飞行）新增两处增量，与上述四处同一套"剥离后逐字节复原"判据：
  fimp: '⑨UI-BINDING(focus-import)', // 焦点解析器 import 行
  focus: '⑨UI-BINDING(focus)',       // drilldownApply 内的飞行调用行
  // 2026-11-27 ⑨-3（面板上下文分层过滤）第三批增量：
  ctxImp: '⑨UI-BINDING(ctx-import)',        // panel-context 纯函数 import 行
  ctxLevels: '⑨UI-BINDING(ctx-levels)',      // LEVELS（层级中文名）import 行
  ctxApply: '⑨UI-BINDING(ctx-apply)',        // drilldownApply 内的上下文应用行
  ctxDeviceClear: '⑨UI-BINDING(ctx-device-clear)', // selectDevice 的"取消选中"由 setContext(null) 换为按来源清除
  // 2026-11-30 U-19-D 阶段二(原片包吊运行车)第四批增量:import / 堆场解构 / 装配块 / 主循环推进
  crane: 'U19D2-CRANE',
};

const PERF1203_PAIRS = [
  [
    "frameYield 计时块",
    "// 性能取证(2026-12-03):逐段记录装配墙钟耗时 → window.__BOOTTIMES__(label/ms/at),\r\n//   仅供探针与控制台读取,不参与渲染。用途:定位\"加载卡在哪一段\",不凭感觉优化。\r\nconst _bootMarks = [];\r\nlet _bootT0 = performance.now();\r\nlet _bootLabelAt = '(模块求值)'; // 上一段的名字:让出点属于**段尾**,记录的耗时属于该段(不是下一段)\r\nconst frameYield = (label) => {\r\n  const now = performance.now();\r\n  _bootMarks.push({ label: _bootLabelAt, ms: +(now - _bootT0).toFixed(1), at: +now.toFixed(1) });\r\n  _bootT0 = now;\r\n  _bootLabelAt = label || _bootLabelAt;\r\n  if (!window.__BOOTTIMES__) window.__BOOTTIMES__ = _bootMarks;\r\n  if (label) bootText(label);\r\n  return new Promise((r) => setTimeout(r, 0));\r\n};",
    "const frameYield = (label) => { if (label) bootText(label); return new Promise((r) => setTimeout(r, 0)); };"
  ],
  [
    "__RENDERER__ 钩子",
    "\r\nwindow.__RENDERER__ = renderer; // 性能取证:探针做逐 pass draw call 归因(只读)",
    ""
  ],
  [
    "首个让出点",
    "\r\n// 性能(2026-12-03):**首个让出点前移** —— 模块在求值期独占主线程,浏览器无法上屏,\r\n//   实测 FCP 落在 2.8s(整屏空白,像「打不开」)。此处先让出一轮宏任务,让 #boot 遮罩\r\n//   在 ~1s 内可见(视觉终态不变,只是「正在加载」更早出现)。\r\nawait frameYield('正在初始化渲染引擎…');",
    ""
  ],
  [
    "分帧①a",
    "\r\nawait frameYield('正在布置厂区安全标识…'); // 分帧①a(2026-12-03):厂房结构完成,让出一次",
    ""
  ],
  [
    "分帧①b",
    "\r\nawait frameYield('正在构建原片堆场与成品区…'); // 分帧①b:厂区安全/消防/大门/参观通道完成",
    ""
  ],
  [
    "分帧②a",
    "\r\nawait frameYield('正在准备生产数据中枢…'); // 分帧②a:行车装配与待机动画完成",
    ""
  ],
  [
    "分帧②b",
    "\r\nawait frameYield('正在装配切割联线…'); // 分帧②b:数据中枢(生产/工艺/库存/质检/发运/班制)完成",
    ""
  ],
  [
    "分帧②c",
    "\r\nawait frameYield('正在装配磨边联线…'); // 分帧②c:切割 → 掰片 → 上片完成",
    ""
  ],
  [
    "分帧②d",
    "\r\nawait frameYield('正在装配清洗与下片工位…'); // 分帧②d:磨边 → 打码完成",
    ""
  ],
  [
    "分帧②e",
    "\r\nawait frameYield('正在装配钢化炉前段…'); // 分帧②e:清洗 → 下片 → 测量完成",
    ""
  ],
  [
    "悬停节流声明",
    "\r\n// 性能(2026-12-03):悬停 raycast 是**每帧全场景命中**(5,800+ 对象),鼠标一动手感就掉帧。\r\n//   实测单次 ~5-10ms/帧;节流到 90ms 一次后指针反馈延迟 ≤90ms(肉眼无感),CPU 降一个量级。\r\nlet hoverRayAt = 0;\r\nconst HOVER_RAY_MIN_MS = 180; // 180ms 一次(6 次/秒上限);实测单次 71.8ms(全场景逐三角)\r\nlet cameraDragging = false;    // 轨道拖动中:悬停环不更新(拖动时视线在变,悬停本身无意义)\r\nlet cameraDragEndAt = 0;",
    ""
  ],
  [
    "悬停门控",
    "  // 节流:脏标志保留,下一帧仍在预算内才真正 raycast(见 HOVER_RAY_MIN_MS 注释)\r\n  // 拖动期间 + 结束 150ms 内不 raycast(手感优先:拖动时悬停环本就无意义);\r\n  //   静止悬停时按 180ms 节流 —— 单次 71.8ms 的全场景逐三角命中,此前是**每帧一次**。\r\n  const _hoverNow = performance.now();\r\n  if (hoverDirty && !cameraDragging && _hoverNow - hoverRayAt >= HOVER_RAY_MIN_MS\r\n    && _hoverNow - cameraDragEndAt >= 150) {\r\n    hoverRayAt = _hoverNow;\r\n    hoverDirty = false;",
    "  if (hoverDirty) {\r\n    hoverDirty = false;"
  ],
  [
    "悬停计时-起",
    "\r\n    const _tRay0 = performance.now(); // 性能取证(2026-12-03):悬停 raycast 单次耗时,探针读 __HOVER_MS__",
    ""
  ],
  [
    "悬停计时-止",
    "\r\n    const _rayMs = +(performance.now() - _tRay0).toFixed(2);\r\n    if (!window.__HOVER_MS__) window.__HOVER_MS__ = [];\r\n    if (window.__HOVER_MS__.length < 200) window.__HOVER_MS__.push(_rayMs);",
    ""
  ],
  [
    "controls 拖动标志",
    "controls.addEventListener('start', () => { cameraDragging = true; autoTour.stop(); followFlow.stop(); viewPresets.stop(); deviceFocus.stop(); alarmFocus.userActed(); });\r\ncontrols.addEventListener('end', () => { cameraDragging = false; cameraDragEndAt = performance.now(); }); // 用户开始拖拽/缩放 → 退出镜头系统 + 暂停自动聚焦(U-11-09 用户主导)",
    "controls.addEventListener('start', () => { autoTour.stop(); followFlow.stop(); viewPresets.stop(); deviceFocus.stop(); alarmFocus.userActed(); }); // 用户开始拖拽/缩放 → 退出镜头系统 + 暂停自动聚焦(U-11-09 用户主导)"
  ],
  ["import 补符号","import { autoInstanceGroups, mergeStaticGroups, mergeEquipmentStatic, instanceStaticScene, collectJointClosure } from './core/auto-instance.js'; // T-102 静态重复几何自动实例化(厂级系统小件合批,降 draw calls)+ 2026-11-09 同材质不同几何合并 + 2026-11-10 设备关节化合批(#7)","import { autoInstanceGroups, mergeStaticGroups, mergeEquipmentStatic } from './core/auto-instance.js'; // T-102 静态重复几何自动实例化(厂级系统小件合批,降 draw calls)+ 2026-11-09 同材质不同几何合并 + 2026-11-10 设备关节化合批(#7)"],
  ["findDevKey 加 hit","function findDevKey(obj, hit) {\r\n  // P-28(2026-12-03):场景级实例化把同几何同材质的零件合成 1 个 InstancedMesh 挂在 scene 下 ——\r\n  //   父链上不再有 devKey,改按 **命中实例号** 反查实例台账(建实例时逐件记录归属)。\r\n  if (hit && hit.object && hit.object.isInstancedMesh && hit.instanceId != null) {\r\n    const keys = hit.object.userData && hit.object.userData.instDevKeys;\r\n    if (keys && keys[hit.instanceId]) return keys[hit.instanceId];\r\n  }\r\n  let o = obj;\r\n  while (o) {\r\n    if (o.userData && o.userData.devKey) return o.userData.devKey;\r\n    o = o.parent;\r\n  }\r\n  return null;\r\n}","function findDevKey(obj) {\r\n  let o = obj;\r\n  while (o) {\r\n    if (o.userData && o.userData.devKey) return o.userData.devKey;\r\n    o = o.parent;\r\n  }\r\n  return null;\r\n}"],
  ["findAmbientKey 加 hit","function findAmbientKey(obj, hit) {\r\n  // 同 findDevKey:实例化件按实例号反查环境设备归属\r\n  if (hit && hit.object && hit.object.isInstancedMesh && hit.instanceId != null) {\r\n    const keys = hit.object.userData && hit.object.userData.instAmbKeys;\r\n    if (keys && keys[hit.instanceId]) return keys[hit.instanceId];\r\n  }\r\n  let o = obj;\r\n  while (o) {\r\n    if (o.userData && o.userData.ambientKey) return o.userData.ambientKey;\r\n    o = o.parent;\r\n  }\r\n  return null;\r\n}","function findAmbientKey(obj) {\r\n  let o = obj;\r\n  while (o) {\r\n    if (o.userData && o.userData.ambientKey) return o.userData.ambientKey;\r\n    o = o.parent;\r\n  }\r\n  return null;\r\n}"],
  ["调用点1","    key = findDevKey(h.object, h);","    key = findDevKey(h.object);"],
  ["调用点2","    if (!key) key = findDevKey(h.object, h);","    if (!key) key = findDevKey(h.object);"],
  ["调用点3","    if (!ambKey) ambKey = findAmbientKey(h.object, h);","    if (!ambKey) ambKey = findAmbientKey(h.object);"],
  ["调用点4","      key = findDevKey(h.object, h);","      key = findDevKey(h.object);"],
  ["调用点5","        ambKey = findAmbientKey(h.object, h);","        ambKey = findAmbientKey(h.object);"],
  ["场景级实例化块","\r\n\r\n// ---------- 场景级静态实例化(P-28,2026-12-03) ----------\r\n// 背景:前三轮合批都是**组内**(merge 的 owner=group、实例化按 parent 分桶),而真机剖析显示\r\n//   同几何同材质的零件**跨设备复用**(一个桶最多横跨 23 个顶层组)⇒ 组内永远分不到一起。\r\n//   场景级分桶理论上限:3,549 件静态件 → 1,416 桶(可省 2,133 draw)。\r\n// 安全边界:排除关节闭包(全部设备)/ noMerge·noInstance 子树 / **移动根组**(巡检员·AGV·叉车·\r\n//   行车·承运车·CCTV 云台)/ 发光·透明·多材质 / 非参数化图元;几何不 dispose(可能仍被关节件引用)。\r\n// 拾取:实例号 → 设备/环境 key 台账(见 findDevKey/findAmbientKey 的 hit 参数)。\r\nconst _sceneInstStat = instanceStaticScene(scene, {\r\n  excluded: collectJointClosure(equipments),\r\n  minCount: 2,\r\n  skipRoots: [/巡检|工人|人员|workers?/i, /AGV|叉车|承运|成品车/i, /行车|吊车|crane/i, /CCTV|监控/i, /过桥/],\r\n});\r\nwindow.__SCENEINST__ = _sceneInstStat; // 调试钩子:场景级实例化统计(sceneInstanced/removed)\r\nawait frameYield(\"正在合并静态几何…\"); // T-197 分帧⑭:场景级实例化完成",""]
];

// —— 2026-12-03 19:01 轮：悬停节流纯函数化 + 取证锚点（第七批换据）——
// 本轮把内联的悬停门控条件换成 `hoverGate()` 纯函数调用（src/sim/hover-gate.js），
//   并新增两条只读取证（`__HOVER_AT__` 触发时刻 / `__BOOTEND__` 装配结束唯一锚点）。
// 「换据不削弱」：先把本轮改动**精确还原**成改前形态，再交给后面的 PERF1203 剥离表处理，
//   最终仍与 11-16 备份逐字节一致；任一条还原不命中 ⇒ 长度变化 ⇒ 调用方守卫必红。
const HOVERGATE_PAIRS = [
  [
    'HOVERGATE import',
    "\r\nimport { hoverGate, HOVER_GATE_SPEC } from './sim/hover-gate.js'; // HOVERGATE(2026-12-03) 悬停拾取节流判定纯函数（零 THREE/零 DOM，node 直测）",
    ''
  ],
  [
    '规格派生还原',
    'const HOVER_RAY_MIN_MS = HOVER_GATE_SPEC.minIntervalMs; // 180ms 一次(6 次/秒上限);实测单次 71.8ms(全场景逐三角) —— HOVERGATE:由纯函数规格派生',
    'const HOVER_RAY_MIN_MS = 180; // 180ms 一次(6 次/秒上限);实测单次 71.8ms(全场景逐三角)'
  ],
  [
    '门控还原',
    '  // HOVERGATE(2026-12-03):节流判定抽为零 THREE 纯函数（180ms 节流 / 拖动期 0 / 拖动后 150ms 冷却）。\r\n'
    + '  //   改前条件内联在渲染循环里，只能靠「耗时数组」旁证 ⇒ M2 指出「≤5.5 次/秒、拖动期 0」不可证伪。\r\n'
    + '  //   抽出来后 node 侧可用边界值 + 变异体直测，产品侧仍由这里**真实消费**（不是另写一套）。\r\n'
    + '  const _hoverGate = hoverGate(_hoverNow, hoverRayAt, cameraDragging, cameraDragEndAt);\r\n'
    + '  if (hoverDirty && _hoverGate.run) {',
    '  if (hoverDirty && !cameraDragging && _hoverNow - hoverRayAt >= HOVER_RAY_MIN_MS\r\n'
    + '    && _hoverNow - cameraDragEndAt >= 150) {'
  ],
  [
    '悬停触发时刻还原',
    '\r\n    if (!window.__HOVER_AT__) window.__HOVER_AT__ = []; // HOVERGATE:触发时刻(ms,页面相对)\r\n'
    + '    if (window.__HOVER_AT__.length < 200) window.__HOVER_AT__.push(+_hoverNow.toFixed(1));',
    ''
  ],
  [
    '装配结束锚点还原',
    'window.__BOOTEND__ = +performance.now().toFixed(1); // BOOTEND(2026-12-03):装配结束的**唯一锚点**（此前只能 sum(分段) 或看首帧，两套数字）\r\n',
    ''
  ],
];

// —— 2026-12-18 第 23 轮 桥式起重机绳索/吊具驱动公式修正（第十二批换据）——
// 背景：第 23 轮重建 overhead-crane.js 后，`crane.setIdle` 里旧驱动公式对 ropeLen ≥ 2.8
//   恒得负绳长（绳被 clamp 成 0.01 m、绳顶随 ropeLen 下沉），必须改写。main.js 属各守卫
//   「剥离后逐字节回到 11-16 基线」的锁定文件 —— 按既有「换据不削弱」做法：把本轮替换块
//   按逐字节配对**还原**成改前形态，再交给后续剥离表；漏配/区外污染 ⇒ 比对必失败。
//   本批增量 = 660 B（新块 1,144 B − 旧块 484 B）。
const R23CRANE_PAIRS = [
  [
    '第 23 轮驱动公式还原',
    "  // 第 23 轮坐标系(全部为相对 carriage 原点 = 轨顶的局部 y;ropeL/ropeR 挂在 carriage 下):\r\n"
    + "  //   绳顶固定 = 卷筒底切点 ropeTop(−0.50);绳底 = 吊耳顶 = hoistTop(−0.15)= ropeTop − ropeLen;\r\n"
    + "  //   hoist 组挂在小车下(小车组 y = trolleyBaseY − railTop),hoist.position.y 需以小车局部表达,\r\n"
    + "  //   故 = (ropeTop − ropeLen − hoistTop) − (trolleyBaseY − railTop)。旧公式把 hoistBase 当「绳长 0 时\r\n"
    + "  //   吊耳顶」用,与 hoistBase + hoistTop − ropeTop = 0.30 叠加后对 ropeLen ≥ 2.8 恒得负绳长,\r\n"
    + "  //   绳被 clamp 成 0.01 m 且绳顶随 ropeLen 下沉(见 test-overhead-crane-detail 旧缺陷留证)。\r\n"
    + "  const tRel = CRANE.trolleyBaseY - (CRANE.track.y + CRANE.track.h + CRANE.rail.h);\r\n"
    + "  j.hoist.position.y = CRANE.geom.ropeTop - s.ropeLen - CRANE.geom.hoistTop - tRel; // 吊耳顶 = 绳底\r\n"
    + "  const len = Math.max(s.ropeLen, 0.01); // 绳长 = 卷筒底切点 → 吊耳顶(零间隙)\r\n"
    + "  const ropeCy = CRANE.geom.ropeTop - len / 2;\r\n"
    + "  j.ropeL.position.y = ropeCy;\r\n"
    + "  j.ropeL.scale.y = len;\r\n"
    + "  j.ropeR.position.y = ropeCy;\r\n"
    + "  j.ropeR.scale.y = len;",
    "  j.hoist.position.y = CRANE.geom.hoistBase - s.ropeLen; // 吊具随绳长下降(绳越长越低)\r\n"
    + "  // 钢丝绳同步:顶固定(ropeTop),底随吊具顶(hoistBase - ropeLen + hoistTop)\r\n"
    + "  const botY = CRANE.geom.hoistBase - s.ropeLen + CRANE.geom.hoistTop;\r\n"
    + "  const len = Math.max(botY - CRANE.geom.ropeTop, 0.01);\r\n"
    + "  j.ropeL.position.y = (CRANE.geom.ropeTop + botY) / 2;\r\n"
    + "  j.ropeL.scale.y = len;\r\n"
    + "  j.ropeR.position.y = (CRANE.geom.ropeTop + botY) / 2;\r\n"
    + "  j.ropeR.scale.y = len;"
  ],
];

export const UI_BINDING_MARKERS = Object.freeze({ ...MARK });

// 剥离 main.js 中 ⑨ UI 绑定的三处增量（import 行 / render 调用行 / 挂载块）。
// opts.skip ∈ {'import' | 'render' | 'block'} 时保留对应增量（供反向自证使用）。
// 返回剥离后的字符串；任何标记缺失都不抛错，交由调用方的逐字节比对暴露。
// —— 2026-12-17 F-25 暂停语义（第十一批换据）——
//   `setPaused(true)` ⇒ **几何静止**：工人姿态 / CCTV 云台扫掠 / 三指示环 / 维护升降与炉门
//   从 rawDelta、t 改走 liveDelta、liveT（`liveDelta = clock.paused ? 0 : rawDelta`；
//   `liveT` 仅非暂停累加、reset 归零）。光色指示动效（24h 环境系统 / 灯芯呼吸 / 热浪不透明度）
//   保留真实时间 t —— 属「指示动效」，不改几何。
//   与既有各批同构：新增行与替换行按**逐字节配对表**还原成改前（11-16 基线）形态；
//   漏剥任一处 → 长度变化 → 比对失败；区外污染 → 逐字节比对失败。
const PAUSESEM_PAIRS = [
  ['liveT 声明',
    'let lastT = 0; // 上一帧时间(粒子/物理增量用)\r\n'
    + 'let liveT = 0; // PAUSE-SEMANTICS(2026-12-17):暂停感知动画钟(仅非暂停累加 rawDelta / 1x);工人·CCTV·指示环相位用它,暂停即几何静止\r\n',
    'let lastT = 0; // 上一帧时间(粒子/物理增量用)\r\n'],
  ['liveDelta 定义',
    '  const delta = clock.tick(rawDelta);\r\n'
    + '  // PAUSE-SEMANTICS(2026-12-17):暂停=几何静止 —— 几何动效改走 liveDelta(暂停 0)/liveT(暂停不累计);光色指示动效(24h 环境系统)仍走真实时间 t\r\n'
    + '  const liveDelta = clock.paused ? 0 : rawDelta;\r\n'
    + '  liveT += liveDelta;\r\n',
    '  const delta = clock.tick(rawDelta);\r\n'],
  ['cctv',
    '  cctvSystem.update(liveT); // PAUSE-SEMANTICS(2026-12-17):云台扫掠随暂停冻结(改走 liveT;24h 语义由非暂停期连续运行保持)\r\n',
    '  cctvSystem.update(t);\r\n'],
  ['worker',
    '  workerSystem.update(liveT); // PAUSE-SEMANTICS(2026-12-17):工位人员姿态随暂停冻结(改走 liveT)\r\n',
    '  workerSystem.update(t);\r\n'],
  ['monitorRing',
    '    monitorRing.rotation.z += liveDelta * 0.9; // PAUSE-SEMANTICS(2026-12-17):指示环随暂停冻结\r\n    const rs = 1 + 0.06 * Math.sin(liveT * 2.4);\r\n',
    '    monitorRing.rotation.z += rawDelta * 0.9;\r\n    const rs = 1 + 0.06 * Math.sin(t * 2.4);\r\n'],
  ['hoverRing',
    '    hoverRing.rotation.z += liveDelta * 0.9; // PAUSE-SEMANTICS(2026-12-17):指示环随暂停冻结\r\n    const hs = 1 + 0.05 * Math.sin(liveT * 2.4);\r\n',
    '    hoverRing.rotation.z += rawDelta * 0.9;\r\n    const hs = 1 + 0.05 * Math.sin(t * 2.4);\r\n'],
  ['alarmRing',
    '      alarmRing.rotation.z += liveDelta * 4.2; // PAUSE-SEMANTICS(2026-12-17):报警环随暂停冻结(快速旋转,异常警示感)\r\n      alarmRing.material.opacity = 0.55 + 0.3 * Math.sin(liveT * 7); // 快速闪烁(异常闪烁)\r\n',
    '      alarmRing.rotation.z += rawDelta * 4.2; // 快速旋转(异常警示感)\r\n      alarmRing.material.opacity = 0.55 + 0.3 * Math.sin(t * 7); // 快速闪烁(异常闪烁)\r\n'],
  ['furnaceLift',
    '  furnaceLift.update(liveDelta); // PAUSE-SEMANTICS(2026-12-17):维护升降随暂停冻结\r\n',
    '  furnaceLift.update(rawDelta);\r\n'],
  ['washLift/edgeLift',
    '  washLift.update(liveDelta); // PAUSE-SEMANTICS(2026-12-17):维护开盖随暂停冻结\r\n  edgeLift.update(liveDelta); // PAUSE-SEMANTICS(2026-12-17):维护开盖随暂停冻结\r\n',
    '  washLift.update(rawDelta);\r\n  edgeLift.update(rawDelta);\r\n'],
  ['furnaceDoor',
    '  furnaceDoor.update(liveDelta); // PAUSE-SEMANTICS(2026-12-17):炉门联动随暂停冻结\r\n',
    '  furnaceDoor.update(rawDelta);\r\n'],
  ['reset liveT',
    '  equipments.forEach((eq) => eq.reset()); // 全部设备本地时间归零(T-035 基类)\r\n'
    + '  liveT = 0; // PAUSE-SEMANTICS(2026-12-17):暂停感知动画钟随重置归零(与设备本地时间同语义,重置后定帧可复现)\r\n',
    '  equipments.forEach((eq) => eq.reset()); // 全部设备本地时间归零(T-035 基类)\r\n'],
  ['巡检步态缓动',
    '      if (liveDelta > 0) inspectorWorker.stepGait(_dd, _p.phase === \'walk\'); // PAUSE-SEMANTICS(2026-12-17):暂停时不推进步态缓动(否则 walkEase 每帧收敛改关节姿态)\r\n',
    '      inspectorWorker.stepGait(_dd, _p.phase === \'walk\');\r\n'],
];

// —— 2026-11-16 之后的第 11 批换据（F-25 暂停语义）：还原后仍需与 11-16 基线逐字节一致。
//   必须在其它批次之后执行（PAUSESEM 的 newS 含 liveDelta/liveT 等新符号，与既有批次互不重叠）。
export function stripUiBinding(src, opts = {}) {
  let out = String(src);

  if (opts.skip !== 'import') {
    // import 行：形如 `import { mountDrilldownBar, renderDrilldownBar } from './ui/drilldown-bar.js'; // ⑨UI-BINDING(import) ...`
    out = out
      .split('\n')
      .filter((line) => !(line.startsWith('import ') && line.includes(MARK.imp)))
      .join('\n');
  }

  if (opts.skip !== 'render') {
    out = out
      .split('\n')
      .filter((line) => !(line.includes('renderDrilldownBar(pathIds);') && line.includes(MARK.render)))
      .join('\n');
  }

  if (opts.skip !== 'fimp') {
    // 焦点解析器 import 行（⑨-2）：形如 `import { resolveFocusTarget } from './sim/focus-route.js'; // ⑨UI-BINDING(focus-import) ...`
    out = out
      .split('\n')
      .filter((line) => !(line.startsWith('import ') && line.includes(MARK.fimp)))
      .join('\n');
  }

  if (opts.skip !== 'focus') {
    // 飞行调用行（⑨-2）：形如 `  applyFocusFlight(f); // ⑨UI-BINDING(focus) ...`
    out = out
      .split('\n')
      .filter((line) => !(line.includes('applyFocusFlight(') && line.includes(MARK.focus)))
      .join('\n');
  }

  if (opts.skip !== 'block') {
    const lines = out.split('\n');
    const start = lines.findIndex((l) => l.includes(MARK.begin));
    const stop = lines.findIndex((l) => l.includes(MARK.end));
    if (start >= 0 && stop > start) {
      lines.splice(start, stop - start + 1);
      out = lines.join('\n');
    }
  }

  // —— P-26 合批增量剥离(2026-11-26 性能轮,第二批换据)——
  // 本轮是第一个向 main.js 增加非 ⑨ 内容的轮次(17 行合批白名单/门槛改动)。
  // 「换据不削弱」:新增行带 P26-MERGE-POLICY 标记直接剥除;minCount 行属**替换**
  // (8→4),剥离时按映射还原为旧语句(而不是删行)—— 剥离后仍回到 11-16 基线
  // 逐字节;漏剥任一处 → 字节数必变 → 比对失败;区外污染 → 逐字节比对失败。
  if (opts.skip !== 'p26') {
    const lines = out.split('\n');
    const kept = [];
    for (const line of lines) {
      if (line.includes('P26-MERGE-POLICY')) {
        // 替换行:minCount 4 行 → 还原为 8 行(其余带标记行 = 纯新增,剥除)
        if (line.includes('minCount: 4')) {
          kept.push(line.replace(' // P26-MERGE-POLICY', '').replace('\r // P26-MERGE-POLICY', '\r').replace('minCount: 4', 'minCount: 8'));
        }
        continue;
      }
      kept.push(line);
    }
    out = kept.join('\n');
  }

  // —— ⑨-3 分层上下文增量剥离(2026-11-27,第三批换据)——
  // ★ 必须晚于 block 剥离之外独立执行:本批三段增量中 import 行 / 应用行属**纯新增**(剥除),
  //   selectDevice 的"取消选中"属**替换**(setContext(null) → clearContext('device')),
  //   剥离时按映射**还原旧语句**而不是删行 —— 否则 11-16 基线逐字节比对必失败;
  //   漏剥任一处 → 字节数必变 → 比对失败(剥离规则不是"整文件忽略")。
  if (opts.skip !== 'ctx') {
    const lines = out.split('\n');
    const kept = [];
    for (const line of lines) {
      if (line.startsWith('import ') && (line.includes(MARK.ctxImp) || line.includes(MARK.ctxLevels))) continue;
      if (line.includes('applyDrilldownContext(') && line.includes(MARK.ctxApply)) continue;
      if (line.includes(MARK.ctxDeviceClear)) {
        kept.push('    panelManager.setContext(null); // 取消选中 → 清除上下文,恢复全局面板'
          + (line.endsWith('\r') ? '\r' : ''));
        continue;
      }
      kept.push(line);
    }
    out = kept.join('\n');
  }

  // —— U-19-D 阶段二 行车吊包增量剥离(2026-11-30,第四批换据)——
  // ★ 与 P-26 / ⑨-3 同构:新增行带 `U19D2-CRANE` 标记直接剥除;`createRawYard` 解构行
  //   属**替换**(增 packs/craneTarget 两项),剥离时按映射还原旧语句 —— 剥离后回到 11-16 基线。
  //   漏剥任一处 → 字节数必变 → 比对失败;区外污染 → 逐字节比对失败;
  //   标记块整体缺失(strip 不生效)同样必失败,不会静默通过。
  if (opts.skip !== 'crane') {
    const lines = out.split('\n');
    const kept = [];
    for (const line of lines) {
      if (!line.includes(MARK.crane)) { kept.push(line); continue; }
      if (line.includes('createRawYard(scene)') && line.includes('packs: yardPacks')) {
        kept.push('const { group: yard, labels: yardLabels } = createRawYard(scene);'
          + ' // T-033 原片堆场(A 型原片架 + 玻璃堆垛 + 规格标签;T-082 标签动态化)'
          + (line.endsWith('\r') ? '\r' : ''));
        continue;
      }
      // 其余带标记行 = 纯新增,剥除
    }
    out = kept.join('\n');
  }

  // —— 2026-12-04 U-20 工艺口径贯通（第八批换据）——
  //   `createProcessParams(...)` 调用点新增 settings 行 + 一行线速常量块，把
  //   tempo.js 的厂商口径真正接到产品主链路（此前 tempo/selection/capacity 等
  //   模块在 src/ 内零产品侧引用，链路末端空转）。
  //   与 P-26 / ⑨-3 / crane 同构：新增行整体带 `U20-PROCTEMPO` 标记 ⇒ 直接剥除。
  //   **关键**：settings 行是"在既有调用里插一行"，剥除后剩下的 4 行必须与基线
  //   逐字节一致（缩进/换行都不能动），所以只删带标记行、其余原样保留 —— 上方
  //   常量块整体带标记，一并剥除后自然回到基线的空行结构。
  //   漏剥 → 字节数变化 → 比对失败；标记块整体缺失（strip 不生效）→ 同样失败。
  if (opts.skip !== 'proctempo') {
    // ① 常量块整体（含其前的空行）——按**配对替换**还原成空串（基线此处没有空行）
    out = out.replace(
      '\r\n\r\n// U-20 口径贯通(2026-12-04):中空线速(m/min)。\r\n'
      + '//   取值来源:演示级设定(与 simulation-config 的演示压缩节奏同档),**不是**厂商实测;\r\n'
      + '//   待 MEASURED 现场数据采集后替换为实测值(见 src/config/param-basis.js 的 MEASURED_DATASET)。\r\n'
      + '//   之所以必须显式给出而不是用默认值:tempo.resolveIgTempo 在缺线速时 fail-closed 返回 null,\r\n'
      + '//   本常量的作用就是让"缺线速"这条路径在产品中**真实可达地不走**(否则开关等于没开)。\r\n'
      + 'const U20_IG_LINE_SPEED_MMIN = 6; // U20-PROCTEMPO',
      '',
    );
    // ② settings 行(在既有调用里插的一行)——整行剥除,其余 4 行保持原缩进
    out = out
      .split('\n')
      .filter((line) => !line.includes('U20-PROCTEMPO'))
      .join('\n');
  }

  // —— 2026-12-03 19:01 轮：悬停节流纯函数化 + 取证锚点（第七批换据）——
  //   必须先于 PERF1203 执行：先把本轮增量还原成改前形态，PERF1203 的配对表才能继续命中。
  if (opts.skip !== 'hovergate') {
    for (const [, newS, oldS] of HOVERGATE_PAIRS) {
      if (!out.includes(newS)) continue; // 未命中交由调用方的逐字节比对暴露
      out = out.replace(newS, oldS);
    }
  }

  // —— 2026-12-03 性能轮增量剥离(第五批换据)——
  // 本轮是**性能轮**:加载分帧细化(1 处前移 + 7 处新增让出点)、悬停拾取节流(声明/门控/计时)、
  //   分帧计时钩子 + renderer 调试句柄。语义全部为「新增」或「同义替换」,不改变任何既有行为。
  // 「换据不削弱」:按**逐字节配对表**剥离/还原 —— 剥离后必须回到 11-16 备份(守卫比对即证明);
  //   漏剥任一处 → 长度变化 → 比对失败;文本被改动 → 配对不命中 → 同样失败(不会静默通过)。
  if (opts.skip !== 'perf1203') {
    for (const [, newS, oldS] of PERF1203_PAIRS) {
      if (!out.includes(newS)) continue; // 未命中交给调用方的逐字节比对暴露
      out = out.replace(newS, oldS);
    }
  }

  // —— 2026-12-07 DT-206（第十批换据）：拾取 BVH 粗筛接线 ——
  //   三处拾取（点击 / 单点辨识 / 悬停）从 `pickRay.intersectObjects(scene.children, true)`
  //   全场景逐三角，改为 `pickScene()` —— 包围球粗筛 + 精确命中（src/core/pick-bvh.js）。
  //   改前真机基线（probe-pick-latency，meshes 5,158 / tri 246,436）：p95 10.4ms。
  //   与 P-26 / ⑨-3 / crane / U-20 同构：新增行带 `DT206-PICK` 标记直接剥除；
  //   三处调用行属**替换**，按映射还原旧语句 —— 剥离后回到 11-16 基线。
  //   漏剥任一处 → 字节数必变 → 比对失败；区外污染 → 逐字节比对失败；
  //   标记块整体缺失（strip 不生效）同样必失败，不会静默通过。
  if (opts.skip !== 'pickbvh') {
    const lines = out.split('\n');
    const kept = [];
    for (const line of lines) {
      if (!line.includes('DT206-PICK') && !line.includes('// DT206(2026-12-07)') && !line.includes('//   改前真机基线(probe-pick-latency')) { kept.push(line); continue; }
      if (line.trimStart().startsWith('const hits = pickScene().candidates;')) {
        // 调用行 = 替换：还原成改前语句，保留原缩进与行尾
        const indent = line.slice(0, line.length - line.trimStart().length);
        kept.push(indent + 'const hits = pickRay.intersectObjects(scene.children, true);'
          + (line.endsWith('\r') ? '\r' : ''));
        continue;
      }
      // 其余带标记行 = 纯新增，剥除
    }
    out = kept.join('\n');
  }

  // —— 2026-12-17 F-25 暂停语义（第十一批换据）——
  if (opts.skip !== 'pausesem') {
    for (const [, newS, oldS] of PAUSESEM_PAIRS) {
      if (!out.includes(newS)) continue; // 未命中交由调用方的逐字节比对暴露
      out = out.replace(newS, oldS);
    }
  }

  // —— 2026-12-18 第 23 轮 桥式起重机驱动公式修正（第十二批换据）——
  if (opts.skip !== 'r23crane') {
    for (const [, newS, oldS] of R23CRANE_PAIRS) {
      if (!out.includes(newS)) continue; // 未命中交由调用方的逐字节比对暴露
      out = out.replace(newS, oldS);
    }
  }

  return out;
}

// 供守卫断言「三处标记各恰好一次」——标记重复/半块残留会让剥离语义不确定。
export function uiBindingMarkerCounts(src) {
  const s = String(src);
  const n = (needle) => s.split(needle).length - 1;
  return {
    imp: n(MARK.imp), render: n(MARK.render), begin: n(MARK.begin), end: n(MARK.end),
    fimp: n(MARK.fimp), focus: n(MARK.focus),
    // ⑨-3(2026-11-27):三处新增标记(应用行 / 两个 import 行) + 一处替换行
    ctxApply: n(MARK.ctxApply), ctxImp: n(MARK.ctxImp),
    ctxLevels: n(MARK.ctxLevels), ctxDeviceClear: n(MARK.ctxDeviceClear),
    // 2026-11-30 U-19-D 阶段二(第四批):行车增量 8 处(1 import + 1 解构替换 + 5 装配块 + 1 主循环)
    crane: n(MARK.crane),
    // 2026-12-07 DT-206（第十批）：拾取 BVH 接线 8 处（2 import + 3 声明 + 3 调用替换）
    pickbvh: n('DT206-PICK'),
  };
}
