// test-lod-runtime 的变异体矩阵(DT-204)
// 运行:node scripts/_mutants-lod-runtime-1207.mjs
//
// 有效性判据(唯一):**原实现必绿、变异后必红,且首条失败归因互异**。
// 只"全杀"还不够 —— 若所有变异体都死在同一条断言上,说明判据集只有一处在起作用。
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const SRC = 'src/core/lod-projection.js';
const RUNTIME = 'src/core/lod-runtime.js';
const TEST = 'scripts/test-lod-runtime.mjs';

const mutants = [
  {
    id: 'M1',
    label: '投影退回"球心深度近似"(廉价错法)',
    file: SRC,
    find: 'const projected = viewportHeightPx * tanHalf * (1 / nearDepth - 1 / farDepth);',
    replace: 'const projected = (viewportHeightPx * tanHalf * 2 * r) / zc;',
  },
  {
    id: 'M2',
    label: '深度取绝对值(背后设备被当成前方)',
    file: SRC,
    find: 'return { x, y, zc, r, rawZ: z, inFront: z < 0 };',
    replace: 'return { x, y, zc: Math.abs(z), r, rawZ: z, inFront: true };',
  },
  {
    id: 'M3',
    label: '去掉 inFront 判定(只判 zc<=near)',
    file: SRC,
    find: 'if (camSphere.inFront === false) return out;',
    replace: 'if (false) return out;',
  },
  {
    id: 'M4',
    label: '去掉 zc 非有限守卫(NaN 变成"可见")',
    file: SRC,
    find: 'if (!_isFiniteNumber(zc)) return out;',
    replace: 'if (false) return out;',
  },
  {
    id: 'M5',
    label: '相机运动门限失效(恒判"没动")',
    file: SRC,
    find: 'return Math.sqrt(dx * dx + dy * dy + dz * dz) > p;',
    replace: 'return false;',
  },
  {
    id: 'M6',
    label: '实例矩阵不乘(整批实例只算一个球)',
    file: SRC,
    find: 'for (let k = 0; k < 4; k++) sum += mw(row, k) * mi(k, col);',
    replace: 'for (let k = 0; k < 4; k++) sum += (row === col ? 1 : 0) * mi(k, col);',
  },
  {
    id: 'M7',
    label: '多实例设备取"最不显眼"的球(应取最显眼)',
    file: SRC,
    find: 'if (!best || frac.screen > best.screen || (frac.screen === best.screen && frac.distanceM < best.distanceM)) {',
    replace: 'if (!best || frac.screen < best.screen) {',
  },
  {
    id: 'M8',
    label: '不可见设备也参与选级(吃光名额)',
    file: SRC,
    find: `    if (!best) {
      // 不可见的设备不参与名额竞争(否则背后的设备会把 LOD0 名额吃光)
      skipped.hidden++;
      continue;
    }`,
    replace: `    if (!best) {
      skipped.hidden++;
      best = { screen: 0, screenPx: 0, distanceM: 1e9, clipped: false, sphere: null };
    }`,
  },
  {
    id: 'M9',
    label: '未标注档位的子节点也被隐藏(绑定包装层消失)',
    file: SRC,
    find: `      if (!_isFiniteNumber(lv)) {
        // 未标注档位的子节点(例如绑定时的包装层)保持可见,避免"绑上去但整台消失"
        continue;
      }`,
    replace: '      if (!_isFiniteNumber(lv)) { targets.push({ node: child, level: -1, visible: false }); continue; }',
  },
  {
    id: 'M10',
    label: '视口高为 0 不再兜底(整批设备静默丢失)',
    file: RUNTIME,
    find: '    if (h > 0) return h;',
    replace: '    return 0;',
  },
  {
    id: 'M11',
    label: '停用不归还零件(容器拆了零件跟着走)',
    file: RUNTIME,
    // **锚点必须唯一**:同样的 `c.remove(child); root.add(child); root.remove(c);`
    // 在 _adopt 的异常回滚里也有,只给循环体会被前一处命中 ⇒ 变异落到走不到的分支,
    // 判据看起来"存活"其实是变异没生效。这里带上"单个容器失败不阻断其余"这条
    // disable 独有的注释,保证只改 disable。
    find: `          root.remove(c);
        } catch {
          /* 单个容器失败不阻断其余 */
        }`,
    replace: `          void c;
        } catch {
          /* 单个容器失败不阻断其余 */
        }`,
  },
  // M11b(「停用只摘容器不还零件」)已于 2026-12-07 删除:
  // 它原本打的是 disable() 里"把容器残余子件还回根组"的兜底句。该兜底在
  // `_restoreParts` 逐件归位之后**不可达**(容器只持有 d.parts,归位即搬空),
  // 属于死代码,已随本轮一并删掉。M11(不归还零件)与 M18/M18b(归还错位置)
  // 覆盖同一风险面,且都能被真实判据杀死 —— 不再用一条打不到的分支凑数。
  {
    id: 'M18',
    label: '停用一律还到设备根组(2026-12-07 真缺陷本体:静态隐藏层组失效)',
    file: RUNTIME,
    // 这一行就是本轮修复的核心。改成无条件 `root` 即复现"零件被拉平到根、
    // 静态层组 visible=false 再也管不住它们"的原缺陷。
    find: '      const want = parentOf ? parentOf[i] : root;',
    replace: '      const want = root;',
  },
  {
    id: 'M18b',
    label: '原父记录被写成根组(等价于从未记录原父)',
    file: RUNTIME,
    // 锚点用**赋值语句**而不是上面的 `const origParent = ...`:
    // 后者与 `_restoreParts` 里的读取行共享前缀,多加缩进才能唯一;这里取更稳的落点。
    find: '    entry.origParent = origParent;',
    replace: '    entry.origParent = origParent.map(() => root);',
  },
  {
    id: 'M16',
    label: '节流把分帧冻住(只剩前 8 台被选级)',
    file: RUNTIME,
    find: 'const swept = state.sweepDone === true;',
    replace: 'const swept = false;',
  },
  {
    id: 'M17',
    label: '设备级球退回"取最大那颗单球"(整台按零件大小参与选级)',
    file: SRC,
    find: '    if (d + r > best) {',
    replace: '    if (r > best) {',
  },
  {
    id: 'M12',
    label: '档位可见性不逐级累加(只剩本档 → 中档缺主体)',
    file: RUNTIME,
    find: '          t.visible = item.level === 0 ? true : lv >= item.level;',
    replace: '          t.visible = lv === item.level;',
  },
  {
    id: 'M13',
    label: 'noMerge 设备也硬套(整台消失)',
    file: RUNTIME,
    find: `    if (root.userData && (root.userData.noMerge || root.userData.noInstance)) {
      return { ok: false, reason: 'NORMALIZED_NO_MERGE' };
    }`,
    replace: '    void root;',
  },
  {
    id: 'M14',
    label: '默认启用(禁用语义失效 → 改前场景被动手脚)',
    file: RUNTIME,
    find: "    enabled: false, // 默认关闭:不启用就零副作用",
    replace: '    enabled: true,',
  },
  {
    id: 'M15',
    label: '相机静止也重算(due 恒真,节流失效)',
    file: RUNTIME,
    find: '      if (!due) {',
    replace: '      if (false) {',
  },
];

function runTest() {
  try {
    const out = execFileSync(process.execPath, [TEST], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status === undefined ? 1 : e.status, out: `${e.stdout || ''}${e.stderr || ''}` };
  }
}

// 改前快照:每个文件只备份一次,结束时逐字节还原并核 sha
const originals = new Map();
for (const f of new Set([SRC, RUNTIME])) originals.set(f, fs.readFileSync(f));

const base = runTest();
const baseOk = base.code === 0 && /0 失败/.test(base.out);
console.log(`基线: ${baseOk ? '绿' : '红'} (exit ${base.code})`);
if (!baseOk) {
  console.error(base.out);
  process.exit(1);
}

let killed = 0;
const firstFails = [];
for (const m of mutants) {
  const f = m.file;
  const src = originals.get(f).toString('utf8');
  if (!src.includes(m.find)) {
    console.error(`  ${m.id} 变异体锚点未命中(锚点漂移,判据失效)`);
    continue;
  }
  fs.writeFileSync(f, src.replace(m.find, m.replace), 'utf8');
  const r = runTest();
  // 逐字节还原后再跑下一次(绝不叠加变异)
  fs.writeFileSync(f, originals.get(f));
  const red = r.code !== 0 || !/0 失败/.test(r.out);
  const firstFail = (r.out.match(/^ {2}x (.+)$/m) || [, '(无失败行)'])[1];
  firstFails.push(firstFail);
  if (red) killed++;
  console.log(`  ${red ? '杀' : '存活'} ${m.id} ${m.label}  ← ${firstFail.slice(0, 46)}`);
}

// 还原自证:逐字节 sha 比对
let restored = true;
for (const [f, buf] of originals) {
  const now = fs.readFileSync(f);
  if (!now.equals(buf)) {
    restored = false;
    console.error(`  !! ${f} 还原不一致`);
  }
}
const final = runTest();
console.log(`\n变异体: ${killed}/${mutants.length} 被杀；还原逐字节: ${restored ? '一致' : '不一致'}；还原后复跑: ${final.code === 0 ? '绿' : '红'}`);
const uniq = new Set(firstFails.map((s) => s.slice(0, 24)));
console.log(`首条失败归因去重: ${uniq.size}/${firstFails.length}（越接近全异越说明判据集多处在起作用）`);
process.exit(killed === mutants.length && restored && final.code === 0 ? 0 : 1);
