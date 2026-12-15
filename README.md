# 花伴 HuaPet

Windows x64 双人桌宠。打开就能在本机养一只狐狸或兔子，也可以带着自己的原创角色去另一半的桌面串门。默认不连接中转。

## 开始使用

解压 `release/HuaPet-win32-x64-0.2.1.zip` 到独立文件夹，保留整个目录，运行 `HuaPet.exe`。便携版未签名。关闭设置窗后桌宠继续运行，可在托盘找回或退出。升级前从托盘退出，解压新版到新目录。个人资料在 Electron 的用户数据目录，独立于解压目录。

- **小窝**　点一下摸头，点红色爪印读信，右键打开桌宠菜单。首次启动显示小窝，后续启动可从托盘或右键菜单进入。20 个日常动作中包括抛彩球、读绘本、敲键盘、吹泡泡、放风筝、啃饼干、听音乐和变魔术。
- **装扮**　导入 PNG、WebP 或宠物包，点选或拖动脚底位置，改名后保存到本机。单图自动裁掉透明边，分享时上传重编码的版本。
- **模拟访客**　先试一次不联网的串门。在信箱点开爪印，再主动选择摸头、亲亲、收下或拥抱。模拟回礼只记在本机。
- **移动**　按住拖动可跨屏换位置。轻放停在原处，快速甩出后沿惯性飞行，在松手所在屏幕的工作区内反弹、停稳。飞行中按住可接住。右键可让它向左或向右走。桌面散步只在本机走动，不会自动访问另一台设备。
- **休息**　「打盹」是短动作，右键选择「睡到我叫醒」会持续睡眠，单击或在托盘选择「叫醒它」恢复。睡眠期间来信保存在信箱。
- **偏好**　可调散步、抛掷、气泡、大小、入场方向、开门迎客、勿扰和减少动态效果。Windows 报告全屏、演示等忙碌状态时隐藏舞台。低动态模式保留文字和静态角色。

## 两人配对

1. 管理员在自己的可信终端执行下面的命令两次，每次生成一个新的设备入驻码。两个码分别私下交给两位使用者，15 分钟内各用一次。请勿将输出贴到仓库、群聊或日志。

   ```powershell
   ssh cn "sh /opt/huapet/current/deploy/enroll.sh"
   ```

2. 两台设备在「配对」页保持默认中转 `https://pet.tingle272.xyz`，分别输入自己的入驻码。已连接的设备凭据由 Electron 主进程调用系统保护存储加密。
3. 一人生成 10 分钟内有效的一次性配对邀请码，另一人输入。核对彼此编号。
4. 在「串门」选择心意，确认把当前形象分享给对方，再点「寄出去」。提供爱心、拥抱、花、饼干、撑伞、摘星、舞蹈、招呼、茶、晚安、加油和歌声 12 种心意。
5. 对方打开信箱，点开来信再选择回礼。已寄出表示中转接受。来信保留 7 天，前 2 分钟可自动入场。网络断开时先保存待投递记录，恢复后自动同步。动画可能被新动作打断或跳过，信件可重新点开。

换装后需要重新分享。撤回旧版本后对方下次同步将清理相应缓存，原来信仍能用默认访客打开。解绑会删除该配对的中转记录并清理双方同步数据。无法收回对方另存的副本。HTTPS/WSS 保护传输，中转能读取内容。没有开放注册、自由文字或自动串门。

## 本地开发

使用 Node.js 24 LTS 或更新的兼容版本和 npm。仓库锁定 Electron、React、TypeScript、Canvas 2D、Fastify、Zod 和 Sharp 的依赖，数据库使用 Node 内置 SQLite。

```powershell
npm ci
npm run check
npm test
npm run build
npm start
```

双实例开发时先构建一次，在不同终端分别设置 `$env:HUAPET_PROFILE='A'` 和 `$env:HUAPET_PROFILE='B'`，然后各运行 `npx electron .`。本机中转用 `npm run relay`，另开终端运行两次 `npm run invite`。两台测试客户端都填入 `http://127.0.0.1:17861`。使用独立测试资料，勿混用线上账号。

Windows x64 执行 `npm run make` 后执行 `npm run verify`，后者校验版本、原生模块、ZIP 内每个文件以及入口，再复制 ZIP 和 SHA-256 到原项目的 `release/`。下载异常时可用环境变量 `HUAPET_ELECTRON_ZIP` 指向已对照 Electron 官方清单检查过的归档所在目录。

## 桌面效果验收

详见 [0.2.1 桌面验收记录](docs/desktop-acceptance.md)。安装带 libx264 的 FFmpeg 后，在项目根目录执行 `npm run preview` 可从相同的 Canvas 绘制和物理模块离屏生成 24 秒预览。预览使用示意背景，实际桌宠以透明窗口呈现，不修改桌面壁纸。FFmpeg 仅用于开发预览。

## 自定义动作

`.petpack` 是 ZIP，根目录放 `manifest.json` 与引用到的 PNG/WebP。路径仅接受英文字母、数字、下划线和短横线组成的文件名或子目录，不要添加单独的目录条目。每条轨道横向等宽分帧。支持 idle、walk、happy、wave，缺少其他轨道时使用 idle。归档或图片不超过 10 MiB，归档展开上限 24 MiB、最多 32 项，重编码后的图片合计不超过 10 MiB。单图最长边 4096、最多 800 万像素，每条轨道最多 32 帧、24 fps。

```json
{
  "schemaVersion": 1,
  "displayName": "橘子",
  "anchor": {"x": 0.5, "y": 0.94},
  "tracks": {
    "idle": {"image": "idle.webp", "frames": 1, "fps": 1},
    "wave": {"image": "wave.png", "frames": 4, "fps": 8}
  }
}
```

## 中转运维

- `cn` 使用独立 Node 24 运行时及非登录用户 `huapet`。发布目录在 `/opt/huapet/0.2.0`，`/opt/huapet/current` 指向当前版本。中转只监听 `127.0.0.1:17861`，由独立 Nginx 站点反代。查看 [健康状态](https://pet.tingle272.xyz/healthz) 和 [就绪状态](https://pet.tingle272.xyz/readyz)。
- 服务单元和 Nginx 配置在 [deploy](deploy)。后续发布将 `dist/relay`、项目清单、锁文件和 deploy 复制到新的版本目录，在独立 Node 24 环境执行 `npm ci --omit=dev --ignore-scripts`。先执行 `systemctl start huapet-backup.service` 确认快照成功，再切换 current 并重启 huapet。回滚前确认数据库兼容性，回指旧版本并复查健康接口。
- 数据在 `/var/lib/huapet`，数据库和素材分别为 `relay.sqlite`、`assets/`。每天 UTC 19:15 由 `huapet-backup.timer` 创建同机备份，保留约三天，包含数据库与授权素材。尚未配置异地副本。恢复演练应先在空目录恢复整组快照，检查 SQLite 完整性及素材摘要，切勿直接覆盖在线数据。
- 需要换机时由管理员确认身份，在入驻命令最后加空格及原本机编号。新设备成功兑换后旧会话失效。换机无法迁移仅保存在旧设备的草稿、排队信件和未共享图片。
- 服务端限制单个上传处理任务和 512 MiB 素材总量，磁盘余量不足 5 GiB 时暂停上传。Certbot 管理独立子域证书，续期后检查并平滑重载 Nginx。建议持续监测磁盘与续期结果。

## 验证边界与参考

自动化覆盖动作采样、透明关键帧绘制、桌面运动、跨屏坐标、素材边界、双客户端和第三方测试身份、断线对账、重启、备份恢复、回礼及撤回。部署时用本机两个临时测试身份经公网验证 HTTPS、WSS 和素材回传。未执行 Windows GUI 验收，混合 DPI、穿透、全屏避让、两台真实设备和升级体验仍需真机确认。

参考 [dsh-pet 的 Electron 窗口管理](https://github.com/PC2005-cloud/dsh-pet/blob/41adc398ee51c7cd966e01f8d97a906c7a363199/dsh-pet/runtime/electron-helper/main.js) 与 [LuluConnect 的访客编排](https://github.com/richardzhuang0412/LuluConnect/blob/07148503ae1e5787b3fcd4da72527ac0ab190c24/web/js/ui/world/visitor.js)。窗口、访客、角色和动作均独立实现，未引入上游素材或代码。原始[选型报告](couple-pet-dev-report.md)和[自定义形象提示词](couple-pet-image-prompts.md)保留用于查阅，实际部署状态以本说明为准。
