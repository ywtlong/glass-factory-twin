# 2026-11-14 18:57 U-14 PDCA 轮简报
## USER 区 ⑥ 第三子项 ⑥-3：3D 标签牌「高级灰底 + 异常色描边」

---

## 一、本轮目标与候选来源

| 项 | 内容 |
| --- | --- |
| 唯一任务 | `docs/cockpit-interaction-redesign.md` §3.4 四维表最后一维「样式：统一窄条（高度 ≤24px）+ 高级灰底 + 异常色描边」中的**高级灰底 + 异常色描边** |
| 候选来源 | `BACKLOG.md` 2026-11-14 16:14 完成记录 ⑨ 明载「§3.4『高级灰底 + 异常色描边』仍在池」，并要求「下一轮按 BACKLOG 真实状态取候选，不得再以『未拆出 M5 判据 / ≤10 文件边界』挡回」 |
| 优先级 | USER 区（用户 2026-10-08 点名驾驶舱交互范式重构），免价值三问；非发明任务 |
| 顺延计数 | 16:14 记「候选顺延 1 次」→ 本轮取实质候选，计数销账（最多 2 轮、第 3 轮必须取的约束未触发） |
| 文件边界 | 源码 5 + 守卫 1 + 探针 1 = **7 个模块文件 ≤10**；文档另计；mesh 只减不增、零新增快捷键 |
| 中间轮次核查 | 实查 16:55:11（BACKLOG 最后落盘）之后全库（排除 `node_modules`）零改动 → 16:14 后**无中间轮次**，无新 M2 报告、无新候选 |

**遗留复核（以代码为最终事实）**：改造前 `src/fx/label-sprite.js` 的 `makeLabelSprite(text, color, opts)` 把调用方传入的彩色 `color` 经 `hex` **同时**写入 `ctx.strokeStyle` 与文字 `ctx.fillStyle`，底色取 `LABEL_STYLE.sprite.bg`（`rgba(14,23,34,0.82)`）或 10 个调用点自定义的 `rgba(20,24,32,0.92)`；全库无 `LABEL_TONE` / `tone` / `state` 定义。这与设计文档 §3.4 目标表、16:14⑨ 的「仍在池」及 18:50 轮 A 阶段真机观察「默认全景机位中文标识几乎不可读」一致 —— **拟推进条目无文档漂移，无需先回填再选任务**。触发描述中的「A1 残余 4 项 / A2 中空线五行因果链 / 待办序 A2→A5」滞后约一个月，按既有纪律以代码与完成记录为准，不采信。

## 二、根因

§3.4 四维表中「数量 / 尺寸 / 可见性」已由 ⑥-1（规格单一事实源 + 台账 + 一键全隐）与 ⑥-2（上限 ≤6 / 视距 LOD / 窄条 ≤24px）落地并有运行时消费点；唯**样式**维度只有目标文字，既无事实源也无绘制消费点。由此产生两处真实缺陷：

1. **语义缺陷**：`§3.3`「ISA-101 高级灰」明定「正常 / 运行 = 中性灰 `#8a95a3`，**默认**——一切正常态用灰」「异常才上色」，而 20 个调用点传入绿 / 蓝 / 橙等彩色，被直接用作描边和文字，等于用彩色表达正常态。
2. **可读性缺陷**：各模块自带深浅不一的底色，叠加 ⑥-2 把画布高钳制到 24px 后，文字与描边仍沿用彩色，在深灰底上对比度不一致；18:50 轮真机截图已如实登记「默认全景机位下标签收敛为极少细窄点标注、中文几乎不可读」。

## 三、设计约束与语义边界

- **独立语义层**：3D 标签牌的底色 / 描边 / 文字色属标签治理层。按 `docs/authenticity-params.md` §16.5 边界，与设备四态色（`status-palette`）、告警等级色（`alarm-palette`）、产线灯 / 安灯塔 / 订单灯色板**互不 import、不别名化、不硬对照**；同值不同语义的色值（如正常态中性灰）在本层以独立字面量声明，仅作 ISA-101 视觉口径同源说明。守卫 ⑩ 段对「跨层 import 清零」有静态反证。
- **既有冻结表不动**：`LABEL_GOVERNANCE` 的 7 键被 ①⑨ 段以独立字面量锁定（键名 / 键数 / 取值逐位），本轮选择**追加独立表**而非改键，避免历史判据失效。
- **Plane 屏显与其它 5 类语义层不纳入治理面**：`makeLabelPlane` 绘制分支逐字未改；`src/factory/layout.js` 厂区中文铭牌、玻璃 ID 标签、状态徽章、氛围标签仍属各自语义层。
- **关闭态换据**：样式治理启用态必然改写渲染指令，`⑤ 真双版本` 判据须以**治理关闭态**保留「⑥-1 规格逐位迁移零变化」历史结论，与 ⑥-2 的 `narrowHeightPx: 64` 同构，不删弱旧断言、不以文本 diff 冒充证据。

## 四、实现（7 个模块文件）

| # | 文件 | 改动 |
| --- | --- | --- |
| 1 | `src/config/label-governance.js` | 追加冻结 `LABEL_TONE` 四态词表（normal / info / warn / alarm，每行含 bg / stroke / text）、`LABEL_TONE_GOVERNANCE` 三键（`toneEnabled` / `defaultTone` / `strokeWidthPx`），及三个零 THREE / 零 DOM 纯函数 `labelToneOf(state)`、`labelToneSpec(tone, color, style, cfg)`、`labelToneSnapshot(cfg)` |
| 2 | `src/fx/label-sprite.js` | `makeLabelSprite` 由 `opts.tone` / `opts.state` 归一后真实消费绘制规格；台账元数据 `__labelGov.tone`；新增 `labelToneStats()`；Plane 分支未改 |
| 3 | `src/fx/fire-pipe.js` | `makeLabel` 显式传 `tone: 'alarm'`（消防设施，GB 2894-2025 红色识别对象） |
| 4 | `src/fx/gas-pipe.js` | `makeLabel` 显式传 `tone: 'warn'`（燃气，黄色警告对象） |
| 5 | `src/main.js` | `__LABELGOV__` 钩子增 `toneStats` / `toneSpec`（规格快照取自事实源） |
| 6 | `scripts/test-label-governance.mjs` | ⑤ 段关闭态换据（注入 `toneEnabled:false`）+ 新增 ⑩ 段 |
| 7 | `scripts/probe-label-governance-r3.mjs` | 异源真机探针（本地 / 线上） |

**规格取值**：底 `rgba(28,34,42,0.92)` 统一四态；描边 normal `#8a95a3` / info `#378ADD` / warn `#BA7517` / alarm `#E24B4A`；文字统一 `#f2f5f8` 高对比浅色；描边宽统一 2px；默认态 `normal`。`labelToneOf()` 支持键名直传与中文语义词（火警 / 急停 / 待料 / 提示等），未知与空值回退 `normal`。`labelToneSpec()` 关闭态逐位返回改造前的 `style.bg` / `color` hex 描边 / `color` hex 文字 / `style.lineWidth`；启用态统一覆盖。

**真实消费点设计**：为避免历史上被 M2 P2-1 指出的「悬空登记值、零运行时消费」重演，除工厂层默认态外，另由消防 / 燃气两个产品模块按 GB 2894-2025 危险介质类别显式传入 alarm / warn，并由 `labelToneStats()` 在台账上可统计、由守卫静态锚点可检出。

## 五、M5 可证伪判据（先定后落地）

1. **独立字面量**：四态键名顺序 / 键数 4 / 12 个色值 / 三键开关，与守卫内独立字面量逐位相等；四态描边互异、四态底色统一；三层冻结。
2. **关闭态换据不削弱**：`labelToneSpec(..., {toneEnabled:false})` 四项逐位复现改造前；⑤ 段双版本（备份原件 15:20 工厂 vs 现行 fx 桩化副本）产物属性 + canvas 渲染指令序列 3+3 组逐位一致。
3. **启用态真实差异**：正常牌第 1 / 2 次 `fillStyle` 分别为高级灰底 / 高对比文字、`strokeStyle` 为中性灰、`lineWidth` = 2；info / warn / alarm 三态描边逐态生效；中文 `state` 映射生效；Plane 屏显描边与底色不受影响。
4. **变异归因排他**：四类 `data:` URL 变异（不换底 / 全彩描边 / tone 归一失效 / 描边宽失效）注入同一 `styleVerdict()`，归因集合全互异且专属标签精确；恒空实现产 ≥5 失败；启用态正常实现零违规。
5. **真实产品侧**：台账四态均有真实牌、两处消费点静态锚点、`main.js` 接线、跨语义层 import 清零。
6. **文档防漂移四件套**：params §25 十行表逐行锚点（标题切片 / 内容锚点 / 长度上下界 / 交付物落盘）、设计文档 5s 行结构化解析、简报 >4000 B、BACKLOG / PROGRESS 锚点，**回填前失败、回填后全绿**。
7. **零影响**：零新增几何 / mesh 0 / 零新增快捷键 / 零仿真行为变化；`KEYHINTS` 与 `known` 白名单零改动。

## 六、守卫与闸门

**回填前窗口**：`node scripts/test-label-governance.mjs` 首跑 **320 通过 / 18 失败**，18 项失败**全部精确落 ⑩ 段文档防漂移判据**（简报未落盘 1 项、§25 段起点 / 长度 / 十行锚点 13 项、BACKLOG / PROGRESS / 5s 3 项、`§25 含出处` 1 项），无守卫自身缺陷；①~⑨ 段（含 ⑤ 段真双版本、⑨ 段 ⑥-2 治理）全绿，证明关闭态换据未削弱历史结论。文档全回填后的最终断言数、build 模块数、全量回归数、部署与线上取证结果，**由命令输出回填至 `BACKLOG.md` 本轮「闸门实测补记」，不预写数字**；各过程快照与 16:14 轮 `266/0`、18:50 轮 `247/0` 不可互算。

**闸门顺序**：`node scripts/dev-stop.mjs` → `npm run build` → `npm run test:all` → `scripts/test-label-governance.mjs` → 关键守卫复跑 → 异源真机探针（本地 / 线上）→ `node scripts/deploy-stage.mjs` → 发布静态站点 → `npm run test:live` → 线上 = dist = 暂存三方一致性 → 截图取证。

## 七、验收边界与如实登记

- 本轮统一的是**绘制规格与四态词表**。消防 / 燃气两处按 GB 2894-2025 危险介质类别取固有 alarm / warn 识别色，**不是**按实时告警事件动态切换描边；「运行时按状态重绘纹理」属后续子项，须先入 BACKLOG 拆轮。
- 默认全景机位的可读性仍受 §23 的 `nearDist` / `narrowHeightPx` 视距治理约束，本轮**不调这两个参数**，不宣称「默认机位中文标识已可读」。该观察项与 16:14 轮登记的 KPI 偏差文本 `ellipsis` 截断同属待入池拆轮项。
- `STATE_COLOR` 按 §16.5 不硬归一；A4 跨模块未立项、A3/A5 沿用 rejected。

## 八、交付物清单

| 类别 | 文件 |
| --- | --- |
| 源码 | `src/config/label-governance.js`、`src/fx/label-sprite.js`、`src/fx/fire-pipe.js`、`src/fx/gas-pipe.js`、`src/main.js` |
| 守卫 / 探针 | `scripts/test-label-governance.mjs`、`scripts/probe-label-governance-r3.mjs` |
| 参数证据 | `docs/authenticity-params.md` 新增 §25 十行表 |
| 设计文档 | `docs/cockpit-interaction-redesign.md` §3.4 四维落地状态 + §5 5s 行 |
| 进度 / 台账 | `BACKLOG.md` 18:57 完成记录、`PROGRESS.md` 当前指针与最近记录 |
| 归档 | `scripts/_attic/archive-progress-20261114-1857.mjs`（两次归档：65,474 → 63,884 → 61,565 B，六项校验全绿、零丢失）、`scripts/_attic/update-progress-20261114-1857.mjs`（回填后 63,852 B < 64KB） |
| 备份 | `scripts/_attic/_bak-pdca-20261114-1857/`（9 个原件，含 BACKLOG / PROGRESS / params / 设计文档） |
| 留痕 | `.workbuddy/memory/2026-11-14.md`、`.workbuddy/memory/MEMORY.md`、自动化记忆、本简报 |

## 九、剩余项与下一轮

§3.4 四维表**全部有实现消费点**，⑥ 整项（规格事实源 / 台账 / 一键全隐 / 数量上限 / LOD / 窄条 / 样式）收口。剩余在池候选：P2 ⑧ 告警优先级分组 + 处置建议 + 去抖、⑨ L2→L3 下钻路径、⑩ 角色视图与信息层级绑定、ISA-101 四层架构重排、P2-2 fx 纹理层归一。新增两项观察候选（按实时告警重绘描边 / 默认机位可读性调参）须**先入本池拆轮**方可执行，本轮不擅自立项。连续无动作计数 0、池非空，「连续 3 轮池空降频」不适用。M2 按「每 2 轮 ≥1 次」在本轮派发独立只读红队，状态见 BACKLOG A 阶段补记。

---

## 十、闸门实测补记（数字由命令输出回填，不改写上方正文）

| 闸门 | 实测结果 |
| --- | --- |
| `dev-stop` | 退出码 0，5199 / 5299 / 5173 均空闲 |
| `npm run build` | 退出码 0，**220 模块**，`index-x4imRZf1.js` **1,143,581 B** / sha256 `6dc58db9…`；three chunk 851,598 B / `c1c1c611…` 未变 |
| `npm run test:all` | **213/213、退出码 0**（本轮只新增 `probe-` 探针，脚本数不变） |
| 守卫回填前 / 后 | **320/18 → 348/0、退出码 0**；18 项失败全部精确落 ⑩ 段文档判据 |
| 关键守卫复跑 | 51/51、44/44、266/0、12/0，退出码均 0 |
| 异源真机探针 | 本地 **44/0**、线上 **44/0**；含 CanvasTexture 源画布像素级取证 |
| `deploy-stage` / 发布 | 幂等同步（`cmp` 0）/ `verified:true`，sharecode `FE36IIUCED` 未轮换 |
| `npm run test:live` | **5/5、退出码 0**（帧异常 0、无 PAGEERROR） |
| 三方一致性 | 线上 = dist = 暂存主包 **1,143,581 B / `6dc58db9…`**、`cmp` 逐字节 exit 0；three chunk `cmp` 0；favicon 200 |
| 截图 | 本地 940,593 B / 线上 938,857 B，均为关闭引导模态后的无遮挡场景 |
| M3 | build 220→220、回归 213→213、`spawn.interval=6`、`factory-layout.js` 与 15:20 备份 `cmp` 0、KEYHINTS 27 键独立字面量通过、**mesh 0**；主包净增 1,528 B 属预期 |
| PROGRESS 64KB | 65,474 →（两次零丢失归档）61,565 → 回填后 **63,852 B < 64KB** |

**真机视觉观察（如实登记）**：线上截图确认 3D 厂房、屋盖桁架、光伏板与产线正常渲染，报警面板「暂无告警记录」，无空白与帧异常；但默认全景机位下治理面 Sprite 仍收敛为极细窄点标注、中文标识几乎不可辨 —— 这是 §23 视距治理与上限 ≤6 的直接结果，本轮样式统一在像素级取证中成立，**不等于默认机位可读性达标**；调参须先入 BACKLOG 拆轮。16:14 轮登记的 KPI 偏差文本 `ellipsis` 截断观察项本轮未动。完整闸门与 A 阶段实测见 `BACKLOG.md` 18:57 完成记录「闸门实测补记」。
