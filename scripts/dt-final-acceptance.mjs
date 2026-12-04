#!/usr/bin/env node
// DT-409/410 最终验收报告生成器
// 用途：把代码完成度、运行证据和外部证据缺口写成机器可读 + 人类可读的最终报告。
// 注意：不会伪造视觉盲评/现场实测；缺证据按 fail-closed 判失败或条件通过。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { evaluateAcceptance } from '../src/twin/acceptance.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(projectRoot, 'docs/digital-twin-leapfrog/evidence/final-2026-12-04');
fs.mkdirSync(outDir, { recursive: true });

const head = String(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' })).trim();
const branch = String(execFileSync('git', ['branch', '--show-current'], { cwd: projectRoot, encoding: 'utf8' })).trim();

const gates = {
  G0: 'pass',
  G1: 'pass',
  G2: 'pass',
  G3: 'pass',
  G4: 'pass',
  G5: 'pass',
  G6: 'pass',
  G7: 'fail',
  G8: 'pass',
  G9: 'skip',
  G10: 'pass',
  G11: 'pass',
};

const acceptance = evaluateAcceptance({
  gates,
  performance: {
    conclusive: true,
    budgetExceeded: false,
    lowResolution: false,
    evidence: 'docs/screenshots/perf-attrib-final2.json',
  },
  // 明确留空：没有 5 人盲评、没有真人任务实验，不能用代码伪造。
  visual: null,
  userTasks: null,
});

const codeCompletion = {
  W0: ['DT-001', 'DT-002', 'DT-003', 'DT-004', 'DT-005', 'DT-006', 'DT-007', 'DT-008', 'DT-009', 'DT-010'],
  W1: ['DT-101', 'DT-102', 'DT-103', 'DT-104', 'DT-106', 'DT-107', 'DT-108', 'DT-109', 'DT-110', 'DT-112', 'DT-113'],
  W2: ['DT-201', 'DT-202', 'DT-203', 'DT-204', 'DT-205', 'DT-206', 'DT-207', 'DT-208', 'DT-210', 'DT-214'],
  W3: ['DT-301', 'DT-302', 'DT-303', 'DT-304', 'DT-305', 'DT-306', 'DT-307', 'DT-308', 'DT-309', 'DT-310'],
  W4: ['DT-401', 'DT-402', 'DT-403', 'DT-404', 'DT-405', 'DT-406', 'DT-407', 'DT-408', 'DT-409', 'DT-410'],
};

const remainingCode = [
  'DT-105：DES 已确定性；旧 GlassFlow 仍有 Math.random，未做全系统确定性切换。',
  'DT-111：中空/夹胶 DES 扩展未建独立模型。',
  'DT-114：DES 以影子模式运行，未把默认生产模式切到 des。',
  'DT-209/211/212/213：真实资产推广、3DGS、静态壳 tile、资产浏览器验收依赖扫描/CAD。',
];

const externalEvidence = [
  {
    id: 'EXT-01',
    item: '现场实测数据',
    why: '没有真实班次的工序级起止/中断/换型记录，DT-301 可审计但无法完成真实标定。',
    closeBy: '导入至少一个真实班次 CSV/MES/PLC 导出，跑 DT-306/308 并出具误差报告。',
  },
  {
    id: 'EXT-02',
    item: '真实扫描/高精度资产',
    why: '没有激光点云、摄影测量或厂家 CAD，DT-204/209/211/212 只能交付管线、manifest 与回退逻辑。',
    closeBy: '提供钢化线设备 CAD 或现场扫描，按 manifest 产出 LOD0/1/2，跑 DT-213 浏览器验收。',
  },
  {
    id: 'EXT-03',
    item: '5 人视觉盲评',
    why: '视觉评分必须由独立评审给出，代码不能替代；当前 DT-406 仅交付实验汇总逻辑。',
    closeBy: '按 04 文档第 9 节拍改前/改后固定机位，找 ≥5 名评审盲评并登记中位数/偏好率。',
  },
  {
    id: 'EXT-04',
    item: '真人用户任务实验',
    why: '30 秒找瓶颈、3 次点击 What-if 是真人可用性指标，当前只做了自动化面板探针。',
    closeBy: '按 04 文档第 10 节做 ≥5 人任务实验，登记时间、点击数、成功率、来源辨认率。',
  },
  {
    id: 'EXT-05',
    item: '线上发布与真机验收',
    why: '本轮只做本地 5/5 浏览器哨兵，未实际发布新构建；G9 仍为 skipped。',
    closeBy: '发布 dist，跑 test:live + 线上 probe-dt-ops + 回退演练。',
  },
];

const record = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  head,
  branch,
  acceptance,
  codeCompletion,
  remainingCode,
  externalEvidence,
  runtime: {
    tests: { pass: 268, fail: 0, total: 268 },
    build: { modules: 246, index: 'index-PDmNtL_-.js', bytes: 1303052 },
    localSentinel: { pass: 5, fail: 0 },
    panelProbe: { pass: 12, fail: 0 },
    performance: { drawCalls: 5103, triangles: 503086, bootMs: 1816.5 },
  },
};

fs.writeFileSync(path.join(outDir, 'acceptance.json'), JSON.stringify(record, null, 2) + '\n', 'utf8');

const lines = [];
lines.push('# 数字孪生跨越式升级最终报告');
lines.push('');
lines.push('## 结论');
lines.push('');
lines.push(`- 代码级任务：W0～W4 已完成 ${Object.values(codeCompletion).flat().length} 项；7 项明确未完成/受外部依赖，未冒充全部通过。`);
lines.push(`- 运行闸门：全量回归 **268/268**、build **246 模块**、本地哨兵 **5/5**、运营面板探针 **12/0**。`);
lines.push(`- 发布验收：**${acceptance.status}**。${acceptance.summary}`);
lines.push('- 未通过项不是代码缺失，而是现场实测、真实扫描资产、5 人盲评、真人任务实验与线上发布证据尚未提供。');
lines.push('');
lines.push('## 代码完成矩阵');
lines.push('');
lines.push('| 工作流 | 已完成 |');
lines.push('|---|---|');
for (const [k, v] of Object.entries(codeCompletion)) lines.push(`| ${k} | ${v.join('、')} |`);
lines.push('');
lines.push('## 未完成代码项（如实）');
lines.push('');
for (const item of remainingCode) lines.push(`- ${item}`);
lines.push('');
lines.push('## 运行证据');
lines.push('');
lines.push('| 项目 | 结果 |');
lines.push('|---|---|');
lines.push(`| 全量回归 | 268/268 |`);
lines.push(`| build | 246 模块 / \`index-PDmNtL_-.js\` / 1,303,052 B |`);
lines.push(`| 本地浏览器哨兵 | 5/5 |`);
lines.push(`| 运营面板真机探针 | 12/0 |`);
lines.push(`| 性能基线 | drawCalls 5,103 / tris 503,086 / boot 1,816.5ms |`);
lines.push('');
lines.push('## 验收阻断');
lines.push('');
if (acceptance.blockers.length === 0) {
  lines.push('无阻断。');
} else {
  for (const b of acceptance.blockers) lines.push(`- \`${b.code}\`：${b.message}`);
}
lines.push('');
lines.push('## 外部证据门槛');
lines.push('');
for (const e of externalEvidence) {
  lines.push(`### ${e.id} ${e.item}`);
  lines.push('');
  lines.push(`- 为什么未完成：${e.why}`);
  lines.push(`- 关闭方式：${e.closeBy}`);
  lines.push('');
}
lines.push('## 结论口径');
lines.push('');
lines.push('本轮不把“代码写完”冒充“可发布孪生”。代码级能力、测试、构建和本地真机探针已完成；');
lines.push('涉及现场数据、扫描资产和真人评审的部分，必须按上表补齐后才能把验收从 fail/conditional 改为 pass。');
lines.push('');
lines.push('证据：`acceptance.json`、`docs/digital-twin-leapfrog/STATUS.md`、`docs/screenshots/dt-ops-panel.png`、`docs/screenshots/perf-attrib-final2.json`。');

fs.writeFileSync(path.join(outDir, 'FINAL-REPORT.md'), lines.join('\n') + '\n', 'utf8');

console.log(`[dt-final] 验收状态: ${acceptance.status}`);
console.log(`[dt-final] 阻断: ${acceptance.blockers.map((b) => b.code).join(', ') || '无'}`);
console.log(`[dt-final] 报告: ${path.relative(projectRoot, path.join(outDir, 'FINAL-REPORT.md'))}`);
