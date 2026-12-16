# 一键部署与后台管理

普通用户只需要下载 [Windows 桌宠](https://github.com/ahappymosquito/HuaPet/releases/latest)。每个站点由部署者运行一次中转。脚本从 GitHub 下载固定版本的编译包并校验 SHA-256，自带 Node 24 和依赖。运行远程脚本前可先下载并审阅，核对同一 Release 的 SHA256SUMS。不要直接运行仓库 deploy 目录中尚未填入版本和摘要的模板。

## Linux 服务器

适合全新 Debian 12 或 Ubuntu 24.04 x64 主机，需要 systemd、curl、tar 和 glibc。需要公网双端连接时，先把自己的域名解析到服务器，放行 80 和 443 端口。将下方示例域名替换为实际域名。脚本通过 apt 安装 Caddy，自动配置 HTTPS 和 WSS，要求没有已有 Web 服务或代理配置。

```bash
curl -fsSL https://github.com/ahappymosquito/HuaPet/releases/latest/download/install.sh | sudo env HUAPET_DOMAIN=pet.example.com bash
```

已有反向代理或只在本机测试时，用下面的命令。默认监听 127.0.0.1:17861，注册 huapet.service 和每日备份计时器，由独立 huapet 用户运行。远程服务器可以通过 SSH 转发本机访问，或自行将独立 HTTPS 域名反代到该端口，保留 WebSocket Upgrade 和重写客户端地址头。Nginx 例子见 [huapet.conf](../deploy/huapet.conf)，需替换域名和证书路径。

```bash
curl -fsSL https://github.com/ahappymosquito/HuaPet/releases/latest/download/install.sh | sudo bash
```

## Windows 主机

在 Windows x64 的 PowerShell 运行一次。安装到当前用户的 `%LOCALAPPDATA%\HuaPetRelay`，启动本机服务并创建当前用户登录启动快捷方式。注销后服务停止。主机需持续运行。要供另一台电脑连接，请为本机服务配置外部 HTTPS/WSS 反向代理，桌宠仅接受 HTTPS 或本机 127.0.0.1 的 HTTP 地址。

```powershell
irm https://github.com/ahappymosquito/HuaPet/releases/latest/download/install.ps1 | iex
```

## 管理员与情侣账户

1. **站点管理员**就是安装中转并持有服务器权限的人。浏览器打开终端提示的 HTTPS 地址或 [本机后台](http://127.0.0.1:17861/)，用终端显示的初始化码创建管理员账户。初始化码 30 分钟有效，一次使用，不能覆盖已创建的管理员。密码长度 12–128 位。请妥善保存，当前无邮件找回。
2. 默认只接受邀请，最多 20 对。管理员可生成一枚 24 小时有效的单次邀请码，或者开放自行注册并指定上限（1–1000 对）。关闭公开注册后已有邀请仍有效。自己使用也先创建邀请，再退出管理员账户，注册一个情侣账户。管理员不占情侣名额。
3. **每对情侣一个账户**，注册一次。两人分别在 A、B 位置点击申请密钥，在桌宠「配对」页输入同一服务器地址和各自的密钥。无需再手动配对。密钥不会在后台长期展示，15 分钟内兑换一次，连接凭据保存在桌面主进程的系统保护存储中。
4. 后台显示近 7 天的心意、发送方向、自动标记、回礼和时间。按发送时间计算保留期。双方共享同一账户权限，可查看双方记录和管理两个设备位置。网页管理员仅管理注册、账户启停，不提供读取其他情侣明细的入口。服务器和快照仍含明文互动记录，需限制运维权限。
5. 换机时只重发对应位置的密钥，兑换后旧机失效。撤销会立即作废该位置设备凭据和待用密钥。停用整个账户会注销该账户网页会话和双方设备，保留记录至正常到期，恢复后重新申领密钥。网页刷新后需重新登录，登录有效期最长 8 小时。
6. 已有旧版配对继续可用。旧配对没有自动绑定新账户。若选择切换，在两台桌宠移除旧连接后再接入新账户。移除会清理本机同步记录和待发信件。无关账户不能通过注册获得旧记录。

初始化码过期且未建管理员时，在服务器本机执行以下对应命令。请勿把输出发到聊天、工单或日志。

```bash
sudo sh /opt/huapet/current/deploy/setup.sh
```

```powershell
$env:HUAPET_DATA = "$env:LOCALAPPDATA\HuaPetRelay\data"
& "$env:LOCALAPPDATA\HuaPetRelay\0.3.0\node.exe" "$env:LOCALAPPDATA\HuaPetRelay\0.3.0\dist\relay\setup.cjs"
```

## 备份与升级

- 两个安装脚本遇到已有安装会停止，避免重装覆盖。Linux 的数据在 `/var/lib/huapet`，应用在 `/opt/huapet/current`。快照任务每日 UTC 19:15 运行，保留约三天。执行 `sudo systemctl start huapet-backup.service` 手动快照，核实任务成功并将数据库和素材配套存到受限的异地位置。
- Linux 升级时下载匹配版本的中转包，核对 SHA256SUMS，解压至新的版本目录并设置 node 可执行位。备份成功后切换 current 软链接，重启 huapet，检查健康接口和后台。保留旧版本。回滚前确认数据库兼容性，恢复演练使用独立目录。
- Windows 升级前退出服务并单独备份整个 data 文件夹。解压新版至同级新版本目录，更新登录启动快捷方式中的版本目录后重启。移除登录启动项可以关闭自动启动。Windows 版不自带定时备份。
- 诊断时查看 `/healthz`、`/readyz` 和 `/portal/status`。在启用公开注册前，按实际机器资源设置名额并保持备份。共享服务器仍须负责证书续期。请勿直接暴露明文中转端口。
