# 情侣桌宠｜开发 Agent 实施报告

**版本：0.2 · 2026-12-16 · 纳入用户提供的 cn 巡检，部署尚未授权或执行**
**建议将本文件保存到项目的 `docs/couple-pet-dev-report.md`**

## 0. 给接手 Agent 的指令

先读第 1–8 节，检查目标工作区是否已有项目和未提交修改。先交付 **M0：Windows 本地可运行桌宠、单图定制、模拟访客**，不要等服务器。随后做 M1 的本地中转和双实例验收；`cn` 部署只有在第 9 节剩余核查完成、部署动作获得用户明确授权后才可以做。本报告不是部署授权。不要自作主张安装系统包、修改已有反代、防火墙或 DNS，不接入 Supabase、DeepSeek Harness 或第三方图片服务。遇到冲突保留用户文件，报告差异。

每个里程碑交付：变更摘要、运行命令、自动测试结果、未验证项和一个人工演示步骤。不把示例配置或 mock 截图当成真机联调通过。

## 1. 已知事实与产品范围

- 用户指定：参考 **dsh-pet** 源码，用自己的 `ssh cn` 服务器做中转，用户能自定义桌宠。对照仓库暂按 `PC2005-cloud/dsh-pet`，因为它具备 Electron 透明窗和 DIY 素材链；存在同名仓库，不假定兼容其余实现。
- 本次只连接到了 Dot 云环境，未获得用户 Windows 本机的执行连接，也未自行登录 cn。用户补充了实际巡检（见第 9 节）；**这份报告未独立复验巡检结果，未变更服务器、现有站点或用户本机。**
- **主路径：** A 和 B 安装桌宠 → 一次性邀请码配对 → A 导入原创小猫 → 同意把发布版本分享给 B → B 不在线时 A 派猫送爱心 → B 打开客户端看到爪印，点开是 A 原来的猫 → B 摸头 → A 收到回礼。
- 首版 Windows x64、一对一、一位用户一台活跃设备；支持手动串门、离线信箱、预设互动、配对解除。门牌、勿扰、全屏保护属于体验底线。自动串门放在主路径稳定之后，默认关闭。
- 首版不做：群聊、AI 生成、自由文字、手机、公开素材市场、语音、屏幕共享、跨桌面坐标同步、远程控制。首版使用 TLS，不宣称端到端加密。自定义角色可完全本地使用，不绑定也能养。

## 2. 选型与架构

| 模块 | 定稿建议 | 原因 / 退出条件 |
|---|---|---|
| 桌面 | Electron + TypeScript；设置和信箱 React；舞台 Canvas 2D；打包 Electron Forge | 参考 dsh-pet 已展示的透明小窗模式。先验证混合 DPI 和输入穿透，再决定是否拆出更多多宠窗口。 |
| 协议 | 共用 TypeScript schema（Zod 或同级）；HTTPS JSON 写读，WSS 只通知 | 接口契约统一；断线不丢来访，不能依靠实时通道存消息。 |
| 中转 | 单进程 Fastify；复用现有 Nginx，不另起 Caddy 抢占 80/443。若用容器，宿主机端口只绑 loopback；使用既有容器网络时，不发布宿主端口 | 目标是个人规模，不需要 Redis、消息队列和微服务。 |
| 存储 | SQLite（单机本地持久卷）+ 独立私有素材目录；虽已有 MySQL，首版不接现有实例，避免把新应用负载和迁移耦合到在跑的站点 | 关系与回执用事务；素材走文件而非塞进数据库。避免假设 cn 已安装任何组件。 |
| 桌面本地 | SQLite 或同等可事务恢复的本地库；凭据交 Electron 主进程的系统保护存储 | 发件箱、收件箱和待播放记录须跨重启；令牌不能暴露给 renderer。 |

```text
A / B 客户端：设置与信箱、PetStage → 受限 preload IPC → Electron main
Electron main：窗口、素材处理、本地状态、Auth + Sync
           ↓ HTTPS（鉴权读写 / 资源）    ↑ WSS（仅变更提示）
CN：既有 TLS 反代 → Fastify → SQLite + 私有素材卷
```

职责边界：服务端判断消息有没有被接受；收件客户端判断何时播放；舞台只接收本地动作指令。首版 app 不加载远程 UI，禁用 Node integration、启用 context isolation 和 sandbox；preload 只暴露如 `sendVisit`、`previewAsset`、`setInteractionBounds` 等有限接口，并校验 IPC 来源与参数。禁止把服务端输入插入 HTML、拼文件路径或作为命令。

建议目录：`apps/desktop/{main,preload,renderer}`、`apps/relay/{routes,services,db,storage}`、`packages/{protocol,pet-runtime,petpack}`、`tests/e2e`、`docs`。若已有仓库，沿用其布局而非强制搬迁。

## 3. dsh-pet 参考边界与本地动画

- 优先读桌面 helper：每只宠物使用透明置顶小窗、跟随渲染侧包围盒；查看托盘、边界与生命周期处理。**借思路和必要的独立逻辑，不连 DSH 宿主、不搬它的会话、余额、进程桥接。** 固定实际复用的上游 commit、列出文件并保留许可声明。角色、字体和其他素材单独核查授权，不因代码 MIT 就一起使用。
- Windows 首版：宠物舞台和设置窗分离。舞台只覆盖可见角色周围的区域；默认点穿，鼠标进入允许的交互矩形才接管，拖动时锁定交互直到释放。主进程使用统一逻辑坐标，根据显示器工作区约束窗口。初版先在小舞台内实现从边缘进出，不铺满桌面。
- 舞台状态：`idle → entering → greeting → waiting → leaving → idle`；`hidden` 可由勿扰或全屏进入，不阻断入库。用单调时钟播本地动画；网络只传事件和素材版本，不传路径、坐标、鼠标或屏幕。低性能模式可禁动画但保留信箱。静态图至少支持轻跳、镜像和爱心特效。
- Windows 人工覆盖：100% / 125% / 150%；主副屏方向与负坐标、混合 DPI、断开外屏、全屏游戏/视频、鼠标穿透、拖动结束不吞点击、设置窗不抢焦点、锁屏/唤醒。Headless 测试不能替代这一步。

## 4. 宠物包、编辑和私有共享

### MVP 契约

普通用户：选择原创模板或导入 PNG/WebP → 裁边、预览、改名、拖脚底锚点 → 保存本地。不要求做精灵表。高级用户可导入只含清单和 PNG/WebP 的 `.petpack`；透明视频和 dsh-pet 转换器以后再做。

```json
{
  "schemaVersion": 1, "displayName": "橘子",
  "anchor": { "x": 0.5, "y": 0.94 },
  "tracks": { "idle": { "image": "idle.webp", "frames": 1, "fps": 1 } }
}
```

锚点是归一化坐标；多帧图首版约定横向等宽排列，必须能按帧数整除。支持 `idle/walk/wave/happy`，只有 idle 必需，其余 fallback 到静态动作。角色站位与素材锚点分开。清单中只认规范化相对路径；进入发布流程后，服务器重新验证并转换为自己的文件键，而不是用用户文件名当存储路径。

### 导入与同步

- 建议起始限制（不是实测容量）：包压缩后 ≤ 10 MiB、展开 ≤ 24 MiB、≤ 32 个条目；单图 ≤ 4096×4096 和 ≤ 800 万像素；动作 ≤ 32 帧、最高 24fps。拒绝路径逃逸、绝对路径、符号链接、重复路径、嵌套归档、脚本、外链、原始 SVG。内容检测、解码、去元数据、重新编码之后才接受；执行超时与并发上传上限单独设定。
- 本地保存不联网。首次共享显式显示配对对象。服务端产出不可变 `pet_version_id` 和每文件 SHA-256。无权者即使知道 ID/摘要也不能下载；不暴露文件目录。先完成验证和写文件，再在事务中标为 ready；失败不发布，清理孤儿文件。客户端校验下载大小和摘要，再原子替换缓存。
- 互动只引用已就绪、已授权版本，不在 WSS 内塞素材。无素材、下载超时或版本不兼容时先显示默认访客和信件；皮肤改了不会覆盖已寄出去的版本。
- 撤回共享或解绑不再下发旧文件；应用清理缓存，旧来信若保留只能用默认形象。**无法收回对方已经复制的文件。** MVP 不承诺静默远程删除。

## 5. 数据与权限

| 表 | 关键字段/约束 |
|---|---|
| `users`, `devices`, `sessions` | 设备挂用户；会话可撤销。设备引导令牌必须不可猜、短时、一次性；私聊邀请码不代替身份认证。首版由管理员预配两个账户/设备入驻码，换机走明确的管理员恢复流程，不做开放注册。 |
| `pairs`, `pair_members`, `pair_invites` | 成员唯一、生命周期状态、解除时间；邀请只保存摘要，过期且只能用一次，兑换、占位和绑定必须在同一事务。 |
| `pet_versions`, `pet_shares` | 版本所有者、清单、摘要、ready/撤回状态；授权绑定到当前配对及目标用户。 |
| `visits` | `id, pair_id, from_user_id, to_user_id, client_nonce, pet_version_id, kind, created_at, animation_until, expires_at`；`UNIQUE(from_user_id, client_nonce)`。 |
| `visit_receipts` | `visit_id, recipient_user_id, received_at, reacted_at, reaction`；只允许实际收件人写。触发回应必须有真实点击，不能用动画自动生成。 |
| `event_log` | `seq, audience_user_id, kind, object_id, created_at`；`(audience_user_id, seq)` 索引。和相应来访/回执在同一事务提交。序号按 SQLite 单写事务分配；若迁 Postgres，须避免提交顺序与游标顺序错位。 |

所有 REST、WSS 升级和素材下载都从会话取身份。访问资源时重查活跃关系，不能仅依据房间号、请求体的 `from` 或一条旧通知。解绑落库后关闭对应关联的实时订阅，后续同步禁止携带该配对内容。仍可向当事客户端发送不含内容的清理提示。密钥、令牌、私信与素材内容不进日志；本机凭据不明文写配置；后台只监听 loopback。

## 6. API 和可靠性协议

| 接口 | 行为 |
|---|---|
| `POST /v1/device/bootstrap` | 用一次性入驻码兑换设备会话；限流，响应不可缓存。 |
| `POST /v1/pair-invites`, `POST /v1/pair-invites/redeem` | 生成、兑换邀请，过期/已用/满员统一走明确失败处理。 |
| `POST /v1/pet-versions`, `POST /v1/pet-versions/:id/share` | 验证发布包、显式授权给指定的活跃配对。 |
| `GET /v1/pet-versions/:id/assets/:assetId` | 权限检验后流式下载；私有缓存，不经公开直链。 |
| `POST /v1/visits`, `POST /v1/visits/:id/reaction` | 寄出与回礼。相同 nonce + 相同参数返回原记录；相同 nonce + 不同参数冲突。服务端从配对推导发收双方。 |
| `GET /v1/sync?after=…` | 对当前用户按序分页；只返回仍有权限的业务数据。游标超出保留范围走授权快照，不重播已处理动画。 |
| `GET /v1/stream` (WSS) | 短时鉴权，通知 `sync_needed`，不推私有素材或全文；失效/撤销关闭。 |
| `DELETE /v1/pairs/:id` | 解绑并撤销共享，操作在内测 UI 加明确确认。 |
| `GET /healthz`, `GET /readyz` | 只给健康布尔和必要状态，不透露环境、存储路径、版本或业务信息。 |

**寄出：** 先把 UUID nonce 和事件写入本地发件箱 → HTTPS 发送 → 服务端在一个事务写来访与事件 → 提交后通知 → 成功才显示已寄出。断线或回包丢失重用 nonce，重试短时带抖动；超时状态不明确时先查同步，不另发一封。

**接收：** 建立订阅后补拉；启动、重连、唤醒及低频校验都补拉。每页在一个本地事务内先保存事件、去重、写待展示任务，再推进游标。通知和补拉到同一 ID 只处理一次。预先记录已经认领的动画；崩溃恢复时展示信箱而非强制重播，明确“视觉效果不保证精确一次，信件必须可读”。

**是否播放：** 门开、非勿扰、非全屏且在 `animation_until` 才自动入场；其他情况留信箱。如果是离线来信优先留爪印。动画资格默认 2 分钟、信件保留 7 天，可调；收件人明确点看才显示完整内容。回礼单独入库并通知 A；不把“服务端收到”显示为“TA 看了”。首版主动发起即可有惊喜，自动串门后做且默认关闭。

## 7. 测试与交付门槛

| 场景 | 验收 |
|---|---|
| 同机运行 | 纯本地模式不发请求；单图可导入、预览、换尺寸、关重启可恢复；点击透明区正常落到下层窗口。 |
| 两人在线 | A 新皮肤第一次主动分享；B 看到 A 的正确版本；点击摸头只回一颗心；A/B 能双向验证。 |
| B 关机、WSS 丢通知、重启中转 | 重连或下次启动仍能读信；勿扰/全屏只留信，不夺焦点。 |
| 双击或写入成功但响应丢失 | 服务端只有一条来访，本地只有一个信箱条目，动画不会被重复通知排两次。 |
| 权限与解绑 | 用单独创建的第三个测试身份验证正常 API 拒绝访问他人配对、回执和素材；解绑停止新投递和下载。不要拿线上真实数据做夹具。 |
| 素材边界 | 单元测试覆盖大小、路径和文件类型校验；缓存丢失或版本未知仍能读信。 |
| 备份与恢复 | 本地空环境恢复数据库、素材、版本引用；随机挑一封历史来信验证能正常显示。 |
| Windows 安装升级 | 在两个不同 profile 和真实 Windows 机器上验证安装、更新不丢本地宠物和发件箱；正式发布考虑签名，不绕过系统安全设置。 |

## 8. Agent 施工顺序

1. **M0 桌面竖切片：** 原创静态模板 + 导入 + 动作状态机 + 仿真信箱。验收用两个独立本地 profile；不接 cn 或公网。
2. **M1 协议竖切片：** 写共享 schema，建迁移与事务，接本地 Fastify + SQLite。闭环必须包括离线、回包丢失与解绑，而不是只演示在线动画。
3. **M2 私有素材：** 服务端受限处理、授权下载、内容摘要缓存、默认访客兜底。公开软件发布不是当前目标。先同机两实例，再真实 Windows 两机。
4. **M3 试部署：** 核查 cn，选独立用户和持久数据目录；优先复用反代；先本机健康检查，再由用户批准接入 HTTPS/WSS。最后从两端实际网络验收。
5. **首版之后：** 门牌、频率、自动来访、进阶透明 WebM；确有需求再评估文字 E2EE、跨端和多活设备。

## 9. cn 核查、部署和回滚

**证据来源：用户提供的 cn 巡检，2026-12-16 会话。以下是该次快照，不是我直接登录核验的结果。**

| 实测项（用户提供） | 结果 | 对桌宠部署的约束 |
|---|---|---|
| SSH、现有站点 | 普通及管理员账号均能连接；现有首页及 `/api/health` 均 HTTP 200 | 普通账号完成常规部署，管理员只处理确需提升的变更；上线前后对这两个现有端点分别做回归。 |
| Nginx、MySQL、容器 | Nginx 配置校验通过，MySQL 正常；前后端容器连续运行约 4 周、零重启，近 24 小时应用日志未见错误 | 新增单独服务，不改现有应用、容器网络策略、MySQL 表或现有路由。把新服务接进部署体系，而非复用现有数据库。 |
| CPU / 内存 / Swap | 4 核，负载 0.25；内存 3.6 GiB、可用 2.1 GiB；Swap 已用约 79%；系统连续运行 413 天 | Swap 已用比例不等于当前正在换页。部署前看 `vmstat 1 5` 的 si/so 和可用内存；若持续换页就先不上。长时间运行不等于故障，也不为此擅自重启。 |
| 磁盘 | 使用 75%，剩余约 17 GB | 优先做硬配额和清理；磁盘剩余低于 5 GiB 时拒绝新上传并记录告警；已有信件和素材读取不依赖上传开关。阈值是暂定保护，不是容量承诺。 |
| 证书和备份 | 当前站点证书 2027-02-18 到期；周一 04:00 自动备份，12 月 14 日备份完整性校验通过（备份时区未给出） | 不能推定证书覆盖新子域、自动续期已验通，或现有备份包含桌宠文件。新服务核对证书 SAN、续期及新路径备份，至少做一次非生产恢复。 |

**部署建议。** 现有容器体系稳定，首选新增独立容器，单独配置、数据卷和日志；不重建现有 Compose 项目。优先候选 `pet.tingle272.xyz`（未查明是否可用，未创建 DNS 或证书），不要直接挂现有 `/api`。如果用户不希望加子域，专用路径是备选，但先验证反代路由、WSS 和现有站点不冲突。保守初始预算：应用容器 0.5–1 CPU、内存上限 512 MiB、素材总额 512 MiB、图片处理并发 1；先看实际峰值与 OOM 指标再调。**首版不在服务器上跑 AI、FFmpeg 视频转码或大批量处理。**

**待补核查：** Linux 发行版和架构、启动/容器编排方式、运行时版本、反代和容器的连接方式、日常发布权限、子域归属与 TLS 续期、磁盘挂载及备份范围。两个用户分别从自己的网络验证实际 HTTPS 和 WSS。

以下只读命令可在部署前从能连接 `ssh cn` 的 Windows PowerShell 执行，用于补齐缺项。 不关闭 host key 校验，不读取 SSH 私钥、应用密钥、容器环境、配置正文或客户数据。主机显示未知指纹时通过可信渠道核验，而不是绕过；若 SSH 使用交互认证，不要把密码粘到聊天里，请在本机完成认证。

```powershell
$check = @'
printf "[system]\n"
uname -sm
if [ -r /etc/os-release ]; then grep -E '^(ID|VERSION_ID)=' /etc/os-release; fi
printf "[capacity]\n"
if command -v nproc >/dev/null; then nproc; fi
if command -v free >/dev/null; then free -m; fi
df -hP / .
printf "[available tools]\n"
for x in node npm docker podman caddy nginx sqlite3 psql systemctl; do
  if command -v "$x" >/dev/null 2>&1; then printf "%s present\n" "$x"; fi
done
if command -v node >/dev/null; then node --version; fi
if command -v docker >/dev/null; then docker --version; fi
printf "[http listener counts, no addresses or PIDs]\n"
if command -v ss >/dev/null; then
  ss -lntH | awk '{if ($4 ~ /:80$/) a++; if ($4 ~ /:443$/) b++} END {printf "80=%d 443=%d\n",a,b}'
fi
printf "[common services, status only]\n"
if command -v systemctl >/dev/null; then
  for s in nginx caddy docker postgresql; do
    printf "%s " "$s"; systemctl is-active "$s" 2>/dev/null || true
  done
fi
'@
$check = $check -replace "`r",""
$check | ssh -o ConnectTimeout=8 -o StrictHostKeyChecking=yes cn 'sh -s'
```

如果只愿意分享汇总，贴系统版本/架构、CPU/内存、可用磁盘、运行工具和 80/443 是否占用即可；输出若出现私人路径可删掉。仍需用户或已授权管理员确认：要用的子域名、是否可加应用路由、可用数据目录、备份是否覆盖新数据卷，以及两端网络的实测表现。不要从进程或开放端口推断域名已可用。

**核查通过后的部署草案（不是执行命令）：** 单机已有反代则加独立应用路由；应用以非 root 服务身份运行；SQLite 和素材目录与发布目录分离；先跑内网健康检查，再测 HTTPS、WSS、上传限制、重启后补拉。留上一版二进制/容器镜像、变更前数据库一致性备份及配套素材快照。应用故障先回滚版本与新增路由；若迁移不向后兼容，先停新写入再经确认恢复配套快照，明确快照之后的新消息可能丢失。不要只复制运行中的 SQLite 主文件来当备份；使用一致性的数据库备份方式，并演练恢复。

## 10. 原始参考

- [dsh-pet 仓库](https://github.com/PC2005-cloud/dsh-pet) · [Electron helper](https://github.com/PC2005-cloud/dsh-pet/blob/main/dsh-pet/runtime/electron-helper/main.js) · [素材制作链](https://github.com/PC2005-cloud/dsh-pet/blob/main/MAKE-YOUR-OWN-PET.md)
- [LuluConnect 访客编排](https://github.com/richardzhuang0412/LuluConnect/blob/main/web/js/ui/world/visitor.js) · [Electron 安全建议](https://www.electronjs.org/docs/latest/tutorial/security)
- [SQLite 在线备份](https://sqlite.org/backup.html) · [Caddy 反代文档](https://caddyserver.com/docs/quick-starts/reverse-proxy)
