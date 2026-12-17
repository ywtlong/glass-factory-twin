# 玻璃厂数字孪生 — 长期记忆

流水见 BACKLOG / PROGRESS / 当日日志 / docs 报告 / 自动化记忆；本文件只留跨会话状态、纪律与坑。
（2026-11-13 15:20 整理：原文 20,425 B 按主题去重压缩，历史逐轮快照已并入下方时间线，细节查 BACKLOG 完成记录。）

## 一、当前状态（2026-11-14 18:57 轮后）
- Web 3D（Three.js r185 + Vite）玻璃深加工厂；5 产线 + AGV + 仓储；全中文；不新增无依据静态设施；mesh 只减不增。
- 线上 = dist = 暂存 = `index-x4imRZf1.js`（**220 模块 / 1,143,581 B / sha256 `6dc58db9…`** 三方一致、`cmp` 逐字节；three chunk 851,598 B / `c1c1c611…` 未变）；回归 **213/213**；守卫 `test-label-governance.mjs` **348/0**、`test-kpi-trend.mjs` 266/0；`test:live` **5/5**（帧异常 0 / 无 PAGEERROR）；本地 + 线上异源真机探针 `probe-label-governance-r3.mjs` 各 **44/0**（含 CanvasTexture 源画布像素级取证）；sharecode `FE36IIUCED` 未轮换；PROGRESS **63,852 B** < 64KB（本轮先两次零丢失归档 65,474 → 61,565 B 再追加）。
- **⑥ 整项含样式收口**：⑥-1 规格事实源 / 台账 / U 全隐 + ⑥-2 上限 ≤6 / LOD near 18 far 55 min 0.45 / 窄条 24px + **⑥-3 高级灰底 + 异常色描边**（`LABEL_TONE` 四态独立语义层 + 3 纯函数 + 消防 alarm / 燃气 warn 两真实消费点 + `labelToneStats()`）。§3.4 四维表全部有实现消费点。守卫 ⑤ 段注入 `toneEnabled:false` 关闭态换据保 ⑥-1 双版本历史结论、启用态差异由 ⑩ 段独立验证。**默认全景机位中文标识仍几乎不可读**，调 `nearDist` / `narrowHeightPx` 须先入池拆轮；按实时告警重绘描边属后续子项，不冒充达标。
- **⑦-1 KPI sparkline + 目标偏差已上线收口**：`src/config/kpi-trend.js` 零 THREE/DOM 事实源（7 键规格 + 四指标 150 件/h §6.5、94% §8.5、88 kW / 85% §11 + 7 纯函数），`kpi-panel.js` L1 四卡 15px 趋势行；`refresh(snap, { sample: false })` 保证构造期占位不入 24 点窗口；基准量（`alert=false` 能耗）文案用「基准 / 负载增量」、`tone` 恒 info；0.25s 节流由守卫 ⑨ 静态断言闭环。
- 21:20 轮 A 阶段缺漏（暂存 / 公网旧包、`test:live`、三方一致性、留痕）已于 16:14 轮补齐；M2 报告 P1（F-4 占位污染）+ 10 项 P2 全部销账，异源 **pre 14/0 → post 21/0**。池非空、连续无动作 0、**候选顺延计数已由 18:57 轮取实质候选销账**。剩：P2 ⑧⑨⑩、ISA-101 四层重排、P2-2 fx 纹理层归一；`STATE_COLOR` 按 §16.5 不硬归一；A4 未立项、A3/A5 rejected。18:57 轮按 M2 频率派发独立只读红队，状态见 BACKLOG A 阶段补记。
- 观察项：KPI 偏差文本在约 258 px 卡内被 `text-overflow:ellipsis` 截断、可读性未达标；默认机位 KPI 卡被 U-11 右侧栏收边须悬停展开；默认机位 3D 标签牌收敛为细窄点不可辨。三者如需改动须先入池拆轮，不冒充达标。
- 触发描述里的「A1 残余 4 项 / A2 中空线五行因果链 / 待办序 A2→A5」滞后约一个月，**以代码与完成记录为准不采信**（A1 待补 0 行、A2~A5 与 S1~S4 全闭环）。

## 二、权威与流程
- **BACKLOG 是唯一改动来源**；池空 = 仅健康检查（回归 + build + 文档一致性 + 基线核对），「无动作」合法且优先。禁止发明任务。
- 优先级：USER 区（点名，免价值三问）> 路线图批次（A1→A5 依赖序）> P1 > P2；P1/P2 先过 BACKLOG 顶部价值三问。每轮 PDCA 只做一项；源码改动 ≤10 文件（含新增测试）。
- M1 表行与代码 spec 同轮同改；M2 红队每 2 轮 ≥1 次证伪式独立验证；M3 基线无未解释变化；M4 断言含参数对照；M5 判据可证伪（如「翻转角 ∈[95°,98°]」）。
- 文档：plan / params（§16.5 边界、§18~§21 十行表）/ modeling-provenance / cockpit-interaction-redesign；PROGRESS 追加前查 64KB，超先归档 docs/progress-archive.md；用户点名专项轮只在 docs 报告留痕、不追加 PROGRESS。
- 自动化：automation-1785677311825，每 30 分钟。留痕链 = BACKLOG 完成记录 → PROGRESS 指针与记录（≤500 字）→ 当日日志 → 本文件 → 自动化记忆 → 本轮简报；改前备份 `scripts/_attic/_bak-pdca-<时间戳>/`。
- 「落盘即当轮收口」：M2 报告送达即取为唯一任务逐条复算，报告原文不改写、仅尾部追加。顺延最多 2 轮、第 3 轮必须取；完成记录 ⑨ 的「下一轮唯一任务」优先。

## 三、架构
- `src/config` 参数 / `src/fx` 效果 / `src/simulation` 仿真（**零 THREE/DOM，可 node 直测**）/ `src/ui` 界面；设备 `createXxx(scene)` → Equipment（`root/joints/update`）；`eq.reg` 关节、`eq.setIdle` 待机。
- +z 南 −z 北；设备 `pos` 唯一事实源，改坐标/屋盖/路径前必 grep 全库引用。中空 1 件 = 2 片 + 1 铝框，比件数只数 lead 片。新快捷键同步 `test-shortcut-hints.mjs` 的 `known` 白名单。
- 分帧（T-197）：main.js 17 个 `await frameYield(label)`（中文文案 + `setTimeout(0)`，**勿用 rAF**，headless 可能冻结）；vite target es2022（TLA）；**TDZ 纪律：拾取监听器 → deviceFocus 声明链间严禁插让出点**；AUTOTOUR 定时器锚定 bootDone；`dedupePrimitiveGeometriesAsync` 分桶 yield、同步版保留供 node 直测。
- 语义层各自独立事实源（⑤c 五个子项全销账、互不硬对照）：`status-palette`（设备四态）、`alarm-palette`（告警等级）、`line-lamp-palette`（产线灯三态）、`order-lamp-palette`（订单灯五态 + `ORDER_LAMP_URGENT`/`isUrgentOrderLamp()` 消费于 main.js 遥测）、`andon-palette`（安灯塔 22 键 `ANDON_COLORS` + 15 归一化键）。另 `label-governance`（3D 标签牌规格 + 显隐治理，⑥-1）属几何/画布语义层，与状态色层不硬对照。同值不同语义须独立声明、不别名化。

## 四、构建 / 部署 / 线上取证
- 构建前必 `node scripts/dev-stop.mjs`（停 5199/5299/5173，避免 build EPERM）；部署 `deploy-stage.mjs` → `workbuddy_sites_deploy(glass-twin-site, glass-factory-twin, userAskedToPublish=true)`，工具不可用/失败/需授权被拒**跳过不阻断**；部署后强制 `npm run test:live`。
- 回归只用 `npm run test:all`；浏览器探针用 `probe-`/`verify-` 前缀（`test-` 会被 glob 误纳）。
- 平台启用 sharecode 校验，裸域名 403「链接不完整」；完整链接 `https://glass-factory-twin-23864.app.workbuddy.host/?sharecode=FE36IIUCED`。`scripts/verify-live.mjs` 默认 URL 由 `scripts/live-sharecode.mjs` + `docs/live-sharecode.txt` 解析（命令行 > LIVE_URL > LIVE_SHARECODE > 文件 > 裸基址）。重新发布会轮换码，须同步文件并复跑哨兵；`test:live` 判据 ① 含错误页守卫（403 页 bootGone 恒真会假通过）。
- 手写 `__wb_rsc=<sharecode>` cookie 取资源 403；须先访问带码入口写入平台 `Set-Cookie` jar，或资源 URL 追加 `?sharecode=`。
- 线上 bundle 检索**不能用源码符号名**（minify 改写）；权威证据三级：大小 < sha256 + `cmp` < 真机特征检索（用压缩后保留的字面量如 boot 中文文案）。三方逐字节一致 + build 模块数为准。
- 零源码改动且 dist 逐字节未变时**不重新发布**（避免轮换 sharecode）。
- agent-browser 挂起 → 清 `~/.agent-browser/{pid,port,stream,engine}` 或 playwright-core 直驱 chrome.exe；预览 `PORT=5204 HOST=127.0.0.1 ROOT=../glass-twin-site node scripts/serve.mjs`；Chromium 须 `--no-proxy-server` / `AGENT_BROWSER_PROXY_BYPASS`。Windows 下用 node 调 `agent-browser.js`，勿直接调 exe。

## 五、测试与守卫纪律
- 退出码即权威；几何改动须三维 AABB 干涉断言 + `updateWorldMatrix(true,false)` 刷父链；行为改动须补参数对照断言（非仅存在性）。
- 回归全绿 ≠ 线上可用：主循环 try/catch + `__FRAME_ERRORS__`、部署后 `test:live`；CSS 文本 ≠ 计算样式（真机 probe 读 `getComputedStyle`）；截图是最终仲裁；位移按仿真秒（`__CLOCK__`）归算。
- 守卫须**反向自证**：恒空判据注入同一主体断言集须产 ≥N 失败；判据抽 `verdict` 函数共用；锚点按标题检索；渲染分支须抽零 DOM 纯函数被产品侧真实消费。
- 归因类判据须有反向自证锁（如 probe-frame-yield 用「boot 文案 ≥10 段」锁分帧生效，防同步回退时巨型任务误归首帧）。**探针采样器缺陷会污染归因**：去重比较须同类型字段（对象 !== 字符串恒真 → 重复 push → 分界线漂移）。
- 文档防漂移须四件套（标题切片 / 内容锚点 / 长度下界 / 交付物落盘），纯 `includes` 可被占位清空绕过；「换据不削弱」须按**旧断言形态**精确检测，全文子串会误伤新写合法断言；为规避子串双命中而收紧 needle 会漏检历史变体，正解 = 保留宽式规则 + 归因按标签集合。
- 守卫断言数由命令输出回填，前后过程快照**不可互算**；「回填前失败」须精确落本轮新增文档段，这是暴露守卫自身缺陷的关键窗口，不得只要全绿。容差受 `toFixed(3)` 约束（rot 判据 ≥1e-3）；堆采样 GC 噪声 → 用确定性计数。
- 引用比较不是「不别名化」的可证伪判据，须用「改一方而另一方不变」的变异验证；同义反复（正常态恒真）与「恒真须限正常态」分开评价。
- 零视觉变化最强证据 = 双版本 `createAndon` 材质色 / emissive / instanceColor / mesh 数逐位一致，而非文本 diff；散落字面量登记为事实源键须以**备份原件取证**。

## 六、性能四轮（全上线，结论不变）
- 一轮：transmission 透射二次渲染治理；`glassRefraction` 档位 + `glassMaterial()` 出生处收口。
- 二轮：`mergeStaticByMaterial` + `crossParent` 烘焙；白名单只收「无 update / update 仅写材质」组；设备组/cctv/roadTraffic/bridges/workers 排除；dispose 引用计数；ANDON 灯头 InstancedMesh + instanceColor。
- 三轮：geometry-dedupe 顶点哈希（防构建期 `rotateZ` 误合并）；transferConv 合并；设备关节化合批（11-11 第四轮主改动 #18，非 11-10）。
- 四轮：加载分帧（17 让出点 + 异步去重 + TLA，#19）；probe-frame-yield 9 判据；首帧渲染与装配长任务分开计量、各设哨兵。验证必含 `probe-anim-alive` 证伪式动画存活。
- 累计：drawCalls 16343→6716（−58.9%）、唯一几何 8538→2058、装配长任务 ~5637→1859ms、load 14432→~400ms。**load 口径缩短 ≠ 可交互缩短**（真实可交互 bootGone≈13.6s），报告须显式区分。swiftshader 首帧 ~8.8s 属环境特性。

## 七、关键纪律（去重后）
- 回退禁正则批量删，逐处精确 Edit 反向替换 + 备份 + 结构自检；Edit 精确替换须回带原文（曾吞行）。跨模块口径变更不硬推 → 回退并写 BACKLOG 拆轮；同一问题重试 ≤3 次记 blocked。
- 每轮遗留复核：以代码回填「遗留/待补/待执行/⬜」，扫全 BACKLOG；文档回填须复算归因（格式正确 ≠ 事实正确）；注释不符只订正描述、不夹带行为变更；报告原文不改写、仅尾部追加收口记录。
- 语义层不硬对照（ISA-101/告警/产线灯/安灯塔/订单灯各层独立）；改色值属跨层须立项；三维构件色板与 UI 状态色属不同物理量，只做本层内聚；同层收敛先找 UI 主题等价令牌，勿为凑统一改 CSS 变量覆盖层口径。
- 安全色 GB 2894-2025；急停 GB/T 16754-2021；溯源含 provenance 锚点。
- A4：占比问分母、比值问时间基准、演示压缩显式折算。A5：须验「真会触发」，0 帧与锁死同为缺陷；人对物不共用制动曲线。
- 红队「缺陷成立」与「缺陷定性」分开复算；只读红队未复核项逐项标注「已补位 / 不补位不粉饰」；送达消息统计数字以落盘 `wc -c` / `sha256sum` 为准；报告未落盘不得写「已验证」，异源补位。
- 前台派发红队并等待报告落盘，可让「落盘即当轮收口」在派发轮内完成，避免跨轮阻塞；已派发不等于已验证。
- 池空判定：USER 既定项不得用「未拆出 M5 判据 / ≤10 文件边界」挡回（那是每轮 P 阶段准备动作）；「池空」与「下一轮首选」在同一完成记录内互斥。
- 历史事实订正保留删除线补记、不追溯改写；权威数字由命令输出回填。
- **「已同步 / 已补齐」类措辞须以磁盘 mtime 与文件存在为准，禁止预写**：16:14 轮 BACKLOG 先写「MEMORY / 自动化记忆同步」，实测两文件 mtime 仍停在前一日 → 与 21:20 轮同类缺陷，收口时实际补写才成立。
- 占位数据不得进入任何历史窗口；「NaN 过滤」≠「有限即合法」，须显式 `sample:false` 区分构造期占位与真实快照。守卫「回填前失败」也可能暴露守卫自身缺陷（折线归一化恒等），不得只要全绿。
- 去注释器须有字符串状态，否则 `://` 与字符串字面量伪装各成漏洞；变异归因引擎须覆盖全部不变量；章节指针须按标题逐行回溯，不能靠 `includes('§11')` 文本自证。
- 交付范围披露须含探针 / 备份 / 文档；M2 报告在派发轮 A 阶段之后落盘时，下一轮收口须先核对该轮 A 阶段完整性，否则「收口」会掩盖交付缺漏。

## 八、演进时间线（细节见 BACKLOG 完成记录 / 自动化记忆）
- 11-09 02:20 / 04:33 / 07:17：⑤a 设备四态、⑤b 告警等级色、⑤c 产线灯三态单一事实源 + 守卫增强 + 三轮 M2 收口。
- 11-09 09:36~11:05、11-10、11-11：用户点名可读性与性能四轮专项（非 PDCA 轮次，只在 docs 报告留痕），四轮性能优化全部上线。
- 11-12 09:14 / 09:56：巡检轮「池空」被 M2 P1-1/P1-2 证伪改判池非空；修复 `test:live` 裸域名假失败 + sharecode 守卫。
- 11-12 11:14 / 12:07 / 14:24：订单灯五态事实源 → M2 报告收口 → P2-1 main.js 第三消费点接线 + P2-3 冗余清理（守卫 358/0）。
- 11-13 01:37：⑤c 末子项安灯塔色板归一（`andon-palette.js`，守卫 157/0、回归 211/211）；⑤c 全部销账，本轮未派发红队。
- 11-13 15:20：USER 区 ⑥ 首子项 ⑥-1 —— `label-governance.js` 规格单一事实源 + Sprite 集中台账 + 复用 `createScreenMark.onToggle` 的 U 键一键全隐（零新增快捷键、零默认视觉变化、mesh 0）。守卫 124/0、异源探针 18/0 + 真机 26/0、回归 212/212、build 219、线上 5/5。⑥-2 为下一轮首选。本轮按 M2 频率派发独立只读红队。
- 11-13 18:50：USER 区 ⑥-2 数量上限 ≤6 + 视距 LOD + 窄条 24px（`label-governance.js` 4 纯函数、7 键由悬空登记值转真实消费、`updateLabelGovernance`、P2-10 新建即隐藏）。守卫 247/0、回归 212/212、build 219 `index-DA3EC894.js`、线上 5/5；**⑥ 整项收口**。本轮未派发红队。
- 11-13 21:20：USER 区 ⑦-1 KPI 卡 sparkline + 目标偏差事实源落地（源码 3 + 守卫 1；build 220 `index-D9pM_mer.js`，守卫回填前 205/13 全落文档段）。派发 M2 红队，报告 21:54:22 落盘。**该轮 A 阶段不完整**（未部署、未 `test:live`、无三方一致性、当日日志 / MEMORY / 自动化记忆 / PROGRESS 记录缺漏），已按 B-6 于 16:14 轮补记并补齐，原文不改写。
- 11-14 16:14：M2 报告逐条复算与当轮收口 + 21:20 A 阶段补位。异源 **pre 14/0 → post 21/0**；修 F-4 占位污染 / D-2 章节指针 / D-3 能耗文案，守卫 260/6 → 261/5 → **266/0**；build 220 `index-DULSsbEv.js`、回归 **213/213**、`test:live` 5/5、探针各 71/0、三方逐字节一致、4 张截图。16:50 最终文档补记追加后守卫复跑仍 **266/0**。
- 11-14 18:57：USER 区 ⑥-3 §3.4 样式「高级灰底 + 异常色描边」。`LABEL_TONE` 四态独立语义层 + 3 纯函数落在 `label-governance.js`（既有 7 键不动、不 import 其它色板），fx 绘制规格真实消费，消防 / 燃气两处产品侧 tone 消费点，`main.js` 钩子扩 `toneStats`/`toneSpec`。守卫 ⑤ 段关闭态换据（注入 `toneEnabled:false`）+ 新增 ⑩ 段；回填前 **320/18 全落文档段** → 回填后 **348/0**。build 220 `index-x4imRZf1.js`（1,143,581 B / `6dc58db9…`）、回归 213/213、`test:live` 5/5、本地/线上探针各 44/0（含 CanvasTexture 像素取证）、三方 `cmp` 一致、2 张截图。PROGRESS 先两次零丢失归档再追加（63,852 B）。§3.4 四维全销账，⑥ 整项收口；默认机位中文标识仍不可辨，如实登记不冒充达标。本轮按 M2 频率派发红队。
