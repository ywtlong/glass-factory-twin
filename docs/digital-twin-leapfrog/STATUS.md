# 数字孪生跨越式升级执行状态

## 文档信息

| 项目 | 内容 |
|---|---|
| 版本 | v1.1 |
| 日期 | 2026-12-04 |
| 基线提交 | `01fc02a` |
| 并行合并提交 | `40345c9`（第一批）/ `ab6b8bd`（第二批） |
| 当前阶段 | W0 完成；W1/W2/W3/W4 纯逻辑底座继续推进 |

## 总览

| 工作流 | 已完成 | 进行中/下一步 | 状态 |
|---|---|---|---|
| W0 工程基线 | DT-001～DT-010 | 无 | 完成 |
| W1 语义与仿真 | DT-101、DT-102、DT-103、DT-104 | DT-105～DT-114 | 纯逻辑底座完成 |
| W2 资产与渲染 | DT-201、DT-202、DT-203 | DT-204～DT-214 | 语义根与管理器完成 |
| W3 数据与校准 | DT-302、DT-303、DT-304、DT-305 | DT-301、DT-306～DT-310 | 导入清洗与拟合完成 |
| W4 体验与验证 | DT-401、DT-402/403 纯逻辑 | DT-404～DT-410 | 评分卡与洞察完成 |

## 本轮并行分支

| 分支 | 任务 | 提交 | 测试 |
|---|---|---|---|
| `feat/dt-foundation` | DT-004 任务契约 | `32808f2` | 73/0 |
| `feat/dt-foundation` | DT-006 gate runner | `d2e8236` | 88/0 |
| `feat/dt-simulation` | DT-101/102/103 | `9cb473c` | 151/0 |
| `feat/dt-assets` | DT-201/202 | `27d2daf` | 174/0 |
| `feat/dt-calibration` | DT-302/303/304 | `c8caa85` + `547c10c` | 192/0 |
| `feat/dt-experience` | DT-401 | `3012d01` | 74/0 |

新增断言合计 **752**。

## 第二批并行分支

| 分支 | 任务 | 提交 | 测试 |
|---|---|---|---|
| `feat/dt-foundation` | DT-005 模块注册表 + main.js 增长冻结 | `22b87eb` | 52+39=91/0 |
| `feat/dt-release` | DT-007/008/009/010 制品、暂存、证据、回退 | `e16d421` + `6568585` | 54+51+33=138/0 |
| `feat/dt-simulation` | DT-104 确定性事件日志 | `56e38c9` | 86/0 |
| `feat/dt-assets` | DT-203 语义根 + 故障兼容 | `ad2c718` | 81+60=141/0 |
| `feat/dt-calibration` | DT-305 时长拟合与留出集 | `ef22462` | 149/0 |
| `feat/dt-experience` | DT-402/403 等待归因与瓶颈洞察 | `50baf5f` | 89/0 |

第二批新增断言 **694**；两批累计 **1,446**。

## 总闸门

| 项目 | 结果 |
|---|---|
| `test:all` | **254/254** |
| build | **237 模块**，`index-CY1bULgY.js` 1,212,042 B |
| 本地浏览器哨兵 | **5/5**（线上旧构建仍 5/5） |
| 合并冲突 | 16 个 oracle 文件 EOL add/add，已按主库 CRLF oracle 解决 |
| 产品 UI/几何 | 零改动；DT-203 使 `device-fault` 引入 `semantic-root`，构建 +1 模块 |

## 新增能力

### W0

- 任务契约 schema、模板、校验器、CLI。
- 通用 gate runner：G0/G2/G3/G4/G6/G8/G9 配置、超时、required/skipped、证据 JSON。
- 基线快照与基线闸门工具。
- DT-005：功能注册表、依赖校验、main.js 函数增长冻结策略与基线。
- DT-007～010：dist 全量制品 manifest、HTML 引用校验、deploy-stage 全资产复制、证据包、回退演练。

### W1

- `FactoryModel`：产线、设备、缓冲、工序、路线、稳定 ID。
- 模型校验：引用、路线无环、容量、devKey、旧八态。
- 确定性事件队列：同刻排序、负时间防御。
- 资源管理器：acquire/release、BUSY/DOWN/SETUP/CALENDAR/MATERIAL/CAPACITY、重复释放防御。
- EventLog：事件校验、seq、查询、环形缓冲、canonical digest、回放与 JSON 往返。

### W2

- AssetManifest：LOD 0/1/2、三角面递减、joints 一致、checksum、URL 校验。
- 屏幕高度 LOD 选级与滞回。
- AssetManager：依赖注入 loader、并发去重、取消、LRU、失败回退、字节预算。
- SemanticRoot：root/devRoot 解析、joints 闭包、外观根绑定、Equipment 故障兼容。

### W3

- CalibrationDataset / RawMeasurement / OperationObservation 校验。
- 零依赖 CSV 导入：BOM、CRLF/LF、分号、引号内逗号、表头映射、缺列。
- 清洗：时间、时钟质量、censored、中断拆分、返工关联、重复测量、排除归因。
- 拟合：均值/对数正态/经验 CDF、时间/订单留出集、WAPE/MAE/覆盖率、参数版本与适用范围。

### W4

- 真实度评分卡：六维权重、M/C 双分数、聚合、发布硬门禁。
- 运营洞察：等待原因聚合、可解释率、瓶颈排序、TopN 文案。

## 已发现的工程问题

### 1. `_attic` oracle 不是临时文件

基线提交把 `scripts/_attic` 当作 C 类临时文件排除，导致 15 个守卫在 worktree 中因缺 oracle 失败。按项目纪律“oracle 不得删”，已把测试引用的 10 个 `_bak-pdca-*` 目录和 `docs/live-sharecode.txt` 补入基线。

### 2. worktree 的 EOL 必须与主库一致

worktree 按 `core.autocrlf=true` 检出为 CRLF，而主库部分 oracle 为 LF，导致 9 个字节锁定守卫误报。最终以主库 CRLF 基线为准，合并冲突用主库 oracle 解决。后续 worktree 开发必须在任务契约中声明 EOL 口径。

### 3. 故障恢复材质残留

`device-fault.update()` 在强度降到阈值以下时直接删除故障，未把最后一帧 `emissive` 写回 0，材质会停在红色微光；`reset()` 又只扫活跃故障，扫不到已删除项。已在主库修复并补 2 条断言，`test-device-fault` **23/0**。

## 下一步

### 最高优先

1. **DT-105/108**：确定性治理 + 钢化线资源约束仿真。
2. **DT-204**：钢化炉 LOD0/1/2 与真实 GLTFLoader 接线。

### 随后

1. W1：DT-105 确定性治理、DT-108 钢化线 DES、DT-110 Shadow 对照。
2. W2：DT-204 钢化炉 LOD、DT-205 Binder、DT-206 PickProxy。
3. W3：DT-301 数据可用性调研、DT-306 留出集评估、DT-308 回放。
4. W4：DT-404 What-if、DT-405 数据来源标识。

## 未完成项

- W1：DT-105～DT-114。
- W2：DT-204～DT-214。
- W3：DT-301、DT-306～DT-310。
- W4：DT-404～DT-410。
- DT-402/403 仅纯逻辑，尚未接 UI。
- DT-203 仅语义根与故障兼容，尚未接真实 glTF。
- 本地浏览器哨兵已通过；线上发布与真机交互验收尚未执行。
