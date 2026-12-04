// asset-manager 测试(DT-202):加载/缓存/去重/取消/释放/LRU/回退
// 运行:node scripts/test-asset-manager.mjs
// 全部使用 fake loader,不依赖真实 GLB、网络或 three
import { createAssetManager, assetCacheKey, ASSET_ERROR } from '../src/core/asset-manager.js';

let pass = 0;
let fail = 0;
function assert(cond, label) {
  if (cond) pass++;
  else { fail++; console.error('  x', label); }
}

const SHA_OK = `sha256:${'b'.repeat(64)}`;
const SHA_BAD = `sha256:${'c'.repeat(64)}`;

function lodEntries(prefix) {
  return [
    { level: 0, url: `/assets/${prefix}_lod0.glb`, maxTriangles: 120000, maxBytes: 12000000 },
    { level: 1, url: `/assets/${prefix}_lod1.glb`, maxTriangles: 24000, maxBytes: 3000000 },
    { level: 2, url: `/assets/${prefix}_lod2.glb`, maxTriangles: 6000, maxBytes: 800000 },
  ];
}

const MANIFESTS = [
  {
    schemaVersion: 1,
    assetId: 'tempering_furnace',
    devKey: 'furnace',
    revision: '1.0.0',
    checksum: SHA_OK,
    units: 'm',
    upAxis: 'Y',
    anchor: 'ground_center',
    lod: lodEntries('furnace'),
    joints: { topLift: { nodeId: 'joint_top_lift' } },
  },
  {
    schemaVersion: 1,
    assetId: 'upstacker',
    devKey: 'upstacker',
    revision: '1.0.0',
    checksum: SHA_OK,
    units: 'm',
    upAxis: 'Y',
    anchor: 'ground_center',
    lod: lodEntries('upstacker'),
    joints: {},
  },
];

// fake loader:可切换 sync / manual(手动放行) 模式,记录调用、释放与 abort
function createFakeLoader() {
  const calls = [];
  const queue = [];
  const disposed = [];
  const aborted = [];
  const config = {
    mode: 'sync',
    sizes: {},
    checksums: {},
    failUrls: new Set(),
  };
  function build(url) {
    const handle = { url, disposed: false };
    const result = {
      value: handle,
      byteLength: config.sizes[url] === undefined ? 1000 : config.sizes[url],
      checksum: config.checksums[url],
      dispose() {
        handle.disposed = true;
        disposed.push(url);
      },
    };
    return result;
  }
  const loader = {
    load(url, ctx) {
      calls.push({ url, ctx });
      if (ctx && ctx.signal) {
        ctx.signal.addEventListener('abort', () => aborted.push(url));
      }
      if (config.failUrls.has(url)) {
        return Promise.reject(new Error(`加载失败:${url}`));
      }
      if (config.mode === 'manual') {
        return new Promise((resolve) => {
          queue.push({ url, release: () => resolve(build(url)) });
        });
      }
      return Promise.resolve(build(url));
    },
  };
  return { loader, calls, queue, disposed, aborted, config };
}

// ---------- 1. 基本加载 ----------
{
  const fake = createFakeLoader();
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS, maxBytes: 100000 });
  const r = await mgr.load('tempering_furnace', 0);
  assert(r.fallback === false, '正常加载 fallback=false');
  assert(r.level === 0 && r.assetId === 'tempering_furnace', '结果携带 assetId/level');
  assert(r.url === '/assets/furnace_lod0.glb', `loader 使用 manifest 中的 URL(实测 ${r.url})`);
  assert(fake.calls.length === 1 && fake.calls[0].ctx.level === 0, 'loader 收到 level 上下文');
  assert(fake.calls[0].ctx.manifest.assetId === 'tempering_furnace', 'loader 收到 manifest 上下文');
  assert(r.byteLength === 1000, '结果透出 byteLength');
  assert(r.fromCache === false, '首次加载 fromCache=false');
  assert(mgr.has('tempering_furnace', 0) === true, '加载后 has() 为 true');
  assert(mgr.getCachedBytes() === 1000, 'getCachedBytes 累计字节');

  // 命中缓存
  const r2 = await mgr.load('tempering_furnace', 0);
  assert(fake.calls.length === 1, '二次加载不重复请求 loader');
  assert(r2.fromCache === true, '二次加载 fromCache=true');
  assert(r2.value === r.value, '缓存命中返回同一 value 引用');
  assert(mgr.stats().hits === 1, 'stats.hits 计数 1');
  assert(mgr.stats().misses === 1, 'stats.misses 计数 1');
}

// ---------- 2. 同 key 并发去重 ----------
{
  const fake = createFakeLoader();
  fake.config.mode = 'manual';
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS });
  const p1 = mgr.load('tempering_furnace', 1);
  const p2 = mgr.load('tempering_furnace', 1);
  const p3 = mgr.load('tempering_furnace', 1);
  assert(p1 === p2 && p2 === p3, '同 key 并发返回同一 Promise 对象');
  assert(fake.calls.length === 1, '并发请求只调用 loader 一次');
  assert(mgr.stats().dedupes === 2, `stats.dedupes 记录 2 次去重(实测 ${mgr.stats().dedupes})`);
  assert(mgr.stats().pending === 1, 'pending 中只有 1 条在飞请求');
  fake.queue.forEach((q) => q.release());
  const [a, b, c] = await Promise.all([p1, p2, p3]);
  assert(a.value === b.value && b.value === c.value, '并发调用拿到同一资产实例');
  assert(mgr.stats().pending === 0, '请求完成后 pending 清零');
  assert(mgr.getCachedBytes() === 1000, '并发只入库一次,字节不重复累加');
}

// ---------- 3. 失败静默回退 ----------
{
  const fake = createFakeLoader();
  fake.config.failUrls.add('/assets/furnace_lod0.glb');
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS });
  let threw = false;
  let r;
  try {
    r = await mgr.load('tempering_furnace', 0);
  } catch {
    threw = true;
  }
  assert(threw === false, '加载失败不抛异常(静默回退)');
  assert(r.fallback === true, '加载失败 fallback=true');
  assert(r.code === ASSET_ERROR.ASSET_LOAD_FAILED, `失败码 ASSET_LOAD_FAILED(实测 ${r.code})`);
  assert(r.value === null, '回退结果 value=null,由程序化 fallback 接管');
  assert(r.error instanceof Error, '回退结果携带原始 error');
  assert(mgr.has('tempering_furnace', 0) === false, '失败结果不写入缓存');
  assert(mgr.getCachedBytes() === 0, '失败不占缓存字节');
  assert(mgr.stats().fallbacks === 1, 'stats.fallbacks 计数 1');
  // 失败后重试可恢复
  fake.config.failUrls.clear();
  const retry = await mgr.load('tempering_furnace', 0);
  assert(retry.fallback === false && retry.value !== null, '失败后重试可恢复');
}

// ---------- 4. 未知资产 / 未知档位 ----------
{
  const fake = createFakeLoader();
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS });
  const unknown = await mgr.load('not_in_manifest', 0);
  assert(unknown.fallback === true && unknown.code === ASSET_ERROR.ASSET_UNKNOWN, '未知 assetId 报 ASSET_UNKNOWN');
  const badLevel = await mgr.load('tempering_furnace', 5);
  assert(badLevel.fallback === true && badLevel.code === ASSET_ERROR.ASSET_LOD_MISSING, '非法 level 报 ASSET_LOD_MISSING');
  assert(fake.calls.length === 0, '未知资产/档位不触发 loader');
  // manifest 缺档
  const partial = [{ ...MANIFESTS[0], lod: MANIFESTS[0].lod.filter((e) => e.level !== 1) }];
  const mgr2 = createAssetManager({ loader: fake.loader, manifest: partial });
  const missing = await mgr2.load('tempering_furnace', 1);
  assert(missing.fallback === true && missing.code === ASSET_ERROR.ASSET_LOD_MISSING, 'manifest 缺 LOD1 报 ASSET_LOD_MISSING');
}

// ---------- 5. checksum 校验 ----------
{
  const fake = createFakeLoader();
  fake.config.checksums['/assets/furnace_lod1.glb'] = SHA_OK;
  fake.config.checksums['/assets/furnace_lod2.glb'] = SHA_BAD;
  const withSum = [
    {
      ...MANIFESTS[0],
      lod: MANIFESTS[0].lod.map((e) => (e.level === 1 ? { ...e, checksum: SHA_OK } : e)),
    },
  ];
  const mgr = createAssetManager({ loader: fake.loader, manifest: withSum });
  const good = await mgr.load('tempering_furnace', 1);
  assert(good.fallback === false, 'checksum 一致时正常加载');
  const noDecl = await mgr.load('tempering_furnace', 2);
  assert(noDecl.fallback === false, 'LOD 未声明 checksum 时跳过校验');

  const mismatch = [
    {
      ...MANIFESTS[0],
      lod: MANIFESTS[0].lod.map((e) => (e.level === 2 ? { ...e, checksum: SHA_OK } : e)),
    },
  ];
  const mgr2 = createAssetManager({ loader: fake.loader, manifest: mismatch });
  const r = await mgr2.load('tempering_furnace', 2);
  assert(r.fallback === true && r.code === ASSET_ERROR.ASSET_CHECKSUM_MISMATCH,
    `checksum 不一致报 ASSET_CHECKSUM_MISMATCH(实测 ${r.code})`);
  assert(mgr2.getCachedBytes() === 0, 'checksum 失败不入库');
}

// ---------- 6. prefetch ----------
{
  const fake = createFakeLoader();
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS });
  const p = mgr.prefetch('tempering_furnace', 2);
  assert(typeof p.then === 'function', 'prefetch 返回可 await 的 Promise');
  const r = await p;
  assert(r.fallback === false && fake.calls.length === 1, 'prefetch 实际发起加载');
  assert(mgr.has('tempering_furnace', 2) === true, 'prefetch 结果进入缓存');
  const again = await mgr.load('tempering_furnace', 2);
  assert(again.fromCache === true, 'prefetch 后再 load 直接命中缓存');
}

// ---------- 7. cancel ----------
{
  const fake = createFakeLoader();
  fake.config.mode = 'manual';
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS });
  const p = mgr.load('tempering_furnace', 0);
  assert(mgr.stats().pending === 1, 'cancel 前有在飞请求');
  const n = mgr.cancel('tempering_furnace', 0);
  assert(n === 1, 'cancel 返回取消条数 1');
  assert(fake.aborted.length === 1, 'cancel 触发 AbortSignal');
  assert(mgr.stats().pending === 0, 'cancel 后 pending 清零');
  assert(mgr.stats().cancels === 1, 'stats.cancels 计数 1');
  // 迟到结果
  fake.queue.forEach((q) => q.release());
  const r = await p;
  assert(r.fallback === true && r.cancelled === true, '被取消的请求 resolve 为 cancelled 回退');
  assert(r.code === ASSET_ERROR.ASSET_CANCELLED, '取消码 ASSET_CANCELLED');
  assert(mgr.has('tempering_furnace', 0) === false, '取消结果不入缓存');
  assert(fake.disposed.length === 1, '迟到结果被 dispose,不泄漏');
  // 取消后重新加载走新请求
  const p2 = mgr.load('tempering_furnace', 0);
  assert(fake.calls.length === 2, '取消后重新 load 触发新请求');
  fake.queue.forEach((q) => q.release());
  const r2 = await p2;
  assert(r2.fallback === false, '取消后重载成功');
  // 取消不存在的请求
  assert(mgr.cancel('tempering_furnace', 1) === 0, '取消无在飞请求返回 0');
}

// ---------- 8. release ----------
{
  const fake = createFakeLoader();
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS });
  await mgr.load('tempering_furnace', 0);
  await mgr.load('tempering_furnace', 1);
  assert(mgr.getCachedBytes() === 2000, '两档加载后字节 2000');
  const n = mgr.release('tempering_furnace', 0);
  assert(n === 1, 'release(assetId, level) 返回 1');
  assert(fake.disposed.includes('/assets/furnace_lod0.glb'), 'release 触发 dispose');
  assert(mgr.getCachedBytes() === 1000, 'release 后字节扣减');
  assert(mgr.has('tempering_furnace', 0) === false, 'release 后 has() 为 false');
  assert(mgr.release('tempering_furnace', 0) === 0, '重复 release 返回 0(幂等防御)');
  assert(fake.disposed.filter((u) => u === '/assets/furnace_lod0.glb').length === 1, '重复 release 不重复 dispose');
  assert(mgr.release('tempering_furnace') === 1, 'release(assetId) 释放剩余档位');
  assert(mgr.getCachedBytes() === 0, '全部释放后字节归零');
  assert(mgr.release('never_loaded') === 0, '释放未缓存资产返回 0');
}

// ---------- 9. LRU 淘汰 ----------
{
  const fake = createFakeLoader();
  fake.config.sizes['/assets/furnace_lod0.glb'] = 1000;
  fake.config.sizes['/assets/furnace_lod1.glb'] = 1000;
  fake.config.sizes['/assets/furnace_lod2.glb'] = 1000;
  fake.config.sizes['/assets/upstacker_lod0.glb'] = 1000;
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS, maxBytes: 2500 });
  await mgr.load('tempering_furnace', 0);
  await mgr.load('tempering_furnace', 1);
  await mgr.load('tempering_furnace', 2);
  assert(mgr.stats().evictions === 1, `超预算触发 1 次淘汰(实测 ${mgr.stats().evictions})`);
  assert(mgr.has('tempering_furnace', 0) === false, '最久未用的 LOD0 被淘汰');
  assert(fake.disposed.includes('/assets/furnace_lod0.glb'), '淘汰时调用 dispose 释放显存');
  assert(mgr.getCachedBytes() === 2000, '淘汰后字节回落到预算内');
  // 命中会刷新 LRU 顺序:LOD1 被 touch 后,LOD2 变为最旧
  mgr.peek('tempering_furnace', 1);
  await mgr.load('upstacker', 0);
  assert(mgr.has('tempering_furnace', 2) === false, 'LRU 按最近使用淘汰 LOD2');
  assert(mgr.has('tempering_furnace', 1) === true, '命中过的 LOD1 保留');
  assert(mgr.has('upstacker', 0) === true, '新加载资产保留');
  // 单条超预算时不无限淘汰
  const tiny = createAssetManager({ loader: fake.loader, manifest: MANIFESTS, maxBytes: 100 });
  const big = await tiny.load('tempering_furnace', 0);
  assert(big.fallback === false && tiny.getCachedBytes() === 1000, '单条超预算仍可加载,不做退出循环');
  assert(tiny.stats().entries === 1, '超预算单条保持缓存');
}

// ---------- 10. dispose 异常隔离 ----------
{
  const loader = {
    load: () => Promise.resolve({
      value: { id: 'x' },
      byteLength: 10,
      dispose() { throw new Error('dispose 炸了'); },
    }),
  };
  const mgr = createAssetManager({ loader, manifest: MANIFESTS });
  await mgr.load('tempering_furnace', 0);
  let threw = false;
  let n = 0;
  try {
    n = mgr.release('tempering_furnace', 0);
  } catch {
    threw = true;
  }
  assert(threw === false, 'dispose 抛错不影响 release');
  assert(n === 1, 'dispose 抛错时 release 仍返回 1');
  assert(mgr.getCachedBytes() === 0, 'dispose 抛错时字节仍正确扣减');
}

// ---------- 11. loader 返回裸对象 ----------
{
  const loader = { load: () => Promise.resolve({ byteLength: 512, url: 'raw' }) };
  const mgr = createAssetManager({ loader, manifest: MANIFESTS });
  const r = await mgr.load('tempering_furnace', 2);
  assert(r.fallback === false && r.byteLength === 512, '裸对象返回值与 byteLength 被正确解包');
  assert(mgr.getCachedBytes() === 512, '裸对象字节计入缓存');
}

// ---------- 12. manifest 形态宽容 ----------
{
  const fake = createFakeLoader();
  const asMap = createAssetManager({ loader: fake.loader, manifest: new Map(MANIFESTS.map((m) => [m.assetId, m])) });
  assert((await asMap.load('upstacker', 0)).fallback === false, 'manifest 支持 Map');
  const asObject = createAssetManager({ loader: fake.loader, manifest: { assets: MANIFESTS } });
  assert((await asObject.load('upstacker', 0)).fallback === false, 'manifest 支持 { assets: [] }');
  const asKeyed = createAssetManager({
    loader: fake.loader,
    manifest: { tempering_furnace: MANIFESTS[0] },
  });
  assert((await asKeyed.load('tempering_furnace', 1)).fallback === false, 'manifest 支持以 assetId 为键的对象');
  assert(asKeyed.getManifest('tempering_furnace').devKey === 'furnace', 'getManifest 可读原始 manifest');
}

// ---------- 13. 构造参数校验 ----------
{
  let e1 = false;
  try { createAssetManager({ manifest: MANIFESTS }); } catch { e1 = true; }
  assert(e1, '缺 loader 抛 TypeError');
  let e2 = false;
  try { createAssetManager({ loader: { load() {} }, manifest: MANIFESTS, maxBytes: 0 }); } catch { e2 = true; }
  assert(e2, 'maxBytes 非正抛 TypeError');
  let e3 = false;
  try { createAssetManager({ loader: { load() {} }, manifest: [] }); } catch { e3 = true; }
  assert(e3, '空 manifest 抛 TypeError');
}

// ---------- 14. 事件与 stats ----------
{
  const fake = createFakeLoader();
  fake.config.failUrls.add('/assets/furnace_lod1.glb');
  const events = [];
  const mgr = createAssetManager({
    loader: fake.loader,
    manifest: MANIFESTS,
    maxBytes: 1500,
    onEvent: (e) => events.push(e.type),
  });
  await mgr.load('tempering_furnace', 0);
  await mgr.load('tempering_furnace', 1);
  await mgr.load('tempering_furnace', 2);
  assert(events.includes('load'), 'onEvent 收到 load 事件');
  assert(events.includes('fallback'), 'onEvent 收到 fallback 事件');
  assert(events.includes('evict'), 'onEvent 收到 evict 事件');
  const s = mgr.stats();
  for (const field of ['entries', 'pending', 'cachedBytes', 'maxBytes', 'hits', 'misses',
    'dedupes', 'fallbacks', 'cancels', 'releases', 'evictions', 'keys']) {
    assert(Object.prototype.hasOwnProperty.call(s, field), `stats 含字段 ${field}`);
  }
  assert(s.maxBytes === 1500, 'stats.maxBytes 透出预算');
  // onEvent 抛错不影响主流程
  const mgr2 = createAssetManager({
    loader: createFakeLoader().loader,
    manifest: MANIFESTS,
    onEvent: () => { throw new Error('回调炸了'); },
  });
  const ok2 = await mgr2.load('tempering_furnace', 0);
  assert(ok2.fallback === false, 'onEvent 抛错不影响加载');
}

// ---------- 15. 缓存键 ----------
{
  assert(assetCacheKey('furnace', 0) === 'furnace:lod0', '缓存键格式 assetId:lodN');
  const fake = createFakeLoader();
  const mgr = createAssetManager({ loader: fake.loader, manifest: MANIFESTS });
  await mgr.load('tempering_furnace', 0);
  await mgr.load('tempering_furnace', 2);
  assert(mgr.stats().entries === 2, '不同 LOD 档位独立缓存');
  assert(mgr.peek('tempering_furnace', 0) !== null, 'peek 同步取到缓存条目');
  assert(mgr.peek('tempering_furnace', 1) === null, 'peek 未加载档位返回 null');
}

console.log(`\nasset-manager: ${pass} 通过, ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
