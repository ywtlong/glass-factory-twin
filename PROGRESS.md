# 进度跟踪(自动化循环任务读写 · 权威状态)

> 本文件是每 30 分钟循环任务的"工作清单与状态记录"。循环引擎每轮:
> 读本文件 → 找到下一个未完成任务 → 执行 → `npm run build` 验证 → 更新本文件。
> 主文件保留学:任务队列状态(M1~M8) + 当前指针 + 最近 2 轮 USER 记录(U-01/U-11) + 统计摘要。
> T-086~T-195 110 轮历史已归档至 docs/progress-archive.md(2026-08-19 债务清理)。
> **本文件硬上限 ≤ 64KB**;超限必须先归档再工作(自动化循环硬性纪律)。

---

> **当前指针(2026-08-31 · P1 轮)**:执行 docs/ui-physics-improvement-plan-2026-08-30.md P1 前两项(P1-1 顶部互斥 + P1-2 管网吊架;P1-3/P1-4 留巡检顺带轮)。**P1-1 顶部条互斥**:panel-manager.js applyContext() 内对 #keyhintbar 做让位(上下文激活 → display:none + dataset.ctxHidden='1' + 记忆原 display;清上下文 → 恢复原 display 删标记;不触碰 help-system 内部 faded 状态,H 键帮助浮层不受影响);浏览器探针:开上下文(cutting){hint:none, ctx:flex, flag:1} → 清{hint:block, ctx:none, flag 空} 全过。**P1-2 管网支墩支架**:新 src/fx/pipe-brackets.js(mergeGeometries 预合并"立柱+底座+斜撑+抱箍"单元,每介质 1 个 InstancedMesh;门形支架两立柱+顶横梁+斜撑承载动力/应急两层母线,横梁按较低层 4.0 托举、高层 5.0 穿越=层间横担);factory-layout.js 新 PIPEBRACKETS 段(四介质 air3.4/water3.2/gas2.2/vacuum2.0 + busRings 两层);main.js 全栈接线 5 步缺一不可(import+config+create+__PIPEBRACKETS__ 钩子);scripts/test-pipe-brackets.mjs 38/38(含 y=0 落地锚定矩阵断言);点位与既有浮空吊架半格错开 (i+0.5)/n 防同轴重叠。**闸门:全量回归 151/151(新增 test-pipe-brackets 计入);build ✓ index-CCzeZI0i.js(1027.51 kB);浏览器探针 stats {posts:80, portals:42, instanced:5} IM≤6 ✓,全场景 IM 406(基线 401,+5 ✓),instances 5915(+122);支墩/门形实例 y=0 世界锚地 5/5 IM ✓;G 系列 13 机位重拍 16/16(0 NaN);已部署域名(index-CCzeZI0i.js,__PIPEBRACKETS__/ctxHidden 标记齐全);视觉证据 docs/screenshots/p1-brackets-overview.png + p1-brackets-closeup.png(支墩从地面拔起斜撑托管,漂浮感消除)。**
> - 改动文件:src/fx/pipe-brackets.js(新 268 行)/ src/config/factory-layout.js(+PIPEBRACKETS 段)/ src/ui/panel-manager.js(applyContext 互斥)/ src/main.js(接线 4 处)/ scripts/test-pipe-brackets.mjs(新 38 断言)。
> **期间坑**:① 探针 eval 含 `new window.THREE` 引语法错 → 探针字符串必须完整可编译;② "CNC" 不是有效设备键(deviceReg 实际键 cutting/breaktab/agv…),__DEVICE_SELECT__("CNC") 静默无效;③ agent-browser screenshot 相对路径落不到项目 cwd → 用绝对路径;④ Edit 工具替换会吞行尾换行导致相邻语句拼行(gdas 行)→ 编辑后必 grep 复查。
> **下一候选**:P1-3 探针弹性化 / P1-4 栏宽 300px(巡检顺带轮);P2-1 堆叠 tab / P2-2 浮窗位置持久化 / P2-3 高空设施机位;44+ 文件未提交建议分批 commit。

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
- 质量巡检:T-086~T-195 已完成(110 轮,20 大厂级系统可视化层闭环)
- 回归套件:43 套 ~1230+ 断言零失败(新增 test-shipping 21;qc-chain 22 + raw-stock 26 + process-params 34 + changeover 32 + anomaly-engine 36 + U-11 十项 147 + worker 45 + production-data 9 + alarm 41 + kpi 60 + scheduler 20 + order-board 41 + world-model 10 + glass-sim 18 + temp-curve 42 + device-monitor 35 + road-traffic 71;2026-08-31 P0 轮 test-rail-trigger 12 / test-dock-priority 8 / test-panel-window 16)
- 场景 mesh 基线:~10325(2026-08-19 U-01 +84、U-02 +1、U-11 +7 Sprite 徽章;U-03~U-08 纯逻辑零几何;性能预算总闸 ≤12000,USER 区单项 ≤300;2026-08-24 实测静态 mesh ~7492 / IM 401 / instances 5793 / 材质 1659,含动态在制玻璃浮动)
- 性能预算工具:scripts/measure-fps.mjs(真实 fps 实测探针,2026-08-24 第 3 轮新增)
- 公网预览:https://8782f8e739064e89b3969a9dfdd55040.gz3.agentos-app.net