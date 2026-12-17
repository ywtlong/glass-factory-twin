# 玻璃厂数字孪生 — 长期记忆

只留跨会话状态、纪律与坑。流水与逐轮数字快照查 BACKLOG / PROGRESS / 当日日志 / docs 报告 / 自动化记忆，原文不另存。
（2026-11-16 03:26 四次整理：注入上下文中的超长版本是旧缓存；磁盘以 02:52 三次压缩版 14,264 B 为准，本轮去重合并并更新 03:26 状态。历史基线原文不追溯改写。）

## 一、状态（最新：2026-11-16 09:50 · P1 ⑦ KPI 偏差 ellipsis 截断治理轮）

- **基线**：线上 = dist = 暂存 = `index-ChyucJAs.js`（225 模块 / 1,157,289 B / sha `296dec1a…`，三方 `cmp` 0；three chunk 851,598 B / `c1c1c611…` 未变）。收口轮复跑 build 主包 sha **逐字节未变**（零 `src/` 改动）→ **不重新发布**。`test:all` 218/218；`test-alarm-grouping` **286/0**（分列：前置条件 `C9_PRECOND` 19 / 检出力主干 267）、`test-alarm-delay` **170/0**、`test-label-governance` 368/0、`test-drilldown-process` 215/0；`test:live` 5/5；归档 `--verify` 14/0；sharecode `FE36IIUCED` 未轮换；PROGRESS **61,949 B < 64KB**（余量约 3.6 KB，下轮追加前先查）。**两套闸门数字按轮次隔离**，06:12 派发轮与 07:30 收口轮同值不构成互证。
- **本轮**：06:12 轮派发的 M2 报告 **07:17:44** 落盘（21,898 B / `fffc0cb4…`），晚于 A 阶段收口 07:11 → 「落盘即当轮收口」。主引擎**亲自实跑**只读取证脚本：6 项「缺陷成立」100% 复现、5 项「缺陷定性」逐条复核成立；`restored(Math.min 变异体) === gpBak` 为 false 确证红队兜底定性。**P1=0 接受**；红队 6 项 P2 全处置（4 加固 / 2 登记），**主引擎复算新增 P2-7**（备份目录实有 16 份，隐藏原件 `.workbuddy_memory_MEMORY.md` 12,491 B / `d5f80413…` 未被 MANIFEST 登记，红队按表格行核 15/15 未发现）补登记销账。可信度「有条件可信」→**「可信（含 2 项已登记未修复边界）」**：① `REBASE` 本质仍是守卫源码文本自证（真实门禁 = 9+7 份 `Buffer.compare` 与 `restored === gpBak`）；② `c9Verdict()` 参数域仍 `{1,2,4}` + 默认 3，全域行为由 `C9_KERNEL` 另立判据兜住、二者不合并。**红队 §3 六项**：五项已补位，归档执行态 18/0 因重跑会改写 PROGRESS **不重跑**，以 `--verify 14/0` + mtime 佐证为**部分补位、不粉饰**。加固仅 2 守卫 + 文档，零 `src/` / 零几何 / 零快捷键。M2 报告仅尾部追加第五节（→ 29,144 B，前缀 `head -c 21898` sha 不变）；params §31 补注（→ 189,036 B，179,810 B 前缀 `3016215829b2d9fc` 不变）；06:12 简报追加第十一节（→ 16,465 B）。
- **池与下一轮**：剩 ⑨ UI 绑定、⑩ 角色视图、ISA-101 四层重排、P2-2 fx 纹理层归一、两项观察候选、KPI ellipsis。池非空、连续无动作 0、候选顺延 0；M2 本轮为收口轮不重复派发、**下一轮按每 2 轮 ≥1 次重新派发**，报告落盘后按「落盘即当轮收口」优先。触发描述「A1 残余 4 项 / A2 五行因果链 / A2→A5」滞后约一个月，以代码与完成记录为准不采信。06:12 细节见 BACKLOG / 简报第一~十节 / 当日日志。
- **09:50 状态（覆盖上方 07:30 三行快照，原文不改写）**：线上 = dist = 暂存 = `index-DPDvizrx.js`（226 模块 / 1,158,734 B / sha `78a5071b…`，三方 `cmp` 0；three chunk 851,598 B / `c1c1c611…` 未变）；A 阶段复跑 build 主包 sha 逐字节未变（探针修复只改 `scripts/`）→ 不重新发布。`test:all` 219/219；`test-kpi-deviation-view` **342/0**、`test-kpi-trend` 266/0、`test-alarm-grouping` 286/0、`test-alarm-delay` 170/0、`test-label-governance` 368/0、`test-drilldown-process` 215/0；本地 / 线上异源探针各 **40/0**；`test:live` 5/5；归档 `--verify` 16/0；M3 三次取样 6304/196/509/2028、帧异常 0；sharecode `FE36IIUCED` 未轮换；PROGRESS **62,327 B < 64KB**（`--verify` 时点 60,570 B 为另一快照，不可互算）。**本轮**销账 KPI 偏差 ellipsis（4 模块文件 ≤10、零几何 / mesh 0 / 零快捷键，params §32、设计 5z 行、备份 14 原件 + MANIFEST），遗留复核回填 `drilldown-process.js` 头注释；守卫 297/9 → 298/8 → 342/0。**池**：剩 ⑨ UI 绑定（下一轮首选，须先做跨模块边界清单与守卫换据方案）、⑩ 角色视图、ISA-101 四层重排、P2-2 fx 纹理层归一、两项观察候选；池非空、连续无动作 0、候选顺延 0；本轮按「每 2 轮 ≥1 次」重新派发独立只读红队，**已派发 ≠ 已独立验证**，报告 A 阶段后落盘则下一轮「落盘即当轮收口」优先、候选顺延 1 次。

## 二、权威与流程
- **BACKLOG 唯一改动来源**；池空 = 仅健康检查（回归 + build + 文档一致性 + 基线核对），无动作合法且优先；禁止发明任务。优先级 USER（点名免价值三问）> 路线图 > P1 > P2（须过价值三问）；每轮一项、源码 ≤10 文件。
- M1 表行与代码 spec 同轮同改；M2 红队每 2 轮 ≥1 次证伪式独立验证；M3 基线无未解释变化；M4 断言含参数对照；M5 判据可证伪。
- 文档：plan / params（§16.5 边界、§18~§31 十行表）/ modeling-provenance / cockpit-interaction-redesign；PROGRESS 追加前查 64KB，超先归档 `docs/progress-archive.md`；用户点名专项轮只在 docs 留痕。
- 自动化 automation-1785677311825 每 30 分钟。留痕链 = BACKLOG 完成记录 → PROGRESS 指针与记录（≤500 字）→ 当日日志 → 本文件 → 自动化记忆 → 简报；改前备份 `_bak-pdca-<时间戳>/` + MANIFEST（逐份字节数与 sha256）。「落盘即当轮收口」：M2 报告送达即取为唯一任务逐条复算、原文不改写仅尾部追加；派发轮内落盘不新增轮次；完成记录 ⑨ 的「下一轮唯一任务」优先。

## 三、架构
- `src/config` 参数 / `src/fx` 效果 / `src/simulation` 与 `src/sim` 纯逻辑（零 THREE/DOM，可 node 直测）/ `src/ui`；设备 `createXxx(scene)` → `{root,joints,update}`；`eq.reg`、`eq.setIdle`。
- +z 南 −z 北；设备 `pos` 唯一事实源，改坐标 / 屋盖 / 路径前必 grep 全库引用。中空 1 件 = 2 片 + 1 铝框，比件数只数 lead 片。新快捷键同步 `test-shortcut-hints.mjs` 的 `known` 白名单。
- 分帧（T-197）：main.js 17 个 `await frameYield(label)`（中文文案 + `setTimeout(0)`，**勿用 rAF**）；vite target es2022（TLA）；**TDZ 纪律：拾取监听器 → deviceFocus 声明链间严禁插让出点**；AUTOTOUR 锚定 bootDone。
- 语义层各自独立事实源、互不硬对照：`status-palette`、`alarm-palette`、`line-lamp-palette`、`order-lamp-palette`（+ `isUrgentOrderLamp()` 消费于 main.js 遥测）、`andon-palette`、`label-governance`、`alarm-advice` / `alarm-debounce` / `alarm-grouping` / `alarm-delay`、`kpi-trend`、`drilldown-process`。同值不同语义须独立声明、不别名化。

## 四、构建 / 部署 / 线上取证
- 构建前必 `node scripts/dev-stop.mjs`（停 5199/5299/5173 防 EPERM）；部署 `deploy-stage.mjs` → `workbuddy_sites_deploy(glass-twin-site, glass-factory-twin, userAskedToPublish=true)`，工具不可用 / 失败 / 被拒**跳过不阻断**；部署后强制 `npm run test:live`。回归只用 `npm run test:all`；浏览器探针用 `probe-` / `verify-` 前缀（`test-` 会被 glob 误纳）。
- 平台启用 sharecode 校验，裸域名 403；完整链接 `https://glass-factory-twin-23864.app.workbuddy.host/?sharecode=FE36IIUCED`。`verify-live.mjs` 默认 URL 由 `live-sharecode.mjs` + `docs/live-sharecode.txt` 解析；重新发布会轮换码，须同步文件并复跑哨兵；判据 ① 含错误页守卫。手写 `__wb_rsc` cookie 取资源 403；须先访问带码入口写 Set-Cookie，或资源 URL 追加 `?sharecode=`（可直接 sha256 比对主包）。
- 线上 bundle 检索**不能用源码符号名**（minify 改写）；证据三级：大小 < sha256 + `cmp` < 真机特征检索（用压缩后保留的中文字面量）。favicon 在**根目录**不在 `assets/`。零源码改动且 dist 逐字节未变时**不重新发布、不补造发布回执**。
- 本地预览 `PORT=52xx HOST=127.0.0.1 ROOT=../glass-twin-site node scripts/serve.mjs`；Chromium 须 `--no-proxy-server` / `AGENT_BROWSER_PROXY_BYPASS`；端口占用时旧服务结果须弃用、换干净端口重跑；用完清理后台任务。agent-browser 挂起 → 清 `~/.agent-browser/{pid,port,stream,engine}` 或 playwright-core 直驱 chrome.exe（详见用户级记忆）。

## 五、测试与守卫纪律
- 退出码即权威；几何改动须三维 AABB 干涉断言 + `updateWorldMatrix(true,false)`；行为改动须补参数对照断言（非仅存在性）。回归全绿 ≠ 线上可用：`__FRAME_ERRORS__`（对象，取 `.count()`）、`test:live`；CSS 文本 ≠ 计算样式；截图最终仲裁；位移按仿真秒（`__CLOCK__`）归算。
- 守卫须**反向自证**：恒空判据注入同一主体断言集须产 ≥N 失败；判据抽 `verdict` 函数共用（合法基准被接受 + 单字段 / 单类变体被拒）；锚点按标题检索；渲染分支须抽零 DOM 纯函数被产品侧真实消费。去注释器须有字符串状态；变异归因覆盖全部不变量。
- 文档防漂移四件套（标题切片 / 内容锚点 / 长度下界 / 交付物落盘）；新增末节后旧守卫「切到文件末尾」会污染前节，正解按下一节同级标题截断 + 切片有效性断言；「换据不削弱」须按**旧断言形态**精确检测（宽式规则 + 归因按标签集合）。
- **所有「当前指针」字面量锚点都会随标签演进失效**（含归档脚本 `--verify`、旧守卫 ⑦ 段），统一按时间戳正则并允许「当前 / 上一」；PROGRESS 64KB 归档后须立刻复跑受影响旧守卫，按「主文件 ∪ 归档」结构化定位 + 反向自证。
- 断言数 / 字节数由命令输出回填，过程快照**不可互算**；「回填前失败」须精确落本轮新增文档段（暴露守卫自身缺陷的关键窗口）。容差受 `toFixed(3)` 约束；堆采样 GC 噪声 → 确定性计数。
- 引用比较不是「不别名化」的可证伪判据，须用「改一方而另一方不变」的变异验证；零视觉变化最强证据 = 双版本材质色 / emissive / instanceColor / mesh 数逐位一致；散落字面量登记为事实源键须以**备份原件取证**。
- 探针 ⓪ 反证须「合法基准被接受 + 单字段变异被拒」，否则新增字段让所有伪造结果因 undefined 被拒、形成恒真反证；与 `cfg.hold` / `minGap` 并联门限共存时须先让事件老化越门限再取 off-delay 边界。对比维度须覆盖 `snapshot()` 切片之外的全量内部状态（events 尾部 / `_bySrc` / `_seq`），否则「只污染前 listMax 条之外」的变异恒真通过。
- **「含专属标签」不是变异归因的可证伪判据**：当失败集合互为子集 / 超集（`TITLE_*` ⊂ `ATTR|CARRY|TITLE` ⊂ `FOLD|CARRY|ATTR|TITLE|RESOLVE`）时必然误报；正解 = 按机理预言的**完整标签集合逐位一致** + 单标签污染反向自证，可区分仅差一项的两种变异。**全局 `includes` 型文本自证会跨章节误伤**（新增段重新登记旧锚点即失败），正解按章节标题切片 + 注入旧锚点反向自证。两者均属「换据不削弱」，不得直接删判据。
- **章节切片单 `indexOf` 锚点可被同名注释注入前移边界**（⑧ 段尾部插假标题 → `GG8` 截短、旧锁定被 `GG9` 存在性判据掩护）；正解「唯一性计数 + `lastIndexOf`」双锚点 + 注入/掩护两组反证。**单词 `includes` 冒充「历史原文逐字节未改写」**不成立：表格行行内插入于定界符前时整行 `startsWith(备份)` 为 false，正解「去定界符后逐字节前缀 + 定界符复位 + 多锚点 + 单字污染反证」。
- **扩参数域勿改共用 verdict**：扩 `c9Verdict()` 会让 `V9_EXPECT` 按机理预言失真；正解保留原 verdict 与预言，另立「折叠循环语义核逐字节 + 域外签名参数对照 + 新变异反证」。`Math.min`/钳制型变异可让窄域 verdict 恒真，语义核逐字节是有效兜底。
- **备份 MANIFEST 须按 `fs.readdirSync` 全量闭合**（含以 `.` 开头的隐藏原件），只按表格行数核对会漏；断言须「登记行数 = 目录文件数 + 逐份字节/sha 全量比对」。**契约面扩大须显式登记**（返回对象 7→8 键 / 导出 9→10），「零变化」须限定为「默认产品路径既有消费点逐位一致」，不可不限定范围。
- **断言质量分列**：前置条件（锚点存在 / 切片有效 / 落盘）单列 `C9_PRECOND` 并输出「总 / 前置 / 检出力主干」，加占比 <50% 自证，避免「断言数增长但检出力未增长」被误读。

## 六、性能四轮（全上线）
透射二次渲染治理 → `mergeStaticByMaterial` + `crossParent` 烘焙 → geometry-dedupe + 设备关节化合批 → 加载分帧（17 让出点 + TLA）。drawCalls 16343→6716、唯一几何 8538→2058、装配长任务 ~5637→1859ms、load 14432→~400ms。**load 缩短 ≠ 可交互缩短**（bootGone≈13.6s）；M3 计数须复用历史口径（`InstancedMesh` 单列，6812 = 6303 + 509 属口径差异非几何变化）。

## 七、关键纪律
- 回退禁正则批量删，逐处精确 Edit 反向替换 + 备份 + 结构自检；Edit 须回带原文（曾吞行）。跨模块口径变更不硬推 → 回退并写 BACKLOG 拆轮；同一问题重试 ≤3 次记 blocked。
- 每轮遗留复核：以代码回填「遗留 / 待补 / 待执行 / ⬜」；文档回填须复算归因（格式正确 ≠ 事实正确）；注释不符只订正描述、不夹带行为变更。
- **报告原文不改写、仅尾部追加**：「前缀逐字节不变」唯一仲裁 = `head -c <原字节数> | sha256sum`；编辑工具会把结语全角标点写半角致 sha 漂移，稳妥做法 = 写临时文件再 `appendFileSync` 字节追加。
- 红队「缺陷成立」与「缺陷定性」分开复算；未复核项逐项标注「已补位 / 部分补位 / 不补位不粉饰」；统计以落盘 `wc -c` / `sha256sum` / 磁盘 mtime 为准；**报告未落盘不得写「已验证」，已派发 ≠ 已独立验证，进程完成通知 / 空结构化输出不得作凭据**。两套闸门数字按轮次隔离；「已同步 / 已补齐」以磁盘 mtime 为准、禁止预写「已通过」。
- 语义层不硬对照；改色值属跨层须立项；三维构件色板与 UI 状态色属不同物理量。安全色 GB 2894-2025；急停 GB/T 16754-2021。池空判定：USER 既定项不得用「未拆出 M5 判据 / ≤10 文件边界」挡回（那是 P 阶段准备动作）；「池空」与「下一轮首选」互斥。
- 交付范围披露须区分「≤10 模块文件」计数与落盘总数（探针 / 备份 / 文档 / 截图 / 构建产物 / 项目外记忆）。真实视觉改进必改写渲染指令，「零变化」双版本判据须以**治理关闭态换据**保历史结论、启用态另立判据；规格词表须有产品侧真实消费点与台账统计，否则是悬空登记值。
- **截图「最终仲裁」须自带「截图内确有目标面板」的可证伪判据**：判据全绿 + 截图字节够大仍可能拍错区域（09:50 首版探针 37/0 拍到告警面板），属**假通过**，不得以 37/0 宣称通过；须以视觉仲裁或「面板可见 + 位于视口内矩形」判据兜住。**headless 取证态**：CSS `transition` 可能卡在 `getAnimations()` 的 `currentTime:0 / running`，其计算值覆盖内联 `!important` 与产品类规则；正解先 `transition:none !important`、再切产品自带 `#rightrail.pinned` 展开态，按 `getBoundingClientRect()` 动态裁切，截图后完整还原 `className` / `cssText` 并新增防复发判据（禁过渡后动画数 0、transform 归零）。诊断须打印父级链几何与动画状态，不靠猜样式优先级。

## 八、时间线（细节见 BACKLOG 完成记录 / 自动化记忆）
- 11-09~11-12：⑤a/⑤b/⑤c 状态色层事实源 + M2 三轮收口；性能四轮专项；09:14「池空」被 M2 证伪改判池非空；sharecode 守卫、订单灯五态、P2-1/P2-3 清理。
- 11-13~11-14：安灯塔色板（⑤c 全销账）、⑥-1 / ⑥-2 / ⑦-1 / ⑥-3（21:20 轮 A 阶段不完整，16:14 补记）；16:14 / 19:45 两轮 M2 收口（364/0，`src/` 零改动不重新发布）。
- 11-15~11-16：⑧ 四子项全销账（22:20 §26 → 18:13 §27 → 20:49 §28 → 00:02 §29，`index-XqErXJUL.js` 224 模块）；02:52 ⑨ 首子项「下钻工艺变量层」（§30，225 模块 / `index-DrXXtgKx.js`，归档 18/0）；**03:26 M2 报告逐条复算收口**（P1=0 / P2=9 全处置，守卫 133/0 → 157/0，零 `src/` 改动、dist 未变故不重新发布，候选顺延 1 次）；**06:12 P2 ⑧ 契约边界销账**（§31，`index-ChyucJAs.js`；唯一产品改动 `alarm-grouping.js`；守卫 260/0 与 168/0；归档 18/0 + 14/0；发布 `verified:true`；M2 已派发）；**07:30 M2 报告逐条复算收口**（报告 07:17:44 落盘，P1=0 / P2=6 全处置 + 主引擎新增 P2-7，守卫 286/0 与 170/0，零 `src/` 改动、dist 未变不重新发布，可信度升「可信」）。
- **09:50 P1 ⑦ KPI 偏差 ellipsis 截断治理**（§32，226 模块 / `index-DPDvizrx.js`；守卫 342/0、双端探针 40/0、`test:all` 219/219；发布 `verified:true`；KPI 观察项销账，⑨ UI 绑定转下一轮首选；本轮最大坑为「截图假通过 + headless transition 覆盖内联 !important」，详见第五节）。
