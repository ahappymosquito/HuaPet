<div align="center">

# HuaPet

**给两地上班、都在用 Codex 的两个人，一对会互相串门的桌宠。**

[下载 Windows 安装包](https://github.com/ahappymosquito/HuaPet/releases/download/v0.4.0/HuaPet-Setup-x64-0.4.0.exe)　·　[查看 v0.4.0 测试版](https://github.com/ahappymosquito/HuaPet/releases/tag/v0.4.0)　·　[接入 Codex](docs/codex-hooks.md)　·　[自建中转](docs/self-host.md)

<img src="docs/huapet.gif" width="660" alt="噜噜的三套装扮和待机表情，从左到右为经典橙裤、草莓裤、西瓜裤">

</div>

你在等 Codex 跑完测试，另一半还在开会。把状态改成「等 Codex 跑完」，给对方留一句「忙完一起吃饭」。轮到你确认审批时，噜噜会在你自己的桌面挥爪。点一下任务气泡，就能回到当前对话。

**一个人也能用。** 桌宠、换装和 Codex 提醒都在本机运行。想发私信、一起散步或串门时，两个人再连接同一台中转。

## 选一个下载就好

| 你要做什么 | 下载 | 怎么用 |
| --- | --- | --- |
| 第一次安装，Windows x64 | [HuaPet 安装包](https://github.com/ahappymosquito/HuaPet/releases/download/v0.4.0/HuaPet-Setup-x64-0.4.0.exe) | 两台电脑各装一次。桌面快捷方式名为 HuaPet |
| 免安装使用 | [便携 ZIP](https://github.com/ahappymosquito/HuaPet/releases/download/v0.4.0/HuaPet-win32-x64-0.4.0.zip) | 解压到固定的可写目录，运行 `HuaPet.exe` |
| 从 0.3.20 等兼容版升级 | [签名更新包](https://github.com/ahappymosquito/HuaPet/releases/download/v0.4.0/HuaPet-Pajamas.hpu) | 保留原文件名，按下方步骤导入 |
| 给两个人部署中转 | [管理员指南](docs/self-host.md) | 只需一台服务器。已拿到密钥的用户跳过这一步 |

桌宠自带运行环境，无需另装 Node.js。Windows 安装程序未做 Authenticode 签名。可用 [SHA256SUMS](https://github.com/ahappymosquito/HuaPet/releases/download/v0.4.0/SHA256SUMS) 核对文件。旧公开版 0.3.0 请使用完整安装包，首次切换资料目录时可能需要重发设备密钥。

### 已经装过 HuaPet

1. 下载 `HuaPet-Pajamas.hpu`，放在单独的文件夹里。
2. 打开 **设置 → 软件更新 → 选择更新目录**，选中该文件夹。较早版本的设置页叫「偏好」。
3. 点 **立即检查更新**，验签通过后点 **重启并启用**。两台电脑各操作一次。原有 0.3.20 连接和信件会保留。

自动更新会检查你选定的目录或自配的 HTTPS 直链。GitHub 下载页需要手动下载。程序更新不会替你更新中转服务。

## 点哪里，会发生什么

| 操作 | 结果 |
| --- | --- |
| 点清醒的噜噜 | 打开 HuaPet 小窝，睡着时先叫醒 |
| 点 Codex 状态气泡或任务数字 | 唤起 Codex，保留当前对话 |
| 点红爪印或私信气泡 | 打开信箱，定位未读消息 |
| 右键 → 给对方发消息 | 直接进入输入框。短句和表情点一下就发 |
| 右键 → 请对方同步桌宠位置 | 另一端收到邀请。点邀请气泡选择同意或拒绝 |
| 拖动或轻甩 | 移动桌宠。靠近屏幕边缘会停下或回弹 |

在左上角改昵称和工作状态。**装扮**里可以给噜噜试穿三套衣服，也可以选噜妹。**设置 → 个性化配置**里可以调整尺寸、关闭开机自启、开启勿扰或减少动态效果。桌宠不见时，在托盘菜单点「找回桌宠」。如果正在串门，先点「召回桌宠」。

## 让噜噜提醒我处理 Codex

1. 在 **配对 → Codex 联动** 点 **一键接入 Codex**，核对写入位置。首次演示可跳过。
2. 打开 Codex 的 Hooks 设置或在 CLI 输入 `/hooks`，逐项核对并批准 HuaPet 规则。[查看批准步骤](docs/codex-hooks.md)
3. 保持 HuaPet 运行，在目标项目发一条新任务，查看「最近收到事件」是否更新。两个人分别在自己的电脑上设置。

审批和提问优先显示。收到中断事件后，提示约 5 秒自动收起。HuaPet 不会替你批准请求。中转收不到你的 Codex 提示词、代码或任务状态。

## 把两只桌宠连起来

**管理员**在中转后台新建配对，生成 A、B 两把密钥。把同一个中转地址和不同的密钥分别私发给双方。每把密钥 24 小时内可用一次，绑定后无需每天重填。管理员密码只由部署者保管。

**两个人**分别打开 **配对 → 双人配对**，确认中转地址、粘贴自己的密钥，点 **连接设备**。看到对方昵称后，试试这三件事。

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
