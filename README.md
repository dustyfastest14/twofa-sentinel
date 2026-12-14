# 2FA Sentinel 🛡️

现代科技风 TOTP 2FA 离线验证器，支持 WebDAV 云端一键备份。

基于开源项目 [twofa.dev](https://github.com/maurocasas/twofa.dev) 深度二次开发重构。

---

## ✨ 核心特性

- 🔒 **100% 离线计算**：基于原生 Web Crypto API，断网依然秒级生成 TOTP 动态验证码。
- ☁️ **WebDAV 云端同步**：支持坚果云、Alist、Nextcloud、群晖等任意标准 WebDAV 服务，一键安全上传与恢复。
- ⚡ **无跨域阻碍**：基于 Cloudflare Pages Functions 代理穿透，解决纯前端 WebDAV 跨域 (CORS) 限制。
- 🌗 **黑夜/白天皮肤切换**：深色 / 浅色 / 跟随系统三态主题，默认深色，一键切换并记住选择。
- 🌐 **中英文双语切换**：界面一键在中 / 英文间切换，默认中文。
- 🗂️ **自定义分组**：添加令牌时即建即用分组，侧边栏分组列表一键筛选，卡片展示分组标签。
- 🎨 **极客科技视觉**：全套 Cyberpunk 深色毛玻璃 UI、动态环形霓虹雷达倒计时、JetBrains Mono 专属字体。
- 📱 **PWA 桌面/移动双端支持**：可直接“添加到主屏幕”作为独立无边框 App 使用。
- 📷 **二维码极速扫码**：手机或自带摄像头设备支持一键扫描添加 2FA 密钥。
- 📤 **单条与批量多维导出**：
  - **单条导出**：一键生成高精度 2FA 二维码（手机直接扫码迁移）、一键复制 `otpauth://` 协议 URI、下载单条独立 JSON 备份；
  - **批量导出控制台**：支持全选、反选、自定义勾选多选，支持批量导出 JSON 备份文件及一键批量提取协议链接；
- 📥 **自由无损导入**：兼容标准 JSON 备份格式，支持无缝迁移，数据完全属于用户自己。

---

## 🎛️ 主题与语言

- **主题切换**：点击顶部导航栏的主题图标（🌙 深色 / ☀️ 浅色 / 🖥️ 跟随系统）循环切换，默认深色，选择持久化在本地。
- **语言切换**：点击顶部导航栏的语言按钮（`中` / `EN`）在中英文间切换，默认中文，选择持久化在本地。

---

## 🛠️ 本地开发与构建

### 环境要求
- Node.js `>= 20`
- npm

### 安装运行
```bash
git clone https://github.com/dustyfastest14/twofa-sentinel.git
cd twofa-sentinel

# 安装依赖
npm install

# 本地调试
npm run dev

# 生产环境打包
npm run build
```

---

## 🚀 部署至 Cloudflare Pages

本项目天然支持部署到 Cloudflare Pages：
1. 在 Cloudflare 控制台选择 **Workers 和 Pages** -> **创建应用程序** -> **Pages** -> **连接到 Git**。
2. 选择本仓库：`dustyfastest14/twofa-sentinel`，生产分支选择 `main`。
3. 构建配置：
   - **构建命令**：`npm run build`
   - **输出目录**：`dist`
4. 点击部署即可完成上线！

### 环境变量（可选）

| 变量 | 说明 |
|---|---|
| `ALLOW_INSECURE_HTTP` | 设为 `true` 时允许 WebDAV 代理访问 `http://` 目标（默认仅允许 `https://`，用于连接不支持 HTTPS 的自建 Alist 等场景） |

---

## 🔐 安全说明

- **零知识架构**：所有密钥与令牌仅保存在本地设备，绝不上报第三方服务器。
- **WebDAV 代理防护**：`functions/api/webdav.js` 内置 SSRF 防护——默认仅允许 HTTPS 目标、拒绝私网/回环/链路本地/云元数据地址、禁止跟随上游重定向，防止公开站点被用作开放代理。
- 建议在 Cloudflare 上为站点启用 **Access（零信任登录）**，仅允许你自己访问。
