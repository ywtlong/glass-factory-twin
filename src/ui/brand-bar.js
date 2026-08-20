// 品牌栏组件(T-074,M7 演示体验第九任务):客户定制点预留 —— 品牌 Logo 位 / 厂名位 / 配色可配
// 职责:
//   1. normalizeBrandSettings 覆盖合并(与各 ui/fx 工厂同构:默认值 + 用户配置覆盖);
//   2. buildBrandLogoHtml 纯函数:Logo 位 HTML —— logo.image 有值 → <img src> 直接呈现客户
//      Logo;留空 → 程序化"双片玻璃叠层"内联 SVG(accent 描边/填充,去品牌化风格,
//      零外部资源,node 冒烟可测);
//   3. buildBrandHtml 纯函数:品牌栏整体 HTML(Logo + 厂名 + 副标题 + 分隔条);
//   4. createBrandBar 工厂:enabled=false 零 DOM 零变量;enabled 时注入
//      --scada-brand-accent / --scada-brand-alt 两个定制 CSS 变量 + 创建 #brandbar
//      (顶部中央,位于 keyhintbar 上方;纯净帧 SCREENMARK.roots 含 brandbar 一并隐藏);
//      返回 { snapshot } 供自动化验证。
// 定位语义:顶部中央品牌横幅 = 演示门面;快捷键提示条(keyhintbar)由 main.js 下移避让。
import { BRAND } from '../config/factory-layout.js';
import { ROLE_PRESETS } from './panel-manager.js'; // U-11-07 角色模式预设(品牌栏角色选择器渲染)

// ---------- U-11-07 角色选择器样式(纯函数,node 可断言) ----------
// 徽标 + 下拉:品牌栏右侧「角色」徽标,点击展开角色列表(当前角色高亮,悬停显示角色职责)。
export function buildRolePickerCss() {
  return (
    '#brandrole{margin-left:6px;flex:none;width:24px;height:24px;border-radius:5px;cursor:pointer;' +
    'pointer-events:auto;background:rgba(143,208,255,.08);border:1px solid var(--scada-line);' +
    'color:var(--scada-text-soft);font:13px/1 var(--scada-font);display:flex;align-items:center;' +
    'justify-content:center;}' +
    '#brandrole:hover{color:var(--scada-cyan);border-color:var(--scada-cyan);}' +
    '#rolepicker{position:absolute;top:calc(100% + 6px);right:0;z-index:8;display:none;' +
    'min-width:188px;background:var(--scada-bg-strong);border:1px solid var(--scada-line-strong);' +
    'border-radius:var(--scada-radius);box-shadow:var(--scada-shadow);padding:6px;' +
    'font:12px/1.5 var(--scada-font);color:var(--scada-text);}' +
    '#rolepicker.open{display:block;}' +
    '#rolepicker .role-item{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border-radius:5px;' +
    'cursor:pointer;}' +
    '#rolepicker .role-item:hover{background:rgba(143,208,255,.1);}' +
    '#rolepicker .role-item.on{background:rgba(90,190,255,.16);outline:1px solid var(--scada-cyan);}' +
    '#rolepicker .role-item b{color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;}' +
    '#rolepicker .role-item.on b{color:var(--scada-cyan);}' +
    '#rolepicker .role-item span{color:var(--scada-text-faint);font-size:10px;letter-spacing:.5px;}'
  );
}

// 覆盖合并:仅接受白名单键,缺失/非法值回退默认(与 KEYHINTS/ONBOARD 同构)
export function normalizeBrandSettings(settings = {}) {
  const s = { ...BRAND };
  if (settings && typeof settings === 'object') {
    if (typeof settings.enabled === 'boolean') s.enabled = settings.enabled;
    if (typeof settings.factoryName === 'string' && settings.factoryName.trim()) s.factoryName = settings.factoryName.trim();
    if (typeof settings.subtitle === 'string') s.subtitle = settings.subtitle;
    if (typeof settings.showSubtitle === 'boolean') s.showSubtitle = settings.showSubtitle;
    if (settings.logo && typeof settings.logo === 'object') {
      if (typeof settings.logo.image === 'string') s.logo = { ...s.logo, image: settings.logo.image.trim() };
      if (typeof settings.logo.size === 'number' && settings.logo.size > 0) s.logo = { ...s.logo, size: settings.logo.size };
      if (typeof settings.logo.title === 'string') s.logo = { ...s.logo, title: settings.logo.title };
    }
    if (typeof settings.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(settings.accent)) s.accent = settings.accent.toLowerCase();
    if (typeof settings.accentAlt === 'string' && /^#[0-9a-fA-F]{6}$/.test(settings.accentAlt)) s.accentAlt = settings.accentAlt.toLowerCase();
  }
  return s;
}

// Logo 位 HTML(纯函数,node 冒烟可测):image 有值用 <img>(客户 Logo),留空用程序化
// "双片玻璃叠层"SVG(上片描边轮廓 + 下片实心填充,accent 色,呼应玻璃材质主题)。
export function buildBrandLogoHtml(s) {
  const size = s.logo.size;
  if (s.logo.image) {
    return `<img src="${s.logo.image}" alt="${s.logo.title}" title="${s.logo.title}" ` +
      `style="width:${size}px;height:${size}px;object-fit:contain;display:block;"/>`;
  }
  // 双片玻璃叠层:上片 = 细描边菱形(玻璃轮廓),下片 = 半透明实心菱形(叠层折射感)
  return `<svg width="${size}" height="${size}" viewBox="0 0 30 30" role="img" aria-label="${s.logo.title}" ` +
    `style="display:block;"><title>${s.logo.title}</title>` +
    `<polygon points="15,2 27,8 15,14 3,8" fill="${s.accent}" fill-opacity="0.18" ` +
    `stroke="${s.accent}" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<polygon points="15,14 27,20 15,26 3,20" fill="${s.accent}" fill-opacity="0.6"/>` +
    `<circle cx="15" cy="20" r="1.6" fill="#0a0e14" opacity="0.55"/>` +
    `</svg>`;
}

// 品牌栏整体 HTML(纯函数):Logo + 分隔竖线 + 厂名 + 副标题(可关),强调色装饰条
export function buildBrandHtml(s) {
  const sub = s.showSubtitle
    ? '<div id="brandsub" style="color:var(--scada-text-faint);font:9px/1.3 var(--scada-mono);' +
      'letter-spacing:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46vw;">' +
      s.subtitle + '</div>'
    : '';
  return (
    '<div id="brandbar" style="position:fixed;top:12px;left:50%;transform:translateX(-50%);' +
    'z-index:3;display:flex;align-items:center;gap:9px;user-select:none;pointer-events:none;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:4px 16px 4px 8px;box-shadow:0 2px 14px rgba(0,0,0,.28);">' +
    '<div id="brandlogo" style="flex:none;display:flex;align-items:center;justify-content:center;">' +
    buildBrandLogoHtml(s) + '</div>' +
    '<div style="display:flex;flex-direction:column;gap:1px;border-left:1px solid var(--scada-line-soft);' +
    'padding-left:10px;">' +
    '<div id="brandname" style="color:var(--scada-text-bright);font:600 13px/1.25 var(--scada-font);' +
    'letter-spacing:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:52vw;">' +
    s.factoryName + '</div>' +
    sub +
    '</div>' +
    // 尾部强调色装饰条(主强调色短竖条,配色可配的可视化证据)
    '<div style="flex:none;width:3px;height:22px;border-radius:2px;background:var(--scada-brand-accent);opacity:.85;"></div>' +
    '</div>'
  );
}

// 品牌栏装配工厂(浏览器):enabled=false → 零 DOM 零变量(与 M7 前行为一致);
// enabled → 注入定制 CSS 变量 + 创建 #brandbar;返回 snapshot 供自动化验证。
export function createBrandBar({ settings = {} } = {}) {
  const s = normalizeBrandSettings(settings);
  if (!s.enabled) {
    return { snapshot: () => ({ enabled: false, hasBar: false, name: s.factoryName }) };
  }

  // ① 定制配色 CSS 变量(--scada-brand-accent / --scada-brand-alt,品牌栏自身引用;
  //    全厂强调色覆盖由 main.js 调 applyBrandOverrides 负责,职责分离)
  const vars = document.createElement('style');
  vars.id = 'brand-vars';
  vars.textContent =
    `:root{--scada-brand-accent:${s.accent};--scada-brand-alt:${s.accentAlt};}`;
  document.head.appendChild(vars);

  // ② 品牌栏 DOM(顶部中央)
  const bar = document.createElement('div');
  bar.innerHTML = buildBrandHtml(s);
  const node = bar.firstElementChild;
  document.body.appendChild(node);

  // ③ 浏览器标题同步厂名(演示环境标签页一眼可辨;客户改厂名 → 标题跟随)
  document.title = s.factoryName;

  // ---------- U-11-07 角色模式选择器(品牌栏「角色」徽标 + 下拉) ----------
  // attachRoleSelect({roles, onSelect}):roles 为 ROLE_PRESETS(默认),
  // onSelect(roleId) 由 main.js 接线 panelManager.setRole。当前角色高亮;
  // 点击徽标展开/收起;点角色项 → onSelect + 收起;点击徽标外 → 收起。
  let rolePicker = null; // 下拉容器
  let currentRoleId = null; // 当前选中角色(无 = 演示模式)
  let roleCb = null;
  let roleCss = null;

  function attachRoleSelect({ roles = ROLE_PRESETS, onSelect } = {}) {
    roleCb = typeof onSelect === 'function' ? onSelect : null;
    if (!roleCss) {
      roleCss = document.createElement('style');
      roleCss.id = 'role-picker-css';
      roleCss.textContent = buildRolePickerCss();
      document.head.appendChild(roleCss);
    }
    // 角色徽标按钮(品牌栏尾部)
    const btn = document.createElement('button');
    btn.id = 'brandrole';
    btn.title = '角色模式(呈现与优先级切换)';
    btn.textContent = '👤';
    node.appendChild(btn);
    // 下拉容器
    rolePicker = document.createElement('div');
    rolePicker.id = 'rolepicker';
    node.appendChild(rolePicker); // 品牌栏 position:fixed → absolute 相对定位
    renderRoles(roles);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      rolePicker.classList.toggle('open');
    });
    document.addEventListener('pointerdown', (e) => {
      if (rolePicker && rolePicker.classList.contains('open') &&
        !rolePicker.contains(e.target) && e.target.id !== 'brandrole') {
        rolePicker.classList.remove('open');
      }
    });
  }

  function renderRoles(roles) {
    if (!rolePicker) return;
    rolePicker.innerHTML = roles.map((r) =>
      '<div class="role-item' + (currentRoleId === r.id ? ' on' : '') + '" data-role="' + r.id + '">' +
      '<b>' + r.name + '</b><span>' + (r.desc || '') + '</span></div>'
    ).join('');
    rolePicker.querySelectorAll('.role-item').forEach((el) => {
      el.addEventListener('click', () => {
        const rid = el.dataset.role;
        currentRoleId = rid;
        renderRoles(ROLE_PRESETS); // 重绘高亮
        rolePicker.classList.remove('open');
        if (roleCb) roleCb(rid);
      });
    });
  }

  function snapshot() {
    return {
      enabled: true,
      hasBar: !!document.getElementById('brandbar'),
      hasVars: !!document.getElementById('brand-vars'),
      name: s.factoryName,
      logoImage: !!s.logo.image,
      logoTitle: s.logo.title,
      subtitleShown: s.showSubtitle,
      accent: s.accent,
      accentAlt: s.accentAlt,
      title: document.title,
      // U-11-07 角色选择器状态
      rolePicker: !!rolePicker,
      roleOpen: !!rolePicker && rolePicker.classList.contains('open'),
      currentRole: currentRoleId,
    };
  }

  return { snapshot, attachRoleSelect };
}
