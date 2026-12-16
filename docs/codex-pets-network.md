# Codex 桌宠的右键菜单、服务端连接与多端互动

截至 2026-12-16，**如果希望右键点一只宠物，另一台电脑上的宠物就接花，直接使用花伴已有的「寄心意给 TA」即可。** 如果还要保留 Codex 桌宠原生对话，用花伴托盘提供快捷菜单，或为 Codex 开发本机 MCP 工具。若要求在 Codex 原生宠物本体上增加右键项并远程驱动其动作，当前公开接口无法满足。以下区分安装包静态证据、官方支持、花伴实测与后续建议。

## 显示智能伙伴能否只打开花伴

**当前没有找到可用的公开转发入口。** 2026-12-16 在 Windows 包 `26.1212.5370.0`、内部版本 `26.1212.41730` 上核对的是左下角个人菜单。菜单旁的 `Alt+Win+P` 只提示快捷键。点击本身直接调用 `avatarOverlay.toggle`，修改按键绑定不改变这个回调。

[复测脚本](../scripts/probe-codex-pet.mjs)只读本机安装包，校验版本与三个片段的 SHA-256 后，在 Node 中调用原有的菜单回调、服务转发方法和管理器切换方法。模拟 Windows 普通桌面模式，记录窗口请求，不加载 Electron 或操作实际窗口。

| 输入 | 菜单传值 | 原生管理器结果 |
| --- | --- | --- |
| 已隐藏，点击显示 | `open: true` | 调用一次 `open`，要求显示宠物视图 |
| 已显示，点击隐藏 | `open: false` | 调用一次 `dismiss` |
| 禁用伙伴，模拟显示回调 | `open: true` | 直接返回 |
| 实时会话占用，模拟显示回调 | `open: true` | 直接返回 |

四组都没有调用快捷键入口。后两组只测试管理器的保护条件，不能推断禁用时仍有菜单。继续静态核对 `open → ensureWindow`，它复用原生窗口或创建路由为 `/avatar-overlay` 的窗口。测试未覆盖真实窗口显示、系统快捷键注册和其他 Codex 版本。

[官方伙伴说明](https://learn.chatgpt.com/docs/pets)允许换形象、选 Mini 和改快捷键。换成花伴图集仍由 Codex 绘制，Mini 仍有原生控件。[Hooks 事件表](https://learn.chatgpt.com/docs/hooks)没有提供可取消这次点击的事件。若只需桌面留一只，隐藏 Codex 伙伴并独立启动花伴即可。花伴已在运行时，托盘的「找回桌宠」会解除勿扰并重置位置，仍受全屏和锁屏保护。

在已安装依赖的仓库根目录运行以下 PowerShell 命令。该检查依赖指定版本的 Windows 安装包，独立于 `npm test`。版本或片段不匹配时停止，需要重新核对调用路径。

```powershell
$codex = Get-AppxPackage -Name OpenAI.Codex -ErrorAction Stop
if (-not $codex) { throw '当前用户未找到 Codex 安装包' }
npm.cmd run probe:codex-pet -- (Join-Path $codex.InstallLocation 'app\resources')
```

## 串门原型验证

**原生桌宠能替换已有动作的画面，无法靠宠物包增加「去好友家串门」按钮和两个新动作。花伴能自行实现这段互动，Codex Hook 可选择性地触发本机动作。** 以下是 0.3.6 的分项验证。没有在 Windows 上启动窗口、连接生产中转或修改已安装的 Codex。

| 环节 | 操作与结果 | 限制 |
| --- | --- | --- |
| 原生菜单 | 复核更新后的 Windows 包 `26.1212.5370.0`，内部版本 `26.1212.41730`。从安装包取出形象返回值、菜单数组表达式，隔离执行并替换 UI 依赖。对照普通对象与加上 `menu`、`onClick`、`actions`、`animations` 的对象，组合两种显示样式和可用状态共 8 组。返回的形象数据相同，菜单始终是空数组或原来两项 | 即使假设解析器保留额外字段，后续也未传递给按钮。没有直接修改宿主或操作真实菜单 |
| 原生动作 | 在 `785732.399b7ee960.js` 的独立取帧逻辑中对 9、11、17 行分别请求循环帧。三版的待机均有帧，挥手均有 4 帧，`visit`、`returnGift` 均未取到帧 | 将挥手图换成消失动画仍会沿用挥手触发条件，不能通过图集等待好友回礼 |
| 花伴菜单 | 将 [visitMenu](../scripts/visit-lab.ts) 临时插入隔离执行的 [options](../apps/desktop/main.ts#L86)，已配对模板由 13 项变为 14 项，点击一次触发一次回调 | 只修改内存中的测试模板，正式应用没有新增按钮 |
| Codex Hook | 在隔离 `CODEX_HOME` 下用实际 CLI `0.178.0-alpha.5` 接本机模拟模型响应。同一轮的 `UserPromptSubmit` 与 `Stop` 经 Windows 命名管道传入 [hookMotion](../scripts/visit-lab.ts)，依次得到敲键盘和挥手 | 仅对本次测试生成且已检查的 Hook 使用一次性免信任审核选项。用户配置未变。未验证桌面端实收或真实模型。正式使用需按[官方说明](https://learn.chatgpt.com/docs/hooks)审核 Hook |
| 双端往返 | [回环测试](../tests/visits.test.ts)通过本机 HTTP 中转传 `bell` 和 `thanks`，测试进程观察两端信箱并协调角色。验证重复点击、睡眠、自动信件、错误关联、重复回信、超时和迟到回礼 | 仅在实验配对中借用这两种消息。两个独立客户端仍缺到访确认，不能把普通招呼视作串门 |
| 离屏成片 | [预览脚本](../scripts/visit-preview.ts)使用原有角色、房间和信物。A 端噜噜消失，B 端同时出现噜噜和噜妹，噜妹送信，噜噜带信回到 A。输出为 12 秒、30 fps 的 H.264 短片 | 画面使用预设投递时刻。礼物是一封可见的信，没有写入物品背包 |

**正式实现要补的环节。** 建议让两端各自渲染本地已获授权的角色，通过中转传同一个串门编号。用户点菜单发出邀请，好友端确认可接待后，本机才隐藏角色。好友端播放双角色场景并选择回礼，中转按串门编号只结算一次。好友未确认时保持在家。已离家后失联则按截止时间自动回家，重启也恢复到安全状态。实验采用 30 秒超时。两端都应能提前结束，保留托盘「找回桌宠」。Hook 只提供工作事件，不承担投递、授权或回家计时。

运行 `node --import tsx --test --test-name-pattern 串门实验 tests/visits.test.ts` 复核菜单回调和中转实验，`npm run preview:visit` 复现离屏短片。原生应用片段与 CLI 回调探针只在本次隔离环境运行，未将官方程序代码或用户配置放入仓库。

## 本机 Codex 到底有哪些菜单

只读核对 Windows 应用包 `OpenAI.Codex 26.1212.2500.0`，内部应用版本 `26.1212.21740`。中文资源称桌宠为「智能伙伴」。没有启动窗口、改包、安装宠物或连接生产中转。表中是代码可到达的分支，实际显示还取决于模式、账号能力和当前状态。

| 操作位置 | 包内分支 | 结果 |
| --- | --- | --- |
| 智能伙伴本体 | `pet-settings` | 「设置」在菜单关闭后打开智能伙伴设置页 |
| 同一菜单的第二项 | `close-avatar` | 快速聊天样式显示「隐藏迷你界面」，另一分支显示「关闭 Mini」。两种文案对应同一项 |
| 部分实时语音状态，或缺少所需形象数据时 | `avatarMenuItems` 为空 | 此处可不生成这两项 |
| 活动通知卡片 | `mute-notification-thread` | 存在通知偏好标识和原生菜单能力时，可以将该聊天静音。该菜单独立于宠物本体 |

**实现路径。** 浮层组件按条件构造菜单数组，传给包围宠物命中区域的菜单组件。设置项发出 `show-settings` 并指定 `pets`。关闭项请求停止实时会话并收起浮层。在这条构造路径中没有合并第三方菜单的步骤。自定义形象加载器读取 `pet.json` 的 `id`、`displayName`、`description`、`spritesheetPath`、`spriteVersionNumber`，向界面提供形象数据。增加 `menu`、`onClick` 或 `serverUrl` 字段没有对应的执行路径。

**动作和活动。** 悬停可切到跳跃，拖动按方向选取移动帧，部分状态按指针位置选取注视帧。活动区域还有展开、收起、关闭通知、追问、停止任务和处理部分待答请求的代码。具体请求可能需回主窗口。通知卡片与语音控件都属于宿主功能，换一张图集不会增加这类操作。

| 图集 | 本机解析与渲染代码 | 可依赖范围 |
| --- | --- | --- |
| v1 | 1536 × 1872，9 行，57 帧 | [公开基础规范](https://github.com/openai/skills/blob/main/skills/.curated/hatch-pet/references/animation-rows.md)，本地清单省略版本时默认采用 |
| v2 | 1536 × 2288，11 行，73 帧，多出 16 个注视方向 | 本机解析器支持，安装链接接受版本 2 |
| v3 | 1536 × 3536，17 行，76 帧。前九行各 4 帧，另有两行注视与六行移动，可按 45° 分成八方向 | 发现本地解析、渲染及条件开关。公开安装链接仅接受 1、2，不宜依赖 v3 分发，也不能沿用 v1 的裁切表 |

### 如何复核本机证据

用 `Get-AppxPackage -Name OpenAI.Codex` 确认版本。由项目已有的 `@electron/asar` 在内存读取安装目录 `app/resources` 内的归档。无需运行包内脚本。下表是本次版本定位点，后续文件名可能改变，按字段重查即可。

| 归档 | 文件 | 定位字段 |
| --- | --- | --- |
| `webview.asar` | `webview/assets/async/473762.b8ac238afd.js` | `avatarMenuItems`、`pet-settings`、`close-avatar`、`mute-notification-thread`、`petOverlay.hideMini` |
| `webview.asar` | `webview/assets/async/785732.4ce485c45f.js` | `requiredFramesByRow`、`allowDirectionalRun`、`directionalRunHeading` |
| `webview.asar` | `webview/assets/locales/zh-CN.keys.*.json.codex-gzip` | 解压后核对「设置」「关闭 Mini」「隐藏迷你界面」 |
| `app.asar` | `.vite/build/early-bootstrap-868-32ea3ed15a4c6576.js` | `pet.json`、`spritesheetPath`、`spriteVersionNumber`、`petInstall` |

## 官方客户端能做什么

### Windows 桌面端

| 操作 | 官方确认的行为 |
| --- | --- |
| 显示、调整与隐藏 | [桌宠设置](https://learn.chatgpt.com/docs/pets#choose-and-wake-a-pet)可选择内置形象、自定义形象或只留控件的 Mini，调整和重置大小。支持拖动、记忆位置、系统减少动态效果。右键明确可选 **Hide**，文档没有穷举菜单。 |
| 快速聊天 | [Windows 默认快捷键](https://learn.chatgpt.com/docs/pets#show-or-hide-the-floating-controls)为 `Win+Alt+P`，也可用 `/pet` 切换。支持文字、语音、`@` 引用上下文和 `$` 选技能。这里新开的聊天在项目之外，项目专属配置需另行验证。 |
| 任务活动 | [铃铛列表](https://learn.chatgpt.com/docs/pets#understand-pet-status)可查看进度并返回会话。显示优先级为等待用户处理、出错、完成未读、工作中。活动列表独立于系统通知。 |
| 平台和组织差异 | [官方说明](https://learn.chatgpt.com/docs/pets#send-appshots-to-your-pet)将 Appshot 直接交给宠物、画中画跟随宠物列为 macOS 能力。Windows 的 Appshot 打开主应用。[更新日志](https://learn.chatgpt.com/docs/changelog)还记录了组织可停用桌宠或只禁止创建。 |

### 可以扩展哪一层

| 入口 | 对接范围 |
| --- | --- |
| [本地宠物包](https://github.com/openai/skills/blob/main/skills/.curated/hatch-pet/references/codex-pet-contract.md) | `pet.json` 给出标识、名称、描述和图集路径。规范未定义菜单、服务器地址、点击回调或可执行代码字段。 |
| [插件清单](https://developers.openai.com/plugins/build/plugins)与 [MCP](https://learn.chatgpt.com/docs/extend/mcp) | 可通过本地 STDIO 进程或 Streamable HTTP 服务提供工具，例如查询信箱。需要实现工具适配，普通业务 REST 或 WebSocket 地址不能直接当作 MCP 服务。 |
| [Hooks](https://learn.chatgpt.com/docs/hooks) | 观察提交、请求审批、中断等会话事件。非托管 Hook 需审核和信任。事件表没有桌宠右键、拖动或收到另一只宠物动作的事件。 |
| [深层链接](https://learn.chatgpt.com/docs/reference/commands#pets) | `codex://pets/install` 从 HTTPS 图片地址启动安装流程，支持图集版本 1、2。另有打开会话或预填新对话的链接。文档未定义从 URL 触发动作的命令。 |

### 共享资源、远程工作与双人互动

- **同一形象。** [桌面端自定义宠物](https://learn.chatgpt.com/docs/pets#create-a-custom-pet)保存在本机，不自动同步至网页。网页端没有桌面浮窗和活动列表。当前会话提供的 ChatGPT Work Pets 工具契约另有分享与领养能力，`pets_share_pet` 分享名称、描述、图集快照，`pets_adopt` 生成独立副本。工具说明仅适用于该产品，未执行分享或领养。
- **同一用户多设备。** [Remote connections](https://learn.chatgpt.com/docs/remote-connections)需要同一账号、工作区及获授权的在线主机，允许继续主机上的工作，涉及该机的项目、聊天、插件和凭据。双人互动无需给对方远程工作权限。
- **不同用户互相触发动作。** 上述接口没有定义两位用户之间的配对、投递、离线补收、回礼或撤销协议。这些功能需要由业务客户端和服务器共同实现。

## 右键菜单如何增加

| 目标 | 方案 | 需要改动 |
| --- | --- | --- |
| 保留原生桌宠、原生 Quick Chat | 在花伴托盘提供互动菜单，按需增加只保留托盘的模式 | 托盘已存在。若隐藏花伴舞台，需另选来信提示方式，Codex 原生宠物不会代播 |
| 桌面只留一只宠物，右键直接寄信和接收动画 | 用花伴显示角色，隐藏原生浮层。需要同一形象时用[图集适配方案](codex-pets-integration.md)，菜单再加「打开 Codex」 | 花伴菜单和图集适配，原生 Quick Chat 仍属于 Codex，不能直接嵌进花伴 |
| 必须在原生宠物右键里插入项目命令 | 需要宿主提供菜单扩展点 | 当前没有查到受支持的注册方法。直接改发行包无法保证更新后可用，不作为部署方案 |

### 花伴自己的菜单入口

1. [canvas.tsx](../apps/desktop/canvas.tsx#L245) 捕获 `onContextMenu`，舞台发 `{ op: "menu" }`，经 [preload.ts](../apps/desktop/preload.ts#L6) 将结构化命令发给主进程。
2. [main.ts](../apps/desktop/main.ts#L549) 校验发件窗口和页面，[execute](../apps/desktop/main.ts#L292) 分派到 [contextMenu](../apps/desktop/main.ts#L176)。它暂停菜单期间的自动走动，调用 [Electron Menu](https://www.electronjs.org/docs/latest/api/menu) 的 `buildFromTemplate` 和 `popup`，关闭后释放菜单状态。
3. **新增命令主要改 [options()](../apps/desktop/main.ts#L86)。** 舞台和托盘共用模板，仅加到舞台时可分成 `options("stage")`、`options("tray")`。托盘需在状态变化时刷新。纯主进程回调无需新增渲染进程指令。
4. 现有「寄心意给 TA」按配对与中转能力显示，睡眠或勿扰时禁用。要加「快捷送花」，复用这个分支及点击时的配对复核，调用 `client.queue("flower", target)`。要加「回礼」，复用 [现有回礼处理](../apps/desktop/main.ts#L464)，提交前重新确认来信仍属于当前配对、已读、未回礼且未过期。模拟信件只走本机。

如果将来允许服务器下发菜单，建议只下发受支持动作的标识、排序和开关。客户端从 [wishes 与 responses](../packages/protocol.ts#L3) 选本地名称和处理函数。未知项忽略，断网回到本地模板。新增动作类型需要两端和中转共同支持，先协商能力，否则旧客户端可能拒绝解析整页信件。不接收脚本、任意 URL、命令或本地路径。

## 花伴与服务器如何互动

以下是当前实现，适用于已经配对的两台花伴。见 [部署说明](self-host.md)。

```text
A 右键送花 → A 本机发件箱 → HTTPS POST /v1/visits
                                      ↓
                           中转写入 visits 和 events
                                      ↓
                 A、B 收到 WSS /v1/stream 的 sync_needed
                                      ↓
                各自 GET /v1/sync?after=本机游标，核对信件
                                      ↓
                   A 播送出，B 播接收或仅保留来信
                                      ↓
            B 手动回礼 → POST /v1/visits/:id/reaction → 同步
```

- **双向但异步。** [中转](../apps/relay/server.ts#L307)按配对确定收件人，发送方和 `nonce` 共同去重。回礼按来信限制为一条。WebSocket 只提示重新拉取，消息正文和动作走 HTTP。A 的送出动画代表中转已收件，不能据此认定 B 在线、已播放或已读。
- **断线与重试。** [Sync](../apps/desktop/sync.ts#L268) 先将任务存到本机 SQLite，重试沿用原标识。接到提示后[按游标拉取](../apps/desktop/sync.ts#L350)，每页最多 50 条事件。桌面端另有[每分钟同步](../apps/desktop/main.ts#L612)。现有 [Local.apply](../apps/desktop/local.ts#L166) 保留 7 天信件，新来信或回礼在 2 分钟内才有自动播放资格。每页优先播放最后一条符合条件的来信，其余保留在信箱。
- **接收控制。** [自动播放](../apps/desktop/sync.ts#L81)受睡眠、勿扰、锁屏、全屏、低动态和收信偏好约束。[自动互动](../apps/desktop/sync.ts#L219)还要对方开启门牌，受 6、12 或 24 小时间隔限制。开放门牌不会披露对方在线状态。
- **数据范围。** 新中转以 `actionsOnly` 传动作类型和记录元数据。双方播放自己的角色，无需传桌面坐标、照片、项目路径或 Codex 对话。信件记录对中转可见。旧版共享素材路径另外保留。

### Codex 如何真正调用花伴

建议让 Codex 本地 MCP 工具调用花伴主进程，复用已配对客户端的发件箱，避免另建客户端兑换同一位置。由用户主动发起「给 TA 送花」时，工具先预览，再由用户确认发送。可先提供如下窄接口，名称为设计建议。

| 工具 | 职责 | 边界 |
| --- | --- | --- |
| `interaction_status` | 本机是否配对、能否收发、待发数量 | 不暴露对方在线信息、设备密钥或历史正文 |
| `preview_wish` | 在花伴本机预览指定心意 | 无外发 |
| `send_wish` | 确认后入队，向当前配对发送一次 | 固定动作白名单，确认绑定配对和一次性请求号。重试复用原发送记录 |

MCP 服务与主进程可用限当前用户的命名管道通信。由桌面客户端维持 WSS 和离线补收。来自 Codex 的工作事件默认只影响本机，不自动发给伴侣。原生 Quick Chat 在项目外启动，若从这里调用工具，应单独验证所用主机和工具可用性。全程不要求共享 OpenAI 账号。

## 多端实测和扩展边界

使用项目 `createRelay`、`Local`、`Sync`，在回环地址和临时 SQLite 下分别跑了邀请码配对、后台 A/B 配对两组实验。使用真实 HTTP 和 WebSocket，以回调记录动作，没有启动 GUI 或使用线上账户。

| 实验 | 观察结果 |
| --- | --- |
| A 送花，B 回抱，再次同步 | A 收到 `out-flower → in-cuddle`，B 收到 `in-flower → out-cuddle`。重复同步不重播。数据库有 1 条回礼、0 份角色版本 |
| B 离线，A 送茶，B 在 2 分钟内重开原资料 | B 信箱恢复到 2 封，仅新茶触发一次 `in-tea` |
| 后台申请新的 A 端连接码 | 兑换前 A1 仍可正常同步 |
| 新资料 A2 兑换 A 端连接码 | A1 的 WebSocket 关闭，后续同步返回 HTTP 401。A2 恢复 2 封信，刚发生过的 `in-cuddle` 在新资料上又播放一次 |

**为什么会重播。** [设备兑换](../apps/relay/server.ts#L95)会替换 A 的会话，[连接表](../apps/relay/server.ts#L471)每个用户只留一个 WebSocket。[本地判新](../apps/desktop/local.ts#L166)依赖该资料已有信件。新设备初次从游标 0 拉取时，本机没有之前播放过的记录。服务端写入去重和跨设备播放去重是两件事。可用 [portal.test.ts](../tests/portal.test.ts)、[visits.test.ts](../tests/visits.test.ts) 回归基础流程，表中的新设备重播来自额外的临时实验。

### 按需求选择改造

| 需求 | 当前状态 | 建议 |
| --- | --- | --- |
| A、B 各一台电脑，互送动作 | 已可用 | 直接用现有菜单和回礼。要让 Codex 发起互动，新增本机工具即可 |
| A 的笔记本和台式机同时在线，B 也可多设备 | 目前换机顶替 | [账户与设备](../apps/relay/db.ts#L22)分离，为每台设备单独签发、撤销会话。用户下保存多条设备连接，所有设备各自拉取。保留单设备替换语义，新增「添加设备」入口 |
| 同一方多端只有一台播动画 | 暂无跨设备协调 | 聚合已读与已播放记录时分开处理。首轮同步默认只恢复历史，为新动作指定主播放设备或短时领取权，按来信 ID 和送达／回礼阶段去重。自动互动也需指定执行端 |
| 两地同步击掌、一起跳舞 | 当前按到达时刻分别播放 | 单独增加短时邀请、接受、约定开始时间和超时状态，客户端估算服务器时差，过期降级为普通来信。保留睡眠、勿扰与拒绝权 |
| 三人以上群组 | [配对查询](../apps/relay/db.ts#L62)只返回一个对端 | 新增房间、成员、每位接收人的投递与回礼记录。明确退出与屏蔽规则，单独做协议版本协商 |

首版优先验证两个场景。其一，用户在 Codex 中明确要求送花，花伴确认后只生成一封信。其二，未启用任何 AI 能力时，双方仍可用原来的菜单收发。若只要这两项，现有中转协议已够用。多设备同时登录、多人房间和实时合拍应按实际需求分开实施。
