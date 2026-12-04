# 2026-11-16 00:02 PDCA 轮简报
## P2 ⑧ 第四子项:产生侧 on/off-delay 抖振抑制计时器

---

## 一、本轮目标

按 `BACKLOG.md` 2026-11-15 20:49 完成记录 ⑨ 与 ⑪ 明载的「下一轮首选 = ⑧ 产生侧 on/off-delay 抖振抑制计时器(须先取证跨模块边界清单与守卫换据方案)」取为唯一任务。该项属 USER 点名「驾驶舱交互范式重构」项下 P2 ⑧,免价值三问、非发明任务;上一轮因「跨模块口径变更不硬推 → 拆轮」顺延 1 次,本轮**候选顺延计数销账**,不再顺延。

**取证起点**:20:49 轮 A 阶段最后一份留痕(`2026-11-15-2049-…简报.md`,mtime 22:00:22)之后,全库(排除 `node_modules` / `dist` / `.git` / `.trash`)零改动、无 2026-11-16 当日日志、无新 M2 / 证伪报告落盘 → 20:49 之后无中间轮次,本轮为恢复后首轮,不存在抢占任务。

**遗留复核(以代码为最终事实)**:改造前 `src/data/alarm.js` 的规则循环为「命中且同源无活跃事件即 `_spawn(src)`;条件消失且 `this.simT - ev.time > cfg.hold` 即 `_resolve(ev)`」,全库无 `onSec` / `offSec` / `stepAlarmDelay` / `alarm-delay.js`;设计文档 5t / 5u / 5v 三行「验收边界」与第 6 行、`docs/authenticity-params.md` §26 / §27 / §28 均明载「产生侧 on/off-delay 计时器属后续子项」。文档与代码一致,**无漂移、无需先回填再选任务**。触发描述中「A1 残余 4 项 / A2 中空线五行工序因果链 / 待办序 A2→A5」滞后约一个月,以代码与完成记录为准不采信(params §7 明载 A1 待补 0 行、A1~A5 与 S1~S4 全闭环)。

**价值三问逐条留痕(USER 区免检,仍记录)**:镜头可见 —— 异常演示镜头里告警面板与 3D 报警环不再被瞬时尖峰反复点亮;来源正当 —— §1 C6「报警泛滥」、§4 P2 ⑧ 与 20:49 ⑨⑪ 在池登记;净复杂度不增 —— 新增 1 个零依赖事实源 + 状态机 1 个分支,零几何、零快捷键、零新增等级色值。

---

## 二、P 阶段先决动作:跨模块边界清单

20:49 记录 ② 指出该子项须改 `src/data/alarm.js` 的规则触发 / 恢复时序,直接牵动徽标活跃计数、报警声音(T-097)、ANDON、3D 报警环与 KPI 口径,且两套既有守卫把状态机整文件逐字节一致列为零回归边界。本轮先完成取证,再动手:

| # | 消费点 | 位置 | 改动影响 | 处置 |
| --- | --- | --- | --- | --- |
| ⓐ | `activeCount()` → 报警声音触发 | `src/main.js:4466` 与 `:4494` | 只改变时间序列(尖峰不再令 active 计数增加) | API / 字段 / 数值口径不变 |
| ⓑ | `latestActive()` → 3D 红色报警环 | `src/main.js:4697` | 挂载时机随真实事件变化 | 不变 |
| ⓒ | 遥测 `alarm.activeCount` | `src/main.js:1387` | 接口读数随真实状态机变化 | 同源同帧口径不变 |
| ⓓ | `alarmPanel.refresh(snapshot())` | `src/main.js:4611` | 列表与徽标随真实事件变化 | 面板源码逐字节未改 |
| ⓔ | `alarmSnap()` → 异常聚焦 | `src/fx/alarm-focus.js` | 同上 | 不变 |
| ⓕ | `window.__ALARM__` 调试钩子 | `src/main.js:1205` | 保留 `instance` / `latest`,新增 `delayStats()` | 向后兼容 |
| ⓖ | `onAnomaly` → `inject()` + ANDON + 声音 | `src/main.js:1159` | **离散事实无连续条件**,不适用 on/off-delay | 明确排除,口径不变 |

补充取证:`KpiSim` 的缺陷配额来自 `glassFlow.rework` / `anomaly-engine`,不读报警中心;`ALARM_SOURCES` 9 源中 6 源为带 `trigger` 的规则源、3 源为演示模拟源;`SIM.alarm.hold = 6`、`minGap` 30 / 40、异常引擎 `minGap` 40~120、`main.js` 单帧 `rawDelta` 上限 0.1 s(倍速由 `clock.tick` 放大)。

**预期变化留痕(M3)**:规则报警产生时刻最多推迟 2 仿真秒、恢复最多推迟 3 仿真秒,ⓐ~ⓔ 的计数与读数随真实状态机同步变化。这是**产生侧真实抑制**(尖峰根本没有事件对象),与 §27 显示层聚合「只减少列表行数、不伪装告警总量下降」严格区分;两段窗口远小于 `minGap`,不吞并两次独立报警。

---

## 三、P 阶段先决动作:守卫换据方案

三套既有守卫的 ⑧ 段均把 `src/data/alarm.js` 与改前备份**整文件逐字节一致**列为零回归边界:

- `scripts/test-alarm-advice.mjs:510` `eq(read('src/data/alarm.js'), bak, …)`;
- `scripts/test-alarm-debounce.mjs` ⑧ 段 `pairs` 首项 `['src/data/alarm.js', 'alarm.js']`;
- `scripts/test-alarm-grouping.mjs` ⑧ 段 `pairs` 首项同上,并额外锁定 `scripts/test-alarm-advice.mjs` 整文件逐字节。

按项目成文纪律「换据不削弱」,改为四层换据:

1. **语义核逐字节**:`ALARM_SOURCES` 定义块、`_resolve → activeCount` 公开 API 尾、历史规则触发 / 恢复循环、文件头(剥离新增的一条 import)、`reset()`(剥离新增的一行台账重建)与改前备份逐字节相等;新增 `delayStats()` 为唯一新增公开方法。
2. **关闭态行为等价**:新守卫 `scripts/test-alarm-delay.mjs` ⑥ 段读改前备份 `alarm.js`,把 `import { mulberry32 } from './kpi.js'` 替换为**独立等价 RNG 实现**后以 `data:` URL 动态加载为 oracle,与当前模块在 `cfg.delay` 缺省下跑同一确定性场景 240 帧,逐帧比对 `snapshot()` / `activeCount()` / `latestActive()`,并补 `inject` / `ackAll` / `reset` 逐位一致。
3. **启用态另立判据**:② 段边界 / 回弹 / 纯函数性 / 容量上限,⑥ 段端到端(尖峰 → 连续命中 → 短时消失 → 回弹 → 连续消失恢复)、离散异常与模拟源不延时、`minGap` 并联保留。
4. **不删弱既有边界**:`main.js` / `device-panel.js` / `alarm-palette.js` / `alarm-advice.js` / `alarm-debounce.js` / `alarm-grouping.js` / `test-shortcut-hints.mjs` 的逐字节边界一条未删;`test-alarm-grouping` ⑧ 对 `test-alarm-advice.mjs` 的整文件锁定撤销(该文件本轮按同一方案订正),其余判据形态不变。三套守卫当轮复跑退出码均为 0。

---

## 四、实现(每轮源码改动 ≤10 模块文件)

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `src/config/alarm-delay.js` | 新增 | 零 import / 零 THREE / 零 DOM 事实源:冻结 `ALARM_DELAY_SPEC` 四键(`onSec=2` / `offSec=3` / `enabled=true` / `maxTracked=24`)+ 独立声明的 `ALARM_DELAY_DECISIONS` 四态 + 6 纯函数(`alarmDelaySpec` / `createAlarmDelayState` / `alarmDelayKeyOf` / `stepAlarmDelay` / `alarmDelayPhaseOf` / `alarmDelayStats`),计时台账为纯数据对象 |
| `src/data/alarm.js` | 修改 | 唯一被改的状态机:1 条 import、`reset()` 1 行台账重建、`update()` 以 `cfg.delay` 分支(关闭态历史规则循环**逐字保留**,启用态按每源连续命中 / 连续消失计时)、新增 `delayStats()` |
| `src/config/simulation-config.js` | 修改 | `SIM.alarm` 只加 `delay: { enabled: true }` 与出处注释;秒数不在配置中重复声明 |
| `scripts/test-alarm-advice.mjs` | 换据 | ⑧ 段改语义核 + 关闭态 oracle |
| `scripts/test-alarm-debounce.mjs` | 换据 | ⑧ 段改语义核,其余 pairs 不变 |
| `scripts/test-alarm-grouping.mjs` | 换据 | ⑧ 段改语义核,撤销对首子项守卫的整文件锁定 |
| `scripts/test-alarm-delay.mjs` | 新增 | 八段 M5 守卫 |
| `scripts/probe-alarm-delay.mjs` | 新增 | 异源真机探针(本地 / 线上) |

合计 **8 个模块文件 ≤ 10**。`src/main.js`、`src/ui/alarm-panel.js`、`src/ui/device-panel.js`、`src/config/alarm-palette.js` / `alarm-advice.js` / `alarm-debounce.js` / `alarm-grouping.js`、`scripts/test-alarm.mjs`、`scripts/test-anomaly-engine.mjs`、`scripts/test-shortcut-hints.mjs` 与改前备份逐字节一致。**mesh 0 / 零新增几何 / 零新增快捷键 / 零新增等级色值 / 零仿真视觉变化**。

**参数出处(M1,不引入厂商未公开数值)**:`onSec = 2` 仿真秒 = `SIM.alarm.hold 6 s` 的 1/3,且大于主循环单帧 delta 上限 0.1 s × 演示倍速,单帧尖峰无法触发;`offSec = 3` = `hold` 的 1/2;两者远小于 `ALARM_SOURCES` 最小 `minGap` 30 / 40 s 与异常引擎 40~120 s。`maxTracked = 24` 取 9 源加余量。既有 `cfg.hold` 从产生时刻计的最短保持口径**并联保留**,故本延时只可能推迟恢复,不可能让报警比历史口径更早消失。

**适用范围**:只作用于 `ALARM_SOURCES` 中带 `trigger` 的 6 个**连续条件**规则源;异常引擎 `inject()` 是一次性离散事实,演示模拟源按 `simFirst` / `simEvery` 节拍注入,二者不延时,ANDON 与 T-097 在异常事件路径上口径不变。

---

## 五、M5 可证伪判据与守卫

`scripts/test-alarm-delay.mjs` 八段:

- ① 独立字面量逐位对照规格四键 / 决策词表 / 规格快照 / 恰 8 导出;去注释且去字符串后的代码区零静态 import · 动态 `import()` · `require` · re-export · 零 THREE · 零 DOM · 零跨语义层 import;
- ② 行为级 `onSec−ε` 不产生 / `onSec` 产生、`offSec−ε` 不恢复 / `offSec` 恢复、δ≤0 与 δ=NaN 不累计、回弹清零、纯函数性、`maxTracked` 淘汰、统计逐键精确,全部经共用 `delayVerdict()`;
- ③ 恒空实现注入同一 `delayVerdict()` 产 ≥8 项专属失败(实测 10 项);
- ④ 六类 `data:` URL 变异(on / off 阈值放大 / 关闭态伪装 / 统计归零 / 入参污染 / 归一键失效)归因集合两两互异且各含专属标签,并以「改本层 `onSec` 而 §27 显示层 `windowSec=60` 不变」的变异验证不别名化(不以引用比较充当判据);
- ⑤ 去注释代码区十处产品侧真实消费 + 注释伪装 10/10 失败 + 恒空切片 10/10 失败 + 关闭态 `delayStats()` 如实上报 `enabled=false`;
- ⑥ 改前 oracle 关闭态 240 帧逐帧行为等价 + 启用态端到端 + 离散异常 / 模拟源不延时 + `minGap` 并联保留;
- ⑦ `params §29` 十行表按列精确取值 + 三行内存变异 3/3 + 设计文档 5w 行与第 6 行 + BACKLOG / PROGRESS / 简报 >4000 B / 备份 MANIFEST,**回填前失败、回填后全绿**;
- ⑧ 历史语义核逐字节、十一份跨模块边界文件与改前备份一致、三套既有守卫换据不削弱、零新增几何 / 快捷键 / 等级色值。

`scripts/probe-alarm-delay.mjs`:自带独立 `EXPECT` 字面量(含独立 `holdSec` 门限) + 共用 `delayCheck()` + ⓪「合法基准先被接受、10 类单字段变异必须被拒」反证;不 import 产品事实源 / 守卫 / 上一轮探针。取证序列先让事件老化越过 `cfg.hold`,再以 offSec−ε 29 帧 / offSec 1 帧精确取边界,另起未老化场景独立取证 hold 并联。单次同步 `page.evaluate` 占住浏览器主线程保证确定性时序,期间临时把主循环对 `update` / `inject` 的调用置为 no-op,结束后还原并 `reset()`,复检帧异常与 PAGEERROR 后落截图。加固始末见第六节与第九节补记。

**守卫自身缺陷 / 工具判据缺陷当轮订正 3 类(如实登记,不粉饰为一次性通过)**:ⓐ ⑦ 段 `rows[1].replace` 在 §29 未回填时抛 TypeError → 改空串兜底;ⓑ ⑧ 段 `ALARM_SOURCES` 切片长度下界 2000 高于实测 1692 → 改 1500(仅放宽长度下界,逐字节判据不变);ⓒ `simulation-config.js` 为 CRLF 文件,`\n\n` 锚点恒失配 → 改兼容双行尾的正则。三者均非产品缺陷。

---

## 六、闸门结果

全部数字由 C / A 阶段命令输出回填;完整逐项证据链见 `BACKLOG.md` 本轮完成记录 **⑩ 闸门实测补记**。

| 闸门 | 实测 |
| --- | --- |
| `dev-stop` | 退出码 0(5199 / 5299 / 5173 均空闲) |
| `npm run build` | **224 模块**,`index-XqErXJUL.js` **1,154,234 B** / sha256 `5c0e44ce…`;three chunk 851,598 B / `c1c1c611…` 未变;较 20:49 基线净增 2,089 B 属预期 |
| `npm run test:all` | 首跑 **216/1** → 订正后 **217/217、退出码 0**(口径 = 217 套守卫脚本退出码全 0,非断言总数) |
| 新守卫 | `test-alarm-delay` **133 / 0**,退出码 0;回填前 **115/18** 全部精确落 ⑦ 新增文档段 |
| 换据守卫 | `test-alarm-advice` 230/0、`test-alarm-debounce` 140/0、`test-alarm-grouping` 165/0 |
| 既有守卫 | `test-alarm-palette` 147/0、`test-label-governance` 364/0、`test-kpi-trend` 266/0、`test-shortcut-hints` 51/51、`test-main-scope-guards` 12/0、`test-screen-mark` 44/44、`test-alarm` 41/41、`test-anomaly-engine` 退出码 0 |
| 部署 | `deploy-stage` dist = 暂存 `cmp` 0 ×4 → 发布 **`verified:true`**,sharecode `FE36IIUCED` 未轮换 |
| 线上哨兵 | `test:live` **5/5、退出码 0**(帧异常 0 / 无 PAGEERROR / canvas 1440×810) |
| 异源真机探针 | 本地(5224/dist)与线上**各 46 / 0**;截图 >800 KB,帧异常 / PAGEERROR 全 0 |
| 三方一致性 | 线上 = dist = 暂存,主包 `5c0e44ce…` / 1,154,234 B `cmp` 0、three chunk 与 index.html `cmp` 0、favicon 200 / 378 B |
| M3 | 224 模块、three chunk 未变、`spawn.interval=6`、KEYHINTS 27 键、mesh 增量 0;运行时三次 6304~6305 / 194~197 / 509 / 2028~2029,与历史区间重叠,无未解释变化 |
| PROGRESS 64KB | 63,502 B → **65,007 B < 65,536 B**,余量 529 B,下一轮追加前须先归档 |

**首跑失败与订正(如实登记,不粉饰)**:ⓐ `test:all` 首跑 216/1,唯一失败为 `test-alarm-grouping` ⑦ 段旧 §28 章节切片 `slice(s28)` 到文件末尾,把本轮新增 §29 十行表计入致实得 20 行 → 改为按下一节同级标题截断并新增 1 条切片有效性断言,判据形态不变、检出力不降;ⓑ 线上探针首跑 **30/3**,两项为 `#boot` 未按 `main.js:218` 的 700 ms 延时等待,一项为 `afterLongClear` 实得 `active` —— 探针在事件产生后仅 5 仿真秒断言恢复,而 `cfg.hold=6` 与 off-delay **并联保留**,`clear` 虽到点仍被最短保持挡住。根因均为**守卫 / 探针自身判据时序设计缺陷,非产品回归**:产品语义与 §29「两判据皆满足才恢复」及改前 oracle 关闭态 240 帧等价完全一致。按「换据不削弱」加固探针:等待 boot 移除 → 老化 45 帧越 `hold` → offSec−ε 29 帧 / offSec 1 帧精确边界 → 另起未老化场景独立取证 hold 并联 → 共用判据新增 9 字段、⓪ 段改为「合法基准被接受 + 10 类单字段变异被拒」。加固后判据数 33 → **46**,本地 / 线上各 46/0,检出力不降反升;30/3 与 46/0 判据集不同**不可互算**。

---

## 七、交付物清单

| 类别 | 文件 |
| --- | --- |
| 产品源码 | `src/config/alarm-delay.js`(新增)、`src/data/alarm.js`、`src/config/simulation-config.js` |
| 守卫 / 探针 | `scripts/test-alarm-delay.mjs`(新增)、`scripts/probe-alarm-delay.mjs`(新增)、三套既有守卫 ⑧ 段换据 |
| 文档 | `BACKLOG.md` 完成记录、`PROGRESS.md` 指针与记录、`docs/authenticity-params.md` §29 十行表、`docs/cockpit-interaction-redesign.md` 5w 行与第 6 行、本简报 |
| 备份 | `scripts/_attic/_bak-pdca-20261116-0002/` **21 份改前原件 + MANIFEST.md**(`cp -p` 保留旧 mtime) |
| 截图 | 本地 / 线上异源真机探针各 1 张,`test:live` 自动重生成 1 张 |
| 记忆留痕 | `.workbuddy/memory/2026-11-16.md`、`.workbuddy/memory/MEMORY.md`、自动化记忆 |

**两种计数口径**:「8 模块文件」只用于核对每轮源码改动 ≤10 的硬边界,不等于本轮落盘文件总数;文档 / 备份 / 截图 / 构建产物 / 记忆另计。

---

## 八、验收边界与剩余项

本轮只落地 P2 ⑧ **第四子项(产生侧 on/off-delay 计时器)**,⑧ 整项四子项(优先级分组与处置建议 / 显示层去抖 / 分组重排与折叠 / 产生侧计时器)全销账。

仍未执行、不冒充完成:⑨ L2→L3 下钻、⑩ 角色视图绑定、ISA-101 四层架构重排(L1 顶条 / L2 状态带 / L4 抽屉零常驻)、P2-2 fx 纹理层归一、自定义折叠阈值 `title` 口径一致性(20:49 M2 P2-9 定性为「已登记、未修复的契约边界」)、两项观察候选(按实时告警重绘描边 / 默认机位中文可读性调参)、KPI 偏差文本 `ellipsis` 截断。

徽标活跃计数 / 声音 / ANDON / 3D 报警环仍为状态机真实口径;产生侧抑制的是**真实未产生的尖峰事件**,不是列表层伪装下降。池非空、本轮有实质改动、连续无动作计数 0、候选顺延计数销账(0)。**M2**:20:49 轮已派发并当轮收口,本轮按「每 2 轮 ≥1 次」不重复派发,下一轮须重新派发独立只读红队(建议攻击本轮「关闭态 oracle 等价」与「跨模块边界清单完整性」)。

---

## 九、纪律沉淀

1. USER 既定项被连续顺延时,必须按「最多 2 轮、第 3 轮必须取」销账;P 阶段的「边界取证」与「守卫换据方案」是取任务前的准备动作,不得当作挡回候选的理由。
2. 跨模块改动前先列**消费点清单**并逐条标注「变什么 / 不变什么」;只有明确「预期变化」的 M3 结论才可信,含糊的「无未解释变化」不成立。
3. 旧守卫把整文件逐字节一致当零回归边界时,若本轮必须改该文件,正解是「语义核逐字节 + 关闭态行为 oracle + 启用态另立判据」,且不得借机删掉其它文件的逐字节边界。
4. 产生侧抑制与显示层聚合必须分开陈述,前者真实减少事件、后者只减少行数;任何「告警总量下降」的措辞都要指明是哪一层。
5. 守卫「回填前失败」窗口只应落本轮新增文档段;混入非文档段即说明守卫自身判据有缺陷(本轮 3 类已当轮订正并复核)。
6. 去注释器须带字符串状态;锚点含路径字符串字面量时,消费判据只去注释、不清空字符串,否则真实 import 会被误判缺失。
7. 混合行尾文件(CRLF / LF)可共存于同一仓库,守卫锚点须兼容双行尾;切片长度下界应取实测值而非臆测值。
8. 真机探针与 `cfg.hold` / `minGap` 等并联门限共存时,须先让事件老化越过门限再取延时边界;否则「到点未恢复」是产品预期语义,不是缺陷,不应通过放宽判据收口。
9. 探针 ⓪ 反证须构造「合法基准先被接受 + 逐例只改一个字段必须被拒」;若共用判据新增字段而伪造样本不补齐,所有伪造结果都会因 `undefined` 被拒,形成看似全绿的恒真反证。
10. 文档新增末节后,旧守卫按「切片到文件末尾」统计前节行数必然污染;正解是按下一节同级标题截断,并补一条切片有效性断言使失效可检出。
11. 交付范围披露须区分「每轮源码改动 ≤10 模块文件」的硬边界计数与本轮实际落盘总数(本轮 ≥43 文件),两者不可互算。

> **文档全回填后复跑补记(2026-11-16 00:49,A 阶段收口;上方第六节与第九节原文不改写)**:BACKLOG 本轮完成记录 ⑩、PROGRESS 闸门补记、简报第六节与第五节探针描述、三份记忆留痕全部落盘后,按纪律再次实跑 `npm run test:all` → **通过 217 / 失败 0 / 共 217、退出码 0、全部通过**;`node scripts/test-alarm-delay.mjs` → **133 / 0、退出码 0**。`PROGRESS.md` 最终 **65,007 B < 65,536 B**(余量 529 B),`BACKLOG.md` 377,609 B,本简报本补记追加前 17,811 B;三份记忆留痕以磁盘 mtime 复核均已落盘(当日日志 00:47:37 / MEMORY 00:47:08 / 自动化记忆 00:48:12),不预写「已同步」。**本补记未改动任何产品源码、守卫判据或构建产物**,`dist` 与线上主包 sha `5c0e44ce…` 逐字节未变,故不重新构建、不重新发布。
