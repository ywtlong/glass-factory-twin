# 数字孪生 3D 制作工作流（2026-12-18 建立 · 第 23 轮起生效）

> 配套契约：仓库根 `AGENTS.md`（长期规则）；自动检查：`scripts/twin-perf-gate.mjs`；机器实测：`environment.json` / `blender_probe.json`。

## 1. 环境检测与性能预算

- 实测结果见 `docs/twin-workflow/environment.json`（2026-12-18）：i7-13700H（14 核 20 线程）、15.5 GB RAM（检测时空闲 2.6 GB）、Intel Iris Xe 集显（共享显存、无独显）、C 盘可用约 10 GB、Node v22.23.4。
- Blender：系统未安装；已下载**便携版 4.5.3 LTS** 到 `tools/blender/blender-4.5.3-windows-x64/`（约 900 MB，`.gitignore` 已排除，不入库）。链路实测：`probe_env.py` 创建 20 m 跨度简化桥式行车（17 mesh / 266 tris）→ 保存 `docs/twin-workflow/test_scene.blend`（0.64 MB）→ Cycles CPU 16 spp（约 17 s）与 EEVEE Next 16 spp（约 10 s）各渲染 1280×720 PNG，均非空白（`blender_probe.json` 有秒数与字节数）。本机无 Cycles GPU 设备，`cycles_gpu_devices = []`。
- **预算**（写入 `AGENTS.md` §1 与 `perf-gate`）：
  - 并发 1 个重型任务；Blender 线程 `-t 4~6`；内存峰值 ≤ 8 GB；WebGL 显存估算上限 ≤ 1.5 GB；C 盘可用 < 8 GB 禁止新产物；单导出 > 200 MB 先确认。
  - 渲染策略：预览优先（EEVEE Next 16 spp 或 Cycles CPU ≤ 32 spp / WebGL 截图）；**未经用户确认不启动长时间全片正式渲染**；正式渲染必须分段（`--frames`）+ 帧清单 + 缺帧补算。

## 2. 高性能建模规范（摘要，全文见 AGENTS.md §2）

- 实例化优先（InstancedMesh / 共享 BufferGeometry / 共享 Material）；逐帧动画对象的几何必须模块级缓存。
- 段数上限：圆柱/管件 ≤ 16（贴脸 ≤ 24），球/圆台 ≤ 14，盒体 1 段；单网格 ≤ 64 tris；桥机代表场景三角面单次改动净增 ≤ +3%。
- Web 端无 Blender 修改器/物理模拟：模拟为纯函数（`src/sim/*`）；需离线烘焙时用 `tools/blender/`，单份缓存。
- 当前 Web 场景为无贴图 PBR；引入贴图 ≤ 1024（默认 512）、共享图集。
- 资产独立：原点合理、落地 y=0、单位米；场景按区域拆分、单 GLB ≤ 50 MB。

## 3. 模块化与资产复用

`src/config/*`（单一事实源）→ `src/factory/equipment/*`（`xxxLayout(cfg)` 纯派生 + `createXxx(scene)` 全命名网格）→ `src/core/*`（合并/实例化/材质缓存/LOD）→ `src/sim/*`（纯逻辑）。每轮只重算受影响模块。

## 4. 自动化性能检查（`scripts/twin-perf-gate.mjs`）

- 已接入 `run-all-tests.sh`（脚本名 `twin-perf-gate.mjs` 不在 `test-*.mjs` 通配内，由 `scripts/test-twin-perf-gate.mjs` 包装调用，随全量回归执行）。
- 检查项：桥机代表场景直构（网格/三角面/实例化 Mesh 与实例/几何/材质/重复几何/阴影投射接收/未命名/NaN/关节与节拍有限性/构造耗时/几何显存估算）、源码模块数/字节/超大段数图元、dist 主 chunk 与 three 体积/gzip、`perf-history.jsonl` 逐版本历史与上一版本对比（三角面 > +3%、重复几何 > 2、模块数 > +5%、主 chunk > +12 KB 报警）。
- **口径 v3（2026-12-18 第 23 轮起，逐 Mesh 三角面）**：判据基准 `triangles` = 逐 Mesh 累加（对 InstancedMesh 按 `count` 计）；`dedupeTris` / `uniqueTris` / `uniqueAssets` 仅作信息字段，不作阈值判据。`dupGeometry` 用 `sigOf` 判定，2026-12-18 修正为 `type + JSON.stringify(g.parameters) + 顶点/索引数 + 首末顶点 4 位精度`（旧签名仅 `type|posCount|idxCount|array[0]|array[last]` 3 位，会把不同几何误判重复）；修后桥机 dupGeometry 68 → 0。
- **豁免登记**：`globalThis.__GATE_WAIVERS`（`scripts/twin-perf-gate.mjs` 内，`AGENTS.md` §2 豁免表同步）。命中豁免时跳过 `triangles` / `meshes` 两条软信号，但硬错误与其它软信号照常判定；豁免必须写明重构性质、旧→新数值、去重口径与几何显存等抵消项。第 23 轮桥机登记：旧 86 Mesh/1616 tri → 新 598 Mesh/10924 tri（逐 Mesh），去重 1516（−6.2%）、唯一几何资产 63 份/63 几何、重复几何 0（旧 68）、几何显存 90 KB（旧 99 KB）。
- 硬错误自动拦截（未命名网格、NaN、> 2000 tris 单几何、超大段数图元、超总预算）；软信号打印 ⚠ 且必须在提交信息说明或消除。**禁止为过闸门盲目降画质或删资产。**
- 记录：`node scripts/twin-perf-gate.mjs --record [--note "..."]` 追加历史并更新 `perf-baseline.json`；`--baseline-history` 用于给历史版本建档（未命名/NaN 只打印不断言）。

## 5. 先验证，再扩大规模

node 直构 + 守卫（逻辑/几何）→ WebGL 截图或 EEVEE/Cycles 低采样（画面）→ 才考虑正式渲染。所有优化必须有前后画面与数据对比。

## 6. 版本、缓存与断点续渲

- 提交粒度：一个审计轮次；提交信息 `拟真度审计第 N 轮: 对象(模块)重构(...)`；改前备份 `_bak-*/`。
- 断点续渲约定：输出到 `docs/twin-workflow/renders/<scene>/frames/frame_####.png`，同目录 `frames.json` 记录目标帧（范围/步长）、已完成帧与每帧渲染器/样本数；重跑时跳过已存在帧，仅补缺帧（`crop` 思路：只补算缺失帧，不重渲已有效帧）。
- 清理：`tmp-*`、`docs-tmp-*.png` 不入库；Blender 便携包不入库。

## 7. Blender ↔ Web 场景的约定

- 单位与坐标一致（米、Y 向上；Blender 导出 GLB 时自动转为 Y-up）；设备原点在占地中心落地（y=0）。
- 导出前删除相机/灯/测试地面；保留命名（节点名与 `m.name` 同源，便于 `test-*-detail.mjs` 对账）。
- 导出后跑 `npm run probe:gltf`（`scripts/probe-gltf-export.mjs`）验证兼容；GLB 文件 ≤ 50 MB 并在 `docs/twin-workflow/renders/` 留导出清单。

## 8. 2026-12-18 实测坑（已写入 AGENTS.md §10）

- Blender `--background` 下 `EEVEE Next` 在 Win11 可用（约 10 s/张）；`cycles_gpu_devices` 为空（集显无 OptiX/CUDA）。`--python script.py -- docs/...` 的相对 `--` 参数在 Blender 内是相对**进程启动目录**解析，易写入 `C:/docs`；脚本必须 `os.path.abspath()` 或调用方给绝对路径。
- Blender 脚本文件避免中文（按系统代码页读取）；`bmesh.ops` 创建对象后必须 `scene.collection.objects.link` 否则不渲染；相机四元数朝向用 `(cam.location - target).to_track_quat('Z', 'Y')` 才是"相机看目标"。
