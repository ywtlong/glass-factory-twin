// T-081 截图画廊:docs/screenshots 完整基线更新
// 在当前最终版本(含 M6 视觉质感 / M7 演示体验)上重新拍摄一套"演示基线"机位,
// 覆盖全厂鸟瞰 / 五条产线 / 物流 / 仓储 / 数据驾驶舱 / 夜景 / 纯净帧,
// 与自动化逐轮留存的任务截图(T-XXX)并存,作为客户演示与视觉回归基线。
//
// 用法:node scripts/gallery-shots.cjs(需先启动 dev server 于 127.0.0.1:5199)
// 机位表:每个机位 = { file, cam:[x,y,z], tgt:[x,y,z], mode:'day'|'night'|'clean' }
//   —— 摆位经 __CAMERA__/__CONTROLS__ 直接写相机 + controls.update()(T-080 同款),
//      先停自动导览/多视角/聚焦防覆写;截图走 agent-browser 同进程链。
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const AB = 'C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js';
const BASE = 'http://127.0.0.1:5199/';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');

// ---------- 机位表(世界坐标:厂区 +Z 为南;每机位中文说明) ----------
const SHOTS = [
  { file: 'G01-全厂鸟瞰.png', cam: [60, 42, 60], tgt: [0, 4, 0], mode: 'day', note: '全厂鸟瞰(默认开场机位,五线+物流+仓储同框)' },
  { file: 'G02-切割线全景.png', cam: [-22, 14, -26], tgt: [-38, 1, -14], mode: 'day', note: '切割线:原片上片+CNC 切割机(龙门刀头/围栏)' },
  { file: 'G03-磨边线全景.png', cam: [-20, 12, 12], tgt: [-32, 1, 4], mode: 'day', note: '磨边线:四边磨边机+玻璃清洗机(水雾粒子)' },
  { file: 'G04-钢化炉加热段.png', cam: [13, 7, -1], tgt: [0, 1.6, 7.6], mode: 'day', note: '钢化炉加热段(发热丝剖视+热浪辉光)' },
  { file: 'G05-风栅急冷段.png', cam: [9, 6, 24], tgt: [0, 1.6, 20.5], mode: 'day', note: '风栅急冷段(上下风栅+导流风板+风机)' },
  { file: 'G06-下片台质检灯.png', cam: [10, 4.6, 36], tgt: [0, 2.4, 28], mode: 'day', note: '钢化线下片台(出片质检检查灯+卸片机械手)' },
  { file: 'G07-中空线全景.png', cam: [-20, 15, 18], tgt: [-36, 1, 26], mode: 'day', note: '中空线:立式清洗+铝框装配+合片压合+自动打胶' },
  { file: 'G08-夹胶线全景.png', cam: [44, 14, 18], tgt: [33, 1, 26], mode: 'day', note: '夹胶线:合片室+真空辊压机+高压釜' },
  { file: 'G09-AGV物流.png', cam: [12, 6, 42], tgt: [14, 0.8, 33], mode: 'day', note: '激光导航 AGV 南主干道巡线(雷达扫描束)' },
  { file: 'G10-智能立体仓库.png', cam: [-27, 12, -43], tgt: [-33, 2, -33], mode: 'day', note: '智能立体仓库(巷道堆垛机+出入库输送线)' },
  { file: 'G11-数据驾驶舱.png', cam: [40, 24, 42], tgt: [0, 6, 10], mode: 'day', note: '数据驾驶舱机位(看板+3D 同框)' },
  { file: 'G12-夜景模式.png', cam: [60, 42, 60], tgt: [0, 4, 0], mode: 'night', note: '夜景模式(工矿灯照明,自发光件成焦点)' },
  { file: 'G13-纯净演示帧.png', cam: [60, 42, 60], tgt: [0, 4, 0], mode: 'clean', note: '纯净演示帧(U 键隐藏全部 UI,录屏/截图用)' },
];

function ab(args, timeout = 45000) {
  const r = spawnSync('node', [AB, ...args], {
    env: {
      ...process.env,
      AGENT_BROWSER_PROXY_BYPASS: 'localhost,127.0.0.1,::1',
      HTTP_PROXY: '',
      HTTPS_PROXY: '',
      NO_PROXY: '*',
    },
    encoding: 'utf8',
    timeout,
  });
  return { status: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim() };
}

const strip = (raw) => (raw || '').trim().replace(/^"|"$/g, '');

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

// 摆位 eval(单行):停三镜头 → 相机/目标写位 → controls.update()
function poseEval(cam, tgt, mode) {
  const [cx, cy, cz] = cam;
  const [tx, ty, tz] = tgt;
  const parts = [];
  parts.push('if(window.__AUTOTOUR__)window.__AUTOTOUR__.stop()');
  parts.push('if(window.__VIEWPRESETS__)window.__VIEWPRESETS__.stop()');
  parts.push('if(window.__DEVICEFOCUS__)window.__DEVICEFOCUS__.stop()');
  // 模式:night 切夜景 / clean 进纯净帧(先恢复日景再切纯净,避免夜景残留)
  if (mode === 'night') parts.push('if(window.__DAYNIGHT__)window.__DAYNIGHT__.setMode("night")');
  else parts.push('if(window.__DAYNIGHT__)window.__DAYNIGHT__.setMode("day")');
  if (mode === 'clean') {
    parts.push('var sm=window.__SCREENMARK__;if(sm&&!sm.snapshot().pure)sm.toggle()');
  } else {
    parts.push('var sm=window.__SCREENMARK__;if(sm&&sm.snapshot().pure)sm.toggle()');
  }
  // 选中设备面板收起(纯净画面更干净)
  parts.push('if(window.__DEVICE_SELECT__)window.__DEVICE_SELECT__(null)');
  parts.push(`window.__CAMERA__.position.set(${cx},${cy},${cz})`);
  parts.push(`window.__CONTROLS__.target.set(${tx},${ty},${tz})`);
  parts.push('window.__CONTROLS__.update()');
  return '(function(){' + parts.join(';') + ';return "ok";})()';
}

console.log('① 打开页面 + 就绪检查');
let r = ab(['open', BASE]);
console.log('   open status:', r.status);
r = ab(['wait', '2500']);
const boot = ab(['eval', 'document.body.dataset.bootErr || "none"']);
ok(boot.stdout.includes('none'), `bootErr none(实际 ${boot.stdout.slice(0, 60)})`);
ok(ab(['eval', '!!document.querySelector("canvas")']).stdout.includes('true'), 'canvas 已渲染');

console.log('② 逐机位摆位 + 截图(共 ' + SHOTS.length + ' 张)');
for (const s of SHOTS) {
  const file = path.join(OUT, s.file);
  // 机位模式变化(夜景/纯净)在不同机位间需正确恢复
  r = ab(['eval', poseEval(s.cam, s.tgt, s.mode)]);
  if (r.status !== 0 || !r.stdout.includes('ok')) {
    console.log(`  ✗ 摆位失败 ${s.file}(status ${r.status} stdout ${r.stdout.slice(0, 80)})`);
    fail += 1;
    continue;
  }
  ab(['wait', '1600']); // 等相机收敛 + 动画推进数帧
  r = ab(['screenshot', file]);
  if (fs.existsSync(file)) {
    const sz = fs.statSync(file).size;
    const healthy = sz > 100 * 1024;
    ok(healthy, `${s.file} ${Math.round(sz / 1024)}KB(${s.note})`);
  } else {
    console.log(`  ✗ 截图未生成 ${s.file}`);
    fail += 1;
  }
}

console.log('③ 收尾:恢复日景 + 退出纯净帧 + 全场景健康复查');
r = ab(['eval',
  '(function(){if(window.__DAYNIGHT__)window.__DAYNIGHT__.setMode("day");' +
  'var sm=window.__SCREENMARK__;if(sm&&sm.snapshot().pure)sm.toggle();' +
  'return "ok";})()']);
const nan = strip(ab(['eval',
  '(function(){var s=window.__SCENE__;if(!s)return "noscene";var n=0;' +
  'function walk(o){if(!o)return;var p=o.position,m=o.rotation;' +
  'if(p&&(!isFinite(p.x)||!isFinite(p.y)||!isFinite(p.z)))n++;' +
  'if(m&&(!isFinite(m.x)||!isFinite(m.y)||!isFinite(m.z)))n++;' +
  'if(o.children)for(var i=0;i<o.children.length;i++)walk(o.children[i]);}walk(s);return String(n);})()']).stdout);
ok(nan === '0', `全场景无 NaN(实际 ${nan} 个)`);

ab(['close']);
console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
