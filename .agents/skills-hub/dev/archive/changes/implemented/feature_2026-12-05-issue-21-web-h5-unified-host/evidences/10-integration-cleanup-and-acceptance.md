# 公开宿主与整合验收

Linux 开发构建在同一 Engine 上实跑了公开 Host、桌面本机控制、两份 MCP 注册清单、浏览器重新登录和独立入口，4/4 通过。后续构建还验证了窄屏导航和终端控制。[公开宿主旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/public-host-schema.log) · [深链与 H5](09-deep-links-and-h5.md)

Linux amd64 开发服务包经 Compose、systemd、Nginx，分别验证首次启动、正常停止后同库重启，以及 HTTPS/WSS 与一次性下载。实包摘要与首次两个容器错误保存在部署记录。[部署证据](06-server-credentials-and-linux-release.md) · [启动与重启](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/deploy-numeric.log) · [反代](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/nginx-numeric.log)

Android Chrome 与 iPhone Safari 真机按 G05 豁免。本票的开发证据来自 Linux Electron、独立 Chromium 及其触摸仿真。正式补丁须在同一版本另行核对发行包、门禁和独立审查。
