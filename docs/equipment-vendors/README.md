# 玻璃深加工设备厂商与规格数据集

## 1. 目的与边界

这份资料用于给数字孪生、产能模型、设备选型和工艺节拍提供**可追溯的外部参照**，避免用"经验值"虚构设备参数。

它解决三个问题：

1. 知道某类设备有哪些主流中外厂商，各自强项是什么。
2. 知道具体型号的**官方公开参数**：最大/最小装载尺寸、厚度范围、产能、装机容量、线长、速度、精度。
3. 每个数值都能回到来源链接；来源分级明确，二手设备页和客户资料不冒充厂商现行样本。

它不解决：

- 不替代厂商选型表、合同技术附件和现场验收。
- 不提供价格、交期、MTBF、能耗曲线、真实节拍分布；这些公开资料通常没有，必须向厂商或现场采集。
- 不把不同型号、不同装载率、不同玻璃品种的产能直接横比。

## 2. 数据口径

| 字段 | 口径 |
|---|---|
| `max_length_mm` / `max_width_mm` | 长边 / 短边，毫米；厂商写「宽×长」时已统一换位 |
| `min_length_mm` / `min_width_mm` | 最小装载尺寸，毫米 |
| `thickness_min_mm` / `thickness_max_mm` | 可加工玻璃厚度，毫米；夹胶/中空另在备注写总厚度 |
| `capacity_value` / `capacity_unit` | 产能原值与原单位；炉/小时、秒/周期、片/小时不互换 |
| `installed_power_kva` / `installed_power_kw` | 装机容量；kVA 与 kW 不互换，一条记录只允许一种单位 |
| `line_speed_m_min` | 线速度/切割速度，米/分钟 |
| `line_length_m` | 产线总长，米 |
| `accuracy_mm` | 切割/定位精度，毫米 |
| `design_pressure_mpa` / `operating_pressure_mpa` | 高压釜设计 / 工作压力 |
| `design_temp_c` / `operating_temp_c` | 高压釜设计 / 工作温度 |
| `cycle_time_h` | 高压釜单流程时长，小时 |
| `retrieval_round` | 1 = 首轮登记且本轮未重新打开来源页；2 = 第二轮逐条复核或新增 |
| `source_type` | 厂商官网、厂商样本 PDF、厂商官网新闻、行业媒体、B2B/经销商、二手设备商 |
| `confidence` | `high` 官方现行资料；`medium` 官方新闻/经销商页/已失效页；`low` 二手设备页 |

**未知一律留空，不填推测值。** CSV 中的空单元格就是"公开资料没有给出"，不是 0。

生成脚本 `build_dataset.py` 内置自检：数值字段 ≤0、kVA 与 kW 同填、短边大于长边、下限大于上限、置信度高于来源等级、`vendor_id` 不在厂商表，任一命中即退出码 1，不生成文件。

## 3. 厂商总览

共 18 家，覆盖切割、磨边、钢化、中空、夹胶、四边磨、高压釜、仓储物流。

| ID | 厂商 | 国家 | 主要品类 | 记录数 | 置信分布 |
|---|---|---|---|---|---|
| V-LANDGLASS | 兰迪 LandGlass | 中国 | 钢化炉、智能工厂 | 21 | high 21 |
| V-NORTHGLASS | 北玻 NorthGlass | 中国 | 钢化炉、切割、仓储、镀膜 | 15 | high 15 |
| V-GLASTON | 格拉司通 Glaston | 芬兰 | 钢化炉、磨边、中空、夹胶 | 2 | high 1 / low 1 |
| V-LISEC | 李赛克 LiSEC | 奥地利 | 切割、磨边、中空、夹胶、钢化 | 5 | high 4 / medium 1 |
| V-BOTTERO | 保特罗 Bottero | 意大利 | 切割、磨边、中空、夹胶 | 3 | high 2 / medium 1 |
| V-FOREL | 福瑞 Forel | 意大利 | 中空、夹胶、磨边 | 3 | high 3 |
| V-HEGLA | 黑格拉 HEGLA | 德国 | 切割、仓储、物流 | 6 | high 6 |
| V-BAVELLONI | 巴维罗尼 Bavelloni | 意大利 | 磨边、钻孔、加工中心 | 1 | low 1 |
| V-FUSHAN | 广东富山 Fushan | 中国 | 磨边、清洗、钢化、切割、钻孔 | 1 | high 1（仅型号） |
| V-GOLIVE | 广东高力威 Golive | 中国 | 磨边、圆角抛光、四边磨 | 2 | high 2 |
| V-YINRUI | 安徽银锐 Yinrui | 中国 | 切割、上下片、仓储、智能连线 | 2 | high 2 |
| V-DECA | 济南德佳 Deca | 中国 | 中空线、切割、磨边、涂胶 | 2 | medium 2 |
| V-WEILI | 山东威利 Weili | 中国 | 中空线、磨边、清洗、钢化 | 3 | high 3 |
| V-SWANK | 洛阳世邦 Swank | 中国 | 钢化炉、磨边、清洗、夹胶 | 0 | — |
| V-LIAODA | 佛山利奥达 Liaoda | 中国 | 钢化炉、磨边、清洗、切割、钻孔 | 6 | high 6 |
| V-HHH | HHH Equipment Resources | 美国 | 切割、磨边、钢化、中空 | 1 | high 1 |
| V-YUANTU | 远图 Yuantu | 中国 | 夹胶高压釜 | 3 | medium 3 |
| V-GLASSROBOTS | Glaston（Glassrobots 机型） | 芬兰 | 钢化炉 | 1 | low 1 |

世邦（V-SWANK）只确认了产品系列名，两轮搜索均只命中无厂牌对应的 B2B 泛型号页，故 0 条设备记录。

## 4. 设备数据摘要

完整 77 条在 `equipment.csv` / `equipment.json`。按品类：钢化炉 41、切割机 11、中空线 10、夹胶切割机 3、夹胶高压釜 3、磨边机 3、切割线 1、四边磨线 1、中空封胶机 1、清洗机 1、光伏连续炉 2。

### 4.1 钢化炉

| 型号 | 最大装载（长×宽，mm） | 厚度（mm） | 产能 | 装机容量 | 来源 |
|---|---|---|---|---|---|
| 兰迪 金钢Ⅱ A2436 | 3600×2440 | 4–19 | 22–24 炉/h 白玻；15–20 炉/h Low-E | 800 kVA | 兰迪官网 |
| 兰迪 金钢Ⅱ A2850 | 5000×2800 | 4–19 | 同上 | 1250 kVA | 兰迪官网（第二轮补录） |
| 兰迪 金钢Ⅱ A3080 | 8000×3000 | 5–19 | 同上 | 2000 kVA | 兰迪官网 |
| 兰迪 LD-A A2436 | 3600×2440 | 4–19 | 15 炉/h 白玻 | 800 kVA | 兰迪官网 |
| 兰迪 LD-A A3080 | 8000×3000 | 5–22 | 15 炉/h 白玻 | 2000 kVA | 兰迪官网（第二轮补录） |
| 北玻 B-1P50（标准） | 样本未给 | 样本未给 | 11–13 炉次/h（6 mm 白玻） | 560 kW | 北玻样本 PDF |
| 北玻 BU-1E60（标准） | 样本未给 | 样本未给 | 13–15 炉次/h | 1180 kW | 北玻样本 PDF |
| 北玻 A-1B60（高端） | 样本未给 | 样本未给 | 12–14 炉次/h | 930 kW | 北玻样本 PDF |
| 北玻 AD1E80-GGT（高端） | 样本未给 | 样本未给 | 24–26 炉次/h | 5000 kW | 北玻样本 PDF |
| 北玻 TG-1S60（顶级） | 样本未给 | 样本未给 | 18–20 炉次/h | 2000 kW | 北玻样本 PDF |
| 利奥达 YD-FBH-2420 | 炉宽 2400 | 5–19 | 240 s/炉（6 mm） | 800 kW | 利奥达官网 |
| 格拉司通 RC350 | 12000×3300 | 未列 | 未列 | 未列 | 格拉司通官网新闻 |
| 格拉司通 RC200 | 3600×2100 | 4–19 | 未列 | 810 kW | 二手设备页，低置信 |
| 格拉司通 FC 2448 | 4800×2440 | 4–19 | 未列 | 1551 kW | 二手设备页，低置信 |

> **产能口径不可混用**：兰迪金钢Ⅱ 的 22–24 炉/h 是 5 mm 白玻或 5 mm 三银 Low-E、65% 装载；兰迪 LD-A 的 15 炉/h 是 5 mm 白玻 65% 装载；北玻的炉次/h 是 6 mm 白玻全版单工位、单片 ≤2 ㎡。三者玻璃厚度、装载率、单片面积前提都不同。

> **北玻型号编码**：宽度码 P=1700、Q=2100、B=2440、E=2850、K=3200、S=3300、D=1500、T=3400、A=1250 mm。样本未给「长度×宽度」完整装载尺寸表，所以尺寸字段留空，只登记宽度码。

> **利奥达「最大弧度」不是装载长度**：官网规格表的「最大玻璃」是炉宽方向，「最大弧度」是弯曲弧长方向，两者不在同一装载平面。数据集只填 `max_width`，长度留空。

### 4.2 中空线

| 型号 | 最大加工尺寸（mm） | 玻璃厚度 | 中空件厚度 | 节拍/线长 | 来源 |
|---|---|---|---|---|---|
| LiSEC Velocity Plus | 官网未列 | 2–19 | 至 60 | 16 s/双中空 900×600；三玻 26 s | LiSEC 官网 |
| LiSEC FitLine 2 25/20 | 2500×2000 | 未列 | 未列 | 51 s/三玻；线长 27 m | LiSEC 官网（第二轮升级） |
| LiSEC FitLine 5 35/25 | 3500×2500 | 未列 | 未列 | 线长 33 m | LiSEC 官网（第二轮升级） |
| Forel Essential | 4000×2500 | 3–25 | 12–65 | 线长 35.76 m | Forel 官网 |
| Forel No Limits | 官网未列 | 未列 | 未列 | 线长 64.595 m | Forel 官网 |
| Forel High Tech | 官网未列 | 未列 | 至 100 | 线长 52.415 m | Forel 官网 |
| 威利 LBW2500PD | 板宽 2500 | 3–15 | 15–60 | 清洗 3–10 m/min；传送 45 m/min；37.5 kW | 威利官网 |
| 威利 LBW3300PC | 6000×3300 | 3–19（可选 25） | 12–80 | 传送 45 m/min | 威利官网 |
| 威利 WL2500-32 封胶机 | 3500×2500 | 3–12 | 12–56 | 密封 5–30 m/min；13 kW | 威利官网 |
| 德佳 LBZ1800PF | 2500×1800 | 3–10 | 40 | 清洗 2–10 m/min；线长 15.3 m | B2B 产品页，中置信 |
| 德佳 LBZ2600 | 未列（最小 350×190） | 3–15 | 12–60 | 传送 48 m/min | 行业媒体产品页，中置信 |

> Forel 同一官网两页对 Essential 线长不一致：刚性间隔条总览页写 2.7 m 宽 / 31.64 m 长，专属页写 3.015 m 宽 / 35.76 m 长。数据集取专属页，差异已写入备注。

### 4.3 切割机 / 夹胶切割

| 型号 | 最大尺寸（mm） | 厚度 | 速度 | 精度 | 来源 |
|---|---|---|---|---|---|
| LiSEC SprintCut | 未列 | 未列 | 310 m/min | ±0.10 mm | LiSEC 官网（页已 404，降为 medium） |
| Bottero 363 EVO Regular | 3810×2750 | 2–19（可选 25） | 桥 160 / 小车 200 m/min | ±0.15 mm | Bottero 官网（第二轮修正） |
| Bottero 363 EVO Jumbo | 6100×3355 | 2–19（可选 25） | 桥 160 / 小车 200 m/min | ±0.15 mm | Bottero 官网（第二轮新增） |
| HEGLA Rapidcut KT 3326 | 3300×2550 | 3–12（可选 19） | 160 m/min | ±0.1 mm | HEGLA 官网 |
| HEGLA Rapidcut KT 3828 | 3810×2750 | 3–12（可选 19） | 160 m/min | ±0.1 mm | HEGLA 官网 |
| HEGLA Rapidcut KT 4526 | 4500×2550 | 3–12（可选 19） | 160 m/min | ±0.1 mm | HEGLA 官网 |
| HEGLA FORMLINE F 3326 | 3300×2550 | 3–12 | 120 m/min | ±0.25 mm（1000×1000 mm 玻璃） | HEGLA 样本 PDF |
| HEGLA FORMLINE F 3728 | 3700×2800 | 3–12 | 120 m/min | ±0.25 mm（1000×1000 mm 玻璃） | HEGLA 样本 PDF（第二轮新增） |
| Bottero 548 LAM | 3800–6100 | 2.2+0.38 PVB 至 8.8+4.56 PVB | 140 m/min | ±0.5 mm | 经销商页，中置信 |
| HEGLA ProLam LSR | 最大切长 4600 | 2×3 至 2×8(10) | 120 m/min | ±0.5 mm | HEGLA 官网 |
| 北玻 glas.C 切割线 | 18000×3300（可定制） | 3–19（另页写 3–25） | 180 m/min | ±0.15 mm（2000 mm） | 北玻自动化官网 |
| 银锐 YN 系列 | 18000×3300（12 档） | 3–19 | 180 m/min | ±0.15 mm | 银锐官网 |
| 银锐 切割一体机 | 3700×2800 | 3–12 | 140 m/min | ±0.15 mm | 银锐官网 |
| HHH Glass Cutting Table | 6050×3210（英制换算） | 3–19 | 160 m/min | ±0.15 mm/m | HHH 官网 |

### 4.4 磨边 / 四边磨 / 清洗

| 型号 | 加工范围 | 厚度 | 速度/功率 | 来源 |
|---|---|---|---|---|
| 高力威 GSM22 MJ-EB | 最大 9000 mm，最小 180–1000 mm 随档 | 3–25 | 40 m/min；107 kW | 高力威官网（第二轮修正功率） |
| 高力威 GDTM 四边磨线 | 20000×4200，最小 1000×350 | 5–40 | 30+15+15 磨头 | 高力威官网 |
| Bavelloni VE 350 11 | 最小高度 50 mm | 3–40 | 0.5–5 m/min；27 kW | 二手设备页，低置信 |
| 富山 FZM9325D | 官网未列 | 未列 | 未列 | 富山官网（仅型号） |
| 利奥达 风刀清洗机 | 未列 | 未列 | 12–15 m/min | 利奥达官网 |

### 4.5 夹胶高压釜

| 型号 | 最大玻璃（mm） | 设计 / 工作 | 装机 | 流程时长 | 来源 |
|---|---|---|---|---|---|
| 远图 DN2000×5000 | 1600×5000 | 1.5 MPa / 1.25 MPa；150 / 135 ℃ | 55 kW | 3–5 h | 中玻网产品页，中置信 |
| 远图 DN2650×6000 | 2440×6000 | 同上 | 120 kW | 4–5 h | 中玻网产品页，中置信 |
| 远图 DN3500×8000 | 3050×8000 | 同上 | 188 kW | 4–6 h | 中玻网产品页，中置信 |

## 5. 来源分级与可信度

77 条设备记录中：

- `high`：67 条，来自厂商官网产品页、厂商样本 PDF 或厂商官网新闻。
- `medium`：7 条，来自 B2B/经销商页、行业媒体产品页、已失效的厂商官网页。
- `low`：3 条，来自二手设备商页面。

使用规则：

1. `high` 可直接作为数字孪生的"公开参照值"，但仍要标注型号与选配。
2. `medium` 只能做量级参考，不能写进对外报价或合同。
3. `low` 只能用于"这个量级大概是多少"的 sanity check，不能作为模型标定依据。
4. 任何来源都没有给出的字段，保持空值；在模型里用 `null` / `unknown`，不要用 0 或行业平均值代替。

## 6. 第二轮复核与拓展记录（2026-12-04）

本轮逐条回访了首轮全部 30 条记录的来源页，并拓展了新渠道。所有变更都写进了对应记录的 `notes`，没有静默改数。

**复核修正（数值或语义错误）**

| 记录 | 问题 | 修正 |
|---|---|---|
| Bottero 363 EVO | 台面高写 ±40（实为 ±20）；桥速写 140（实为 160）；台面尺寸留空 | 拆为 Regular 3810×2750 / Jumbo 6100×3355 两条 |
| 高力威 GSM22 MJ-EB | 把 MP-E 列的 132 kW 与 MJ-EB 列的 40 m/min 混填 | MJ-EB 实为 107 kW / 40 m/min |
| Bottero 548 LAM | 把「臂上最大承载 700 kg」填成整机重量 | 移除 `weight_kg`，语义写入备注 |
| LiSEC SprintCut | 官网页已 404，无法重新核对 | 置信度 high → medium，标注「已失效」 |
| 利奥达 YD-FBH | 首轮无数据；本轮一度把「最大弧度」当装载长度 | 自检抓到短边 > 长边，改为只填炉宽 |

**复核补录（来源页本来就有、首轮漏掉）**

- 兰迪金钢Ⅱ A2850（2800×5000，1250 kVA）。
- 兰迪 LD-A 全系列 14 个型号（首轮只录 A2436）。
- HEGLA FORMLINE F 3728（3700×2800）。
- 北玻 B/A/T 三系列 12 个常用型号 + 光伏连续炉 2 个型号，来自 2024.04 第八版样本 PDF（首轮因无 PDF 工具未抽取）。
- 北玻 glas.C 切割线（18000×3300，180 m/min，±0.15 mm）。

**复核一致（未改数值，只补备注）**

兰迪金钢Ⅱ 6 条、LiSEC Velocity Plus / VSL-A、Forel 3 条、HEGLA Rapidcut KT 3 条与 ProLam LSR、Glaston RC350、德佳 LBZ1800PF / LBZ2600。

**来源升级**

LiSEC FitLine 2 / FitLine 5：同一篇厂商稿在 LiSEC 官网新闻页有载，来源由「行业媒体(引厂商)」升级为「厂商官网」，置信度 medium → high。

**渠道拓展与不可得记录**

| 渠道 | 结果 |
|---|---|
| 北玻钢化样本 PDF（pypdf 解析） | 成功，14 页文本全抽取 |
| HEGLA FORMLINE F 样本 PDF（pypdf 解析） | 成功，2 页 |
| Glaston RC 系列样本 | 落地页需填表（Pardot），放弃 |
| 富山产品页 | 前端脚本渲染，静态 HTML 无规格，仅登记型号 |
| Bavelloni 官网 | 域名已跳转 Biesse 石材业务页，原厂样本不可得 |
| 世邦官网 | 两轮均只命中无厂牌对应的 B2B 泛型号页，0 条 |
| LiSEC SprintCut 官网页 | 404 |
| 德佳 LBZ2600 幕墙网 | 原站 HTTP 500，经搜索快照核对原页文字 |

## 7. 在数字孪生中的使用建议

| 孪生字段 | 可用来源 | 注意事项 |
|---|---|---|
| 设备外形/占地 | `max_length_mm`、`max_width_mm`、`line_length_m` | 只作包络，不含上下片台、围栏、检修空间 |
| 工艺节拍 | `capacity_value` / `capacity_unit` | 炉/小时要换算成单炉周期；秒/周期要区分双中空/三中空；北玻/兰迪/兰迪 LD-A 口径不同 |
| 可加工厚度 | `thickness_min_mm` / `thickness_max_mm` | 夹胶/中空总厚度看备注，不看单片厚度 |
| 能耗 | `installed_power_kva` / `installed_power_kw` | 装机容量不是实际能耗；实际能耗需现场电表 |
| 精度/质量 | `accuracy_mm` | 只反映切割/定位精度，不反映钢化应力、平整度 |
| 数据可信度 | `source_type`、`confidence`、`retrieval_round` | 在模型里保留 provenance，禁止把 low 当 high |

## 8. 公开资料拿不到、必须现场采集的内容

以下内容不要从公开页面"推"：

- 真实班次节拍分布、换型时间、故障间隔（MTBF）、故障修复时间（MTTR）。
- 实际能耗曲线、峰谷功率、压缩空气/水耗。
- 真实良率、返工率、报废原因分布。
- 设备实际占地面积、基础荷载、吊装口、维护通道。
- 厂商选配后的最终参数（同一型号不同配置差别很大）。

这些应通过 MES/PLC 导出、现场计时、电表/流量计、设备铭牌和厂商技术协议获取。

## 9. 文件与复现

| 文件 | 内容 |
|---|---|
| `vendors.csv` | 18 家厂商，含官网、品类、来源、置信度 |
| `equipment.csv` | 77 条设备记录，字段见第 2 节 |
| `equipment.json` | 同上的 JSON 版本（schemaVersion 2），便于程序读取 |
| `build_dataset.py` | 数据集生成脚本 + 自检；修改厂商/型号后重新生成 |

复现：

```bash
cd docs/equipment-vendors
python build_dataset.py
```

脚本退出码 0 才会写文件；自检失败时逐条打印原因并以退出码 1 结束。控制台会输出厂商数、设备数、置信度分布、轮次分布、品类分布和「缺最大尺寸」清单，README 中的统计数字以此输出为准。

## 10. 主要来源链接

- 兰迪金钢Ⅱ：https://www.landglass.cn/Products/Cyclone/cyclone.html
- 兰迪 LD-A（14 型号表）：https://www.landglass.so/supply/29.html
- 北玻钢化样本 PDF（2024.04 第八版）：https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf
- 北玻 glas.C 切割线：https://automation.northglass.global/individual-machines/cutting-line.html
- LiSEC Velocity Plus：https://www.lisec.com/solutions/systems-lines/detail/insulating-glass-line-for-flexible-spacers/velocity-plus
- LiSEC FitLine（官网新闻）：https://www.lisec.com/news/news/detail/lisec-fitlines-new-generation-for-economical-manufacturing-of-insulating-glass
- LiSEC VSL-A：https://www.lisec.com/solutions/individual-machines/detail/flat-glass-cutting/vsl-a
- Forel Essential：https://www.forelspa.com/?p=12459
- Forel 中空线：https://www.forelspa.com/machinery-equipments/insulating-glass-rigid
- Bottero 363 EVO：https://www.bottero.com/taglio/363%20evo/55802
- Bottero 548 LAM：https://www.iglass.gr/en?p=29151
- HEGLA Rapidcut KT：https://www.hegla.com/en/products/cutting-systems-for-float-glass/rapidcut-kt/
- HEGLA FORMLINE F PDF：https://www.hegla.com/fileadmin/hegla/maschinenbau/Float/formline_f/2019-07_Formline_F_gb.pdf
- HEGLA ProLam LSR：http://www.hegla.com/en/products/cutting-systems-lsg/prolam-lsr
- Glaston RC 系列：https://glaston.net/machine/rc-series/
- Glaston RC350 新闻：https://glaston.net/tvitec-launches-glaston-rc350-with-super-size/
- Glaston FC 二手铭牌：https://www.ucymachines.com/listings/8431215-used-2019-glaston-fc-series
- 高力威磨边：http://m.golive.cn/products/mbyjpg.html
- 高力威四边磨：http://www.golive.cn/products/cdbsbs.html
- 银锐 YN 切割：http://www.yrglass.com/cpshow-64.html
- 银锐切割一体机：http://www.yrglass.com/cpshow-66.html
- 威利 LBW PD 系列：http://www.weiliwgm.com/product-44.html
- 威利 LBW PC 系列：https://www.weiliglassmachine.com/automatic-gas-filling-production-line/63689601.html
- 威利封胶机：https://www.weiliglassmachine.com/double-glazing-and-triple-glazing-sealing-robot/58325017.html
- 利奥达 YD-FBH：https://www.ladglassmachine.com/products_details/44.html
- 利奥达清洗机：https://www.ladglassmachine.com/products_details/60.html
- HHH 切割台：https://hhhglassequipment.com/product/glass-cutting-table
- 远图高压釜：https://mip.glass.com.cn/supply/supplyinfo-1932461.html
- 富山 FZM9325D：https://www.fushan.cn/displayproduct.html?id=3808256676713792
- 德佳 LBZ1800PF：https://m.bmlink.com/decaglass/supply-4230498.html
- 德佳 LBZ2600：http://bbs.alwindoor.com/mall/cp.asp?id=2739&hyid=1813
