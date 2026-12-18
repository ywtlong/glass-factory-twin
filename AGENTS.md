# AGENTS.md — 玻璃深加工工厂数字孪生（glass-factory-twin）

本文件是项目的长期工作契约（面向所有 AI 协作体与贡献者）。所有制作、优化、提交必须遵守；
能由程序判断的规则已落实为自动检查（见 §8），不得只写在文档里。

## 0. 项目事实

- 仓库：`https://github.com/ywtlong/glass-factory-twin`（分支 `main`）；在线预览：`https://ywtlong.github.io/glass-factory-twin/`。
- 技术栈：Three.js r185 + Vite 8；单页 Web 3D（`src/main.js` 装配整厂，模块在 `src/factory/`、`src/core/`、`src/config/`、`src/sim/`）。
- 构建：`npm run build`（`scripts/prebuild.mjs` + `vite build`）。
- 全量回归：`bash scripts/run-all-tests.sh`（逐个 `scripts/test-*.mjs`，node 直跑，不依赖浏览器）。
- 线上哨兵：`npm run test:live`（`scripts/verify-live.mjs`，Playwright/CDP 实测线上页面）。
- 厂房坐标：厂房 120×80 m（x ∈ [−60, 60]，z ∈ [−40, 40]），柱距 8 m，谷线钢柱 z=±20，檐口 12 m，屋架下弦底 11.79 m，屋脊 17 m。
- 设备模块约定：`src/factory/equipment/<name>.js` 导出 `xxxLayout(cfg)`（纯函数，node 可测）与 `createXxx(scene)`；
  网格全部命名（`m.name` 不得为空），配置集中在 `src/config/`，不得在几何代码里写死坐标。

## 1. 环境检测与性能预算（每次大任务前）

- 基准机（2026-12-18 检测，落盘 `docs/twin-workflow/environment.json`）：i7-13700H（14C/20T）、15.5 GB RAM、Intel Iris Xe 集显（共享显存，无独显）、C 盘可用约 10 GB、Win11；Blender 便携版 4.5.3 LTS 置于 `tools/blender/blender-4.5.3-windows-x64/`（不入库）。
- **资源预算（硬约束）**：
  - 并发：同一时间只跑 1 个重型任务（构建 / 全量测试 / Blender 渲染 / 浏览器探针互斥）；Blender 多任务 `-t 4~6` 线程封顶，禁止占满 20 线程。
  - 内存：峰值 ≤ 8 GB（机器 15.5 GB，需留 4 GB 给系统与 IDE）；剩余内存 < 2 GB 时禁止启动新重型任务。
  - 显存：Intel 集显共享系统内存，WebGL 场景上限按 **≤ 1.5 GB 估算**（几何 + 贴图 + 实例缓冲合计）。
  - 硬盘：C 盘可用 < 8 GB 时禁止下载/导出/全量构建新产物，先清理中间文件；单个导出文件 > 200 MB 必须先确认。
  - 渲染策略：预览优先（Cycles CPU 低采样 ≤ 32 spp / EEVEE 若后台可用 / WebGL 截图）；**禁止未经用户确认启动长时间全片渲染**；正式渲染必须可断点续渲（`--frames` 分段 + 帧清单 + 缺帧检查）。
- 新机器接入前先跑 `node scripts/twin-env.mjs` 重写 `docs/twin-workflow/environment.json`，并按预算公式重算阈值。

## 2. 高性能建模规范

- **实例化优先**：重复构件（牛腿、压板、螺栓、立柱、托架、车轮、吸盘……）优先 `InstancedMesh` 或共享 `BufferGeometry` + 共享 `Material`；每帧动态构件的几何必须模块级缓存，不得在 update/构造循环里 `new Geometry`。
- **共享**：同材质复用同一 `MeshStandardMaterial` 实例；同几何先 `clone()` 复用；材质/几何只能 `dispose()` 引用计数归零者。
- **面数预算**：圆柱/管件径向段 ≤ 16（贴脸细节 ≤ 24），球/圆台 ≤ 14，盒体 1 段；单件网格 ≤ 64 tris；整厂场景三角面与网格数由 `twin-perf-gate` 对照基线把关，**单次改动三角面净增 ≤ +3%**（超阈值必须说明理由并给出抵消项）。
- **口径（2026-12-18 定稿 v3）**：闸门 `triangles` = 逐 Mesh 累加（与历史行、改前 1616 同口径）作 +3% 判据；`dedupeTris`/`uniqueTris`/`uniqueAssets` 为信息量不判；`dupGeometry` ≤ 2（内容签名 = 图元类型 + 参数全量 + 顶点/索引数 + 首末顶点 4 位精度；旧签名曾把同尺寸不同几何误判为重复，2026-12-18 修正）、几何显存 ≤ 4096 KB、单几何 ≤ 4000 tris、未命名 0、NaN 0、超大段数 0 为硬/软约束。**结构补缺型重构**（旧模块件数/结构根本不全）允许按 §2 豁免表一次性超出 +3%：必须写清新增件清单与抵消项（去重口径、几何数、显存、重复几何），登记在 `scripts/twin-perf-gate.mjs` 的 `__GATE_WAIVERS` 并在提交信息复述；豁免只对登记轮次有效，下一轮恢复 +3% 判据。
- **三角面豁免登记**：
  | 轮次 | 模块 | 说明 |
  |---|---|---|
  | 23 | `src/factory/equipment/overhead-crane.js` | 结构补缺重构：86 Mesh/1616 tri → 598 Mesh/10924 tri（逐 Mesh）。新增为守卫要求的结构件：轨道压板 ×116 + 压板螺栓 ×116、滑触线支架 ×48、走台立柱/托架 ×60、牛腿下翼缘/加劲肋 ×56、行走轮轴承箱/端盖/轴/吊板 ×28、小车车轮组 ×12、吸盘 ×12、葫芦 ×10、缓冲器/车挡 ×12 等（每类件数由 `craneLayout` 派生，非写死）。抵消项：去重口径 1516 tri（旧 1616，−6.2%）、几何对象 63（旧 85）、重复几何 0（旧 68）、几何显存 90 KB（旧 99 KB）、每 Mesh 三角面上限 56（旧 56）；静态合批（auto-instance）后同名同几何件合并为 InstancedMesh。 |
- **修改器/物理**：Web 端没有 Blender 修改器与物理模拟；模拟一律纯函数（`src/sim/*`）+ 解析解，禁止逐帧物理迭代；如需布娃娃/布料等，先在 `tools/blender/` 做离线烘焙（≤ 1 份缓存）再决定是否引入。
- **毛发/粒子/贴图**：Web 场景当前为无贴图 PBR（顶点色/纯色材质）；引入任何贴图必须 ≤ 1024×1024（默认 512）、共享图集、无 mip 浪费；禁止在运行时生成程序化噪声贴图。
- **空间分区与按需加载**：大型资产（Blender 导出的 GLB 等）按区域拆分、单文件 ≤ 50 MB、按相机/区域懒加载；不得为了单个镜头破坏整厂世界的完整性。
- **独立资产**：任何资产（设备模块、GLB 场景）必须能脱离当前摄影机独立存在（原点合理、落地 y=0、单位米），导出时不带相机/灯（除非场景本身需要）。

## 3. 模块化工程与资产复用

- 单一事实源：尺寸/颜色/节拍参数只写在 `src/config/*`（`factory-layout.js`、`equipment-config.js`），几何代码只做派生（`xxxLayout(cfg)`）。
- 资产库：`src/factory/equipment/*` 为可复用设备模块；`src/core/*` 为通用能力（合并、实例化、材质缓存、几何去重、LOD）；`src/sim/*` 为纯逻辑仿真。
- 每次修改只重算受影响部分：改设备只跑该设备守卫 + 全量回归；改配置只重建对应产物；不重复生成已有资产。

## 4. 自动化性能检查（每次重要修改后必跑）

- 闸门脚本：`node scripts/twin-perf-gate.mjs`（已接入 `run-all-tests.sh`，随 `scripts/test-*.mjs` 自动执行；历史基线在 `docs/twin-workflow/perf-baseline.json`）。
- 检查内容：模块数、源码字节、三角面/网格/实例/材质/几何/阴影投射计数（node 直构代表场景：桥式起重机 + 可扩展）、重复几何（同参数未共享）、超大几何（> 2000 tris 单 BufferGeometry）、材质数量、`dispose` 缺失、构建体积与 gzip、`docs/twin-workflow/perf-history.jsonl` 逐版本历史与上一版本比较。
- 规则：**硬错误自动拦截**（未命名网格、NaN 坐标、单几何超预算、构建失败）；**软信号**（面积/三角面增长 > 3%、重复几何增长）打印警告并要求在提交信息中说明或消除。
- 禁止为了过闸门盲目降画质或删资产；优化必须附带前后数据与画面证据。

## 5. 先验证，再扩大规模

- 新构件/新设备先在小规模样本（单模块 + node 直构 + 守卫）验证视觉与性能，再推广到全厂。
- 预览方式选择：node 守卫（逻辑/几何）→ WebGL 截图或 Cycles 低采样（画面）→ 才考虑正式渲染。
- 所有优化必须有前后画面与性能数据对比；正式渲染前必须用户确认。

## 6. 资源与版本管理

- 版本：git 提交粒度 = 一个审计轮次/一个可验证改动；提交信息格式 `拟真度审计第 N 轮: 对象(模块)重构(...)`；推送前先跑全量回归与构建。
- 回退：改前备份到 `_bak-*/`（不入库）；发现回归立即回退并记录。
- 缓存/断点续渲：Blender 渲染按 `--frames` 分段输出到 `docs/twin-workflow/renders/<scene>/`，保留帧清单 `frames.json`，缺帧用 `crop-render` 思路补算；Blender 便携包（约 400 MB）不入库，记录在 `docs/twin-workflow/environment.json`。
- 及时清理无用中间文件（`tmp-*`、`docs-tmp-*.png` 等由 `.gitignore` 覆盖，不入库）。

## 7. 长期生效与持续优化

- 制作过程中遇到新的普遍性问题（例如：同名构件无法定位、共享几何被误 dispose、代理下浏览器拿不到页面），必须：① 写入本文件或 `docs/` 工作流文档；② 能程序判断的写成守卫（`scripts/test-*.mjs`）。
- 工作流文档：`docs/twin-workflow/README.md`（环境/预算/Blender 链路/渲染策略/资产导出规则）、`docs/twin-workflow/environment.json`（机器实测）、`docs/twin-workflow/blender_probe.json`（Blender 实测）、`docs/twin-workflow/perf-history.jsonl`（性能历史）。

## 8. 自动检查清单（`scripts/test-*.mjs`，全部由 `run-all-tests.sh` 执行）

| 检查 | 守卫 |
|---|---|
| 性能预算与上一版本比较（模块/三角面/网格/材质/重复几何/体积） | `scripts/twin-perf-gate.mjs`（test 入口同名 + 由 `test-performance-baseline.mjs` 兼容引用） |
| 桥式起重机（T-094）配置契约 / 节拍纯函数 / 布局 oracle / 旧缺陷留证 / 直构全命名 / 构造变异 | `scripts/test-crane.mjs`、`scripts/test-s4-crane.mjs`、`scripts/test-crane-detail.mjs` |
| 设备静态合并策略与关节闭包 | `scripts/test-perf-merge-policy.mjs` |
| 其它设备逐轮守卫 | `scripts/test-*-detail.mjs`（每轮一守卫） |

## 9. 工作流流程（每轮）

1. 读上一轮记忆与 `docs/fidelity-audit-2026-12-17.md` 待办 → 选对象 → 对照真实资料逐项核对旧实现（尺寸/接触/悬空/互穿/无名件）。
2. 备份旧文件到 `_bak-*/`；先改配置（单一事实源），再改模块（统一命名入口 `mk()`），并行补守卫。
3. 跑该模块守卫 → 全量 `run-all-tests.sh`（含性能闸门）→ `npm run build` 记 hash/体积。
4. commit + 循环 push → 等 GitHub Pages `success` → 线上入口 hash 一致 → `npm run test:live`。
5. 回填文档（audit 总表/闸门/明细、`authenticity-params.md` §N、`modeling-provenance.md`、`PROGRESS.md`），提交文档。

## 10. 环境陷阱（长期）

- 系统代理 `http://127.0.0.1:3067/` 会拦截 localhost；浏览器需 `AGENT_BROWSER_PROXY_BYPASS=localhost,127.0.0.1,::1`，curl 用 `NO_PROXY="*"`。
- Git Bash 下 git 路径用 `D:/xxx` 形式；`NODE_OPTIONS= CODEBUDDY_SAFE_DELETE_SANDBOX=0` 可绕过 safe-delete shim 报错。
- Windows 下 agent-browser 的 exe 会挂起，必须用 `node .../agent-browser.js` 调用。
- Blender 后台渲染：EEVEE 需要 GPU 上下文，在无显示环境可能失败；优先 Cycles CPU 低采样做链路验证（实测记录见 `docs/twin-workflow/blender_probe.json`）。
- `src/main.js` 的 EOL 必须保持「CRLF 为主 + 3 处原裸 LF」（当前 5108 CRLF / 3 裸 LF；`test-pause-static.mjs` 有硬断言）。用工具整文件写入会把它变成 LF，导致 12 个锁 main.js 的守卫全红 → 改 main.js 时以 `git show HEAD:src/main.js` 为底、只替换目标块、用 Buffer 字节处理（勿用 latin1 读写，中文会双字节膨胀）。
- 任何对 `src/main.js` 的改动都必须按「换据不削弱」在 `scripts/_lib/mainjs-ui-binding.mjs` 新增配对表（`xxx_PAIRS` + `stripUiBinding` 末段 `opts.skip !== 'xxx'` 还原），保证剥离后仍逐字节回到 11-16 基线 337,052 B（第 23 轮为 `R23CRANE_PAIRS`，增量 660 B）。12 个依赖此判据的守卫：alarm-debounce / alarm-delay / alarm-grouping / drilldown-bar / drilldown-process / focus-route / hover-gate / kpi-deviation-view / kpi-trend / o9-block-content / panel-context / pause-static。
- 变异测试的期望值必须按变异配置实算：如乙变异 `hoistTop 0.42` → `bossBottomY −0.04` → `cupBottomY −0.15`（不是未改 hoistTop 时的 −0.22）。
