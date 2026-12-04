// 主循环作用域守卫(2026-10-08 新增)—— 针对"回归全绿但线上全黑"盲区的静态断言
//
// 由来:main.js 曾在 autoclave.setIdle 回调里写 n('夹胶') —— 而 n 只是 collectDevRaw()
//   函数体内的局部助手,该回调作用域里并不存在 → 每帧 ReferenceError → 主循环在
//   设备统一 update 处中断、render 永不执行 = 整屏黑。192/192 回归全绿,因为所有测试
//   都是 node 直测模块,没有任何用例驱动浏览器 animate 循环 → 系统性盲区。
//
// 本守卫做三件事:
//   ① 主循环必须包 try/catch(单帧异常不再等于永久全黑)
//   ② window.__FRAME_ERRORS__ 必须暴露(真机哨兵据此断言 0 帧异常)
//   ③ 高危形态扫描:collectDevRaw() 的局部助手(n/ps/rpm/es 等)不得在该函数体外被调用
//
// 用法:node scripts/test-main-scope-guards.mjs
import { readFileSync } from 'node:fs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log('  ✓ ' + name); }
  else { fail += 1; console.log('  ✗ ' + name); }
};

const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const lines = src.split(/\r?\n/);

console.log('① 主循环帧级容错(防"单帧异常 → 永久全黑")');
{
  const animateStart = lines.findIndex((l) => /^function animate\(\) \{/.test(l));
  ok(animateStart > 0, 'main.js 定义 animate() 主循环');
  const body = lines.slice(animateStart, animateStart + 4200).join('\n');
  ok(/requestAnimationFrame\(animate\);\s*\n\s*try \{/.test(body), 'rAF 重排在 try 之外(异常也不断帧调度)');
  ok(/\} catch \(err\) \{/.test(body), '主循环体包 try/catch');
  ok(/frameErrorCount \+= 1/.test(body), '异常计数留痕(frameErrorCount)');
  ok(/frameErrors\.push\(/.test(body), '异常明细留痕(frameErrors 环形,上限 200)');
  ok(/__FRAME_ERRORS__/.test(src), 'window.__FRAME_ERRORS__ 调试钩子已暴露');
  ok(/count: \(\) => frameErrorCount/.test(src), '__FRAME_ERRORS__.count() 可读(真机哨兵断言入口)');
}

console.log('② 高危形态扫描:局部助手不得越过作用域');
{
  // 提取 collectDevRaw 函数体边界(花括号配对)
  const fnStart = lines.findIndex((l) => /^function collectDevRaw\(\) \{/.test(l));
  ok(fnStart > 0, '定位 collectDevRaw() 函数体');
  let depth = 0;
  let fnEnd = -1;
  for (let i = fnStart; i < lines.length; i += 1) {
    depth += (lines[i].match(/\{/g) || []).length;
    depth -= (lines[i].match(/\}/g) || []).length;
    if (depth === 0 && i > fnStart) { fnEnd = i; break; }
  }
  ok(fnEnd > fnStart, `collectDevRaw 作用域 ${fnStart + 1} → ${fnEnd + 1}`);

  // 该函数体内的局部助手(排除注释行)
  const locals = ['n', 'ps', 'rpm', 'es', 'ts', 'tsSet', 'procAutoStage', 'procArgon'];

  // 判断某行某标识符是否在其**祖先作用域链**上有声明 —— const/let 不提升(TDZ),
  // 故只需向上查找:存在任一更早的 (const|let|var|function) NAME 声明即合法。
  // 简化依据:本次盲区的形态是"全文件仅有一处声明(在 collectDevRaw 内),而另一处
  // 回调毫无声明";该形态下向上回溯必然找不到声明 → 稳定命中。反之嵌套块(if/forEach)
  // 内的同名局部变量,其声明就在更外层上方 → 正确判为合法,不产生假阳性。
  function hasDeclarationAbove(idx, name) {
    const declRe = new RegExp('(const|let|var|function)\\s+' + name + '\\b');
    for (let i = idx - 1; i >= 0; i -= 1) {
      if (declRe.test(lines[i])) return true;
    }
    return false;
  }

  const strays = [];
  for (const name of locals) {
    const re = new RegExp('\\b' + name + '\\b');
    for (let i = 0; i < lines.length; i += 1) {
      if (i >= fnStart && i <= fnEnd) continue;
      const line = lines[i];
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue; // 注释不算
      if (!re.test(line)) continue;
      // 只看"作为调用/取值使用"的形态,避免把同名属性(key: n、.n、xxxN)误判
      const suspicious =
        new RegExp('\\b' + name + '\\s*\\(').test(line) ||
        new RegExp('[=(,:\\[\\s]' + name + '\\s*[\\.\\[]').test(line);
      if (!suspicious) continue;
      if (hasDeclarationAbove(i, name)) continue; // 本作用域有自己的同名局部 → 合法
      strays.push(`${i + 1}: ${line.trim().slice(0, 110)}`);
    }
  }
  ok(
    strays.length === 0,
    strays.length === 0
      ? 'collectDevRaw 局部助手无作用域外调用(本次线上全黑根因形态)'
      : '发现作用域外引用:\n      ' + strays.slice(0, 6).join('\n      ')
  );
}

console.log('③ 设备 setIdle 回调内不得依赖采集器局部助手');
{
  // setIdle 回调是每帧执行路径,抛错即整帧中断 —— 抽查其内部是否再出现裸 n(
  const idleBlocks = [];
  lines.forEach((l, i) => { if (/\.setIdle\(\(t[,)]/.test(l)) idleBlocks.push(i); });
  ok(idleBlocks.length > 0, `main.js 注册 ${idleBlocks.length} 处 setIdle 回调`);
  const bad = [];
  for (const start of idleBlocks) {
    let depth = 0;
    let began = false;
    for (let i = start; i < lines.length; i += 1) {
      depth += (lines[i].match(/\{/g) || []).length;
      depth -= (lines[i].match(/\}/g) || []).length;
      if (depth > 0) began = true;
      if (/^\s*(\/\/|\*)/.test(lines[i])) continue;
      if (/\bn\(/.test(lines[i])) bad.push(`${i + 1}: ${lines[i].trim().slice(0, 100)}`);
      if (began && depth <= 0) break;
    }
  }
  ok(bad.length === 0, bad.length === 0 ? 'setIdle 回调内无裸 n( 调用' : '发现:\n      ' + bad.join('\n      '));
}

console.log('---');
console.log(`test-main-scope-guards: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
