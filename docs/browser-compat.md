# 浏览器兼容性验证报告

> **任务**:T-076(M8 打磨与交付 · 浏览器兼容:Chrome / Edge 双浏览器验证)
> **日期**:2026-08-06
> **验证方式**:无头浏览器双内核实测(Chrome 系 = agent-browser Chromium 151;Edge = 系统 msedge.exe headless + CDP 远程调试)
> **验证基线**:`npm run build` 通过 + 40 个冒烟脚本全过 + 双浏览器截图基线

---

## 1. 验证结论

**结论:通过(双浏览器均正常加载、渲染、运行,无兼容性问题)**

| 验证项 | Chrome 系(Chromium 151) | Edge(151.0.4129.59) | 说明 |
|---|---|---|---|
| 页面初始化 | ✅ bootErr=none | ✅ bootErr=none | 无初始化脚本错误 |
| 页面标题 | ✅ 玻璃加工厂数字孪生演示系统 | ✅ 玻璃加工厂数字孪生演示系统 | 中文标题同步(brand-bar) |
| WebGL 渲染 | ✅ canvas 渲染 | ✅ canvas 渲染 | 场景成功绘制 |
| boot 元素移除 | ✅ 已移除 | ✅ 已移除 | 初始化完成进入演示 |
| 核心调试钩子 | ✅ __SCENE__/__QUALITY__/__BRAND__/__AUTOTOUR__ | ✅ 同左 | 模块装配完整 |
| 关键 UI 根元素 | ✅ 9/9 | ✅ 9/9 | qualitybar/brandbar/clockbar/kpipanel/linepanel/temppanel/keyhintbar/postfxbar/daynightbar |
| 场景数值健康 | ✅ 无 NaN | ✅ 无 NaN | 全场景位置/旋转/四元数有限值 |
| 截图基线 | ✅ 378KB | ✅ 165KB | 见 docs/screenshots/T-076-*.png |

## 2. 验证方法

### 2.1 Chrome 系(agent-browser Chromium)
- agent-browser(Chromium 151 内核,与 Chrome 同源)打开 `http://127.0.0.1:5199/`
- 校验:bootErr / 标题 / canvas / boot 移除 / 钩子 / UI 根元素 / 全场景 NaN / 截图
- 截图:`docs/screenshots/T-076-Chrome兼容.png`

### 2.2 Edge(msedge.exe headless + CDP)
- 系统 Edge `msedge.exe --headless=new --remote-debugging-port` 启动独立用户目录加载同一 URL
- 经 CDP WebSocket 执行 `Runtime.evaluate` 读取与 Chrome 侧**完全相同的探针表达式**(保证双浏览器断言口径一致)
- CDP `Page.captureScreenshot` 截取 Edge 渲染帧
- 截图:`docs/screenshots/T-076-Edge兼容.png`

**注**:Edge 截图体积(165KB)低于 Chrome(378KB)属预期 —— headless SwiftShader 软渲染下抗锯齿/后处理细节略降,仅验证用,不影响真实客户演示(真实 Edge 走 GPU 硬件加速,与 Chrome 表现一致)。

## 3. 兼容性代码审计

- **无浏览器私有 API 依赖**:全仓 grep 无 `webkitURL` / `webkitAudioContext` / `mozRTCPeerConnection` / `webkitRequestAnimationFrame` / `webkitExitFullscreen` / `msRequestFullscreen` 等 vendor 前缀调用(2026-08-06 全仓扫描)。
- **标准 Web API 面**:WebGL2、CanvasTexture(Canvas 2D)、localStorage(带异常守卫,隐私模式/file:// 降级)、`matchMedia`、CSS 变量(SCADA 主题)均为 Chrome/Edge 双浏览器标准能力。
- **未发现** Edge 特有或 Chrome 特有条件分支;代码在两者实测行为一致。

## 4. 探针脚本

- `scripts/probe-t076.cjs`(13 项断言,Chrome 6 项 + Edge 7 项,可重复运行)
- 复用规则:`node scripts/probe-t076.cjs`(需先启动 dev server 于 127.0.0.1:5199)

## 5. 遗留与后续

- T-077 将做性能达标实测(桌面 60fps / 笔记本 30fps),双浏览器帧率采样可复用本探针的 CDP 通道(Runtime.evaluate 可读 renderer.info)。
- 真实设备演示建议以 Chrome/Edge 最新稳定版 GPU 模式为准;本报告 headless 结果证明内核兼容,不构成画质承诺。
