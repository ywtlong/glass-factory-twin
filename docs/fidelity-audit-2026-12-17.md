# 设备设施拟真度全面核查与改进（2026-12-17 · 30 轮迭代）

> 用户点名：「搜索资料，全面核查所有设备设施与真实世界物品的拟真度，并改进，至少迭代 30 轮」。
> 方法：逐模块对照真实设备形态/工艺资料（专利、厂商样本、行业标准）与 `docs/modeling-provenance.md` 建模溯源台账，找出「形态错误 / 缺真实构件 / 占位件」，按轮次改码 → 新增守卫（独立 oracle + 构造输入变异 + 缺陷留证）→ 全量回归 → 构建 → 提交推送 → 文档回填。
> 编号只为区分轮次，与 2026-12-17 早先「U-19 / DT 系列」轮次无关。

## 一、总览

| 轮次 | 对象 | 改前问题 | 本轮改动 | 依据 | 守卫 |
|---|---|---|---|---|---|
| 1 | 急冷段 `quench-section.js` | 风栅分段之间无连接法兰，段间开口漏风、无拉紧 | 段间分风栅法兰环（含倒角/侧封板导风斜角）+ 拉紧杆 + 螺母（`QUENCH.plenumJoint`） | CN112028464A 风栅分段连接 | `test-quench-flange.mjs` 23/0 |
| 2 | 四边磨 `edging-machine.js` | 压紧辊组无轴承座/调节机构，且辊底悬空 0.19 m | 4 压辊 + 轴承座 + 丝杆 + 手轮 + 侧手轮（`EDGING.press` 扩展）；辊底落到导轨面 | CN204471142U、CN210413905U 压紧辊调节 | `test-edging-press.mjs` 20/0 |
| 3 | 切割机 `cutting-machine.js` | 浮动刀杆「弹簧」是实心圆柱占位，缺导杆/调节/导向 | `makeCoilGeo` 真螺旋压簧 + 导杆 + 滚花螺母 + 直线轴承套 + 导向轮摆臂拉簧（`CUTTING.head.float`） | CN104129913A、CN202201817 | `test-cutter-float.mjs` 24/0 |
| 4 | 掰片台 `break-table.js` | 气浮气孔只有 4×3=12 个，占台面 3%，不构成气浮 | 均布方阵 InstancedMesh **>400 孔**、避让顶杆带（`BREAKTABLE.table.hole*`） | CN203545878U、CN102363562A 气浮掰片台 | `test-break-airholes.mjs` 17/0 |
| 5 | 磨边下片 A 架 `edge-down.js` | 托垫是平直木板且高出玻璃顶 0.45 m 悬空 | 聚氨酯滚棒 3 靠放 + 5 底承 + 轴头 + 底承托梁（`EDGEDOWN.rack.roller`，与 DOWNTABLE `MP-12` 逐键一致） | MP-12 DOWNTABLE A 架滚棒 | `test-edgedown-rack.mjs` 41/0 |
| 6 | 立式除膜机 `edge-defilm.js` | 「除膜带」画成整面大板（占面 83%、沿 Z 凸出 0.12 m），无进给机构 | 立边条带（两侧各 0.12 m，占面 17%）+ 磨轮下轴承座 + 进给滑座/丝杆/手轮（`DEEDGE.wheel.feed`） | 韩江 HJ-LFRM-2008（10~150 mm 可调） | `test-edgedefilm-band.mjs` 29/0 |
| 7 | 真空辊压机 `vacuum-press.js` | 台面吸附孔 5×3=15 个（占 9.7%），真空压合力不足 | 留边 0.12 / 孔距 0.12 均布 **616 孔**方阵 InstancedMesh（占 83.5%，`VACPRESS.platen`） | 真空辊压机多孔吸附台面 | `test-vacpress-holes.mjs` 25/0 |
| 8 | 废料箱 `scrap-bin.js` | 顶部是整块封口板（无法投料），无玻璃堆/压筋/推手 | 真开口 + 口沿外翻边 4 + 碎玻璃堆 IM 26 块 + 侧压筋 8 + 推手 3 + 脚轮支架 8 + 转向盘 2 | 车间碎玻璃料箱实物 | `test-scrapbin-detail.mjs` 41/0 |
| 9 | 冷却塔 `cooling-tower.js` | 风机只有叶片悬空，无驱动/护网；无检修通道/水位控制 | 减速机 + 主轴 + 电机；防护网环 3/栅 6；检修梯 2 梁/9 踏棍 + 护笼 3 圈/5 条 + 支撑臂 2；补水管 + 浮球阀 + 溢流管 | 闭式冷却塔构造 | `test-coolingtower-detail.mjs` 33/0 |
| 10 | 水处理站 `water-plant.js` | 无加药装置；池顶无法跨越检修（堰顶仅 0.98 m 高、无走道）；无液位观察 | 混凝加药 7 件（桶/盖/搅拌电机/计量泵/立管/横管/加药口）；池顶格栅走道 2 道（横条 IM 26/道）+ 护栏立柱 8/横杆 8；三级池液位标尺 + 刻度 5 | 三级沉淀 + 混凝投药工程通例 | `test-waterplant-detail.mjs` 53/0 |
| 11 | 空压站 `air-station.js` | 储气罐无安全阀/压力表/排污（TSG 21 必备）；空压机无控制器/散热/进气过滤/排气管；冷干机无排水器/压力表；过滤器无排水阀/压差表；出气无截止阀；机房无勒脚/门把手/百叶/铭牌 | 储气罐安全阀 3 件 + 压力表 4 件 + 排污阀 4 件 + 铭牌（每罐一整套）；空压机控制器面板/指示灯 2/散热百叶 IM 6/进气过滤器 2/排气立管+支管；机房勒脚/门把/进风百叶 IM 10/铭牌；冷干机电子排水器 + 压力表 4 件 + 散热百叶 IM 5；过滤器排水阀 3 + 压差表 2 件；供气截止阀 4 件（红色手轮）+ 冷干机冷凝风机 + 机房排风扇；全部既有件命名 | TSG 21（安全阀+压力表）；空压站「空压机+储气罐+干燥机+过滤器」四组成 | `test-airstation-detail.mjs` 54/0 |
| 12 | 汇流台 `merge-table.js` | 6 m 整根长辊（无分段）；玻璃浮空 1 cm；护栏悬空 0.175 m 无立柱；无驱动/传感器/铭牌 | 分段短辊 3 段×6 排 = 18 根（段间 0.04 m 缝）+ 中段支腿 8 根 + 护栏立柱 6 + 减速电机/链罩 + 对射光电传感器 + 铭牌；玻璃底落辊顶（y = topY） | 辊道输送机通例（分段辊/驱动/检测） | `test-mergetable-detail.mjs` 37/0 |
| 13 | 真空辊压机 `vacuum-press.js` | 压辊两端无轴承座/端盖，无压紧调节机构；龙门立柱（±1.48/±1.18）在压辊行程（±1.7）内穿模；上加热管底 1.558 低于横梁顶 1.57 干涉 12 mm；温度牌立柱与端盖相碰 | 压辊端轴承座 2 + 端盖 2 + 压紧门架（立柱 4/顶板 2）+ 压紧弹簧 IM 8（4 环×2 端）+ 丝杠 2 + 锁母 2 + 手轮（轮毂 2/轮缘 2/轮辐 6）（`VACPRESS.press`）；立柱外移至 ±1.92/±1.31（净空 x 0.08 / z 0.04）；`heater.tubeGap` 0.16→0.20（净空 30 mm）；温度牌 `indZ = len/2+0.16` | MP-10/MP-11 压紧调节同构；辊端支承 + 龙门净空校核 | `test-vacpress-press.mjs` 73/0 |
| 14 | 下片台机械手 `edge-down.js` | 吸盘架只有 6 只单层橡胶碗 + 1 根无名「装饰软管」（悬在玻璃下方 y −0.58~−0.12，不接任何吸盘/分配管）；无内层支撑杯/吸盘杆/真空分配管/独立气阀/真空压力表 | 双层吸盘内层支撑杯 6 + 吸盘杆 6（穿架）+ 每行沿 X 支分配管 2 + 沿 Z 真空总管 1 + 每行独立气阀 2（红旋钮）+ 真空压力表（表盘/表圈/红针各 1）+ CatmullRom 真空软管 1（总管北端 → 架背面 → 跨北端面外引）；`frameH` 入配置、`EDGEDOWN.manipulator.vac` 段；导出 `manipVacLayout` | MP-11 瑞龙 SY-4028 / 晶菱 JLSP-3624（NBR 双层吸附 + 每个吸盘独立阀门） | `test-edgedown-vacuum.mjs` 108/0 |
| 15 | AGV 充电站 `agv-charger.js` | 机柜立在 (-45,-25) 北道车道正中，与 AGV-02 起点车体 (x -46.2~-43.8, z -25.575~-24.425) 实体互穿、并与照明配电柜 lc-06 重叠；充电台 2.2 m 宽 × 16 cm 高，同时压北道减速带(东缘 -45.825)与西侧参观通道绿带(x -44.65~-43.35)，台高 = AGV 车底 0.16 致车轮整轮陷入；缺基座/柜门/铰链/门把/百叶/急停/铭牌/警示牌/吊环/枪座，充电枪为直盒、缆穿柜悬空、旧插针穿下托 0.045 m | 落位重排：8 mm 齐平充电位板 0.9×1.6 @ 中心 (-45.24,-25)（西让减速带 0.135 m、东让参观通道 0.14 m）；机柜移 (2.3,-2.0) → 世界 (-42.7,-27.0)（基座南 -26.72 在标线带北缘 -26.5 以北 0.185 m、柜基座西 -43.18 在通道东缘 -43.35 以东 0.17 m），与 lc-06 双向分离 1.55/1.65 m；构件补全 33 类 54 Mesh：基座/柜体/背板/柜门/铰链×2/门把/百叶×6/数显屏/急停(底圈+蘑菇头)/铭牌/警示牌+闪电标/吊环×2/三色灯×3/枪座(背板+下托+上钩)/枪头/握把/插针/出线护套/弯垂缆/出线接头/防撞柱×2+反光带 4+柱帽 2/电极条×2/警示边框 8/引导线 2；导出 `chargerLayout` | 叉车式 AGV 接触式充电站（太行佳信/艾吉威）；接触式极片充电位平齐过渡板通例 | `test-agv-charger-detail.mjs` 121/0 |
| 16 | 立式清洗干燥段 `vertical-washing.js` | 底架板仅 0.9 宽（半宽 0.45），塔体立柱 z ±0.55 外悬 0.04 m 落空；仅 2 根立柱（x -2.4/-0.7），纵梁东端悬臂 3.5 m；输送轮无轴/无轴承座；刷辊驱动电机底 1.77 距刷辊顶 1.75 悬空 0.02 m；上缘夹送轮 z 0.1 / r 0.05 / y 2.05 ⇒ 轮底 2.0 距玻璃顶 1.9 空 0.10 m、轮内面距玻璃面 0.075 m（悬空不夹），且旧 `rotation.x=π/2` 与主循环 `rotation.z=θ` 合成 `Ry(−θ)·Rx(π/2)` 绕 Y 翻转不滚动，无叉架/弹簧；喷淋竖管 0~1.2 自地面起、3 喷嘴 0.35/0.60/0.85 只覆盖玻璃下半且无供水管；水泵为 0.24×0.24×0.3 方块、底 0.23 悬空；风刀顶 1.80 与风机箱底 2.73 间空 0.93 m 无风道；导向轮底 0.93 悬空且无支臂/立柱；水箱无液位/排水；电控柜缺柜门/铰链/门把/铭牌且三色灯底 1.76 距柜顶 1.70 悬空 0.06 m；大量构件未命名 | 整文件重构 + 配置新增 `base`/`pump` 段，导出 `vwashLayout(cfg)`：接地底架（边梁 ×2 5.9×0.12×0.14 @ z ±0.55 承接立柱 + 横梁 ×4 跨接 1.24 + 调整地脚 ×12 离地 0.02 供冲洗）；输送轮轴 ×10 + 轴承座 ×20；刷辊上轴承座 ×6（接 1.75→1.83→电机 1.91）；上缘夹送轮 ×12 骑玻璃顶缘（z ±0.018 覆盖半厚 0.006、轮心 1.938 = 顶 1.9 + r 0.05 − 压紧 0.012、底 1.888 实压），几何 `rotateX(π/2)` 固化轴向 Z + 叉架 ×12 + 轮轴 ×12 + TubeGeometry 真螺旋压簧 ×12（3 圈 高 0.03）+ 单悬梁 5.2×0.08×0.12 + 横担 ×2 + 吊杆 ×4；喷淋竖管 ×2 全高 0.35~1.97 + 喷嘴 ×10（5/侧 0.55~1.65 窄口朝玻璃）+ 上横管 + 下引管 + 泵出水横管 + 泵出口立管；水泵（泵座 0.6×0.06×0.4 + 泵体 r0.13 + 联轴器护罩 + 电机底脚 + 电机 r0.10×0.26）；风刀分配箱 1.13×0.10×0.36 + 供风立管 φ0.14×0.83 接风机箱底 2.73；门架立柱补至 4 根（-2.4/-0.7/0.6/2.4）；导向轮支臂 ×4 + 立柱 ×4 落基座板顶；水箱液位管 + 排水阀 + 手轮；柜门 0.02×1.56×0.72 + 铰链 ×2 + 门把 + 铭牌 + 信号灯座（三色灯落座顶）；共 58 类 196 Mesh 全命名 | 玻璃深加工立式清洗干燥段通例（可冲洗底架、上缘夹送轮弹簧压紧、喷淋全高覆盖、风刀分配箱供风、水泵坐泵座） | `test-vwash-detail.mjs` 126/0 |
| 17 | 立式理片笼 `harp-rack.js` | 基座为整块实心板 (W+0.2)×0.12×0.9D（无脚轮/无梁，占满占地）；仅 2 根立柱且均在 z=0（前后各 0.4 m 无支撑）；顶框单梁 z=0；所谓「PVC 斜杆」实为 `BoxGeometry(0.04, H, 0.92D)` 整片隔板把槽从底到顶封死，且 z=0.4D·cos(tilt) 与 z=0 顶梁脱开；滚轮 r 0.04 @ y 0.16 ⇒ 轮顶 0.20，而玻璃底 `glassY − GH/2 = 1.13 − 0.855 = 0.275` 悬空 0.075 m；滚轮无轴无座；脚踏为 0.18×0.06×0.28 方块 @ y 0.10（底 0.07 悬空）无踏板臂/轴/座/制动连杆；全部网格未命名 | 重构：万向脚轮 ×4（轮/叉板 ×2/叉顶板/转盘/轮轴）+ 底架纵梁 ×2/横梁 ×2/滚轮托梁 + 立柱 ×4 + 顶框横梁 ×2/纵梁 ×2 + φ30 斜置分隔杆 ×(cols+1)（底坐托梁、顶贴后横梁）+ 尼龙滚轮 ×cols/轴/支架 ×2 每槽 + 占位玻璃底缘最低角 = 滚轮顶（零间隙）且背面法向 0.025 靠杆 + 槽位编号牌 ×cols + 设备铭牌 + 脚踏锁定全链路（踏板座/踏板轴/踏板臂/踏板/脚轮制动臂 ×2/制动拉索 Tube）；导出 `harpLayout`；24 类 86 Mesh（cols=6）/ 72 Mesh（cols=4）全命名 | R9 Glass Harp Rack 通例（万向脚轮/接地梁系/四立柱顶框/斜置分隔杆/滚轮托架/脚踏制动） | `test-harp-rack-detail.mjs` 100/0 |
| 18 | 氩气充气机 `argon-filler.js` | 实心底盘 1.2×0.12×0.6 贴地(y 0~0.12)，四角「万向轮」为 r 0.05 球体球心 y 0.05 半埋底盘、无叉板/转盘/顶板/轮轴；柜体底 y 0 落地与底盘互穿 0.12 m；操作面板为 0.55×0.907×0.275 厚板、中心 z 0.26 前凸柜面 0.148 m，数显屏与按钮(z 0.275~0.295)全部埋在面板前脸 0.3975 内 0.10 m；三色灯为 r 0.035 球体球心仅高柜顶 0.028(下半 0.007 埋入)、无灯座灯柱；软管为直圆柱 len 1.1 中心 z 0.712(近端 0.162 已插入柜内 0.088)，枪头在软管末端之外 0.44 m 悬空、枪高 0.475~0.631 与注释 0.9 不符；气瓶 r 0.14 心 z −0.275 探出底盘北缘 0.115 m；汇流排 φ0.05×0.5 沿 Z 不接两瓶、伸出台面 0.225 m，减压器底 0.895 距汇流排顶 0.83 悬空 0.065，瓶头阀底 1.18 距瓶顶 1.17 悬空 0.01；无固定架/猪尾管/压力表/供气软管 | 重构：万向脚轮 ×4（轮/叉板 ×2/顶板/转盘/轮轴/制动臂）+ 前轮制动踏板 ×2 + 方管底架（纵梁 ×2/横梁 ×2）+ 台面板 1.2×0.6×0.02；柜体底 0.27 坐台面板：柜门/铰链 ×2/门把/操作面板 12 mm/数显屏/按钮 ×3/急停座+钮/铭牌/右侧百叶 ×6；柜顶灯柱底座+灯杆+三色灯段 ×3+灯帽；分气块+分气接头 ×4 → 弯垂软管 ×4（CatmullRom Tube）→ 枪架（支臂 ×2/枪夹 ×4）/充气枪 ×4（枪体/枪嘴/枪柄/接头）；40L 气瓶 ×2（底座圈/瓶身/肩部/瓶口颈/瓶头阀/手轮）+ 固定架（立柱 ×2/横梁 ×2/抱箍 ×2/侧梁 ×4）+ 猪尾管 ×2 → 汇流排（沿 X 0.84）→ 减压器+压力表+供气软管 → 柜背进气接头；导出 `argonLayout`；55 类 122 Mesh 全命名 | 充气机/移动柜体通例（万向脚轮+方管底架、柜门面板、灯柱、分气块+弯垂软管、40L 气瓶组/汇流排/减压器） | `test-argon-filler-detail.mjs` 137/0 |
| 19 | 操作侧附件 `operator-console.js` | 23 台设备共用模块，全部网格 `.name` 为空、坐标写死；HMI 操作台柜体 0.6×0.8×0.48 直落地无地脚、「踢脚」0.62×0.04×0.5 整箱外凸 0.01；斜面台板绕 X −25° 反向倾斜（法向 (0, 0.9063, −0.4226) 朝上偏后，屏背对 +Z 操作员），台板 AABB 最低 0.820 悬空柜顶 0.80 之上 0.020；触摸屏心距斜面中心面 +0.0121、外面 0.0181 < 半厚 0.025 整块埋入；3 按钮心 −0.0559、背面 −0.0469 距斜板底面 −0.025 悬空 0.0219 且朝下；运行灯为 r 0.026 球体 @ (0.22, 1.13, −0.16)，距斜面上表面 0.2366 / 距柜顶 0.304、无灯座灯柱；无柜门/铰链/门锁/铭牌/HMI 外框/急停；按钮站底板为 0.16×0.03×0.16 薄板插 φ0.064 立柱、无法兰/柱帽；按钮盒 0.15×0.2×0.09 前脸 0.095，急停黄底 (z 0.041~0.049) 与红蘑菇头 (z 0.035~0.065) 整体埋盒内 0.046/0.030 不可见，启停按钮凸出 0.013 无护圈，无铭牌/指示灯 | 重构：HMI 落地操作台 26 Mesh——地脚 ×4（φ0.044×0.02）+ 内缩踢脚板 0.54×0.08×0.42（柜底 0.10）+ 柜体 0.10~0.74 + 柜门 0.42×0.54×0.012（前面 0.252）/铰链 ×2（φ0.018×0.06）/门锁 φ0.032×0.012/铭牌 0.10×0.04×0.003；24° 斜面朝 +Z（头宽 0.44 两侧留台面）：箱体 0.44×0.38×0.10 + 楔形侧封板 ×2（ExtrudeGeometry 三角楔贴柜顶）+ 前/后挡板；HMI 外框 0.30×0.24×0.016 + 触摸屏 0.22×0.16×0.006（自发光、外露）+ 启/停/复位按钮 ×3（φ0.044×0.018）+ 急停黄底 φ0.104×0.008 + 蘑菇头 φ0.072/0.060×0.03（世界 y 0.989 落 0.6~1.7 m）+ 灯柱三件（底座/灯杆/运行指示灯，柜顶左后角，顶 0.99）；立柱式按钮站 12 Mesh——底板 0.18×0.02×0.18 + 法兰 φ0.11×0.012 + 立柱 φ0.052×1.18 + 顶帽 φ0.062×0.018 + 按钮盒 0.16×0.26×0.10（抱柱前伸）+ 铭牌 + 急停黄底 z 0.114/蘑菇头 z 0.133 + 启停按钮 φ0.038×0.016 z 0.118 + 指示灯座/状态指示灯（盒顶，顶 1.244）；急停按压 dz −0.022 唯一圆柱下沉、复位弹回；导出 `consoleLayout`/`stationLayout`；配置 `OPERATORCONSOLE`；38 Mesh 全命名 | 工业 HMI 落地操作台/立柱式就地按钮站通例、GB/T 16754-2021 / ISO 13850（0.6~1.7 m、黄色背景、手动复位）、IEC 60204-1 | `test-operator-console-detail.mjs` 242/0 |

**闸门（第 1~10 轮收口实跑，2026-12-17）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 314 / 失败 0 / 共 314**（第 1~5 轮后 309 → 第 6~10 轮 +5）。
- 构建：`npm run build` → 282 模块，`dist/assets/index-Bi75_uAY.js` **1,587.22 kB**（gzip 485.75 kB）、`three-DRM38N7Q.js` 851.62 kB（gzip 215.42 kB）。
- 提交与推送：`0f225eb` 拟真度审计第 1~10 轮（11 个源码/配置 + 10 个新守卫）；GitHub Pages `Deploy to GitHub Pages`（head `0f225eb`）→ completed / success；线上入口与本地 `dist/index.html` 引用一致（`index-Bi75_uAY.js`）。
- 线上哨兵 `npm run test:live`：首跑 1/4 败（部署后冷缓存，15 s 内入口未加载完，`#boot` 未移除、无 PAGEERROR）→ 重跑 **5 通过 / 0 失败**（标题 / canvas 1440×810 / `__SCENE__` object / 帧异常 0 / PAGEERROR 0）。哨兵生成的 `docs/screenshots/verify-live-live.png` 已删（不入库）。
- 换行符：`quench-section.js` 工作区原为 CRLF（HEAD 为 LF）→ 统一为 LF，diff 由 1350 行收回 70 行（+69/−1）；`edge-down.js` 同前例。

**闸门（第 11~12 轮收口实跑，2026-12-17）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 316 / 失败 0 / 共 316**（第 1~10 轮 314 → 第 11~12 轮 +2）。
- 构建：`npm run build` → `dist/assets/index-3JaqgBU9.js` **1,593.65 kB**（gzip 487.97 kB）、`three-DRM38N7Q.js` 851.62 kB（gzip 215.42 kB）。
- 提交与推送：`a6028c0` 拟真度审计第 11~12 轮（3 个源码/配置 + 2 个新守卫 + 文档）；GitHub Pages `Deploy to GitHub Pages`（run `50023660061`，head `a6028c0`）→ completed / success；线上入口引用 `index-3JaqgBU9.js` 与本地 `dist/index.html` 一致。
- 线上哨兵 `npm run test:live`：**5 通过 / 0 失败**；`docs/screenshots/verify-live-live.png` 已删（不入库）。

**闸门（第 13 轮收口实跑，2026-12-17）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 317 / 失败 0 / 共 317**（第 11~12 轮 316 → 第 13 轮 +1）。
- 构建：`npm run build` → `dist/assets/index-DWNV5oTi.js` **1,596.58 kB**（gzip 489.01 kB）、`three-DRM38N7Q.js` 851.62 kB。
- 提交与推送：`1f4057a` 拟真度审计第 13 轮（2 个源码/配置 + 1 个新守卫）；GitHub Pages `Deploy to GitHub Pages`（run `50025600576`，head `1f4057a`）→ completed / success；线上入口引用 `index-DWNV5oTi.js` 与本地 `dist/index.html` 一致。
- 线上哨兵 `npm run test:live`：**5 通过 / 0 失败**；`docs/screenshots/verify-live-live.png` 已删（不入库）。

**闸门（第 14 轮收口实跑，2026-12-17）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 318 / 失败 0 / 共 318**（第 13 轮 317 → 第 14 轮 +1）。
- 构建：`npm run build` → `dist/assets/index-DBa2rfnk.js` **1,599.90 kB**（gzip 490.10 kB）；`three-DRM38N7Q.js` 851.62 kB。
- 提交与推送：`1b0af98` 拟真度审计第 14 轮（2 个源码/配置 + 1 个新守卫）；GitHub Pages `Deploy to GitHub Pages`（run `50027918988`，head `1b0af98`）→ completed / success；线上入口引用 `index-DBa2rfnk.js` 与本地 `dist/index.html` 一致。
- 线上哨兵 `npm run test:live`：首次部署冷缓存 TimeoutError → 重跑 **5 通过 / 0 失败**；`docs/screenshots/verify-live-live.png` 已删（不入库）。

**闸门（第 15 轮收口实跑，2026-12-18）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 319 / 失败 0 / 共 319**（第 14 轮 318 → 第 15 轮 +1）。
- 构建：`npm run build` → `dist/assets/index-Cq00yfOs.js` **1,607.27 kB**（gzip 492.73 kB）；`three-DRM38N7Q.js` 851.62 kB。
- 提交与推送：`8c29f51` 拟真度审计第 15 轮（2 个源码/配置 + 1 个新守卫）；GitHub Pages `Deploy to GitHub Pages`（run `50190216713`，head `8c29f51`）→ completed / success；线上入口引用 `index-Cq00yfOs.js` 与本地 `dist/index.html` 一致。
- 线上哨兵 `npm run test:live`：**5 通过 / 0 失败**；`docs/screenshots/verify-live-live.png` 已删（不入库）。

**闸门（第 16 轮收口实跑，2026-12-18）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 320 / 失败 0 / 共 320**（第 15 轮 319 → 第 16 轮 +1）。
- 构建：`npm run build` → `dist/assets/index-XuAaJPVm.js` **1,615.57 kB**（gzip 495.88 kB）；`three-DRM38N7Q.js` 851.62 kB。
- 提交与推送：`7daf2ff` 拟真度审计第 16 轮（2 个源码/配置 + 1 个新守卫）；GitHub Pages `Deploy to GitHub Pages`（run `50191818666`，head `7daf2ff`）→ completed / success；线上入口引用 `index-XuAaJPVm.js` 与本地 `dist/index.html` 一致。
- 线上哨兵 `npm run test:live`：**5 通过 / 0 失败**；`docs/screenshots/verify-live-live.png` 已删（不入库）。

**闸门（第 17 轮收口实跑，2026-12-18）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 321 / 失败 0 / 共 321**（第 16 轮 320 → 第 17 轮 +1）。
- 构建：`npm run build` → `dist/assets/index-0O8Wto1W.js` **1,621.20 kB**（gzip 498.10 kB）；`three-DRM38N7Q.js` 851.62 kB。
- 提交与推送：`c23d653` 拟真度审计第 17 轮（2 个源码/配置 + 1 个新守卫）；GitHub Pages `Deploy to GitHub Pages`（run `50193434869`，head `c23d653`）→ completed / success；线上入口引用 `index-0O8Wto1W.js` 与本地 `dist/index.html` 一致。
- 线上哨兵 `npm run test:live`：**5 通过 / 0 失败**；`docs/screenshots/verify-live-live.png` 已删（不入库）。

**闸门（第 18 轮收口实跑，2026-12-18）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 322 / 失败 0 / 共 322**（第 17 轮 321 → 第 18 轮 +1）。
- 构建：`npm run build` → `dist/assets/index-B0iFrvc3.js` **1,631.14 kB**（gzip 502.25 kB）；`three-DRM38N7Q.js` 851.62 kB。
- 提交与推送：`4781191` 拟真度审计第 18 轮（2 个源码/配置 + 1 个新守卫）；GitHub Pages `Deploy to GitHub Pages`（run `50194962036`，head `4781191`）→ completed / success；线上入口引用 `index-B0iFrvc3.js` 与本地 `dist/index.html` 一致。
- 线上哨兵 `npm run test:live`：**5 通过 / 0 失败**；`docs/screenshots/verify-live-live.png` 已删（不入库）。

**闸门（第 19 轮收口实跑，2026-12-18）**
- 全量回归：`bash scripts/run-all-tests.sh` → **通过 323 / 失败 0 / 共 323**（第 18 轮 322 → 第 19 轮 +1）。
- 构建：`npm run build` → `dist/assets/index-BOwXk8C8.js` **1,637.64 kB**（gzip 504.79 kB）；`three-DRM38N7Q.js` 851.62 kB。
- 提交与推送：`f3fab98` 拟真度审计第 19 轮（2 个源码/配置 + 1 个新守卫）；GitHub Pages `Deploy to GitHub Pages`（run `50197572398`，head `f3fab98`）→ completed / success；线上入口引用 `index-BOwXk8C8.js` 与本地 `dist/index.html` 一致。
- 线上哨兵 `npm run test:live`：**5 通过 / 0 失败**；`docs/screenshots/verify-live-live.png` 已删（不入库）。

## 二、逐轮记录

### 第 1 轮 · 急冷段分风栅段间法兰连接（`quench-section.js` / `QUENCH.plenumJoint`）
- 问题：风栅沿 x 分段（`segCount`），相邻段仅几何对拼，无法兰/密封，真实急冷风栅段间用法兰 + 拉紧杆连接（CN112028464A）。
- 改动：`QUENCH.plenumJoint = { flangeT:0.03, flangeW:0.045, flangeOut:0.035, tieRodR:0.016, tieRodX:0.05, nutR:0.026, nutH:0.034, sideT:0.02, sideH:0.05, chamferW:0.085, chamferT:0.018, chamferTilt:0.61 }`；几何在段间接缝处画法兰环、两侧拉紧杆 + 螺母、侧封板导风斜角。
- 守卫：配置逐字段 oracle、法兰厚/外凸、拉紧杆位于法兰外侧不穿风道、构造输入（改 segCount 段数 ⇒ 接缝数变化）。

### 第 2 轮 · 四边磨边机压紧辊组（`edging-machine.js` / `EDGING.press`）
- 问题：压紧辊组辊子没有轴承座与压紧调节，且旧实现辊底悬空 0.19 m（缺陷留证断言钉死）。
- 改动：扩展 `EDGING.press`（len 6.6 / h 0.16 / w 0.34 / rollerR 0.055 / rollerCount 4 / rollerLen 1.16 / rollerCoreR 0.024 / axleOverhang 0.09 / seatW 0.16 / seatH 0.13 / seatD 0.2 / screwR 0.016 / screwH 0.2 / handwheelR 0.075 / handwheelT 0.022 / sideWheelR 0.04 / sideWheelH 0.09 / sideZ 0.54）；每辊两端轴承座 + 丝杠 + 手轮 + 侧手轮。
- 守卫：辊底触轨、轴承座中心 = 辊轴心、手轮在机架外侧、旧悬空值 0.19 m 留证。

### 第 3 轮 · 桥式切割机浮动刀杆（`cutting-machine.js` / `CUTTING.head.float`）
- 问题：浮动刀杆的「压簧」为实心圆柱占位，无导杆、无限位、无导向轮摆臂，形态不成立。
- 改动：`makeCoilGeo` 建真螺旋压簧（coilR 0.009 / coilWire 0.0032 / coilTurns 6 / coilH 0.06）；加导杆（rodR 0.005 / rodH 0.085）、滚花螺母（knurlR 0.013）、直线轴承套（bushingR 0.012 / bushingH 0.022）、导向轮（guideWheelR 0.028）、摆臂（armLen 0.11）、拉簧（springR 0.007 / springTurns 4）。
- 守卫：螺旋线参数 oracle（节距、线径、总高）、弹簧孔位、导向轮与刀轮相对位置、构造输入（改 coilTurns/coilH）。

### 第 4 轮 · 掰片台气浮气孔（`break-table.js` / `BREAKTABLE.table`）
- 问题：气孔 4×3=12 个（占台面面积 3%），不是气浮台。
- 改动：`BREAKTABLE.table` 新 `holeR:0.007, hole:0x1b1f24, holePitchX:0.085, holePitchZ:0.085, holeMargin:0.06, holeBand:0.05`（删 `holeGapX/Z`）；孔以 InstancedMesh 均布，避让顶升横梁/顶杆带（holeBand）。
- 守卫：孔数 >400、占面比、孔全落在留边内、避让带无孔、孔距一致性、构造输入（改台面尺寸 ⇒ 孔数变化）。

### 第 5 轮 · 磨边下片台 A 架聚氨酯滚棒（`edge-down.js` / `EDGEDOWN.rack`）
- 问题：A 架靠放面是一块平板托垫（Box 0.06 厚 @ y=2.12），高出玻璃顶 1.67 m 达 0.45 m，且玻璃竖立靠上去没有滚棒导向。
- 改动：`EDGEDOWN.rack.roller` 由 DOWNTABLE 逐键一致（backN 3 / backR 0.028 / backLen 1.1 / backGap 0.14 / baseN 5 / baseR 0.022 / baseGap 0.26 / color 0xd9a441 / shaft 0x9aa7b3）；`sheet { len 1.2, h 1.5, t 0.015, y 0.95, zOff 0.35, pitch 0.55 }`；导出 `rackRollerLayout`（靠放面滚棒法向贴合倾斜玻璃底面 z=+r·cosθ，底承滚棒顶 = 玻璃下角点），`addRackRollers` 建 `A架聚氨酯滚棒` 组（靠放面 3 + 轴头 6 + 底承 5 + 托梁 1 + 支座 2），`addRack` 删旧 `rackPad`，材质改 `rackRoller/rackShaft`。
- 守卫：与 DOWNTABLE 9 键逐键比对；独立法向 oracle（偏差 5.72e-16）；斜面等距 Δy = backGap·cos(lean) = 0.1353；构造输入 lean=0 / backR=0.05；底承顶 = 角点 y；旧托垫悬空 0.45 m 留证；node 直构件数与布局逐点吻合（偏差 0）。

### 第 6 轮 · 立式除膜机立边除膜带与进给机构（`edge-defilm.js` / `DEEDGE.wheel.feed`）
- 问题：玻璃上的「除膜带」是整面大板 `Box(s.len*0.92, s.h*0.9, s.edgeW)`，占玻璃面 83%，且沿厚度方向凸出 0.12 m；磨轮只有塔架，无进给与轴承支承。
- 改动：导出 `edgeBandSpans`（两侧立边带各宽 `edgeW`，x0/x1 贴外沿），`addGlass` 改为 `BoxGeometry(sp.w, s.h*0.98, s.t+0.004)` 两条命名 `立边除膜带`（占面 17.1%）；`DEEDGE.wheel.feed` 加进给滑座 + 调节丝杆（rotation.x=π/2）+ 手轮（handOut 0.12 ≥ 丝杆半长 0.11）+ 每磨轮下轴承座（seatH = w.y − w.len/2 − baseH = 0.11）。
- 守卫：`edgeW ∈ [0.01, 0.15]`；带外沿 = ±len/2；占宽 17.1% < 30%，旧大板 83% 差 50pp；滑座/丝杆/手轮/下轴承座几何自洽；构造输入 edgeW=0.15；node 直构：立边带 2 / 下轴承座 4 / 滑座 2 / 丝杆 2 / 手轮 2。

### 第 7 轮 · 真空辊压机台面吸附孔方阵（`vacuum-press.js` / `VACPRESS.platen`）
- 问题：台面吸附孔 5×3=15 个（0.4 m 间距），仅覆盖台面 9.7%，与「真空吸附压合」名不符实。
- 改动：`VACPRESS.platen` `holeR 0.008→0.009`，加 `holePitch:0.12, holeMargin:0.12`；导出 `platenHolePositions`（按留边内均分取整：`nx=floor(spanX/pitch)+1`，列距/行距在留边内重均分），`addPlaten` 改 `CircleGeometry(0.009, 8)` + `InstancedMesh` 616 孔（44×14，列距 0.1200 / 行距 0.1277，占面 83.5%）。
- 守卫：孔距档 100~150 mm、留边、`holeR < holePitch/4`；oracle 616>400、全在留边内、对称、最小孔间距 0.1200；旧 9.7% 留证（+74pp）；构造输入 pitch=0.2 ⇒ 234、margin=0 贴台缘；node：IM count=616，矩阵位置与布局逐一一致（y 偏差 9.1e-9）。

### 第 8 轮 · 废料箱开口与碎玻璃堆（`scrap-bin.js`）
- 问题：箱顶是一整块封口板（`lip = Box(s+0.12, 0.08, s+0.12)`），物理上无法投入碎玻璃；箱内空无一物，箱壁是光板，缺推手/压筋/转向盘。
- 改动：整文件重写（引入 `mulberry32` 确定性随机）：新导出 `scrapHeapPieces(s,h,seed,n)`；`口沿外翻边` ×4 替换封口板；`箱体侧板` ×4 + `箱底板` + `危险警示带` + `碎玻璃警示牌` + `侧面压筋` ×8 + `推手立柱` ×2/`推手横杆` ×1 + `碎玻璃堆(InstancedMesh)` 26 块（随机姿态、在内壁留 4 cm）+ `滚轮` ×4/`脚轮支架` ×8/`转向盘` ×2。
- 守卫：碎玻璃块确定性、换 seed 变体、尺寸/投影/高度区间、铺开占比；源码旧封口板缺席；对 `SCRAP_BINS` 3 只逐箱 node 构建：**封口遮挡件检测 = 0**、滚轮触地、外翻边在开口外缘。

### 第 9 轮 · 冷却塔驱动/护网/检修梯/水位控制（`cooling-tower.js`）
- 问题：顶部风机只有叶片与轮毂悬空旋转，没有电机/减速机；无安全防护网（真实冷却塔顶部必设）；塔体无检修通道；集水盘无补水与溢流。
- 改动（③b/③c/③d 三块）：`风机减速机` + `风机主轴` + `风机电机`；防护网环 ×3（r = fanR×[0.42, 0.72, 1.0]）+ 栅 ×6（每 30°）；检修梯（梯梁 ×2 / 踏棍 ×9 / 护笼圈 ×3 / 护笼立条 ×5 / 支撑臂 ×2）离塔壁 0.38 m；`补水管` + `浮球阀` + `溢流管`。
- 守卫：驱动链位置与朝向自洽；护网 3/6、外环 = fanR、不超风筒、过圆心；检修梯 |Δx|=0.44、踏棍等距 (towerH−0.3)/8、护笼圈不穿壁（0.36+0.02 < 0.41）、立条在笼内；浮球在水面附近、溢流管口不高于水面；`update` 零 NaN。

### 第 10 轮 · 水处理站混凝加药 + 池顶走道 + 液位标尺（`water-plant.js`）
- 问题：三级沉淀池只有池体与泵房，无混凝加药装置（玻璃粉废水须投加混凝剂）；溢流堰顶只有 0.98 m 高、两池之间无走道无法检修；清水池无液位观察手段。
- 改动：⑤ 加药装置（`加药桶`/`加药桶盖`/`搅拌电机`/`计量泵`/`加药管立管`/`加药管横管`/`加药口`，桶位 `doseX=x0−0.7, doseZ=−basinL/2−0.85`，横管跨北壁入池、加药口伸入内沿 +0.16）；⑥ 池顶格栅走道 ×2（相邻池壁中点 `wcx`、宽 `gap+0.3`、长 `basinL+0.2`；边框 2 / 格栅横条 InstancedMesh 26 / 护栏立柱 4 / 横杆 4）；⑦ 三级池南壁外立面 `液位标尺`（z = `basinL/2 + t/2 + 0.01`）+ 刻度 5（0.2 m 一档、宽交替 0.14/0.08）。
- 守卫：7 加药件各 1 且落地/坐盖/接立管/跨壁/伸入池内；走道面高于堰顶 0.495 m、横条宽 > 间隙跨过溢流堰、逐实例 z 等距 0.12、护栏 4 柱 4 杆（双层 0.50/0.95）；标尺贴外立面不嵌壁、不与泵相碰、水面上下均有刻度；`update` 叶轮增量 = dt×spin；源码约束；构造输入 basinW/basinL/gap 三组变异。

### 第 11 轮 · 空压站构件补全（`air-station.js`）
- 问题：储气罐只有罐体与旧 stub 管（`CylinderGeometry(0.05,0.05,0.3,8)` @ `0.2+tankH+tankR*0.5+0.15`），不符合 TSG 21「储气罐须设安全阀 + 压力表」；空压机、冷干机、过滤器、机房均为光箱体，无控制器/散热/排水/过滤/压差/截止等真实构件；既有件全部未命名。
- 改动：整文件重写（保留全部旧构件几何并命名）。
  - 储气罐 ×2（`tx=±1.6, midZ=roomD/2+2.0`）：`安全阀阀体`/`安全阀阀帽`/`安全阀排放管`（y = `domeTopY+0.04`，domeTopY = `0.2+tankH+tankR`）；`压力表接管`/`储气罐压力表`/`储气罐压力表盘`（`gy = 0.2+tankH*0.7`，z = `tankFaceZ+0.06` 朝外）；`储气罐铭牌`；`储气罐排污管`/`储气罐排污阀`/`排污阀手柄`（y 0.32~0.41）。旧 stub 已删。
  - 空压机：`空压机控制器面板` + 运行/故障指示灯 ×2（Sphere 0.028）+ `空压机散热百叶(InstancedMesh)` 6 条 + `空压机进气过滤器`/顶盖 + `空压机排气立管`/`排气支管`（接 x=0 干管高 `linkY=0.2+tankH*0.5`）。
  - 机房：`空压机房勒脚`（`roomW+0.08`）+ `检修门把手` + `机房进风百叶(InstancedMesh)` 10 条（两侧壁、外倾 0.5 rad）+ `空压站铭牌`。
  - 冷干机：`冷干机电子排水器` + `冷干机压力表`×2 + 表盘×2 + `冷干机散热百叶(InstancedMesh)` 5 条 + `冷干机冷凝风机`/轮毂。
  - 过滤器：每筒 `过滤器排水阀` ×3；中间滤筒 `过滤器压差表` + 表盘。
  - 出气：`供气截止阀阀体`/`阀杆`/`手轮`（Torus，`redMat`）。
- 守卫：配置契约 + 逐件位置/同轴/贴面 + 罐高/罐径/机房尺寸/滤筒数/间距 4 组变异 + 缺陷留证（旧 stub 高度 2.45 m 处无附件、新安全阀在 `domeTopY+0.04`）+ node 直构 97 meshes、minY 0、无 NaN；旧 `test-air-station` 8/0 与 `test-air-station-t174` 仍过。

### 第 12 轮 · 汇流台分段辊/护栏立柱/驱动/传感器（`merge-table.js` / `MERGE_TABLES[0]`）
- 问题：`rows:6` 的 6 根滚筒按 `width` 整根 6 m 建模（真实辊道 >2.5 m 必分段）；玻璃 `y = topY + 0.02` 浮空 1 cm；护栏只有两道横杆无立柱、悬空 0.175 m；无驱动/检测/铭牌；无中段支腿。
- 改动：`MERGE_TABLES[0]` 加 `segs: 3, segGap: 0.04`；整文件重写。
  - 滚筒：`segLen = (width-(segs-1)*segGap)/segs` = 1.9733；`汇流滚筒` 18 根（6 排 ×3 段，`segXs = [−2.0133, 0, 2.0133]`，`CylinderGeometry(rollerR,rollerR,segLen,12).rotateZ(π/2)`，y = `topY−rollerR`）；`update` 逐根 `rotation.x += dt*spin`。
  - 玻璃：`y = topY + 0.01`（底面 = 辊顶，旧 `+0.02` 浮空已修）。
  - 结构：`汇流台边梁`×2（`width+0.2` @ `beamY = topY−0.16`）；`汇流台支腿`×8（`legXs = ±(width/2+0.05), ±width/4` × 两侧）；`侧护栏`×2 @ `guardY = topY+0.1`；`护栏立柱`×6（x = ±(width/2−0.15), 0；`postH = 0.175`，自 `beamTop=0.82` 到 `0.995`）。
  - 驱动/检测/铭牌：`传动链罩` @ x = `−(width/2+0.07)`、`辊道减速电机` @ `−(width/2+0.22)`；`光电传感器`/`光电反光板` 对射（x=0.9，z=0.725/−0.749，距 1.47）；`汇流台铭牌`（梁面外侧）。
- 守卫：分段几何（段端面齐边 ±3、间隙 0.04、segLen < width/2）；18 根逐网格核对；玻璃落辊顶（旧 0.930 浮空留证）；边梁/支腿 8/护栏/立柱 6（高 0.175）/护栏顶 1.045 > 玻璃顶 0.940；链罩与电机相接；传感器对射同轴；`update` 增量与无 NaN；源码约束（旧整根辊与 `topY+0.02` 写法缺席）；构造输入 width=8/depth=2.0/rows=8/segs=4/segGap=0.05/glassCount=5 → 滚筒 32、段长 1.9625、列位 ±4、玻璃 5、立柱/支腿随 width 外移、链罩 −4.07/电机 −4.22。旧 `test-merge-table` 7/0 仍过。

### 第 13 轮 · 真空辊压机压辊端轴承座与压紧调节机构（`vacuum-press.js` / `VACPRESS.press`）
- 问题：压辊只是悬空圆柱两端无支承；无压紧调节（真实压辊须可调压紧/抬升）；龙门立柱内侧面 x=±1.48、z=±1.18，而横梁半宽 0.07、半长 1.20、压辊行程 ±1.7 ⇒ 横梁在 X 方向穿柱 0.29 m、Z 方向 0.02 m；上加热管底 1.558 低于横梁顶 1.57（干涉 12 mm）；温度牌立柱后端与端盖相碰。
- 改动：
  - 配置：`VACPRESS.rig.postH 2.4 / postX 1.92 / postZ 1.31 / post 0.14`（净空 x 0.08 / z 0.04；外移后与电控柜南缘 −1.55 净空 0.17、与真空泵南缘 −1.75 净空 0.37）；新增 `VACPRESS.press`（blockW 0.22 / blockH 0.26 / blockD 0.10 / coverR 0.045 / coverT 0.015 / slotZ 0.05 / frameH 0.32 / ribW 0.03 / ribD 0.07 / plateW 0.20 / plateT 0.02 / plateD 0.10 / springR 0.032 / springTube 0.008 / springRings 4 / springGap 0.024 / rodR 0.014 / rodH 0.30 / nutR 0.03 / nutH 0.03 / hubR 0.028 / hubH 0.045 / wheelR 0.085 / wheelTube 0.012 / spokes 3）；`heater.tubeGap 0.16 → 0.20`。
  - 代码：导出纯函数 `pressAdjustLayout(p, r)` 派生全部 y/z 布局（梁顶 0.07 / 辊心 −0.20 / 轴承座中心 z = len/2+slotZ = 1.15 / 弹簧 4 环 0.078~0.150 / 门架顶 0.39 / 轮心 0.4625 / 轮顶 0.485 / 端盖 z 1.2075 / 轮缘外 z 1.247）；`addPressAdjust(rig, mats)` 挂 `压辊架(升降+往复)` 组下，每端（sz ∈ ±1）轴承座、端盖、门架立柱 2、顶板、丝杠（穿顶板入轮毂，rodTopY 0.458）、六角锁母、手轮（轮毂 + Torus 轮缘 + 3 轮辐）、弹簧 InstancedMesh（count 8，`makeTranslation(0, springY[i], sz·zB)`）；材质 `press/pressWheel`；温度牌 `indZ = r.len/2 + 0.16`（立柱后端 1.6825 让开端盖前端 1.215）。
  - 全部构件命名（轴承座 / 端盖 / 门架立柱 / 门架顶板 / 压紧调节丝杠 / 锁紧螺母 / 手轮轮毂 / 手轮轮缘 / 手轮轮辐 / 压紧弹簧(InstancedMesh)），压辊架组共 +33 meshes。
- 守卫 `scripts/test-vacpress-press.mjs` **73/0**：配置契约；纯函数 oracle（梁顶/辊心/zB/弹簧 4 环/门架/丝杠穿顶板/轮心/轮缘 z）；龙门净空（净空 0.08∈(0.05,0.15)、0.04∈(0.02,0.10)；缺陷留证旧内侧面 1.48/1.18 侵入 0.29/0.02）；加热管净空（上管底 1.60 > 横梁顶 1.57，净空 30 mm；旧 0.16 → 管底 1.558 干涉 12 mm）；手轮与加热管净空（轮缘内缘 z 1.05 > 管端 1.022，28 mm）；手轮顶 world 1.985 < 顶梁底 2.24；node 直构逐件 + IM 8 实例对位；源码约束；构造输入变异 4 组（`{springRings:6,springGap:0.03,slotZ:0.08}`、`{len:3.0,r:0.15}`、`{springRings:5,spokes:4,len:2.8}`）；旧守卫 `test-vacpress-holes` 25/0、`test-vacuum-press-heater` 42/0、`test-line-anim` 67/0、`test-s3-mechanisms` 32/0、`test-operator-console` 114/0 全过。

### 第 14 轮 · 下片机械手吸盘架真空回路（`edge-down.js` / `EDGEDOWN.manipulator.vac`）
- 问题：吸盘架只有 6 只单层黑橡胶碗，无内层支撑杯/吸盘杆/分配管/气阀/真空表；唯一「真空软管」是无名直圆柱（`CylinderGeometry(0.014,0.014,0.5,6)` @ `(0.18,-0.35,0)` rot.x 0.4），整根悬在玻璃下方（最高点 y=−0.1197 < 玻璃底 −0.1075，最低 −0.5803 几乎触地），且顶端距总管接头 0.530 m，不构成回路。
- 改动：`EDGEDOWN.manipulator` 加 `frameH: 0.05` 与 `vac` 段（innerR 0.03 / innerH 0.03 / innerY −0.07 / stemR 0.012 / manR 0.016 / manGap 0.01 / headerR 0.02 / headerX −0.235 / tail 0.05 / valveR 0.022 / valveH 0.06 / knobR 0.011 / knobH 0.024 / gaugeR 0.045 / gaugeT 0.02 / gaugeX −0.235 / gaugeZ 0.255 / hoseR 0.014 + 配色）；`edge-down.js` 导出 `manipVacLayout(m)` 派生全部布局，新增 `addManipVacuum(flip, mats, m, lay)`（组名 `吸盘架真空回路`，内 23 meshes 全命名）：
  - 内层支撑杯 6（Cyl r 0.03 h 0.03 @ y −0.07，y∈[−0.085,−0.055]，底高于碗口 5 mm、不触玻璃顶 −0.0925）+ 吸盘杆 6（Cyl r 0.012，y∈[−0.02, 0.051] 长 0.071，自杯顶穿架至支分配管轴心）；
  - 支分配管 2（每行沿 X：x∈[−0.235, 0.185] 长 0.42 @ z ±0.135, y 0.051）+ 真空总管 1（沿 Z，长 0.37 @ x −0.235）+ 每行独立气阀 2（Cyl r 0.022 h 0.06 轴沿 X 套支管东端 x=0.155）+ 红旋钮 2（底 = 阀顶 0.073，顶 0.097）；
  - 真空压力表（表盘 Cyl r 0.045 t 0.02 贴架背面 y 0.035 @ (−0.235, 0.255)，表圈 Torus rotation.x=π/2，红针长 0.8·gaugeR 偏转 −0.5 rad y 0.047）；
  - 真空软管 1（CatmullRomCurve3 4 控制点 + TubeGeometry(20, r 0.014, 8)：总管北端 (−0.235, 0.051, −0.185) → 沿架背面 → 跨北端面至 z −0.553；全管顶点最低 y 0.0310 > 架顶 0.025，不侵入玻璃 −y 侧）；
  - 外层橡胶碗仍 6 只（既有名 `真空吸盘(黑橡胶)` 保留）且与外层/内层同源消费 `lay.cupXs/cupY/rowZs/cupH`；旧无名装饰软管代码已删。
  - 避让：总管/表全在 x<0（避开悬臂梁端 x≥0、|z|≤0.09、|y|≤0.11）；支管/阀体 z 内缘 0.113 > 0.09；表盘 z 缘 0.21 > 总管南端 0.185（净空 0.025）。
- 守卫 `scripts/test-edgedown-vacuum.mjs` **108/0**：配置契约；`manipVacLayout` 独立 oracle（含净空/避让/软管控制点）；旧装饰软管缺陷留证（整根低于玻璃底 0.012 m、距接头 0.530 m）；node 直构 10 类构件计数 23 meshes + 逐件位置/几何/朝向 + TubeGeometry 顶点采样；源码接线；构造输入变异（纯函数 3 行×4 列 + 真机 cols=4/knobH=0.04，finally 还原复验）。反向自证 4 变异体全杀（删 `addManipVacuum` 调用 8 红 / manY 符号 12 红 / 阀位 3 红 / 软管下坠 4 红），还原 sha256 一致。旧 `test-edge-down` 62/0、`test-edgedown-rack` 41/0 仍过。

### 第 15 轮 · AGV 充电站落位重排与构件补全（`agv-charger.js` / `AGVCHARGER.detail`）
- 问题：旧站仅是「一块 2.2×1.6×0.16 高台 + 一只 0.9×0.5×1.9 机柜 + 数显屏 + 3 只状态灯」，全部构件挤在落位点 (-45,-25) 上：
  - 机柜立在北道 3 m 车道正中（也是 AGV-02 起点），被车体 x∈[-46.2,-43.8] z∈[-25.575,-24.425] 完全包住；柜顶 1.9 m 又与壁挂 lc-06（y 1.6~2.4，x -45±0.3，z -25±0.1）在 x/z 双向重叠 0.3 m；
  - 高台 x∈[-46.1,-43.9] 西压减速带（pos -46、ry π/2、东缘 -45.825）0.275 m、东压参观通道绿带（x∈[-44.65,-43.35]）0.75 m；
  - 台高 0.16 = `AGV.body.ground` 0.16（驱动轮半径 0.15 的 107%）⇒ 车轮整轮陷入、车底刮台；
  - 无基座/柜门/铰链/门把/百叶/急停/铭牌/警示牌/吊环/枪座；充电枪是 0.16×0.5 直盒、枪缆是穿柜直管悬空；旧插针 y 0.925~0.985 穿透下托（0.97~0.99）下垂 0.045 m。
- 改动：重排落位并整文件重写（416 → 约 470 行，删除与本站无关的旧动画残留）：
  - 配置 `AGVCHARGER.geom`：`baseW 2.2→0.9`、`baseH 0.16→0.008`（8 mm 齐平钢过渡板，仅驱动轮半径的 5.3%）；新增 `AGVCHARGER.detail` 段：`padX -0.24 / padZ 0`、`cabX 2.3 / cabZ -2.0`、`plinth {w 0.96, h 0.1, d 0.56}`、`door {w 0.74, h 1.52, t 0.02, y0 0.2}`、`hinge {r 0.012, h 0.1, dx 0.01, dy 0.55}`、`lock {w 0.03, h 0.12, t 0.025, x 0.31, y 0.8}`、`louver {n 6, w 0.34, h 0.018, d 0.015, x -0.17, y0 0.34, gap 0.045}`、`estop {x 0.25, y 1.02, baseR 0.052, baseH 0.014, headR 0.034, headH 0.03}`、`plate {x -0.18, y 1.53, w 0.22, h 0.08, t 0.008}`、`warn {x 0.18, y 1.53, w 0.14, h 0.14, t 0.008}`、`lift {r 0.035, tube 0.008, x 0.3}`、`holster {y 1.06, zOff 0.05, backW 0.02, backH 0.22, lipW 0.12, lipT 0.02, lipY 0.98, hookW 0.06, hookGap 0.002, d 0.16}`、`gun {headW 0.085, headH 0.16, headD 0.1, x 0.515, y 1.07, gripW 0.04, gripH 0.15, gripD 0.06, gripX 0.585, gripY 1.04, gripRot 0.3, pinR 0.016, pinL 0.045, pinY 1.09, srR 0.018, srH 0.05}`、`cable {r 0.02, glandY 0.32, glandR 0.022, glandH 0.04, glandZOff -0.08, sagY 0.26, bowX 0.66}`、`bollard {r 0.055, h 0.74, capR 0.055, dx 0.52, dz 0.4, bandR 0.058, bandH 0.06, bandY [0.5, 0.62]}`、`electrode {n 2, len 0.8, w 0.04, h 0.008, z 0.46}` + `copper 0xb87333 / warnYellow 0xe0b53a / estopRed 0xd9483b / bandDark 0x1f2a33`（旧 `hookY / srX / srY` 删）。
  - 代码：导出纯函数 `chargerLayout(cfg = AGVCHARGER)` 派生 pad/cab/back/front/plinthTop/bodyY/cabTopY/doorY/doorZ/doorFrontZ/hinges/lock/louvers/screen/estop/plate/warn/bolt/lamps/liftRings/holster/gun(含 pin/sleeve/sleeveTip)/gland/cablePts/bollards/electrodes；`createAgvCharger` 返回 `{ root, joints: { lampReady, lampCharging, lampFault, screen } }`（接口不变）。
  - 充电位：`充电位基座`（0.9×1.6×0.008）、`充电位警示边框` ×8（4 边 + 4 角，厚 3 mm）、`充电位对位引导线` ×2（T 形 0.45/0.8 m）、`充电接触电极条` ×2（铜 0.8×0.04×0.008 @ z ±0.46，顶 0.016 < 车底 0.16，外缘 ±0.48 在驱动轮内缘 ±0.515 内侧）。
  - 机柜：`充电机柜基座`（0.96×0.1×0.56）+ `充电机柜柜体`（0.9×1.9×0.5）+ `充电机柜背板` + `柜门`（0.74×1.52，y0 0.2）+ `柜门铰链` ×2（x 1.92、y 0.41/1.51）+ `柜门把手`（x 2.61、y 0.8、z -1.7165）+ `散热百叶` ×6（x 2.13、y 0.34→0.565）+ `充电状态屏`（0.52×0.3 @ y 1.278、z -1.718）+ `急停按钮底座`/`急停按钮`（x 2.55、y 1.02，轴沿 Z 凸出门面 4.4 cm）+ `设备铭牌`（0.22×0.08 @ x 2.12）+ `当心触电警示牌`（0.14×0.14 @ x 2.48）+ `警示牌闪电标`（绕 Z 0.5 rad，凸出 3 mm）+ `柜顶吊环` ×2（r 0.035 @ x 2.0/2.6、y 2.035）+ 三色灯 ×3（x 2.18/2.30/2.42、y 1.86、z -1.73）。
  - 充电枪与缆：`充电枪座背板`（0.02×0.22×0.16 @ x 2.76，贴柜右侧板 2.75）+ `充电枪座下托`（0.12×0.02×0.16 @ x 2.81，顶 0.99 全宽承枪头）+ `充电枪座上钩`（0.06×0.02×0.16 @ x 2.78，钩底 1.152 = 枪头顶 1.15 + 2 mm）+ `充电枪枪头`（0.085×0.16×0.1 @ 2.815, 1.07, -1.95）+ `充电枪握把`（0.04×0.15×0.06 @ 2.885, 1.04 绕 Z 0.3 rad，顶端左角 2.8437 嵌入枪头右侧 ≤2.8575）+ `充电枪插针`（φ0.032×0.045 绕 X 90° 轴沿 +Z @ (2.815, 1.09)，自枪头前面 -1.90 伸至 -1.855）+ `充电枪出线护套`（φ0.036→0.0432×0.05 绕 Z 0.3 rad @ (2.9146, 0.9445)，接握把底端）+ `充电缆出线接头`（φ0.044×0.04 绕 Z 90° @ (2.77, 0.32, -2.08)，内端 2.75 = 柜右侧板）+ `充电缆`（CatmullRomCurve3 5 控制点 + TubeGeometry(24, r 0.02, 8)：接头 → 下垂 0.26 → 绕至柜外 x 2.984 → 上绕至护套末端 (2.9219, 0.9206)；bbox y 0.238~0.926 离地 ≥0.2、x[2.782, 2.984] 不穿柜）。
  - 防撞柱：`防撞柱(柜前)` 组内 `防撞柱` ×2（φ0.11×0.74 @ (1.78/2.82, -1.6) → 世界 (-43.22/-42.18, -26.6)）+ `防撞柱反光带` ×4（y 0.5/0.62）+ `防撞柱柱帽` ×2（y 0.74）。
  - 净空（世界系，P=(-45,-25)）：充电板 x[-45.69, -44.79] 让减速带 0.135 m、让通道 0.14 m；柜基座南 -26.72、最南挑出（急停蘑菇头）z -26.685 在标线带北缘 -26.5 以北 0.185 m；基座西 -43.18 在通道东缘 -43.35 以东 0.17 m、距原片堆场标线区东缘 -45 为 1.82 m；柜与 lc-06 双向分离 1.55 m / 1.65 m；防撞柱南缘 -26.542 在北缘以北 0.042 m、与基座南缘净距 0.062 m；AGV-02 车体北侧 -25.575 至防撞柱南缘净距 0.967 m；电缆 bbox 已含在柜外，最东 -42.016。
- 守卫 `scripts/test-agv-charger-detail.mjs` **121/0**：① 配置契约（板/柜/落位/电极/枪座/派生/插针/缆/防撞柱 + 源码旧值否定 `baseH: 0.16` / `cabZ: -1.35`）；② `chargerLayout` 独立 oracle（pad/cab/back/front/door/hinge/lock/louver/screen/estop/plate/warn/bolt/lamps/liftRings/hz/lip/hook/head/grip/pin/sleeve/gland/cablePts/bollards/electrodes 全数值）；③ 净空校核 + 旧缺陷留证（旧台压减速带 0.275/通道 0.75、台高 = 车底、旧机柜全在 AGV-02 车体内、与 lc-06 重叠 0.3 m、旧插针穿下托 0.045）；④ node 直构 33 类 54 Mesh 逐件计数/几何/位置/朝向 + joints + 坐标有限；⑤ 源码约束 12 条（导出纯函数/落位派生/插针与护套轴向/缆终点取 sleeveTip/13 个新名称/2 个分组/旧写法已删）；⑥ 构造输入变异 7 条（纯函数 5 + 真实构建 2：padX/cabX/cabH/sleeve 重算/hookGap/缆终点联动/pinL+pinY，finally 还原复验）。旧 `test-agv-charger.mjs` 20/0、`test-ambient-tag.mjs` 67/0、`test-coord-consistency.mjs` 16/0 仍过。

### 第 16 轮 · 立式清洗干燥段重构（`vertical-washing.js` / `VWASH`）
- 问题：旧段仅「基座板 + 6 刷辊 + 6 驱动电机 + 4 风刀 + 2 细立杆悬梁 + 12 夹送轮 + 水箱 / 泵 / 柜三只方块」，逐项核对：
  - 基座板 0.9×0.14×6.0（半宽 0.45），塔体立柱 z ±0.55（内面 0.49）落在板外悬空 0.04 m；立柱仅 x -2.4 / -0.7 两根，纵梁 5.6 东端悬臂 3.5 m；
  - 输送轮仅 InstancedMesh 滚筒，无轮轴、无轴承座（轮心 y 0.22 直接悬在板顶 0.14 上方 0.08）；
  - 刷辊驱动电机底 1.77 距刷辊顶 1.75 悬空 0.02 m，中间无轴承座；
  - 上缘夹送轮 z ±0.1、r 0.05、h 0.035、y 2.05 ⇒ 轮底 2.0 距玻璃顶 1.9 空 0.10 m、轮内面 0.0825 距玻璃面 0.075 m（悬空不夹）；且旧写法 `wheel.rotation.x = Math.PI / 2` 与主循环 `rotation.z = θ` 按 Euler XYZ 合成 `Ry(−θ)·Rx(π/2)`，轮轴随 θ 由 +Z 转到 −X（θ=π/2），轮子绕 Y 水平打转而非滚动；无叉架、无压紧弹簧，悬梁为 z ±0.1 双梁；
  - 喷淋竖管 h 1.2 自地面 0 起、3 喷嘴仅 0.35/0.60/0.85（只覆盖玻璃下半，玻璃 0.30~1.90）；无上横管、无泵/箱至喷淋的供水管；
  - 水泵为 0.24×0.24×0.3 方块（中心 y 0.35、底 0.23 悬空），无泵座/泵体/联轴器/电机/出口管；
  - 风刀 4 把 + 电热管孤立，风机箱底 2.73 距风刀顶 1.80 空 0.93 m 无风道；
  - 导向轮 4 只 y 1.0（底 0.93）悬空、无支臂/立柱；水箱封闭方盒无液位管/排水阀；电控柜仅柜体 + 屏 + 3 灯（灯底 1.76 距柜顶 1.70 悬空 0.06 m），无柜门/铰链/门把/铭牌；
  - 上述构筑中基座板/立柱/刷辊/塔顶电机/喷淋管/喷嘴/风刀/电热管/顶罩/风机箱/风筒/轮毂/叶片/悬梁/立撑/导向轮/水箱/泵/电控柜/屏/三色灯/顶梁/横撑/刷轴全部未命名。
- 改动：配置 `VWASH` 新增 `base`（railW 0.14 / railH 0.12 / railZ 0.55 / railY0 0.02 / railLen 5.9 / tieW 0.12 / tieH 0.10 / tieLen 1.24 / footR 0.035 / footH 0.02 / feetX 6 位）与 `pump`（x -1.0 / z -1.35 / baseW 0.6 / baseH 0.06 / baseD 0.4 / motorR 0.1 / motorL 0.26 / bodyR 0.13 / bodyL 0.12 / couplingR 0.05 / couplingL 0.06 / footH 0.03 / footW 0.18 / footD 0.16 / outR 0.022）；`conveyor` 加 axleR 0.012 / axleLen 0.17 / blkW 0.05 / blkH 0.10 / blkD 0.04 / blkZ 0.072；`brush` 加 bearingR 0.06 / bearingH 0.08 / motorH 0.16；`pinch` 重写（xs 6 位 [-2.55,-1.95,-1.35,0.6,1.35,2.1] / z 0.018 / r 0.05 / h 0.035 / y 1.938 / press 0.012 / beamY 2.06 / beamH 0.08 / beamD 0.12 / forkW 0.04 / forkH 0.11 / forkT 0.012 / axleR 0.01 / axleL 0.05 / springR 0.014 / springWire 0.0032 / springTurns 3 / springH 0.03 / hangerX 2.4 / hangerBarW 0.06 / hangerBarH 0.06 / hangerBarLen 1.1 / hangerR 0.018）；`rinse` 重写（x -1.85 / z 0.32 / y0 0.35 / h 1.62 / nozzles 5 / nozzleY0 0.55 / nozzleY1 1.65 / topY 1.97 / topLen 0.64 / feedY 0.95 / feedR 0.022）；`air` 加 fanBoxH 0.34 / manifoldW 1.13 / manifoldH 0.1 / manifoldD 0.36 / ductR 0.07；`tower.colX` 补至 [-2.4,-0.7,0.6,2.4]；`guide` 重写（armW 0.05 / armH 0.06 / armLen 0.3 / armZ 0.2 / postR 0.024 / postZ 0.34）；`tank` 重写（level / drain 段）；`cabinet` 重写（door / hinge / handle / nameplate / lampBase / tower 配色）。
- 代码：整文件重写（约 600 行），导出纯函数 `vwashLayout(cfg = VWASH)` 派生 rollerY/rollerXs/blkY/railY/railTop/tieY/brushTop/bearingY/motorY/glassTop/beamBottom/springY/forkTop/forkY/forkZ/knifeTop/manifoldX/manifoldY/manifoldTop/fanBoxY/fanBoxBottom/ductH/ductY/armY/postH/postY/pumpCenterY/pumpBodyX/pumpMotorX/pumpCouplingX/pumpFootY/outY/pumpRiserH/pumpRiserYc/feedZ0/feedZ1/feedLen/feedZc/crossLen/crossXc/level/drain/drainWheelZ/cabFront/doorX/doorFront/screenX/hingeX/hingeYs/hingeZ/handleZ/nameplateZ/lampBaseY；新增 `coilGeometry(radius, wire, turns, height)`（CatmullRom 螺旋 → `TubeGeometry(curve, n, wire, 6, false)`）；新增 `addBase` / `addSprayFeed` / `addPinchRolls`（组名 `上缘夹送轮组(MP-03)`）。`createVerticalWashing` 返回 `{ root, joints: { rollers, brushes, glass, fan, pinch } }` 接口不变。
  - 底架：`输送机基座板` + `底架边梁` ×2（5.9×0.12×0.14 @ y 0.08、z ±0.55，顶 0.14 = 板顶，z∈[0.48,0.62] 完全承接塔体立柱 z∈[0.49,0.61]）+ `底架横梁` ×4（0.12×0.10×1.24 @ x 立柱位、y 0.09）+ `调整地脚` ×12（φ0.07×0.02 @ y 0.01，边梁下 6 x 位 ×2 侧，板底离地 0.02 便于冲洗）。
  - 输送段：`输送轮轴` ×10（φ0.024×0.17 绕 X 90° @ 轮心 y 0.22）+ `输送轮轴承座` ×20（0.05×0.10×0.04 @ y 0.19、z ±0.072，底 0.14 = 板顶、顶 0.24 > 轮心）。
  - 刷辊：`刷辊上轴承座` ×6（φ0.12×0.08 @ y 1.79 = 1.75~1.83 坐在刷辊顶）+ `塔顶驱动电机` ×6 @ y 1.91（底 1.83 = 座顶）。
  - 夹送轮组：`夹送轮` ×12（`CylinderGeometry(r 0.05, r 0.05, h 0.035, 16)` 共享几何经 `rotateX(π/2)` 固化轴向 Z，无静态旋转 —— 主循环 `rotation.z = θ` 即绕轮轴自转）+ `夹送轮叉架` ×12（0.04×0.11×0.012 @ y 1.935、z ±0.0415，内面 0.0355 ≥ 轮外面 0.035 不穿轮）+ `夹送轮轴` ×12（φ0.02×0.05 绕 X 90° 自中面穿入叉架）+ `夹送轮压紧弹簧` ×12（`coilGeometry(0.014, 0.0032, 3, 0.03)` 真螺旋 Tube @ y 2.005，占 1.99~2.02 顶压悬梁底）+ `夹送悬梁` 1 根（5.2×0.08×0.12 @ y 2.06 单梁居中）+ `悬梁横担` ×2（x ±2.4、长 1.10 跨 z ±0.55）+ `夹送悬梁吊杆` ×4（φ0.036 @ x ±2.4、z ±0.55，2.16~2.26 悬于顶纵梁）。
  - 喷淋与供水：`喷淋竖管` ×2（φ0.04×1.62 @ y 1.16 = 0.35~1.97）+ `喷淋喷嘴` ×10（φ0.044→0.022×0.04，5/侧 y 0.55~1.65，窄口朝玻璃中面）+ `喷淋上横管`（长 0.64 @ y 1.97 跨 z ±0.32）+ `喷淋下引管`（长 1.03 @ y 0.95、z -0.835 = 水箱 -1.35 → 竖管 -0.32）+ `泵出水横管`（长 0.77 @ x -1.465、z -1.35）+ `泵出口立管`（长 0.63 @ x -1.68；0.32 泵体顶 → 0.95）。
  - 水泵：`水泵座`（0.6×0.06×0.4 @ (-1.0, 0.03, -1.35)，西缘 -1.3 = 水箱东面 -1.3）+ `水泵体`（φ0.26×0.12 沿 X @ x -1.08，底 0.06 = 泵座顶）+ `联轴器护罩`（φ0.10×0.06 沿 X @ x -1.0）+ `水泵电机底脚`（0.18×0.03×0.16 @ y 0.075 填 0.06~0.09）+ `水泵电机`（φ0.20×0.26 沿 X @ x -0.85，底 0.09 = 底脚顶）。
  - 风刀/风道：`风刀分配箱`（1.13×0.10×0.36 @ x 1.575、y 1.85，底 1.80 = 风刀顶；半宽 0.565 覆盖两排风刀 ±0.525 + 刀宽 0.04）+ `风刀供风立管`（φ0.14×0.83 @ y 2.315，1.90 箱顶 → 2.73 风机箱底）。
  - 门架：`塔体立柱` ×8（4 x 位 ×2 侧，落边梁顶）；`顶部纵梁` ×2 + `门架横撑` ×4（x -2.5/-0.5/1.0/2.4）。
  - 导向：`导向轮支臂` ×4（0.05×0.06×0.30 @ y 1.1，底 1.07 = 轮顶 1.07）+ `导向轮立柱` ×4（φ0.048 高 0.96 @ y 0.62，0.14 基座板顶 → 1.10 支臂；z ±0.34 在机身半宽 0.45 内）。
  - 水箱：`水箱液位管`（φ0.032×0.50 @ y 0.36，z -1.09 半嵌箱正面）+ `排水阀`（φ0.056×0.10 绕 X 90° @ (-1.78, 0.10, -1.05) 箱底外凸）+ `排水阀手轮`（Torus r 0.045 ×0.008 @ z -0.99）。
  - 电控柜：`柜门`（0.02×1.56×0.72 @ x 2.31，2.30~2.32 贴柜面）+ `柜门铰链` ×2（φ0.024×0.08 @ y 0.30/1.40、z -1.83 门轴侧）+ `柜门把手`（0.03×0.14×0.03 @ x 2.335、z -1.20）+ `设备铭牌`（0.006×0.08×0.16 @ x 2.323、y 1.56、z -1.26）+ `触控屏`（x 2.331 = 门外 11 mm）+ `信号灯座`（φ0.10×0.06 @ y 1.73，1.70~1.76）+ 三色灯 ×3 首灯底 1.76 = 灯座顶。
- 守卫 `scripts/test-vwash-detail.mjs` **126/0**：① 配置契约 15 条（边梁/横梁地脚/轮轴座/刷辊轴承/夹送轮位/悬梁叉架弹簧/横担吊杆/喷淋/风刀分配箱/立柱 4 根/导向轮/水箱/水泵/电控柜 + 源码新键 1 条 + 旧失效值否定 1 条）；② `vwashLayout` 独立 oracle 38 条（由配置独立推导，含净空/搭接/零间隙/不穿轮/压紧量 p.y − p.r = 1.9 − 0.012）；③ 旧缺陷留证 11 条（旧立柱外悬 0.04、2 立柱悬臂 3.5、旧轮底悬空 0.10、轮内面 0.075、旧 Euler 轴系 θ=π/2 轴转 −X、旧电机悬空 0.02、旧喷淋 0~1.2/3 嘴、旧泵方块底 0.23、旧风道空 0.93、旧灯悬空 0.06、旧导向轮底 0.93）；④ node 直构：58 类 **196 Mesh** 全命名逐件计数/几何/位置/朝向 + joints + 坐标有限；⑤ 源码约束 9 条（`vwashLayout(cfg = VWASH)` / `wheelGeo.rotateX(Math.PI / 2)` / 旧 `wheel.rotation.x` 已删 / `coilGeometry` + TubeGeometry / `addSprayFeed` + 分组名 / 34 个新名称 / 入口派生 / 溯源注释与关节兼容）；⑥ 构造输入变异 7 条（纯函数 4 组：pinch.z+springH、rinse.z+feedY+bodyR、conveyor.gap+start、cabinet.w+door.t+tank.z → forkZ/叉架心/下引管/出口顶/立管长/轮列/柜前/门心/屏 联动；真实构建 1 组：pinch.z 0.026 + y 1.95 + feetX 3 位 ⇒ 地脚 6、夹送轮 12 随新位、叉架/弹簧 12、无未命名；还原复验 1 条）。旧 `test-vwash-provenance.mjs` 18/0、`test-edge-defilm.mjs` 17/0、`test-operator-console.mjs` 114/0 仍过。

### 第 17 轮 · 立式理片笼重构（`harp-rack.js` / `HARP`）
- 问题：旧笼为「实心基座板 + 2 立柱 + 1 顶梁 + 隔板 + 6 滚轮 + 方块脚踏」，逐项核对：
  - 基座板 (W+0.2)×0.12×0.9D 占满占地，无脚轮、无纵/横梁，整块实体；
  - 立柱 2 根均在 z=0，前后各 0.4 m 无支撑；顶框仅 1 根横梁 z=0，与立柱不成框；
  - 「PVC 斜杆」实为 `BoxGeometry(0.04, H, 0.92D)` 整片隔板（深 0.92 m = 槽距 0.5 m 的 1.84 倍），把玻璃槽从底到顶封死，且 z=0.4D·cos(tilt) 与 z=0 顶梁脱开（旧玻璃顶 z 0.217 距顶梁 −0.06）；
  - 滚轮 r 0.04 @ y 0.16 ⇒ 轮顶 0.20，玻璃底 `glassY − GH/2 = 1.13 − 0.855 = 0.275` 悬空 0.075 m；滚轮无轴、无座；
  - 脚踏为 0.18×0.06×0.28 方块 @ y 0.10（底 0.07 悬空），无踏板臂/轴/座/制动连杆/拉索；
  - 上述玻璃/滚轮/斜杆/立柱/基座/脚踏全部未命名（旧仅 root 1 处命名）。
- 改动：配置 `HARP` 新增 `caster`（h 0.17 / wheelR 0.06 / wheelW 0.04 / axleR 0.01 / forkT 0.012 / forkD 0.14 / forkH 0.09 / plateT 0.012 / plateW 0.064 / swivelR 0.032 / swivelH 0.028）、`base`（railW 0.08 / railH 0.10 / over 0.06 / tieW 0.06 / tieH 0.06 / depthRatio 0.42）、`post`（w 0.08 / off 0.06）、`top`（beam 0.08）、`roller`（r 0.035 / lenRatio 0.72 / lift 0.05 / brkW 0.02 / brkH 0.09 / brkD 0.05 / axleR 0.008 / axleOver 0.03）、`rod`（r 0.015 / topGap 0.02）、`glass`（t 0.02 / hRatio 0.9 / wRatio 0.82）、`pedal`（x 0.30 / reach 0.22 / brkW 0.10 / brkH 0.06 / brkD 0.06 / axleR 0.01 / axleLen 0.12 / armW 0.04 / armH 0.04 / padW 0.18 / padH 0.025 / padD 0.12 / padY 0.03 / brakeArmW 0.018 / brakeArmH 0.09 / brakeArmD 0.028 / brakeArmDX 0.045 / brakeArmY 0.085 / cableR 0.006 / cableSeg 20）、`slotTag`（w 0.07 / h 0.035 / t 0.004）、`plate`（w 0.20 / h 0.07 / t 0.004）+ 配色 `pedalColor` 0xc8a03c / `cableColor` 0x232a33 / `tagColor` 0xe6e1d3 / `plateColor` 0x9aa7b3。
  - 脚轮总高 `caster.h = 2·wheelR 0.12 + 间隙 0.01 + 叉顶板 0.012 + 转盘 0.028 = 0.17`（踏面 y 0.06 @ 地面 0，叉板 forkH 0.09 自 y 0.04 到叉顶 0.13 留 0.01 间隙，轮顶 0.12 不顶叉顶板）。
- 代码：`src/factory/equipment/harp-rack.js` 整文件重写（约 330 行，无 coilGeometry），导出纯函数 `harpLayout(cfg, C = HARP)`（74 键）：`cols/slotPitch/slotH/slotD/tilt/sin/cos/W/GH/GW/GT/off/casterH/railTop/postX/zB/zF/railLen/tieLen/tieY/casters/forkTopY/forkY/forkPlateY/swivelY/wheelY/casterXOff/postTopY/postH/postY/topBeamY/topXLen/topZLen/rollerLen/rollerY/rollerTop/rollerXs/brkOff/brkY/axleLen/rollerZ/rodR/rodBottomY/rodTopY/rodTopZ/rodBottomZ/rodLen/rodY/rodZ/rodXs/glassBottomY/glassBottomZ/glassY/glassZ/glassLowestY/glassTopY/pedalX/pivotZ/pivotY/padMidY/padCenterZ/armLen/armTilt/armY/armZ/brakeArmX/brakeArmTopY/armMidY/armMidZ/cablePts/tagY/tagZ/plateY/plateZ`。关键几何（`harp-cut-1`：W 3.0 / slotH 1.9 / slotPitch 0.5 / slotD 1.0 / tilt 8° / cols 6 / glassCount 4）：
  - `railTop = casterH + railH = 0.17 + 0.10 = 0.27`；`postX = W/2 + post.off = 1.5 + 0.06 = 1.56`；`zB = −slotD·depthRatio = −0.42`、`zF = +0.42`；`railLen = (zF − zB) + 2·over = 0.96`；`tieLen = 2·(postX − railW/2) = 3.04`；`tieY = railTop − tieH/2 = 0.24`；
  - 脚轮 4 只 @ (±1.56, 0.06, ±0.42)：轮 φ0.12×0.04（rotation.z = π/2）、叉板 ×2（0.012×0.09×0.14 @ x ±0.026）、叉顶板 @ y 0.136、转盘 φ0.064 @ y 0.156、轮轴 φ0.02 长 0.084；
  - 纵梁 ×2（0.08×0.10×0.96 @ y 0.22、x ±1.56）、横梁 ×2（0.06×0.06×3.04 @ y 0.24、z ±0.42）、滚轮托梁 ×1（0.06×0.06×3.04 @ y 0.24、z rollerZ）；
  - 立柱 ×4（0.08×1.9×0.08 @ y 1.22、x ±1.56、z ±0.42，底 0.27 = railTop）；顶框横梁 ×2（3.20×0.08×0.08 @ y 2.13、z ±0.42）+ 顶部纵梁 ×2（0.08×0.08×0.76 @ y 2.13、x ±1.56）；
  - 分隔杆 ×(cols+1) = 7 根 φ30：`rodTopY = postTopY − topGap = 2.17 − 0.02 = 2.15`、`rodBottomY = railTop + rodR = 0.285`、`rodTopZ = zB + beam/2 + rodR = −0.365`、`rodBottomZ = rodTopZ + rodLen·sin = −0.1029`（杆底在杆顶前方 +Z）、`rodLen = (rodTopY − rodBottomY)/cos = 1.8833`、`rodY = 1.2175`、`rodZ = −0.2339`、`rotation.x = −tilt`；
  - 滚轮 ×6：`rollerY = railTop + lift = 0.32`、`rollerTop = 0.355`、`rollerLen = slotD·lenRatio = 0.36`、`rollerXs = [−1.25, −0.75, −0.25, 0.25, 0.75, 1.25]`；滚轮轴 φ0.016 长 0.42 @ rollerY；支架 ×2/槽（0.02×0.09×0.05 @ x ±0.19、y 0.315，底 0.27 = railTop）；
  - 占位玻璃：`glassBottomY = rollerTop + (GT/2)·sin = 0.3564`、`glassBottomZ = rodBottomZ − sB·sin + off·cos = −0.0877`（= rollerZ）、`glassY = 1.2031`、`glassZ = −0.2067`（玻璃背面法向偏移 `off = GT/2 + rodR = 0.025`，同高处与杆轴 z 差 `off/cos = 0.0252`）、`glassLowestY = 0.355`（= rollerTop 零间隙）、`glassTopY = 2.0511`（距顶梁底 2.09 留 0.039）；
  - 脚踏锁定：`pedalX = W/2 − pd.x = 1.20`、`pivotZ = zF = 0.42`、`pivotY = railTop + brkH − axleR = 0.32`、`padMidY = padY + padH/2 = 0.0425`、`padCenterZ = zF + reach = 0.64`、`armLen = √(reach² + (pivotY − padMidY)²) = 0.3541`、`armTilt = −asin((padMidY − pivotY)/armLen) = 0.9005`、`armY = 0.1812`、`armZ = 0.53`；`armMidY = 0.1951`、`armMidZ = 0.519`；
  - 制动：`brakeArmX = postX + brakeArmDX = 1.605`（前轮外侧）、`brakeArmTopY = 0.13`（叉顶板底）；制动拉索 `TubeGeometry(CatmullRom 4 点 [1.2,0.195,0.519]→[1.34,0.145,0.559]→[1.65,0.20,0.52]→[1.605,0.13,0.42], 20, 0.006, 6)`；
  - 编号牌 ×6（0.07×0.035×0.004 @ y 2.13、z 0.462 = zF + beam/2 + t/2，贴顶框前横梁正面）；设备铭牌 ×1（0.20×0.07×0.004 @ y 0.24、z 0.452 = zF + tieW/2 + t/2）。
  - 构件与命名（24 类）：`脚轮` ×4、`脚轮叉板` ×8、`脚轮顶板` ×4、`脚轮转盘` ×4、`脚轮轴` ×4、`底架纵梁` ×2、`底架横梁` ×2、`滚轮托梁` ×1、`钢架立柱` ×4、`顶部横梁` ×2、`顶部纵梁` ×2、`斜置分隔杆` ×(cols+1)、`尼龙滚轮` ×cols、`滚轮轴` ×cols、`滚轮支架` ×2·cols、`槽内玻璃` ×glassCount（均匀占槽 `floor((k+0.5)·cols/glassCount) mod cols`；`harp-cut-1` x −1.25/−0.25/0.25/1.25；`harp-ig-pair` x −0.25/0.75）、`槽位编号牌` ×cols、`设备铭牌` ×1、`踏板座`、`踏板轴`、`脚踏板臂`、`脚踏板`、`脚轮制动臂` ×2、`制动拉索`。合计 **86 Mesh**（cols 6 / glass 4）、**72 Mesh**（cols 4 / glass 2）。`update(dt)` 保持 `holders[0].position.y = glassY + sin(phase·0.6)·0.04`。
- 守卫 `scripts/test-harp-rack-detail.mjs` **100/0**：① 配置契约 11 条；② `harpLayout` 独立 oracle 34 条（脚轮竖向链 / 底架 / 立柱顶框 / 滚轮 / 分隔杆 / 玻璃贴轮顶贴杆不穿顶框 / 踏板 / 拉索 / 牌）；③ 旧缺陷留证 7 条（旧玻璃底 0.275 − 轮顶 0.20 = 0.075；旧隔板深 0.92 = 槽距 1.84 倍；旧玻璃顶 z 0.217 距顶梁 −0.06；旧实心基座板 0.3456 m³ vs 新梁系 < 20%；旧仅 2 立柱 z=0；旧踏板底 0.07 悬空；旧仅 root 1 处命名）；④ node 直构 24 类 86 Mesh 全命名（含 Box3 装配最低点 = rollerTop、update 升降 ±0.04）；第二配置 `harp-ig-pair` 72 Mesh；⑤ 源码约束；⑥ 构造输入变异：`base.depthRatio=0.35`、`glass.t=0.03 + rod.r=0.02`、`caster.h=0.20`、`cols=4 + tilt=12`、真实构建 `pedal.x=0.22` + 两座（杆 7/5、玻璃 4/2、倾角 10° 后玻璃最低点仍 = 轮顶）并还原复验。
- 回归：旧 `test-harp-rack.mjs` 35/0、`test-ambient-tag.mjs` 67/0、`test-vwash-detail.mjs` 126/0、`test-coord-consistency.mjs` 16/0 仍过；全量 321/321。

### 第 18 轮 · 氩气充气机重构（`argon-filler.js` / `ARGONFILL`）
- 问题：旧机为「实心底盘 + 球形万向轮 + 厚板面板 + 球灯 + 直管软管 + 方块气瓶组」，逐项核对：
  - 实心底盘 1.2×0.12×0.6 贴地(y 0~0.12)，四角万向轮是 r 0.05 球体、球心 y 0.05（轮顶 0.10 在盘内、与盘互穿），无叉板/转盘/顶板/轮轴；
  - 柜体底 y 0 落地，与底盘 0~0.12 实体互穿 0.12 m；
  - 操作面板 `BoxGeometry(w 0.55, h 0.9072, d 0.275)` 中心 z 0.26 ⇒ 前脸 0.3975 凸出柜面 0.25 达 0.1475 m；数显屏前面 0.295、按钮前面 0.295 全埋在面板内 0.1025 m；
  - 三色灯为 r 0.035 球体、球心 1.288 仅高出柜顶 1.26 0.028（下半 0.007 埋入），无灯座/灯柱；
  - 软管为直圆柱 len 1.1 中心 z 0.712 ⇒ 近端 0.162 已插入柜内 0.088；枪头在软管末端(hz+0.55·cos=1.262)之外 0.44 m 悬空(hz+0.99·cos=1.702)；枪高 0.475~0.631 m 与注释「约 0.9m 高」不符；
  - 气瓶 r 0.14、心 z −0.275 ⇒ 瓶体 z −0.415..−0.135 探出底盘北缘(半深 0.3)0.115 m；瓶头阀底 1.18 距瓶顶 1.17 悬空 0.01（无瓶口颈）；
  - 汇流排 φ0.05×0.5 沿 Z 放(x 0.038, z −0.525..−0.025)伸出台面 0.225 m、不接两瓶(x −0.132 / +0.208)；减压器底 0.895 距汇流排顶 0.83 悬空 0.065，无猪尾管/压力表/供气软管。
- 改动：配置 `ARGONFILL` 新增 `caster`（wheelW 0.04 / axleR 0.01 / forkT 0.012 / forkD 0.13 / forkH 0.09 / plateT 0.012 / plateW 0.064 / swivelR 0.032 / swivelH 0.028 / brakeW 0.018 / brakeH 0.06 / brakeD 0.03 / brakeDX 0.045 / brakeY 0.07 / pedalW 0.07 / pedalH 0.012 / pedalD 0.09 / pedalY 0.032 / inX 0.10 / inZ 0.08）、`base`（w 1.2 / d 0.6 / railW 0.06 / railH 0.08 / tieW 0.06 / tieH 0.06 / topT 0.02 / wheelR 0.06 / color / railColor / topColor，旧 `h` 移除）、`cabinet.door`（t 0.02 / w 1.02 / h 1.12 / bottom 0.09 / hingeR 0.012 / hingeH 0.08 / hingeXOff 0.015 / hingeYs ±0.38 / handleW 0.03 / handleH 0.16 / handleD 0.025 / handleX 0.455）、`cabinet.face`（x −0.18 / y 0.81 / w 0.54 / h 0.72 / t 0.012 / screenY 0.93 / screenT 0.016 / btnY 0.63 / btnXs [−0.18,−0.07,0.04] / btnT 0.014 / estopX 0.20 / estopR 0.03 / estopH 0.022 / estopBaseR 0.042 / estopBaseH 0.008 / estopColor 0xd23b32 / estopBaseColor 0xe0b23c）、`cabinet.tower`（x 0 / z 0.05 / baseR 0.07 / baseH 0.04 / poleR 0.022 / poleH 0.26 / segR 0.036 / segH 0.06 / capH 0.03）、`cabinet.louver`（n 6 / w 0.008 / h 0.018 / len 0.30 / y0 0.55 / pitch 0.045 / z 0）、`cabinet.plate`（w 0.18 / h 0.08 / t 0.004 / x 0.30 / y 0.25）、`hoses`（r 0.008 / len 0.9 + `block` 0.07×0.42×0.10 / `port` r 0.014 len 0.05 ys 4 位 / `rail` x 0.62 y 1.00 len 0.50 z 0.07 armLen 0.09 armZ [−0.16, 0.30] clipR 0.024 clipWire 0.006 / `lance` r 0.018 h 0.20 y 1.00 nozzleR 0.012 nozzleTipR 0.008 nozzleH 0.05 grip / conn / zs [−0.11, 0.01, 0.13, 0.25] / seg 18 / sag 0.06 / bow 0.15 / tubeR 0.008）、`cylinders`（r 0.115 / h 1.488 / xs [−0.17, 0.17] / gap 0.05 / baseR 0.12 / baseH 0.03 / bodyH 1.20 / shoulderH 0.10 / shoulderTopR 0.045 / neckR 0.035 / neckH 0.05 / valveR 0.03 / valveTopR 0.028 / valveH 0.09 / wheelR 0.04 / wheelT 0.018 / `rack` postW 0.04 / postH 1.20 / postX 0.32 / back 0.035 / barW 0.68 / barH 0.04 / barYs [0.35, 1.05] / strapH 0.035 / strapT 0.012 / strapYs [0.90, 1.15] / `manifoldSeg` r 0.02 / len 0.84 / x 0.05 / y 1.20 / pigtailR 0.009 / pigtailSeg 14 / `reducer` x 0.42 / r 0.05 / h 0.12 / gaugeR 0.038 / gaugeT 0.018 / `supply` r 0.008 / seg 16 / inletR 0.022 / inletLen 0.04 / inletX 0.34 / inletY 1.34）。
- 代码：`src/factory/equipment/argon-filler.js`（约 560 行）整文件重写，`argonCycle` 不变；导出纯函数 `argonLayout(cfg = ARGONFILL)`（约 90 键）：`wheelR/casterH/railTop/deckTop/railZ/tieX/tieLen/casterXs/casterZs/forkTopY/forkY/forkPlateY/swivelY/wheelY/casterXOff/axleLen/railY/tieY/deckY/brakeDX/cabY0/cabY1/cabFront/cabBack/doorY/doorZ/doorFront/hingeX/hingeYs/handleX/handleZ/faceX/faceY/faceZ/faceFront/screenY/screenZ/btnY/btnZ/btnXs/estopX/estopBaseZ/estopZ/plateX/plateY/plateZ/louverX/louverYs/towerX/towerZ/towerBaseY/poleY/poleTop/lampYs/towerCapY/blockX/blockY/blockZ/portX/portYs/railX/rackY/railZc/railZ0/railZ1/armX/armZ/clipZs/lanceY/lanceTop/lanceBottom/nozzleY/connY/gripX/gripY/hoseRuns/zCyl/bottleY/bottleTop/shoulderY/neckY/valveY/valveTop/handwheelY/bottleH/postX/postZ/postY/postH/barZ/barYs/strapZ/strapYs/sideX/sideZ/sideLen/manifoldX/manifoldY/manifoldZ/manifoldLen/pigtailRuns/reducerX/reducerY/reducerTop/gaugeZ/gaugeStemZ/inletX/inletY/inletZ/supplyPts`；`createArgonFiller(scene, cfg = ARGONFILL)` 接口/关节（screen / lampFilling / lampDone / lampAlarm / hoses）不变。数值：
  - 脚轮总高 `casterH = 2·0.06 + 0.01 + 0.012 + 0.028 = 0.17`；`railTop 0.25`、`deckTop 0.27`（柜底）；轮心 y 0.06、叉板顶 0.13（距轮顶 0.12 留 0.01）、叉顶板心 0.136、转盘心 0.156；脚轮 @ (±0.50, ±0.22)、叉板 x ±0.026、轮轴长 0.084；纵梁 ×2（1.2×0.08×0.06 @ y 0.21、z ±0.22）、横梁 ×2（0.06×0.06×0.38 @ x ±0.57、y 0.20）、台面板 1.2×0.02×0.6 @ y 0.26；制动臂 x ±0.545、前踏板 z 0.255 / y 0.032。
  - 柜体 y 0.27~1.53（心 0.90）、前脸 0.25；柜门 1.02×1.12×0.02 @ z 0.26（门面 0.27）心 y 0.92；铰链 x −0.525、y 0.54/1.30；门把 x 0.455、z 0.2825；操作面板 0.54×0.72×0.012 @ (−0.18, 1.08, 0.276) 前面 0.282；数显屏 z 0.290（0.282~0.298）；按钮 y 0.90、x −0.36/−0.25/−0.14、z 0.289；急停 x 0.02、底座 z 0.286、蘑菇头 z 0.293（前伸 0.304）；铭牌 (0.30, 0.52, 0.272)；百叶 ×6 @ x 0.554、y 0.82~1.045；灯柱底座 y 1.55、灯杆 1.57~1.83、三色灯段 y 1.86/1.92/1.98（φ0.072×0.06）、灯帽 y 2.025（顶 2.04）。
  - 分气块 0.07×0.42×0.10 @ (0.585, 0.72, 0.12)；接头 ×4 @ x 0.645、y 0.57/0.67/0.77/0.87；枪架 0.03×0.03×0.50 @ (0.62, 1.00, 0.07)（z −0.18~0.32）；支臂 x 0.595、z −0.16/0.30；枪夹 ×4 z −0.11/0.01/0.13/0.25（环内径 0.018 = 枪体 r）；充气枪 y 0.90~1.10、枪嘴心 0.875（尖 0.85 朝下）、接头心 1.115、枪柄 x 0.65 / y 1.04；软管 ×4：分气接头端 → 下垂 0.06 m（`p1.y = y0 − sag`）→ 外鼓 x 0.795（`portX + bow`）→ 上翻至枪顶接头（5 控制点 CatmullRom Tube）。
  - 气瓶：`zCyl = −(0.3 + 0.05 + 0.115) = −0.465`（瓶前缘 −0.35 在台缘 −0.3 外）；底座圈 φ0.24×0.03、瓶身 0.03~1.23、肩 1.23~1.33、颈 1.33~1.38、阀 1.38~1.47、手轮 y 1.479（总高 1.488）；立柱 x ±0.32、z −0.615（落 0~1.20）、横梁 y 0.35/1.05、前抱箍 z −0.344、y 0.90/1.15（宽 0.62）、侧梁 x ±0.32 长 0.291；汇流排 φ0.04×0.84 沿 X @ (0.05, 1.20, −0.66)；猪尾管 ×2 自阀 (x, 1.425, −0.485) → 汇流排顶 (x, 1.22, −0.66)；减压器 @ (0.42, 1.28, −0.66)（底 1.22 = 汇流排顶）、顶 1.34；压力表 z −0.581（背 0.590 = 减压器前面 0.61 经表接头心 −0.60 跨接）；进气接头 @ (0.34, 1.34, −0.27)；供气软管 4 点自 (0.42, 1.34, −0.66) → (0.34, 1.34, −0.29)。
  - 包络：y 0~2.04；z 23.79（减压器外缘）~24.82（枪架端）；x −31.4~−29.996；北距 O2 探测器 z 23.5 净空 0.29 m、南距中空线北缘 25.0 净空 0.18 m。
  - 命名（55 类 122 Mesh）：脚轮 4 / 脚轮叉板 8 / 脚轮顶板 4 / 脚轮转盘 4 / 脚轮轴 4 / 脚轮制动臂 4 / 制动踏板 2 / 底架纵梁 2 / 底架横梁 2 / 底架台面板 1 / 充气柜柜体 1 / 柜门 1 / 柜门铰链 2 / 柜门把手 1 / 充气柜操作面板 1 / 氩气浓度数显屏 1 / 设定按钮 1 / 启动按钮 1 / 停止按钮 1 / 急停按钮座 1 / 急停按钮 1 / 设备铭牌 1 / 柜体散热百叶 6 / 状态灯柱底座 1 / 状态灯柱 1 / 充气中状态灯 1 / 充满完成状态灯 1 / 充气报警状态灯 1 / 状态灯帽 1 / 分气块 1 / 分气接头 4 / 枪架 1 / 枪架支臂 2 / 枪夹 4 / 充气枪 4 / 充气枪嘴 4 / 充气枪柄 4 / 充气枪接头 4 / 充气软管 4 / 氩气钢瓶底座 2 / 氩气钢瓶 2 / 钢瓶肩部 2 / 瓶口颈 2 / 瓶头阀 2 / 瓶阀手轮 2 / 瓶阀连接管 2 / 气瓶架立柱 2 / 气瓶架横梁 2 / 气瓶抱箍 2 / 气瓶抱箍侧梁 4 / 氩气汇流排 1 / 减压器 1 / 压力表接头 1 / 压力表 1 / 供气软管 1 / 进气接头 1。
- 守卫 `scripts/test-argon-filler-detail.mjs` **137/0**：① 配置契约 14 条；② `argonLayout` 独立 oracle 48 条（脚轮竖向链 / 纵梁横梁台面 / 柜门面板屏钮急停铭牌百叶 / 灯柱 / 分气块软管枪架枪 / 气瓶竖向链固定架汇流排减压器压力表供气 / 包络净空）；③ 旧缺陷留证 10 条（旧球轮半埋 / 柜底互穿 0.12 / 面板前凸 0.1475 / 屏埋 0.1025 / 球灯半埋 0.007 / 软管插柜内 0.088 与枪悬空 0.44 / 枪高 0.48~0.63 / 气瓶探出 0.115 / 汇流排沿 Z 不接瓶 / 减压器悬空 0.065 与瓶头阀悬空 0.01）；④ node 直构 55 类 122 Mesh 全命名逐件几何/位置/朝向 + 包络 + 关节（hoses 组 32 Mesh）+ argonCycle 兼容；⑤ 源码约束 9 条（argonLayout / createArgonFiller 注入 cfg / 无 SphereGeometry / TubeGeometry+CatmullRomCurve3 / rotateZ π/2 / rotateX π/2 / 56 命名 / root+joints / 第 18 轮注释）；⑥ 构造输入变异 8 条（纯函数：base.d 0.7、base.wheelR 0.07、cabinet.face.t 0.02、cylinders.xs ±0.20+gap 0.08、lance.bow 0.22+sag 0.09、argonCycle 变异；真实构建：w 1.2 / h 1.4 / wheelR 0.07 → 122 Mesh、分气块 x 0.635、百叶 x 0.604、灯柱随柜顶联动；还原复验）。
- 回归：旧 `test-argon-filler.mjs` 31/0（配置契约与 argonCycle 未破坏）；全量 322/322。

### 第 19 轮 · 操作侧附件重构（`operator-console.js` / `OPERATORCONSOLE`）
- 问题：本模块被 23 台设备共用（`createOperatorConsole` / `createPushButtonStation`），旧实现全部网格 `.name` 为空、坐标写死，逐项核对：
  - 操作台柜体 0.6×0.8×0.48 直落地无地脚；「踢脚」0.62×0.04×0.5 整箱外凸 0.01（(0.62−0.60)/2）；
  - 斜面台板 `Box(0.6, 0.05, 0.4128) @ (0, 0.93, 0.03)` 绕 X −25° ⇒ 法向 (0, 0.9063, −0.4226) 朝上偏后，屏背对 +Z 操作员（反向倾斜）；
  - 台板 AABB 最低 0.8201 悬空于柜顶 0.80 之上 0.0201；斜头无侧封板；
  - 触摸屏心距斜面中心面 +0.0121，外面 0.0181 < 半厚 0.025 ⇒ 整块埋入 0.0069；
  - 3 按钮心 −0.0559、背面 −0.0469 距斜板底面 −0.025 悬空 0.0219 且朝下；
  - 运行灯为 r 0.026 球体 @ (0.22, 1.13, −0.16)：距斜面上表面 0.2366、距柜顶 0.304，无灯座/灯杆；
  - 无柜门/铰链/门锁/铭牌/HMI 外框/急停；
  - 按钮站底板 0.16×0.03×0.16 薄板插 φ0.064 立柱，无法兰/柱帽；按钮盒 0.15×0.2×0.09 前脸 0.095；
  - 急停黄底 z 0.041~0.049、红蘑菇头 z 0.035~0.065 整体埋在盒内 0.046/0.030 不可见；启停按钮凸出 0.013 无护圈；无铭牌/指示灯。
- 改动：配置新增 `OPERATORCONSOLE`（`console`：w 0.6 / d 0.48 / h 1.1、`foot` r 0.022 h 0.02 insetX/Z 0.08、`plinth` h 0.08 inset 0.03、`body.drop` 0.36、`door` w 0.42 h 0.54 t 0.012 hingeR 0.009 hingeH 0.06 hingeDX 0.012 hingeDY 0.16 lockR 0.016 lockH 0.012 lockDX 0.16、`plate` w 0.10 h 0.04 t 0.003 x −0.12 yF 0.06、`slope` deg 24 len 0.38 headWInsetX 0.08 headT 0.10 sideT 0.018 frontInset 0.02 riserT 0.03 rearT 0.03、`screen` w 0.22 h 0.16 y 0.06 bezelPad 0.04 bezelT 0.016 screenT 0.006 raised 0.002、`btn` y −0.135 r 0.022 h 0.018 xs [−0.16, −0.06, 0.04]、`estop` x 0.16 y −0.135 baseR 0.052 baseT 0.008 headTopR 0.038 headBotR 0.030 headH 0.03、`lamp` xFit 0.045 zInset 0.04 baseR 0.026 baseH 0.02 poleR 0.013 poleH 0.16 lampR 0.024 lampH 0.07、`press` 0.022；`station`：stationH 1.2、`base` w 0.18 h 0.02、`flange` r 0.055 h 0.012、`post` r 0.026 capR 0.031 capH 0.018、`box` w 0.16 h 0.26 d 0.10 yF 0.14 embed 0.016、`plate` w 0.09 h 0.03 t 0.003 dy −0.105、`estop` dy 0.06 baseR 0.052 baseT 0.008 headTopR 0.036 headBotR 0.030 headH 0.03、`btn` dx 0.045 dy −0.065 r 0.019 h 0.016、`lamp` baseR 0.026 baseH 0.014 r 0.022 h 0.04、`press` 0.022）；旧键 `slope.riserW 0.04` / `rearW 0.44` / `bury 0.02` 删除，`headWInsetX` 新增。
- 代码：`src/factory/equipment/operator-console.js` 整文件重写（约 430 行）。导出 `normalizeOperatorConsole`、`consoleLayout(cfg)`（约 80 键：`w/d/h/footH/footY/footXs/footZs/plinthH/plinthW/plinthD/plinthY/headW/cabY0/cabY1/cabH/deg/angle/cosA/sinA/slopeLen/headT/zFront/yFront/yc/zc/zBackTop/frontBotY/frontBotZ/backBotY/backBotZ/riserH/riserW/riserT/riserY/riserZ/rearH/rearW/rearT/rearY/rearZ/sideT/sideX/doorW/doorH/doorT/doorY/doorZ/doorFront/hingeX/hingeYs/hingeZ/lockX/lockY/lockZ/plateX/plateY/plateZ/bezelW/bezelH/bezelT/screenT/screenY/screenZ/btnXs/btnY/btnR/btnH/btnZ/estopX/estopY/estopBaseZ/estopZ/estopTop/lampX/lampZ/lampBaseY/poleY/poleTop/lampY/lampTop/bezelTopY/topY`）、`stationLayout(cfg)`（`stationH/baseW/baseH/baseY/flangeR/flangeH/flangeY/postR/postH/postY/capR/capH/capY/capTop/boxW/boxH/boxD/boxY/boxTop/boxBottom/boxRear/boxZ/boxFront/estopY/estopBaseZ/estopZ/estopTop/btnX/btnY/btnZ/plateY/plateZ/lampBaseY/lampY/lampTop/topY`）；`createOperatorConsole(cfg)`（组 `${label}·HMI 操作台`）与 `createPushButtonStation(cfg)`（组 `${label}·就地按钮站`）接口不变，保留 GB/T 16754-2021 / ISO 13850 / 0.6m~1.7m / 机械锁闩的直接断开原理 / 手动复位 / 禁止自动复位 / IEC 60204-1 头注释锚点与 `userData.diagram`。数值：
  - 操作台：地脚 ×4 φ0.044×0.02 @ (±0.22, 0.01, ±0.16)；踢脚 0.54×0.08×0.42（y 0.06，内缩 0.03）；柜体 0.10~0.74；柜门 0.42×0.54×0.012 @ (0, 0.42, 0.246) 前面 0.252；铰链 ×2 φ0.018×0.06 @ (−0.222, 0.26/0.58, 0.254)；门锁 φ0.032×0.012 @ (0.05, 0.42, 0.258)；铭牌 0.10×0.04×0.003 @ (−0.12, 0.63, 0.2535)。
  - 24° 斜面（cosA 0.9135 / sinA 0.4067）：头宽 0.44；`zFront` 0.22、`yFront` 0.9454、`yc` 1.0227、`zc` 0.0464、`zBackTop` −0.1271；`frontBotY` 0.8541 / `frontBotZ` 0.1793、`backBotY` 1.0086 / `backBotZ` −0.1678；前挡板 h 0.1141 @ (y 0.797, z 0.1643)、后挡板 h 0.2686 @ (y 0.8743, z −0.1828)、侧封板 ×2 楔形（ExtrudeGeometry，局部 x ∓0.220，宽 0.018 内缘齐平 headW/2）；箱体 0.44×0.38×0.10 中心 (0, 1.0227, 0.0464)、局部 z −0.05。
  - 斜面面板局部系（x 宽 / y 沿斜面向上 / z 台面法向）：HMI 外框 0.30×0.24×0.016 @ z 0.008；触摸屏 0.22×0.16×0.006 @ (0, 0.06, 0.015)（世界心 y 1.061、z −0.002，自发光 0x39c6e0）；启/停/复位按钮 φ0.044×0.018 @ x −0.16/−0.06/0.04、y −0.135、z 0.009；急停黄底 φ0.104×0.008 @ (0.16, −0.135, 0.004)、蘑菇头 φ0.072/0.060×0.03 @ z 0.023（前伸 0.038，世界 y 0.989）；灯柱底座 φ0.052×0.02 @ y 0.75、灯杆 φ0.026×0.16 @ 0.84、运行指示灯 φ0.048×0.07 @ 0.955（顶 0.99）@ (−0.255, −0.20)（避让斜头，外缘 −0.229 < 头外缘 −0.220）。
  - 按钮站：底板 0.18×0.02×0.18；法兰 φ0.11×0.012 @ y 0.026；立柱 φ0.052×1.18 @ y 0.61；顶帽 φ0.062×0.018 @ y 1.209（顶 1.218）；按钮盒 0.16×0.26×0.10 @ (0, 1.06, 0.06)（后缘 0.01 嵌入柱、前面 0.11）；急停黄底 φ0.104×0.008 @ (0, 1.12, 0.114) + 蘑菇头 z 0.133（顶伸 0.148）；启/停按钮 φ0.038×0.016 @ (∓0.045, 0.995, 0.118)；铭牌 0.09×0.03×0.003 @ y 0.955、z 0.1115；指示灯座 φ0.052×0.014 @ y 1.197（盒顶 1.19）+ 状态指示灯 φ0.044×0.04 @ y 1.224（顶 1.244）。
  - 包络：操作台 `[−0.300, 0, −0.240] ~ [0.300, 1.1105, 0.264]`（`topY` 由斜面外框顶 1.1105 决定）；按钮站 `[−0.090, 0, −0.090] ~ [0.090, 1.244, 0.148]`。
  - 急停按压：`setEstopPressed(pressed)` → 操作台急停局部 dz −0.022 / 按钮站 dz −0.022，各自仅唯一圆柱下沉，复位弹回。
  - 命名（38 Mesh）：操作台 26 —— 操作台地脚 4 / 操作台踢脚板 1 / 操作台柜体 1 / 操作台柜门 1 / 柜门铰链 2 / 柜门锁 1 / 设备铭牌 1 / 斜面操作台箱体 1 / 斜面侧封板 2 / 斜面前挡板 1 / 斜面后挡板 1 / HMI 触摸屏外框 1 / HMI 触摸屏 1 / 启动按钮 1 / 停止按钮 1 / 复位按钮 1 / 急停按钮底板 1 / 急停按钮 1 / 灯柱底座 1 / 灯杆 1 / 运行指示灯 1；按钮站 12 —— 按钮站底板 1 / 按钮站法兰 1 / 按钮站立柱 1 / 立柱顶帽 1 / 按钮盒 1 / 按钮站铭牌 1 / 急停按钮底板 1 / 急停按钮 1 / 启动按钮 1 / 停止按钮 1 / 指示灯座 1 / 状态指示灯 1。
- 守卫 `scripts/test-operator-console-detail.mjs` **242/0**：① 配置契约 28 条（含旧键 `!includes('riserW: 0.04')` / `!includes('rearW: 0.44')`）；② `consoleLayout` / `stationLayout` 独立 oracle 62 条；③ 旧缺陷留证 11 条（反向倾斜法向 / 台板悬空 0.0201 / 屏埋 0.0121 / 按钮悬空 0.0219 朝下 / 球灯 0.2366 与 0.304 / 踢脚外凸 0.01 / 急停埋盒 0.046 与 0.030 / 按钮凸 0.013 / 薄底板无法兰）；④ node 直构：操作台 26 + 按钮站 12 Mesh 逐类计数/几何/位置/包络/投影距离（相对台面法向）＋急停按压唯一圆柱下沉/复位；⑤ 源码约束 18 条（导出签名 / `!SphereGeometry` / `ExtrudeGeometry` + `rotateY(-Math.PI / 2)` / 29 个构件名 / 2 个 `setEstopPressed = (pressed)` / 第 19 轮注释 / 国标锚点）；⑥ 构造输入变异 3 组（甲 w 0.7 h 1.2 stationH 1.3 真实构建；乙 h 1.05 screenW 0.18 screenH 0.12 配色透传；还原复验 26+12 与包络 1.1105 / 1.244）。
- 回归：旧 `test-operator-console.mjs` 114/0、`test-p2-provenance.mjs` 19/0、`test-a5-interlock.mjs` 15/0 均未破坏；全量 323/323。

## 三、长期口径（本轮新增）
- **结构件必须有名**：新增/改造构件一律 `mesh.name = '...'`（或 InstancedMesh 名），守卫才能 traverse 计数与定位；无名占位件无法验证。
- **占位件换真件时，旧缺陷值要留证**：如旧托垫悬空 0.45 m、旧除膜带占面 83%、旧吸附孔 9.7% —— 写进守卫作为「改前实测」，防止未来回退到旧几何仍「看起来通过」。
- **均布孔阵/格栅用 InstancedMesh**：数量 ≥ 数十的重复小件走 IM，控制 drawCalls；守卫逐实例取 `getMatrixAt` 比对位置（不只对 count）。
- **派生布局从配置取，不写死常量**：走道宽/长、孔列行距、标尺位置全部由 cfg 派生；守卫用构造输入（改 basinW/basinL/gap 或 lean/edgeW/pitch）证明响应。
- **构造输入变异必须进被测函数的取值域**：例如 gap 0.5→0.8、basinL 3→5、lean 0.35→0。

## 四、待办（第 20~30 轮）
- 已完成：1 急冷段、2 四边磨、3 切割机、4 掰片台、5 下片 A 架、6 立式除膜、7 真空辊压机、8 废料箱、9 冷却塔、10 水处理站、11 空压站、12 汇流台、13 真空辊压机压辊端压紧调节、14 下片机械手吸盘架真空回路、15 AGV 充电站落位重排与构件补全、16 立式清洗干燥段重构（底架/夹送轮/喷淋/水泵/风刀/电控柜）、17 立式理片笼重构（脚轮/底架/立柱顶框/分隔杆/滚轮/玻璃/编号牌/脚踏制动）、18 氩气充气机重构（脚轮/底架/柜体/灯柱/软管枪架/气瓶组/汇流排）、19 操作侧附件重构（HMI 落地操作台/立柱按钮站 26+12 Mesh 全命名）。
- 继续对剩余设备（中空/夹胶转序设备、间隔条工位、桥吊/原片吊、激光打标、修边机、上下片车、检测台、工位人员、过渡辊道、环境细节等）逐轮核查改进。
