# 三羽播放器 | SANYU PLAYER

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Windows%20x64-lightgrey)
![Version](https://img.shields.io/badge/version-1.0.16-green)

三根羽毛，一个播放器。基于 Electron + mpv 的本地视频播放器：拖入即播、15 种语言界面（自动跟随系统）、18 种格式文件关联、绝不联网。

> Three feathers, one player. A local video player for Windows built on Electron + mpv: drag-and-drop playback, 15-language UI, 18 file-format associations, and strictly zero network access.

| 主界面 Main Window | 播放中 Playback |
| --- | --- |
| ![主界面](docs/screenshot-main.png) | ![播放中](docs/screenshot-playing.png) |

## Download | 下载

到 [Releases](../../releases) 下载最新版 `SanyuPlayer-Setup-x.x.x.exe`（本地分发包名为 `三羽播放器-安装包-x.x.x.exe`）：

- 安装包只有一个版本：默认安装到 `%LOCALAPPDATA%\Programs\sanyu-player`，安装时可点「浏览/更改目录」换到其他盘或文件夹
- 无需管理员权限、无需预装 Python；安装自动创建桌面快捷方式，安装目录附 `DISCLAIMER.txt`（使用条款）与许可证全文
- **系统要求**：Windows 10 / 11（64 位）

English notes:

- Single installer: defaults to `%LOCALAPPDATA%\Programs\sanyu-player`, and you can choose another drive/folder during setup
- No admin rights and no Python required; desktop shortcut is created automatically, `DISCLAIMER.txt` and license texts are included in the install folder
- Screenshots are saved automatically to `Pictures\三羽播放器截图` (`%USERPROFILE%\Pictures\三羽播放器截图`)
- **Requires** Windows 10 / 11 (64-bit)
- The UI language follows your system language automatically (English for non-Chinese systems). Switch anytime with the language button in the title bar
- The app is not code-signed: if Windows SmartScreen appears on first run, click **More info → Run anyway** (once)

> **首次运行提示**：程序未做数字签名，Windows 可能弹出「Windows 已保护你的电脑」。点「更多信息」→「仍要运行」即可，只需操作一次。

## 功能 Features

- 拖入视频文件即可播放，或点击「选择视频」打开 · Drag-and-drop or click to open
- 播放列表：批量打开、上/下一个切换 · Playlist with batch open and prev/next
- 倍速播放（0.5x ~ 2x）· Variable speed playback
- 视频截图：点相机按钮或按 `C`，自动保存到 `图片\三羽播放器截图`（详见下方「截图保存在哪里」）· Video screenshot saved to `Pictures\三羽播放器截图`
- 全屏播放，鼠标静止 2.5 秒自动隐藏控制栏，`Esc` 退出 · Immersive fullscreen with auto-hiding controls
- 记住每个视频的播放位置，下次自动续播 · Per-file resume
- 界面语言自动跟随系统，标题栏语言按钮可手动切换 15 种语言（含简体/繁體中文）· 15-language UI, follows system and switchable from the title bar
- 关联 18 种常见视频格式，双击直接打开 · 18 file-format associations
- **不联网、无遥测、无广告** · No network, no telemetry, no ads

支持格式 Supported formats：
`mp4` `mkv` `avi` `mov` `flv` `wmv` `webm` `m4v` `ts` `m2ts` `rmvb` `rm` `mpg` `mpeg` `3gp` `vob` `dat` `asf`

## 快捷键 Keyboard Shortcuts

| 按键 Key | 功能 Function | 按键 Key | 功能 Function |
| --- | --- | --- | --- |
| `空格/Space` | 播放 / 暂停 Play/Pause | `F` | 全屏 Fullscreen |
| `←` / `→` | ±5 秒 Seek ±5s | `Esc` | 退出全屏 Exit fullscreen |
| `↑` / `↓` | 音量 Volume | `M` | 静音 Mute |
| `PageUp` / `PageDown` | 上/下一个 Prev/Next | `S` | 停止 Stop |
| `C` | 截图 Screenshot | `D` | 打开所在文件夹 Open folder |
| `L` | 播放列表 Playlist | `O` | 打开文件 Open file |

## 从源码运行 Running from Source

需要 Node.js 18+。

```bash
npm install
npm run start
```

`npm run start` 需要本机预先装好 mpv 和 Python，用于开发调试。普通用户请直接使用 Releases 里的安装包。

## 从源码打包 Building

1. **Electron / electron-builder**：`npm install` 自动安装
2. **mpv**：把 `mpv.exe` 放到 `vendor/mpv/` 目录（约 120 MB，超过 GitHub 单文件上限，未纳入仓库）
3. **win-helper.exe**：由 `win-helper.py` 打包：
   ```bash
   pyinstaller --onefile --console --name win-helper win-helper.py
   ```

```bash
npm run dist
```

## 项目结构 Project Layout

| 文件 | 作用 |
| --- | --- |
| `main.js` | Electron 主进程：窗口管理、mpv / helper 通信、对话框多语言 |
| `renderer.js` | 渲染进程：播放控制、播放列表、快捷键、界面双语 |
| `preload.js` | 主进程与渲染进程之间的 IPC 桥接 |
| `mpv-controller.js` | 通过 JSON IPC 控制 mpv |
| `win-helper.py` | 创建原生子窗口容器，让 mpv 嵌入 Electron 窗口 |
| `DISCLAIMER.txt` | 完整使用条款与免责声明，随安装包分发 |
| `index.html` / `style.css` | 界面与样式 |

## 开源许可 License

本项目自身的界面与控制逻辑代码采用 [MIT 许可](LICENSE)。This project's own code is MIT-licensed.

第三方组件各自适用其许可 Third-party components:

| 组件 Component | 许可 License | 说明 |
| --- | --- | --- |
| **mpv** | GPL v2+ | 许可证全文随安装包分发：`vendor/mpv/LICENSE-GPLv2.txt`；仓库根目录另有 [LICENSE-GPLv2.txt](LICENSE-GPLv2.txt) |
| **FFmpeg** | GPL v2+ | 随 mpv 静态链接，受 mpv 的 GPL 条款覆盖 |
| **Electron** | MIT | 许可证随安装包分发（`LICENSE.electron.txt`） |
| **Chromium** | BSD 等多种 | 许可证随安装包分发（`LICENSES.chromium.html`） |
| **electron-builder** | MIT | 仅构建时使用 |
| **PyInstaller** | GPL v2+ 带例外 | 仅构建时使用 |

### 源码提供（GPL v2 §3）

本项目使用上游 mpv 的 Windows 二进制。对应版本的完整源码与构建脚本可获取自
[mpv 官方仓库](https://github.com/mpv-player/mpv) 及 <https://mpv.io/> 的构建说明。

依据 GPL v2 第 3 条，开发者承诺：**自本二进制分发之日起三年内，任何第三方
均可通过 [Issues](https://github.com/honghu-yuanxing/sanyu-player/issues)
向开发者索取对应版本的完整源码及构建脚本**。如需自行编译替代二进制，
替换 `vendor/mpv/` 下的文件后重新打包即可。

### GPL 与本项目许可的边界

本项目自有代码（Electron 界面与控制逻辑）采用 MIT 许可。它与 mpv 之间通过
**独立进程 + JSON IPC** 通信，不链接、不包含、不修改 mpv 的代码，二者在分发
形式上构成聚合（mere aggregation）关系，因此 GPL v2 的传染性条款不延伸至
本项目自有代码。

再分发包含 mpv 的安装包时，请保留安装包内的 GPL 许可证全文。

### 专利提示 Patents

本软件内置的编解码实现涉及 H.264/AVC、H.265/HEVC、AAC 等技术标准，相关专利
由 MPEG LA、HEVC Advance、Via LA 等专利池或各自权利人管理。**本项目仅分发
开源实现，不随附任何专利许可**。商业分发者应自行评估并取得所需授权。

### 商标提示 Trademarks

本项目与 mpv、FFmpeg、Electron 等项目无隶属、赞助或背书关系。文中提及的第三方名称与商标归各自权利人所有。

## 免责声明 Disclaimer

> 完整条款随安装包分发（`DISCLAIMER.txt`）。以下为摘要，二者不一致时以 `DISCLAIMER.txt` 为准。
> Full terms ship with the installer; this is a summary. The Chinese text in `DISCLAIMER.txt` prevails.

**一、工具定位与用途限定**
本软件为通用本地视频播放工具，功能是播放使用者本机存储的视频文件。软件本身不包含、不捆绑、不提供任何影视内容，不提供内容检索、下载、上传或分享功能，界面亦不提供网络串流播放入口。软件未随包附带任何数字版权管理（DRM）解密组件（不含 libdvdcss，亦未附带 libaacs / libbdplus），对受技术措施保护的影碟或加密流媒体无法解密播放。

**二、禁止用途**
使用者不得将本软件用于下列行为，也不得为其提供便利：(1) 播放、复制、传播未经授权的影视内容；(2) 规避、破解任何技术保护措施、DRM 或付费访问机制；(3) 对任何网站、服务器或流媒体服务实施盗链、深度链接、批量抓取、自动化爬取，或绕过其访问控制、防盗链、频次限制；(4) 制作、传播法律禁止的内容；(5) 其他违反所在地法律法规的行为。上述行为均属使用者个人行为，开发者不参与、不知情、不予支持，亦不承担连带责任。

**三、使用者责任**
使用者须自行确保其使用行为符合所在国家或地区的适用法律、法规及监管要求，并保证其对其播放、复制或分发的视频文件拥有合法权利或已取得相应授权。任何借助本软件实施的违法违规行为均属使用者个人行为，由使用者自行承担全部法律责任。未成年人应在监护人指导下使用本软件。

**四、责任免除**
本软件按「现状」（AS IS）提供，不附带任何明示或暗示的保证。在适用法律允许的最大范围内，开发者对于因使用或无法使用本软件而产生的任何损失不承担任何责任。使用者应自行备份重要文件。

**五、第三方内容**
本软件不对使用者播放的任何第三方内容的合法性、准确性或完整性负责。

**六、数据隐私**
本软件在用户本机运行，不含任何联网、遥测、数据采集或自动更新检查功能。偏好与播放进度仅保存在本机。开发者不接触、不保存任何用户数据。

**七、知识产权**
本软件的名称「三羽播放器」及英文标识「SANYU PLAYER」、图标及界面设计的权利归开发者所有。源代码依 [MIT 许可](LICENSE)开放使用。使用者通过 Issues 提交的反馈与代码补丁，视为同意按 MIT 许可无偿使用与再分发。

**八、第三方组件、开源许可与专利**
第三方开源组件适用各自独立的许可协议，许可证全文随安装包分发。本软件自有代码与 mpv 之间为聚合关系，GPL 不延伸至自有代码。内置编解码涉及 H.264/HEVC/AAC 等专利，本项目不随附任何专利许可。

**九、条款效力、完整协议与法律适用**
本声明构成完整约定；条款彼此独立，部分无效不影响其余。以中华人民共和国法律为准据法，争议由中华人民共和国境内有管辖权的人民法院管辖。本声明不排除不得通过约定排除的强制性规定。以简体中文版本为准。

若使用者不同意上述条款，请停止使用本软件。

## 卸载 Uninstall

- 设置 → 应用 → 已安装的应用 → 找到「三羽播放器」→ 卸载
- 或在安装目录运行 `Uninstall 三羽播放器.exe`

卸载删除程序文件与本机偏好数据，不删除视频文件。

## 截图保存在哪里 Where are screenshots saved

点击控制栏的**相机按钮**（或按快捷键 `C`）即可截图，不会弹出保存对话框，图片直接保存到：

```
C:\Users\<你的用户名>\Pictures\三羽播放器截图
```

即「此电脑 → 图片 → 三羽播放器截图」。文件夹在安装后首次启动播放器时自动创建（不用等到第一次截图、也无需手动新建）；文件名格式为 `视频名_日期-时间.png`（例如 `演示视频_20270101-153720.png`），同一秒重复截图会自动加 `_1`、`_2` 序号，不会覆盖旧图。截图只包含画面，不含播放器控制栏。

Screenshots (camera button or `C`) are saved automatically to `%USERPROFILE%\Pictures\三羽播放器截图`, named `<video-name>_<YYYYMMDD-HHmmss>.png`. The folder is created automatically on first launch after installation; existing files are never overwritten.

## 常见问题 FAQ

**双击视频仍用别的播放器打开？**
Windows 对默认程序有哈希保护，安装程序无法静默修改。右键视频 → 打开方式 → 选择其他应用 → 三羽播放器 → 勾选「始终使用此应用」。

**How do I set SANYU PLAYER as the default player?**
Right-click a video → Open with → Choose another app → **SANYU PLAYER** → check "Always".

**首次运行提示「Windows 已保护你的电脑」？**
程序未签名，属正常现象。点「更多信息」→「仍要运行」，只需一次。

**播放黑屏但有声音？**
多为显卡驱动问题，请更新显卡驱动后重试。

**会收集我的使用数据吗？**
不会。软件无联网、无遥测、无自动更新检查。

**Does it collect any data?**
No. The app has zero network access — no telemetry, no auto-update checks.

**支持 macOS / Linux 吗？**
不支持，仅提供 Windows x64。

## 贡献 Contributing

欢迎提交 Issue 或 PR。提交内容视为同意按 MIT 许可授权使用与再分发。

## 已知事项 Known Issues

- 未签名，首次运行触发 SmartScreen 提示（见上文）
- 部分格式默认程序有哈希保护，需手动设置一次
- 仅 Windows x64
