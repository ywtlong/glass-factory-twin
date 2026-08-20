# 全功能自检清单(最终全量回归 · T-083)

> 归属:M8 打磨与交付 · 第八任务。目的:交付前对系统全部功能域做一次"可构建、可运行、
> 可演示"的最终全量回归,形成可复用的自检清单。**执行日期:2026-08-06,指针 T-083。**
> 验证口径:① `npm run build` 必须通过;② 41 个冒烟测试(node 可测模块)零失败;
> ③ 无头探针(agent-browser)关键交互实弹验证;④ 截图目检基线(docs/screenshots/)。

## 0. 回归结论

| 项 | 结果 | 证据 |
|---|---|---|
| 构建 | ✅ 通过 | vite build 414ms,115 模块,产物 gzip 272KB |
| 冒烟测试 | ✅ 41/41 零失败 | scripts/test-*.mjs 全部通过(覆盖 M1~M8 全部纯逻辑模块) |
| 无头探针 | ✅ 22/22 | scripts/probe-t083.cjs:上炉体升降 + tooltip + 场景健康 |
| 场景健康 | ✅ 无 NaN / 无 boot 报错 | 探针断言全场景 position/rotation 数值有限 |
| 视觉基线 | ✅ 13+2 张 | G 系列 13 机位(T-081)+ T-083 两张新特性截图 |
| 公网预览 | ✅ 最新版 | dist/ 已部署,URL 不变 |

## 1. 自检清单(按功能域)

> 冒烟 = scripts/test-*.mjs 对应模块;**无头** = 历史探针(probe-tXXX,于各自任务轮实测);
> 本项目本轮另以 probe-t083 对"最终装配态"整体复验场景健康。

| # | 功能域 | 关键能力 | 冒烟测试 | 无头验证 | 结论 |
|---|---|---|---|---|---|
| 1 | 场景与厂房(M1) | 环氧地坪 / 钢结构厂房 / 天窗采光 / 布局配置系统 | test-lighting / test-ui-theme | probe-t002~t005 | ✅ |
| 2 | 切割线(M2/M3) | 桥式切割机 / 上片台 / A 架 / 吸盘机械手 / 细节关节 | test-cutting | probe-t006/t007/t022/t038 | ✅ |
| 3 | 磨边线(M2/M3) | 四边磨边机 / 清洗机 / 磨轮 / 水雾 | test-edge | probe-t008/t009/t025/t039 | ✅ |
| 4 | 钢化线(M2/M3) | 上片台 / 钢化炉 / 风栅 / 下片台;发热丝 / 数显 / 检修门 / 导流风板 | test-temper / test-temp-curve | probe-t011/t012/t023/t024/t048/t081 | ✅ |
| 5 | 中空线(M2/M3) | 立式清洗 / 铝框工位 / 合片压合 / 自动打胶 | test-glass-sim | probe-t014~t016/t027/t041 | ✅ |
| 6 | 夹胶线(M2/M3) | 合片室 / 真空辊压 / 高压釜 / 压力温度表 | test-glass-sim | probe-t017/t018/t026 | ✅ |
| 7 | 物流与仓储(M2/M3) | AGV(雷达/货叉/触边)/ 立体仓库 / 堆垛机三级货叉 | test-agv-nav / test-asrs | probe-t019/t020/t028/t029/t042/t043 | ✅ |
| 8 | 玻璃流转仿真(M4) | 片级状态机 / 辊道输送防穿模 / 切割·磨边·钢化·合片动画 / AGV 路径 / 堆垛机 / 生产调度 / 时钟 1x·5x·30x | test-glass-sim / test-conveyor / test-scheduler / test-clock | probe-t036~t045 | ✅ |
| 9 | 数据驾驶舱(M5) | KPI / 产线看板 / 温度曲线 / 设备监控 / 报警 / 订单看板 / 能耗 / 片级追踪 / SCADA 主题 / 数据接口 | test-kpi / test-line-status / test-temp-curve / test-device-monitor / test-alarm / test-order-board / test-energy / test-piece-trace / test-telemetry | probe-t046~t055 | ✅ |
| 10 | 视觉质感(M6) | 玻璃 PBR / 环境光 / 后期 Bloom·SSAO·TAA / 粒子 / 热浪 / 纹理 / 堆栈 / 日夜 / 景深·暗角 / 性能优化 | test-glass-material / test-postfx / test-particles / test-heat-haze / test-day-night / test-camera-fx / test-perf / test-decals / test-glass-stack | probe-t056~t065 | ✅ |
| 11 | 演示体验(M7) | 演示控制台 / 自动导览 / 多视角 / 设备聚焦 / 演示剧本 / 快捷键提示 / 首次引导 / 纯净帧 / 品牌定制 / 性能档位 | test-demo-console / test-auto-tour / test-view-presets / test-device-focus / test-demo-script / test-shortcut-hints / test-onboard-guide / test-screen-mark / test-brand-bar / test-quality-presets / test-fps-meter | probe-t066~t077 | ✅ |
| 12 | 交付与文档(M8) | 浏览器兼容 / 性能实测 / 文案中文 / 交付包 / 演示话术 / 画廊 / README / 全量回归 | 41 脚本全量 | probe-t076/t077/t080/t081/t082/t083 | ✅ |

## 2. 本轮新增特性自检(probe-t083 实弹验证)

### 2.1 真实性改进:钢化炉上炉体升降(维护示意)
- [x] 按 K 键上炉体"维护升起/复位"切换:目标 0.45m,动画平滑逼近(速率 3.2/s)
- [x] 升起后炉顶部件随动:顶盖/炉顶单元(热电偶·数显屏·风机)/顶部检修口/上发热丝整体抬升,worldY 1.76 → 2.21
- [x] 露出陶瓷辊道与下发热丝(复刻真实钢化炉"上炉体可遥控升起,利于辊道安装、更换、维护、清炉")
- [x] 再按 K 复位(rig.y 回落 <0.05);帮助浮层自动归集 K 键说明
- [x] 未启用时零结构差异(FURNACE.lift.enabled=false 直接落 root)

### 2.2 易用性改进:按钮 data-tip 悬停提示(替代原生 title)
- [x] 演示控制台 8 按钮 + 性能档位 3 按钮 + 后期/相机/多视角/日夜条按钮全部带 data-tip
- [x] `[data-tip]::after` SCADA 深色提示卡样式已注入(延迟 0.38s 防误触 + 淡入 0.18s)
- [x] 真实鼠标悬停 0.7s 后 ::after opacity=1,文案正确(无头 hover 命令实测)
- [x] 无障碍兜底:播放/暂停按钮带 aria-label;所有按钮文字均中文

### 2.3 场景健康
- [x] bootErr none / canvas 已渲染 / 全场景 position·rotation 无 NaN

## 3. 交付验收自查(演示者视角,10 条)

1. [ ] 打开公网 URL(或交付包 `start-demo.bat`)→ 自动导览 30 秒开场(全厂 → 钢化线 → 数据看板)
2. [ ] 空格播放/暂停、1x/5x/30x 倍率、↺ 重置、⌂ 相机复位 —— 演示控制台全部可用
3. [ ] 点击任意设备 → 飞近特写 + 高亮环 + 参数面板(含"工艺 ·"说明行)
4. [ ] Q 键生产演示剧本:复位 → 下单 PO-004 → 追踪黄环 → 30x 快进 → 出库 KPI 变化
5. [ ] K 键钢化炉上炉体升起/复位(维护示意,卖点镜头)
6. [ ] 1-4 数字键多视角、E 导览、U 纯净帧、H 帮助浮层(含当前激活键高亮)
7. [ ] 日景/夜景 N、后处理 P·B·O·T·V·F、性能档位高/中/低切换流畅
8. [ ] 玻璃沿五条线流转可视化 + 片级追踪 + 订单进度,界面全中文无占位符
9. [ ] 悬停控制台按钮 0.5s 出提示文案(本轮回归新增)
10. [ ] 演示中途一切操作可经 R 重置回到开场,不卡死、无报错

## 4. 复检指引

- 全量冒烟:循环执行 `for f in scripts/test-*.mjs; do node $f; done`(41 脚本,零失败)
- 无头回归:启动 dev server(127.0.0.1:5199)后 `node scripts/probe-t083.cjs`
- 视觉基线:`node scripts/gallery-shots.cjs`(G 系列 13 机位,写入 docs/screenshots/)
- 交付包:`npm run build && node scripts/serve.mjs`(或 start-demo.bat 一键)

---
*文档维护:随自动化循环滚动更新;回归结果与"最近执行"记录见 PROGRESS.md 顶部。*
