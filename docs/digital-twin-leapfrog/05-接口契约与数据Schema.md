# 接口契约与数据 Schema

## 文档信息

| 项目 | 内容 |
|---|---|
| 版本 | v1.0 |
| 日期 | 2026-12-04 |
| 对应工作流 | W0～W4 |
| 状态 | 契约草案，冻结后由各工作流共同遵守 |

## 目录

1. 契约原则
2. FactoryModel
3. AssetManifest
4. FactoryEvent
5. CalibrationDataset
6. RuntimeSnapshot
7. EvidenceManifest
8. FeatureFlag
9. 错误码
10. 版本兼容
11. 验收清单
12. 版本记录

## 1. 契约原则

1. 所有 schema 有版本号。
2. ID 稳定，不用数组下标。
3. 单位显式。
4. 坐标系显式。
5. 时间使用整数微秒或 ISO 8601。
6. 未知值使用 null，不使用魔法数字。
7. 破坏性变更必须升主版本。
8. 运行时消费冻结版本，不在线改变 schema。

## 2. FactoryModel

```json
{
  "schemaVersion": "1.0",
  "modelVersion": "factory-glass-v1",
  "metadata": {
    "name": "玻璃深加工工厂",
    "units": "m",
    "upAxis": "Y",
    "coordinateSystem": "factory-local"
  },
  "lines": [
    {
      "id": "TEMPERING",
      "name": "钢化线",
      "stationIds": ["ST-UP", "ST-FURNACE", "ST-QUENCH", "ST-DOWN"],
      "routeIds": ["R-TEMPER"]
    }
  ],
  "equipment": [
    {
      "id": "EQ-FURNACE-01",
      "devKey": "furnace",
      "kind": "MACHINE",
      "capacity": 1,
      "calendarId": "CAL-DAY",
      "setupPolicy": "EXPLICIT"
    }
  ],
  "buffers": [
    {
      "id": "BUF-EDGE-IN",
      "kind": "BUFFER",
      "capacity": 4,
      "policy": "FIFO"
    }
  ],
  "operations": [
    {
      "id": "OP-TEMPER",
      "macroState": "TEMPERING",
      "routeId": "R-TEMPER",
      "resourceIds": ["EQ-FURNACE-01"],
      "inputBufferId": "BUF-WASH-OUT",
      "outputBufferId": "BUF-QUENCH-IN",
      "durationProvider": "temperDurationV1"
    }
  ],
  "routes": [
    {
      "id": "R-TEMPER",
      "operationIds": ["OP-UP", "OP-CUT", "OP-EDGE", "OP-WASH", "OP-TEMPER", "OP-QUENCH"]
    }
  ]
}
```

### 2.1 校验规则

- line/equipment/buffer/operation/route ID 全局唯一。
- 所有引用存在。
- route 无环。
- capacity > 0。
- durationProvider 已注册。
- devKey 与现有设备注册表一致。
- macroState 属于旧八态。

## 3. AssetManifest

```json
{
  "schemaVersion": 1,
  "assetId": "tempering_furnace",
  "devKey": "furnace",
  "revision": "1.0.0",
  "checksum": "sha256:...",
  "units": "m",
  "upAxis": "Y",
  "anchor": "ground_center",
  "rootTransform": {
    "translation": [0, 0, 0],
    "rotation": [0, 0, 0, 1],
    "scale": [1, 1, 1]
  },
  "lod": [
    { "level": 0, "url": "", "maxTriangles": 120000, "maxBytes": 12000000 },
    { "level": 1, "url": "", "maxTriangles": 24000, "maxBytes": 3000000 },
    { "level": 2, "url": "", "maxTriangles": 6000, "maxBytes": 800000 }
  ],
  "joints": {
    "topLift": { "nodeId": "joint_top_lift" },
    "rearDoor": { "nodeId": "joint_rear_door" }
  },
  "pickProxy": "proxy_furnace",
  "layers": ["tempering"],
  "materials": {
    "immutable": ["paint_body", "metal_frame"],
    "mutable": ["screen", "status_lamp", "fault_glow"]
  },
  "fallback": "procedural"
}
```

### 3.1 校验规则

- LOD 集合为 0/1/2。
- 三角面逐级递减。
- joint 集合跨 LOD 一致。
- checksum 与文件一致。
- URL 同源或明确 CORS。
- 单位、轴、锚点完整。

## 4. FactoryEvent

```json
{
  "schemaVersion": "1.0",
  "runId": "RUN-0001",
  "seq": 1,
  "eventId": "RUN-0001:000001:RESOURCE_ACQUIRED:GL-0001",
  "atUs": 12000000,
  "stepId": "STEP-000001",
  "eventType": "RESOURCE_ACQUIRED",
  "entityType": "PIECE",
  "entityId": "GL-0001",
  "orderId": "PO-001",
  "pieceId": "GL-0001",
  "kitId": "K1",
  "resourceId": "EQ-CUT-01",
  "fromState": "PENDING_CUT",
  "toState": "CUTTING",
  "fromPhase": "WAITING_RESOURCE",
  "toPhase": "PROCESS",
  "operationId": "OP-CUT",
  "leaseId": "L-00001",
  "reasonCode": null,
  "causalityId": "RUN-0001:000000:RESOURCE_REQUESTED:GL-0001",
  "modelVersion": "factory-glass-v1",
  "parameterVersion": "params-2026-12-04-v1",
  "seed": 20261204,
  "quantity": { "value": 1, "unit": "PANE" },
  "attributes": {}
}
```

### 4.1 数量单位

```text
PANE
UNIT
M2
SHEET
COUNT
```

### 4.2 排序

```text
(atUs, priority, eventType, entityId, eventId)
```

## 5. CalibrationDataset

```json
{
  "datasetId": "CAL-TEMPER-2026-12",
  "schemaVersion": "1.0",
  "extractedAt": "2026-12-04T09:00:00+08:00",
  "sourceSystems": ["MES", "PLC", "MANUAL"],
  "rawRecordCount": 1200,
  "includedObservationCount": 980,
  "excludedObservationCount": 220,
  "cleaningRulesVersion": "clean-v1",
  "inputDigest": "sha256:...",
  "parameterSetIds": ["params-2026-12-04-v1"]
}
```

### 5.1 必需字段

- 设备；
- 工序；
- 产品规格；
- 开始/结束；
- 时钟质量；
- 班次；
- 批次；
- 中断；
- 换型；
- 返工；
- 质检；
- 来源；
- 清洗版本。

## 6. RuntimeSnapshot

```json
{
  "schemaVersion": "1.0",
  "runId": "RUN-0001",
  "mode": "des",
  "nowUs": 120000000,
  "modelVersion": "factory-glass-v1",
  "parameterVersion": "params-2026-12-04-v1",
  "flagsDigest": "sha256:...",
  "resources": [
    {
      "resourceId": "EQ-FURNACE-01",
      "capacity": 1,
      "used": 1,
      "state": "BUSY"
    }
  ],
  "pieces": [
    {
      "pieceId": "GL-0001",
      "orderId": "PO-001",
      "kitId": "K1",
      "state": "TEMPERING",
      "phase": "PROCESS",
      "resourceId": "EQ-FURNACE-01"
    }
  ],
  "invariants": {
    "resourceCapacityViolations": 0,
    "quantityConservationViolations": 0,
    "kitViolations": 0
  }
}
```

## 7. EvidenceManifest

```json
{
  "schemaVersion": 1,
  "releaseId": "dt-2026-12-04-v1",
  "commit": "",
  "branch": "integration/dt-leapfrog",
  "dirty": false,
  "createdAt": "",
  "artifactDigest": "",
  "flagsDigest": "",
  "baselineDigest": "",
  "parameterVersions": [],
  "tools": {},
  "gates": [],
  "exceptions": [],
  "result": "pass|fail|conditional"
}
```

## 8. FeatureFlag

```json
{
  "id": "simulation.des.v1",
  "default": false,
  "scope": "session",
  "owner": "simulation",
  "expiresAfter": "2027-03-31",
  "killSwitch": true,
  "dependencies": ["simulation.clock.v1"]
}
```

要求：

- 默认关闭；
- 有 owner；
- 有过期时间；
- 可 kill；
- 关闭时零副作用。

## 9. 错误码

| 错误码 | 含义 |
|---|---|
| MODEL_ID_DUPLICATE | ID 重复 |
| MODEL_REF_MISSING | 引用不存在 |
| MODEL_ROUTE_CYCLE | 路线有环 |
| RESOURCE_BUSY | 资源忙 |
| RESOURCE_DOWN | 设备故障 |
| RESOURCE_SETUP | 换型中 |
| RESOURCE_CALENDAR | 日历不可用 |
| MATERIAL_SHORTAGE | 缺料 |
| BUFFER_FULL | 缓冲满 |
| ADAPTER_WRITE_FORBIDDEN | 禁止直接写 DES |
| CALIBRATION_OUT_OF_SCOPE | 超出校准适用范围 |
| ASSET_CHECKSUM_MISMATCH | 资产校验失败 |
| ASSET_FALLBACK | 资产回退 |
| EVENT_LOG_LIMIT | 日志达到上限 |

## 10. 版本兼容

| 变更 | 版本策略 |
|---|---|
| 新增可选字段 | 次版本 |
| 新增枚举值 | 次版本，消费者须容忍未知 |
| 删除字段 | 主版本 |
| 改变单位或坐标 | 主版本 |
| 改变事件语义 | 主版本 |
| 改变 ID 格式 | 主版本 |

## 11. 验收清单

- [ ] 所有 schema 有 JSON Schema 或等价校验器。
- [ ] ID 唯一且稳定。
- [ ] 单位和坐标系完整。
- [ ] 版本兼容策略明确。
- [ ] 错误码完整。
- [ ] 冻结版本可复现。
- [ ] 消费者对未知字段 tolerant。
- [ ] 运行时不允许静默改变 schema。

## 12. 版本记录

| 版本 | 日期 | 修改内容 |
|---|---|---|
| v1.0 | 2026-12-04 | 首版 |
