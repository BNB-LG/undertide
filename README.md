# 沉潮 · UNDERTIDE

一款原创的单人横版解谜短篇。潮水淹没了回家的路。带着一盏灯，跨过雾林、船坞和泵站，把最后一声钟响送到灯塔。每章藏着一艘纸船，集齐四艘后通关可以读到另一段尾声。

## 开始游戏

[在线游玩](https://undertide.pages.dev/)

克隆后可以用桌面浏览器直接打开 `index.html`。如需独立离线版，运行 `node build.cjs` 后打开 `output/沉潮.html`，该文件已嵌入所有资源。游玩无需安装依赖。使用触屏设备时建议横屏。首次点击或按键后才会响起声音。

| 动作 | 键盘 | 触屏 |
| --- | --- | --- |
| 移动和推箱 | A、D 或 ←、→ | 按住左侧的方向键 |
| 跳跃 | 空格、W 或 ↑ | 右侧向上箭头 |
| 回响、敲钟、拉杆 | E 或 Enter | 右侧波纹键 |
| 暂停与返回 | Esc | 右上角暂停键 |
| 回到检查点 | R | 暂停菜单 |
| 声音与全屏 | M、F | 扬声器与全屏图标 |

靠近机关再发出回响。看见水面上方有金色虚线，可以用回响唤起沉桥。桥边的亮线缩短时再按一次可以续时。按住方向键就能推箱。站在移动平台上时松开方向键，等它靠近对岸再起跳。

游戏在通过检查点和拾取纸船后，尝试将进度保存在当前浏览器的本地存储中。章节选择会从该章起点重玩，保留已解锁的章节和纸船。换浏览器、更改文件路径、使用隐私模式或禁用本地存储都可能影响读档。游戏不会上传存档。在线版和离线版分别保存进度。

## 项目文件

- `index.html` 为开发版入口。修改源码之后执行 `node build.cjs` 即可更新单文件版。打包只用 Node.js 标准库。
- `src/world.js` 负责每秒 120 步的碰撞与机关模拟，跳跃有离地容错和落地前输入缓冲。物理更新频率与屏幕帧率独立。
- `src/levels.js` 定义四章中的平台、机关、检查点和纸船。
- `src/render.js` 与 `src/scenery.js` 负责视差、雾、水面倒影、粒子、飞鸟和光效。运行时会按帧耗时调整画布分辨率。
- `src/courier.js` 和 `src/machines.js` 用 Canvas 绘制角色和可交互机关。
- `src/audio.js` 使用 Web Audio 实时合成风浪、音乐、钟声和动作音效。`src/game.js` 负责输入、存档和界面。
- `assets/ART.md` 列出了场景、前景树和书法标题的完整生成提示。项目使用原创画面、角色、音效和关卡。
- `output/preview.mp4` 为按游戏输入回放分段截取的演示，包含通关画面。视频单独提供，源码包内不含视频。

## Cloudflare Pages

`pages.cjs` 仅复制页面、样式、脚本及六张 WebP，并写入响应头规则和 404 页。每次构建会创建独立的 `output/pages-*` 目录，避免上传其他文件。生产项目为 `undertide`，使用 Direct Upload。推送 GitHub 不会自动部署。

已登录正确 Cloudflare 账号并确定要更新线上版本时，在项目根目录执行以下命令。

```sh
site="$(node pages.cjs)" && wrangler pages deploy "$site" --project-name=undertide --branch=main --commit-hash="$(git rev-parse HEAD)"
```

## 录制完整游戏演示

用已安装 Playwright 和 Chromium 的开发环境，在根目录执行以下命令。另需可用的 `ffmpeg` 与 `ffprobe`，以及支持 WebCodecs H.264 编码的浏览器。

```sh
node tests/live-demo.cjs --sample
node tests/live-demo.cjs
```

第一条生成 7 秒短样。第二条从主菜单开始，以键盘输入依次通过四章，生成 `output/Undertide-Gameplay-1080p60.mp4`。录制包含剧情结尾。脚本会更新同名文件，请先保留想要的旧版本。

脚本启动临时本地 HTTP 服务并打开独立浏览器会话，读取实际 `index.html`。它按固定时间步推进页面，通过 Playwright 触发键盘事件，按帧合成游戏画布和页面自身的界面图层。音轨来自游戏的 Web Audio，按同一时间轴输出。成片为 1920 × 1080、60 fps、48 kHz 立体声，无需屏幕或麦克风权限。视频文件保留在本地。

## 验证

执行 `node tests/walkthrough.cjs` 可用固定输入走完四章，验证纸船、检查点、落水复活与敲错钟后重试。无需浏览器依赖。

下列开发测试需要 Playwright 和配套 Chromium。本次验收使用 Node.js 22 与 Playwright 1.61.1。请先执行 `node build.cjs`。

```sh
node tests/browser.cjs
node tests/offline.cjs
node tests/pace.cjs
node tests/machines.cjs
node tests/audio.cjs
```

- `browser.cjs` 检查菜单、键盘、暂停、复活、触控和屏幕旋转，截图保存在 `output/playwright/`。
- `offline.cjs` 在断网状态下向单文件版发送键盘事件，校验全部章节、结尾与重载存档。为加速测试，只绘制抽样帧。
- `pace.cjs` 按真实时间回放物理输入，保留每帧渲染和音效，输出各章平均帧率和第 95 百分位帧耗时。
- 打开 `tests/courier.html` 可对照角色姿势。`tests/preview.cjs` 是演示视频的录制脚本，还需要 FFmpeg、ffprobe 和支持 H.264 编码的浏览器。

桌面 Chromium 的结果只代表本次环境。手机使用模拟触控验证，实体手机和实体手柄暂未验收。
