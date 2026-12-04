// 产线状态看板模拟器(T-047,M5 数据驾驶舱第二任务):每条线状态灯 / 节拍 / 在制数 / 设备利用率
// 定位:M5"数据驾驶舱"第二块 —— 数据孪生层(PLAN 第 2 节"数据孪生 | 演示级仿真")。
//      纯逻辑、零 THREE/DOM 依赖,node 可直接测试;与 T-046 KpiSim 同
//      "纯逻辑模块 + UI 组件 + main.js 驱动"三件套。
// 数据来源(main.js 节流传入 ctx):
//   ① perState —— glassFlow.stats().perState(各状态在制数,键 = 中文状态名);
//   ② takts    —— scheduler.stageTakts(SIM)(各工序设计节拍,秒/片);
//   ③ util     —— scheduler.utilizations(SIM)(各工序设计利用率 0..1,瓶颈 = 1);
//     takts/util 缺省时内部现算(与 T-044 调度器同源,0.25s 节流调用开销可忽略)。
// 产线分组(状态机状态 → 5 条产线,LINE_DEFS):
//   切割线 = 待切割 + 切割(原片供应 + CNC 切割);磨边线 = 磨边 + 清洗(磨边清洗链);
//   钢化线 = 钢化(连续炉);中空线 = 中空;夹胶线 = 夹胶。
// 派生字段(每线):
//   inLine   —— 该线在制玻璃总数(组内状态求和);
//   load     —— 实时负载 = min(1, 在制数 ÷ 设计容量)(容量见 SIM.linesPanel.capacity);
//   utilReal —— 实时利用率 = 设计利用率 × 实时负载:满负荷 = 设计利用率(静态产能
//     配置),空载 = 0 —— 演示"利用率随在制数实时跳动"(PLAN 第 7 节三大卖点
//     之"数据在眼前变化");
//   lamp     —— 状态灯:run(绿,运行)/ idle(轻载,黄)/ wait(待料,灰),按负载分档
//     (SIM.linesPanel.lamp.runLoad)—— 整厂"哪条线在生产"一眼可读。
//     P1 ⑤c:三态词表、中文标签、CSS 类名与令牌映射已收敛到
//     config/line-lamp-palette.js 单一事实源,分档规则由 lineLampOf() 派生,
//     行为与改造前逐位一致(见 docs/authenticity-params.md §18)。
// 语义:纯派生、无内部状态 —— snapshot() 随时可调,结果只取决于输入;暂停
//   (delta=0)时在制分布不变 → 看板自然冻结(与 T-045 时钟一致);reset 后随状态机回初始。
import { SIM } from '../config/simulation-config.js';
import { lineLampOf } from '../config/line-lamp-palette.js';
import { stageTakts, utilizations } from '../simulation/scheduler.js';

// 产线定义:状态键组 + 主工序键(节拍/设计利用率取该工序)+ 主题色。
// 主题色与 T-004 布局层 LINES 段 id/color 一一对应:切割蓝 / 磨边绿 / 钢化橙 /
// 中空紫 / 夹胶红 —— 数据看板与 3D 布局色一致,演示讲解"线在哪"可互相指认。
export const LINE_DEFS = [
  { key: 'cutting', name: '切割线', states: ['PENDING_CUT', 'CUTTING'], taktKey: 'CUTTING', color: '#3f7fbf' },
  { key: 'edging', name: '磨边线', states: ['EDGING', 'WASHING'], taktKey: 'EDGING', color: '#4aa87c' },
  { key: 'tempering', name: '钢化线', states: ['TEMPERING'], taktKey: 'TEMPERING', color: '#d96c3f' },
  { key: 'insulating', name: '中空线', states: ['INSULATING'], taktKey: 'INSULATING', color: '#8a6fbf' },
  { key: 'laminating', name: '夹胶线', states: ['LAMINATING'], taktKey: 'LAMINATING', color: '#c05a6e' },
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class LineStatus {
  constructor(cfg = SIM) {
    this.cfg = cfg;
  }

  // 产线视图快照(ctx = { perState, takts?, util? }):
  //   perState —— 状态在制分布(键 = 中文状态名;缺省空 = 全待料);
  //   takts/util —— 调度器节拍/利用率(缺省现算,与 T-044 同源)。
  // 返回 { lines: [每线派生视图], wip: 全厂在制合计(线内求和,不含成品) }
  snapshot(ctx = {}) {
    const cfg = this.cfg;
    const st = SIM.states; // 状态键 → 中文名映射(与玻璃状态机同源)
    const takts = ctx.takts || stageTakts(cfg);
    const util = ctx.util || utilizations(cfg);
    const perState = ctx.perState || {};
    const capCfg = cfg.linesPanel.capacity;
    const runLoad = cfg.linesPanel.lamp.runLoad;
    const lines = LINE_DEFS.map((def) => {
      // ① 在制数:组内各状态求和(perState 键 = 中文状态名)
      const inLine = def.states.reduce((s, k) => s + (perState[st[k]] || 0), 0);
      // ② 实时负载:在制数 ÷ 设计容量,钳 [0,1]
      const cap = capCfg[def.key] || 2;
      const load = clamp01(inLine / cap);
      // ③ 设计利用率(静态产能配置:工序节拍 ÷ 瓶颈)与实时利用率(设计 × 负载)
      const designUtil = +(util[def.taktKey] ?? 0).toFixed(4);
      const utilReal = +(designUtil * load).toFixed(4);
      // ④ 状态灯:按负载分档(运行 / 轻载 / 待料)。P1 ⑤c 起由单一事实源派生,
      //    三态词与本行分档规则同改一处,杜绝派生层与渲染层各自硬编码。
      const lamp = lineLampOf(inLine, load, runLoad);
      return {
        key: def.key,
        name: def.name,
        color: def.color,
        takt: +takts[def.taktKey].toFixed(1), // 主工序设计节拍(秒/片,静态展示产线能力)
        designUtil,
        inLine,
        capacity: cap,
        load: +load.toFixed(3),
        utilReal,
        lamp,
      };
    });
    return { lines, wip: lines.reduce((s, l) => s + l.inLine, 0) };
  }
}
