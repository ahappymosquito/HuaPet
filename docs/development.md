# 开发与打包

## 换机继续开发

在新电脑安装 Git、Node.js 24 或更新的兼容版本和 npm。仓库已包含运行所需的图集和动画，无需先生成素材或部署中转。

> **如果还要发布兼容更新**，请在旧机停用前安全备份 `%LOCALAPPDATA%\HuaPet-Build\pajamas-signing.pem`，在新机首次构建前恢复到对应位置。仅做开发可使用自动生成的本机密钥。切勿把私钥提交到 Git。

Windows x64 下打开 PowerShell，进入准备存放项目的目录，执行以下命令。

```powershell
git clone https://github.com/ahappymosquito/HuaPet.git
Set-Location HuaPet
.\启动花伴.cmd --check
npm.cmd run check
npm.cmd test
```

首次自检会按锁文件安装依赖、构建桌面端并准备 Electron，需联网。自检通过后，运行 `.\启动花伴.cmd` 打开桌宠。

两台电脑轮换开发时，离开前提交并推送当前分支。在另一台电脑上确认 `git status` 工作区干净，切到同一分支，执行 `git pull --ff-only`。依赖清单或锁文件变更后，先运行 `npm.cmd ci --include=dev` 再启动。

Git 只同步开发文件。本机配对、信箱、Codex Hook 和发布签名私钥不会随仓库迁移。需要联动时在新机[重新接入 Codex](codex-hooks.md)。

## Linux x64 桌面构建

使用 Node.js 24 或更新的兼容版本，在 Windows 或 Linux 的项目根目录运行 `npm ci` 和 `npm run make:linux`。Linux 构建机需有 unzip，Windows 使用 tar.exe。也可以用 `HUAPET_ELECTRON_ZIP` 指向含官方 Linux x64 ZIP 的目录。构建按 electron 模块的校验表核对运行时，再按锁文件安装 Linux glibc 依赖。

输出为 `release/版本存档/<版本号>/HuaPet-linux-x64-<版本号>.tar.gz` 、Linux 签名更新包以及对应的 SHA-256。运行前请完整解压。Linux 包把图片解码交给独立的 Node 进程，避免 Electron 和 Sharp 同时加载不兼容的 GLib。构建会检查 ELF 架构、可执行位、原生模块和桌面文件清单。中转包另带 Relay 字样。

## 本地开发

使用 Node.js 24 LTS 或更新的兼容版本和 npm。Windows x64 开发构建和测试通过系统 .NET Framework 的 `csc.exe` 编译 `apps/hook/HuaPetHook.cs`。独立转发器随安装包及便携包提供，并嵌入签名更新包的 `program.cjs`。启用时使用花伴资料目录中的固定路径，已手动修改的副本不会被覆盖。仓库锁定 Electron、React、TypeScript、Canvas 2D、Fastify、Zod 和 Sharp 的依赖，数据库使用 Node 内置 SQLite。

```powershell
npm ci
npm run check
npm test
npm run build
npm start
```

双实例开发时先构建一次，在不同终端分别设置 `$env:HUAPET_PROFILE='A'` 和 `$env:HUAPET_PROFILE='B'`，然后各运行 `npx electron .`。本机中转用 `npm run relay`，构建后另开终端运行 `npm run setup` 获取首次初始化码，在后台创建管理员后为测试配对生成两把密钥。旧式设备仍可用 `npm run invite`。两台测试客户端都填入 `http://127.0.0.1:17861`。使用独立测试资料，勿混用线上账号。

使用 `npm run test:loopback` 运行同机双进程 HTTPS / WSS 验收，需 Git for Windows 附带的 OpenSSL 或设置 `OPENSSL`。测试自动生成短期证书和独立测试账户，核对双向串门编号、重复回礼和普通收发。

本地验收可运行 `npx --no-install tsx --test tests/relay.test.ts tests/visits.test.ts`。测试只连接临时回环端口，检查快照恢复前后的健康与就绪接口、两端同步、门牌限频、错过时段、回包丢失和旧资料升级。无需等待六小时或修改系统时间。中转首次打开旧库时新增门牌与自动来信记录表，按每人的最近一份有效共享初始化当前版本，默认拒收自动来信。升级前应保留数据库与素材的配套快照。

Windows x64 执行 `npm run release:full` 可制作完整安装包。日常发版用下方的自动选择流程。第一次通过 `npm run verify` 校验便携包时，如本机还没有 `release/app`，会复制已验证的程序并生成固定启动入口。需要 NSIS 3 Unicode、完整版 7-Zip、Windows tar.exe，可用 MAKENSIS 和 SEVENZIP 指定编译器和 7z.exe。验证脚本逐文件比对 ZIP 以及从安装包离线解出的应用文件。下载异常时可用环境变量 `HUAPET_ELECTRON_ZIP` 指向已对照 Electron 官方清单检查过的归档所在目录。

## 门牌和自动互动

收件人在「配对 → 双人配对 → 自动来信」选择 6、12 或 24 小时，选中即保存，寄件人在「互动」开启自动互动。两端间隔取较长的一个，第一封需等满间隔。寄件端离线、勿扰、锁屏或睡眠时可能跳过本轮。回礼仍由收件人手动决定。

## 离屏预览

开发版在构建后可用 `node_modules\electron\dist\electron.exe . --wardrobe` 从未运行状态直接进入装扮页。改用 `--pair` 可直接打开双人配对页，`--interaction` 进入互动页。

预览短片需要可用的 FFmpeg。`npm run preview:wardrobe` 导出换装和动作短片，`npm run preview:visit` 展示双端串门，`npm run mobility` 覆盖拖动与行走。输出在 `release/资料/预览/`。

## 自定义动作

现在就能在「装扮 → 导入与动作 → 导入宠物」使用 PNG、WebP 或 `.petpack`。单张图片只显示一帧。想自己做动画，建议每帧画在 192 × 208 的透明画布内，脚底对齐，按动作从左到右排成横条。准备待机 `idle`，还可以加行走 `walk`、挥爪 `wave` 和开心 `happy`。打包后导入即生效，在预览上拖动脚底位置，松手即保存。

已有 Codex 图集时用专用入口直接导入原图。工作、等待、查看回复、出门、到访和回家都能单独替换。详见[帧尺寸、横条替换和四轨打包方法](pet-authoring.md)。

### 透明 WebM 转宠物包

在开发机安装带 `libvpx-vp9` 的 FFmpeg 和 ffprobe 后执行以下示例。按顺序提供输出文件、名字、待机、行走、挥爪和开心短片。只有待机必填，中间缺少的轨道用 `-` 跳过。

```powershell
npm run webm -- ./orange.petpack 橘子 ./idle.webm - ./wave.webm
```

用自己的透明 VP9 WebM，每段需有时长和 Alpha 标记，最长 8 秒、10 MiB，最长边 4096、最多 800 万像素。转换器最多按 12 fps 抽取 24 帧，根据横向轨道的宽度预算缩小单帧，按原时长循环。已有输出文件不会被覆盖。生成后在「装扮」导入宠物包并调整脚底锚点。转换只在本机执行，原视频和声音不会打包或上传。便携版直接导入转换后的包，无需 FFmpeg。

### 宠物包格式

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

## 更新包和启动入口

构建机在 `%LOCALAPPDATA%\HuaPet-Build` 保存本地 Ed25519 签名私钥，需妥善保管，不随产品、仓库或更新源分发。后续在同一构建环境执行 `npm run build` 会写入新的签名包，并为已有的 `release/app` 暂存更新。更新生效需要完全退出花伴，再双击 `release\启动花伴.cmd`。源码启动脚本的 `--desktop` 构建不改便携版，Windows 本地更新目录为 `release/updates/`。Linux 单独构建默认在 `$XDG_CONFIG_HOME/HuaPet-Build`（未设置时为 `~/.config/HuaPet-Build`）管理签名密钥。正式发布两个平台请在同一台已配置签名密钥的构建机上完成。更换签名密钥需要重新分发完整包。

### 自动选择构建范围

在 Windows x64 的原项目根目录执行。先同步 package.json、package-lock.json 顶层和 packages[""] 的版本，再用 `npm run release:plan` 查看基线、触发升级的路径、联测和附件清单。预览不编译、不签名、不联网。

| 本地命令 | 最低范围 | GitHub 附件 |
| --- | --- | --- |
| `npm run release` 或 `npm run release:patch` | 增量 | 两个平台的签名应用包和 SHA256SUMS，共 3 个 |
| `npm run release:relay` | 含中转 | 增加两个中转包和两份安装脚本，共 7 个 |
| `npm run release:full` | 全量 | 再增加 Windows 安装包、便携 ZIP 和 Linux 桌面包，共 10 个 |

- 自动模式比较当前分支可达的上个 vX.Y.Z 正式版本标签和当前工作树，包括未提交、未跟踪、删除和重命名。版本号本身不触发全量。预发布后缀的标签不作基线。手动选择只提高最低范围。
- 普通桌面逻辑、界面、素材和 Hook 走增量。中转代码、共享协议、部署文件会增加中转构建和临时数据演练。启动器、更新机制、运行依赖、构建工具链、安装器、跨主次版本、无基线或无法识别的路径走全量。
- 每次执行类型检查和自动化测试。涉及中转、双端通信或全量时再运行 HTTPS/WSS 双进程联测。签名包覆盖整套应用文件，可从兼容旧版直接升级。增量阶段跳过 Electron 和原生运行库的安装与压缩。
- 产物和构建记录保存在原项目 `release/版本存档/<版本号>/`。只上传清单列出的附件，忽略同目录历史文件。终端输出各阶段耗时和本次总大小。只需要查看指定模式时可加 `-- --plan`。
- 生成中转包不会替管理员切换线上服务器。按[自建中转指南](self-host.md#备份与升级)先备份、演练，再升级服务并检查健康状态。桌面端的自动更新不会更改自建中转。


### GitHub 正式版更新流程

桌面端通过 [GitHub Releases 最新正式版接口](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) 查询 `ahappymosquito/HuaPet`。只接受正式版本号和当前平台的完整应用签名包，可以跨越多个兼容版本。界面只发送检查、安装等操作，下载地址由主进程确定。

| 平台 | 必传的 Release 附件 | 包内应用文件 |
| --- | --- | --- |
| Windows x64 | `HuaPet-Pajamas.hpu` | 主程序、预加载脚本、界面和素材共 8 个文件，独立 Hook 已嵌入主程序 |
| Linux x64 | `HuaPet-Pajamas-linux-x64.hpu` | 上述应用文件和独立解码脚本 `decode.cjs`，使用安装目录内的 Node |

1. 写好 `docs/releases/vX.Y.Z.md` 并提交所有改动。小版本保留 README 中最近完整安装包的下载地址。全量发布时更新安装包链接，中转变化时更新自部署指南中的脚本链接。每个正式版本使用独立版本号。
2. 仅在确认要公开发布时执行 `npm run release -- --publish`。脚本校验工作树和 GitHub 最新正式版，原子推送 HEAD 到 origin/main 和版本标签，创建草稿，按清单上传。大小、SHA-256 和说明全部匹配后才设为 Latest，并取回标签供下次判断。使用已有 Git、GitHub CLI 授权和原签名环境。无此参数不会推送。
3. 同一干净提交已构建或上传中断，可执行 `npm run release -- --publish --resume`。如之前指定了 relay 或 full，沿用原命令。脚本核对 release.json、提交和本地摘要，跳过草稿中一致的文件，只补缺失附件。单文件失败先核对远端，仍缺失才重试一次。冲突、重复、未完成或多余附件会中止，不自动删除或覆盖。
4. 日常版本核对远端元数据，无需反复下载。修改更新机制时还要在旧客户端检查更新。点击下载后会核对 GitHub 附件大小、可用的 SHA-256、Ed25519 签名、平台、版本和固定文件表，先验证展开结果，再原子替换签名包。启动器再次验签并比对文件。便携版和 Linux 安装目录需要当前用户可写。

日常功能、界面、素材和已打包进主程序的逻辑可用此机制分发。更新包不替换启动器、Electron、外部原生模块、Linux Node 或中转。修改这些组件时先评估已有运行时是否兼容。需要新桌面运行时时，请分发完整包并更换不兼容平台的 channel 和附件名，避免旧客户端装入无法运行的代码。启动器验签失败会加载随包程序，应用启动后的业务错误仍需修复并发布新版本。
