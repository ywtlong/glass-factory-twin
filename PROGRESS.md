## 2026-12-18 11:05 拟真度审计 第 23 轮 · 桥式起重机重构（USER 区 · 续「至少迭代 30 轮」）

- **第 23 轮 · 桥式起重机 `overhead-crane.js`（整文件重写）+ `CRANE` 新增 `trolleyBaseY 11.42` + `main.js` 绳索驱动公式修正**：旧 86 Mesh 中 5 个无名、同名无编号；行走轮心在局部 y=0 → 世界 9.6 轮底 9.5 埋入承轨梁 0.10 距轨顶 0.59；行走轮 rotation.z = π/2 轴向 X；牛腿腹板顶高出轨顶 0.56、托板宽 1.0 而柱 0.5 悬出 0.25；承轨梁单矩形非工字形无压板/车挡/缓冲器/滑触线；小车车架压主梁顶 0.02、x ±1.19 超主梁 0.87 达 0.32；葫芦电机/卷筒互穿车架底 0.01/0.03、卷筒轴向 Z 而双绳 x ±0.12 悬空 0.17；吊具顶立杆与双绳错位 0.098、泵箱悬空 0.025；旧 main.js 驱动公式 ropeLen ≥ 2.8 恒负 → 绳被 clamp 0.01 m、绳顶随 ropeLen 下沉。
- 改动：598 Mesh 全命名（63 类、四层组 `行车承轨梁轨道` → `行车大车桥架`(y 10.09) → `行车小车`(y 1.33) → `真空吸盘吊具`(y −0.55)；`joints = { carriage, trolley, hoist, ropeL, ropeR }`，ropeL/ropeR 挂 carriage 下）；关键 bbox：行走轮 10.09~10.29 / 端梁 10.33~10.69 / 主梁 10.69~11.31 / 小车轨道 11.31~11.36 / 小车车轮 11.36~11.48 / 车架 11.42~11.66 / 葫芦底板 11.28~11.32 / 卷筒 9.59~9.81 / 钢丝绳静态 8.59~9.59 / 吊耳 11.12~11.22 / 吸盘底 10.675；包络 `[−59.06,8.05,−19.75]~[59,11.71,19.75]`；材质 11 份；`main.js` `crane.setIdle` 改为 `tRel = trolleyBaseY − (track.y+track.h+rail.h)`、`hoist.position.y = ropeTop − ropeLen − hoistTop − tRel`、`len = max(ropeLen,0.01)`、绳心 `ropeTop − len/2`、`scale.y = len`（三档 ropeLen 2.8/5/7.2 → 绳 6.79~9.59 / 4.59~9.59 / 2.39~9.59，吊耳顶 = 绳底）。
- 新守卫 `scripts/test-overhead-crane-detail.mjs` **302/0**（① 配置约定 ~35 / ② 布局 oracle ~40 + craneCycle / ③ 旧缺陷留证 ~25 / ④ 直构 598 全命名 + 63 类计数 + 逐件 bbox 接触链 + 材质 11 + 包络 / ④b 驱动对位三档 ropeLen / ⑤ 源码约束 / ⑥ 变异甲乙丙 + 还原）。
- 换据不削弱（第十二批）：`mainjs-ui-binding.mjs` 新增 `R23CRANE_PAIRS`（新驱动块 1,144 B → 旧块 484 B，增量 660 B）；`test-pause-static` EOL 5102→5108（+6 行 CRLF）+ r23crane 反向自证 660 B；12 个锁 main.js 的守卫自动复位通过。
- 全量 328/328；性能闸门（口径 v3 逐 Mesh）通过 9 / 失败 0 / 软信号 0（桥机 598 Mesh/10924 tri、去重 1516、唯一资产 63、重复几何 0、显存 90 KB；豁免登记 `__GATE_WAIVERS`，去重 −6.2%）；build `index-BI2JwrZH.js` 1,671.82 kB（gzip 518.54 kB）、three 851.62 kB（gzip 215.42 kB）；提交 `a6cb460`（工作流基建）+ `ed64c12`（第 23 轮）；Pages run 50218140700 success；线上引用一致；`test:live` 5/5；文档已回填（audit 第 23 行 + 闸门 + 明细 / params §72 / provenance §9「第 1~23 轮」+ overhead-crane 行 / PROGRESS / memory）。

## 2026-12-18 10:05 拟真度审计 第 22 轮 · 夹胶线过渡输送机重构（USER 区 · 续「至少迭代 30 轮」）

- **第 22 轮 · 夹胶线过渡输送机 `transition-conveyor.js`（整文件重写）+ `equipment-config.js` `TRANSFER`（frame/conveyor/cabinet 派生键，旧键全保留）**：旧实现 25 Mesh 全部无名、坐标写死；侧板 5.0×0.5×0.08 @ z ±0.91（0.42~0.92）配 4 条 0.1×0.42×0.1 支腿 @ (±2.2, ±0.6)，台面 z ±0.60 处无承托（侧板底落 z 0.87~0.95 错位 0.22）；端板 0.08×0.3×1.9 顶 0.84 距侧板顶 0.92 差 0.08 且四角互穿 0.08×0.30×0.08；辊端 z ±0.85 距侧板内面 0.87 悬空 0.02 无轴承座；护栏 4.8×0.14×0.03 @ z ±0.97 内面 0.955 距侧板外面 0.95 悬空 0.005、立柱 0.04×0.14×0.04 @ (±2.38, ±0.97) 与护栏完全互穿仅棱线搭侧板顶；夹层上玻璃底 0.96 距 PVB 顶 0.945 悬空 0.015（公式多算一层 t）；电控箱 0.5×0.9×0.4 直落地 0~0.90 无踢脚/地脚/柜门/铰链/门锁/按钮/急停/铭牌；三色灯 φ0.05×0.06 横向并排 @ 0.91~0.97 底距箱顶 0.90 悬空 0.01、灯间缝 0.05。
- 改动：台架 22 Mesh（侧梁 0.06×0.16×4.88 0.76~0.92 @ z ±0.92 / 端梁 0.06×0.16×1.9 @ x ±2.47 围框闭合 / 方管腿 0.08×0.08×0.69 0.07~0.76 / 地脚垫 φ0.10×0.02 0~0.02 + 螺杆 φ0.024×0.06 0.02~0.08 入腿 0.01 / 下纵梁 0.05×0.06 0.24~0.30 / 下横撑 0.05 方 @ x ±1.0 / 链传动罩 4.40×0.10×0.045 z 0.9725 / 设备铭牌 0.16×0.06×0.003）+ 辊道 19（InstancedMesh 辊筒 ×9 φ0.12×1.7 心 0.86 顶 0.92 x −2.0~2.0 步 0.5 + 轴承座 ×18 0.07×0.10×0.04 内面 0.85 外面 0.89 y 心 0.86）+ 护栏 6（立柱 ×4 0.04 方 0.92~1.02 + 横杆 4.70×0.04×0.05 1.02~1.06）+ 夹层单元 3（下玻璃 0.92~0.935 / PVB 0.935~0.945 / 上玻璃 0.945~0.96）+ 变频电控箱 30（地脚垫+螺杆 ×4 → 踢脚 0.08~0.14 → 柜体 0.5×0.76×0.4 0.14~0.90 → 柜门 0.24×0.64×0.012 0.20~0.84 + 铰链 ×2 + 门锁 + HMI 0.26×0.20 屏 0.22×0.16 + 变频数显 0.14×0.07 + 按钮 ×3 + 急停 底座/杆/帽 + 铭牌 + 灯柱 0.90~1.216）= **80 Mesh 全命名（34 类、5 子组）**；导出 `transferLayout` / `createTransitionConveyor`（`joints.rollers` = 命名 InstancedMesh ×9 走 `spinRollers`、`joints.glass` = `过渡夹层单元` 组基准 x=0）；包络 `[21.997,0,25.04]~[27.0,1.216,27.79]`；`main.js` / `test-transition-conveyor` / `test-cleanroom-doors` 兼容。
- 新守卫 `scripts/test-transition-conveyor-detail.mjs` **243/0**（① 配置约定 31 / ② 布局 oracle 48 / ③ 旧缺陷留证 20 / ④ 直构 96 / ⑤ 源码约束 15 / ⑥ 变异 33，含甲 6.2×2.2m 台 + 11 辊 + 台高 1.0、乙 pos/topY/玻璃/柜高/灯色变异、还原复验）。
- 全量 326/326；build `index-B4opGelp.js` 1,661.89 kB（gzip 514.77 kB）、three 851.62 kB（gzip 215.42 kB）；提交 `73cccda`；Pages run 50204552679 success；线上引用一致；`test:live` 5/5；文档已回填（audit 总表第 22 行 + 闸门 + 明细 / params §71 / provenance §9「第 1~22 轮」+ transition-conveyor 行 / PROGRESS / memory）。

## 2026-12-18 09:40 拟真度审计 第 21 轮 · 中空线灯检定位台重构（USER 区 · 续「至少迭代 30 轮」）

- **第 21 轮 · 中空线灯检定位台 `ig-light-table.js`（整文件重写 ~490 行）+ `equipment-config.js` `IGLIGHT`（table/light/glass/roller/cabinet/idle 派生键，删旧 `light.tilt 0.42`）**：旧实现 29 Mesh 中 27 个无名；台腿顶 0.82 距台面底 0.87 悬空 0.05、腿外缘 0.47 距裙板内面 0.755 脱开 0.285、底横撑仅搭腿面 0.01；背光面板 0.42 rad（24.06°）斜置、竖向投影 0.451 m，支撑条 ×2 悬 0.024 / 探出面板缘 0.10 / 最低点距底座顶 0.199 不接面板底座；待检玻璃距面板边缘 0.010、与面板法向正交、底 1.2495 距台面 0.3295 悬空 0.33；辊道侧板底 0.70 悬空、辊顶高台面 0.07 切台面 0.02、东端侵入台 0.15、西端距 −44 留 0.15；电控盒直落地、三色灯底 1.205 距盒顶 1.15 悬空 0.055、灯间缝 0.01；idle 玻璃 z 振幅 0.02 瞬移穿入灯箱。
- 改动：台身 32 Mesh（台面板 2.0×0.05×1.6 / 方管腿 ×4 0.05×0.74 / 地脚垫+螺杆 ×4 / 上围框 纵梁 1.79 + 端梁 1.49 / 下围框 / 下层搁板 1.76×1.48 / 台面橡胶垫 0.76×0.88 / 铭牌 / 玻璃托块+胶垫 ×2）+ 12° 后倾灯箱 26（底座 1.38×0.04×0.16 / 铰轴 φ0.032×1.38 / 背光面板 1.3×0.95×0.07 / 边框 ×4 0.04×0.10 / 靠板胶垫 ×2 / 加强筋 ×2 / 背部斜撑 ×2 长 0.724 倾 0.197 rad / 脚座 ×2）+ 待检玻璃 1.15×0.85×0.012（`待检玻璃组` 父 = 灯箱组，s0 0.00769 / sc 0.43269 / z′ 0.066，底 0.98 贴托块胶垫、背面贴靠板胶垫零间隙，idle 沿法向微动 ±0.006）+ 接料辊道 25（侧梁 ×2 / 辊筒 ×4 顶 0.92 = 台面 / 轴承盖 ×8 / 立腿 ×4 / 地脚垫+螺杆 ×4 / 下横撑 ×2）+ 电控柜与灯柱 17（踢脚 / 柜体 0.5×1.01×0.3 0.14~1.15 / 柜门 / 铰链 ×2 / 门锁 / HMI / 按钮 ×3 / 急停 / 铭牌 / 灯柱 1.15~1.548）= **101 Mesh 全命名**；导出 `igLightLayout`（缺配置兜底）/ `createIgLightTable`（`joints.panel` 面板 Mesh、`joints.glass` 玻璃组）；包络 `[−44.0,0,24.8]~[−41.2,1.9675,26.8]`；`main.js`/`test-ig-light.mjs` 14/14 兼容。
- 新守卫 `scripts/test-ig-light-table-detail.mjs` **259/0**（① 配置约定 34 / ② 布局 oracle 47 / ③ 旧缺陷留证 22 / ④ 直构 114 / ⑤ 源码约束 13 / ⑥ 变异 29，含甲 18° + 0.7 玻璃 + 2.2m 台 + 1.0 辊道 + 1.25 柜、乙 pos/top/topY 变异、还原复验）；旧 `test-ig-light` / `test-spacer-station` / `test-s4-insul` / `test-a2-process-chain` 未破坏。
- 全量 325/325；build `index-Cr0NisCN.js` 1,654.86 kB（gzip 511.88 kB）、three 851.62 kB（gzip 215.42 kB）；提交 `b806b31`；Pages run 50201978339 success；线上引用一致；`test:live` 5/5；文档已回填（audit 总表第 21 行 + 闸门 + 明细 / params §70 / provenance §9「第 1~21 轮」+ ig-light-table 行 / PROGRESS / memory）。

## 2026-12-18 09:20 拟真度审计 第 20 轮 · 铝框装配工位重构（USER 区 · 续「至少迭代 30 轮」）

- **第 20 轮 · 铝框装配工位 `spacer-station.js`（整文件重写 481 行）+ `equipment-config.js` `SPACER`（table/frame/rack/tools/glass 派生键，旧工具架落位 (1.5, 0.6) 改 (1.5, 1.15)、新增 `frame.innerW 0.6` / `innerInset 1.7`）**：旧实现 33 个自有网格全部无名；台腿顶 0.72 距台面底 0.84 悬空 0.12、与侧板 z 错位 0.14；铝框外条满长互压 + 角码三层互穿、内条无空腔；料架 3 片横置薄片互穿 1.1 m、探出 0.15、立柱 ±0.45 贯穿、底 0.60 距底梁顶悬空 0.52、无脚垫/槽位/挡杆；工具架立柱顶 0.50 距台板底 0.505 悬空 0.005、枪筒底 0.545 距台板顶 0.535 悬空 0.01、胶桶落地无盖；玻璃底 0.10 距垫块顶 0.06 悬空 0.04、x 0.90~2.20 与台互穿 0.40。
- 改动：装配台 26 Mesh（台面板/上围框 纵梁 ×2 2.44 + 端梁 ×2 1.64/下围框/下层搁板 2.48×1.68/台腿 ×4 0.05×0.74/地脚垫 ×4/地脚螺杆 ×4/橡胶垫 1.32×0.92/定位靠尺 ×2/铭牌）+ 台上铝框 12 件 + 料架 20 + 成品铝框 ×3×12 = 56 + 工具车 26（脚轮/脚轮叉/立腿/顶板/下层板/推手/胶枪托/丁基胶枪 5 件/胶桶/桶盖）+ 玻璃靠架 14（底座/托梁/胶垫/挡边/靠背立杆/横梁/胶垫/9° 玻璃）+ 操作侧 38 = **172 Mesh 全命名**；导出 `spacerLayout`（缺配置兜底）/ `addSpacerFrame`（旧调用方缺省 innerW/innerInset 兜底）/ `createSpacerStation`；包络 `[−42.2,0,22.96]~[−37.5088,1.5,27.33]`。
- 新守卫 `scripts/test-spacer-station-detail.mjs` **211/0**（① 配置契约 38 / ② 布局 oracle 55 / ③ 旧缺陷留证 16 / ④ 直构 66 / ⑤ 源码约束 12 / ⑥ 变异 24，含甲 2.8m 台 + 4 槽 186 Mesh、乙 12° + 1.2×0.8 框 172 Mesh、还原复验）；旧 `test-butyl-coater` / `test-frame-bender` / `test-molecular-filler` / `test-operator-console` / `test-ig-light` / `test-a2-process-chain` / `test-s4-insul` / `test-argon-filler` 未破坏。
- 全量 324/324；build `index-P3F2UqjD.js` 1,646.34 kB（gzip 508.32 kB）；提交 `38d8e57`；Pages run 50199718141 success；线上引用一致；`test:live` 5/5；文档已回填（audit 总表第 20 行 + 闸门 + 明细 / params §69 / provenance §9 / PROGRESS / memory）。

## 2026-12-18 08:50 拟真度审计 第 19 轮 · 操作侧附件重构（USER 区 · 续「至少迭代 30 轮」）

- **第 19 轮 · 操作侧附件 `operator-console.js`（整文件重写约 430 行）+ `equipment-config.js` `OPERATORCONSOLE`（console/station 两段，旧 `riserW 0.04` / `rearW 0.44` / `bury 0.02` 删除、新增 `headWInsetX 0.08`）**：旧实现被 23 台设备共用、全部网格 `.name` 为空；柜体直落地无地脚 + 踢脚外凸 0.01 + 斜面 −25° 反向倾斜（屏背对操作员）+ 台板悬空 0.020 + 屏埋入 0.0069 + 按钮悬空 0.0219 朝下 + 球灯距斜面 0.2366 无灯座 + 无柜门/铭牌/急停；按钮站薄底板无 flange/柱帽、急停黄底+红头整体埋盒内 0.046/0.030、启停仅凸 0.013、无铭牌/指示灯。
- 改动：HMI 操作台 26 Mesh（地脚 ×4/内缩踢脚/柜体/柜门/铰链 ×2/门锁/铭牌 + 24° 斜面朝 +Z 头宽 0.44：箱体/楔形侧封板 ×2/前后挡板/HMI 外框/触摸屏/按钮 ×3/急停/灯柱三件）+ 立柱式按钮站 12 Mesh（底板/法兰/立柱/顶帽/按钮盒/铭牌/急停/启停/指示灯座+状态指示灯）；急停按压 dz −0.022 唯一圆柱下沉复位弹回；导出 `consoleLayout` / `stationLayout`；38 Mesh 全命名；包络 操作台 `[−0.300,0,−0.240]~[0.300,1.1105,0.264]`、按钮站 `[−0.090,0,−0.090]~[0.090,1.244,0.148]`。
- 新守卫 `scripts/test-operator-console-detail.mjs` **242/0**（配置契约 28 / 布局 oracle 62 / 旧缺陷留证 11 / 直构 26+12 Mesh + 包络 + 急停 / 源码约束 18 / 变异 3 组含真实构建与还原复验）；旧 `test-operator-console` 114/0、`test-p2-provenance` 19/0、`test-a5-interlock` 15/0。
- 全量 323/323；build `index-BOwXk8C8.js` 1,637.64 kB（gzip 504.79 kB）；提交 `f3fab98`；Pages run 50197572398 success；线上引用一致；`test:live` 5/5；文档已回填（audit 总表第 19 行 + 闸门 + 明细 / params §68 / provenance §9 / PROGRESS / memory）。

## 2026-12-18 08:50 拟真度审计 第 18 轮 · 氩气充气机重构（USER 区 · 续「至少迭代 30 轮」）

- **第 18 轮 · 氩气充气机 `argon-filler.js`（整文件重写，约 560 行）+ `equipment-config.js` `ARGONFILL`（新增 `caster` 段、`base` 改梁系、`cabinet.door/face/tower/louver/plate`、`hoses.block/port/rail/lance`、`cylinders` 全件 + `rack/manifoldSeg/reducer/supply`）**：旧机实心底盘贴地 + 球形万向轮 r 0.05 半埋 + 柜底 0 与底盘互穿 0.12 + 面板厚 0.275 前凸 0.148、屏/按钮埋在面板内 0.1025 + 球灯半埋柜顶 0.007 + 直管软管插柜内 0.088、枪头悬空 0.44、枪高 0.48~0.63 + 气瓶探出底盘 0.115 + 汇流排沿 Z 不接两瓶、减压器悬空 0.065、瓶阀悬空 0.01。
- 改动：万向脚轮 ×4（总高 0.17）+ 前轮制动踏板 ×2 + 纵梁 ×2/横梁 ×2/台面板（顶 0.27）+ 柜体 0.27~1.53（柜门/铰链 ×2/门把/面板 0.54×0.72×0.012/屏 z 0.290/按钮 ×3/急停/铭牌/百叶 ×6）+ 灯柱底座/灯杆/三色灯段 ×3（1.86/1.92/1.98）/灯帽（顶 2.04）+ 分气块/接头 ×4/弯垂软管 ×4（Tube）/枪架/枪夹 ×4/充气枪 ×4（枪嘴尖 0.85）+ 40L 气瓶 ×2（r 0.115、总高 1.488）+ 固定架（立柱 ×2/横梁 ×2/抱箍 ×2/侧梁 ×4）+ 猪尾管 ×2 + 汇流排 φ0.04×0.84 沿 X + 减压器 + 压力表 + 供气软管 + 进气接头；导出 `argonLayout(cfg)`（约 90 键）；55 类 122 Mesh 全命名；包络 y 0~2.04、z 23.79~24.82。
- 新守卫 `scripts/test-argon-filler-detail.mjs` **137/0**（配置契约 14 / 布局 oracle 48 / 旧缺陷留证 10 / 直构 55 类 122 Mesh + 包络 + 关节 / 源码约束 9 / 变异 8 组含真实构建 w1.2 h1.4 wheelR0.07 与还原复验）；旧 `test-argon-filler` 31/0。
- 全量 322/322；build `index-B0iFrvc3.js` 1,631.14 kB（gzip 502.25 kB）；提交 `4781191`；Pages run 50194962036 success；线上引用一致；`test:live` 5/5；文档已回填（audit 总表第 18 行 + 闸门 + 明细 / params §67 / provenance §9 / PROGRESS / memory）。

## 2026-12-18 08:35 拟真度审计 第 17 轮 · 立式理片笼重构（USER 区 · 续「至少迭代 30 轮」）

- **第 17 轮 · 立式理片笼 `harp-rack.js`（整文件重写）+ `equipment-config.js` `HARP`（新增 caster/base/post/top/roller/rod/glass/pedal/slotTag/plate + 4 配色）**：旧笼实心基座板 (W+0.2)×0.12×0.9D 占满占地无脚轮；仅 2 立柱均 z=0、顶梁 1 根 z=0；「PVC 斜杆」实为 0.04×H×0.92D 整片隔板（槽距 1.84 倍）把槽封死且与顶梁脱开；滚轮 r 0.04 @ y 0.16（顶 0.20）而玻璃底 0.275 悬空 0.075 m，无轴无座；脚踏为方块 @ y 0.10 悬空 0.07 无连杆；全部未命名。
- 改动：万向脚轮 ×4（轮/叉板 ×2/叉顶板/转盘/轮轴，总高 0.17 = 0.12+0.01+0.012+0.028）+ 底架纵梁 ×2/横梁 ×2/滚轮托梁 + 立柱 ×4（x ±1.56、z ±0.42，底 0.27）+ 顶框横梁 ×2/纵梁 ×2 + φ30 斜置分隔杆 ×(cols+1)（rodLen 1.8833、rodTopZ −0.365、rodBottomZ −0.1029）+ 尼龙滚轮 ×cols/轴/支架 ×2 每槽（rollerY 0.32、rollerTop 0.355）+ 占位玻璃（glassY 1.2031、glassZ −0.2067、glassLowestY 0.355 = 轮顶零间隙、背面法向 off 0.025 靠杆）+ 槽位编号牌 ×cols + 设备铭牌 + 脚踏锁定（踏板座/轴/臂/踏板 @ padCenterZ 0.64 / 制动臂 ×2 @ x ±1.605 / 拉索 4 点 Tube）；导出 `harpLayout`（74 键）；24 类 86 Mesh（cols 6）/ 72 Mesh（cols 4）全命名。
- 新守卫 `scripts/test-harp-rack-detail.mjs` **100/0**（配置契约 11 / 布局 oracle 34 / 旧缺陷留证 7 / 直构 24 类 86 Mesh + harp-ig-pair 72 / 源码约束 / 变异 5 组含真实构建）；旧 `test-harp-rack` 35/0、`test-ambient-tag` 67/0、`test-vwash-detail` 126/0、`test-coord-consistency` 16/0 仍过。
- 全量 321/321；build `index-0O8Wto1W.js` 1,621.20 kB（gzip 498.10 kB）；提交 `c23d653`；Pages run 50193434869 success；线上引用一致；`test:live` 5/5；文档已回填（audit 总表第 17 行 + 闸门 + 明细 / params §66 / provenance §9 / PROGRESS / memory）。

## 2026-12-18 08:25 拟真度审计 第 16 轮 · 立式清洗干燥段重构（USER 区 · 续「至少迭代 30 轮」）

- **第 16 轮 · 立式清洗干燥段 `vertical-washing.js`（整文件重写）+ `equipment-config.js` `VWASH`（新增 `base`/`pump` 段、`pinch`/`rinse`/`guide`/`tank`/`cabinet` 重写、`conveyor`/`brush`/`air` 增键、`tower.colX` 4 位）**：旧段立柱 z ±0.55 落在 0.9 宽基座板（半宽 0.45）外悬空 0.04 m、仅 2 根立柱东端悬臂 3.5 m；输送轮无轴/轴承座；刷辊电机底 1.77 距刷辊顶 1.75 空 0.02 m；上缘夹送轮 z 0.1/y 2.05 轮底 2.0 距玻璃顶 1.9 空 0.10 m、轮内面距玻璃面 0.075 m（悬空不夹）且旧 `rotation.x=π/2` 与主循环 `rotation.z` 合成 `Ry(−θ)·Rx(π/2)` 绕 Y 翻转不滚动；喷淋竖管 0~1.2 自地面起、3 喷嘴仅覆盖玻璃下半；水泵为 0.24 方块底 0.23 悬空；风刀与风机箱间空 0.93 m 无风道；导向轮悬空；水箱无液位/排水；电控柜缺柜门/铰链/门把/铭牌且三色灯悬空 0.06 m；大量构件未命名。
- **改**：导出 `vwashLayout(cfg)`（roller/blob 全派生）+ `coilGeometry`（CatmullRom → TubeGeometry 真螺旋）；底架边梁 ×2（5.9×0.12×0.14 @ z ±0.55 全承接立柱）+ 横梁 ×4（1.24 跨接）+ 调整地脚 ×12（离地 0.02）；输送轮轴 ×10 + 轴承座 ×20；刷辊上轴承座 ×6（1.75~1.83）+ 电机落座 1.83；夹送轮 ×12 骑玻璃顶缘（z ±0.018、y 1.938 = 1.9 + 0.05 − 0.012，底 1.888 实压）+ 几何 `rotateX(π/2)` 固化轴向 Z + 叉架 ×12 + 轮轴 ×12 + 真螺旋压紧弹簧 ×12（3 圈 高 0.03）+ 单悬梁 5.2×0.08×0.12 + 横担 ×2 + 吊杆 ×4；喷淋竖管 ×2 全高 0.35~1.97 + 喷嘴 ×10（5/侧 0.55~1.65 窄口朝玻璃）+ 上横管 0.64 + 下引管 1.03 + 泵出水管；水泵泵座/泵体/联轴器护罩/底脚/电机；风刀分配箱 1.13×0.10×0.36 + 供风立管 0.83 m 接风机箱底 2.73；门架立柱补至 4 根；导向轮支臂 ×4 + 立柱 ×4；水箱液位管 + 排水阀 + 手轮；电控柜柜门/铰链 ×2/门把/铭牌/触控屏外移 11 mm/信号灯座（三色灯落座顶）= **58 类 196 Mesh 全命名**；`createVerticalWashing` 返回 `{ root, joints: { rollers, brushes, glass, fan, pinch } }` 接口不变。
- **守卫**：`scripts/test-vwash-detail.mjs` **126/0**（配置契约 15 + `vwashLayout` 独立 oracle 38 + 旧缺陷留证 11 + node 直构 58 类 196 Mesh 逐件 + 源码约束 9 + 构造输入变异 7）；旧 `test-vwash-provenance` 18/0、`test-edge-defilm` 17/0、`test-operator-console` 114/0 仍过。
- **闸门**：`test:all` **320/320**；build `dist/assets/index-XuAaJPVm.js` 1,615.57 kB（gzip 495.88 kB）；提交 `7daf2ff` 推送 main；Pages success（run 50191818666）；`test:live` 5/5。
- **文档**：`docs/fidelity-audit-2026-12-17.md` 追加第 16 行与明细+闸门、params §65、provenance §9、本日志。
- **下一步**：第 17 轮（中空/夹胶转序设备、操作台、理片笼、氩气填充机、间隔条工位、桥吊/原片吊、激光打标、修边机、上下片车、检测台、工位人员、过渡辊道、环境细节等）。

## 2026-12-18 08:15 拟真度审计 第 15 轮 · AGV 充电站落位重排与构件补全（USER 区 · 续「至少迭代 30 轮」）

- **第 15 轮 · 充电站 `agv-charger.js`（整文件重写）+ `factory-layout.js` `AGVCHARGER`（geom 改 + 新增 `detail` 段）**：旧站挤在落位点 (-45,-25)：机柜立在北道车道正中与 AGV-02 起点车体互穿、并与壁挂 lc-06 重叠 0.3 m；2.2 m 宽 × 0.16 高台西压减速带 0.275 m、东压参观通道 0.75 m、台高 = 车底 0.16（轮半径 107%，整轮陷入）；无基座/柜门/铰链/门把/百叶/急停/铭牌/警示牌/吊环/枪座，枪为直盒、缆穿柜悬空、旧插针穿下托 0.045 m。
- **改**：8 mm 齐平充电位板 0.9×1.6 @ 中心 (-45.24,-25)（让减速带 0.135 m / 通道 0.14 m）+ 电极条 ×2 铜 0.8×0.04×0.008 @ z ±0.46（顶 0.016、外缘 ±0.48 < 驱动轮内缘 ±0.515）+ 警示边框 ×8 + 引导线 ×2；机柜移 (2.3,-2.0) → 世界 (-42.7,-27.0)（基座南 -26.72 在标线带北缘 -26.5 以北 0.185 m、基座西 -43.18 在通道东缘以东 0.17 m、距堆场标线东缘 1.82 m，与 lc-06 分离 1.55/1.65 m）；补基座/柜体/背板/柜门/铰链×2/门把/百叶×6/数显屏/急停/铭牌/警示牌+闪电标/吊环×2/三色灯×3/枪座(背板+下托+上钩)/枪头/握把/插针/出线护套/弯垂缆(CatmullRom Tube 5 点)/出线接头/防撞柱×2+反光带 4+柱帽 2 = **33 类 54 Mesh 全命名**；导出纯函数 `chargerLayout(cfg)`，`createAgvCharger` 返回 joints 接口不变。
- **守卫**：`scripts/test-agv-charger-detail.mjs` **121/0**（配置契约 + 纯函数 oracle + 净空校核 + 旧缺陷留证 + node 直构逐件/几何/朝向 + 源码约束 + 构造输入变异 7 条）；旧 `test-agv-charger` 20/0、`test-ambient-tag` 67/0、`test-coord-consistency` 16/0 仍过。
- **闸门**：`test:all` **319/319**；build `dist/assets/index-Cq00yfOs.js` 1,607.27 kB（gzip 492.73 kB）；提交 `8c29f51` 推送 main；Pages success（run 50190216713）；`test:live` 5/5。
- **文档**：`docs/fidelity-audit-2026-12-17.md` 追加第 15 行与明细+闸门、params §64、provenance §9、本日志。
- **下一步**：第 16 轮（立式清洗夹送轮 / 中空-夹胶转序设备 / 操作台等）。

## 2026-12-17 18:07 拟真度审计 第 14 轮 · 下片机械手吸盘架真空回路（MP-11 同构）（USER 区 · 续「至少迭代 30 轮」）

- **第 14 轮 · 下片台 `edge-down.js`（+ `EDGEDOWN.manipulator.vac` / `frameH`）**：吸盘架只有 6 只单层碗 + 1 根无名软管（整根在玻璃下方 y −0.58~−0.12、距接头 0.530 m）。补真空回路：内层支撑杯 6 + 吸盘杆 6（杯顶 −0.02 穿架至管心 0.051）+ 每行沿 X 支分配管 2（长 0.42 @ z ±0.135）+ 沿 Z 真空总管 1（长 0.37 @ x −0.235）+ 每行独立气阀 2（红旋钮）+ 真空压力表（表盘/表圈/红针 @ (−0.235, 0.255)）+ CatmullRom 真空软管（总管北端 → 架背面 → 跨北端面 z −0.553，顶点最低 y 0.031 > 架顶 0.025）；组名 `吸盘架真空回路`，23 meshes 全命名；导出 `manipVacLayout(m)`，外层碗与内层杯/杆同源消费。总管/表全在 x<0 避开悬臂梁端。
- **守卫**：`scripts/test-edgedown-vacuum.mjs` **108/0**（配置契约 + 纯函数 oracle + 挪旧软管缺陷留证 + node 直构 23 件逐件/几何/朝向/TubeGeometry 顶点采样 + 源码约束 + 构造输入变异 2 组）；反向自证 4 变异体全杀（8/12/3/4 红），还原 sha256 一致；旧 `test-edge-down` 62/0、`test-edgedown-rack` 41/0 仍过。
- **闸门**：`test:all` **318/318**；build `dist/assets/index-DBa2rfnk.js` 1,599.90 kB（gzip 490.10 kB）；提交 `1b0af98` 推送 main；Pages success（run 50027918988）；`test:live` 首跑冷缓存 Timeout → 重跑 5/5。
- **环境坑**：本机 DNS 把 github.com 解析到 20.6.7.17 无法连通（api.github.com 正常）；`git -c http.curloptResolve=github.com:443:140.82.112.3 push origin main` 可正常推送。
- **文档**：`docs/fidelity-audit-2026-12-17.md` 追加第 14 行与明细+闸门、params §63、provenance §9、本日志。
- **下一步**：第 15 轮（立式清洗夹送轮 / 中空-夹胶转序设备 / AGV 充电站等）。

## 2026-12-17 19:30 拟真度审计 第 13 轮 · 真空辊压机压辊端轴承座/压紧调节机构 + 龙门/加热管/温度牌避让（USER 区 · 续「至少迭代 30 轮」）

- **第 13 轮 · 真空辊压机 `vacuum-press.js`（+ `VACPRESS.press` 段）**：压辊每端补轴承座（0.22×0.26×0.10 @ 辊心 −0.20、z ±1.15）+ 端盖（z ±1.2075）；压紧调节门架（立柱 2 + 顶板）+ 压缩弹簧 4 环×2 端（InstancedMesh count 8）+ 丝杠（顶 0.458 穿顶板入轮毂）+ 六角锁母 + 手轮（轮毂 + Torus 轮缘 + 3 轮辐）；材质 `press/pressWheel`；导出纯函数 `pressAdjustLayout(p,r)`；压辊架组 +33 meshes 全命名。
- **净空修复**：`rig.postX 1.55→1.92 / postZ 1.25→1.31 / postH 2.4 / post 0.14`（旧内侧面 1.48/1.18 对行程 ±1.7 + 横梁半宽 1.20/0.07 侵入 0.29/0.02；新净空 0.08/0.04，与电控柜净空 0.17、真空泵 0.37）；`heater.tubeGap 0.16→0.20`（旧上管底 1.558 低于横梁顶 1.57 干涉 12 mm，新净空 30 mm）；温度牌 `indZ = len/2+0.16` 让开端盖；手轮顶 world 1.985 < 顶梁底 2.24、轮缘与管端 z 净空 28 mm。
- **守卫**：`scripts/test-vacpress-press.mjs` **73/0**（配置契约 + 纯函数 oracle + 龙门/加热管/温度牌净空 + 缺陷留证 + node 直构逐件/IM 8 实例 + 源码约束 + 构造输入变异 3 组）；旧 `test-vacpress-holes` 25/0、`test-vacuum-press-heater` 42/0 等全过。
- **闸门**：`test:all` **317/317**；build `dist/assets/index-DWNV5oTi.js` 1,596.58 kB（gzip 489.01 kB）；提交 `1f4057a` 推送 main；Pages success（run 50025600576）；`test:live` 5/5。
- **文档**：`docs/fidelity-audit-2026-12-17.md` 追加第 13 行与明细+闸门、params §62、provenance §9、本日志。
- **下一步**：第 14 轮（下片机械手真空回路：吸盘杆/内层支撑杯/真空分配管/每行独立气阀/真空压力表，参照 MP-11）。

## 2026-12-17 18:15 拟真度审计 第 11~12 轮 · 空压站构件补全 + 汇流台分段辊/驱动/传感器（USER 区 · 续「至少迭代 30 轮」）

- **第 11 轮 · 空压站 `air-station.js`（整文件重写，97 meshes 全命名）**：对照 TSG 21「储气罐须设安全阀+压力表」补全——每罐安全阀 3 件（阀体/阀帽/排放管，y=`domeTopY+0.04`）+ 压力表 4 件（接管/表壳/表盘 @ `0.2+tankH*0.7`，z=`tankFaceZ+0.06`）+ 排污阀 4 件 + 铭牌；空压机控制器面板+运行/故障指示灯 2+散热百叶 IM 6+进气过滤器 2+排气立管/支管（接 x=0 干管高 1.3）；机房勒脚/门把/进风百叶 IM 10/铭牌；冷干机电子排水器+压力表 4 件+散热百叶 IM 5+冷凝风机；过滤器排水阀 3+中间滤筒压差表 2 件；出气截止阀 4 件（红手轮）；旧 stub 已删。守卫 `test-airstation-detail.mjs` **54/0**；旧 `test-air-station` 8/0、`test-air-station-t174` 仍过。
- **第 12 轮 · 汇流台 `merge-table.js`（整文件重写，`MERGE_TABLES[0]` 加 `segs:3, segGap:0.04`）**：6 m 整根长辊→分段短辊 3 段×6 排=18 根（`segLen=1.9733`，段间 0.04 m 缝）；玻璃 `y=topY+0.01` 落辊顶（修旧 `+0.02` 浮空 1 cm）；护栏立柱 6（`postH=0.175`，自 0.82 到 0.995，顶 1.045 > 玻璃顶 0.940）；支腿 8（4 角+4 中段）；减速电机+链罩（x=−3.22/−3.07 相接）；对射光电传感器+反光板（z 0.725/−0.749，距 1.47）；铭牌。守卫 `test-mergetable-detail.mjs` **37/0**；旧 `test-merge-table` 7/0。
- **判据**：2 新守卫共 **91 断言** 全绿（独立 oracle + node 直构逐件/逐实例 + 旧缺陷值留证 + 构造输入变异：tankH/tankR/roomD/roomW/filters.count/spacing 与 width/depth/rows/segs/segGap/glassCount）。
- **闸门**：`test:all` **316/316**；build `dist/assets/index-3JaqgBU9.js` 1,593.65 kB（gzip 487.97 kB）；提交 `a6028c0` 推送 main；Pages success（run 50023660061）；`test:live` 5/5。
- **文档**：`docs/fidelity-audit-2026-12-17.md` 追加第 11/12 行与明细+闸门、params §61、provenance §9、本日志。
- **下一步**：第 13 轮起（真空压机压辊架压紧调节机构、下片机械手真空回路、立式清洗夹送轮等）。

## 2026-12-17 17:50 拟真度审计 第 1~10 轮 · 设备设施对照真实世界核查（USER 区 · 用户「搜索资料，全面核查所有设备设施与真实世界物品的拟真度，并改进，至少迭代 30 轮」）

- **范围**：逐模块对照专利/厂商样本/行业文献与 `modeling-provenance.md`，10 轮 11 个源码/配置（quench-section / edging-machine / cutting-machine / break-table / edge-down / edge-defilm / vacuum-press / scrap-bin / cooling-tower / water-plant / equipment-config）+ 10 个新守卫。
- **改动要点**：① 急冷段段间法兰+拉紧杆；② 磨边压紧辊轴承座/丝杆/手轮（修旧辊底悬空 0.19 m）；③ 切割机浮动刀杆真螺旋压簧 `makeCoilGeo`+导杆+滚花螺母+导向轮；④ 掰片台气孔 12→>400 均布 IM 避让顶杆；⑤ 下片 A 架平板托垫→聚氨酯滚棒（MP-12 与 DOWNTABLE 9 键一致，修旧悬空 0.45 m）；⑥ 除膜带整面 83%→立边条带 17% + 磨轮下轴承座 + 滑座/丝杆/手轮；⑦ 真空压机台面吸附孔 15→616 方阵 IM（占面 9.7%→83.5%）；⑧ 废料箱封口板→真开口+碎玻璃堆 IM 26+压筋/推手/转向盘；⑨ 冷却塔驱动链+护网环 3/栅 6+检修梯 2/9+护笼 3/5+补水/浮球/溢流；⑩ 水处理站加药 7 件+池顶走道 2 道（横条 IM 26/道）+护栏+液位标尺刻度 5。
- **判据**：10 新守卫共 **306 断言** 全绿（oracle 独立复算 + 构造输入变异 + 缺陷留证 + node 直构逐件/逐实例）；`test:all` **314/314**（前 5 轮后 309 → +5）。
- **闸门**：build `dist/assets/index-Bi75_uAY.js` 1,587.22 kB（gzip 485.75 kB）；提交 `0f225eb` 推送 main；Pages success；`test:live` 5/5（首跑冷缓存 1/4 败 → 重跑 5/5）。
- **文档**：`docs/fidelity-audit-2026-12-17.md`（总表+逐轮明细）、params §60、provenance §9、本日志；`quench-section.js` 行尾统一 LF（diff 1350→70 行）。
- **下一步**：第 11~30 轮继续（空压站、汇流台、真空压机压辊架、下片机械手真空回路、立式清洗、转序设备、AGV 充电站、操作台、理片笼、氩气填充、间隔条、桥吊、激光打标、修边机、上片车、检测台、人员、过渡辊道等）。

## 2026-12-17 15:05 第 11 轮 · 成品区重构为落地式立式玻璃靠架（USER 区 · 用户点名「玻璃架和玻璃架上放置的玻璃都是错的…成品区域也不是这样叠摞放置的」）

- **问题**：成品区是「3 层牛腿横梁货架 + 每库位 1 垛（木托盘 + 5 片沿厚度 20mm 叠排 + 缠绕膜 + 护角 + 打包带 ×4）」，与玻璃深加工厂真实成品库不符。真实形态 = **落地式 L 型立式玻璃靠架**（底框 + 后倾靠背 + 侧斜撑），玻璃**单片立放**、片间四角 EVA 垫块、前挡柱限位、通长托梁承托，无托盘/膜/护角/打包带。
- **实现（4 源码 + 1 守卫 + 1 探针）**：`factory-layout.js` `rack` 新 schema（`rows/xPos` 2×6、`tiers:3`、`segPitch:1.6`、`backTilt:0.10`、`depthZ:0.475`、`frame{len 5.0/h 2.30/depth 0.95/rail 0.08/baseY 0.06/backFaceZ −0.30/backRail 0.06×2/tray 0.06×0.42/stop 0.28×0.05×6}`、`ratedKgPerSeg 400`）与 `pack` 新 schema（`n:5/w:1.5/t:0.008/gap:0.06/padSize,T:0.05/padInset:0.08/floorY:0.16/gh/faceDensity`；删 `pallet/film/corner/strap`）；`sim/finished-rack.js` 重写（`backPlaneOf/segCentersOf/sheetFootprint/segSheetRows/segPadRows/rackFrameRows/segLoadKg/rowClearance` + 14 类 24 行判据）；`factory/finished-goods.js` 架体段重写（12 座 × 3 段 × 5 片立放，6 类构件走 `rowsIM` + 托梁单 Mesh + 片/垫 IM + 标签，几何 12 套）；`fx/finished-carry.js` 36 槽（y=0.16 单层、x 18 位、z 2 排）、`slotPool` 最近列心。
- **判据**：`test-finished-carry.mjs` 6.1/6.3/L2/7.1~7.5 全段改写 —— 14 类判据基准 0 失败、**28 变异体 28/28 首败归因互异覆盖 14 类**、三品种荷载手算一致（168.75 / 253.125 / 366.0 kg）、7.3b node 真构造 Box3 7 类（托梁顶 0.160 = floorY、末片顶背角贴 `z(y)`、前挡柱净隙 25.3mm、横档前表面、整架包络）、建模消费与无旧残留、文档 §59 + 第 11 轮。`probe-finished-rack.mjs` 重写（新对象名、`limitGeo===12`、新机位）。
- **口径**：靠背接触平面以最高片（1.6m）顶背角贴 `backFaceZ=−0.30` 为唯一基准 `z(y)=backFaceZ+(yTopMax−y)·tanθ`；托梁顶 = 片底 = `floorY`；配置缺 `pallet/film/corner/strap` 四字段断言不存在（fail-closed）；额定 400kg/段 与旧 §36 的 500kg/库位不可互引。
- **闸门（2026-12-17 收口实跑）**：全量 `test:all` **304/304**；`test-finished-carry` **164/0**；`probe-finished-rack.mjs` 本地 **41/0**（截图 1,469,287 B）；build `dist/assets/index-44vpToZ6.js` 1,572.84 kB（gzip 482.02 kB）；9 机位截图 `tmp-r10/new-*.png`。线上：推送 `origin main` `1274bb5..a8ff58e`；GitHub Pages `Deploy to GitHub Pages` run **50000113055**（head `a8ff58e`）→ **completed / success**；线上入口引用 `assets/index-44vpToZ6.js`，入口 / 主包 / three 三文件与本地 `dist/` `cmp` 逐字节一致（主包 1,572,844 B sha256 `946864bc…`、three 851,606 B sha256 `e2e1a560…`）；`npm run test:live` **5 通过 / 0 失败**（标题 / canvas 1440×810 / `__SCENE__` object / 帧异常 0 / PAGEERROR 0）。

## 2026-12-17 13:40 第 10 轮 · 收尾：9 个提交推送 + GitHub Pages 部署验证（USER 区 · 用户「迭代至少10轮后给出预览地址」收尾）

- **推送**：`origin main` `556da2c..2b68caf`（第 1~9 轮累计 9 个提交，含 Round 9 `2b68caf` 贴面柔边）。
- **Pages**：Actions `Deploy to GitHub Pages` run **49983616077**（head `2b68caf`）→ **completed / success**。
- **线上核对**：入口 `https://ywtlong.github.io/glass-factory-twin/` 引用 `assets/index-C0et2nGU.js`；线上主包下载后 `cmp` 与本地 `dist/assets/index-C0et2nGU.js` **逐字节一致**（1,573,678 B，sha256 `9d81e638…`）。
- **test:live**：**5 通过 / 0 失败**（标题 / canvas 1440×810 / `__SCENE__` object / 主循环帧异常 0 / PAGEERROR 0）。
- **坑（如实）**：前两次 `npm run test:live` 在 `page.goto … waitUntil:'load'` 60s 超时（部署后 CDN 冷缓存：直连下载 index 13.3s、three 17.8s；本机 `HTTP_PROXY` 为空故 Chromium 直连）；第三次通过。哨兵在部署后冷启动阶段需重试。
- **收尾**：本地预览服务（5291 新构建 / 5292 旧构建）停止；哨兵生成的 `docs/screenshots/verify-live-live.png` 已删（不入库）。

## 2026-12-17 13:25 贴面柔边 · 地面油污/积水贴面程序化 alphaMap 径向柔化（USER 区 · 用户「迭代至少10轮后给出预览地址」第 9 轮）

- **问题（DT-208 完成记录「未做」项）**：`src/factory/floor-stains.js` 的 5 张油污/积水贴面是「纯色椭圆、边缘生硬」—— 椭圆边界处 alpha 从 0.82 直接跌到 0（硬边），未挂 alphaMap。真实地坪上的油渍/水渍边缘是渗散的，不该有刀切一样的轮廓。
- **实现（改 1 源码 `floor-stains.js`，零几何 / mesh 增量 0 / 仍 1 IM / 5 实例）**：新增 `STAIN_EDGE`（base 0.86 / amp3 0.05 / amp5 0.03 / band 0.40）与导出 `stainAlphaAt(u, v)` —— 边界半径 `edgeR = base + amp3·sin(3θ+0.7) + amp5·sin(5θ−1.3)`（3/5 次谐波打破正圆），`smoothstep((edgeR − r)/(edgeR·band))`；`makeStainAlphaTexture()` 128×128 canvas 灰度写 RGB → `THREE.CanvasTexture`（`colorSpace = NoColorSpace`、ClampToEdge、单例 `_stainAlphaTex`；node 无 DOM 返回 null）；`createFloorStains` 内 `material.alphaMap = softEdge; material.needsUpdate = true`。**只补「形状」**：颜色/粗糙度/金属度/opacity 仍来自 `oil_stain` 槽描述符（`test-pbr-consumption` 48/0 无回归）。从 ~0.52R 实心渐变到边界（0.86±0.08）归零。
- **判据与证据**：守卫 `scripts/test-floor-stain-soft-edge.mjs` **37/0** —— ① 源码结构（仍走 `createThreeMaterial('oil_stain')` / 无 DOM 降级 / 单例 / 128 / 挂载 alphaMap / 无外部贴图与色字面量）；② 曲线数值（中心=1、r=1.05 全角度=0、r=0.97 ≤0.02、r=0.50 ≥0.9、16 角度单调不增、过渡带径向宽 ≥0.15、r50 起伏 ≥0.04）；③ 反向自证 S1~S5（硬边/全零/线性 1−r 伪实现归因互异）；④ 4 个源码内存变异体 C1~C4 + 恒空判红；⑤ node 冒烟。真机探针 `scripts/probe-floor-stain-soft-edge.mjs`：改前基线（旧 dist `index-BVKdiSco.js`）**21 通过 / 22 失败（0/5）** → 改后 **43/0（5/5）**。每实例 6 条剖面：peak≥1.5、f=0.45≥1.0、f=0.85≤0.25×peak、f=0.90≤0.20×peak、边界环 f=0.95/1.0/1.05 绝对差 ≤0.6/0.4/0.3、过渡带 f05−f50≥0.12。
- **踩坑**：① 初版以 `interior=mean(f=0.15,0.30)` 归一 ⇒ #2 水渍 / #4 油渍假红（底面径向明暗带把「与内部比」带偏，`#2 f=0.75=0.91`、`#4 f=0.45=0.54`）；改**以剖面峰值 peak 归一**测外沿两环 + 过渡带，新构建 f=0.85 比 ≤0.036 / f=0.90 ≤0.002 / 带 0.15~0.55，旧构建 0.531~0.885 / 0.600~0.906 / 全 0.10，同判据双向分离；② 探针首跑 `FR.indexOf(0.92)` undefined 崩溃（步长 0.05 无 0.92）⇒ 判据点改 0.95/1.0/1.05。
- **闸门**：build `dist/assets/index-C0et2nGU.js` 1,573.67 kB（gzip 482.22 kB，+0.73 kB）；全量 `test:all` **304/304**（303 + 1 新守卫）。
- **未做（如实）**：贴面仍单色（柔边只补形状，未加颜色噪声/纹理）；未部署（收尾轮统一 push / 等 Pages / `test:live`）。

## 2026-12-17 12:20 纪律 E 全表收口 · PBR 12 槽消费台账守卫 + 过时文档同步（USER 区 · 用户「迭代至少10轮后给出预览地址」第 8 轮）

- **问题**：第 7 轮只钉了 `glass_coated` / `aluminum` 两槽的落地；12 槽中已消费 vs 零消费的边界无守卫（有人删掉一处 `createThreeMaterial` 或新增未登记消费，只有零散断言，没有全表判据）。同时三份文档仍写着「`concrete_floor` / `aluminum` / `glass_coated` 三槽仍零消费」（`CONVERGENCE-2026-12-08.md` / `STATUS.md` / `modeling-fidelity-review-2026-12-07.md`），与代码现状不符。
- **实现（零产品源码改动，只改 1 守卫 + 3 文档）**：`scripts/test-pbr-slots-consumption.mjs` 新增 ⑥ **全表审计**（40 → **59/0**）—— ① oracle 用 `MATERIAL_SLOTS`（不手抄 12 槽名）断言恰 12 槽；② 全 `src/**` 剥注释扫描 `createThreeMaterial('slot')`：消费槽全集 === 台账（`glass_coated` → `edge-defilm.js`；`aluminum` → `butyl-coater.js` + `frame-bender.js`；`oil_stain` → `floor-stains.js`），每槽文件清单精确相等；③ 其余 9 槽白名单 + 零消费理由（非空 ≥12 字，`concrete_floor` 须写明「降级」），消费 ∪ 零消费 = 12 且不交；④ 未知槽名调用判红、扫描非空集合前置断言；⑤ 3 个内存变异体（删调用 / 换槽 / 新增未登记消费）+ 恒空反证。**真源码变异**：`floor-stains.js` 的 `oil_stain` 改 `glass` → 守卫 **53/5 红**（消费槽全集 / oil_stain 清单 / 零消费白名单 / A2 靶点 / 变异体全杀）→ 还原（sha256 `b8ec9b0b…` 一致）→ 59/0。注：A2 首版变异 `from` 命中了注释里的调用串（`replace` 只替换首处）导致未被抓 —— 改指向真实调用行后判红。
- **文档同步（原文不改写、仅尾部追加；STATUS 表按「验收句补齐记录」追加一行）**：`CONVERGENCE-2026-12-08.md` 尾加「附：后续更新（第 7～8 轮）」—— 仅 `concrete_floor` 仍零消费；`STATUS.md` 验收句补齐记录加 2026-12-17 行（glass_coated / aluminum 已接入、59/0）；`modeling-fidelity-review-2026-12-07.md` 尾加「后续更新」。`docs/authenticity-params.md` §57 已在第 7 轮落盘。
- **闸门**：全量 `test:all` **303/303**（守卫计数 59 含在 303 内）；零 src 改动 ⇒ 未重新 build（沿用 `index-BVKdiSco.js`）、未部署（收尾轮统一 push / 等 Pages / `test:live`）。
- **未做（如实）**：`concrete_floor` 仍零消费（接现有地坪会降级，不接）；9 个零消费槽的理由仅登记在守卫台账与文档，未立项逐一接线。

## 2026-12-17 12:15 材质单一事实源 · PBR 材质槽产品侧接入 `glass_coated` / `aluminum`（USER 区 · 用户「迭代至少10轮后给出预览地址」第 7 轮）

- **问题（纪律 E 缺陷 · 建模复核第一优先）**：`src/core/pbr-materials.js` 12 槽里有 3 槽产品侧零消费（`concrete_floor` / `aluminum` / `glass_coated`，唯一消费者是守卫）⇒ DT-208 验收句「玻璃/金属/…」并未真正达成却标完成。设备层仍各自写 `new THREE.MeshStandardMaterial({ color, metalness, roughness })` 字面量（Low-E 除膜机玻璃、丁基胶涂布机铝框、铝框折弯机铝条），同一材质语义分散在设备文件里。
- **实现（3 设备文件，零几何 / 零新增模块 / 零 main.js 改动）**：`edge-defilm.js` `mats.glass` → `createThreeMaterial('glass_coated')`（删自写 `MeshStandardMaterial` 与 opacity/metalness/roughness 字面量）；`butyl-coater.js` `mats.alu`、`frame-bender.js` `mats.alu` → `createThreeMaterial('aluminum')`；各补 1 行 import。`mats.edge`（除膜带）、`mats.corner`、`mats.butyl` 等其它材质不动。
- **口径裁决**：① 设备配置色（`DEEDGE.glass.color 0x9fc4dc` / `BUTYLCOAT.work.color 0xb8c2cc` / `BENDER.strip.color 0xb8c2cc`）与描述符色（`0xdfeef2` / `0xb4b9bd`）不一致 ⇒ 以描述符为唯一事实源，设备侧不再引用这些色作材质（配置字段保留，现有 `test-butyl-coater` / `test-frame-bender` 仍断言其为 number）；② `glass_coated` 的 `transmission 0.62` 无需改档位代码 —— `createGlassRefractionToggle`（main.js:849）建在全厂装配前、`apply()` 在后，自动扫到该材质并纳管（实测 `__GLASS_REFRACTION__.stats().materials=80`，low 档 0 / 拨到开档精确还原 0.62）；设备侧**不写档位判断**（档位单一事实源在 `fx/glass-refraction.js`）；③ `mats.glass.clone()`（`addGlass` 两处 clone）保留 `pbrSlot`（three `Material.copy` 对 `userData` 做 JSON 深拷贝）⇒ 真机 glass_coated 网格 = 1 而非 3。
- **真机探针（重写 `scripts/probe-pbr-slots.mjs`，只读 + 拨档复原）**：改前基线（旧 dist `index-ljRhDd2j.js`）**2 通过 / 7 失败**（glass_coated / aluminum 均 0 网格）→ 改后 **14/0** —— oil_stain 无回归（1 mesh / 5 实例）；aluminum 20 mesh / 25 实例（丁基胶 8 + 折弯机 12/17）、uniqueMats=1；glass_coated 1 mesh、材质 color `#dfeef2` / metalness `0.18` / roughness `0.07` 全量 === 描述符；transmission 当前档 0、拨到开档 0.62、复原回读一致；`grStats.materials=80`；PAGEERROR 0。
- **守卫（新建 `scripts/test-pbr-slots-consumption.mjs` 40/0）**：B1 恰 1 条 bridge import / B2 恰 1 条 `key: createThreeMaterial('slot')` / B3 禁止 `key: new THREE.XxxMaterial` / B4 禁止把描述符色字面量抄进设备文件；② 假槽防护（bridge 才写 `userData.pbrSlot`，`src/factory` 零赋值）；③ 映射层行为（physical/standard、字段逐项、userData、clone 保留、每次新实例）；④ 档位闸门（同一材质多引用不重计、关 0 开 0.62、aluminum 不受影响）；⑤ 5 个内存变异体归因互异 + 干净样本 + 恒空判红 + 注释不误报。**真源码变异**：`edge-defilm.js` 换回旧 `MeshStandardMaterial` → 守卫 **32/6 红**（退出码 1）→ 从改后存档还原（sha256 `2e3f5f75…` 一致）→ 40/0。
- **闸门**：build `dist/assets/index-BVKdiSco.js` 1,572.94 kB（gzip 481.62 kB）；全量 `test:all` **303/303**（302 + 1 新守卫）；未部署（收尾轮统一 push / 等 Pages / `test:live`）。
- **未做（如实）**：`concrete_floor` 槽仍零消费（地坪接入会降级，保留）；`mats.edge` / `mats.corner` / `mats.butyl` 未并槽；`docs/digital-twin-leapfrog/CONVERGENCE-2026-12-08.md` line 85 与 `STATUS.md` line 343 仍写「三槽零消费」（描述过时，待同步）；EOL 坑：本仓库 `.git/config` `core.autocrlf=false`、index 存 LF，盘上 CRLF 文件改后须落 LF 才不产生全文 diff（`edge-defilm.js` 已归一，三文件 diff `3/1`、`5/8`、`3/1`）。

## 2026-12-17 11:56 证据加固 · ⑨-5 ⑨ 块内容约束：内容 sha256 + 符号白名单双锁（USER 区 · 用户「迭代至少10轮后给出预览地址」第 6 轮）

- **问题（M2 P2-1 派生的旧池最后一项）**：既有守卫的「剥离 ⑨ 块后与 11-16 基线逐字节一致」只保证**块外**没被改 —— 在 ⑨ 块内或 8 条标记行内塞任意无标记副作用（如 `window.__X = 1;`），剥离照常成功、全部守卫照样全绿（最大证据盲区）。
- **实现（零产品源码改动，只加 1 个守卫）**：新增 `scripts/test-o9-block-content.mjs` **43/0** —— ① 内容 sha256 锁：⑨ 块（`src/main.js` 行 318..385，含首尾标记行，LF 归一）sha256 = `f1754746f29d7bcc…`；8 条标记行（`import` / `focus-import` / `ctx-import` / `ctx-levels` / `render` / `focus` / `ctx-apply` / `ctx-device-clear`）各锁整行 sha256 且各恰 1 次；② 符号白名单：块内去注释后顶层只允许 1 处 `mountDrilldownBar({...});` + 3 个具名函数 `applyFocusFlight` / `drilldownLeafMeta` / `applyDrilldownContext`，任何其它顶层语句 / 未登记函数 / 顶层缩进语句 → W1~W8 判红；③ 6 个内存变异体全部被抓（M1 块内注入 `window.__EVIL__=1` → V2；M2 改函数体 → V2；M3 块内顶层语句 → V2+白名单 W6；M4 标记行前夹带 `window.__X=1;` → V5；M5 重复 import 标记行 → V4；M6 删尾标记 → V1），归因覆盖 5 类；W1/W3 白名单独立反证 + 恒空放行反证；④ 衔接：`stripUiBinding(MAIN)` 仍回基线 337,052 B、`skip:'block'` 更大且含首标记。
- **真源码变异**：在 main.js 块内插入 `window.__EVIL__ = 1;`（CRLF，354,695→354,717 B）→ 守卫 **35/8 红**；从改后存档还原（sha256 `17516997…` 一致）→ 43/0。
- **闸门**：全量 `test:all` **302/302**；零 src 改动；未 build / 未部署（收尾轮统一）。
- **未做**：未采用「把 `applyDrilldownContext` 移出 ⑨ 块」方案（须动剥离库与全部 ⑨ 基线条目，风险不成比例）；保留摘要维护口径（改块须重算摘要并登记，写入守卫头注释与 BACKLOG）。

## 2026-12-17 11:55 脚本周转 · 13 个探针/审计脚本默认地址改 `LIVE_BASE`（旧沙箱域名清零）（USER 区 · 用户「迭代至少10轮后给出预览地址」第 5 轮）

- **问题**：Round 1 只改了 `verify-live.mjs` 的默认目标；13 个审计/探针脚本仍把旧沙箱域名 `https://glass-factory-twin-23864.app.workbuddy.host/` 硬编码成 `process.argv[N]` 的默认值（`probe-ux-perf` 是 argv[3]，其余 argv[2]）。不带参运行就打旧平台（裸域名 403），既验证不了公开页又制造误导性失败。
- **实现（13 脚本，零 src 改动）**：每个脚本加 `import { LIVE_BASE } from './live-sharecode.mjs';`，默认值行改为 `process.argv[N] || LIVE_BASE`（`probe-ux-perf.mjs` 为 argv[3]）。其余 4 个提及点（`live-sharecode.mjs` 定义 `LEGACY_SHARE_BASE`、`test-live-sharecode.mjs` 独立字面量 oracle、`verify-live.mjs`/`deploy-stage.mjs` 注释）保持原样。
- **守卫**：新增 `scripts/test-legacy-domain-cleanup.mjs` **44/0** —— ① `scripts/*.mjs` + `src/**` 扫描带引号的旧域名 URL 字面量（白名单仅 `live-sharecode.mjs` / `test-live-sharecode.mjs`）；② 13 个脚本逐一核对「恰 1 次 `LIVE_BASE` 导入 / 默认值行合规 / 无其它 `|| 'http` 硬编码默认」+ `node --check` 语法通过；③ 4 个内存变异体归因互异（R1~R4）+ 干净样本 0 违规 + 恒空判据放行反证；④ `resolveLiveUrl({})` = Pages、`LEGACY_SHARE_BASE` 仍保留。**真源码变异**：把 `probe-a5-patrol.mjs` 还原为备份旧版 → 守卫 **34/10 红**，从改后存档还原（sha256 `a7fbcc71…` 一致）→ 44/0。
- **闸门**：全量 `test:all` **301/301**；build 未做（零 src 改动；收尾轮统一构建发布）。
- **未做（如实）**：docs 中历史记录的旧沙箱链接未改（历史事实）；其它 4 个非脚本文件未动；未部署。

## 2026-12-17 11:50 暂停语义 · F-25 `setPaused(true)` ⇒ 几何静止（USER 区 · 用户「迭代至少10轮后给出预览地址」第 4 轮）

- **问题**：F-25 登记「`setPaused(true)` 后仍有 1,122 个对象在动（含 10 个 IM）」。复测发现原数是**伪影放大**：紧接 `reset()` 取基线时设备关节要等下一帧 idle 才归位（`reset()` 只改状态机 `_animT`，不改关节），首帧归位被算成「在动」。等 ≥2 个渲染帧归位后再取基线，真实规模是 **128 个对象**（IM 0 / pos 8 / rot 23 / 仅祖先 97，实为 workers 80 + CCTV 48）。
- **逐类归因（`tmp-f25/diag2.mjs`、`who-workers.mjs`）**：几何运动只来自三处 —— ① `workerSystem.update(t)` 工人站位姿态（含巡检员）走真实时间；② `cctvSystem.update(t)` 云台扫掠走真实时间；③ 巡检员 `stepGait(dd, walking)` 的 `walkEase` 每帧向目标收敛（`_dd=0` 也在改关节）⇒ 即使 `t` 冻结关节仍在变。设备机构（磨轮/辊道/风机/堆垛机/AGV…）实测 **0 个**在动（`eq.update` 实收 `delta=0`）。**保留不动（口径）**：12 个 24h 环境系统的 `update(t)`（emissive 172 / opacity 5 / light 11 属「指示动效」，光色语义必须保留真实时间）、灯芯呼吸、`heatHaze` 不透明度、镜头/剧本/导览的 `rawDelta`。
- **实现（1 产品源码 `src/main.js`，13 处 PAUSE-SEMANTICS 标记）**：新增 `liveDelta = clock.paused ? 0 : rawDelta` 与 `liveT += liveDelta`（`clock.onReset` 归零）；`workerSystem.update(liveT)`、`cctvSystem.update(liveT)`、`monitorRing/hoverRing/alarmRing` 旋转与缩放相位、`furnaceLift/washLift/edgeLift/furnaceDoor.update(liveDelta)`、巡检步态改为 `if (liveDelta > 0) inspectorWorker.stepGait(_dd, _p.phase==='walk')`。
- **守卫**：`scripts/_lib/mainjs-ui-binding.mjs` 第 11 批 `pausesem`（`PAUSESEM_PAIRS` 13 对，剥离后仍逐字节回 11-16 基线 337,052 B，增量 1,303 B）；新增 `scripts/test-pause-static.mjs` **29/0**（22 条规则 R1~R22 + 8 个内存变异体全部被抓且归因互异 + strip 对账 + EOL 5102/3 + 12 个环境系统仍走 `t` 的反向对照）。
- **真机探针**：新增 `scripts/probe-paused-motion.mjs` **8/0** —— ① 暂停期几何变化 **0**（窗口内 ≥2 渲染帧 / 6,491 对象）；② 指示动效仍在（emissive 162 / opacity 5 / light 11，证明不是「把动画全关了」的假通过）；③ 恢复后几何又动（1,210 对象，IM 53）；④ 再次暂停又静止；⑤ PAGEERROR 0。（首测抓到 17 个 workers 仍在动 ⇒ 定位到巡检员步态缓动 ⇒ 补第 13 对配对后归零。）
- **闸门**：build 282 模块 `dist/assets/index-ljRhDd2j.js` 1,573,093 B；未部署（收尾轮统一 push / 等 Pages / `test:live`）。后备：`_bak-f25-20261217-1150/`（gitignored）。
- **未做（如实）**：不冻结灯光/自发光/热浪等指示动效（口径保留）；镜头/剧本/导览仍走 `rawDelta`（原有语义）；`docs/authenticity-params.md` §56；全量 `test:all` 与提交见同轮后段。

## 2026-12-17 11:45 取证口径 · F-24 悬停冷却窗「观察项」根因是量具参照钟错（USER 区 · 用户「迭代至少10轮后给出预览地址」第 3 轮）

- **问题**：F-24 登记「拖动抬起后 11.3ms 又发生一次 raycast，与 hoverGate 的 150ms 冷却语义矛盾」。
- **取证（一次性诊断 `tmp-f24/diag.mjs`，只读）**：给 `window.__CONTROLS__` 挂 `start/end/change` 监听并与 `__HOVER__` 记录对照 —— OrbitControls 真实 `end` 事件在 `t=43824.6`，而 `await page.mouse.up()` 之后 `page.evaluate(() => performance.now())` 读到 `44995.6`（**晚 1,171 ms**），首个 raycast 的 `_hoverNow=44999.3`（**距真实 end 1,174.7 ms**）。**headless 软渲染一帧约 1.1 s**，`mouse.up()` 的后续读数天然滞后于事件本身 ⇒ 拿它当「抬起时刻」把合法间隔算成 3.7ms。**门控本身正确，是探针参照钟选错**（产品零改动）。
- **实现（只改 2 个脚本，零源码）**：`scripts/probe-hover-throttle.mjs` 注入期监听 `__CONTROLS__.addEventListener('end', …)` 记 `window.__DRAG_END_AT__`，④ 段改以真实 `end` 时刻为钟、判据从「≥120ms 观察项」升为 **硬阈值 `firstGap >= 150 - 1`**，并加反向自证「以 upAt（晚于 end）为钟只会把间隔算小」；`scripts/test-hover-gate.mjs` ⑤ 段新增 3 条源码断言（必须监听 end / 旧 upAt 参照算法已不存在 / 判据是 150ms 硬阈值）。
- **实测**：`test-hover-gate` 33 → **36/0**；`probe-hover-throttle` 对 5291 本地 dist 连跑 3 次均 **11/0**（首次：`firstGap=1215ms ≥ 150ms`、`end→upAt` 延迟 1209.4ms、`wrongGap=5.6ms ≤ 1215ms`）。
- **落痕**：`docs/guard-discipline.md` 运行时/时序 节补「headless 帧 ~1.1s：事件时刻必须 addEventListener 采，不能用 mouse.up 后的 evaluate 读数」。**未做**：未 build / 未部署（收尾轮统一）；F-25 仍开。

## 2026-12-17 11:40 数据口径 · F-27 产能口径换算单一事实源（USER 区 · 用户「迭代至少10轮后给出预览地址」第 2 轮）

- **问题**：`src/simulation/capacity.js` 自写一套数字/单位正则，把厂商产能括号里的前提整段丢弃（`22-24 炉/小时(白玻5mm,65%装载)` 只剩 22~24），与「跨口径永不共表」红线冲突；权威解析 `src/twin/equipment-profile.js#parseCapacity` 早已存在且产品侧 0 引用。
- **实现（2 源码模块）**：`equipment-profile.js` 补 `classifyCapacityUnit` / `parseCapacityRanges` 原语与 `CAPACITY_KINDS.SHEETS_PER_HOUR`（收编数据集口径表列明的「片/小时」；`cycleSeconds` 同步支持 120 片/h → 30 s/片）；`capacity.js` 改为 `import { parseCapacity, ... } from '../twin/equipment-profile.js'`，删掉自写数字/单位正则（`parseCapacityValue/Unit` 变兼容导出：委托同一套原语，66 条旧断言原样通过），`capacityPerHour` 改读 `kind` 与 `primary.range`，结果携带 `premiseRaw / condition / alternatives / warnings / capacityKind`（顶层与 cyclePath 同源），节拍 `basis` 写出前提。
- **守卫**：`test-capacity-wired` 86 → **105/0**（新增 ⑨ 段 premiseRaw 携带判据 + 删/清空 premiseRaw 变异体 + 源码去注释零正则 + 旧片段反向自证）；`test-capacity` 66 → **75/0**（原 4 条 parseCapacityValue/Unit 断言原样保留作等价对照）；`test-equipment-profile` 129 → **142/0**；`test-vendor-params` 47/0。
- **反向自证（真源码变异）**：把 `cyclePath.premiseRaw` 改成空串 → wired **102/3 红**（3 条 premiseRaw 断言全红），从改后存档还原（sha256 一致）后 105/0。
- **等价核对**：77 条厂商记录中 42 条带数值、42 条带单位，「旧数值可用性 = 权威 primary 可用性」0 差、「旧 parseCapacityUnit = 权威 kind 映射」0 差；全量 `test:all` **299/299**。
- **未做**：未 build / 未部署（累积到收尾轮统一构建发布）；未动 `powerPath` 口径。

## 2026-12-17 11:25 线上哨兵改打真正公开地址（第 1 轮）

- **问题**：`scripts/verify-live.mjs` 默认打旧沙箱域名 `glass-factory-twin-23864.app.workbuddy.host?sharecode=FE36IIUCED`，`test:live` 5/5 证明不了公开 GitHub Pages 可打开。
- **实现**：`scripts/live-sharecode.mjs` 默认基址改 `https://ywtlong.github.io/glass-factory-twin/`，新增 `LEGACY_SHARE_BASE` 与 `baseNeedsSharecode()`（只有 `.workbuddy.host` 基址才拼分享码）；`verify-live.mjs` 注释同步；`test-live-sharecode` 25 → 29 条判据（5 个变异体）**87/0**。
- **实测**：`npm run test:live` 对 Pages 真机 **5/5**（标题 / canvas 1440×810 / `__SCENE__` object / 帧异常 0 / 无 PAGEERROR）；提交 `e4f42d3`。
- **未做**：其它 16 处硬编码旧沙箱域名的探针/审计脚本未改（不影响公开页验证）。

## 2026-12-17 10:30 性能与真实度双赢 · 旧记录直删 + F-23 阴影标志入桶 + F-26 残余单件合并（USER 区 · 用户「旧的可以果断删除，不用归档，同时继续寻找提升性能的同时提高真实度的方法并探索执行改进」）

- **旧记录直删（不归档）**：`PROGRESS.md` 早于 12-08 11:35 的轮次直接截断（64,953 B → 5,590 B，留一行说明），`docs/progress-archive.md` 未动；根盘 28 个旧 `_bak-*` 删除（约 21 MB），保留 `_bak-pdca-20261205-2100`（`test-dt105-deterministic` oracle）与 `_bak-util-20261217-0945`；删后 `test:all` 仍绿。
- **取证（新探针 `scripts/probe-shadow-buckets.mjs` 只读）**：① `autoInstanceGroup()` 建 IM 后不设阴影标志 ⇒ 619 件 castShadow / 56 件 receiveShadow 被实例化后**阴影凭空消失**（IM 投影加权 1,770，应为 2,415）；② `mergeStaticByMaterial`/`mergeEquipmentStatic` 的 `some()` 合并致厂级 1 桶 14 件 + 设备 13 桶 270 件混桶（整桶误投影）；③ `instanceStaticScene` 同源 `some()`（本构建无混桶，口径一致一并修）。**坑**：headless 自动降档 `shadowMap.enabled=false`，首测 Δ0 假象 ⇒ 探针测前先开阴影并记 `shadowWas`。
- **实现（1 源码模块 `src/core/auto-instance.js`）**：三路径桶 key 追加 `sb = (cast?'c':'-')+(receive?'r':'-')`，IM / 合并 mesh 直接 `= b.cast / = b.receive`（不再 some()），返回新增 `castSrc/recvSrc/shadowSplitGroups/shadowSplitItems`；F-26 在 `instanceStaticScene` 内对未达 minCount 的桶按 `(owner, 材质, 阴影位, 属性签名)` 做组内几何合并（挂回 owner、保留 userData、失败整组回滚、不 dispose 原几何、返回 `mergedMeshes/mergedItems`）。
- **守卫**：新增 `test-shadow-bucket-flags.mjs` **32/0**（逐实例按世界位置回查原件 + 3 个 some() 变异体 + 源码否定断言 + 反向自证）、`test-residual-merge.mjs` **32/0**（顶点世界位置多重集逐点一致、不误合/豁免/失败回滚、生产侧断言）；`test-scene-instance-owner` 桶 key 正则换据（base 仍含 owner.uuid 且 key 由 base 派生）后 27/0。
- **闸门**：`test:all` **299/299**（+2 新守卫）；build 281 模块 `index-9Sqv8v8K.js` 1,568,047 B；`probe-layer-instance-visibility` 本地 **19/0**（scene 直挂 IM 0 / 关层归属实例 0）。
- **A/B 实测（真机 headless，`renderer.info` 整帧）**：drawCalls 6,769（关阴影 5,104 / 阴影 pass 1,665）→ F-23 后 6,872（1,743）→ F-26 后 **6,612**（关阴影 4,924 / 阴影 pass 1,688）；Mesh 4,188 → 3,976，合并件 150 → 312；IM 投影加权 1,770 → **2,415**（+645 实例恢复投影）。
- **口径（如实）**：F-26 预置判据「drawCalls 回落 ≥ 200」以 F-23 后构建为对照为 −260（达标），以改前构建为对照净 −157（差额 = F-23 恢复投影 +103）。报告 `docs/2026-12-17-1030-性能与真实度-F23阴影标志入桶与F26残余合并报告.md`；params §54。未做：F-24/F-25/F-27 仍开；未改「哪些件该投影」的建模口径。
- **线上回填**：`424790f`（代码+守卫）→ `1137790`（文档）已推 `origin main`；Actions `Deploy to GitHub Pages` run 49959873931 **success**；Pages 引用 `index-9Sqv8v8K.js` 1,568,047 B、sha256 `d2ce6c0e…`，`cmp` 与本地 dist 字节一致；线上探针与本地逐项相同（drawCalls 6,612 / Mesh 3,976 / IM 986 / 投影加权 2,415 / mergedMeshes 163）；`test:live` **5/5**。

## 2026-12-17 09:45 全库代码与文件梳理 · 修复 attic 基准缺失 + 公共纯函数单一事实源（USER 区 · 用户「判断项目下所有代码与文件，重新梳理并重构改进」）

- **先跑基线，抓到 P0 回归**：`bash scripts/run-all-tests.sh` 实测 **282/296（14 失败）** —— 全部 ENOENT：`scripts/_attic/_bak-pdca-*` 的改前原件 oracle 在 2026-12-08 公开前整理中被整目录移出，14 个守卫（alarm-advice/debounce/delay/grouping、andon-palette、drilldown-bar/process、focus-route、hover-gate、kpi-deviation-view/trend、label-governance、order-lamp-palette、panel-context）读不到基准。
- **恢复（只补守卫依赖）**：从重写前 git 备份 `backups/_pre-rewrite-20261208-232703/git-dir` 恢复 16 个 `_bak-pdca-*` 目录 + 2 个 `m2-redteam-0950-C*.mjs`（248 文件 / 28 MB）；`.gitignore` 补 `!scripts/_attic/_bak-pdca-*/` 与 `/**` 两条例外 ⇒ 入库。复跑 **296/296**。
- **P1 重复收敛**：全库扫描确认真正重复两处 —— `escapeHtml` 4 份（drift-report / pick-identify / drilldown-bar·escHtml / selection-panel·escHtml）、`mulberry32` 5 份（kpi / production-data / anomaly-engine / glass-sim / qc-chain；两种写法 2,000 种子×200 抽样 = 402,400 次逐位零差异）。新建 `src/core/util.js` 单一事实源，9 个模块改为导入并保留原导出名（导入路径不变、identity 相等）；`alarm.js` 等消费方刻意不动（`test-alarm-delay` 要源码替换 `./kpi.js` 导入）。
- **新守卫** `test-util-single-source.mjs` **40/0**：escapeHtml 行为级 / mulberry32 5 种子×3 抽样字面量锚点 / src 全目录去注释扫描除 util.js 外零定义 / 6 条原导出同一函数对象 / 反向自证（植入定义必红、注释与别名不误报）。
- **闸门**：`test:all` **297/297**；build 281 模块 `index-CYifxqCD.js` 1,565,365 B（−1,067 B）；`main.js` 零改动；零几何 / 零新快捷键。已推送 `d86f825→9a882c5→df2477f`；Pages 部署 success，线上 `index-CYifxqCD.js` 与本地 dist 字节一致（sha256 同）。
- **判断结论与未做**：见 `docs/2026-12-17-0945-代码梳理与重构报告.md`。未做：33 组设备/效果层重复 helper（40+ 文件超预算）、19 个仅守卫引用的纯逻辑模块（外部数据阻塞）、巨型数据表拆分、根盘备份清理。

## 2026-12-08 11:45 全面收敛 · 细节检查与代码整理（USER 区 · 用户「全面收敛，检查细节并整理代码」）

- **归档 8 个一次性脚本 + 1 个临时目录**（备份 `_bak-tidy-20261208-1132/`，2.2 MB，按纪律入 `scripts/_attic/` 不删除）：`_tmp-dbg4/5.mjs`、`_tmp_q.mjs`、`_dbg-lod-1207.mjs`、`_fix-lod-test-1207{,b}.mjs`、`_reverse-dt405.mjs`、`_attic-move-1214.mjs`、`tmp-m2-verify/`（2.1 MB）。
- **抓到 3 个「假绿定时炸弹」（本轮核心价值，全部已修）**：
  ① **`test-cap-compact-mutants.mjs` 基线取自系统临时目录** `C:/Users/chao/AppData/Local/Temp/cap-panel-good.js`（12-04 残留）—— 换机或清理临时目录即失效，与产品代码无关地变红。改为直读产品源码（已核验两者逐字节一致）。同时补：锚点缺失原先 `continue` 静默跳过，改为计数并判红；补 SIGINT/SIGTERM 中断还原（原先中途中断会把产品源码留在变异状态且不报错）。**反向自证**：注入锚点失效 → 退出码 1（修前会报「7/7 通过」）。
  ② **`_mutants-dt405.mjs` 的 M4 靶点未命中却计为通过** —— 产品已重构为 `sourceLabelEvaluator(...)`（dt-boot.js:989），旧靶点 `labelDataSource(...)` 不存在。按纪律 M 更新靶点（要防的缺陷形态「单一事实源被内联字面量破坏」仍成立），并把靶点未命中改为判红。**修后 10/10 全杀，15 通过 0 失败。**
  ③ **`_mutants-whatif-scenarios.mjs` 的 M6 假存活 + M3 靶点失效** —— M6 改的是最后一个 return 分支，而守卫第 218 行跑的是 DT-408 新增的「缓冲类上游不堵」分支 ⇒ 变异体没打到被测路径；M3 靶点是旧 `utilization` 三元式，产品已重构为 `throughput < line * (1 - eps)`（what-if-scenarios.js:129）。两者按纪律 M 改到被测分支取值域内。**修后 10/10 全杀，14 通过 0 失败。**
- **细节检查结论（无问题的项）**：6 个旁路入口在 index.html 各出现恰好 1 次（纪律 F）；`src/` 零 `console.log`、零 `debugger`/TODO、无 `.orig/.rej/.bak` 混入、无空文件；**真零消费模块 = 0**（粗检测报的 18 个全是误报，精确检测按 import 语句 + HTML 入口复核后为 0）；3 个未引用变异体脚本（dt301/dt405/mode-switch）对应守卫均存在且可跑通，属有效反向自证资产，**保留不删**。
- **`.gitignore` 补规则**：`_bak-*/`、`tmp-*/`、`scripts/_tmp*.{mjs,py}`、`scripts/_dbg-*.mjs`、`scripts/_fix-*.mjs`、`scripts/_reverse-*.mjs`、`scripts/_attic-move-*.mjs`、`docs-tmp-*`。已验证 `scripts/_attic/` **未被误忽略**（归档资产须保留）。
- **闸门**：`test:all` **296/296**（整理后复跑）；**源码零产品行为变更**（仅 3 个变异体/守卫脚本 + .gitignore），无几何、mesh 不变、无需 build、无需部署。
- **未做（如实）**：未删除任何备份目录（28 个 `_bak-*` 保留）；未改动产品逻辑；M2 独立红队仍连续 8 轮未派（维护态下不强制）。

> 更早轮次（2026-12-04 ~ 2026-12-08 11:35）已按用户 2026-12-17 指示直接删除，未归档。
