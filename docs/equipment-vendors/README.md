# 玻璃深加工设备厂商与规格数据集

## 1. 目的与边界

这份资料用于给数字孪生、产能模型、设备选型和工艺节拍提供**可追溯的外部参照**，避免用“经验值”虚构设备参数。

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
| `max_length_mm` / `max_width_mm` | 长边 / 短边，毫米；不把“宽×高”顺序混用 |
| `min_length_mm` / `min_width_mm` | 最小装载尺寸，毫米 |
| `thickness_min_mm` / `thickness_max_mm` | 可加工玻璃厚度，毫米；夹胶/中空另在备注写总厚度 |
| `capacity_value` / `capacity_unit` | 产能原值与原单位；炉/小时、秒/周期、片/小时不互换 |
| `installed_power_kva` / `installed_power_kw` | 装机容量，kVA 与 kW 不互换 |
| `line_speed_m_min` | 线速度/切割速度，米/分钟 |
| `line_length_m` | 产线总长，米 |
| `accuracy_mm` | 切割/定位精度，毫米 |
| `source_type` | 厂商官网、厂商样本 PDF、厂商官网新闻、行业媒体、B2B/经销商、二手设备商 |
| `confidence` | `high` 官方现行资料；`medium` 官方新闻/经销商页；`low` 二手设备页/非现行样本 |

**未知一律留空，不填推测值。** CSV 中的空单元格就是“公开资料没有给出”，不是 0。

## 3. 厂商总览

共 15 家，覆盖切割、磨边、钢化、中空、夹胶、四边磨、仓储物流。

| ID | 厂商 | 国家 | 主要品类 | 官网 |
|---|---|---|---|---|
| V-LANDGLASS | 洛阳兰迪 | 中国 | 钢化炉、智能工厂 | https://www.landglass.cn/ |
| V-NORTHGLASS | 洛阳北玻 | 中国 | 钢化炉、切割、仓储、镀膜 | https://www.northglass.com/ |
| V-GLASTON | 格拉司通 | 芬兰 | 钢化炉、磨边、中空、夹胶 | https://glaston.net/ |
| V-LISEC | 李赛克 | 奥地利 | 切割、磨边、中空、夹胶、钢化 | https://www.lisec.com/ |
| V-BOTTERO | 保特罗 | 意大利 | 切割、磨边、中空、夹胶 | https://www.bottero.com/ |
| V-FOREL | 福瑞 | 意大利 | 中空、夹胶、磨边 | https://www.forelspa.com/ |
| V-HEGLA | 黑格拉 | 德国 | 切割、仓储、物流 | https://www.hegla.com/ |
| V-BAVELLONI | 巴维罗尼 | 意大利 | 磨边、钻孔、加工中心 | https://bavelloni.com/ |
| V-FUSHAN | 广东富山 | 中国 | 磨边、清洗、钢化、切割 | https://www.fushan.cn/ |
| V-GOLIVE | 广东高力威 | 中国 | 磨边、圆角抛光、四边磨 | http://www.golive.cn/ |
| V-YINRUI | 安徽银锐 | 中国 | 切割、上下片、仓储、智能连线 | http://www.yrglass.com/ |
| V-DECA | 济南德佳 | 中国 | 中空线、切割、磨边、涂胶 | http://www.decaglass.com/ |
| V-WEILI | 山东威利 | 中国 | 中空线、磨边、清洗、钢化 | https://www.weiliwgm.com/ |
| V-SWANK | 洛阳世邦 | 中国 | 钢化炉、磨边、清洗、夹胶 | http://www.lyswank.com/ |
| V-LIAODA | 佛山利奥达 | 中国 | 钢化炉、磨边、清洗、切割 | https://www.ladglassmachine.com/ |

## 4. 设备数据摘要

完整 30 条在 `equipment.csv` / `equipment.json`。下面列关键型号，方便快速对照。

### 4.1 钢化炉

| 型号 | 最大装载（长×宽，mm） | 厚度（mm） | 产能 | 装机容量 | 来源 |
|---|---|---|---|---|---|
| 兰迪 金钢Ⅱ A2436 | 3600×2440 | 4–19 | 22–24 炉/h 白玻；15–20 炉/h Low-E | 800 kVA | 兰迪官网 |
| 兰迪 金钢Ⅱ A2450 | 5000×2440 | 4–19 | 同上 | 1000 kVA | 兰迪官网 |
| 兰迪 金钢Ⅱ A3080 | 8000×3000 | 5–19 | 同上 | 2000 kVA | 兰迪官网 |
| 兰迪 LD-A A2436 | 3600×2440 | 4–19 | 15 炉/h 白玻 | 800 kVA | 兰迪官网 |
| 格拉司通 RC350 | 12000×3300 | 未列 | 未列 | 未列 | 格拉司通官网新闻 |
| 格拉司通 RC200 | 3600×2100 | 4–19 | 未列 | 810 kW | 二手设备页，低置信 |

> 兰迪产能口径：5 mm 白玻或 5 mm 三银 Low-E，65% 装载，每小时炉数；实际产量随品种、尺寸、装载变化。不同系列（金钢Ⅱ / LD-A）不能直接混用产能。

### 4.2 中空线

| 型号 | 最大加工尺寸（mm） | 玻璃厚度 | 中空件厚度 | 节拍/线长 | 来源 |
|---|---|---|---|---|---|
| LiSEC Velocity Plus | 官网未列 | 2–19 | 至 60 | 16 s/双中空 900×600；三玻 26 s | LiSEC 官网 |
| LiSEC FitLine 2 25/20 | 2500×2000 | 未列 | 未列 | 51 s/三玻；线长 27 m | 行业媒体引厂商 |
| LiSEC FitLine 5 35/25 | 3500×2500 | 未列 | 未列 | 线长 33 m | 行业媒体引厂商 |
| Forel Essential | 4000×2500 | 3–25 | 12–65 | 线长 35.76 m | Forel 官网 |
| Forel No Limits | 官网未列 | 未列 | 未列 | 线长 64.595 m | Forel 官网 |
| 德佳 LBZ1800PF | 2500×1800 | 3–10 | 40 | 清洗 2–10 m/min；线长 15.3 m | B2B 产品页，中置信 |

### 4.3 切割机 / 夹胶切割

| 型号 | 最大尺寸（mm） | 厚度 | 速度 | 精度 | 来源 |
|---|---|---|---|---|---|
| LiSEC SprintCut | 未列 | 未列 | 310 m/min | ±0.10 mm | LiSEC 官网 |
| Bottero 363 EVO | 未列 | 2–19 | 200 m/min（小车） | ±0.15 mm | Bottero 官网 |
| HEGLA Rapidcut KT 3326 | 3300×2550 | 3–12（可选 19） | 160 m/min | ±0.1 mm | HEGLA 官网 |
| HEGLA Rapidcut KT 4526 | 4500×2550 | 3–12（可选 19） | 160 m/min | ±0.1 mm | HEGLA 官网 |
| HEGLA FORMLINE F 3326 | 3300×2550 | 3–12 | 120 m/min | ±0.25 mm | HEGLA 样本 PDF |
| Bottero 548 LAM | 3800–6100 | 2.2+0.38 PVB 至 8.8+4.56 PVB | 140 m/min | ±0.5 mm | 经销商页，中置信 |
| HEGLA ProLam LSR | 最大切长 4600 | 2×3 至 2×8(10) | 120 m/min | ±0.5 mm | HEGLA 官网 |

### 4.4 磨边 / 四边磨

| 型号 | 加工范围 | 厚度 | 速度/功率 | 来源 |
|---|---|---|---|---|
| 高力威 GSM22 MJ-EB | 最大 9000 mm，最小 180–1000 mm 随档 | 3–25 | 40 m/min；78–132 kW | 高力威官网 |
| 高力威 GDTM 四边磨线 | 20000×4200，最小 1000×350 | 5–40 | 30+15+15 磨头 | 高力威官网 |
| Bavelloni VE 350 11 | 最小高度 50 mm | 3–40 | 0.5–5 m/min；27 kW | 二手设备页，低置信 |
| 富山 FZM9325D | 官网未列 | 未列 | 未列 | 富山官网（仅型号） |

## 5. 来源分级与可信度

本次 30 条设备记录中：

- `high`：23 条，来自厂商官网产品页或厂商样本 PDF。
- `medium`：5 条，来自厂商官网新闻、行业媒体、B2B/经销商页。
- `low`：2 条，来自二手设备商页面。

使用规则：

1. `high` 可直接作为数字孪生的“公开参照值”，但仍要标注型号与选配。
2. `medium` 只能做量级参考，不能写进对外报价或合同。
3. `low` 只能用于“这个量级大概是多少”的 sanity check，不能作为模型标定依据。
4. 任何来源都没有给出的字段，保持空值；在模型里用 `null` / `unknown`，不要用 0 或行业平均值代替。

## 6. 在数字孪生中的使用建议

| 孪生字段 | 可用来源 | 注意事项 |
|---|---|---|
| 设备外形/占地 | `max_length_mm`、`max_width_mm`、`line_length_m` | 只作包络，不含上下片台、围栏、检修空间 |
| 工艺节拍 | `capacity_value` / `capacity_unit` | 炉/小时要换算成单炉周期；秒/周期要区分双中空/三中空 |
| 可加工厚度 | `thickness_min_mm` / `thickness_max_mm` | 夹胶/中空总厚度看备注，不看单片厚度 |
| 能耗 | `installed_power_kva` / `installed_power_kw` | 装机容量不是实际能耗；实际能耗需现场电表 |
| 精度/质量 | `accuracy_mm` | 只反映切割/定位精度，不反映钢化应力、平整度 |
| 数据可信度 | `source_type`、`confidence` | 在模型里保留 provenance，禁止把 low 当 high |

## 7. 公开资料拿不到、必须现场采集的内容

以下内容不要从公开页面“推”：

- 真实班次节拍分布、换型时间、故障间隔（MTBF）、故障修复时间（MTTR）。
- 实际能耗曲线、峰谷功率、压缩空气/水耗。
- 真实良率、返工率、报废原因分布。
- 设备实际占地面积、基础荷载、吊装口、维护通道。
- 厂商选配后的最终参数（同一型号不同配置差别很大）。

这些应通过 MES/PLC 导出、现场计时、电表/流量计、设备铭牌和厂商技术协议获取。

## 8. 文件与复现

| 文件 | 内容 |
|---|---|
| `vendors.csv` | 15 家厂商，含官网、品类、来源、置信度 |
| `equipment.csv` | 30 条设备记录，字段见第 2 节 |
| `equipment.json` | 同上的 JSON 版本，便于程序读取 |
| `build_dataset.py` | 数据集生成脚本；修改厂商/型号后重新生成 |

复现：

```bash
cd docs/equipment-vendors
python build_dataset.py
```

## 9. 主要来源链接

- 兰迪金钢Ⅱ：https://www.landglass.cn/Products/Cyclone/cyclone.html
- 兰迪雷霆：https://www.landglass.cn/Products/thunder/thunder.html
- 兰迪 LD-A：https://www.landglass.so/supply/29.html
- 北玻样本 PDF：https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf
- LiSEC Velocity Plus：https://www.lisec.com/solutions/systems-lines/detail/insulating-glass-line-for-flexible-spacers/velocity-plus
- LiSEC SprintCut：https://www.lisec.com/solutions/individual-machines/detail/flat-glass-cutting/sprintcut
- LiSEC VSL-A：https://www.lisec.com/solutions/individual-machines/detail/flat-glass-cutting/vsl-a
- Forel Essential：https://www.forelspa.com/?p=12459
- Forel 中空线：https://www.forelspa.com/machinery-equipments/insulating-glass-rigid
- Bottero 363 EVO：http://www.bottero.com/taglio/363%20evo/55802
- HEGLA Rapidcut KT：https://www.hegla.com/en/products/cutting-systems-for-float-glass/rapidcut-kt/
- HEGLA FORMLINE F PDF：https://www.hegla.com/fileadmin/hegla/maschinenbau/Float/formline_f/2019-07_Formline_F_gb.pdf
- HEGLA ProLam LSR：http://www.hegla.com/en/products/cutting-systems-lsg/prolam-lsr
- Glaston RC350：https://glaston.net/tvitec-launches-glaston-rc350-with-super-size/
- Bavelloni VE 350：https://bavelloni.com/en?p=5487
- 富山 FZM9325D：https://www.fushan.cn/en/displayproduct.html?id=3808046625494336
- 高力威磨边：http://m.golive.cn/products/mbyjpg.html
- 高力威四边磨：http://www.golive.cn/products/cdbsbs.html
- 银锐官网：http://yrglass.com/index.html
- 德佳 LBZ1800PF：https://m.bmlink.com/decaglass/supply-4230498.html
- 威利官网：https://www.weiliwgm.com/
- 世邦官网：http://www.lyswank.com/
- 利奥达官网：https://www.ladglassmachine.com/
