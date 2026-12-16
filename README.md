# Notely · 轻记

> 想到就记，简单管理 —— 一款极简桌面便签。
> Electron 桌面客户端与 PWA 网页端共用同一套 Vue 代码，数据只存在本地。

- 产品名：Notely（中文名「轻记」）
- 当前版本：v1.0.0
- 平台：Windows 10 及以上（x64）；网页端为 PWA，可离线使用

---

## 目录

- [功能](#功能)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [构建发布版本](#构建发布版本)
- [目录结构](#目录结构)
- [客户端与下载](#客户端与下载)
- [宣传页与部署](#宣传页与部署)
- [数据存储](#数据存储)
- [开发注意事项](#开发注意事项)

---

## 功能

**编辑**

- Markdown 三态编辑器：编辑 / 分栏实时预览 / 预览，输入即渲染，无需手动切换
- 渲染支持标题、粗斜体、列表、引用、代码、链接；经 DOMPurify 净化
- `- [ ]` 待办清单：预览区勾选后反向写回 Markdown 源码，双向同步
- 8 款便签皮肤、12–34px 无级字号、标题默认名聚焦自动全选
- 编辑器底栏保存，`Ctrl+S` 快捷保存

**组织**

- 网格 / 列表双视图，按创建时间或修改时间排序
- 文件夹归档、多标签、全文搜索、置顶
- 自定义删除确认弹窗，避免误删

**外观与桌面增强**

- 浅色 / 深色 / 跟随系统主题，蓝色极简实色界面
- 无边框窗口、窗口置顶、贴边自动隐藏（收成 6px 条，悬停展开）
- 系统托盘（右键新建 / 置顶 / 退出）、开机自启
- 全局快捷键 `Ctrl+Alt+N` 唤醒或隐藏，`Esc` 关闭弹窗
- PWA 优雅降级：非 Electron 环境隐藏桌面专属设置，注册 Service Worker 与 manifest，改用 `Ctrl+N` 新建、`Esc` 关闭弹窗

**数据**

- localForage（IndexedDB）本地持久化，无账号、无云端上传、无广告，断网可用

---

## 技术栈

| 层 | 选型 |
|---|---|
| 构建 | electron-vite 3 + Vite 6 |
| 前端 | Vue 3、Tailwind CSS v4（`@tailwindcss/vite`）、`@vitejs/plugin-vue` |
| Markdown | 自研轻量渲染器（`utils/markdown.js`）+ DOMPurify 净化 |
| 存储 | localForage（IndexedDB） |
| 桌面 | Electron 35、`contextBridge` 隔离的 preload API |
| 打包 | electron-builder 26（NSIS + Portable） |
| PWA | 自写 `sw.js` 应用壳缓存 + `manifest.webmanifest` |
| 运行环境 | Node 22 |

---

## 快速开始

```bash
# 安装依赖（国内建议走 Electron 镜像）
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install

# 开发（Vite HMR，改动即时生效）
npm run dev

# 构建三端产物到 out/（main / preload / renderer）
npm run build

# 监听 src 变化自动重新构建（需要 out/renderer 持续最新时使用）
npm run watch

# 预览构建产物
npm run preview

# 打包 Windows 客户端（NSIS 安装包 + 便携版）
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run dist:win
```

`dist:win` 等价于 `electron-vite build && electron-builder --win`，另有 `npm run dist`（全平台）与 `npm run dist:dir`（仅解压目录）。

**构建/打包产物**（`out/`、`dist/` 均已加入 `.gitignore`，不入库）

```
out/main/index.js          # 主进程
out/preload/index.js       # preload 桥
out/renderer/              # 静态渲染产物，可直接托管为 PWA
dist/Notely Setup 1.0.0.exe
dist/Notely-轻记-便携版-1.0.0.exe
dist/win-unpacked/
```

PWA 单独试用：用任意静态服务器托管 `out/renderer` 即可，例如 `python -m http.server 8080 -d out/renderer`。

---

## 构建发布版本

一条命令完成语义化版本判定、版本号同步、Windows 打包与产物落盘：

```bash
npm run release
```

脚本 `scripts/release.mjs` 以 `scripts/release-state.json` 记录的**上次发布文件快照**为基线，对比当前工作区（含未提交改动），按改动情况自动决定版本增量：

| 改动情况 | 增量 | 示例 |
|---|---|---|
| 新增 `src/` 文件、新增依赖、`feat:` 提交 | minor | 1.0.0 → 1.1.0 |
| 修改 `src/`、`resources/`、构建配置或脚本、`fix:` 提交 | patch | 1.0.0 → 1.0.1 |
| 删除 `src/` 文件、移除依赖、依赖主版本升级、`BREAKING CHANGE` 提交 | major | 1.0.0 → 2.0.0 |
| 仅文档 / 宣传页 / 无改动 | 不变 | 1.0.0 → 1.0.0 |

取所有命中规则中的最高级别；仅文档改动时仍会重新构建，但版本号不变。可用 `--patch` / `--minor` / `--major` 覆盖判定，`--dry-run` 只打印判定、不写文件也不构建。

执行流程：

1. 写回 `package.json` / `package-lock.json` 版本号（**在构建前**，确保 exe 内部版本正确）；
2. `electron-vite build` + `electron-builder --win`，输出到全新临时目录（规避已有 `win-unpacked` 的删除拦截），自动使用国内 Electron 镜像；
3. 把 NSIS 安装版与便携版复制到 `site/downloads/`，文件名带版本号（如 `Notely-Setup-<version>.exe`），并同步把页面下载链接指向最新文件；
4. 用实测体积刷新 `site/index.html` 的 `RELEASE` 常量（tag / date / name / size）与静态占位文案、`README.md` 的版本号、文件名与体积；
5. 更新发布快照（在所有写回完成后计算，避免写回本身被误判为下次发布的改动）。

> 快照对文本文件统一 CRLF→LF 后计算哈希、二进制按原始字节计算，不受 Windows 行尾差异影响。发布完成后提交改动并部署站点即可。临时目录 `.release-tmp/` 已加入 `.gitignore`；若环境的回收站保护拦截自动清理，手动删除即可。

---

## 目录结构

```
notely/
├── electron.vite.config.js       # main / preload / renderer 三端构建配置
├── package.json                 # 脚本与 electron-builder 配置
├── prototype.html               # 单文件交互原型（重构设计基准，双击可开）
├── scripts/
│   ├── watch.mjs                # fs.watch 自动重建脚本
│   ├── release.mjs              # 「构建发布版本」：语义化版本判定 + 打包到 site/downloads
│   └── release-state.json       # 上次发布的文件快照（自动维护，勿手改）
├── resources/
│   ├── icon.png                 # 应用图标（PNG）
│   └── icon.ico                 # Windows 打包图标（ICO 容器）
├── src/
│   ├── main/index.js            # 窗口、托盘、全局快捷键、贴边隐藏、开机自启、IPC
│   ├── preload/index.js         # contextBridge 暴露 electronAPI
│   └── renderer/
│       ├── index.html           # 内联 SVG 图标精灵 + PWA 注册
│       ├── public/              # icon.png / manifest / sw.js
│       └── src/
│           ├── App.vue          # 状态中枢：筛选、排序、主题、Toast、Electron 集成
│           ├── components/      # TitleBar / Sidebar / ViewControls / NoteCard /
│           │                   # NotesGrid / NotesList / NoteEditor / SettingsPanel
│           ├── store/noteStore.js   # localForage 数据层
│           ├── utils/           # constants / markdown / platform
│           ├── main.js
│           └── assets/css/main.css  # 设计系统与主题变量
└── site/
    ├── index.html               # 中英双语宣传页（单文件，自包含）
    ├── icon.png
    ├── vercel.json              # Vercel 静态配置
    ├── .vercelignore            # 部署包含规则说明（downloads/ 必须包含）
    └── downloads/               # 随站点部署的两个 exe（稳定文件名，入库）
```

---

## 客户端与下载

v1.0.0 提供两种 Windows 版本：

| 版本 | 文件 | 大小 | 说明 |
|---|---|---|---|
| 安装版（推荐） | `Notely-Setup-1.0.0.exe` | 约 91.8 MB | NSIS，可选安装目录、桌面与开始菜单快捷方式、开机自启 |
| 便携版 | `Notely-Portable-1.0.0.exe` | 约 84.3 MB | 免安装，不写注册表，可放 U 盘 |

安装包随宣传页一起部署在站点的 `downloads/` 目录下，文件名带版本号，下载按钮使用相对路径并始终指向最新版本：

```
./downloads/Notely-Setup-1.0.0.exe
./downloads/Notely-Portable-1.0.0.exe
```

> 应用暂未配置代码签名证书，Windows 首次运行可能弹出 SmartScreen 提示，选择「更多信息 → 仍要运行」即可。请仅从本站下载安装包。
>
> 升级客户端：直接运行 `npm run release`（见[构建发布版本](#构建发布版本)），版本号、带版本号的文件名、体积、更新日与页面下载链接会自动同步到最新版本。旧版本文件保留在 `downloads/` 供回退，可按需手动清理。手动打包 `npm run dist:win` 仍是普通构建方式，产物落在 `dist/`，不会自动更新站点。

---

## 宣传页与部署

`site/index.html` 是单文件宣传页：内联 CSS / JS / SVG 图标，无外部依赖；中英双语切换（默认中文，`localStorage: notely_lang` 记住手动选择）、深浅主题切换（`notely_theme`）、响应式布局。

**下载指向站点自身**：两个按钮用相对路径指向 `site/downloads/` 下的同名 exe，随页面一起部署，不依赖任何外部 API 或对象存储。版本号、体积与更新日期集中在脚本顶部的 `RELEASE` 常量，字典里相关文案是读取该常量的函数，中英双语共用一份数据。

本地预览：

```bash
python -m http.server 8123 -d site
# 打开 http://127.0.0.1:8123/
```

部署到 Vercel：

1. 把仓库推送到 GitHub / GitLab / Bitbucket；
2. Import Project，**Root Directory 填 `site`**，Framework Preset 选 Other；
3. `site/vercel.json` 声明纯静态；`site/.vercelignore` 不排除任何文件，确保 `downloads/` 随页面一起上传。

安装包**随站点部署**（合计约 176 MB），因此 `site/downloads/` 不能被 `.gitignore` 或 `.vercelignore` 排除。需注意两点：GitHub 单文件上限 100 MB（当前两个 exe 均低于该值，但会触发大文件警告），以及 Vercel Hobby 的 100 GB/月带宽——按每次约 90 MB 计算，约 1100 次下载即耗尽当月额度。若后续下载量增大，建议改用 Git LFS 或把安装包迁到对象存储 / GitHub Releases。

---

## 数据存储

```js
localforage.config({
  driver: localforage.INDEXEDDB,
  name: 'desktopNotes',
  storeName: 'notes'
})
```

主要键：`notes_list`（便签数组）、`folders_list`（文件夹名数组）、`app_settings`（主题、视图、开机自启、全局快捷键开关）。

便签结构：`{ id, title, content(markdown), tags[], folder, skin, fontSize, pinned, createdAt, updatedAt }`。

> IndexedDB 库名仍保留为 `desktopNotes` 以兼容早期数据，**不要随意修改**，否则老用户数据会读不到。

---

## 开发注意事项

几处已踩过的坑，改动相关代码时留意：

1. **Markdown 渲染**：当前使用 `utils/markdown.js` 的自研轻量实现，通过 `data-todo` 索引支持勾选反向写回源码，DOMPurify 负责净化。历史上曾用 marked v15，其 `renderer.listitem(token)` 收到的是 token 对象（`token.text` / `token.task` / `token.checked`）而非字符串；`marked` 依赖目前仍留在 `package.json`，但源码已无引用。
2. **localForage + Vue**：响应式 Proxy 无法被 IndexedDB `structuredClone`，会抛 `DataCloneError`。数据层 `saveAllNotes` / `saveFolders` / `saveSettings` 统一用 `JSON.parse(JSON.stringify(x))` 转普通对象。
3. **主题变量**：CSS 变量定义在 `:root`，`data-theme` / `data-mode` 必须同步设置到 `document.documentElement`，只设在 `.app-container` 会导致 `body` 读不到。
4. **watch 脚本**：electron-vite 3.1.0 的 `build` 命令会强制把 `build.watch` 置空，`--watch` 只在 `dev` 命令注册，故改用 `scripts/watch.mjs`（`fs.watch` + 400ms 防抖 + 构建中排队）。
5. **Windows 图标**：必须使用 `.ico`，`resources/icon.ico` 由 256×256 PNG 包装成 ICO 容器生成，`build.win.icon` 指向它。
6. **打包清理报错**：某些受限环境下 electron-builder 删除旧 `win-unpacked` 会失败，可指定一个全新的输出目录再同步回 `dist/`：
   ```bash
   npx electron-builder --win -c.directories.output=dist-final
   ```
7. **Electron 与 PWA 差异**：通过 `window.electronAPI` 判断环境；`is-electron` 类挂在 `html` 上，控制窗口是否铺满视口。新增桌面能力时记得同步 `preload` 的 `contextBridge` 与 `SettingsPanel` 的降级提示。
