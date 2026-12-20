# 灿灿的工具箱

[打开工具箱](https://weishiqi9006.github.io/cancan-toolbox/) · [直接拼图](https://weishiqi9006.github.io/cancan-toolbox/#collage)

点「一键拼图」并选择照片，确认排版、预计尺寸后点「一键生成」。轻点缩略图可替换或移位，长按可拖动。点「按行设置张数」，可用每一行的「− / +」单独调整张数；可在逐行区域长按照片跨行排序，也可长按「移动整行」调整整行位置。保存前可放大检查。iPhone 可通过系统分享存储图像，微信优先提供长按保存。浏览器下载的文件位于下载目录。系统相册、微信和分享接收方可能再次处理文件，保留原文件请用「直接下载」。

## 画质和隐私

- 默认完整显示、原图画质、零间距、零边距和无损 PNG。每个格子的宽和高分别以正确朝向的原图最大宽高为基础。小图会等比适配，放大不能增加源图细节。末行居中。透明背景保留 alpha，选择透明时使用 PNG。
- 高清与节省空间将长边分别限制在约 4096 与 2048 像素。JPEG 是有损格式，三档质量参数依次为 100、96、88，使用 4:4:4 采样。间距和边距按格子短边计算，圆角按照片可见短边计算。
- 编辑预览和最终编码仅共享排版参数。导出逐张解码原文件，按照内存预算分块合成、逐行编码。超出建议范围时由用户选择是否缩小。超大成品用分块预览，保存时取完整编码文件。
- 低内存、移动和桌面建议范围依次约为 6000 万、1.16 亿和 2.8 亿像素。单张解码上限对移动端和桌面端分别为 5200 万和 1.06 亿像素，本地 HEIF 兼容解码单张分别限 2500 万和 5500 万像素。可用内存受浏览器与其他应用影响。文件过大可能无法打开。无法完整解码时提示并跳过该图。
- 浏览器在 8 位 RGB / RGBA 画布上合成静态主图。PNG 无损对应合成后的像素。原始 HDR、实况动画、相机元数据和 EXIF 定位不写入成品。系统解码、缩放和色彩空间转换可能影响像素。
- 选图和成品仅存于当前页面，刷新或退出前请保存。站点不上传照片、不使用统计或第三方运行时服务。[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) 会记录访客 IP 用于安全防护。首次联网成功且首页显示「可离线使用」后可断网再开，清理站点数据、系统回收缓存或换浏览器需重新缓存。

## 维护与发布

可编辑的源码在 `docs/`，由 GitHub Actions 生成 `dist/` 并发布到 GitHub Pages。保持账号、仓库名及路径，即可保持分享地址。推送到 `main` 后 GitHub Actions 根据静态文件内容重新生成缓存版本，再上传网站。工作流仅发布 `dist/`，测试文件不进入站点。GitHub 设置中 Pages 的来源应为 GitHub Actions，启用 HTTPS。

- `docs/index.html`、`style.css` 与 `app.js` 负责首页、工具入口和离线状态。添加工具时新增专属目录、卡片和页面，在 app.js 的 tools 中注册模块。用相对路径和哈希路由兼容项目子目录。
- `docs/collage/` 的 editor 与 reorder 管理选图和预览，layout 负责几何计算，decode 和 heif-worker 处理解码，job 和 export-worker 调用 export 分块编码，viewer 负责放大与保存。第三方许可和图像说明见 [来源说明](docs/NOTICE.txt)。
- 构建环境使用 Node.js 22 以上版本。`scripts/build.mjs` 将界面、样式、排版、保存和主线程编码回退程序打包到同一份 HTML 中，避免脚本链路的多次往返。后台导出任务和 HEIF 解码器为独立同源文件。部署平台不需要任何运行时服务。
- 编辑 `scripts/worker.txt` 后执行 `node scripts/cache.mjs` 生成开发版 `docs/sw.js`。执行 `npm run build` 会为发布目录重新计算版本并生成 `dist/sw.js`，不直接编辑生成文件。只有白名单内的静态资源进入缓存。新版本在旧页面全部关闭后接管，或在首页「有可用更新」中手动刷新。
- 故障回退可用 `git revert` 撤销引入问题的提交并推送至 main，保留历史记录。请勿向仓库或发布目录加入用户照片、凭据或私密配置。

## 复测

在仓库目录安装 Node.js 开发依赖后执行测试。运行网站无需 Node.js 或后台。测试使用临时合成图和自制双色 HEIC，输出保存在忽略提交的 test-results 中。

```sh
npm ci
npx playwright install webkit
node scripts/cache.mjs --check
npm run build
npm run serve
```

在第二个终端进入仓库根目录，执行以下命令。

```sh
node tests/acceptance.cjs chrome
node tests/acceptance.cjs chrome --high
node tests/acceptance.cjs edge
node tests/acceptance.cjs webkit
node tests/touch.cjs
node tests/offline.cjs
node tests/limited.cjs
```

本地测试默认指向 4177 端口下的 /cancan-toolbox/，也可将 BASE_URL 设为正式网址。Chrome 和 Edge 测试需要各自的浏览器。自动化触屏和分享测试不能代替 iPhone、安卓及微信实机验证。
