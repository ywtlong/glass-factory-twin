// 订单看板(T-051,M5 数据驾驶舱第六任务):当前订单进度、交期倒计时
// 定位:M5"数据驾驶舱"第六块 —— 订单执行看板:把调度器订单池(T-044)组织成
//     "每笔订单现在做到哪、还剩多少时间"的实时视图,演示讲解"订单交付管理"。
// 架构:沿用"纯逻辑模块 + UI 组件 + main.js 驱动"三件套:
//   · 本模块(OrderBoard)= 纯派生零状态(比 KpiSim 更简单,同 T-047 LineStatus):
//     输入 = 调度器订单列表(orders)+ 状态机(flow:在制分布)+ 当前仿真时间(now),
//     输出 = 看板快照,不持有任何内部状态,node 可直接测试;
//   · src/ui/order-panel.js = 订单看板 DOM 组件(右上 KPI 下方,订单卡片竖排);
//   · main.js = 0.25s 节流 refresh(scheduler.orders + glassFlow + glassFlow.time)。
// 看板每行派生(见 snapshot):
//   · 进度 progress = 完工**件数** ÷ 订单**件数**(进度条)——
//     A2 第 3 轮:分子分母同为件口径(中空 1 件 = lead + mate 两片,逐片计数会使
//     进度提前满格并提前判"已完工");
//   · 交期倒计时 remain = 预计完工(eta)− 当前仿真时间(实时递减,0 封底);
//   · 交期状态 lamp:完工(绿)/ 超期(红:eta 已过未完工)/ 紧张(橙:剩余时间不足
//     按瓶颈节拍完工)/ 生产中(蓝:时间充裕)/ 计划(灰:未下发);
//   · 当前工序 stage:该订单在制玻璃的状态分布取最多者(如"钢化 3 片"),
//     无在制时按订单状态给"待进厂 / 流转间隙 / 已完工"。
// 语义:与 T-045 时钟天然联动 —— now = glassFlow.time,暂停/重置随之冻结/复位;
//     真实 telemetry 接入(T-055 数据接口抽象层)后 orders 由接口数据驱动。
// 2026-11-12 ⑤c 后续子项:交期状态灯五态词表 / 中文标签 / 分档规则 / 汇总条件
//     统一由 config/order-lamp-palette.js 派生(零 DOM 纯函数事实源),本文件不再
//     各自硬编码五态字面量;不同语义层不硬对照,见 params §16.5 / §20。
import { SIM } from '../config/simulation-config.js';
import { bottleneck } from '../simulation/scheduler.js';
import {
  ORDER_LAMP_IN_PROD, ORDER_LAMP_PLANNED, ORDER_LAMP_DONE, ORDER_LAMP_OVERDUE_STATE,
  orderLampOf, orderLampLabel,
} from '../config/order-lamp-palette.js';

// 交期倒计时展示文本:秒 → "MM:SS"(≤1 小时)/ "H:MM:SS"(超 1 小时),0 封底
// (与 T-045 时钟条 fmtClock 同族格式;测试直接断言文本)
export function fmtCountdown(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60) % 60;
  const h = Math.floor(s / 3600);
  const mm = String(m).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export class OrderBoard {
  constructor(cfg = SIM) {
    this.cfg = cfg;
  }

  // 看板快照(纯派生,只取决于输入):
  //   orders —— 调度器订单列表(scheduler.orders,带 done/count/status/eta/etaText);
  //   flow   —— 状态机实例(需 pieces Map / order 数组 / time;测试可伪造同构对象);
  //   now    —— 当前仿真时间(缺省取 flow.time;显式传入便于测试定格);
  //   takt   —— 产线瓶颈节拍(秒/片,缺省现算与调度器同源;交期"紧张"判定分母)。
  snapshot({ orders = [], flow = null, now = null, takt } = {}) {
    const t = now === null && flow ? flow.time : now || 0;
    const tk = takt || bottleneck(this.cfg).takt;
    const rows = [];
    for (const o of orders) {
      rows.push(this._row(o, flow, t, tk));
    }
    const inProd = rows.filter((r) => ORDER_LAMP_IN_PROD.includes(r.lamp)).length;
    return {
      total: rows.length,
      planned: rows.filter((r) => r.lamp === ORDER_LAMP_PLANNED).length,
      inProd,
      doneOrders: rows.filter((r) => r.lamp === ORDER_LAMP_DONE).length,
      takt: +tk.toFixed(1),
      rows,
    };
  }

  // 单笔订单行派生(内部;orders/flow 同 snapshot 入参)
  _row(o, flow, t, tk) {
    // A2 第 3 轮:count 与 done 均为**件**口径(o.done 由 scheduler.refresh 按 lead 片统计),
    // Math.min 仅作越界防御,不再用于掩盖口径错配。
    const count = o.count || 0;
    const done = Math.min(o.done || 0, count);
    const progress = count > 0 ? done / count : 0;
    // 在制分布(排除已完工):orderId 匹配 → 状态计数 → 主工序
    const dist = {};
    let inWip = 0;
    if (flow) {
      for (const id of flow.order || []) {
        const p = flow.pieces && flow.pieces.get(id);
        if (!p || p.orderId !== o.id || p.state === 'FINISHED') continue;
        if (p.kitRole === 'mate') continue; // A2 第 3 轮:配片随主片流转,不单独计件
        dist[p.state] = (dist[p.state] || 0) + 1;
        inWip += 1;
      }
    }
    let stageKey = null;
    let stageCount = 0;
    for (const k of Object.keys(dist)) {
      if (dist[k] > stageCount) { stageCount = dist[k]; stageKey = k; }
    }
    // 当前工序展示文本:有在制 → "钢化 3 片"(其余在途合并);无在制按订单状态
    let stageText;
    if (stageKey) {
      const nm = this.cfg.states[stageKey] || stageKey;
      stageText = `${nm} ${stageCount} 片`;
      if (inWip > stageCount) stageText += ` · 另 ${inWip - stageCount} 片在途`;
    } else {
      stageText = done >= count ? '已完工' : o.status === '生产中' ? '流转间隙' : '待进厂';
    }
    // 交期状态:完工 > 超期 > 紧张 > 生产中 > 计划(分档规则与中文标签均由唯一事实源派生)
    const remain = Math.max(0, o.eta - t);
    const lamp = orderLampOf({
      done, count, eta: o.eta, now: t, status: o.status, inWip, takt: tk,
    });
    const lampText = orderLampLabel(lamp);
    return {
      id: o.id,
      customer: o.customer,
      type: o.type,
      count,
      done,
      status: o.status,
      progress: +progress.toFixed(3),
      remain: +remain.toFixed(1),
      remainText: fmtCountdown(remain),
      overdue: lamp === ORDER_LAMP_OVERDUE_STATE,
      lamp,
      lampText,
      stageText,
      inWip,
      eta: +o.eta.toFixed(1),
    };
  }
}
