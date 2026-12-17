# 玻璃厂数字孪生 — 长期记忆

只留跨会话状态、纪律与坑。流水查 BACKLOG / PROGRESS / 当日日志 / docs 报告 / 自动化记忆。
（2026-11-14 22:20 二次压缩 19,475 B → 约 8 KB；逐轮数字快照并入时间线指针，原文不另存。）

## 一、状态（最新：2026-11-15 18:13 P2 ⑧ 去抖轮；下方 19:45 段为历史基线，不追溯改写）

- **最新基线(11-15 18:13)**：线上 = dist = 暂存 = `index-CSpSEa8c.js`（**222 模块 / 1,149,317 B / sha `29eb09cc…`** 三方 cmp 0 ×2；three chunk 851,598 B / `c1c1c611…` 未变）；回归 **215/215**；`test-alarm-debounce` **135/0**、`test-alarm-advice` **225/0**、`test-label-governance` 364/0、`test-kpi-trend` 266/0；`test:live` **5/5**；本地 / 线上异源探针各 **27/0**；运行时同包三次取样 6303~6305 / 195~197 / instanced 恒 509 / 2027~2029（波动属采样噪声）；sharecode `FE36IIUCED` 未轮换；**PROGRESS 65,335 B，余量仅 201 B，下一轮追加前必须先归档**。
- **本轮实质**：USER 点名 P2 ⑧ 第二子项「告警去抖」落地 —— 新增零 THREE/DOM 事实源 `src/config/alarm-debounce.js`（窗口 60 仿真秒，出处 = `ALARM_SOURCES` minGap 40/30 + 异常引擎 40~120；聚合三字段；8 纯函数；归一键独立声明不别名化）；`alarm-panel.js` 消费聚合行 + `×N` 中性弱色徽标 + 整组 ids 确认 + `root` 统计两属性。状态机 / 等级色 / 处置建议 / main.js 逐字节未改，mesh 0、零快捷键、零仿真行为变化。params §27 十行表、设计文档 5u 行、简报、备份 `_bak-pdca-20261115-1813/`（17 原件 + MANIFEST）。
- **池与 M2**：⑧ 产生侧 on/off-delay 计时器 / 按分组重排 / 折叠、⑨ 下钻、⑩ 角色视图、ISA-101 四层重排、P2-2 fx 纹理层归一、两项观察候选仍在池；池非空、连续无动作 0。22:20 已派发红队并当轮收口，本轮不重复派发，下一轮可按 M2 频率重新派发。
- **纪律新增**：① 只有目标文字、无参数定义的候选须从项目内既有量级取证建 M5 判据，不得以「未拆出 M5」挡回 USER 候选；② 显示层聚合须「一次确认覆盖整组 ids」且 `title` 明载状态机口径，不伪装告警总量下降；③ 旧守卫按「当前指针」字面量切片会随文档标签演进失效，**按时间戳正则定位**是正解（本轮 214/1 已暴露）；④ 归档脚本「无该记录」判据须用记录行首锚点，裸时间戳会误命中指针行合法引用（本轮 15/1 已暴露）。

- Three.js r185 + Vite 玻璃深加工厂，5 产线 + AGV + 仓储，全中文；不新增无依据静态设施；mesh 只减不增。
- 线上 = dist = 暂存 = `index-x4imRZf1.js`（**220 模块 / 1,143,581 B / sha `6dc58db9…`** 三方 cmp 0；three chunk 851,598 B / `c1c1c611…` 未变）；回归 **213/213**；`test-label-governance` **364/0**、`test-kpi-trend` 266/0；`test:live` **5/5**；本地 + 线上异源真机探针各 **44/0**；运行时 mesh 6304 / sprites 194 / instanced 509 / 唯一几何 2028；sharecode `FE36IIUCED` 未轮换；PROGRESS **62,686 B** < 64KB。19:45 轮 `src/` 零改动、dist 未变 → **未重新发布**。
- M2 收口闭环：18:57 红队报告（30,965 B / `368b951b…`，P1=0 / P2=5 / 不成立 12 / 未复核 7，异源 pre 5/5 → post 0/5）5 项 P2 全销账；报告前缀逐字节不变、仅尾部追加第七节（43,528 B）。P2-5 收窄为「历史取证链缺口，如实披露 + 间接取证 + 前向修正」，**不补造改前 `main.js`**；U-3/U-7 不补位。16:14 轮 M2（F-4 占位污染等 11 项）亦全销账。
- ⑤⑥⑦ 全收口：⑤a/⑤b/⑤c 五语义层各自独立事实源；⑥-1 规格事实源 + 台账 + U 全隐、⑥-2 上限 ≤6 / LOD near 18 far 55 min 0.45 / 窄条 24px、⑥-3 `LABEL_TONE` 四态灰底 + 异常色描边；⑦-1 KPI sparkline（`refresh(snap,{sample:false})` 占位不入窗）。§3.4 四维表全有实现消费点。
- 观察项（须先入池拆轮，不冒充达标）：默认全景机位中文标识几乎不可读；按实时告警重绘描边；调 `nearDist`/`narrowHeightPx`；KPI 偏差文本在约 258 px 卡内 `ellipsis` 截断；默认机位 KPI 卡被右侧栏收边须悬停展开。
- 池非空、连续无动作 0、**候选顺延 1 次**（最多 2 轮、第 3 轮必须取），下一轮按 BACKLOG 真实状态取候选；19:45 收口轮未派发红队，下一轮按「每 2 轮 ≥1 次」重新派发。剩：P2 ⑧⑨⑩、ISA-101 四层重排、P2-2 fx 纹理层归一、两项观察候选；`STATE_COLOR` 按 §16.5 不硬归一；A4 未立项、A3/A5 rejected。
- 触发描述「A1 残余 4 项 / A2 五行因果链 / A2→A5」滞后约一个月，**以代码与完成记录为准不采信**（A1 待补 0 行、A2~A5 与 S1~S4 全闭环）。

## 二、权威与流程
- **BACKLOG 唯一改动来源**；池空 = 仅健康检查（回归 + build + 文档一致性 + 基线核对），无动作合法且优先；禁止发明任务。优先级 USER（点名，免价值三问）> 路线图 > P1 > P2；P1/P2 过顶部价值三问。每轮只做一项；源码改动 ≤10 文件。
- M1 表行与代码 spec 同轮同改；M2 红队每 2 轮 ≥1 次证伪式独立验证；M3 基线无未解释变化；M4 断言含参数对照；M5 判据可证伪（如「翻转角 ∈[95°,98°]」）。
- 文档：plan / params（§16.5 边界、§18~§25 十行表）/ modeling-provenance / cockpit-interaction-redesign；PROGRESS 追加前查 64KB，超先归档 docs/progress-archive.md；用户点名专项轮只在 docs 报告留痕。
- 自动化 automation-1785677311825 每 30 分钟。留痕链 = BACKLOG 完成记录 → PROGRESS 指针与记录（≤500 字）→ 当日日志 → 本文件 → 自动化记忆 → 简报；改前备份 `scripts/_attic/_bak-pdca-<时间戳>/`。
- 「落盘即当轮收口」：M2 报告送达即取为唯一任务逐条复算，报告原文不改写、仅尾部追加。完成记录 ⑨ 的「下一轮唯一任务」优先。

## 三、架构
- `src/config` 参数 / `src/fx` 效果 / `src/simulation` 仿真（**零 THREE/DOM，可 node 直测**）/ `src/ui` 界面；设备 `createXxx(scene)` → `{root,joints,update}`；`eq.reg`、`eq.setIdle`。
- +z 南 −z 北；设备 `pos` 唯一事实源，改坐标/屋盖/路径前必 grep 全库引用。中空 1 件 = 2 片 + 1 铝框，比件数只数 lead 片。新快捷键同步 `test-shortcut-hints.mjs` 的 `known` 白名单。
- 分帧（T-197）：main.js 17 个 `await frameYield(label)`（中文文案 + `setTimeout(0)`，**勿用 rAF**）；vite target es2022（TLA）；**TDZ 纪律：拾取监听器 → deviceFocus 声明链间严禁插让出点**；AUTOTOUR 锚定 bootDone；异步去重分桶 yield、同步版保留供 node 直测。
- 语义层各自独立事实源、互不硬对照：`status-palette`、`alarm-palette`、`line-lamp-palette`、`order-lamp-palette`（+ `isUrgentOrderLamp()` 消费于 main.js 遥测）、`andon-palette`、`label-governance`（规格 / 显隐 / 四态 tone）。同值不同语义须独立声明、不别名化。

## 四、构建 / 部署 / 线上取证
- 构建前必 `node scripts/dev-stop.mjs`（停 5199/5299/5173 防 EPERM）；部署 `deploy-stage.mjs` → `workbuddy_sites_deploy(glass-twin-site, glass-factory-twin, userAskedToPublish=true)`，工具不可用/失败/被拒**跳过不阻断**；部署后强制 `npm run test:live`。
- 回归只用 `npm run test:all`；浏览器探针用 `probe-`/`verify-` 前缀（`test-` 会被 glob 误纳）。
- 平台启用 sharecode 校验，裸域名 403；完整链接 `https://glass-factory-twin-23864.app.workbuddy.host/?sharecode=FE36IIUCED`。`verify-live.mjs` 默认 URL 由 `live-sharecode.mjs` + `docs/live-sharecode.txt` 解析。重新发布会轮换码，须同步文件并复跑哨兵；判据 ① 含错误页守卫（403 页 bootGone 恒真会假通过）。
- 手写 `__wb_rsc` cookie 取资源 403；须先访问带码入口写入平台 Set-Cookie jar，或资源 URL 追加 `?sharecode=`。
- 线上 bundle 检索**不能用源码符号名**（minify 改写）；证据三级：大小 < sha256 + `cmp` < 真机特征检索（用压缩后保留的中文字面量）。
- 零源码改动且 dist 逐字节未变时**不重新发布**。
- agent-browser 挂起 → 清 `~/.agent-browser/{pid,port,stream,engine}` 或 playwright-core 直驱 chrome.exe；预览 `PORT=5204 HOST=127.0.0.1 ROOT=../glass-twin-site node scripts/serve.mjs`；Chromium 须 `--no-proxy-server` / `AGENT_BROWSER_PROXY_BYPASS`；Windows 下用 node 调 `agent-browser.js`。端口占用时旧服务结果须弃用、换干净端口重跑。

## 五、测试与守卫纪律
- 退出码即权威；几何改动须三维 AABB 干涉断言 + `updateWorldMatrix(true,false)`；行为改动须补参数对照断言（非仅存在性）。
- 回归全绿 ≠ 线上可用：`__FRAME_ERRORS__`、部署后 `test:live`；CSS 文本 ≠ 计算样式；截图最终仲裁；位移按仿真秒（`__CLOCK__`）归算。
- 守卫须**反向自证**：恒空判据注入同一主体断言集须产 ≥N 失败；判据抽 `verdict` 函数共用；锚点按标题检索；渲染分支须抽零 DOM 纯函数被产品侧真实消费。去注释器须有字符串状态；变异归因覆盖全部不变量；章节指针按标题逐行回溯。
- 文档防漂移四件套（标题切片 / 内容锚点 / 长度下界 / 交付物落盘）；「换据不削弱」须按**旧断言形态**精确检测，正解 = 宽式规则 + 归因按标签集合。
- 断言数由命令输出回填，前后过程快照**不可互算**；「回填前失败」须精确落本轮新增文档段，这是暴露守卫自身缺陷的关键窗口，不得只要全绿。容差受 `toFixed(3)` 约束；堆采样 GC 噪声 → 确定性计数。
- 引用比较不是「不别名化」的可证伪判据，须用「改一方而另一方不变」的变异验证；同义反复（正常态恒真）与「恒真须限正常态」分开评价。
- 零视觉变化最强证据 = 双版本材质色 / emissive / instanceColor / mesh 数逐位一致，而非文本 diff；散落字面量登记为事实源键须以**备份原件取证**。

## 六、性能四轮（全上线）
透射二次渲染治理 → `mergeStaticByMaterial` + `crossParent` 烘焙（白名单只收无 update 组、ANDON 灯头 InstancedMesh）→ geometry-dedupe 顶点哈希 + 设备关节化合批（11-11 #18）→ 加载分帧（17 让出点 + 异步去重 + TLA，#19；`probe-anim-alive`）。
累计 drawCalls 16343→6716（−58.9%）、唯一几何 8538→2058、装配长任务 ~5637→1859ms、load 14432→~400ms。**load 缩短 ≠ 可交互缩短**（bootGone≈13.6s），须显式区分。

## 七、关键纪律
- 回退禁正则批量删，逐处精确 Edit 反向替换 + 备份 + 结构自检；Edit 须回带原文（曾吞行）。跨模块口径变更不硬推 → 回退并写 BACKLOG 拆轮；同一问题重试 ≤3 次记 blocked。
- 每轮遗留复核：以代码回填「遗留/待补/待执行/⬜」；文档回填须复算归因（格式正确 ≠ 事实正确）；注释不符只订正描述、不夹带行为变更；报告原文不改写、仅尾部追加。
- 语义层不硬对照；改色值属跨层须立项；三维构件色板与 UI 状态色属不同物理量，只做本层内聚。安全色 GB 2894-2025；急停 GB/T 16754-2021。
- 红队「缺陷成立」与「缺陷定性」分开复算；未复核项逐项标注「已补位 / 不补位不粉饰」；统计数字以落盘 `wc -c` / `sha256sum` 为准；报告未落盘不得写「已验证」。前台派发并等待落盘可让收口在派发轮内完成；已派发 ≠ 已验证。
- 池空判定：USER 既定项不得用「未拆出 M5 判据 / ≤10 文件边界」挡回（那是 P 阶段准备动作）；「池空」与「下一轮首选」在同一完成记录内互斥。
- 历史事实订正保留删除线补记、不追溯改写；权威数字由命令输出回填。
- **「已同步 / 已补齐」须以磁盘 mtime 与文件存在为准，禁止预写**（16:14 轮曾犯）。占位数据不得进入任何历史窗口；「NaN 过滤」≠「有限即合法」，须显式 `sample:false`。
- 交付范围披露须含探针 / 备份 / 文档；M2 报告在派发轮 A 阶段后落盘时，下轮收口须先核对该轮 A 阶段完整性。
- 真实视觉改进必改写渲染指令，「零变化」双版本判据须以**治理关闭态换据**保历史结论、启用态另立判据；新增样式表须避开既有冻结表被独立字面量锁住的键数/取值；规格词表须有产品侧真实消费点与台账统计，否则是悬空登记值。

## 八、时间线（细节见 BACKLOG 完成记录 / 自动化记忆）
- 11-09~11-11：⑤a/⑤b/⑤c 状态色层事实源 + M2 三轮收口；用户点名可读性 + 性能四轮专项（非 PDCA 轮，只在 docs 留痕）。
- 11-12：09:14「池空」被 M2 证伪改判池非空；`test:live` 裸域名假失败 + sharecode 守卫；订单灯五态 → 收口 → P2-1 第三消费点 + P2-3 清理。
- 11-13：01:37 安灯塔色板（⑤c 全销账）；15:20 ⑥-1；18:50 ⑥-2；21:20 ⑦-1（**A 阶段不完整**，16:14 补记补齐）。
- 11-14：16:14 M2 收口 + A 阶段补位（守卫 266/0）；18:57 ⑥-3（348/0，build `index-x4imRZf1.js`）；19:45 红队报告收口（364/0，5 项 P2 全销账，`src/` 零改动不重新发布）。
- 11-14（补记，原文不追溯改写）：22:20 ⑧ 首子项「告警优先级分组 + 处置建议」（`alarm-advice.js` + §26 十行表，build `index-BpPIemYP.js` / 221 模块，红队报告派发轮内当轮收口）。
- 11-15：18:13 ⑧ 第二子项「告警去抖」（`alarm-debounce.js` + §27 十行表，build `index-CSpSEa8c.js` / 222 模块，回归 215/215，守卫 135/0，本地 / 线上探针各 27/0；PROGRESS 余量 201 B）。
