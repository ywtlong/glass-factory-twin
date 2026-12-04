// SCADA 风格 UI 主题令牌(T-054,M5 数据驾驶舱收官):全厂数据看板"统一主题"的唯一数据源
// 背景:M5 各面板(T-046~T-053)各自硬编码同一套工业深色样式(背景/描边/文字/强调色),
//       30+ 处散落重复 —— 改一处颜色要逐个面板找,且无法保证一致。
// 本文件:把"工业深色系 + 中文标签 + 统一组件"沉淀为令牌表 ——
//   · 颜色令牌(背景/描边/文字 3 级灰/语义色:青蓝主强调、橙产量、绿运行、红报警、黄警示…)
//   · 尺寸令牌(圆角/字体/等宽字体/投影)
// 接入方式(由 src/ui/theme.js 消费):
//   · DOM 面板:注入为 :root CSS 变量 --scada-* 供 var() 引用(改一处 → 全厂看板同步变);
//   · canvas 自绘(temp/energy 曲线):直接 import 本文件取色(Canvas 2D 不支持 CSS 变量)。
// 约定:所有数值 = 各面板 T-046~T-053 的现值(视觉零变化),未来调主题只改本文件。
// 命名:bg 背景 / line 描边 / text 文字(亮度降序 Bright>Dim>Dim2>Faint)/ 语义色用英文单词。
export const UI_THEME = {
  // ---- 背景(面板由半透明深灰蓝构成,同色系按层级微调)----
  bg: 'rgba(10,14,20,.72)', // 面板底色(常规:产线/KPI/温度/订单/能耗/追踪)
  bgStrong: 'rgba(10,14,20,.82)', // 面板底色(强调层:报警/设备,更不透明压住 3D)
  bgCard: 'rgba(20,28,40,.55)', // 卡片底(KPI 卡/订单卡/仪表卡/chip)
  bgCardSoft: 'rgba(20,28,40,.45)', // 卡片底(更淡:追踪行)
  bgInput: 'rgba(14,20,30,.7)', // 输入框底(追踪编号输入)
  bgPlot: 'rgba(14,20,30,.6)', // 曲线画布底(温度/能耗 canvas)

  // ---- 描边(蓝灰系,按强调度分档)----
  line: 'rgba(120,160,220,.25)', // 面板描边(常规)
  lineStrong: 'rgba(120,160,220,.3)', // 面板描边(强调层:报警/设备/输入框)
  lineSoft: 'rgba(120,160,220,.15)', // 细分隔(卡片描边/列表顶部分隔)
  lineFaint: 'rgba(120,160,220,.12)', // 最淡(行间虚线)
  lineGrid: 'rgba(120,160,220,.10)', // canvas 网格主线
  lineGrid2: 'rgba(120,160,220,.06)', // canvas 网格次线
  btnBg: 'rgba(120,160,220,.12)', // 按钮底
  btnBorder: 'rgba(120,160,220,.35)', // 按钮描边
  btnHover: 'rgba(120,160,220,.28)', // 按钮悬停

  // ---- 文字(亮度降序:正文 #cfd8e3 → 标题 #e8eef5 → 次要 → 弱)----
  text: '#cfd8e3', // 正文(默认)
  textBright: '#e8eef5', // 标题/强调文字(面板标题、值)
  textDim: '#8fa2b8', // 次要文字(列表字段/占位)
  textDim2: '#7c8ea3', // 更次(副标题/说明)
  textFaint: '#5f7085', // 弱文字(角标/单位/时间戳)
  textSoft: '#9fb0c3', // 玻璃看板正文
  textMid: '#8a97a5', // 设备状态文本

  // ---- 告警等级色「数值唯一源」(P1 ⑤b,2026-11-09)----
  // 下列令牌(red / redSoft / yellow / greenBright / textFaint)同时承担告警等级色语义:
  // alarm-panel.js 与 device-panel.js 的「等级 → 令牌」映射已收敛到 config/alarm-palette.js,
  // 本文件只保留色值本身,渲染层不再各自复制 var(--scada-*) 字面量。
  // 口径边界:告警等级色与 ISA-101 设备四态状态色(status-palette.js)属不同语义层,
  // 不得拿二者色值硬对照或强行统一(见 docs/authenticity-params.md §16.5 / §17)。
  // ---- 语义强调色(与产线主题色/状态灯同族)----
  cyan: '#8fd0ff', // 主强调青蓝(在制/能耗/订单号/运行)
  orange: '#ff9a3c', // 暖强调橙(产量/节拍/倒计时/标题点缀)
  orangeSoft: '#ff9a4a', // 温度橙(钢化炉/气)
  green: '#7fbf7f', // 运行绿(状态灯/良率/合格)
  greenBright: '#5ad06a', // 徽标绿(运行正常/完工)
  red: '#ff5a5a', // 报警红(级别灯/超期)
  redSoft: '#ff8a8a', // 报警文字(更亮可读)
  yellow: '#ffb03c', // 警示黄(紧张/轻载)
  gold: '#ffd24a', // 追踪金(片级追踪高亮)
  purple: '#c792ea', // OEE 紫
  teal: '#3fd6c3', // 水青(工艺水/清洗)
  typeMid: '#9e6fd0', // 订单类型徽标:中空(紫)
  typeLam: '#e66e6e', // 订单类型徽标:夹胶(红)

  // ---- 尺寸/字体/投影 ----
  radius: '6px', // 面板圆角
  radiusSm: '4px', // 小件圆角(按钮/输入/卡片/徽标)
  font: '"Microsoft YaHei","PingFang SC",sans-serif', // 中文主字体
  mono: 'Consolas,Menlo,monospace', // 等宽数值字体(时间/数字/编号)
  shadow: '0 6px 24px rgba(0,0,0,.45)', // 面板投影(强调层:报警/设备)
};

// ---------------------------------------------------------------------------
// 信息栏/监控栏「可读性覆盖层」(2026-11-09 用户点名:两侧栏看不清数据)
// 作用域仅限 #leftrail / #rightrail —— 不修改上方全局 UI_THEME 令牌,避免牵动
// 告警等级色(alarm-palette.js)、产线灯三态(line-lamp-palette.js)等已收敛的
// 独立语义层(见 docs/authenticity-params.md §16.5/§17/§18)。
// 取证依据:docs/screenshots/ux-perf-before.json —— 两栏 167 个文本节点中
// 125 个 <12px、43 个对比度 <4.5:1;KPI 面板 clientH 228 / scrollH 405,
// 面板被 flex 压缩且 overflow:hidden,下半数据被直接裁掉。
// 本表为栏内字号/底色的唯一数值源,由 src/ui/layout-shell.js 的 buildRailCss()
// 注入为栏作用域 CSS 变量。
// ---------------------------------------------------------------------------
export const RAIL_READABILITY = {
  // 底色更不透明:压住 3D 屋架/灯带透出,避免文字压在复杂纹理上
  bg: 'rgba(10,14,20,.94)',
  bgCard: 'rgba(22,31,44,.90)',
  bgCardSoft: 'rgba(22,31,44,.82)',
  bgPlot: 'rgba(14,20,30,.92)',
  bgInput: 'rgba(14,20,30,.94)',
  line: 'rgba(140,180,235,.42)',
  // 弱文字提到 AA(≥4.5:1)以上;实测新底色合成后 textFaint ≈ 9.9:1
  text: '#dbe6f2',
  textDim: '#c4d4e6',
  textDim2: '#b6c9de',
  textFaint: '#a8bdd4',
  // 字号:正文 13px / 标题 15px / 大数值 22px / 仪表 18px / 单位 13px
  fsBody: '13px',
  fsTitle: '15px',
  fsNum: '22px',
  fsMeter: '18px',
  fsUnit: '13px',
  // Canvas 2D 自绘曲线不支持 CSS 变量,刻度字号由此键直供(11px 适配 26~30px 标签区)
  fsCanvas: '11px',
};
