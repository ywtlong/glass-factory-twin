#!/usr/bin/env python3
# 玻璃深加工设备厂商与规格数据集生成器
# 原则：只写来源中明确出现的字段；未知字段留空；不把二手设备/客户资料冒充厂商现行样本。
import csv
import json
import os

OUT = os.path.dirname(os.path.abspath(__file__))
RETRIEVED = "2026-12-04"
RETRIEVED_R2 = "2026-12-04"  # 第二轮：拓展渠道 + 逐条复核

VENDORS = [
    {
        "vendor_id": "V-LANDGLASS",
        "name_cn": "洛阳兰迪玻璃机器股份有限公司",
        "name_en": "LandGlass",
        "country": "中国",
        "categories": "钢化炉;智能工厂",
        "website": "https://www.landglass.cn/",
        "source_url": "https://www.landglass.cn/Products/Cyclone/cyclone.html",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "金钢Ⅱ/雷霆/LD-A 系列；官网给出型号、装载尺寸、厚度、产能、装机容量。第二轮复核：官网表型号顺序为「宽×长」，已统一为长边/短边；补录漏掉的 A2850。",
    },
    {
        "vendor_id": "V-NORTHGLASS",
        "name_cn": "洛阳北方玻璃技术股份有限公司",
        "name_en": "NorthGlass",
        "country": "中国",
        "categories": "钢化炉;切割;仓储;镀膜",
        "website": "https://www.northglass.com/",
        "source_url": "https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf",
        "source_type": "厂商官网/样本 PDF",
        "confidence": "high",
        "notes": "第二轮已用 pypdf 解析 2024.04 第八版样本：B/A/T 三系列常用型号表（额定功率 kW + 产能 炉次/h）、宽度代码表、光伏连续炉表均已抽取；切割线参数来自北玻自动化官网。",
    },
    {
        "vendor_id": "V-GLASTON",
        "name_cn": "格拉司通",
        "name_en": "Glaston",
        "country": "芬兰",
        "categories": "钢化炉;磨边;中空;夹胶",
        "website": "https://glaston.net/",
        "source_url": "https://glaston.net/machine/rc-series/",
        "source_type": "厂商官网/厂商官网新闻",
        "confidence": "high",
        "notes": "RC 系列产品页只有定性描述（样本需填表下载），RC350 12000×3300 来自官网新闻；FC 系列与 RC200 具体参数仅见于二手设备商，降级为 low/medium。",
    },
    {
        "vendor_id": "V-LISEC",
        "name_cn": "李赛克",
        "name_en": "LiSEC",
        "country": "奥地利",
        "categories": "切割;磨边;中空;夹胶;钢化",
        "website": "https://www.lisec.com/",
        "source_url": "https://www.lisec.com/news/news/detail/lisec-fitlines-new-generation-for-economical-manufacturing-of-insulating-glass",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "第二轮复核：FitLine 2/5 的节拍与线长在 LiSEC 官网新闻页有同一篇稿，来源由行业媒体升级为厂商官网。",
    },
    {
        "vendor_id": "V-BOTTERO",
        "name_cn": "保特罗",
        "name_en": "Bottero",
        "country": "意大利",
        "categories": "切割;磨边;中空;夹胶",
        "website": "https://www.bottero.com/",
        "source_url": "https://www.bottero.com/taglio/363%20evo/55802",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "第二轮复核修正 363 EVO：台面高 930±20（原误 ±40）、最大桥速 160（原误 140）、台面分 Regular 3810×2750 / Jumbo 6100×3355、厚度可选至 25 mm。548 LAM 仍为经销商页。",
    },
    {
        "vendor_id": "V-FOREL",
        "name_cn": "福瑞",
        "name_en": "Forel",
        "country": "意大利",
        "categories": "中空;夹胶;磨边",
        "website": "https://www.forelspa.com/",
        "source_url": "https://www.forelspa.com/?p=12459",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "Essential / No Limits / High Tech 中空线；官网给出线长、加工范围、玻璃厚度。第二轮逐字段复核一致。",
    },
    {
        "vendor_id": "V-HEGLA",
        "name_cn": "黑格拉",
        "name_en": "HEGLA",
        "country": "德国",
        "categories": "切割;仓储;物流",
        "website": "https://www.hegla.com/",
        "source_url": "https://www.hegla.com/en/products/cutting-systems-for-float-glass/rapidcut-kt/",
        "source_type": "厂商官网/样本 PDF",
        "confidence": "high",
        "notes": "Rapidcut KT / FORMLINE F / ProLam LSR。第二轮复核：FORMLINE F 样本 PDF 已用 pypdf 解析，精度 ±0.25 mm 的前提是 1000×1000 mm 玻璃，补入备注。",
    },
    {
        "vendor_id": "V-BAVELLONI",
        "name_cn": "巴维罗尼",
        "name_en": "Bavelloni",
        "country": "意大利",
        "categories": "磨边;钻孔;加工中心",
        "website": "https://bavelloni.com/",
        "source_url": "https://bavelloni.com/en?p=5487",
        "source_type": "二手设备商页面",
        "confidence": "low",
        "notes": "第二轮复核发现 bavelloni.com 现已跳转到 Biesse 石材机械业务页，原 Bavelloni 玻璃机械产品页不可达；VE 350 11 参数仅存于二手设备商，维持 low，不得用于标定。",
    },
    {
        "vendor_id": "V-FUSHAN",
        "name_cn": "广东富山科技股份有限公司",
        "name_en": "Fushan",
        "country": "中国",
        "categories": "磨边;清洗;钢化;切割;钻孔",
        "website": "https://www.fushan.cn/",
        "source_url": "https://www.fushan.cn/displayproduct.html?id=3808256676713792",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "官网产品页为前端渲染，curl/WebFetch 均拿不到规格表；仅登记型号 FZM9325D，参数留空。",
    },
    {
        "vendor_id": "V-GOLIVE",
        "name_cn": "广东高力威机械科技有限公司",
        "name_en": "Golive",
        "country": "中国",
        "categories": "磨边;圆角抛光;四边磨",
        "website": "http://www.golive.cn/",
        "source_url": "http://m.golive.cn/products/mbyjpg.html",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "GSM22/24/30 系列双边磨；参数随规格档变化，表中取 9 m 档上限并注明。",
    },
    {
        "vendor_id": "V-YINRUI",
        "name_cn": "安徽银锐智能科技股份有限公司",
        "name_en": "Yinrui",
        "country": "中国",
        "categories": "切割;上下片;仓储;智能连线",
        "website": "http://www.yrglass.com/",
        "source_url": "http://www.yrglass.com/cpshow-64.html",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "第二轮在官网深层页找到 YN 系列完整参数：切割 180 m/min、±0.15 mm、3–19 mm、运输尺寸 2500×2000 至 18000×3300 共 12 档；另有切割一体机 140 m/min、3–12 mm。",
    },
    {
        "vendor_id": "V-DECA",
        "name_cn": "济南德佳玻璃机器有限公司",
        "name_en": "Deca",
        "country": "中国",
        "categories": "中空线;切割;磨边;涂胶",
        "website": "http://www.decaglass.com/",
        "source_url": "https://m.bmlink.com/decaglass/supply-4230498.html",
        "source_type": "B2B/经销商页面",
        "confidence": "medium",
        "notes": "LBZ1800PF/LBZ2600 参数来自建材网/幕墙网产品页，非厂商官网现行样本。第二轮复核：LBZ1800PF 页面发布日期为 2012-11-06，属旧款，使用时须注明年代。",
    },
    {
        "vendor_id": "V-WEILI",
        "name_cn": "山东威利智能科技有限公司",
        "name_en": "Weili",
        "country": "中国",
        "categories": "中空线;磨边;清洗;钢化",
        "website": "https://www.weiliwgm.com/",
        "source_url": "http://www.weiliwgm.com/product-44.html",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "第二轮在官网产品页找到 LBW2000PD/2200PD/2500PD 完整参数（37.5 kW、3–15 mm、中空 15–60 mm、传送 45 m/min）；英文站另有 LBW2000PC~3300PC 氩气填充线参数表。",
    },
    {
        "vendor_id": "V-SWANK",
        "name_cn": "洛阳世邦玻璃技术有限公司",
        "name_en": "Swank",
        "country": "中国",
        "categories": "钢化炉;磨边;清洗;夹胶",
        "website": "http://www.lyswank.com/",
        "source_url": "http://www.lyswank.com/",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "HG-TA/TAQ/TABQ/TACQ 钢化炉与 HGDE 双边磨。第二轮搜索只命中 B2B 泛型号页（无厂牌对应），不足以登记具体参数，继续留空。",
    },
    {
        "vendor_id": "V-LIAODA",
        "name_cn": "佛山市顺德区利奥达机械实业有限公司",
        "name_en": "Liaoda (LAD)",
        "country": "中国",
        "categories": "钢化炉;磨边;清洗;切割;钻孔",
        "website": "https://www.ladglassmachine.com/",
        "source_url": "https://www.ladglassmachine.com/products_details/44.html",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "第二轮在官网产品详情页找到 YD-FBH 平弯钢化炉 5 个型号完整规格（最大宽度/弧度/最小半径/厚度/功率）；清洗机页给出 12–15 m/min。",
    },
    # ---- 第二轮新增厂商 ----
    {
        "vendor_id": "V-HHH",
        "name_cn": "HHH Equipment Resources",
        "name_en": "HHH Equipment Resources",
        "country": "美国",
        "categories": "切割;磨边;钢化;中空",
        "website": "https://hhhglassequipment.com/",
        "source_url": "https://hhhglassequipment.com/product/glass-cutting-table",
        "source_type": "厂商官网",
        "confidence": "high",
        "notes": "第二轮新增。官网切割台页给出最大/最小尺寸、厚度、工作高度、速度、精度（英制为主）。",
    },
    {
        "vendor_id": "V-YUANTU",
        "name_cn": "葫芦岛远图（高压釜厂商，全称未在页面核实）",
        "name_en": "Yuantu",
        "country": "中国",
        "categories": "夹胶高压釜",
        "website": "",
        "source_url": "https://mip.glass.com.cn/supply/supplyinfo-1932461.html",
        "source_type": "行业媒体产品页",
        "confidence": "medium",
        "notes": "第二轮新增。中玻网产品页给出 DN2000~DN3500 七档完整参数（内径、有效长度、最大玻璃、设计/工作压力温度、装机功率、周期）。厂商官网未核实，故 medium。",
    },
    {
        "vendor_id": "V-GLASSROBOTS",
        "name_cn": "格拉司通（含原 Glassrobots 机型）",
        "name_en": "Glaston (Glassrobots heritage)",
        "country": "芬兰",
        "categories": "钢化炉",
        "website": "https://glaston.net/",
        "source_url": "https://www.ucymachines.com/listings/8431215-used-2019-glaston-fc-series",
        "source_type": "二手设备商页面",
        "confidence": "low",
        "notes": "第二轮新增。FC Series 2448 的功率拆分（加热 1017 kW + 电机 534 kW）仅见于二手设备商铭牌转录，官网产品页无参数表；Glaston 官网新闻给出 FC 系列 2800×6000 / 6000×3300 的用户案例尺寸。",
    },
]

# 统一字段：长度=长边，宽度=短边；未知留空。
FIELDS = [
    "equipment_id", "vendor_id", "category", "model",
    "max_length_mm", "max_width_mm", "min_length_mm", "min_width_mm",
    "thickness_min_mm", "thickness_max_mm",
    "capacity_value", "capacity_unit", "installed_power_kva", "installed_power_kw",
    "line_speed_m_min", "line_length_m", "accuracy_mm", "weight_kg",
    "design_pressure_mpa", "operating_pressure_mpa", "design_temp_c", "operating_temp_c",
    "cycle_time_h", "retrieval_round",
    "notes", "source_url", "source_type", "source_date", "confidence",
]

EQUIPMENT = [
    # LandGlass 金钢Ⅱ A 系列：官网表 65% 装载，白玻 5mm 22-24 炉/h，Low-E 5mm 15-20 炉/h
    dict(equipment_id="EQ-LG-A2436", vendor_id="V-LANDGLASS", category="钢化炉", model="金钢Ⅱ A2436",
         max_length_mm=3600, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="22-24", capacity_unit="炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)",
         installed_power_kva=800, notes="官网另有加热时间 28-32 s/mm(白玻)、38-42 s/mm(Low-E)。",
         source_url="https://www.landglass.cn/Products/Cyclone/cyclone.html", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-LG-A2442", vendor_id="V-LANDGLASS", category="钢化炉", model="金钢Ⅱ A2442",
         max_length_mm=4200, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="22-24", capacity_unit="炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)",
         installed_power_kva=1000, source_url="https://www.landglass.cn/Products/Cyclone/cyclone.html", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-LG-A2450", vendor_id="V-LANDGLASS", category="钢化炉", model="金钢Ⅱ A2450",
         max_length_mm=5000, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="22-24", capacity_unit="炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)",
         installed_power_kva=1000, source_url="https://www.landglass.cn/Products/Cyclone/cyclone.html", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-LG-A2460", vendor_id="V-LANDGLASS", category="钢化炉", model="金钢Ⅱ A2460",
         max_length_mm=6000, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="22-24", capacity_unit="炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)",
         installed_power_kva=1250, source_url="https://www.landglass.cn/Products/Cyclone/cyclone.html", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-LG-A2850", vendor_id="V-LANDGLASS", category="钢化炉", model="金钢Ⅱ A2850",
         max_length_mm=5000, max_width_mm=2800, min_length_mm=400, min_width_mm=200,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="22-24", capacity_unit="炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)",
         installed_power_kva=1250,
         notes="第二轮复核补录：官网表有此型号，首轮漏录。官网写 2800X5000（宽×长），此处统一为长边 5000、短边 2800。",
         source_url="https://www.landglass.cn/Products/Cyclone/cyclone.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-A3050", vendor_id="V-LANDGLASS", category="钢化炉", model="金钢Ⅱ A3050",
         max_length_mm=5000, max_width_mm=3000, min_length_mm=500, min_width_mm=300,
         thickness_min_mm=5, thickness_max_mm=19, capacity_value="22-24", capacity_unit="炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)",
         installed_power_kva=1250, source_url="https://www.landglass.cn/Products/Cyclone/cyclone.html", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-LG-A3080", vendor_id="V-LANDGLASS", category="钢化炉", model="金钢Ⅱ A3080",
         max_length_mm=8000, max_width_mm=3000, min_length_mm=500, min_width_mm=300,
         thickness_min_mm=5, thickness_max_mm=19, capacity_value="22-24", capacity_unit="炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)",
         installed_power_kva=2000, source_url="https://www.landglass.cn/Products/Cyclone/cyclone.html", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    # 兰迪 LD-A 系列（辐射加热基础款）：第二轮复核发现官网有 14 型号完整表，首轮仅录 A2436。
    # 官网尺寸写「宽×长」，已统一为长边/短边。
    dict(equipment_id="EQ-LG-LDAA1830", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A1830",
         max_length_mm=3000, max_width_mm=1800, min_length_mm=300, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=500, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA1836", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A1836",
         max_length_mm=3600, max_width_mm=1800, min_length_mm=300, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=630, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA1842", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A1842",
         max_length_mm=4200, max_width_mm=1800, min_length_mm=300, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=630, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA2030", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A2030",
         max_length_mm=3000, max_width_mm=2000, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=500, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA2036", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A2036",
         max_length_mm=3600, max_width_mm=2000, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=630, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA2436", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A2436",
         max_length_mm=3600, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=800, notes="第二轮复核：LD-A 官网表共 14 个型号，首轮只录了此一条。产能 15 炉/h 口径 = 5 mm 白玻 65% 装载（金钢Ⅱ 的 22–24 炉/h 是另一口径），勿混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA2442", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A2442",
         max_length_mm=4200, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=1000, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA2450", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A2450",
         max_length_mm=5000, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=1000, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA2460", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A2460",
         max_length_mm=6000, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=1250, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA2480", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A2480",
         max_length_mm=8000, max_width_mm=2440, min_length_mm=350, min_width_mm=150,
         thickness_min_mm=4, thickness_max_mm=19, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=1600, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA2880", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A2880",
         max_length_mm=8000, max_width_mm=2800, min_length_mm=350, min_width_mm=200,
         thickness_min_mm=4, thickness_max_mm=22, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=1600, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA3050", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A3050",
         max_length_mm=5000, max_width_mm=3000, min_length_mm=350, min_width_mm=300,
         thickness_min_mm=5, thickness_max_mm=22, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=1600, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA3080", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A3080",
         max_length_mm=8000, max_width_mm=3000, min_length_mm=350, min_width_mm=300,
         thickness_min_mm=5, thickness_max_mm=22, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=2000, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LG-LDAA3250", vendor_id="V-LANDGLASS", category="钢化炉", model="LD-A A3250",
         max_length_mm=5000, max_width_mm=3200, min_length_mm=350, min_width_mm=300,
         thickness_min_mm=5, thickness_max_mm=22, capacity_value="15", capacity_unit="炉/小时(白玻5mm,65%装载)",
         installed_power_kva=1600, notes="第二轮补录自兰迪 LD-A 官网 14 型号表。产能口径 = 5 mm 白玻 65% 装载时的炉/小时，与金钢Ⅱ 系列口径不同，不可混用。",
         source_url="https://www.landglass.so/supply/29.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # LiSEC
    dict(equipment_id="EQ-LISEC-VELOCITY-PLUS", vendor_id="V-LISEC", category="中空线", model="Velocity Plus",
         thickness_min_mm=2, thickness_max_mm=19, capacity_value="16", capacity_unit="秒/周期(双中空900×600,热熔胶);三玻26秒",
         notes="第二轮复核逐字段一致：玻璃 2–19 mm、间隔条 6–20 mm、中空件至 60 mm；8 刷清洗、质量扫描、双 VSA、充气板压、热熔封边。官网未给最大板尺寸。",
         source_url="https://www.lisec.com/solutions/systems-lines/detail/insulating-glass-line-for-flexible-spacers/velocity-plus", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LISEC-FITLINE2-2520", vendor_id="V-LISEC", category="中空线", model="FitLine 2 25/20",
         max_length_mm=2500, max_width_mm=2000, capacity_value="51", capacity_unit="秒/周期(三玻)",
         line_length_m=27, notes="FitLine 2 为自动封胶；25/20 表示板长 2.5 m、高 2.0 m。第二轮：同一篇稿在 LiSEC 官网新闻页，来源升级为厂商官网。",
         source_url="https://www.lisec.com/news/news/detail/lisec-fitlines-new-generation-for-economical-manufacturing-of-insulating-glass", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LISEC-FITLINE5-3525", vendor_id="V-LISEC", category="中空线", model="FitLine 5 35/25",
         max_length_mm=3500, max_width_mm=2500, line_length_m=33,
         notes="柔性间隔条自动上框 + 自动热熔封边；官网未给节拍。第二轮：来源升级为厂商官网。",
         source_url="https://www.lisec.com/news/news/detail/lisec-fitlines-new-generation-for-economical-manufacturing-of-insulating-glass", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LISEC-SPRINTCUT", vendor_id="V-LISEC", category="切割机", model="SprintCut",
         line_speed_m_min=310, accuracy_mm=0.1,
         notes="第二轮复核：该 LiSEC 官网页返回 404，无法重新核对 310 m/min / ±0.1 mm；数值保留为首轮转录，置信度由 high 降为 medium，待找到新官网地址再升级。最大加速度约 16 m/s²；线性驱动；官网未给最大切割尺寸与厚度。",
         source_url="https://www.lisec.com/solutions/individual-machines/detail/flat-glass-cutting/sprintcut", source_type="厂商官网(已失效)", source_date=RETRIEVED_R2, confidence="medium"),
    dict(equipment_id="EQ-LISEC-VSLA", vendor_id="V-LISEC", category="夹胶切割机", model="VSL-A",
         notes="第二轮复核一致：夹胶厚度 2.2.1–10.10.12（可选至 12.12.12）；四边修边 20 mm；边料自动处置至 300 mm；双点旋转吸盘自动翻转子板；SIR 红外分段加热；官网未给最大板尺寸。",
         source_url="https://www.lisec.com/solutions/individual-machines/detail/flat-glass-cutting/vsl-a", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # Forel
    dict(equipment_id="EQ-FOREL-ESSENTIAL", vendor_id="V-FOREL", category="中空线", model="Essential Line",
         max_length_mm=4000, max_width_mm=2500, min_length_mm=320, min_width_mm=180,
         thickness_min_mm=3, thickness_max_mm=25, line_length_m=35.76,
         notes="第二轮复核一致：中空件 12–65 mm；最大输送 200 kg/m；线宽 3.015 m、高 3.84 m；台面高 640±20 mm。注意：Forel 刚性间隔条总览页写本线线宽 2.7 m、线长 31.64 m，与专属页（3.015 m / 35.76 m）不一致，此处取专属页。",
         source_url="https://www.forelspa.com/?p=12459", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-FOREL-NOLIMITS", vendor_id="V-FOREL", category="中空线", model="No Limits Line",
         line_length_m=64.595, notes="第二轮复核一致：线宽 6.4 m、高 5.31 m、台面高 640±20 mm；可选三腔；定位超大板/阶梯板/异形；官网未给最大加工尺寸。",
         source_url="https://www.forelspa.com/machinery-equipments/insulating-glass-rigid", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-FOREL-HIGHTECH", vendor_id="V-FOREL", category="中空线", model="High Tech Line",
         line_length_m=52.415, notes="第二轮复核一致：线宽 6.4 m、高 4.81 m、台面高 640±20 mm；可加工至 100 mm 厚；柔性/刚性间隔条；可选三腔。",
         source_url="https://www.forelspa.com/machinery-equipments/insulating-glass-rigid", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # Bottero
    # 第二轮复核修正：官网页实际给出 Regular/Jumbo 两档台面尺寸、台面高 930±20（原误 ±40）、
    # 最大桥速 160 m/min（原误 140）、厚度可选至 25 mm。原单条记录拆为两条，尺寸不再留空。
    dict(equipment_id="EQ-BOT-363EVO", vendor_id="V-BOTTERO", category="切割机", model="363 EVO Regular",
         max_length_mm=3810, max_width_mm=2750, thickness_min_mm=2, thickness_max_mm=19,
         installed_power_kva=24, line_speed_m_min=200, accuracy_mm=0.15,
         notes="第二轮修正：台面外形 4825×3822 mm；最大桥速 160 m/min、小车 200 m/min；台面高 930±20 mm；功率 10.25–24 kVA 随配置；厚度可选至 25 mm。官网原写最大加工 3810×2750。",
         source_url="https://www.bottero.com/taglio/363%20evo/55802", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-BOT-363EVO-JUMBO", vendor_id="V-BOTTERO", category="切割机", model="363 EVO Jumbo",
         max_length_mm=6100, max_width_mm=3355, thickness_min_mm=2, thickness_max_mm=19,
         installed_power_kva=24, line_speed_m_min=200, accuracy_mm=0.15,
         notes="第二轮新增：Jumbo 版台面外形 7125×4427 mm，最大加工 6100×3355 mm；其余同 Regular。",
         source_url="https://www.bottero.com/taglio/363%20evo/55802", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-BOT-548LAM", vendor_id="V-BOTTERO", category="夹胶切割机", model="548 LAM",
         max_length_mm=6100, min_width_mm=150, line_speed_m_min=140, accuracy_mm=0.5,
         notes="第二轮复核修正：官网经销商页「Max weight loadable on arms 700 kg」是臂上承载，不是整机重量，首轮误填 weight_kg，已移除。其余一致：最大切割 3800–6100 mm、最小 150 mm、厚度 2.2.0,38 PVB 至 8.8.4,56 PVB、最大方片 6100 mm、台面高 930±20 mm、Low-E 磨削 140 m/min。",
         source_url="https://www.iglass.gr/en?p=29151", source_type="经销商产品页", source_date=RETRIEVED_R2, confidence="medium"),

    # HEGLA
    dict(equipment_id="EQ-HEGLA-RCKT3326", vendor_id="V-HEGLA", category="切割机", model="Rapidcut KT 3326",
         max_length_mm=3300, max_width_mm=2550, thickness_min_mm=3, thickness_max_mm=12,
         line_speed_m_min=160, accuracy_mm=0.1, notes="厚度可选至 19 mm。",
         source_url="https://www.hegla.com/en/products/cutting-systems-for-float-glass/rapidcut-kt/", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-HEGLA-RCKT3828", vendor_id="V-HEGLA", category="切割机", model="Rapidcut KT 3828",
         max_length_mm=3810, max_width_mm=2750, thickness_min_mm=3, thickness_max_mm=12,
         line_speed_m_min=160, accuracy_mm=0.1, notes="厚度可选至 19 mm。",
         source_url="https://www.hegla.com/en/products/cutting-systems-for-float-glass/rapidcut-kt/", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-HEGLA-RCKT4526", vendor_id="V-HEGLA", category="切割机", model="Rapidcut KT 4526",
         max_length_mm=4500, max_width_mm=2550, thickness_min_mm=3, thickness_max_mm=12,
         line_speed_m_min=160, accuracy_mm=0.1, notes="厚度可选至 19 mm。",
         source_url="https://www.hegla.com/en/products/cutting-systems-for-float-glass/rapidcut-kt/", source_type="厂商官网", source_date=RETRIEVED, confidence="high"),
    dict(equipment_id="EQ-HEGLA-FORMLINE-F3326", vendor_id="V-HEGLA", category="切割机", model="FORMLINE F 3326",
         max_length_mm=3300, max_width_mm=2550, thickness_min_mm=3, thickness_max_mm=12,
         line_speed_m_min=120, accuracy_mm=0.25,
         notes="第二轮用 pypdf 解析样本 PDF：精度 ±0.25 mm 的前提是 1000×1000 mm 玻璃；另有 FORMLINE F 3728（3700×2800 mm）。",
         source_url="https://www.hegla.com/fileadmin/hegla/maschinenbau/Float/formline_f/2019-07_Formline_F_gb.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-HEGLA-FORMLINE-F3728", vendor_id="V-HEGLA", category="切割机", model="FORMLINE F 3728",
         max_length_mm=3700, max_width_mm=2800, thickness_min_mm=3, thickness_max_mm=12,
         line_speed_m_min=120, accuracy_mm=0.25,
         notes="第二轮新增：样本 PDF 列出的第二个尺寸档；精度条件同 F 3326（1000×1000 mm 玻璃）。",
         source_url="https://www.hegla.com/fileadmin/hegla/maschinenbau/Float/formline_f/2019-07_Formline_F_gb.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-HEGLA-PROLAM-LSR", vendor_id="V-HEGLA", category="夹胶切割机", model="ProLam LSR",
         max_length_mm=4600, thickness_min_mm=6, thickness_max_mm=16,
         line_speed_m_min=120, accuracy_mm=0.5,
         notes="第二轮复核一致：最大切割长度 3300/3700/4600 mm 三档；膜厚 0.38–3.8 mm；切割高度 2×3 至 2×8(10) mm；激光二极管加热膜 + 刀具分离。",
         source_url="http://www.hegla.com/en/products/cutting-systems-lsg/prolam-lsr", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # Bavelloni（详细参数来自二手设备商，降级）
    dict(equipment_id="EQ-BAV-VE350-11", vendor_id="V-BAVELLONI", category="磨边机", model="VE 350 11",
         thickness_min_mm=3, thickness_max_mm=40, installed_power_kw=27, line_speed_m_min=5, weight_kg=3350,
         notes="11 磨头；最小加工高度 50 mm；0.5–5 m/min；外形 7810×1700×2300 mm；参数来自二手设备商。第二轮：bavelloni.com 已跳转 Biesse 石材页，原厂样本不可得，维持 low。",
         source_url="https://portal.dvidrio.com/en_GB/shop/product/1313100133-straight-edge-edger-for-glass-bavelloni-1843", source_type="二手设备商页面", source_date=RETRIEVED_R2, confidence="low"),

    # Golive
    dict(equipment_id="EQ-GOLIVE-GSM22-EB", vendor_id="V-GOLIVE", category="磨边机", model="GSM22 MJ-EB",
         max_length_mm=9000, thickness_min_mm=3, thickness_max_mm=25,
         installed_power_kw=107, line_speed_m_min=40,
         notes="第二轮复核修正：官网表按型号分 5 列，MJ-EB 列为 107 kW / 40 m/min；首轮误把 MP-E 列的 132 kW 与 MJ-EB 的 40 m/min 混填。最小加工 180 mm(1 m 以下)~1000 mm(8–9 m)；台面高 920±20(≤3 m)/930±20(≥3.6 m)；平行误差 ≤0.2 mm/m。",
         source_url="http://m.golive.cn/products/mbyjpg.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-GOLIVE-GDTM", vendor_id="V-GOLIVE", category="四边磨线", model="GDTM 超大板四边水晶面磨边线",
         max_length_mm=20000, max_width_mm=4200, min_length_mm=1000, min_width_mm=350,
         thickness_min_mm=5, thickness_max_mm=40,
         notes="第二轮复核一致：常规长度 9000/12000/15000/18000/20000 mm；宽度 3600/4200 mm；最小 350×1000 mm；1 台 30 磨头双边 + 2 台 15 磨头端头；端头磨边机为地轨双直线导轨、磨头组移动而玻璃不动。",
         source_url="http://www.golive.cn/products/cdbsbs.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # Deca（B2B 页面，降级）
    dict(equipment_id="EQ-DECA-LBZ1800PF", vendor_id="V-DECA", category="中空线", model="LBZ1800PF",
         max_length_mm=2500, max_width_mm=1800, min_length_mm=500, min_width_mm=300,
         thickness_min_mm=3, thickness_max_mm=10, installed_power_kw=25,
         notes="第二轮复核与页面逐字段一致：加工 1800×2500、最小 300×500、清洗 3–10 mm、中空件 40 mm、清洗 2–10 m/min、传送 32 m/min、3 对毛刷、25 kW、外形 15300×2500×2845 mm。页面发布于 2012-11-06，属旧款。",
         source_url="https://m.bmlink.com/decaglass/supply-4230498.html", source_type="B2B/经销商页面", source_date=RETRIEVED_R2, confidence="medium"),
    dict(equipment_id="EQ-DECA-LBZ2600", vendor_id="V-DECA", category="中空线", model="LBZ2600",
         min_length_mm=350, min_width_mm=190,
         thickness_min_mm=3, thickness_max_mm=15,
         notes="第二轮复核（原站 HTTP 500，经搜索快照核对原页文字）一致：最小 190×350 mm、单片 3–15 mm、中空件 12–60 mm、传送 48 m/min、承载 1000 kg 且 250 kg/m、工作高度 500±20 mm。页面发布于 2011-09-16，属旧款。",
         source_url="http://bbs.alwindoor.com/mall/cp.asp?id=2739&hyid=1813", source_type="行业媒体产品页", source_date=RETRIEVED_R2, confidence="medium"),

    # Glaston
    dict(equipment_id="EQ-GLASTON-RC350", vendor_id="V-GLASTON", category="钢化炉", model="RC350",
         max_length_mm=12000, max_width_mm=3300,
         notes="第二轮复核一致（官网新闻 2014-05-08）：可钢化至 12000×3300 mm；炉长 60 m；用于双层/钢化/夹胶/印刷玻璃。官网 RC 产品页无参数表，样本需填表下载。",
         source_url="https://glaston.net/tvitec-launches-glaston-rc350-with-super-size/", source_type="厂商官网新闻", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-GLASTON-RC200", vendor_id="V-GLASTON", category="钢化炉", model="RC200",
         max_length_mm=3600, max_width_mm=2100, min_length_mm=250, min_width_mm=100,
         thickness_min_mm=4, thickness_max_mm=19, installed_power_kw=810,
         notes="Vortex Plus 对流；参数来自二手设备商页面，非厂商现行样本。第二轮未找到官方参数页，维持 low。",
         source_url="https://www.werktuigen.com/glaston-rc+200/wt-228-00475", source_type="二手设备商页面", source_date=RETRIEVED_R2, confidence="low"),

    # 富山（仅型号，参数未从官网抽取到）
    dict(equipment_id="EQ-FUSHAN-FZM9325D", vendor_id="V-FUSHAN", category="磨边机", model="FZM9325D",
         notes="第二轮改用 curl 直取中文产品页（displayproduct.html?id=3808256676713792），返回 61 KB 但规格表由前端脚本渲染，静态 HTML 中无 mm/kW 字段；不填推测值。",
         source_url="https://www.fushan.cn/displayproduct.html?id=3808256676713792", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # ======================= 第二轮新增设备 =======================
    # 北玻钢化炉：来源为 2024.04 第八版样本 PDF（已用 pypdf 解析）。
    # 口径：额定功率 kW；产能为 6 mm 白玻全版单工位、单片面积 ≤2 ㎡ 时的炉次/小时。
    # 宽度代码：P=1700 Q=2100 B=2440 E=2850 K=3200 S=3300 D=1500 T=3400 A=1250。
    # 型号中的数字段（如 1B50）表示长度档，样本未给「长度×宽度」的完整装载尺寸表，故尺寸字段留空。
    dict(equipment_id="EQ-NG-B-1P50", vendor_id="V-NORTHGLASS", category="钢化炉", model="B-1P50 (标准系列)",
         installed_power_kw=560, capacity_value="11-13", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增自样本 PDF 第 7-8 页。宽度码 P=1700 mm；中小型；家具卫浴。样本注明参数仅供参考。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-B-1Q60", vendor_id="V-NORTHGLASS", category="钢化炉", model="B-1Q60 (标准系列)",
         installed_power_kw=820, capacity_value="13-15", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 Q=2100 mm；中型；家具卫浴。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-BG-1E50", vendor_id="V-NORTHGLASS", category="钢化炉", model="BG-1E50 (标准系列)",
         installed_power_kw=820, capacity_value="17-19", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 E=2850 mm；中型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-BU-1E60", vendor_id="V-NORTHGLASS", category="钢化炉", model="BU-1E60 (标准系列)",
         installed_power_kw=1180, capacity_value="13-15", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 E=2850 mm；大型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-BD1E80-UUD", vendor_id="V-NORTHGLASS", category="钢化炉", model="BD1E80-UUD (标准系列)",
         installed_power_kw=2940, capacity_value="19-21", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 E=2850 mm；大型；门窗幕墙；双向钢化炉。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-A-1B60", vendor_id="V-NORTHGLASS", category="钢化炉", model="A-1B60 (高端系列)",
         installed_power_kw=930, capacity_value="12-14", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增自样本 PDF 第 17-18 页。宽度码 B=2440 mm；大型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-AU-1E60", vendor_id="V-NORTHGLASS", category="钢化炉", model="AU-1E60 (高端系列)",
         installed_power_kw=1240, capacity_value="13-15", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 E=2850 mm；中型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-AG-1E60", vendor_id="V-NORTHGLASS", category="钢化炉", model="AG-1E60 (高端系列)",
         installed_power_kw=1850, capacity_value="13-15", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 E=2850 mm；大型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-AD1E80-GGT", vendor_id="V-NORTHGLASS", category="钢化炉", model="AD1E80-GGT (高端系列)",
         installed_power_kw=5000, capacity_value="24-26", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 E=2850 mm；超大型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-TG-1B50", vendor_id="V-NORTHGLASS", category="钢化炉", model="TG-1B50 (顶级系列)",
         installed_power_kw=1200, capacity_value="18-20", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增自样本 PDF 第 21-22 页。宽度码 B=2440 mm；中型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-TG-1E70", vendor_id="V-NORTHGLASS", category="钢化炉", model="TG-1E70 (顶级系列)",
         installed_power_kw=2000, capacity_value="18-20", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 E=2850 mm；大型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-TG-1S60", vendor_id="V-NORTHGLASS", category="钢化炉", model="TG-1S60 (顶级系列)",
         installed_power_kw=2000, capacity_value="18-20", capacity_unit="炉次/小时(6mm白玻全版单工位,单片≤2㎡)",
         notes="第二轮新增。宽度码 S=3300 mm；大型；门窗幕墙。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),

    # 北玻光伏连续炉：产能口径为最大尺寸连续生产（㎡/小时），分 2.5 mm 与 3.2 mm 全钢两档。
    dict(equipment_id="EQ-NG-GX1G26-60", vendor_id="V-NORTHGLASS", category="钢化炉(光伏连续)", model="GX1G26-60",
         installed_power_kw=5800, capacity_value="1640;1500", capacity_unit="平方米/小时(最大尺寸连续生产;2.5mm全钢;3.2mm全钢)",
         notes="第二轮新增自样本 PDF 第 15-16 页。光伏专用连续炉；参数仅供参考。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-NG-GX1G26-42", vendor_id="V-NORTHGLASS", category="钢化炉(光伏连续)", model="GX1G26-42",
         installed_power_kw=4300, capacity_value="1100;1000", capacity_unit="平方米/小时(最大尺寸连续生产;2.5mm全钢;3.2mm全钢)",
         notes="第二轮新增。同系列最短档；参数仅供参考。",
         source_url="https://tempering.northglass.com/uploads/files/20250212/7ea78a95246998ea6443a19e2bc3ab90.pdf", source_type="厂商样本 PDF", source_date=RETRIEVED_R2, confidence="high"),

    # 北玻切割线：来源为北玻自动化官网与北玻官网产品页，两页数值一致。
    dict(equipment_id="EQ-NG-CUT-LINE", vendor_id="V-NORTHGLASS", category="切割线", model="glas.C 自动切割线",
         max_length_mm=18000, max_width_mm=3300, min_length_mm=2440, min_width_mm=1830,
         thickness_min_mm=3, thickness_max_mm=19, line_speed_m_min=180, accuracy_mm=0.15,
         notes="第二轮新增。官网：最大玻璃 4200×2800 / 6000×3300 / 18000×3300 mm（可定制），表中取最大档；最小 2100×1830 / 2440×1830，取 2440×1830；直线精度 ±0.15 mm(2000 mm)、对角线 <0.15 mm(2000 mm)。北玻官网产品页另写厚度 3–25 mm、节拍 40–65 s。",
         source_url="https://automation.northglass.global/individual-machines/cutting-line.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # 利奥达 YD-FBH 平弯钢化炉（横弯）：官网产品详情页规格表。
    # 官网「最大玻璃」= 炉宽方向尺寸；「最大弧度」= 弯曲弧长方向，与宽度不是同一装载平面维度。
    # 因此只填 max_width（炉宽），max_length 留空——弧度不是装载长度，不能当长边用。
    dict(equipment_id="EQ-LAD-FBH-2420", vendor_id="V-LIAODA", category="钢化炉", model="YD-FBH-2420",
         max_width_mm=2400, thickness_min_mm=5, thickness_max_mm=19,
         installed_power_kw=800, capacity_value="240", capacity_unit="秒/炉(6mm)",
         notes="第二轮新增。官网表：最大玻璃（炉宽）2400 mm、最大弧度 2000 mm、最小半径 850 mm、产量 240 s/炉（6 mm）。弧度是弯曲方向尺寸，不是装载长度，故长度留空。",
         source_url="https://www.ladglassmachine.com/products_details/44.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LAD-FBH-2415", vendor_id="V-LIAODA", category="钢化炉", model="YD-FBH-2415",
         max_width_mm=2400, thickness_min_mm=5, thickness_max_mm=19,
         installed_power_kw=750, capacity_value="240", capacity_unit="秒/炉(6mm)",
         notes="第二轮新增。最大玻璃 2400 mm、最大弧度 1500 mm、最小半径 650 mm。",
         source_url="https://www.ladglassmachine.com/products_details/44.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LAD-FBH-2015", vendor_id="V-LIAODA", category="钢化炉", model="YD-FBH-2015",
         max_width_mm=2000, thickness_min_mm=5, thickness_max_mm=19,
         installed_power_kw=550, capacity_value="240", capacity_unit="秒/炉(6mm)",
         notes="第二轮新增。最大玻璃 2000 mm、最大弧度 1500 mm、最小半径 650 mm。",
         source_url="https://www.ladglassmachine.com/products_details/44.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LAD-FBH-1512", vendor_id="V-LIAODA", category="钢化炉", model="YD-FBH-1512",
         max_width_mm=1500, thickness_min_mm=5, thickness_max_mm=19,
         installed_power_kw=500, capacity_value="240", capacity_unit="秒/炉(6mm)",
         notes="第二轮新增。最大玻璃 1500 mm、最大弧度 1200 mm、最小半径 550 mm。",
         source_url="https://www.ladglassmachine.com/products_details/44.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LAD-FBH-1208", vendor_id="V-LIAODA", category="钢化炉", model="YD-FBH-1208",
         max_width_mm=1200, thickness_min_mm=4, thickness_max_mm=19,
         installed_power_kw=450, capacity_value="240", capacity_unit="秒/炉(6mm)",
         notes="第二轮新增。最大玻璃 1200 mm、最大弧度 800 mm、最小半径 400 mm。",
         source_url="https://www.ladglassmachine.com/products_details/44.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-LAD-WASH-AIRKNIFE", vendor_id="V-LIAODA", category="清洗机", model="风刀式玻璃清洗机",
         line_speed_m_min=15,
         notes="第二轮新增。官网：三对风刀对流风干无需加热风、三对毛刷，清洗速度 12–15 m/min；表中取上限 15。",
         source_url="https://www.ladglassmachine.com/products_details/60.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # 银锐 YN 切割系列：官网深层产品页（cpshow-64）给出完整参数与 12 档运输尺寸。
    dict(equipment_id="EQ-YR-YN-CUT", vendor_id="V-YINRUI", category="切割机", model="YN 系列切割设备",
         max_length_mm=18000, max_width_mm=3300, thickness_min_mm=3, thickness_max_mm=19,
         line_speed_m_min=180, accuracy_mm=0.15,
         notes="第二轮新增。官网：切割速度 180 m/min、加速度 6–8 m/s²、直线精度 ±0.15 mm、异形 ±0.2 mm、对角线 ±0.35 mm/m²；运输尺寸 2500×2000 至 18000×3300 共 12 档，表中取最大档。",
         source_url="http://www.yrglass.com/cpshow-64.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-YR-CUT-INONE", vendor_id="V-YINRUI", category="切割机", model="多功能切割一体机(上片切割掰片)",
         max_length_mm=3700, max_width_mm=2800, thickness_min_mm=3, thickness_max_mm=12,
         line_speed_m_min=140, accuracy_mm=0.15,
         notes="第二轮新增。官网：切割速度 140 m/min、加速度 4–6 m/s²、异形 ±0.25 mm、对角线 ±0.5 mm/m²；运输尺寸 3700×2800。",
         source_url="http://www.yrglass.com/cpshow-66.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # 威利中空线：官网 product-44（PD 系列）与英文站（PC 氩气填充系列）。
    dict(equipment_id="EQ-WL-LBW2500PD", vendor_id="V-WEILI", category="中空线", model="LBW2500PD",
         thickness_min_mm=3, thickness_max_mm=15, installed_power_kw=37.5, line_speed_m_min=45,
         notes="第二轮新增。官网：清洗厚度 3–15 mm、清洗速度 3–10 m/min、中空件厚度 15–60 mm、传送 45 m/min、380V/50Hz 37.5 kW、6 刷（3 支 Low-E 刷）。型号中 2500 为最大板宽档，官网未给最大板长。",
         source_url="http://www.weiliwgm.com/product-44.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-WL-LBW3300PC", vendor_id="V-WEILI", category="中空线", model="LBW3300PC (立式氩气填充线)",
         max_length_mm=6000, max_width_mm=3300, min_length_mm=400, min_width_mm=300,
         thickness_min_mm=3, thickness_max_mm=19, line_speed_m_min=45,
         notes="第二轮新增。英文站参数表：LBW2000PC~3300PC 五档最大玻璃 2000×3000 / 2500×3500 / 2800×5000 / 3000×6000 / 3300×6000 mm；最小 300×400；厚度 3–19（可选 25）；中空件 12–80 mm；传送 45 m/min。表中取 3300PC 档。",
         source_url="https://www.weiliglassmachine.com/automatic-gas-filling-production-line/63689601.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),
    dict(equipment_id="EQ-WL-WL2500-32-SEALER", vendor_id="V-WEILI", category="中空线(封胶机)", model="WL2500-32 密封机器人线",
         max_length_mm=3500, max_width_mm=2500, min_length_mm=300, min_width_mm=300,
         thickness_min_mm=3, thickness_max_mm=12, installed_power_kw=13, line_speed_m_min=30,
         notes="第二轮新增。官网英文站：最大 2500(L)×3500(W)、最小 300×300、玻璃 3–12 mm、中空件 12–56 mm、密封宽 6–24 mm、密封深 2–15 mm、密封速度 5–30 m/min、传送 0–48 m/min、13 kW、外形 9500×3200×3400 mm。另一 B2B 页面写玻璃 3–19 mm、最小 500×600，与官网不一致，以官网为准。",
         source_url="https://www.weiliglassmachine.com/double-glazing-and-triple-glazing-sealing-robot/58325017.html", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # HHH（美国）切割台：官网规格为英制，换算值四舍五入到 5 mm。
    dict(equipment_id="EQ-HHH-CUT-TABLE", vendor_id="V-HHH", category="切割机", model="Glass Cutting Table",
         max_length_mm=6050, max_width_mm=3210, min_length_mm=300, min_width_mm=250,
         thickness_min_mm=3, thickness_max_mm=19, line_speed_m_min=160, accuracy_mm=0.15,
         notes="第二轮新增。官网原值：最大 126.4×238.2 in、最小 9.8×11.8 in、厚度 3–19 mm、工作高度 35 in、速度 160 m/min、精度 ±0.15 mm/m。毫米值为换算（1 in=25.4 mm）取整：238.2 in=6050 mm、126.4 in=3210 mm。",
         source_url="https://hhhglassequipment.com/product/glass-cutting-table", source_type="厂商官网", source_date=RETRIEVED_R2, confidence="high"),

    # 远图夹胶高压釜：中玻网产品页完整型号表。厂商官网未核实，置信 medium。
    dict(equipment_id="EQ-YT-AC-DN2000", vendor_id="V-YUANTU", category="夹胶高压釜", model="DN2000*5000",
         max_length_mm=5000, max_width_mm=1600, installed_power_kw=55,
         design_pressure_mpa=1.5, operating_pressure_mpa=1.25, design_temp_c=150, operating_temp_c=135, cycle_time_h="3-5",
         notes="第二轮新增。内径 2000 mm、有效长 5000 mm、最大玻璃 1600×5000 mm；装机 55 kW 为 21×2.6 kW 加热管；冷却水池 15 m³；配套空压机 37 kW。",
         source_url="https://mip.glass.com.cn/supply/supplyinfo-1932461.html", source_type="行业媒体产品页", source_date=RETRIEVED_R2, confidence="medium"),
    dict(equipment_id="EQ-YT-AC-DN2650-6000", vendor_id="V-YUANTU", category="夹胶高压釜", model="DN2650*6000",
         max_length_mm=6000, max_width_mm=2440, installed_power_kw=120,
         design_pressure_mpa=1.5, operating_pressure_mpa=1.25, design_temp_c=150, operating_temp_c=135, cycle_time_h="4-5",
         notes="第二轮新增。内径 2650 mm、有效长 6000 mm、最大玻璃 2440×6000 mm；装机 120 kW 为 54×2.2 kW；冷却水池 25 m³；配套空压机 55 kW。",
         source_url="https://mip.glass.com.cn/supply/supplyinfo-1932461.html", source_type="行业媒体产品页", source_date=RETRIEVED_R2, confidence="medium"),
    dict(equipment_id="EQ-YT-AC-DN3500-8000", vendor_id="V-YUANTU", category="夹胶高压釜", model="DN3500*8000",
         max_length_mm=8000, max_width_mm=3050, installed_power_kw=188,
         design_pressure_mpa=1.5, operating_pressure_mpa=1.25, design_temp_c=150, operating_temp_c=135, cycle_time_h="4-6",
         notes="第二轮新增。内径 3500 mm、有效长 8000 mm、最大玻璃 3050×8000 mm；装机 188 kW 为 72×2.6 kW；冷却水池 50 m³；配套空压机 110 kW。",
         source_url="https://mip.glass.com.cn/supply/supplyinfo-1932461.html", source_type="行业媒体产品页", source_date=RETRIEVED_R2, confidence="medium"),

    # Glaston FC 系列：官网产品页无参数表，具体数值仅见于二手设备商铭牌转录，降级 low。
    dict(equipment_id="EQ-GLASTON-FC-2448", vendor_id="V-GLASSROBOTS", category="钢化炉", model="FC Series 2448-380-R",
         max_length_mm=4800, max_width_mm=2440, thickness_min_mm=4, thickness_max_mm=19, installed_power_kw=1551,
         notes="第二轮新增。二手设备商转录铭牌：加热 1017 kW + 电机 534 kW = 1551 kW、400 VAC/50 Hz、最大约 2440×4800 mm、厚度约 4–19 mm。官网新闻另有用户案例 FC 系列 2800×6000 / FC500 6000×3300 mm。仅作量级 sanity check。",
         source_url="https://www.ucymachines.com/listings/8431215-used-2019-glaston-fc-series", source_type="二手设备商页面", source_date=RETRIEVED_R2, confidence="low"),
]

def write_csv(path, rows, fields):
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fields})


# ---------- 自检：违反「不虚构」原则的记录直接让脚本失败 ----------
KNOWN_SOURCE_TYPES = {
    "厂商官网", "厂商样本 PDF", "厂商官网新闻", "厂商官网/样本 PDF", "厂商官网/厂商官网新闻",
    "行业媒体(引厂商)", "行业媒体产品页", "B2B/经销商页面", "经销商产品页", "二手设备商页面",
    "厂商官网(已失效)",
}
KNOWN_CONFIDENCE = {"high", "medium", "low"}
SOURCE_RANK = {"厂商官网": 3, "厂商样本 PDF": 3, "厂商官网新闻": 3, "厂商官网/样本 PDF": 3,
               "厂商官网/厂商官网新闻": 3, "行业媒体(引厂商)": 2, "行业媒体产品页": 2,
               "B2B/经销商页面": 2, "经销商产品页": 2, "二手设备商页面": 1, "厂商官网(已失效)": 2}
CONF_RANK = {"high": 3, "medium": 2, "low": 1}
NUMERIC_FIELDS = ["max_length_mm", "max_width_mm", "min_length_mm", "min_width_mm",
                  "thickness_min_mm", "thickness_max_mm", "installed_power_kva", "installed_power_kw",
                  "line_speed_m_min", "line_length_m", "accuracy_mm", "weight_kg",
                  "design_pressure_mpa", "operating_pressure_mpa", "design_temp_c", "operating_temp_c"]
REQUIRED = ["equipment_id", "vendor_id", "category", "model", "source_url", "source_type", "source_date", "confidence"]


def validate(rows, vendors):
    errors = []
    vendor_ids = {v["vendor_id"] for v in vendors}
    seen_ids = set()
    for r in rows:
        eid = r.get("equipment_id", "")
        for k in REQUIRED:
            if not r.get(k):
                errors.append(f"{eid}: 缺少必填字段 {k}")
        if eid in seen_ids:
            errors.append(f"{eid}: equipment_id 重复")
        seen_ids.add(eid)
        if r.get("vendor_id") not in vendor_ids:
            errors.append(f"{eid}: vendor_id {r.get('vendor_id')} 不在厂商表")
        if r.get("source_type") not in KNOWN_SOURCE_TYPES:
            errors.append(f"{eid}: source_type '{r.get('source_type')}' 不在允许集合")
        if r.get("confidence") not in KNOWN_CONFIDENCE:
            errors.append(f"{eid}: confidence '{r.get('confidence')}' 非法")
        if r.get("source_type") in SOURCE_RANK and r.get("confidence") in CONF_RANK:
            if SOURCE_RANK[r["source_type"]] < CONF_RANK[r["confidence"]]:
                errors.append(f"{eid}: 置信度 {r['confidence']} 高于来源 {r['source_type']} 的等级")
        for k in NUMERIC_FIELDS:
            v = r.get(k)
            if v in ("", None):
                continue
            if isinstance(v, bool) or not isinstance(v, (int, float)):
                errors.append(f"{eid}: {k}={v!r} 不是数值")
            elif v <= 0:
                errors.append(f"{eid}: {k}={v!r} 必须为正数（未知请留空，不要填 0）")
        if r.get("installed_power_kva") not in ("", None) and r.get("installed_power_kw") not in ("", None):
            errors.append(f"{eid}: kVA 与 kW 同时出现")
        # 长边必须 >= 短边；下限必须 <= 上限
        le_pairs = [("max_width_mm", "max_length_mm"), ("min_width_mm", "min_length_mm")]
        for lo, hi in le_pairs:
            vlo, vhi = r.get(lo), r.get(hi)
            if isinstance(vlo, (int, float)) and isinstance(vhi, (int, float)) and vlo > vhi:
                errors.append(f"{eid}: 短边 {lo}={vlo} 大于长边 {hi}={vhi}")
        for lo, hi in [("thickness_min_mm", "thickness_max_mm"),
                       ("operating_pressure_mpa", "design_pressure_mpa"),
                       ("operating_temp_c", "design_temp_c")]:
            vlo, vhi = r.get(lo), r.get(hi)
            if isinstance(vlo, (int, float)) and isinstance(vhi, (int, float)) and vlo > vhi:
                errors.append(f"{eid}: 下限 {lo}={vlo} 大于上限 {hi}={vhi}")
        for a, b in [("max_length_mm", "min_length_mm"), ("max_width_mm", "min_width_mm")]:
            va, vb = r.get(a), r.get(b)
            if isinstance(va, (int, float)) and isinstance(vb, (int, float)) and vb > va:
                errors.append(f"{eid}: 最小 {b}={vb} 大于最大 {a}={va}")
        if not str(r.get("source_url", "")).startswith(("http://", "https://")):
            errors.append(f"{eid}: source_url 不是 http(s) 链接")
    return errors

vendor_fields = ["vendor_id", "name_cn", "name_en", "country", "categories", "website", "source_url", "source_type", "confidence", "notes"]
vids = [v["vendor_id"] for v in VENDORS]
if len(vids) != len(set(vids)):
    raise SystemExit("厂商 vendor_id 重复")

R1_IDS = {
    "EQ-LG-A2436", "EQ-LG-A2442", "EQ-LG-A2450", "EQ-LG-A2460", "EQ-LG-A3050", "EQ-LG-A3080", "EQ-LG-LDA2436",
    "EQ-LISEC-VELOCITY-PLUS", "EQ-LISEC-FITLINE2-2520", "EQ-LISEC-FITLINE5-3525", "EQ-LISEC-SPRINTCUT", "EQ-LISEC-VSLA",
    "EQ-FOREL-ESSENTIAL", "EQ-FOREL-NOLIMITS", "EQ-FOREL-HIGHTECH",
    "EQ-BOT-363EVO", "EQ-BOT-548LAM",
    "EQ-HEGLA-RCKT3326", "EQ-HEGLA-RCKT3828", "EQ-HEGLA-RCKT4526", "EQ-HEGLA-FORMLINE-F3326", "EQ-HEGLA-PROLAM-LSR",
    "EQ-BAV-VE350-11", "EQ-GOLIVE-GSM22-EB", "EQ-GOLIVE-GDTM",
    "EQ-DECA-LBZ1800PF", "EQ-DECA-LBZ2600",
    "EQ-GLASTON-RC350", "EQ-GLASTON-RC200", "EQ-FUSHAN-FZM9325D",
    "EQ-BOT-548LAM", "EQ-DECA-LBZ2600", "EQ-FOREL-HIGHTECH", "EQ-FOREL-NOLIMITS", "EQ-GOLIVE-GDTM",
    "EQ-GOLIVE-GSM22-EB", "EQ-HEGLA-PROLAM-LSR", "EQ-LG-LDA2436", "EQ-LISEC-SPRINTCUT", "EQ-LISEC-VSLA",
}
assert len(R1_IDS) == 30, len(R1_IDS)
# 第二轮逐条重新打开来源页核对过数值的首轮记录
R2_REVISITED = {
    "EQ-LG-A2436", "EQ-LG-A2442", "EQ-LG-A2450", "EQ-LG-A2460", "EQ-LG-A3050", "EQ-LG-A3080",
    "EQ-LISEC-VELOCITY-PLUS", "EQ-LISEC-FITLINE2-2520", "EQ-LISEC-FITLINE5-3525",
    "EQ-FOREL-ESSENTIAL", "EQ-BOT-363EVO", "EQ-HEGLA-RCKT3326", "EQ-HEGLA-RCKT3828", "EQ-HEGLA-RCKT4526",
    "EQ-HEGLA-FORMLINE-F3326", "EQ-BAV-VE350-11", "EQ-DECA-LBZ1800PF",
    "EQ-GLASTON-RC350", "EQ-GLASTON-RC200", "EQ-FUSHAN-FZM9325D",
    "EQ-BOT-548LAM", "EQ-DECA-LBZ2600", "EQ-FOREL-HIGHTECH", "EQ-FOREL-NOLIMITS", "EQ-GOLIVE-GDTM",
    "EQ-GOLIVE-GSM22-EB", "EQ-HEGLA-PROLAM-LSR", "EQ-LG-LDA2436", "EQ-LISEC-SPRINTCUT", "EQ-LISEC-VSLA",
}
assert R2_REVISITED <= R1_IDS, sorted(R2_REVISITED - R1_IDS)
for r in EQUIPMENT:
    r["retrieval_round"] = 1 if (r["equipment_id"] in R1_IDS and r["equipment_id"] not in R2_REVISITED) else 2

errors = validate(EQUIPMENT, VENDORS)
if errors:
    print("数据集自检失败：")
    for e in errors:
        print("  -", e)
    raise SystemExit(1)

write_csv(os.path.join(OUT, "vendors.csv"), VENDORS, vendor_fields)
write_csv(os.path.join(OUT, "equipment.csv"), EQUIPMENT, FIELDS)

with open(os.path.join(OUT, "equipment.json"), "w", encoding="utf-8") as f:
    json.dump({"schemaVersion": 2, "retrievedAt": RETRIEVED, "retrievedAtRound2": RETRIEVED_R2,
               "vendors": VENDORS, "equipment": EQUIPMENT}, f, ensure_ascii=False, indent=2)
    f.write("\n")

# 控制台摘要：按置信度与轮次统计，数字由输出回填 README，不手算
from collections import Counter
conf = Counter(r["confidence"] for r in EQUIPMENT)
rnd = Counter(r["retrieval_round"] for r in EQUIPMENT)
cat = Counter(r["category"] for r in EQUIPMENT)
print(f"vendors={len(VENDORS)} equipment={len(EQUIPMENT)}")
print(f"confidence: high={conf['high']} medium={conf['medium']} low={conf['low']}")
print(f"round: r1={rnd[1]} r2={rnd[2]}")
print("categories:", dict(sorted(cat.items())))
print("with max size:", sum(1 for r in EQUIPMENT if r.get("max_length_mm")))
print("missing max size:", sorted(r["equipment_id"] for r in EQUIPMENT if not r.get("max_length_mm")))
