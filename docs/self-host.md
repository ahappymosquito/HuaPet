# 自建花伴中转，从安装到第一封回信

**管理员部署一个中转并生成两把连接密钥，双方各用一把，无需注册。** 两个人的电脑各安装一次桌宠，共用同一个中转。已经有可用站点的用户可以直接跳到[部署后操作](#部署后操作)。

## 0.3.19 管理员直发密钥

升级前停服并备份完整数据目录。应用启动时自动更新账户表，保留原管理员和原配对。反代需要转发整个站点，包括 `POST /portal/pairs` 与 `POST /portal/device`。新版本产生临时管理员后，旧程序无法识别其期限，回退时须配套还原升级前快照。

已初始化的站点可以在受信任的服务器终端用相同的数据目录和服务身份运行 `node dist/relay/setup.cjs --test-admin`。它会输出一位独立测试管理员的随机账号、密码及到期时间。仅在确需测试时使用，勿把输出写入公共日志。此账号可管理全站，7 天后自动失效，已建立的网页会话也会失效。测试账户到期不会停用它创建的配对。

## 0.3.18 昵称、状态和短消息

先备份中转数据库与素材，更新并重启中转，最后更新两台桌宠。反向代理需允许 `POST /v1/profile`。消息仍使用 `POST /v1/visits`、`GET /v1/sync` 和原来的 WebSocket 通知。重启后会自动建立 `profiles` 和 `notes` 两张表。已有设备连接沿用原配置。旧版中转仍支持原有心意，升级后点「同步」即可启用短消息。

如果已在使用本项目的兼容 Node.js 24 中转环境，可以停服后备份并替换应用目录中的 `dist/relay`，保留原有数据目录、服务设置及兼容依赖，再启动服务。先检查 `/readyz`，再用两台已配对的新版客户端互发一条消息。旧客户端可能只识别为「打招呼」。

昵称和手选状态仅按配对同步，Codex 状态不上传。短消息按发送方所选期限从中转接收时起计算，过期后停止下发，由每小时清理任务回收。离线待发消息到期后不再投递。网页互动记录排除短消息。中转数据库及其备份可能含消息正文和昵称，请限制访问并设置备份周期。

## 0.3.9 串门升级

先对数据库与素材做配套快照。更新并重启中转，再更新两端桌宠。首次启动会建立 `hospitality`、`outings` 与配对索引。沿用设备认证、`GET /v1/sync` 和 `/v1/stream`，反向代理还需允许 `POST /v1/outings`。联动 Codex 仅需更新桌面端。

接待默认关闭。好友邀请、确认接待各限 30 秒，过期无需中转推送即可恢复本机显示。服务端保留约 7 天的串门与送花记录，互动页只统计本次配对最近 7 天带回的花。串门未加入普通信件或网页心意历史。旧中转没有 `outing` 字段时，桌宠保留原有信件功能。回退前先停止串门、同步送客并备份。如需还原升级前快照，请注意升级后新增的记录会丢失。

## 部署入口

| 你要做什么 | 从这里开始 |
| --- | --- |
| 现有站点再加入一对情侣 | [管理员发密钥](#2-管理员发密钥) |
| 第一次用自己的服务器 | [选择部署方式](#选择部署方式) |
| 在两台虚拟机上测试 | [双机验收](#双机验收) |
| 换机、丢失密钥、停止互动 | [日常管理](#日常管理) |
| 登录或收信遇到问题 | [故障排查](#故障排查) |

## 选择部署方式

| 环境 | 安装位置 | 两台桌宠应填写的地址 |
| --- | --- | --- |
| 有域名的全新 Linux 服务器 | 在服务器部署一次，自动配置 Caddy | 同一个 `https://pet.example.com` |
| 有现成的 Nginx 或其他代理 | 将中转安装在代理所在主机，代理转发到本机 | 同一个 HTTPS 域名 |
| Windows 本机试用 | 安装在保持登录的 Windows 主机 | 本机可用 `http://127.0.0.1:17861`，第二台设备需要 HTTPS 或独立 SSH 隧道 |
| 已部署的花伴站点 | 只安装桌宠 | 站点提供的完整地址，如 `https://pet.tingle272.xyz` |

把文中的示例域名替换为自己的域名。**每台电脑的 127.0.0.1 都指向它自己。** 两台机器各自部署一份中转，会得到两套互不相通的账户。桌宠仅接受 HTTPS 根地址或 HTTP 的 127.0.0.1 地址，不接受明文局域网 IP、子目录或附带参数的链接。

### Linux 新机，自动 HTTPS

适用 Debian 12 或 Ubuntu 24.04 x64，需 systemd、glibc、curl、tar、ss 和 apt。先将域名解析到服务器，确认 80、443 端口能从公网到达且无人占用。已有 Nginx、Caddy 配置时改用下一节。证书签发条件见 [Caddy 自动 HTTPS 文档](https://caddyserver.com/docs/automatic-https)。

```bash
curl -fsSL https://github.com/ahappymosquito/HuaPet/releases/latest/download/install.sh | sudo env HUAPET_DOMAIN=pet.example.com bash
```

脚本会创建独立的 huapet 用户、应用目录、数据目录、中转与备份服务，并通过 apt 安装 Caddy。看到管理员初始化码先私下保存，再等 HTTPS 就绪。若签发证书失败，先检查已有服务，不要重复安装。

### Linux 已有反代，或仅本机使用

```bash
curl -fsSL https://github.com/ahappymosquito/HuaPet/releases/latest/download/install.sh | sudo bash
```

服务监听 `127.0.0.1:17861`。已有代理时用独立域名将整个站点反代至该端口，保留 Host、WebSocket Upgrade，将 X-Forwarded-For 设为实际客户端地址。参考 [Nginx 示例](../deploy/huapet.conf)，替换域名、证书和校验路径后再测试配置。后端端口保持本机可见。

### Windows 当前用户安装

打开 PowerShell，在部署中转的 Windows x64 电脑执行一次。

```powershell
irm https://github.com/ahappymosquito/HuaPet/releases/latest/download/install.ps1 | iex
```

看到 `Local console` 后，在同一台机器打开 [本机后台](http://127.0.0.1:17861/)。程序安装到 `%LOCALAPPDATA%\HuaPetRelay`，通过当前用户启动目录中的 `HuaPet Relay.lnk` 随登录启动。关闭原安装终端不影响中转，注销当前用户后中转停止。长期无人值守建议用 Linux 系统服务。

以上命令执行来自 GitHub 的安装脚本。可先在 [Releases](https://github.com/ahappymosquito/HuaPet/releases/latest) 下载、阅读脚本并对照同一版本的 SHA256SUMS。脚本还会核对归档摘要。运行时和依赖已打包。仓库 deploy 目录下的 install 文件是模板，必须使用发布页的成品脚本。

## 部署后操作

### 1. 确认中转可用

在准备使用桌宠的两台设备上，依次用浏览器打开下列路径。把地址加在同一个中转根地址之后。

| 路径 | 预期结果 | 说明 |
| --- | --- | --- |
| `/healthz` | `{"ok":true}` | 服务正在运行 |
| `/readyz` | `{"ok":true}` | 数据库可查询、素材目录可写 |
| `/portal/status` | 首次为 `{"configured":false,"open":false}` | configured 表示已创建管理员，open 表示当前能否免邀请注册。满额时也为 false |
| `/` | 创建管理员或登录页 | 如果看到登录页，无需重新初始化 |

首次打开首页时，站点部署者设置管理员账号和密码，填入安装终端里的 **Admin setup code**，选择「创建管理员」。账户名用 3–32 位英文字母、数字、短横线或下划线，登录时不区分大小写。密码 12–128 位，请妥善保管，当前不支持邮件找回。每次刷新网页需重新登录，会话最长 8 小时。

只有未创建管理员时才可重新签发初始化码。重新签发会使旧码失效，不能重置已有管理员密码。以下命令只在自己的服务器终端执行，输出请勿分享。

Linux 主机执行

```bash
sudo sh /opt/huapet/current/deploy/setup.sh
```

Windows 在安装中转的同一个用户下执行。下文以已发布的 0.3.0 为例，使用其他版本时替换目录名。

```powershell
$root = Join-Path $env:LOCALAPPDATA 'HuaPetRelay'
$dir = Join-Path $root '0.3.0'
$env:HUAPET_DATA = Join-Path $root 'data'
& "$dir\node.exe" "$dir\dist\relay\setup.cjs"
```

### 2. 管理员发密钥

1. 登录中转首页，在「新建配对」输入配对代号，例如 `lulu-01`。使用 3–32 位英文字母、数字、下划线或短横线。
2. 点「生成 A、B 两把密钥」。密钥只显示一次。把中转地址和 A 端密钥私发给第一人，把同一地址和 B 端密钥私发给第二人。不要发管理员密码。
3. 每把密钥在 24 小时内限用一次。设备兑换后会保存独立连接凭据，日常使用无需反复输入。超时或遗失可在配对列表为对应端点「重发」。设备遗失请先「撤销」，让它立即下线。

默认关闭公开注册，最多 20 对。可在「高级设置」调整上限或兼容旧版邀请注册。原情侣账户仍可自行登录并签发 15 分钟有效的换机密钥，管理员无法替这些账户重发密钥。

### 3. 连接两台桌宠

1. 两人各安装 **HuaPet-Setup-x64** 或解压 **HuaPet-win32-x64** 便携包。名称中有 **Relay** 的文件只供服务器使用。
2. 在「配对 → 双人配对」核对 HTTPS 中转根地址，分别粘贴各自的密钥，点「连接设备」。连接后自动配对。
3. 管理员点「刷新状态」，确认 A、B 端均已绑定。已绑定表示密钥已兑换，不代表设备此刻在线。

### 4. 送出第一封信

- A 端打开「互动 → 送花花 → 寄出去」。看见「已寄出」表示中转已接受。预览和模拟来信只在本地播放。
- B 端去「信箱」打开来信，点「摸摸头」。A 端应收到回礼。
- 再由 B 端寄一次，检查反向链路。已配对时单击桌宠即可发送短消息。
- 想让 A 定时给 B 送信，先在 B 端「配对 → 我的门牌」选择 6、12 或 24 小时并更新，再由 A 端在「互动」里开启自动互动。取双方间隔中较长的一个，首封需等满间隔。反方向需要单独设置。回礼始终手动。

## 双机验收

两台 VMware 虚拟机可以共用一个已部署的 HTTPS 站点。先在每台虚拟机检查上面的三个接口，再按步骤 2–4 分别绑定 A、B。不要复制已绑定的桌宠数据目录。若要验证自建站点，确保两台填写的是自建地址。

没有域名但两台设备都已获准通过 SSH 登录同一台中转服务器时，可在**每台客户端各自**建立本地转发，保持两个 SSH 窗口打开。将 user 和 server 换成实际登录用户和主机。两台桌宠都填 `http://127.0.0.1:17861`。如果其中一台本来就是中转主机，它直接用本机地址即可。参见 [OpenSSH 本地转发](https://man.openbsd.org/ssh.1#L)。

```bash
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:17861:127.0.0.1:17861 user@server
```

再验证一次离线补收。B 从托盘退出，A 寄出一封信。两分钟后重新启动 B，信箱应能找到这封信，过期动画无需补播。记录按发送时间保留 7 天。

### 不占用现有账户的自检

本仓库提供 [verify-relay.cjs](../deploy/verify-relay.cjs)。已发布的 0.3.0 包需另取此文件，放在当前目录。无参数时只读检查本机三个接口，也可以传入 HTTPS 根地址。加 `--rehearse` 和应用目录会在临时数据目录启动独立中转，验证注册、两端连接、双向 WebSocket、心意与回礼、后台记录和快照完整性，结束后清理临时数据。演练不接入现有站点，不能代替跨机器或公网验收。

```bash
/opt/huapet/current/node ./verify-relay.cjs
/opt/huapet/current/node ./verify-relay.cjs --rehearse /opt/huapet/current
```

```powershell
$dir = Join-Path $env:LOCALAPPDATA 'HuaPetRelay\0.3.0'
& "$dir\node.exe" .\verify-relay.cjs
& "$dir\node.exe" .\verify-relay.cjs --rehearse $dir
```

## 日常管理

| 操作 | 结果 |
| --- | --- |
| 申请换机密钥 | 对应位置先前未使用的密钥立即作废。新设备兑换后旧设备失效，另一端不受影响 |
| 丢失设备，点击「撤销」 | 立即作废该位置凭据与待用密钥，后台信件保留至到期 |
| 桌宠「移除本机连接」 | 清除本机连接、待发及同步信件，保留宠物、偏好和模拟信件。服务端仍需单独撤销 |
| 关闭自行注册 | 已发出且未过期的邀请码仍可注册，已有账户照常使用 |
| 管理员停用账户 | 注销网页会话和双方设备，仍占名额。恢复后需重新申请两把连接密钥 |
| 修改密码 | 注销该账户的网页会话。需要断开设备时再单独撤销 |

直发配对由管理员管理两端，旧版情侣账户仍由两人共享管理权限。管理网页不提供其他情侣的互动明细。服务器和备份含可读取的互动记录，应限制运维权限。升级前已有的旧配对仍可使用，旧信件不会自动迁移到新账户。切换前处理完待发内容，再移除旧连接并绑定新密钥。

## 备份与升级

Linux 的应用目录为 `/opt/huapet/current`，数据为 `/var/lib/huapet`。默认每天 UTC 19:15 备份，保留约三天。升级前手动执行，确认 Result 为 success，并将完整快照复制到受限的异地存储。

```bash
sudo systemctl start huapet-backup.service
sudo systemctl show huapet-backup.service -p Result
sudo systemctl is-active huapet.service huapet-backup.timer
sudo ls -lt /var/lib/huapet/backups
```

Windows 默认没有定时备份。使用相同用户和正确的应用版本目录，可在线执行以下快照命令。

```powershell
$root = Join-Path $env:LOCALAPPDATA 'HuaPetRelay'
$dir = Join-Path $root '0.3.0'
$env:HUAPET_DATA = Join-Path $root 'data'
& "$dir\node.exe" "$dir\dist\relay\backup.cjs"
if ($LASTEXITCODE) { throw '备份失败' }
Get-ChildItem "$env:HUAPET_DATA\backups" -Directory | Sort-Object Name -Descending | Select-Object -First 3
```

两个平台都要成组保存同一快照中的 relay.sqlite 和 assets。不要使用 .partial 目录。验证恢复时复制到新的空目录，在隔离环境用匹配版本启动并检查就绪接口。不要直接覆盖运行中的数据。

安装脚本遇到已有安装会停止。升级时下载新版本 Relay 包并核对 SHA256SUMS。Linux 解压到新版本目录，设置 node 可执行位，备份成功后再切换 current，重启 huapet。Windows 先移除启动项并注销对应用户，重新登录后把新版解压到独立版本目录，更新启动快捷方式的工作目录及参数中的版本号后重新启动。保留旧程序和快照，核对三个接口、原账户登录、设备与回礼。回滚前先确认数据库兼容性。

## 故障排查

| 现象 | 推荐检查顺序 |
| --- | --- |
| 两台都能登录却无法配对 | 核对中转地址和配对代号，确认两台分别使用 A、B 密钥。两台各装中转时，改为共用一个站点 |
| 本机正常，另一台打不开 | 确认是否误用了 127.0.0.1。检查 HTTPS 域名、证书及反代，或使用双机 SSH 转发 |
| 注册页只显示登录 | 已初始化管理员。使用「使用邀请码注册」，或请管理员核对注册开关与剩余名额 |
| 连接密钥无效 | 检查是否过期、已兑换或已重发。管理员直发有效期 24 小时，旧版情侣账户签发 15 分钟。管理员初始化码、情侣邀请码不能填到桌宠 |
| 显示已绑定但没有动画 | 先看信箱。已有信件时检查「设置 → 个性化配置」中的来信选项、减少动态、勿扰、睡眠、全屏及两分钟播放窗口 |
| 刷新后才能看到来信 | 检查反向代理对 `/v1/stream` 的 WebSocket 升级、长连接和超时配置 |
| Linux 初始化正常但 HTTPS 不通 | 先核对本机 readyz，再查域名 A/AAAA、端口、证书和 `sudo journalctl -u caddy -n 50`。不要覆盖已有站点 |
| Windows 登录后未启动 | 确认运行安装脚本的用户已登录，启动目录有 HuaPet Relay.lnk，且其目标版本目录存在。切勿结束其他应用的 Node 进程 |
| 现场需要支持 | 只提供操作系统、版本、出错步骤和脱敏的状态码。不要粘贴密码、初始化码、设备密钥、数据库或快照 |
