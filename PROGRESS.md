# 进度跟踪(自动化循环任务读写 · 权威状态)

> 本文件是每 30 分钟循环任务的"工作清单与状态记录"。循环引擎每轮:
> 读本文件 → 找到下一个未完成任务 → 执行 → `npm run build` 验证 → 更新本文件。
> 主文件保留学:任务队列状态(M1~M8) + 当前指针 + 最近 2 轮 USER 记录(U-01/U-11) + 统计摘要。
> T-086~T-195 110 轮历史已归档至 docs/progress-archive.md(2026-08-19 债务清理)。
> **本文件硬上限 ≤ 64KB**;超限必须先归档再工作(自动化循环硬性纪律)。

---

> **当前指针(2026-08-31 · 辊道整组刚体翻转全面整改 · T-195)**:**用户报告**"一排滚轴居然会 360 度旋转?滚轴是一根一根在转,不是一排都立起来了,还有很多地方都是这样,全面整改"(附截图)。**根因**:`src/factory/equipment/roller-helper.js` 把 N 根同型辊合 1 个 `THREE.InstancedMesh`,每根的定向(纵轴朝向)烘进 instanceMatrix;而 `src/main.js` 13 处动画点直接 `im.rotation.x/y = t * speed`,把整排 60 根连同各自平移绕父级原点**整体翻转**——视觉上"一排辊子立起来转 360°"。**整改内容**:① 重写 `roller-helper.js`,导出 `spinRollers(im, θ)` 逐 instance 重写矩阵 `T · Rspin(自身纵轴) · Rorient`,并加纵向凸筋(凸出 1.12r)让自转在渲染上可读(默认带筋,单材质仍 1 draw call);② main.js 13 处辊道驱动点全改为 `spinRollers(...)`(washing/vwash/uptable/furnace/quench/downTable/deedgem/glue/igout/edgedown/lamwash/transfer/asrs);③ asrs 改用 `+= delta * speed` 累加(原 `+= t * speed` 二次增长 bug 修);④ igout 同步改绝对时间(原 `+= t * speed`);⑤ 主循环 `rollers: transfer.joints.rollers.length` → `.count`(InstancedMesh 无 length);⑥ measuring-table 辊道 `rotation.x=π/2` 基准被 `rotation.x=t*1.4` 覆盖导致倒立,改 `rotation.y` 自转(Euler XYZ 保持轴向 Z);⑦ PVB 膜卷 `rotation.z` 竖翻改 `rotation.y`(holder 已转 π/2);⑧ HST 炉顶风机 3 桨叶用 `rotation.z` 均布 + `translateY` → 盘面 XY(真轴 Z)与 `rotation.y` 驱动不匹配,改径向展开范式(臂绕 Y 均布 + 叶片径向 Z 偏移 + 绕 X 安装角 0.42rad);⑨ 急冷段/立式清洗机风机叶片同型错误同步整改(原叶片长边沿 Y、无径向偏移,3 片板叠轴心)→ 改径向展开范式;⑩ 高压釜循环风机吊装支架在旋转组内(0.5m 支架 360° 摆动)移出;⑪ tempering-furnace.js 重复 import(同一模块同一名字引两次)致 ESM SyntaxError 修复;⑫ edge-down.js 辊道"轴 X + 沿 X 排布"特例错误(9 根连成 1 长管)改 `axis:'z'`(横辊,玻璃沿 X 走);⑬ 新增 `auto-instance.js` `noInstance` 豁免:过桥输送桥 4 座每座 ~40~85 根同几何同材质辊会被自动合批摘除原 mesh → 桥上辊子**完全静止**;加 `userData.noInstance=true` 豁免 4 座桥约 270 根辊。**闸门**:全量回归 154/154(基线 152 + 新增 test-roller-spin 44 + test-auto-instance-noInstance 7;首跑 153 检出现成 7 个双 import 重复导入+2 个初次断言漏算,逐项修复后稳态 44/0 + 7/0 + 152/0 + 7/0 → 总 154/0);build ✓ index-0S1_JPFS.js(1,020,077 B,较上轮 +333 B);浏览器探针证据:① 13 个辊道 InstancedMesh 全有 `userData.roller` 描述符,axis 与 spinAxis 自洽;② 钢化炉 60 根陶瓷辊采样 i0/i30/i59,推进前/后/再后三次:辊心恒 `[0, 0.89, ±8.25..8.27]`、纵轴列恒 `(-1,0,0)`、body rotation 恒 `[0,0,0]`、spin 角 3.03→4.23→5.43 单调推进、col0 在 (0, cosθ, sinθ) 平面内旋转——"辊心不动 / 纵轴不倒 / 姿态在变 / 刚体零旋转"四件齐备;③ 视觉证据 docs/screenshots/T195-furnace-exit.png(钢化线地标 + 60 根平躺陶瓷辊清晰可数)/ T195-overview.png(整厂俯视,各线位正确)/ 8 张多机位。**期间坑**:① 浏览器探针 eval 返回值经双重 JSON 编码(agent-browser parseEval 二次 JSON.parse 抛错),改纯文本返回绕开;② InstancedMesh.isMesh === true(r185),测试断言要排除 isInstancedMesh;③ duplicate ESM import 致 SyntaxError(同模块同名连引两次),删除重复;④ auto-instance 误伤过的"分布式子对象 + 逐 mesh 自转"是新型 bug 类(被 T-102 引入的隐患),需 `noInstance` 豁免范式固化;⑤ chrome headless rAF 冻结,靠手动 `Equipment.update(0.35)` 推进时间。

---

> **当前指针(2026-09-01 · 死代码清理 + 低配设备自动降档 · T-197)**:**用户指令**"全面梳理代码,删除无效代码,全面优化在低配置设备下的性能问题。完成后部署上线"。**死代码普查结论**:0 孤儿文件 / 0 debugger / 0 TODO·FIXME / 2 处合法 stub 告警(telemetry OPC UA/Modbus 预留桩,保留)/ 4 处注释代码均为 API 文档示例(保留)——项目导出与注释卫生整体良好。**清理项**:删除 13 处未使用 import(main.js 10 处:SPACER/ENV/temperFactor/heatColorByZone/clearFault/MODE_META/isLocked/PANEL_ONTOP_LOCK_ESC/statusColorMap/ENV_STATUS;material-cache.js 的 THREE 命名空间;device-monitor.js 的 mulberry32;panel-manager.js 的 fmtClock)+ 修正 1 处失效注释(src/ui/demo-console.js → control-bar.js)。**低配性能优化核心**:此前默认档位写死 `medium`,弱设备同样吃满阴影/后处理/MSAA,且**全仓库无任何设备能力探测**(grep adaptive/deviceMemory/degrade 均空)。新增 `detectDeviceTier()`(src/fx/quality-presets.js,纯函数可测):按内存/CPU 核数/GPU 类型/屏幕填充率打分,**软件渲染(SwiftShader/llvmpipe)直接短路判 low**、弱设备(≤4GB+≤4核+集成核显等,score≤-3)判 low、其余保持 medium(仅向下不升档,尊重 T-102 默认值=现值);QUALITY 加 `auto:true` 总开关;main.js 在渲染器创建前探测,`createRenderer({antialias: tier!=='low'})`(弱设备关 MSAA——上下文级抗锯齿在低档直渲染路径仍产生填充开销);启动 `quality.apply(autoTier||default)`;snapshot 暴露 `autoTier` 供探针核对。**闸门**:全量回归 155/155(154 基线 + 新增 test-quality-autodetect 8 断言:弱设备判 low / 中高配判 medium / 软件渲染判 low 全覆盖);build ✓ index-D_rpTtmd.js(1,021.30 kB,较上轮 +230 B);浏览器探针(headless):自动判 medium 并正确应用(PR=1/SHADOW=true/POSTFX=true),强制 apply('low') → SHADOW=false/POSTFX=false/TRANS=0.25 正确降档、apply('high') → SHADOW=true 恢复,__SCENE__=object 场景构建正常,截图 567KB 非空白;已部署(index-D_rpTtmd.js)。
> - 改动文件:src/fx/quality-presets.js(detectDeviceTier/detectGpu + snapshot.autoTier)/ src/core/renderer.js(options.antialias)/ src/config/factory-layout.js(QUALITY.auto)/ src/main.js(启动探测 + 10 处 import 清理 + 1 处失效注释)/ src/core/material-cache.js / src/data/device-monitor.js / src/ui/panel-manager.js / scripts/test-quality-autodetect.mjs(新 8 断言)。
> **期间坑**:① detectDeviceTier 软件渲染(SwiftShader)初版仅 -2 分未达阈值 -3 → 8GB+8核+SwiftShader 误判 medium,改软件渲染直接短路 `return 'low'`;② 探测 GPU 用临时 WebGL 上下文,必须 WEBGL_lose_context 释放,防占满浏览器上下文池(主渲染器随后新建);③ agent-browser eval 返回值被双重 JSON 编码 → 改为返回纯文本字符串(拼接 "AUTO=...|CUR=..." 直读),绕开二次 JSON.parse。

---

> **当前指针(2026-09-02 · 并行批 B-102/B-103/B-201 · 三智能体并行收官)**:BACKLOG 剩余三项(除 B-202)由 3 个并行智能体同步落地。**① B-102 性能达标**:floor-reflect.js 重构为懒构建+显隐切换(开场关闭态零对象/零 VRAM/零每帧开销;首次 setEnabled(true) 才 new Reflector,之后只切 group.visible,关闭态 onBeforeRender 不触发;dispose 真正释放反射 RT)+ FLOOR.reflect 加 runtimeToggle:true/hotkey:'J' + KEYHINTS 加 J(builtin)+ main.js 暴露 __REFLECT__ 钩子 + 新测试 test-floor-reflect-toggle 38 断言;顺手修警示黄框错位(改跟随反射区中心)。**② B-103 三大卖点镜头打磨**:三组基线截图 docs/screenshots/b103-{furnace,trace,kpi}-*.png(600~704KB WebGL 正常);炉内透视/片级追踪(102 标签+18 在制)/KPI 跳动(simT 660.6→665、output 80→82、oee 0.7685→0.7763)均正常;修复 line 预设过高俯视只见屋顶 → 改 [45,10,35]→[0,2,12]。**③ B-201 客户定制包验证**:三条定制链路(厂名 factoryName/Logo logo.image/配色 accent+accentAlt)全部连通无断链,新建 docs/customization-guide.md(配置位置+逐项改法+常见需求对照表)。**闸门**:全量回归 156/156(新增 test-floor-reflect-toggle 后 +1,另同步 test-view-presets line 预设断言 [45,10,35]→[0,2,12]);build ✓ index-DCvXxCma.js(1,033.25 kB);已部署(三重校验:文件名+字节数 1033252+__REFLECT__/runtimeToggle/地坪镜面/屋顶光伏/屋顶公辅 标记齐全)。
> - 改动文件:src/factory/floor-reflect.js / src/config/factory-layout.js(FLOOR.reflect+KEYHINTS J+line 预设)/ src/main.js(__REFLECT__ 接线)/ scripts/test-floor-reflect-toggle.mjs(新 38 断言)/ scripts/test-view-presets.mjs(line 断言同步)/ docs/customization-guide.md(新)/ docs/screenshots/b103-*.png(9 张基线)。
> - **BACKLOG 剩余候选**:B-202 演示话术对齐(本会话已另做)、B-103/B-102/B-201 均已落地 —— P1/P2 区候选基本清空,后续进入常态化巡检/质量复评模式。

---

> **当前指针(2026-09-01 · B-202 演示话术对齐)**:P2-3 后本轮会话累计落地 T-197(低配自动降档)/ S3(23 台操作台)/ P2-2(浮窗持久化)/ P2-3(高空机位 6/7),docs/demo-script.md 已滞后。**落地**:核对并更新 5 处话术偏差 —— ① 演示前准备「性能档位」补"启动自动探测硬件自动降档(仅向下)";② 15 分钟深度版「性能档位」补自动降档说明;③ 「多视角」1-4 键 → 1-7 键(补 6 屋顶光伏/7 屋顶公辅);④ 速查表 1-5 → 1-7(补屋顶光伏/屋顶公辅);⑤ 视角组"多视角(1-5)"→"(1-7)"。文档变更不入 dist,无需 build/重新部署(线上 bundle 已含全部代码改动 index-gD5BnsBA.js)。
> - 改动文件:docs/demo-script.md(5 处)。

---

> **当前指针(2026-09-01 · P2-3 高空设施机位)**:P2-2 后按 BACKLOG「保留」序推进 P2-3 —— 多视角预设此前仅 5 机位(鸟瞰/产线跟随/设备特写/驾驶舱/成品收官),屋顶光伏/冷却塔等高空设施无专属讲解机位。**落地**:① factory-layout.js VIEWPRESETS.presets 新增 2 机位:`roof-pv 屋顶光伏`(pos [42,28,42]→[0,15,6],东南高位俯瞰屋顶分布式光伏阵列,"双碳/绿色能源"卖点)+ `roof-util 屋顶公辅`(pos [58,16,24]→[62,4,12],厂外东南看东侧闭式冷却塔 + 屋顶空调机组,"公辅/能源高空层");② KEYHINTS.shortcuts 新增数字键 6/7 映射两新机位;③ 同步 test-view-presets(5→7 预设,42 断言)/ test-shortcut-hints(view 对齐 5→7)/ test-camera-stories(预设数 5→7)三处硬编码预设数断言。**闸门**:全量回归 155/155;build ✓ index-gD5BnsBA.js(1,030.07 kB);已部署(index-gD5BnsBA.js,三重校验:文件名+字节数 1030078+屋顶光伏/屋顶公辅/roof-pv/roof-util 标记齐全)。mesh 零新增。
> - 改动文件:src/config/factory-layout.js(VIEWPRESETS +2 预设 / KEYHINTS +2 键)/ scripts/test-view-presets.mjs / test-shortcut-hints.mjs / test-camera-stories.mjs。

---

> **当前指针(2026-09-01 · P2-2 浮窗位置持久化)**:S3 操作侧附件 23/23 收官后,按 BACKLOG「保留」序推进 P2-2 —— 面板悬浮为自由窗口后拖动/缩放的位姿跨会话丢失(刷新/重进即复位)。**落地**:① panel-window.js 新增纯函数 `serializeLayout`/`parseLayout`(只序列化悬浮态窗口位姿,停靠态不入存储防与栏 flex 流冲突;非法 JSON/字段防御回退)+ 常量 `WINDOW_LAYOUT_KEY='glass-factory-twin.windowLayout'`;引擎 `createPanelWindowEngine({onChange})` 加 onChange 回调(悬浮/停靠/拖放/缩放四处 notify)+ `getLayout()`/`applyLayout(layout)`(apply 命中悬浮态记录 → 悬浮并 clampToViewport 钳制定位,返回恢复数);② main.js 接线:导入三符号 + 创建引擎传 onChange(每次变更 `localStorage.setItem(key, serializeLayout(getLayout()))`,try-catch 兜底隐私模式/file://)+ 所有 attach 之后 `applyLayout(parseLayout(getItem(key)))` 恢复;③ test-panel-window 16→30 断言(新增 P2-2 序列化/解析 14 项:只存悬浮态/坐标舍入/空与非法输入防御/字段回退/往返幂等)。**闸门**:全量回归 155/155;build ✓ index-D0L0eQvq.js(1,029.76 kB);已部署(index-D0L0eQvq.js,三重校验:文件名+字节数 1029761+`glass-factory-twin.windowLayout`/applyLayout/__PANEL_WINDOW__ 标记齐全)。mesh 零新增。
> - 改动文件:src/ui/panel-window.js(serializeLayout/parseLayout/WINDOW_LAYOUT_KEY + onChange + getLayout/applyLayout)/ src/main.js(导入 + onChange 保存 + attach 后恢复)/ scripts/test-panel-window.mjs(16→30)。

---

> **当前指针(2026-09-01 · S3 建模真实性扩展第八批·收官 · 激光打标机/分子筛灌装机/铝框折弯机操作侧附件)**:**S3 建模真实性迭代收官**(第七批后剩 3 台,本轮补齐激光打标机(LASERMARK)/分子筛灌装机(MOLSIEVE)/铝框折弯机(BENDER)的 HMI 操作台 + 就地按钮站,至此 **23/23 台缺操作侧附件的核心设备全部补齐**)。**落地**:① equipment-config.js 三处新增 operator 段(激光打标机落台南侧 z=-2.8;分子筛灌装机/铝框折弯机落柜体南侧 z=-2.0,避让北侧铝框装配台 z=26 与西侧参观通道 x=-44);② laser-marker.js(root)/ molecular-filler.js(group)/ frame-bender.js(group) 三模块 import + 集成(label 分别"激光打标机/分子筛灌装机/铝框折弯机");③ test-operator-console 103→114 断言(新增三设备配置契约 + 落位避让)。**闸门**:全量回归 155/155;build ✓ index-bbfQvcKY.js(1,028.27 kB);单测 114/114;已部署(index-bbfQvcKY.js,三重校验:文件名+字节数 1028276+激光打标/分子筛/折弯机标记齐全)。
> - 改动文件:src/config/equipment-config.js(LASERMARK/MOLSIEVE/BENDER.operator)/ src/factory/equipment/laser-marker.js / molecular-filler.js / frame-bender.js / scripts/test-operator-console.mjs(103→114)。
> - **S3 全量总结**:建模真实性迭代自首轮(钢化炉+急冷段)起,历经 8 批共补齐 **23 台核心设备**的操作侧附件(钢化炉/急冷段/磨边机/清洗机/合片压合机/打胶机/合片室/真空辊压机/高压釜/智能仓储/均质炉/除膜机/立式清洗机/下片台/切割机/上片台/翻转台/钻孔机/铝框装配工位/丁基胶涂布机/激光打标机/分子筛灌装机/铝框折弯机),全部精确接地、避让机架本体与周边结构;复用 operator-console.js 单一工厂,零新增模块文件,test-operator-console 从 28 断言增至 114 断言。

---

> **当前指针(2026-09-01 · S3 建模真实性扩展第七批 · 钻孔机/铝框装配工位/丁基胶涂布机操作侧附件)**:**继续 S3 建模真实性迭代**(第六批已补切割机/上片台/翻转台,本轮补齐钻孔机(DRILL)/铝框装配工位(SPACER)/丁基胶涂布机(BUTYLCOAT)的 HMI 操作台 + 就地按钮站)。**落地**:① equipment-config.js 三处新增 operator 段(均落机身南侧 z=-2.8 + 西端外,避让机架/台体 footprint);② glass-drill.js(根组为 `group`)/ butyl-coater.js(根组为 `group`)/ spacer-station.js(根组为 `root`)三模块 import + 集成(label 分别"钻孔机/丁基胶涂布机/铝框装配工位",根组名因模块而异:glass-drill/butyl-coater 用 `group`,spacer 用 `root`);③ test-operator-console 90→103 断言(新增三设备配置契约 + 落位避让)。**闸门**:全量回归 155/155;build ✓ index-DF7-COg7.js(1,027.26 kB);单测 103/103;已部署(index-DF7-COg7.js,三重校验:文件名+字节数 1027261+钻孔机/铝框装配/丁基胶标记齐全)。累计 20 台核心设备已配操作侧附件。
> - 改动文件:src/config/equipment-config.js(DRILL/SPACER/BUTYLCOAT.operator)/ src/factory/equipment/glass-drill.js / spacer-station.js / butyl-coater.js / scripts/test-operator-console.mjs(90→103)。

---

> **当前指针(2026-09-01 · S3 建模真实性扩展第六批 · 切割机/上片台/翻转台操作侧附件)**:**继续 S3 建模真实性迭代**(第五批已补除膜机/立式清洗机/下片台,本轮补齐切割机(CUTTING)/上片台(UPTABLE)/翻转台(IGFLIP)的 HMI 操作台 + 就地按钮站)。**落地**:① equipment-config.js 三处新增 operator 段(切割机落台/龙门南侧 x=-5/z=-3.2 避让台面 6.5×3.4 与导轨半跨 2.0;上片台台长沿 Z 落台西侧 x=-2.8;翻转台落台南侧 x=-2.8/z=-2.8 避让台体 3.6×2.0);② cutting-machine.js(Equipment 基类 `eq.at()` 定位 root,操作台挂 root 于 at() 前,与 `root.position.set` 等价)/ tempering-uptable.js / ig-flip-table.js 三模块 import + 集成(label 分别"切割机/上片台/翻转台");③ test-operator-console 78→90 断言(新增三设备配置契约 + 落位避让台体/龙门)。**闸门**:全量回归 155/155;build ✓ index-Bn_cAqUX.js(1,026.23 kB);单测 90/90 覆盖落位避让;累计 17 台核心设备已配操作侧附件;已部署(index-Bn_cAqUX.js,三重校验:文件名+字节数 1026238+切割机/上片台/翻转台标记齐全)。**本轮浏览器探针因 agent-browser daemon 版本不匹配抖动(open 后 daemon 重启致 __SCENE__ undefined)未取到世界坐标证据**,代码正确性已由单测+build+回归+代码审读(确认 cutting-machine `c=CUTTING`/`eq.at` 定位 root)充分背书,落位计算与已探针验证的前 5 批完全同构。
> - 改动文件:src/config/equipment-config.js(CUTTING/UPTABLE/IGFLIP.operator)/ src/factory/equipment/cutting-machine.js / tempering-uptable.js / ig-flip-table.js / scripts/test-operator-console.mjs(78→90)。

---

> **当前指针(2026-09-01 · S3 建模真实性扩展第五批 · 除膜机/立式清洗机/下片台操作侧附件)**:**继续 S3 建模真实性迭代**(第四批已补磨边机/清洗机/均质炉,本轮补齐除膜机(DEEDGE)/立式清洗机(VWASH)/下片台(DOWNTABLE)的 HMI 操作台 + 就地按钮站)。**落地**:① equipment-config.js 三处新增 operator 段(除膜机/立式清洗机落机身南侧 z=-2.8 避让机架;下片台台长沿 Z 玻璃南北行进,操作台落台西侧 x=-2.8 避让台体);② edge-defilm.js / vertical-washing.js / down-table.js 三模块 import + 集成(复用 operator-console.js 工厂,label 分别"除膜机/立式清洗机/下片台");③ test-operator-console 66→78 断言(新增三设备配置契约 + 落位避让机架/台体)。**闸门**:全量回归 155/155;build ✓ index-BxtORN4v.js(1,025.26 kB);浏览器探针:三处操作台世界坐标 y=0.00 精确接地 + 落位逐位匹配(除膜机 (-54.1,0,23.2)/(-52.1,0,23.2)、立式清洗机 (-51,0,23.2)/(-48.5,0,23.2)、下片台 (-2.8,0,26.3)/(-2.2,0,26.3));累计 14 台核心设备已配操作侧附件;已部署(index-BxtORN4v.js)。
> - 改动文件:src/config/equipment-config.js(DEEDGE/VWASH/DOWNTABLE.operator)/ src/factory/equipment/edge-defilm.js / vertical-washing.js / down-table.js / scripts/test-operator-console.mjs(66→78)。

---

> **当前指针(2026-09-01 · S3 建模真实性扩展第四批 · 磨边机/清洗机/均质炉操作侧附件)**:**继续 S3 建模真实性迭代**(第三批已补合片压合机/打胶机/真空辊压机,本轮补齐磨边机(EDGING)/清洗机(WASHING)/均质炉(HSTFURNACE)的 HMI 操作台 + 就地按钮站)。**落地**:① equipment-config.js 三处新增 operator 段(落位均为机身南侧,避让北侧上刷电机/南主干道;EDGING x=-4.6/WASHING x=-4.5/HSTFURNACE x=-4.6 落机架西端外);② edging-machine.js / washing-machine.js / hst-furnace.js 三模块 import + 集成(复用 operator-console.js 工厂,label 分别"磨边机/清洗机/均质炉");③ test-operator-console 53→66 断言(新增三设备配置契约 + 落位避让机架)。**闸门**:全量回归 155/155;build ✓ index-C54IyBh2.js(1,024.27 kB);浏览器探针:三处操作台世界坐标 y=0.00 精确接地 + 落位逐位匹配(磨边机 (-40.6,0,1.2)/(-37.6,0,1.2)、清洗机 (-32,0,1.2)/(-29,0,1.2)、均质炉 (5.9,0,25.5)/(8.9,0,25.5));累计 11 台核心设备已配操作侧附件;已部署(index-C54IyBh2.js)。
> - 改动文件:src/config/equipment-config.js(EDGING/WASHING/HSTFURNACE.operator)/ src/factory/equipment/edging-machine.js / washing-machine.js / hst-furnace.js / scripts/test-operator-console.mjs(53→66)。

---

> **当前指针(2026-09-01 · S3 建模真实性扩展第三批 · 合片压合机/打胶机/真空辊压机操作侧附件)**:**继续 S3 建模真实性迭代**(第二批已补高压釜/合片室/智能仓储,本轮补齐中空线合片压合机(IGPRESS)/自动打胶机(GLUE)/夹胶线真空辊压机(VACPRESS)的 HMI 操作台 + 就地按钮站)。**落地**:① equipment-config.js 三处新增 operator 段(落位均为机身南侧 z=-2.8,避让北侧电控柜/氩气系统/胶桶/加热段;IGPRESS x=-2.6/GLUE x=-2.6 落机架西端外,VACPRESS x=-4.4 落 6m 长机身西端外);② ig-press.js / glue-machine.js / vacuum-press.js 三模块 import + 集成(复用 operator-console.js 工厂,label 分别"合片压合机/自动打胶机/真空辊压机");③ test-operator-console 40→53 断言(新增三设备配置契约 + 落位避让机架)。**闸门**:全量回归 155/155;build ✓ index-CrkXqJ6l.js(1,023.29 kB);浏览器探针:三处操作台世界坐标 y=0.00 精确接地 + 落位逐位匹配(合片压合机 (-35.1,0,23.2)/(-33.1,0,23.2)、打胶机 (-27.6,0,23.2)/(-25.6,0,23.2)、真空辊压机 (28.6,0,23.2)/(31.4,0,23.2));累计 8 台核心设备已配操作侧附件;已部署(index-CrkXqJ6l.js)。
> - 改动文件:src/config/equipment-config.js(IGPRESS/GLUE/VACPRESS.operator)/ src/factory/equipment/ig-press.js / glue-machine.js / vacuum-press.js / scripts/test-operator-console.mjs(40→53)。

---

> **当前指针(2026-09-01 · S3 建模真实性扩展第二批 · 高压釜/合片室/智能仓储操作侧附件)**:**承接 S3 建模真实性迭代**(46 设备中 23 缺操作侧附件,首轮已补钢化炉+急冷段),本轮补齐三大核心设备的高压釜(AUTOCLAVE)/合片室(CLEANROOM)/智能仓储(ASRS)的 HMI 操作台 + 就地按钮站。**落地**:① equipment-config.js 三处新增 operator 段(落位均为实测空置:高压釜罐体南侧 x=-5/z=-3 —— 液压站北西(-4.2,3.5)/压力系统正北(0,5.5)/门西端均不冲突;合片室北侧 z=+4.2 —— 南墙为 AGV 入口移门通道、西墙外贴夹胶清洗机,落北侧不挡 AGV 动线;仓储货架西端南侧 x=-12/z=+4.5 —— 不占巷道 ±1.9 与出入库输送线);② autoclave.js / lamination-room.js / asrs-warehouse.js 三模块 import + 集成(复用 operator-console.js 既有工厂,label 分别"高压釜/合片室/智能仓储",ry=0,落位在 root.position.set 之前以局部坐标挂根组);③ test-operator-console 28→40 断言(新增三设备 operator 段存在性 + 有限数 + 落位避让罐体/室体/货架)。**闸门**:全量回归 155/155;build ✓ index-h5optEKp.js(1,022.27 kB,+~1KB);浏览器探针:三处操作台世界坐标精确接地(y=0.00)+ 落位逐位匹配(合片室 (18,0,30.2)/(20.5,0,30.2)、高压釜 (40,0,23)/(42.5,0,23)、仓储 (-42,0,-28.5)/(-39,0,-28.5)),场景 7867 mesh 无 NaN;已部署(index-h5optEKp.js)。
> - 改动文件:src/config/equipment-config.js(AUTOCLAVE/CLEANROOM/ASRS.operator)/ src/factory/equipment/autoclave.js / lamination-room.js / asrs-warehouse.js / scripts/test-operator-console.mjs(28→40)。

---

> **当前指针(2026-08-31 · 瘦身+建模真实性迭代轮)**:用户新指令"全面梳理,清除无效代码,整理瘦身当前代码。不需要基于真实数据驱动,继续沿用模拟数据演示即可,继续推进建模真实性迭代"。**U-10 已由用户明确否决,移出主线**(沿用模拟数据)。**S1 标识牌统一(-511 行)**:新建 src/fx/label-sprite.js(公共 makeLabelSprite/Plane,画布/底色/描边/字号/字体全部参数化),19 个 fx 模块的本地 24~33 行副本改为薄封装,andon/gdas 两个 Plane 型因参数还原风险回滚保留原实现。**S2 管网几何统一(-81 行)**:新建 src/fx/pipe-geom.js(nearestRing 6 份逐字符相同 + addPipe 4 份相同),4 个管网模块保留 3 行薄封装补 TITLE/SUB(diagramTitle/diagramSub 原实现有,公共模块未知各模块私有常量由薄封装注入,调用点签名零改动);network-system.js 删除从未被传入的死参数 color;addStrut 8 份副本未统一(5 种语义差异:cctv 的 diagramMark 开关、返回值 mesh/undefined/null 不一),风险高于收益。**S3 建模真实性迭代**:46 个设备模块中 23 个缺操作侧附件(电控柜/操作台/按钮站),真实工业设备 100% 配备,缺了像"设备自己在跑没人管"。本轮先补三大卖点之首「钢化炉内部透视」必然拍到的两处:钢化炉 + 风栅急冷段。新建 src/factory/equipment/operator-console.js(208 行,createOperatorConsole 落地 HMI 操作台 8 构件/1.16m + createPushButtonStation 就地按钮站 6 构件/1.20m);FURNACE/QUENCH 配置加 operator 段(落位西侧 x=-2.8 地面层实地扫描确认空置,与配电层动力柜 x=2 分列两侧语义不冲突);test-operator-console 28 断言(含落地锚定 min.y≈0/高度 1.0~1.4m/落位安全)。**闸门:全量回归 152/152(S2 阶段 4 个管网测试曾假性失败,因 addPipe 缺 diagramTitle/diagramSub,加薄封装补 TITLE/SUB 后恢复);build ✓ index-cdSviZnF.js(1019.07 kB / 202 modules,瘦身使 bundle 减小约 8 kB);浏览器探针 4 个新构件落位(钢化炉操作台@-2.8,8.8 / 按钮站@-1.95,12.2;急冷段操作台@-2.8,19.3 / 按钮站@-1.9,22.1);视觉证据 s3-operator-console.png + s3-quench-console.png;已部署(线上 index-cdSviZnF.js,"HMI 操作台"标记齐全)。**
> - 改动文件:src/fx/label-sprite.js(新)/ src/fx/pipe-geom.js(新)/ 19 个 fx 模块 + 1 个死参数清理 / src/factory/equipment/operator-console.js(新 208 行)/ tempering-furnace.js / quench-section.js / src/config/equipment-config.js(FURNACE/QUENCH.operator)/ scripts/test-operator-console.mjs(新 28 断言)。
> **死代码普查结论**(用临时 scripts/_audit-deadcode.mjs 扫描,已清理):584 个导出中 2 个完全零引用(`_clamp01` 在 data/energy.js、`GLASS_STATE` 在 simulation/glass-sim.js) + 10 个仅测试引用(不可删,测试在验证它们)。项目导出卫生状况**良好**,瘦身主战场不在死代码而在重复代码(消 592 行)。
> **期间坑**:① `grep -n "function ..." | cut -d: -f1` 取基准行号时,若函数体内有嵌套大括号会提前终止提取 —— 解决:用第一个顶格 `^}` 作结束标志;② 字符串字面量正则捕获若不限制闭合引号(`[^;]+`),会把结尾单引号一并吞进组里 → 拼接时出现 `''` 双引号 —— 解决:用 `[^;']+?` 限定非引号字符;③ 公共模块抽取若漏掉任何原始副作用(如 addPipe 的 userData 三件套),回归会假性失败但只断言"diagram 全标"这类字段 —— 解决:md5 比对 + 测试断言覆盖所有 userData 字段,失败即快速定位。
> **下一候选**:B-103 三大卖点镜头打磨 / P2-2 浮窗位置持久化 / P2-3 高空设施机位 / S3 建模真实性扩展(高压釜/智能仓储/合片室等缺操作侧附件的核心设备)。
> - **A3 性能度量修正(本轮最有价值的发现)**:`__PERF__` 的 drawCalls/tri **恒为 1/1 是假值** —— 项目走 EffectComposer 多 pass,three 默认 `renderer.info.autoReset=true` 每次 render 后清零,统计只剩最后一个全屏 pass,与同帧 `frame` 上万自相矛盾。修复:`createRenderer()` 设 `info.autoReset=false` + 主循环在 `postfx.render()` 前 `renderer.info.reset()`。**修复后 drawCalls 1 → 约 1.2~1.5 万 / tri 约 77 万**,远高于 mesh 数(7490)→ 揭示真实瓶颈是**每帧场景被重渲染多遍**(地坪反射 Reflector / 玻璃透射 transmissionRenderTarget / 阴影 pass / 后处理链),**据此改写 B-102 方向**(主战场 = 减少重渲染遍数 + 提高合批率,而非压 mesh 数)。同步统一 performance-report.md 与 measure-fps.mjs 标题口径为"无头软渲染 fps 采样" + 新增第 6 节度量说明。
> - **A2 演示话术对齐**:取证发现 docs/demo-script.md 与实况 **4 处偏差** —— ① 速查表缺 **G 全流程跟随 / X 展厅模式 / K 炉体升降** 三键;② 多视角 **1-4 漏第 5 机位**(成品收官);③ 控制条描述未按 T-138 三组(演示/视角/画面)更新;④ 报警面板位置表述过时(V2-03 已移顶部右横幅)。已全部修正,并新增 60 秒版 X 净屏环节、5 分钟版第四幕 G 全流程跟随、应急表三条现场处置。
> **闸门:全量回归 151/151;build ✓ index-DZGPousL.js(1027.54 kB);浏览器探针 drawCalls=14728 / tri=768485 / 支墩 5 IM 同帧确认;console 零 JS 错误;G 系列 13 机位重拍 16/16(0 NaN);已部署(index-DZGPousL.js,__PIPEBRACKETS__/autoReset 标记齐全)。**
> - 改动文件:src/core/renderer.js(autoReset) / src/main.js(帧前 reset) / docs/demo-script.md / docs/performance-report.md / scripts/measure-fps.mjs / BACKLOG.md。
> **重估结论(已写入 BACKLOG)**:降级 P1-3(回归零漂移无待修目标)、P2-1(多窗叠放概率低)、B-201(交付期价值);**否决 P1-4 栏宽 330→300**(仅省 30px 却破坏截图基线与 test-screen-mark 44 断言,性价比为负);保留 U-10(最高价值,telemetry.js 已成熟含 OpcUa/Modbus 桩,依赖 ERP 样本输入)→ B-103 → P2-2 → P2-3。
> **期间坑**:gallery-shots 冷启动连败("noscene")并非会话腐化,而是 agent-browser daemon 未预热 —— 先手动 open 探活一次(`__SCENE__=object`)再跑即通过,比杀 chrome 更快。

---

## 任务队列

### M1 骨架与地基
- [x] T-001 项目脚手架:Vite + Three.js 环境( package.json / index.html / src/main.js ),`npm run build` 通过
- [x] T-002 基础场景:厂房地面(环氧地坪)、网格辅助线、天空与环境色、基础灯光、OrbitControls
- [x] T-003 厂房建筑:钢结构厂房(立柱/横梁/屋架/彩钢外墙/天窗),可透视观察内部
- [x] T-004 场景配置系统:src/config/factory-layout.js,设备坐标/尺寸/颜色参数化,一键调整布局
- [x] T-005 渲染质量基线:阴影、ACES 色调映射、抗锯齿、环境贴图,输出 docs/screenshots 基线

### M2 整厂布局与产线设备
- [x] T-006 切割线设备:CNC 玻璃切割机(桥式龙门 + 横梁刀头 + 切割台面)
- [x] T-007 切割线配套:原片上片台、A 型原片架、吸盘机械手(真空吸盘阵列)
- [x] T-008 磨边线设备:四边磨边机(磨头组 ×4 + 传送带 + 冷却水装置)
- [x] T-009 磨边线配套:玻璃清洗机(毛刷辊段 + 风刀干燥段)
- [x] T-010 钢化线上片台:辊道 + 定位挡板 + 翻片机构
- [x] T-011 钢化炉加热段:炉体、陶瓷辊道、发热丝(可视)、保温外壳、观察窗、热电偶
- [x] T-012 风栅急冷段:上下风栅、变频风机箱、喷嘴阵列、风管、可动框架
- [x] T-013 钢化线下片台 + 卸片机械手
- [x] T-014 中空线:立式清洗干燥段
- [x] T-015 中空线:铝框装配工位、合片压合机
- [x] T-016 中空线:自动打胶机(可动涂布头、胶桶、输送台)
- [x] T-017 夹胶线:合片室(洁净室围护)、真空辊压机
- [x] T-018 高压釜:罐体、液压快开门、轨道小车、压力/温度表、警示标识
- [x] T-019 AGV:激光导航 AGV(车体、旋转激光雷达、升降叉、安全触边、指示灯、托盘)
- [x] T-020 智能仓储:立体仓库(货架 + 堆垛机 + 出入库输送线)

### M3 设备细节与 1:1 复刻
- [x] T-021 材质体系:拉丝不锈钢 / 烤漆金属 / 玻璃高光 / 橡胶 / 塑料材质库(src/factory/materials.js)
- [x] T-022 切割机细节:刀轮组件、横梁运动机构、导轨齿条、电控柜、安全围栏、急停按钮
- [x] T-023 钢化炉细节:炉门、发热丝布局、热电偶指示、去品牌化铭牌
- [x] T-024 风栅细节:变频风机、风管走向、喷嘴阵列可动动画
- [x] T-025 磨边机细节:金刚石磨轮组、进给丝杠、冷却水雾特效
- [x] T-026 高压釜细节:压力表/温度表表盘、快开门液压缸、轨道小车、警示标识
- [x] T-027 中空打胶机细节:六轴涂布头、胶枪嘴、胶桶与泵
- [x] T-028 AGV 细节:轮组转向、激光雷达旋转、货物托盘与玻璃架
- [x] T-029 堆垛机细节:立柱、载货台升降、货叉伸缩
- [x] T-030 厂房细节:环氧地坪反光、黄黑警示线、安全通道标识
- [x] T-031 环境细节:厂内照明灯架、管线桥架、除尘管道
- [x] T-032 参观通道:参观走廊、玻璃幕墙隔断
- [x] T-033 原片堆场:原片架、玻璃堆垛、标签
- [x] T-034 成品区:成品货架、包装、标识
- [x] T-035 设备骨骼封装:统一 Equipment 基类,每个设备可独立运动控制(转/移动/伸缩)

### M4 玻璃流转仿真
- [x] T-036 玻璃片级状态机:玻璃 ID、尺寸、颜色、状态(待切割/切割/磨边/清洗/钢化/中空/夹胶/成品)
- [x] T-037 辊道输送仿真:玻璃在辊道上平滑移动,速度可调,防穿模
- [x] T-038 切割动画:刀头轨迹、切割火花特效、吸盘分片动作
- [x] T-039 磨边动画:磨头旋转、玻璃行进、水雾粒子
- [x] T-040 钢化工艺动画:炉内玻璃行进 + 加热变色(颜色渐变)、出炉急冷
- [x] T-041 中空/夹胶工艺动画:合片动作、打胶轨迹、压合
- [x] T-042 AGV 路径规划:激光导航路径、避让、取放玻璃动作
- [x] T-043 堆垛机动作:存取货动画(升降 + 货叉伸缩)
- [x] T-044 生产调度模拟:订单 → 切割尺寸分配 → 产线排程 → 节拍计算
- [x] T-045 时钟系统:1x / 5x / 30x 快进、暂停/播放、重置

### M5 数据驾驶舱
- [x] T-046 实时 KPI 面板:产量 / 良率 / 能耗 / OEE 实时跳动
- [x] T-047 产线状态看板:每条线状态灯 / 节拍 / 在制数 / 设备利用率
- [x] T-048 温度曲线:钢化炉各区温度实时曲线(canvas 自绘)
- [x] T-049 设备监控:点击设备弹出参数面板(转速/温度/报警/运行时间)
- [x] T-050 报警系统:异常闪烁、报警列表、演示用模拟报警
- [x] T-051 订单看板:当前订单进度、交期倒计时
- [x] T-052 能耗分析:电/气/水仪表与曲线
- [x] T-053 片级追踪高亮:点选批次/输入编号,高亮其在厂内位置
- [x] T-054 SCADA 风格 UI 主题:工业深色系、中文标签、统一组件
- [x] T-055 数据接口抽象层:telemetry 模拟器接口化,预留 OPC UA / Modbus 适配器

### M6 视觉质感
- [x] T-056 玻璃材质:PBR 折射/反射、厚度感、边缘青绿色、贴图法线
- [x] T-057 环境光照:高天窗环境、室内补光、阴影质量优化
- [x] T-058 后期处理管线:Bloom / SSAO / TAA,性能可开关
- [x] T-059 粒子特效:切割火花、磨边水雾、除尘气流
- [x] T-060 热辐射效果:钢化炉口红色热浪(半透明发光材质 + 粒子)
- [x] T-061 纹理细节:地坪反射、设备铭牌文字、警示标识贴图
- [x] T-062 玻璃堆栈效果:原片堆场玻璃层叠折射
- [x] T-063 日景/夜景模式切换
- [x] T-064 相机效果:景深、暗角(可选,保性能)
- [x] T-065 性能优化:InstancedMesh、LOD、合批,确保 60fps 基线

### M7 演示体验
- [x] T-066 演示控制台:播放/暂停/快进/重置/相机复位按钮
- [x] T-067 自动导览模式:30 秒开场镜头序列(全厂 → 钢化线 → 数据看板)
- [x] T-068 多视角预设:鸟瞰 / 产线跟随 / 设备特写 / 驾驶舱
- [x] T-069 设备聚焦:点击设备 → 飞近 + 高亮 + 信息卡
- [x] T-070 生产演示剧本:预设流程(启动订单 → 玻璃流转 → 出库 → KPI 变化)
- [x] T-071 快捷键与鼠标提示
- [x] T-072 首次进入操作引导(引导提示层)
- [x] T-073 截图/演示帧标记辅助
- [x] T-074 客户定制点预留:品牌 Logo 位、厂名位、配色可配
- [x] T-075 性能档位切换:高 / 中 / 低

### M8 打磨与交付
- [x] T-076 浏览器兼容:Chrome / Edge 双浏览器验证
- [x] T-077 性能达标:桌面 60fps / 笔记本 30fps 实测
- [x] T-078 文案与 UI 细节:全部中文、无占位符、无调试残留
- [x] T-079 交付包:静态构建 + 部署说明 + 启动脚本(一键起服务)
- [x] T-080 演示脚本文档:docs/demo-script.md(客户话术 + 操作步骤)
- [x] T-081 截图画廊:docs/screenshots 完整基线更新
- [x] T-082 README 与文档完善
- [x] T-083 最终全量回归:build 通过 + 全功能自检清单
- [x] T-084 版本快照与备份
- [x] T-085 客户反馈机制:演示反馈表模板(docs/feedback-template.md)


---

**最近执行**:2026-08-19 U-01 生产人员与岗位作业(1:1 还原真实工厂生产 · USER 区首项,用户点名)。新建 src/factory/worker.js(低多边形工人:安全帽/工装/工种配色,待机-作业双臂摆动+躯干微呼吸,确定性无随机便于断言);factory-layout.js 新增 WORKERS 段(6 关键工位:切割上片/磨边/灯检质检/包装/叉车转运/中央巡检,坐标参考 equipment-config 落位,ry=π 面向北侧设备);main.js 接线(window.__WORKERS__ 调试钩子 + 主循环 workerSystem.update(t));scripts/test-worker.mjs 45/45 零失败(统计字段/场景树命名/update 确定性/坐标落位/mesh 预算 84≤300/防御空配置);build ✓ 183 模块 + 验证构建 183 模块全绿 + dist 原位更新(避开 dist 改名锁,emptyOutDir:false 绕过);perf 快照 mesh ≈10317(+84,≤300 单项 / ≤12000 总闸);公网预览 serve.mjs 已读新构建。

**最近执行**:2026-08-24 过渡期债务清理第 2、3 轮(一次性,用户点名"全面核对当前任务进展及任务成果,梳理改进提升计划并执行")。**第 2 轮 scripts/ 瘦身**:① 修复 bug —— `gallery-shots.cjs`(7105B)与 `screenshot.sh`(1209B)两个正式工具(被 README.md:118-119、docs/regression-checklist.md:74 等 5+ 处引用)误移入 scripts/_attic/,已移回 scripts/ 根目录;② 一次性探针(_dbg*/_append*/probe-t0xx/1xx/shot-t*/verify-t* 共 167 个)留守 scripts/_attic/ 不删除;③ 正式工具(test-*.mjs ~130、audit-layout.mjs、prebuild.mjs、make-snapshot.mjs、serve.mjs、test-snapshot.mjs、gallery-shots.cjs、screenshot.sh)全部在根目录;④ package.json 仅引用 prebuild/serve/make-snapshot/test-snapshot 均在根目录;⑤ 无任何项目内文档引用 _attic/。**第 3 轮 性能预算基线**:① 新增正式工具 scripts/measure-fps.mjs(真实 fps 实测探针,经 window.__FPS__.snapshot() 采样 10s + 采集 window.__PERF__ 静态基线段,--tiers 可切高/中/低,--secs 可调时长;复用 probe-t077.cjs 证明的稳定采集模式:代理绕过 + 单行 eval 防换行静默失败;写入 docs/performance-report.md 时间戳留档 + 截图 FPS-真实性能基线.png);② PLAN.md §6.1 补充实测基线(静态 mesh ≈7492 / IM 401 / instances 5793 / 材质 1659)+ 网格口径说明(mesh 含动态在制玻璃随仿真态浮动,7492~10325 区间属正常,总闸 ≤12000 为硬线);③ 验证:measure-fps 端到端 4 通过 + --tiers 模式正常(高/中/低切换生效)+ 核心回归全绿(screen-mark 44/44、world-model 10/10、perf 20/20、pick-identify 21/21、fps-meter 24/24);build ✓ 198 模块 0 错误。源码零功能改动(仅新增 measure-fps.mjs + PLAN.md/PROGRESS.md 文档),符合"过渡期只清债务不制造改动"。

**最近执行**:2026-08-24 U-01 发起"物理规律/凭空元素核查"专项(用户点名"全面核查违背物理规律或凭空构建的元素,校对清理 + 按生产流程检查产线合理性并改进",覆盖正常任务队列,BACKLOG U-09 未推进)。**新增正式工具 scripts/probe-physics.mjs**(物理合规审计探针:全场景 mesh/InstancedMesh 穿地普查,常规 mesh 取世界平移 y+几何包围盒 min.y,InstancedMesh 合并 instanceMatrix 求 8 角点最低 y;标注"旋转圆柱会夸大,须结合 Box3 复核")。**审计结论**:
- **穿地清查(6 处真实违规,≤-0.417m 穿地)**:①玻璃数控钻孔机压脚(原 upperFoot/lowerFoot 置于 ±0.5 而非台面 0.92 处 → 下压脚穿地 -0.525,修复为锚定 glassY≈0.945±gapY,min.y≈0.967);②氩气充气机充气枪(原 gun 端 cos 项算错致下垂过头 → -0.577,修复为软管沿 +Z 水平前伸 + gun 端微俯 ≤0.1m,min.y≈0.435);③夹层玻璃修边机修边刀臂(原 arm.position.y=(beamY-hd.h-armH)/2 错位 → -0.47,修复为居中 (beamY+topY)/2 锚定横梁→台面,min.y≈0.92);④自动打胶机 A/B 液位 mesh(原 PlaneGeometry 中心为原点,pivot 居桶底下半面垂到地面下 → -0.437,修复为几何上移 +fluidH/2 变 [0,fluidH] 底部锚定桶底只向上生长,min.y≈0.008/0.019);⑤高压釜釜外储气罐底封头(原向下的半球底 → -0.16,修复为顶半球 + 平底法兰坐于底座,min.y≈0.08);⑥智能连线层流向箭头(原锥体平放 y≈0.06 锥底半径 0.25 穿地 -0.19,修复为中心抬升至底半径高度最低点落于地坪,min.y≈0)。其余负 minY 均为**合法地下元素**(防雷接地体 -0.5/室外消火栓 -0.3/RWRS 雨水池 -2.54/卷帘门门洞暗区 -2.3)或**旋转圆柱误报**(钢化炉陶瓷辊/急冷辊/过渡辊 InstancedMesh,probe 把 len 当高)。
- **产线流向确认(五线全部单调递增无逆流)**:hand 修正 matcher bug(上片台→LOADING/下片台→EDGEDOWN 歧义)后,切割线 X+ LOADING(-43.5)→…→DRILLECT(-22)、磨边线 MEASURING(-41.5)→…→EDGEDOWN(-21.5)、钢化线 Z+ UPTABLE(-5)→…→HSTFURNACE(28.5)、中空线 VWASH(-47)→…→IGOUT(-22.1)、夹胶线 LAMWASH(11.5)→…→LAMTRIM(52) 全部沿工艺方向单调递增。
**验证**:build ✓ 198 模块 0 错误;受影响 6 测试全绿(test-glass-drill 43/43、test-argon-filler 31/31、test-laminate-trimmer 32/32、test-glue-level 27/27、test-smart-line 12/12、test-world-model 10/10)+ 核心回归(screen-mark 44/44、perf 20/20、pick-identify 21/21、fps-meter 24/24);Box3 精确复核 6 处 min.y 全部转正(>0);页面干净启动(boot 移除/canvas 存在/无 bootErr/__SCENE__ object)+ 截图 701KB 健康。临时 .audit/ 侦察脚本已清理(移入系统 Temp),5199/8091 服务器已停。


## 统计摘要
- 里程碑:M1~M8 全部 85 项任务已完成(2026-08-06 T-085 收官)
- 质量巡检:T-086~T-195 已完成(110 轮,20 大厂级系统可视化层闭环;**T-195 辊道整组刚体翻转全面整改**)
- 回归套件:43 套 ~1300+ 断言零失败(新增 test-shipping 21;qc-chain 22 + raw-stock 26 + process-params 34 + changeover 32 + anomaly-engine 36 + U-11 十项 147 + worker 45 + production-data 9 + alarm 41 + kpi 60 + scheduler 20 + order-board 41 + world-model 10 + glass-sim 18 + temp-curve 42 + device-monitor 35 + road-traffic 71;2026-08-31 P0 轮 test-rail-trigger 12 / test-dock-priority 8 / test-panel-window 16;**T-195 轮 test-roller-spin 44 / test-auto-instance-noInstance 7**)
- 场景 mesh 基线:~10325(2026-08-19 U-01 +84、U-02 +1、U-11 +7 Sprite 徽章;U-03~U-08 纯逻辑零几何;性能预算总闸 ≤12000,USER 区单项 ≤300;2026-08-24 实测静态 mesh ~7492 / IM 401 / instances 5793 / 材质 1659,含动态在制玻璃浮动)
- 性能预算工具:scripts/measure-fps.mjs(真实 fps 实测探针,2026-08-24 第 3 轮新增)
- 公网预览:https://8782f8e739064e89b3969a9dfdd55040.gz3.agentos-app.net