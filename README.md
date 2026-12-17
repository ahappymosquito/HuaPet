<div align="center">

# HuaPet

**给两地上班、都在用 Codex 的两个人，一对会互相串门的桌宠。**

[下载 Windows 安装包](https://github.com/ahappymosquito/HuaPet/releases/download/v0.5.2/HuaPet-Setup-x64-0.5.2.exe)　·　[下载 Linux 桌面包](https://github.com/ahappymosquito/HuaPet/releases/download/v0.5.2/HuaPet-linux-x64-0.5.2.tar.gz)　·　[查看最新正式版](https://github.com/ahappymosquito/HuaPet/releases/latest)　·　[接入 Codex](docs/codex-hooks.md)　·　[自建中转](docs/self-host.md)

<img src="docs/huapet.gif" width="660" alt="噜噜的三套装扮和待机表情，从左到右为经典橙裤、草莓裤、西瓜裤">

</div>

你在等 Codex 跑完测试，伙伴还在开会。把状态改成「等 Codex 跑完」，给对方留一句「忙完一起吃饭」。Codex 需要你回答问题时，噜噜会在你自己的桌面挥爪。点一下任务气泡，就能回到当前对话。

**一个人也能用。** 桌宠、换装和 Codex 提醒都在本机运行。想发私信、一起散步或串门时，两个人再连接同一台中转。

## 选一个下载就好

| 你要做什么 | 下载 | 怎么用 |
| --- | --- | --- |
| 第一次安装，Windows x64 | [HuaPet 安装包](https://github.com/ahappymosquito/HuaPet/releases/download/v0.5.2/HuaPet-Setup-x64-0.5.2.exe) | 两台电脑各装一次。桌面快捷方式名为 HuaPet |
| Linux x64 桌面 | [Linux 桌面包](https://github.com/ahappymosquito/HuaPet/releases/download/v0.5.2/HuaPet-linux-x64-0.5.2.tar.gz) | 完整解压，运行 `HuaPet/HuaPet`。文件名带 Relay 的是中转服务 |
| Windows 免安装使用 | [便携 ZIP](https://github.com/ahappymosquito/HuaPet/releases/download/v0.5.2/HuaPet-win32-x64-0.5.2.zip) | 解压到固定的可写目录，运行 `HuaPet.exe` |
| Windows 从 0.5.0、0.4.0 或 0.3.20 升级 | [签名更新包](https://github.com/ahappymosquito/HuaPet/releases/latest/download/HuaPet-Pajamas.hpu) | 保留原文件名，按下方步骤导入 |
| 给两个人部署中转 | [管理员指南](docs/self-host.md) | 只需一台服务器。已拿到密钥的用户跳过这一步 |

小版本可能只提供应用更新包。首次安装请用表中的完整包，再到「设置 → 软件更新」检查最新版。已安装 0.5.1 及以上版本可直接点小窝左下角的下载图标。

桌宠自带运行环境，无需另装 Node.js。Windows 安装程序未做 Authenticode 签名。可用 [SHA256SUMS](https://github.com/ahappymosquito/HuaPet/releases/download/v0.5.2/SHA256SUMS) 核对表中的完整安装包。应用更新包使用对应发布页的 SHA256SUMS。旧公开版 0.3.0 请使用完整安装包，首次切换资料目录时可能需要重发设备密钥。

### 在 Linux 上启动

面向 x86-64、glibc 桌面环境，使用 X11 或 XWayland。在下载目录执行以下命令。

```bash
tar -xzf HuaPet-linux-x64-0.5.2.tar.gz
./HuaPet/HuaPet
```

请使用普通用户运行。精简系统需要 GTK、NSS、ALSA、X11 等桌面运行库。配对需要可用的系统密钥存储。若系统限制 Chromium 沙箱，请按发行版说明配置用户命名空间。Windows 的开机自启和全屏检测不适用于 Linux。Linux 0.5.0 首次升级需退出 HuaPet，解压新版到独立目录，个人资料保留在用户配置目录。

### 在小窝一键更新

从 0.5.1 起，Windows 和 Linux 桌面版默认在启动时及每 6 小时检查一次 [GitHub 最新正式版](https://github.com/ahappymosquito/HuaPet/releases/latest)。平时只检查版本。发现适合本机的新版时，左下角配对状态旁会出现下载图标。**点一下就会下载、验签并自动重启 HuaPet**，请先完成正在编辑的内容。下载期间图标显示百分比。检查和下载不需要 GitHub 账号。

在 **设置 → 软件更新** 可以随时检查或关闭自动检查。使用离线目录或自建 HTTPS 地址时，展开「高级选项」，选择对应平台的签名包来源，再点「检查自定义源」。下载或校验失败时保留当前版本，可以重试。桌面更新不会修改中转服务。

### Windows 0.5.0 及更早版本首次升级

1. 下载 [HuaPet-Pajamas.hpu](https://github.com/ahappymosquito/HuaPet/releases/latest/download/HuaPet-Pajamas.hpu)，放在单独的文件夹里。旧客户端需要先手动升级一次到支持一键更新的版本。
2. 打开 **设置 → 软件更新 → 选择更新目录**，选中该文件夹。较早版本的设置页叫「偏好」。
3. 点 **立即检查更新**，验签通过后点 **重启并启用**。两台电脑各操作一次。0.3.20、0.4.0 和 0.5.0 的连接和信件会保留。

## 关心另一座城市的天气

在 **设置 → 天气关心** 填写对方所在的城市，点「使用此城市」。想看自己这边的天气，可以留空后选择「使用网络定位」。默认关闭。

当气温或体感温度不超过 10°C 时，噜噜会在本机时间 8 点到 22 点之间提醒添衣，每 24 小时最多一次。配对后，小窝和信箱会出现一句暖心短句。你可以点一下发送，也可以跳过。**没有点击发送，消息就不会发出去。**

网络定位由 ipwho.is 根据公网 IP 估算城市。指定城市会跳过 IP 定位。城市搜索和天气数据由 [Open-Meteo](https://open-meteo.com/) 提供，查询坐标只保留一位小数。中转和对方收不到你的天气设置和定位信息。

## 点哪里，会发生什么

| 操作 | 结果 |
| --- | --- |
| 点清醒的噜噜 | 打开 HuaPet 小窝，睡着时先叫醒 |
| 点 Codex 状态气泡或任务数字 | 唤起 Codex，保留当前对话。Linux 需要系统已关联 `codex://` |
| 点红爪印或私信气泡 | 打开信箱，定位未读消息 |
| 右键 → 给对方发消息 | 直接进入输入框。短句和表情点一下就发 |
| 右键 → 请对方同步桌宠位置 | 另一端收到邀请。点邀请气泡选择同意或拒绝 |
| 拖动或轻甩 | 移动桌宠。靠近屏幕边缘会停下或回弹 |

在左上角改昵称和工作状态。在**装扮**的舞台上点选噜噜或噜妹，再点下方服装，选择即时保存在本机。噜噜有三款裤子，噜妹的草莓裙有粉、白、红三种配色。点**宠物名字**选择推荐名或直接输入。点舞台右上角的**换背景**使用本机图片，点旁边的还原图标可恢复默认舞台。**导入与动作**里可以导入宠物、替换动作和调整脚底位置。**设置 → 个性化配置**里可以调整尺寸、关闭开机自启、开启勿扰或减少动态效果。桌宠不见时，在托盘菜单点「找回桌宠」。如果正在串门，先点「召回桌宠」。

## 让噜噜提醒我处理 Codex

1. 在 **配对 → Codex 联动** 点 **一键接入 Codex**，核对写入位置。首次演示可跳过。
2. 打开 Codex 的 Hooks 设置或在 CLI 输入 `/hooks`，逐项核对并批准 HuaPet 规则。[查看批准步骤](docs/codex-hooks.md)
3. 保持 HuaPet 运行，在目标项目发一条新任务，查看「最近收到事件」是否更新。两个人分别在自己的电脑上设置。

使用「帮我审批」时，保持 **配对 → Codex 联动 → 手动审批提醒** 关闭。未注明审核人的请求默认静默。如果平时由你自己审批，可开启这个选项。明确标注自动审核的事件始终静默，提问仍会显示「等你回复」。收到中断事件后，提示约 5 秒自动收起。HuaPet 不会替你批准请求。中转收不到你的 Codex 提示词、代码或任务状态。

## 把两只桌宠连起来

**管理员**在中转后台新建配对，生成 A、B 两把密钥。把同一个中转地址和不同的密钥分别私发给双方。每把密钥 24 小时内可用一次，绑定后无需每天重填。管理员密码只由部署者保管。

**两个人**分别打开 **配对 → 双人配对**，确认中转地址、粘贴自己的密钥，点 **连接设备**。左下角并排显示自己和伙伴，默认称呼为「我」和「伙伴」，设置昵称后显示昵称。双方都连上后，两个头像和中间的爱心一起亮起，信箱也会显示「双方在线」。未配对或任一方离线时，两边一起变灰。点击双人状态可以打开配对页。

右键选「摸摸头」或拖动后松开，对方会看到几秒钟的提示。提示不写入信箱，自动散步不会触发。拖动提醒只传动作，不含坐标。要使用拖动提醒，请把两端和自建中转都更新到 0.5.2。

- **留一句话。** 每条最多 60 个字符，回车发送。收到私信时先挥手，再提示。桌面默认隐藏正文，开启「桌面显示私信内容」可预览前 12 个字符。
- **一起散步。** 双方在线后自动同步日常动作。位置同步默认关闭，对方在 30 秒内同意后，按各自屏幕的可移动区域换算落点。任一方可以停止，断线后要重新邀请。
- **串个门。** 在双人配对中设置接待方式，再到「互动」发出邀请。也可以先试 12 秒的本机演示，不会打扰对方。

> **上班时的隐私**　工作状态由你手动选择。私信、心意和回礼会在本机和中转持续保存，没有定时清理。中转管理员能通过数据库和备份读取正文，私信没有端到端加密。请只连接信任的中转。移除本机连接会清理本机同步记录，不会删除对方的副本。

## 测试反馈与开发

遇到问题时，打开 **设置 → 问题反馈**，填写复现步骤并复制反馈。检查内容后再[提交 Issue](https://github.com/ahappymosquito/HuaPet/issues)。请勿公开密钥、私信、工作内容或数据库。

| 文档 | 内容 |
| --- | --- |
| [部署与维护](docs/self-host.md) | Linux / Windows 中转、HTTPS、发放密钥、备份和升级 |
| [开发与打包](docs/development.md) | 源码启动、自动化测试、签名更新、离屏预览 |
| [自定义宠物](docs/pet-authoring.md) | 透明 PNG、WebP、Codex 图集与 `.petpack` |
| [角色与动作](docs/lulu-guide.md) | 装扮、表情和逐帧动画 |
| [双机测试](docs/vm-check.md) | 两台设备的连接、收信与串门验证 |

设计参考 [LuluPet](https://github.com/smile627/LuluPet)、[dsh-pet 的窗口管理](https://github.com/PC2005-cloud/dsh-pet) 和 [LuluConnect](https://github.com/richardzhuang0412/LuluConnect)。HuaPet 是独立项目。
