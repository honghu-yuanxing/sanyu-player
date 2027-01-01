# 三羽播放器 | SANYU PLAYER

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Windows%20x64-lightgrey)
![Version](https://img.shields.io/badge/version-1.0.16-green)

基于 Electron + mpv 的本地视频播放器。不联网、无广告、不内置任何影视内容。

| 主界面 | 播放中 |
| --- | --- |
| ![主界面](docs/screenshot-main.png) | ![播放中](docs/screenshot-playing.png) |

## 下载与安装

到 [Releases](../../releases) 下载 `SanyuPlayer-Setup-x.x.x.exe`，双击安装，可自选安装目录；无需管理员权限、无需预装 Python。需 Windows 10 / 11（64 位）。首次运行若弹出 SmartScreen，点「更多信息」→「仍要运行」。

## 使用

- 拖入视频文件，或双击已关联的 18 种格式视频即可播放
- 空格播放/暂停，`←`/`→` 快退/快进 5 秒，`↑`/`↓` 调音量，`F` 全屏，`C` 截图（自动存到 `图片\三羽播放器截图`）
- 标题栏语言按钮可切换 15 种界面语言，默认跟随系统

## 许可

本项目代码采用 [MIT 许可](LICENSE)。随包分发的 mpv 采用 GPL v2+，许可证全文见安装包内的 `LICENSE-GPLv2.txt`，其源码见 [mpv 官方仓库](https://github.com/mpv-player/mpv)。使用条款见安装包内的 `DISCLAIMER.txt`。
