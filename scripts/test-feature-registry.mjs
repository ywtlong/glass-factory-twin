// DT-005 feature registry 验收测试：合法注册 + 每条判据都能抓出对应缺陷。
// node scripts/test-feature-registry.mjs
// 关掉的功能必须零副作用，update 必须按注册顺序且只调用一次，这两条用计数器证明。
import {
  FEATURE_REGISTRY_VERSION,
  REGISTRY_CODES,
  FeatureRegistryError,
  createFeatureRegistry,
} from '../src/app/feature-registry.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) {
    pass += 1;
    console.log('  ✓ ' + name);
  } else {
    fail += 1;
    console.log('  ✗ ' + name);
  }
};

// 断言某次调用抛出指定错误码。
const throwsCode = (fn, code) => {
  try {
    fn();
    return false;
  } catch (err) {
    return err instanceof FeatureRegistryError && err.code === code;
  }
};

// 计数器 ctx：install/update/snapshot/dispose 一律写这里，判断「有没有副作用」。
const makeCtx = () => ({ calls: { install: [], update: [], snapshot: [], dispose: [] } });

const featureOf = (id, extra = {}) => ({
  id,
  owner: 'integration',
  killSwitch: true,
  ...extra,
});

console.log('① 合法注册与安装（正向判据）');
ok(FEATURE_REGISTRY_VERSION === '1.0.0', '注册表版本号固定为 1.0.0');
{
  const ctx = makeCtx();
  const registry = createFeatureRegistry({ enabled: ['demo.a.v1', 'demo.b.v1'] });
  registry
    .register(featureOf('demo.a.v1', { install: (c) => c.calls.install.push('a') }))
    .register(featureOf('demo.b.v1', {
      dependencies: ['demo.a.v1'],
      install: (c) => c.calls.install.push('b'),
    }));
  const report = registry.install(ctx);
  ok(registry.size() === 2, '注册两个 feature 后 size() 为 2');
  ok(report.installed.join(',') === 'demo.a.v1,demo.b.v1', '安装顺序为依赖优先：a 先于 b');
  ok(ctx.calls.install.join(',') === 'a,b', 'install 钩子各被调用一次');
  ok(registry.list().length === 2, 'list() 返回 2 条描述符');
  ok(registry.list()[0].index === 0 && registry.list()[1].index === 1, 'list() 按注册顺序带 index');
  ok(registry.isEnabled('demo.a.v1') === true, '显式启用的 feature isEnabled 为 true');
}

console.log('② id 唯一与格式');
{
  const registry = createFeatureRegistry({ enabled: ['dup.v1'] });
  registry.register(featureOf('dup.v1'));
  ok(throwsCode(() => registry.register(featureOf('dup.v1')), REGISTRY_CODES.FEATURE_ID_DUPLICATE), '重复 id → FEATURE_ID_DUPLICATE');
  let instanceOk = false;
  try {
    registry.register(featureOf('dup.v1'));
  } catch (err) {
    instanceOk = err instanceof FeatureRegistryError && err instanceof Error && typeof err.detail.id === 'string';
  }
  ok(instanceOk, '重复 id 抛出 FeatureRegistryError 实例并带 detail.id');
  ok(throwsCode(() => registry.register(featureOf('')), REGISTRY_CODES.FEATURE_ID_MISSING), '空 id → FEATURE_ID_MISSING');
  ok(throwsCode(() => registry.register(featureOf('.bad')), REGISTRY_CODES.FEATURE_ID_FORMAT), '非法 id 格式 → FEATURE_ID_FORMAT');
}

console.log('③ 依赖存在性');
{
  const strict = createFeatureRegistry({ enabled: ['b.v1', 'a.v1'] });
  ok(
    throwsCode(() => strict.register(featureOf('b.v1', { dependencies: ['a.v1'] })), REGISTRY_CODES.FEATURE_DEP_MISSING),
    '默认模式下依赖未注册 → FEATURE_DEP_MISSING（不允许后置声明）',
  );

  const deferred = createFeatureRegistry({ enabled: ['b.v1', 'a.v1'], allowDeferredDeps: true });
  deferred.register(featureOf('b.v1', { dependencies: ['a.v1'] }));
  const before = deferred.validate();
  ok(before.ok === false && before.errors.some((e) => e.code === REGISTRY_CODES.FEATURE_DEP_MISSING), '后置声明时 validate() 报 FEATURE_DEP_MISSING');
  deferred.register(featureOf('a.v1'));
  ok(deferred.validate().ok === true, '补齐依赖后 validate() 通过');
}

console.log('④ 依赖成环');
{
  const registry = createFeatureRegistry({ allowDeferredDeps: true });
  registry.register(featureOf('ring.a.v1', { dependencies: ['ring.b.v1'] }));
  registry.register(featureOf('ring.b.v1', { dependencies: ['ring.a.v1'] }));
  ok(throwsCode(() => registry.install(makeCtx()), REGISTRY_CODES.FEATURE_DEP_CYCLE), 'a→b→a 成环时 install → FEATURE_DEP_CYCLE');
  const report = registry.validate();
  ok(report.ok === false && report.errors.some((e) => e.code === REGISTRY_CODES.FEATURE_DEP_CYCLE), 'validate() 检出环并给出 FEATURE_DEP_CYCLE');
  ok(
    throwsCode(() => createFeatureRegistry().register(featureOf('self.v1', { dependencies: ['self.v1'] })), REGISTRY_CODES.FEATURE_DEP_SELF),
    '依赖自己 → FEATURE_DEP_SELF',
  );
}

console.log('⑤ owner 与 killSwitch 判据');
{
  const registry = createFeatureRegistry();
  ok(throwsCode(() => registry.register({ id: 'no-owner.v1' }), REGISTRY_CODES.FEATURE_OWNER_MISSING), '缺 owner → FEATURE_OWNER_MISSING');
  ok(
    throwsCode(() => registry.register({ id: 'blank-owner.v1', owner: '   ' }), REGISTRY_CODES.FEATURE_OWNER_MISSING),
    '空白 owner → FEATURE_OWNER_MISSING',
  );
  ok(
    throwsCode(() => registry.register({ id: 'ks.v1', owner: 'x', killSwitch: 'yes' }), REGISTRY_CODES.FEATURE_KILLSWITCH_INVALID),
    'killSwitch 非布尔 → FEATURE_KILLSWITCH_INVALID',
  );
  registry.register({ id: 'ks-default.v1', owner: 'x' });
  ok(registry.get('ks-default.v1').killSwitch === true, 'killSwitch 缺省为 true（安全默认：可 kill）');
  ok(registry.get('ks-default.v1').defaultEnabled === false, 'defaultEnabled 缺省为 false（默认关闭）');
}

console.log('⑥ 关闭态零副作用');
{
  // 只有 defaultEnabled 为 false 且未显式启用 → 不 install，计数器必须保持 0。
  const ctx = makeCtx();
  const registry = createFeatureRegistry();
  registry.register(featureOf('off.v1', {
    install: (c) => c.calls.install.push('off'),
    update: (c) => c.calls.update.push('off'),
  }));
  const report = registry.install(ctx);
  ok(ctx.calls.install.length === 0, '未启用的 feature install 未调用（零副作用）');
  ok(report.skipped.length === 1 && report.skipped[0].reason === 'NOT_ENABLED', '安装报告标注 NOT_ENABLED');
  registry.update(ctx, 0.016);
  ok(ctx.calls.update.length === 0, '未安装的 feature update 不会执行');

  const ctxKilled = makeCtx();
  const killed = createFeatureRegistry({ enabled: ['kill.me.v1'], killed: ['kill.me.v1'] });
  killed.register(featureOf('kill.me.v1', { install: (c) => c.calls.install.push('k') }));
  const killReport = killed.install(ctxKilled);
  ok(ctxKilled.calls.install.length === 0, '被 kill 的 feature install 未调用');
  ok(killReport.skipped[0].reason === 'KILLED', '安装报告标注 KILLED');

  const ctxGlobal = makeCtx();
  const globalKill = createFeatureRegistry({ enabled: ['g.v1'] });
  globalKill.register(featureOf('g.v1', { install: (c) => c.calls.install.push('g') }));
  globalKill.setGlobalKillSwitch(true);
  globalKill.install(ctxGlobal);
  ok(ctxGlobal.calls.install.length === 0, '全局 kill switch 打开后 install 未调用');
  globalKill.setGlobalKillSwitch(false).restore('g.v1');
  globalKill.install(ctxGlobal);
  ok(ctxGlobal.calls.install.length === 1, '关闭全局 kill switch 后可正常安装');

  const ctxDisable = makeCtx();
  const toggled = createFeatureRegistry({ enabled: ['d.v1'] });
  toggled.register(featureOf('d.v1', { install: (c) => c.calls.install.push('d') }));
  toggled.disable('d.v1').install(ctxDisable);
  ok(ctxDisable.calls.install.length === 0, 'disable() 后 install 未调用');
}

console.log('⑦ 依赖未启用时阻塞下游');
{
  const ctx = makeCtx();
  const registry = createFeatureRegistry({ enabled: ['dep.child.v1'] });
  registry.register(featureOf('dep.parent.v1', { install: (c) => c.calls.install.push('parent') }));
  registry.register(featureOf('dep.child.v1', {
    dependencies: ['dep.parent.v1'],
    install: (c) => c.calls.install.push('child'),
  }));
  const report = registry.install(ctx);
  ok(ctx.calls.install.length === 0, '父 feature 未启用时子 feature 也不安装');
  ok(report.blocked.length === 1 && report.blocked[0].reason === 'DEPENDENCY_INACTIVE', '阻塞原因标注 DEPENDENCY_INACTIVE');
}

console.log('⑧ update 顺序与唯一调用');
{
  const order = [];
  const ctx = makeCtx();
  const registry = createFeatureRegistry({ enabled: ['u.c.v1', 'u.a.v1', 'u.b.v1'] });
  // 注册顺序与依赖顺序相反，用于证明 update 走注册顺序而不是安装顺序。
  registry.register(featureOf('u.c.v1', { update: () => order.push('c') }));
  registry.register(featureOf('u.a.v1', { dependencies: ['u.c.v1'], update: () => order.push('a') }));
  registry.register(featureOf('u.b.v1', { update: () => order.push('b') }));
  registry.install(ctx);
  order.length = 0;
  const result = registry.update(ctx, 0.016);
  ok(order.join(',') === 'c,a,b', 'update 按注册顺序调用：c,a,b');
  ok(result.count === 3, 'update 返回调用数量 3');
  ok(order.filter((x) => x === 'a').length === 1, '单个 feature 每次 update 只调用一次');
  registry.update(ctx, 0.016);
  ok(order.length === 6, '第二次 update 仍保持每帧各一次');
}

console.log('⑨ snapshot 与 dispose');
{
  const ctx = makeCtx();
  const registry = createFeatureRegistry({ enabled: ['s.a.v1', 's.b.v1'] });
  registry.register(featureOf('s.a.v1', {
    snapshot: () => ({ clock: 1 }),
    dispose: (c) => c.calls.dispose.push('a'),
  }));
  registry.register(featureOf('s.b.v1', {
    snapshot: () => ({ clock: 2 }),
    dispose: (c) => c.calls.dispose.push('b'),
  }));
  registry.install(ctx);
  const snap = registry.snapshot(ctx);
  ok(snap.features['s.a.v1'].clock === 1 && snap.features['s.b.v1'].clock === 2, 'snapshot 按 id 收集各 feature 快照');
  ok(snap.version === FEATURE_REGISTRY_VERSION, 'snapshot 带注册表版本号');
  const disposed = registry.dispose(ctx);
  ok(disposed.disposed.join(',') === 's.b.v1,s.a.v1', 'dispose 反序执行');
  ok(ctx.calls.dispose.join(',') === 'b,a', 'dispose 钩子按反序各调用一次');
  const updatesAfterDispose = registry.update(ctx, 0.016);
  ok(updatesAfterDispose.count === 0, 'dispose 后 update 不再调用任何 feature');
  const reinstall = registry.install(ctx);
  ok(reinstall.installed.length === 2, 'dispose 后可重新 install（两个 feature 全部恢复）');
}

console.log('⑩ 钩子类型与变异体：每个变异都必须被拒绝');
{
  const mutants = [
    { label: 'install 非函数', feature: { id: 'm1.v1', owner: 'x', install: 'nope' }, code: REGISTRY_CODES.FEATURE_HOOK_INVALID },
    { label: 'update 非函数', feature: { id: 'm2.v1', owner: 'x', update: {} }, code: REGISTRY_CODES.FEATURE_HOOK_INVALID },
    { label: 'dependencies 非数组', feature: { id: 'm3.v1', owner: 'x', dependencies: 'a.v1' }, code: REGISTRY_CODES.FEATURE_DEPS_INVALID },
    { label: '依赖项非字符串', feature: { id: 'm4.v1', owner: 'x', dependencies: [42] }, code: REGISTRY_CODES.FEATURE_DEPS_INVALID },
    { label: 'defaultEnabled 非布尔', feature: { id: 'm5.v1', owner: 'x', defaultEnabled: 1 }, code: REGISTRY_CODES.FEATURE_DEFAULT_ENABLED_INVALID },
    { label: 'feature 非对象', feature: 'not-an-object', code: REGISTRY_CODES.FEATURE_SHAPE_INVALID },
  ];
  for (const mutant of mutants) {
    const registry = createFeatureRegistry();
    ok(throwsCode(() => registry.register(mutant.feature), mutant.code), mutant.label + ' → ' + mutant.code);
  }

  const registry = createFeatureRegistry();
  registry.register(featureOf('desc.v1', { dependencies: [] }));
  const descriptor = registry.get('desc.v1');
  let frozen = false;
  try {
    descriptor.dependencies.push('hack.v1');
  } catch (err) {
    frozen = true;
  }
  ok(frozen, 'get() 返回的描述符被冻结，外部不能追加依赖');

  ok(throwsCode(() => registry.isEnabled('ghost.v1'), REGISTRY_CODES.FEATURE_NOT_REGISTERED), '查询未注册 id → FEATURE_NOT_REGISTERED');
  ok(throwsCode(() => createFeatureRegistry({ enabled: 'not-array' }), REGISTRY_CODES.FEATURE_OPTIONS_INVALID), 'options.enabled 非数组 → FEATURE_OPTIONS_INVALID');
  ok(registry.validate().ok === true, '合法注册表 validate() 通过');
}

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail === 0 ? 0 : 1);
