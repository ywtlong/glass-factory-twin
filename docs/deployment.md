# 交付与部署说明

> 本文档面向"把演示系统交给客户 / 部署到演示环境"的交付环节。
> 系统为**纯静态 Web 应用**(Three.js + Vite 构建产物),无后端、无数据库、无外部 API 依赖,
> 因此**任意静态托管方式均可运行**:本机双击脚本、内网文件服务器、Nginx、对象存储、U 盘拷贝皆可。

---

## 1. 交付物构成

| 交付物 | 说明 |
|---|---|
| `dist/` | **生产构建产物**(唯一必需):`npm run build` 生成,含 index.html + 静态资源,相对路径引用(`base: './'`),可整体拷贝任意位置运行 |
| `scripts/serve.mjs` | 零依赖静态服务器(纯 Node 原生模块,无需 npm 安装),与 `dist/` 配套即可运行 |
| `start-demo.bat` | Windows 一键启动(双击即用) |
| `start-demo.sh` | macOS / Linux 一键启动 |
| `docs/deployment.md` | 本文档 |

**最小交付包**:仅 `dist/` + `scripts/serve.mjs`(约 10~20MB)即可在任意装好 Node.js 18+ 的机器上运行。
若目标机器不便安装 Node.js,则跳过本地服务器,直接把 `dist/` 部署到任意静态服务器(见第 3 节)。

---

## 2. 本机一键启动(客户免安装演示)

### Windows

双击 `start-demo.bat`,脚本自动:
1. 检查 Node.js(未装则提示);
2. 若 `dist/` 缺失自动执行 `npm run build`;
3. 启动静态服务(`http://127.0.0.1:8080/`),新窗口显示访问地址与日志;
4. 自动打开默认浏览器。

### macOS / Linux

```bash
chmod +x start-demo.sh
./start-demo.sh
```

### 手动方式(任意平台)

```bash
npm run build       # 生成 dist/(已存在可跳过)
node scripts/serve.mjs                 # 默认端口 8080
PORT=9000 node scripts/serve.mjs       # 自定义端口
```

浏览器访问终端打印的地址即可(本机 `http://127.0.0.1:8080/`,局域网投屏用打印的局域网 IP 地址)。

---

## 3. 生产 / 内网部署

`dist/` 是纯静态产物,任选其一:

### 3.1 Nginx(推荐,内网服务器)

```nginx
server {
    listen 80;
    server_name demo.glass-factory.local;   # 换成实际域名/内网 IP

    root /var/www/glass-factory-twin/dist;  # dist/ 解压目录
    index index.html;

    # 静态资源长缓存(vite 产物带内容哈希)
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # 页面入口
    location / {
        try_files $uri $uri/ /index.html;
    }

    # 演示场景可开启 gzip 加速加载
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
}
```

### 3.2 任意静态文件服务器

- **Python**:`python -m http.server 8080 -d dist`
- **Node(npx,需网络)**:`npx serve dist`
- **宝塔 / Caddy / IIS / 花生壳 / 内网穿透**等:直接把 `dist/` 设为站点根目录即可。

### 3.3 离线拷贝(最稳妥兜底)

把 `dist/` 拷贝到演示机后,`start-demo.bat`(Windows)或 `node scripts/serve.mjs`(任意平台,需 Node.js)直接运行。
**无需 npm install、无需网络**——`serve.mjs` 只依赖 Node 原生模块。

---

## 4. 演示前定制(可选,均改一处配置后重新 build)

| 定制项 | 位置 | 说明 |
|---|---|---|
| 厂名 / Logo / 配色 | `src/config/factory-layout.js` → `BRAND` 段 | 品牌栏厂名、客户 Logo 图片 URL、强调色 accent/accentAlt,改一处全厂看板同步 |
| 性能档位 | 同上 → `QUALITY` 段 | `default: 'high' / 'medium' / 'low'`,低配演示机改 `medium`/`low` 保帧率 |
| 演示剧本 | 同上 → `DEMOSCRIPT` 段 | 订单号、玻璃规格、阶段时间线 |
| 自动导览机位 | 同上 → `AUTOTOUR` 段 | 开场 30 秒镜头序列关键帧 |

定制后重新构建:执行 `npm install && npm run build`,再次拷贝新的 `dist/`。

---

## 5. 常见问题(FAQ)

**Q1:双击 start-demo.bat 报"Node.js not found"?**
A:演示机未安装 Node.js。装 Node.js 18+(https://nodejs.org)后重试;或改用第 3 节静态服务器方案(无需 Node.js)。

**Q2:端口 8080 被占用?**
A:换端口运行:`PORT=9000 node scripts/serve.mjs`(bat 内可临时改 `set "PORT=8080"` 一行)。

**Q3:页面打开白屏 / 显示 404?**
A:确认访问的是 `dist/` 而非源码目录;若走 Nginx,确认 root 指向 `dist/` 且 `try_files` 回退 `index.html`。
浏览器(尤其 Chrome)若配置了系统代理,访问 `localhost` 可能被代理拦截——`serve.mjs` 默认监听含 `127.0.0.1`,
直接访问 `http://127.0.0.1:8080/`(带 IP)可避开大多数代理问题。

**Q4:局域网其它电脑打不开?**
A:`serve.mjs` 默认监听 `0.0.0.0`,启动日志会打印局域网地址(如 `http://192.168.x.x:8080/`);
确认系统防火墙放行对应端口。

**Q5:想直接双击 dist/index.html 打开(不开服务)?**
A:`base: './'` 已按相对路径构建,双击通常可渲染,但浏览器对 `file://` 有限制(localStorage 等可能失效),
且 3D 大场景加载性能较差——**推荐始终用静态服务方式**,这也是"一键启动脚本"存在的意义。

---

## 6. 验证清单(交付前)

- [ ] `npm run build` 通过,`dist/` 最新
- [ ] `node scripts/serve.mjs` 起服后浏览器正常渲染(场景 + UI 中文界面)
- [ ] 快捷键/演示控制台可交互(空格暂停、R 重置、E 导览、1-4 多视角、U 纯净帧)
- [ ] 高档位桌面 ≥60fps / 中档位笔记本 ≥30fps(见 `docs/performance-report.md` 复测指引)
- [ ] 客户定制(厂名/Logo/配色/档位)已按需配置并重新构建
