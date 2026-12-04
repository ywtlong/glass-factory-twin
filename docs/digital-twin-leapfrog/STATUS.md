# 数字孪生跨越式升级执行状态

## 文档信息

| 项目 | 内容 |
|---|---|
| 版本 | v1.0 |
| 日期 | 2026-12-04 |
| 基线提交 | `01fc02a` |
| 并行合并提交 | `40345c9` |
| 当前阶段 | W0 完成，W1/W2/W3/W4 纯逻辑底座已起步 |

## 总览

| 工作流 | 已完成 | 进行中/下一步 | 状态 |
|---|---|---|---|
| W0 工程基线 | DT-001、DT-002、DT-003、DT-004、DT-006 | DT-005、DT-007～DT-010 | 部分完成 |
| W1 语义与仿真 | DT-101、DT-102、DT-103 | DT-104、DT-105～DT-114 | 纯逻辑底座完成 |
| W2 资产与渲染 | DT-201、DT-202 | DT-203～DT-214 | 清单与管理器完成 |
| W3 数据与校准 | DT-302、DT-303、DT-304 | DT-301、DT-305～DT-310 | 导入与清洗完成 |
| W4 体验与验证 | DT-401 | DT-402～DT-410 | 评分卡完成 |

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

## 总闸门

| 项目 | 结果 |
|---|---|
| `test:all` | **244/244** |
| build | **236 模块**，`index-JcQDiqF9.js` 1,211,054 B |
| `test:live` | **5/5** |
| 合并冲突 | 16 个 oracle 文件 EOL add/add，已按主库 CRLF oracle 解决 |
| 产品 UI/几何 | 零改动 |

## 新增能力

### W0

- 任务契约 schema、模板、校验器、CLI。
- 通用 gate runner：G0/G2/G3/G4/G6/G8/G9 配置、超时、required/skipped、证据 JSON。
- 基线快照与基线闸门工具。

### W1

- `FactoryModel`：产线、设备、缓冲、工序、路线、稳定 ID。
- 模型校验：引用、路线无环、容量、devKey、旧八态。
- 确定性事件队列：同刻排序、负时间防御。
- 资源管理器：acquire/release、BUSY/DOWN/SETUP/CALENDAR/MATERIAL/CAPACITY、重复释放防御。

### W2

- AssetManifest：LOD 0/1/2、三角面递减、joints 一致、checksum、URL 校验。
- 屏幕高度 LOD 选级与滞回。
- AssetManager：依赖注入 loader、并发去重、取消、LRU、失败回退、字节预算。

### W3

- CalibrationDataset / RawMeasurement / OperationObservation 校验。
- 零依赖 CSV 导入：BOM、CRLF/LF、分号、引号内逗号、表头映射、缺列。
- 清洗：时间、时钟质量、censored、中断拆分、返工关联、重复测量、排除归因。

### W4

- 真实度评分卡：六维权重、M/C 双分数、聚合、发布硬门禁。

## 本轮发现的两个工程问题

### 1. `_attic` oracle 不是临时文件

基线提交把 `scripts/_attic` 当作 C 类临时文件排除，导致 15 个守卫在 worktree 中因缺 oracle 失败。按项目纪律“oracle 不得删”，已把测试引用的 10 个 `_bak-pdca-*` 目录和 `docs/live-sharecode.txt` 补入基线。

### 2. worktree 的 EOL 必须与主库一致

worktree 按 `core.autocrlf=true` 检出为 CRLF，而主库部分 oracle 为 LF，导致 9 个字节锁定守卫误报。最终以主库 CRLF 基线为准，合并冲突用主库 oracle 解决。后续 worktree 开发必须在任务契约中声明 EOL 口径。

## 下一步

### 最高优先

1. **DT-005 模块注册表**：冻结 `main.js` 业务增长，建立唯一集成 owner。
2. **DT-007～DT-010**：dist 全量 manifest、deploy-stage CSS/资产漏复制修复、证据包、回退演练。

### 随后

1. W1：DT-104 EventLog、DT-105 确定性治理、DT-108 钢化线 DES。
2. W2：DT-203 语义根解析与 device-fault 修复、DT-204 钢化炉 LOD。
3. W3：DT-301 数据可用性调研、DT-305 拟合、DT-308 回放。
4. W4：DT-402 等待归因、DT-404 What-if。

## 未完成项

- DT-005、DT-007～DT-010。
- DT-104～DT-114。
- DT-203～DT-214。
- DT-301、DT-305～DT-310。
- DT-402～DT-410。
- 所有浏览器/真机验收与部署尚未执行；本轮只完成纯逻辑与回归。
