# 模型导出为 Unity3D 可用格式（可行性评估与实操指南）

> 版本：v1（2026-10-09）
> 触发：用户提问「这个模型可以导出成 Unity3D 可识别的吗」
> 结论：**可以。几何与材质可完整导出为 glTF 2.0 / GLB，Unity 经 glTFast 或 UnityGLTF 导入即可看到与网页一致的静态工厂**；但**动画与业务逻辑无法导出**（本项目全部为 JS 程序化实现），需在 Unity 侧用 C# 重写。本文件已含**实测数据**（非推测）。

---

## 0. 结论先行

| 问题 | 答案 |
|---|---|
| 能不能导出？ | **能**。已实现导出模块并**实测成功**（`src/fx/export-gltf.js`，浏览器控制台 `__EXPORT_GLB__()`） |
| 用什么格式？ | **GLB**（glTF 2.0 二进制单文件）。Unity 用 **glTFast**（官方推荐）或 **UnityGLTF** 导入 |
| 导出的模型长什么样？ | 与网页画面**几何/材质/贴图一致**（PBR 参数一一对应 Unity URP Lit） |
| 动画能带过去吗？ | **不能**。本项目动画是 JS 回调（`setIdle`，36 处）+ 状态机，不是骨骼动画 —— Unity 侧必须用 C# 重写 |
| 全场景一次导完行不行？ | **可以，但耗时**：实测全场景 **32.84 MB / 146 秒**（一次成功）。日常交付推荐**分模块导出**以缩短等待、便于 Unity 侧按需加载 |

---

## 1. 为什么本项目「必须」用程序化导出（而不是找模型文件）

本项目**没有 .fbx/.glb 模型文件可给** —— 全部几何是**运行时代码生成**：

| 维度 | 实测值 | 含义 |
|---|---|---|
| 几何调用 | `BoxGeometry` 1,323 / `CylinderGeometry` 633 / `SphereGeometry` 112 / 其余约 200 | 全部程序化生成,无外部模型加载 |
| 外部模型加载 | **0 处**（无 GLTFLoader / FBXLoader 引用） | 没有现成模型文件可交付 |
| 纹理 | **373 个**，其中 **60 处 `CanvasTexture`**（标签牌 / WMS 看板 / 数显屏，由 2D canvas 运行时绘制） | **只能在浏览器里导出**才能拿到真实像素 |
| 材质 | `MeshStandardMaterial` 1,230 / `MeshBasicMaterial` 71 / `MeshPhysicalMaterial` 2 / `SpriteMaterial` 5 | **零自定义 Shader** ← 这是导出可行的关键 |
| 动画 | `setIdle` 回调 **36 处**；`SkinnedMesh`/`AnimationClip`/`AnimationMixer` **0 处** | 无骨骼动画可导出 |

> **关键判断**：材质 100% 为标准 PBR 材质、且**零自定义 Shader**，意味着 glTF 导出不会丢材质表现（自定义 Shader 才会）。这决定了本项目的导出可行性高于一般 three.js 项目。

---

## 2. 可行性矩阵（能带走 / 需适配 / 带不走）

### ✅ 可完整带走

| 项 | 说明 | Unity 侧对应 |
|---|---|---|
| 程序化几何 | 8,944 个 mesh / 470,816 三角形 | MeshFilter + MeshRenderer |
| PBR 材质参数 | 颜色 / 金属度 / 粗糙度 / 自发光 / 透明 | URP Lit（参数一一对应） |
| CanvasTexture | 内嵌为 PNG（60 处看板/标签/数显屏） | Texture2D + 材质贴图 |
| 场景层级与命名 | 136 个顶层组、设备中文名 | GameObject 层级（可读） |
| 世界变换 | 位置 / 旋转 / 缩放 | Transform |

### ⚠️ 需适配

| 项 | 数量 | 问题 | 处理建议 |
|---|---|---|---|
| `InstancedMesh` | 505 个 / 7,213 实例 | glTF 需 `EXT_mesh_gpu_instancing` 扩展；Unity 导入器支持程度不一，可能退化为 7,213 个独立 GameObject | 导出时开 `instanced: true`；若 Unity 端性能吃紧，改在 Unity 侧用 GPU Instancing 重建 |
| `Sprite` | 192 个（标签牌） | glTF **无 Sprite 概念** | 导出为平面 quad，或 Unity 侧改用 Billboard Shader |
| `Line` | 26 个 | glTF 支持 LINES 模式 | 直接可用 |

### ❌ 带不走（必须用 C# 重写）

| 项 | 规模 | 说明 |
|---|---|---|
| **程序化动画** | `setIdle` 36 处 | 设备动作（锁环旋转、拖链爬行、辊子转动、机械手取放…）全为每帧回调 |
| **仿真状态机** | `src/simulation/` 约 4,800 行 | 玻璃片级状态机 / 调度器 / 换型 / 质检 / 异常 / 班制 |
| **玻璃流转与位姿** | 每帧计算 | 位姿由状态机 + 传送链几何实时推导 |
| **后处理链** | TAA + GTAO + UnrealBloom + OutputPass | Unity 侧用 URP Volume / Post Processing Stack v2 重建（效果需重调参） |
| **交互层** | `src/ui/` 4,365 行 | 面板 / 快捷键 / 追踪 / 驾驶舱 |

> **一句话**：**导出的是一具"静态的精密工厂模型"，不是一具"会自己运转的孪生体"。** 后者需要把 JS 逻辑移植为 C#。

---

## 3. 实测数据（2026-10-09 真机浏览器）

导出脚本：`scripts/_tmp-export-test.mjs`；导出模块：`src/fx/export-gltf.js`（`npm run build` 产物 `index-BKqKyyXe.js`，210 模块）。

### 全场景体量

| 指标 | 数值 |
|---|---|
| mesh 总数 | **8,944**（含 505 个 InstancedMesh / 7,213 实例） |
| 三角形 | **470,816** |
| 材质 | 1,973 |
| 纹理 | **373** |
| Sprite / Line | 192 / 26 |
| 顶层组 | 136 |

### 单模块导出实测（样例：ANDON 安灯系统）

| 指标 | 数值 |
|---|---|
| 输入 | 395 mesh / 16,488 tri / 8 纹理 |
| 输出 GLB | **1.3 MB** |
| 耗时 | **28.8 秒** |

### 全场景导出实测（一次成功）

| 指标 | 数值 |
|---|---|
| 输入 | 8,943 mesh（含 505 IM / 7,213 实例）/ 470,804 tri / 374 纹理 / 193 Sprite |
| **输出 GLB** | **32.84 MB** |
| **导出耗时** | **146 秒**（≈2.4 分钟） |
| 文件名 | `glass-factory-全厂-2026-10-09.glb` |

> **结论**：全场景单文件导出**可行**（32.84 MB / 2.4 分钟），并非"不可用"。但 2.4 分钟对演示现场偏久，且 33 MB 单文件不便按需加载 —— **日常交付仍推荐分模块导出**（单模块 1~2 MB / 数十秒）。

### 顶层组体量前 12（供分模块拆包参考）

| 顶层组 | mesh | 三角形 | 纹理 |
|---|---|---|---|
| ANDON 安灯系统(示意) | 395 | 16,488 | 8 |
| 成品区 | 325 | 20,056 | 48 |
| 四边磨边机 | 321 | 19,496 | 4 |
| 通风与排烟系统层 | 303 | 6,788 | 3 |
| CCTV 视频监控系统层 | 281 | 19,272 | 29 |
| 厂房消防设施(T-122) | 258 | 6,916 | 4 |
| 厂区环境细节(T-031) | 198 | 19,046 | 2 |
| 车间空调与净化系统(示意) | 189 | 11,280 | 5 |
| 智能立体仓库(AS/RS) | 182 | 10,634 | 4 |
| CNC 玻璃切割机 | 173 | 17,156 | 3 |
| bridge-temp-ig | 170 | 7,160 | 2 |
| 公共广播系统(示意) | 167 | 6,956 | 4 |

---

## 4. 三条导出路径对比

| # | 路径 | 工具链 | 产出 | 优点 | 缺点 | 适用 |
|---|---|---|---|---|---|---|
| **A** | **GLB 直出（推荐）** | three 内置 `GLTFExporter`（本项目已接线） | `.glb` 单文件 | 一键、保留 PBR + 内嵌纹理、无中转损耗、Unity 官方导入器支持 | 需浏览器环境执行；大场景慢 | **绝大多数场景**（Unity 静态展示 / 漫游 / 汇报） |
| B | glTF 分离 + Draco 压缩 | `GLTFExporter` + Draco 编码器 | `.gltf` + `.bin` + 贴图 + Draco | 体积可再降 60~80% | 需额外配置解码器；Unity 需装 Draco 包 | 需严格控制体积时 |
| C | 经 Blender 转 FBX | GLB → Blender → FBX | `.fbx` | 可继续美术编辑；Unity 原生格式 | 多一道中转，材质/透明易失真；Blender 需装 glTF 插件 | 需要在 Unity 里继续改模型时 |

> three **没有官方 FBX 导出器**（只有 `FBXLoader`），所以 FBX 必须经 Blender 中转 —— 不要指望直接导 FBX。

**推荐：路径 A（GLB）+ 分模块导出**。若客户 Unity 团队坚持要 FBX，走路径 C。

---

## 5. Unity 侧导入步骤（路径 A）

> ⚠️ **务必用 glTFast，不要用 UnityGLTF** —— 见 §5.0 扩展支持对照。

### 5.0 导出文件的扩展与导入器支持（实测文件头解析）

导出文件实际声明的扩展（解析 GLB JSON chunk 得到）：

| 扩展 | 用途 | glTFast 支持 | 本文件角色 |
|---|---|---|---|
| `EXT_mesh_gpu_instancing` | 505 个 InstancedMesh / 7,213 实例 | ✅ **6.2+**（导入为 MeshRenderer + GPU Instancing） | **`extensionsRequired` → 必需** |
| `KHR_lights_punctual` | 场景灯光 | ✅ | 可选 |
| `KHR_texture_transform` | 贴图 UV 变换 | ✅ | 可选 |
| `KHR_materials_unlit` | 无光照材质 | ✅ | 可选 |
| `KHR_materials_transmission` | 玻璃透射 | ⚠️ 部分（标记 ℹ️） | 可选 |
| `KHR_materials_volume` | 玻璃体积 | ⚠️ 部分（标记 ℹ️） | 可选 |
| `KHR_materials_emissive_strength` | 自发光强度 | ✅ | 可选 |
| `EXT_materials_bump` | 凹凸贴图（59 个材质，如拉丝金属） | ❌ **不支持** | 可选 → **会被静默忽略**（仅损失凹凸细节） |

> **重要**：`extensionsRequired` 只含 `EXT_mesh_gpu_instancing`，其余全在 `extensionsUsed` ——
> 导入器对 `Used` 里的未知扩展会**安全忽略**，不会导致导入失败。

**因此提供两个版本**：

| 文件 | `extensionsRequired` | 节点数 | 体积 | 适用 |
|---|---|---|---|---|
| `glass-factory-twin.glb` | `["EXT_mesh_gpu_instancing"]` | 10,247 | 32.90 MiB(34,495,456 字节) | **Unity + glTFast 6.2+**（推荐，体积小、GPU 实例化保留） |
| `glass-factory-twin-compat.glb` | `[]`（零必需扩展） | 16,945 | 33.23 MiB(34,839,092 字节) | **Unreal Engine 5** / 旧版导入器 / 其他引擎（实例已展开为独立节点） |

> UE5 **不支持** `EXT_mesh_gpu_instancing`，所以给 UE5 必须用 compat 版。

### 5.1 导入步骤

1. Unity → Package Manager → 安装 **glTFast**（`com.unity.cloud.gltfast`，**需 6.2 或更高**）
2. 把 `.glb` 拖入 `Assets/`
3. 材质自动生成 —— 确认 **Shader 指向 URP/Lit**（若项目是 Built-in 管线，改指 Standard）
4. 检查项：
   - 透明玻璃：确认 `Surface Type = Transparent`（本项目玻璃 opacity 0.34）
   - 自发光部件：确认 `Emission` 勾选且强度匹配
   - **纹理方向**：本项目 CanvasTexture 为 3D 看板，检查 UV 是否翻转（必要时改 Texture 的 Wrap/Flip）
   - 尺度：本项目单位为**米**，Unity 默认 1 unit = 1 m ✅ 无需缩放
5. 灯光与后处理需在 Unity 侧重建（GLB 不含 three 的后处理设置）

---

## 6. 局限与建议

### 6.1 明确做不到的

- ❌ 导出的模型**不会动**（无动画、无玻璃流转、无 KPI 联动）
- ❌ 后处理观感（Bloom / 环境遮蔽 / TAA）不一致，需重调
- ❌ 驾驶舱交互（面板 / 快捷键 / 追踪）无法带过去

### 6.2 建议路线（按目的分）

| 目的 | 推荐做法 | 工作量 |
|---|---|---|
| **客户/领导要看模型** | 路径 A 导 GLB，Unity 里搭个漫游相机 | **小**（已在库，1 小时级） |
| **Unity 里做静态大屏展示** | 路径 A + Unity 侧重建灯光/后处理 + 简单动效 | 中（数天） |
| **Unity 里复刻完整孪生** | 几何走 GLB，**逻辑必须 C# 重写**（simulation 4,800 行 + 36 处设备动画 + UI 4,365 行） | **大**（人月级）—— 建议评估是否改为「保留网页版 + Unity 只做展示层」 |

### 6.3 导出能力已落在项目里

| 能力 | 入口 | 说明 |
|---|---|---|
| 全场景导出 | `window.__EXPORT_GLB__()` | 触发下载 + 返回统计 |
| 只导指定模块 | `window.__EXPORT_GLB__({ include: ['智能立体仓库(AS/RS)'] })` | 按顶层组名筛选 |
| 分模块批量 | `window.__EXPORT_SPLIT__(['A','B'])` | 逐个导出为独立 GLB |
| 体量预估 | `window.__EXPORT_STATS__()` | 导出前先看 mesh/tri/纹理数 |
| 可导出组清单 | `window.__EXPORT_GROUPS__()` | 列出 136 个顶层组及各自体量 |
| 不下载只取证 | `window.__EXPORT_GLB__({ download: false })` | 供自动化验证 |

> 注：导出**必须在浏览器里执行**（CanvasTexture 依赖真实 canvas）。node 端只能导出无纹理纯几何。
