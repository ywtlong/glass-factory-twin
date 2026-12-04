# MEASURED 现场实测采集说明

> 相关代码：`src/calibration/measured-intake.js`（schema + 校验器，纯逻辑）
> 模板：`docs/measured-intake-template.csv`（**只有表头 + 注释，没有一条数据**）
> 守卫：`node scripts/test-measured-intake.mjs`（退出码即权威）
> 口径定义：`src/config/param-basis.js`（三档 DEMO / VENDOR / MEASURED）

## 1. 为什么现在一条数据都没有（先读这段）

本项目的参数分三档口径，`MEASURED`（现场实测）这一档**目前是空的**：

```js
export const MEASURED_DATASET = Object.freeze([]);          // src/config/param-basis.js
export const MEASURED_DATASET_STATUS = { collected: false, sampleCount: 0,
  reason: '现场实测数据尚未采集' };
```

这不是"还没顾上填"，而是事实：真实节拍分布、实际能耗、装机有功功率、设备实际装载能力，
都只能来自现场。公开资料推不出来，而用厂商样本推算再去冒充实测，就是把三档口径的分级整个废掉。
连带后果是明确的、可复现的：

1. `resolveBasis('MEASURED')` 永远降级回 `VENDOR`，并返回 `reasons: ['MEASURED_EMPTY']`；
2. `src/calibration/vendor-drift.js` 的漂移判定永远没有基线，`verdict` 只能是 `insufficient`；
3. 最终验收 `evaluateAcceptance` 因 `GATE_FAILED` 持续 fail。

**在拿到真实数据之前，不要往 `MEASURED_DATASET` 里填任何东西**——包括带 `demo: true` 标记的示例行。
示例行会让"未采集"变成"看起来采集了"，随后所有下游判据一起变假。

## 2. 现在能用的东西：接入口

| 能力 | 导出 | 说明 |
| --- | --- | --- |
| 字段定义 | `MEASURED_FIELD_SCHEMA` | 19 个字段：类型/单位/合理区间/是否必填/被谁消费 |
| 必填覆盖面 | `MEASURED_REQUIRED_FIELDS` | 节拍、装机有功功率、装载长宽、单片厚度上下限 |
| CSV 解析 | `parseMeasuredCsv(text)` | 表头英文键名，值可中文；空文本返回 `status=EMPTY` |
| 逐条校验 | `validateMeasuredRecord(rec)` | 返回 `{ok, errors[]}`，缺来源/缺时标/越界/单位不符/未知字段全报 |
| 汇总 | `intakeSummary(records)` | 空集合返回 `status=EMPTY`、`ok=false`、`collected=false` |
| 一步到位 | `intakeFromCsv(text)` | 解析 + 校验 + 汇总（供将来 UI 调用） |
| 对接漂移 | `toDriftSamples(records)` | 产出 `vendor-drift.driftOf()` 需要的 `{equipmentId, field, value, ...}` |

本模块**不接线到 UI**，也不 import THREE / DOM / fs。将来要用时 `import` 即可。

## 3. 字段清单（19 项）

`kind=driftable` 的 17 项与 `src/calibration/vendor-drift.js` 的 `DRIFTABLE_FIELDS` 逐字段同名同单位，
由守卫第 ⑧ 组强制（schema ⊇ DRIFTABLE_FIELDS）。`kind=profile-extra` 的 2 项是
`src/twin/equipment-profile.js` 派生结果的实测输入，厂商快照里没有同名字段，因此不参与漂移比对。

### 3.1 可漂移字段（17）

| 字段 | 单位 | 合理区间 | 必填 | 被谁消费 |
| --- | --- | --- | --- | --- |
| `maxLengthMm` | mm | 100–20000 | ✔ | `equipment-profile.envelopeM()` |
| `maxWidthMm` | mm | 100–10000 | ✔ | `equipment-profile.envelopeM()` |
| `minLengthMm` | mm | 50–10000 | | `equipment-profile.envelopeM()` |
| `minWidthMm` | mm | 50–10000 | | `equipment-profile.envelopeM()` |
| `thicknessMinMm` | mm | 0.5–100 | ✔ | `equipment-profile.thicknessRangeMm()` |
| `thicknessMaxMm` | mm | 0.5–200 | ✔ | `equipment-profile.thicknessRangeMm()` |
| `installedPowerKva` | kVA | 0.1–10000 | | `equipment-profile.powerKw()`（仅无 kW 时） |
| `installedPowerKw` | kW | 0.1–10000 | ✔ | `equipment-profile.powerKw()` |
| `lineSpeedMMin` | m/min | 0.1–200 | | `equipment-profile.extras` |
| `lineLengthM` | m | 0.5–1000 | | `equipment-profile.extras` |
| `accuracyMm` | mm | 0.001–100 | | `equipment-profile.extras` |
| `weightKg` | kg | 1–200000 | | `equipment-profile.extras` |
| `designPressureMpa` | MPa | 0.1–50 | | `equipment-profile.extras` |
| `operatingPressureMpa` | MPa | 0.01–50 | | `equipment-profile.extras` |
| `designTempC` | ℃ | -50–1200 | | `equipment-profile.extras` |
| `operatingTempC` | ℃ | -50–1200 | | `equipment-profile.extras` |
| `cycleTimeH` | h | 0.0001–72 | ✔ | `vendor-drift` 节拍比对 |

### 3.2 档案派生输入（2，不参与漂移）

| 字段 | 单位 | 合理区间 | 说明 |
| --- | --- | --- | --- |
| `cycleSecondsPerPiece` | s/片 | 0.1–36000 | 现场计时得到的单片节拍，与 `cycleTimeH` 是同一量的两种单位，填其一 |
| `sheetCountPerCycle` | 片 | 1–20 | 每炉片数，把「秒/炉」折成「秒/片」或折成 `cycleTimeH` 的换算基数 |

### 3.3 明确**未**覆盖的项

- **良率 / 返工率 / 报废分布、能耗曲线、压缩空气与水耗、MTBF/MTTR**
  （`docs/equipment-vendors/README.md` 第 8 节列出的现场项）：本轮**未做**，schema 不包含，
  因为它们的记录粒度是「批次 / 时间窗」而不是「设备-字段-单值」，塞进本 schema 会让
  「一条记录 = 一个参数的一次实测」这条不变量失效。要做需要独立的数据模型。
- **设备外形/占地尺寸**：厂商资料没有，现场需实测，但 `equipment-profile.envelopeM()` 明确
  规定装载尺寸不能代替外形尺寸；本轮**未做**对应字段。

## 4. 采集方式要求（每条记录都要满足）

一条记录 = **一台设备 × 一个字段 × 一次实测**（长表格式，一行一个数值）。

| 要求 | 为什么要 | 不满足会怎样 |
| --- | --- | --- |
| `equipmentId` 能对上厂商快照编号 | 漂移比对按「设备+字段」配对 | 对不上 → 比对 `insufficient`，等于没采 |
| `field` 用英文键名 | 表头即键名，中文只出现在值里 | 未知字段 → 整行被拒 |
| `value` 是真实数值 | 缺测 ≠ 0 | 填 0/空 → 被拒（0 会被读成「测得 0」） |
| `unit` 与字段规定一致 | 单位混一位，量就差一个量级 | mm 写成 cm → 被拒 |
| `observedAt` ISO-8601 带时区 | 判断数据是否过期 | 缺时区 → 被拒 |
| `sourceUrl` 带协议 | 来源必须可回访 | 裸文件名 → 被拒 |
| `sampleCount` 正整数 | 单次点测不代表性 | 缺失 → 被拒 |
| `manual://` 来源必须填 `operator` | 人工计时须能追溯到人 | 缺人 → 被拒 |

允许的来源协议：`http` / `https` / `mes` / `plc` / `opc` / `file` / `manual`。
例：`mes://LINE-A/export/20261204-0930.csv`、`manual://shift-A/timing-sheet-07`。

## 5. 判定口径（本项目的硬规矩）

`intakeSummary(records)` 的状态机：

| status | 条件 | ok |
| --- | --- | --- |
| `EMPTY` | 一条记录都没有 | **false** |
| `REJECTED` | 有记录，全部被拒 | false |
| `PARTIAL` | 部分通过 | false |
| `INCOMPLETE` | 全部合法但必填字段没采齐 | false |
| `ACCEPTED` | 全部合法且必填字段齐全 | true |

**空集合必须返回 `EMPTY` 而不是「0 条拒绝 = 全部通过」**——这是本项目反复踩过的坑：
空集让判据恒真，之后所有 gate 都失去意义。`intakeSummary([])` 的 `message` 直接引用
`MEASURED_DATASET_STATUS.reason`（`现场实测数据尚未采集`），不另写文案变体。

## 6. 拿到数据之后的接线顺序（本轮未做）

1. 按模板填 CSV，自查 `intakeFromCsv()` 得 `status=ACCEPTED`；
2. 把通过校验的记录接入 `MEASURED_DATASET`，同时把 `MEASURED_DATASET_STATUS` 改为
   `collected: true` 与真实 `sampleCount`（**这一条要单独立项，不在本轮范围**）；
3. `createBaseline({ measuredSamples: toDriftSamples(records) })` 建漂移基线，再跑 `verdict()`；
4. 只有当第 2 步成立后，UI 侧的 MEASURED 档才可能不再降级——接线属其他 agent 范围，本轮未做。
