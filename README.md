# yt-dlp Bridge

把当前网页的视频地址发送给本机 yt-dlp 接收端的用户脚本（ScriptCat / Tampermonkey 风格）。

本仓库**只包含浏览器发送端**。配套接收端在 [godscat/yt-dlp-bridge-receiver](https://github.com/godscat/yt-dlp-bridge-receiver) 中实现，在 Windows 上运行，负责站点配置、Cookie 文件优先级、文件名模板、yt-dlp 参数和 yt-dlp 版本选择。发送端不持有站点级配置。

## 功能

- 全站匹配，只在页面检测到可见 `<video>` 时显示右下角按钮
- 抖音：从当前可见的推荐流作品容器读取 `data-e2e-vid`，发送前转换为 `https://www.douyin.com/video/<id>`；详情页地址直接使用
- 其他站点：发送当前页面地址
- 通过本机 HTTP 桥提交，不依赖自定义协议、不复制粘贴
- 配对后使用发送端生成、接收端验证的长期 token
- 默认随请求提交当前站点的浏览器 Cookie；读取失败时不阻塞提交
- 提交结果显示在页面内的 toast 中

## 当前状态

发送端已实现；配套接收端在 [godscat/yt-dlp-bridge-receiver](https://github.com/godscat/yt-dlp-bridge-receiver) 中实现，两者通过 [`docs/bridge-protocol.md`](docs/bridge-protocol.md) 描述的 HTTP 协议通信。按下方“发布”章节推送 tag 后，可从 GitHub Releases 下载 `yt-dlp-bridge.user.js`。

## 使用

1. 在 Windows 上安装并启动配套接收端 [yt-dlp-bridge-receiver](https://github.com/godscat/yt-dlp-bridge-receiver)（安装与启动见其 README）。默认地址为 `http://127.0.0.1:17826`，接收端需要显示一次性配对码。
2. 安装本脚本：
   - 开发：`pnpm install && pnpm build`，在 ScriptCat 中安装 `dist/yt-dlp-bridge.user.js`。
   - 本地调试：`pnpm dev` 后按终端提示安装开发版脚本。
   - 发布版本：从 GitHub Releases 下载 `yt-dlp-bridge.user.js` 安装。
3. 打开任意带可见视频的页面，点击右下角的 `yt-dlp` 按钮。首次使用会打开配对弹窗，输入接收端显示的一次性配对码。
4. 配对成功后点击按钮即可提交。页面会显示接收端返回的消息。

第一次发送 Cookie 时 ScriptCat 可能请求读取当前站点 Cookie 的权限；拒绝后仍能提交，只是请求里没有浏览器 Cookie。

脚本菜单提供“配对 / 重新配对”和“忘记本机配对”。后者只清除发送端保存的 token，不会通知接收端；接收端应在同一 `clientId` 重新配对时替换旧 token。如果接收端返回 `401`，发送端会清除旧 token 并重新要求配对，成功后自动重试当前提交。

## 配置边界

发送端只保存三项连接状态：接收端地址、token、clientId。站点级配置全部由接收端根据 `url` / `site` 决定，例如：

- 站点 Cookie 文件，以及是否忽略发送端传来的浏览器 Cookie
- 输出文件名模板
- 下载参数、格式、是否调用 aria2c
- 针对站点或 yt-dlp 版本（包括抖音 403 问题）的处理策略

协议字段、配对流程和响应格式见 [docs/bridge-protocol.md](docs/bridge-protocol.md)。

## 开发

```bash
pnpm install
pnpm dev
pnpm type-check
pnpm lint
pnpm build
```

构建产物为 `dist/yt-dlp-bridge.user.js`。

```text
src/
  index.ts             入口：顶层页面判断、样式注入、启动 App
  app.ts               目标解析、配对、提交、菜单和错误处理
  ui.ts                按钮、配对弹窗、toast
  video.ts             <video> 可见性检测与 SPA 变更监听
  douyin.ts            抖音当前作品 → 详情页地址
  target.ts            通用目标解析（其他站点发送当前页）
  bridge/
    client.ts          配对、提交
    cookies.ts         当前站点 Cookie 读取
    state.ts           GM 存储、token/clientId
    http.ts            GM_xmlhttpRequest 封装
    endpoint.ts        接收端地址校验
    protocol.ts        协议类型和常量
```

抖音检测目前依赖页面结构；如果抖音改版，最可能需要调整的是 `src/douyin.ts` 里的 `data-e2e` 选择器和 `data-e2e-vid` 属性。

## 发布

GitHub Release 由 `.github/workflows/release.yml` 在推送 `v*` tag 时自动创建。`package.json` 的 `version` 必须与 tag 一致（例如 tag `v0.1.0` 对应 `0.1.0`）。

```bash
# 修改 package.json 中的 version 并提交后
git tag v0.1.0
git push origin master v0.1.0
```

工作流会依次执行 `pnpm type-check`、`pnpm lint`、`pnpm build`，然后创建 Release 并上传 `dist/yt-dlp-bridge.user.js`。tag 与 `package.json` 版本不一致时工作流会失败。

## 已知限制

- 只检测主文档中可见的 `<video>`，不处理 iframe 内的视频；视频尺寸需至少 160×90。
- 按钮跟随页面检测，不跟随播放器位置；全屏播放器如果是 `<video>` 本身，按钮可能不可见。
- 抖音推荐流解析失败时会提示打开详情页，不会把 `/?recommend=1` 错误地提交给 yt-dlp。
- 实际下载需要同时运行配套接收端 [yt-dlp-bridge-receiver](https://github.com/godscat/yt-dlp-bridge-receiver)。
- 尚未配置自动更新 URL（`vite.config.ts` 中 `autoMetaUrls: false`）；更新脚本需手动从 GitHub Releases 下载。

## 致谢

- 用户脚本工程模板：[greasify/vite-userscript-template](https://github.com/greasify/vite-userscript-template)
- 开发工具：[ScriptCat](https://github.com/scriptscat/scriptcat) / `sctl`
