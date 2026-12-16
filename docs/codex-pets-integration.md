# 花伴与 Codex 桌宠接入调研

截至 2026-12-16，**建议保留花伴的噜噜和噜妹，先让它们提示本机 Codex 的工作进度**。用户提交任务后宠物敲键盘，请求审批时挥爪，收到回复后点菜单回到 Codex。现有窗口和动作都能复用，情侣中转无需改动。本文是调研方案，0.3.4 尚未实现联动。

如果只想换外观，可以把有使用权的宠物图集导入花伴，也可以把花伴角色导出给 Codex。公开的[桌面宠物包规范](https://github.com/openai/skills/blob/main/skills/.curated/hatch-pet/references/codex-pet-contract.md)只定义了元数据和图片，未提供注册脚本、添加菜单或订阅会话的字段。新交互建议在花伴实现。

## 桌宠怎样工作

后续的[本机安装包检查与多端实测](codex-pets-network.md)补充了右键菜单的实际定义、v2/v3 版本差异和双端投递行为。下文的动画行表适用于 v1 与 v2 的公共部分，v3 的帧数另有定义。

- **桌面端**。官方现将该功能列在 [ChatGPT 桌面端 Pets 指南](https://learn.chatgpt.com/docs/pets)中。[Codex app 更新日志](https://learn.chatgpt.com/docs/changelog)也记录了管理策略。Windows 和 macOS 可通过 `Settings → Pets` 选择宠物，用 `/pet` 切换悬浮显示。可拖动宠物，通过下方控件快速聊天、查看活动和打开会话。组织可禁用桌宠或限制创建。
- **状态选择**。多会话同时活动时，桌面端优先显示待用户处理（Needs input），其次是出错（Blocked）、完成未读（Ready）、执行中（Running）。活动列表与系统通知相互独立。启用系统的减少动态效果设置后改用静帧。[官方状态说明](https://learn.chatgpt.com/docs/pets#understand-pet-status)
- **公开实现的边界**。桌面规范明确 WebView 通过 CSS 背景位置切换图集中的格子。可查阅的 [Codex CLI 加载器](https://github.com/openai/codex/blob/main/codex-rs/tui/src/pets/model.rs)和[播放逻辑及测试](https://github.com/openai/codex/blob/main/codex-rs/tui/src/pets/ambient.rs)演示了另一种实现。终端按当前会话状态选动画，按已用时间和每帧时长取帧，重复收到同一状态时保持播放进度。CLI 的额外清单字段和播放策略不能直接视为桌面端承诺。
- **网页端**。网页聊天中的宠物没有桌面悬浮窗或活动列表。桌面自定义宠物保存在本机，不自动同步到网页。网页上传的 20 MiB 限制仅按[网页上传规则](https://learn.chatgpt.com/docs/pets#upload-a-custom-pet)理解。

## 本地宠物包和动画

按 [OpenAI 的 hatch-pet 规范](https://github.com/openai/skills/blob/main/skills/.curated/hatch-pet/references/codex-pet-contract.md)，每只宠物占一个 `$CODEX_HOME/pets/<pet-name>/` 子目录，未设置 `CODEX_HOME` 时使用 `~/.codex`。目录名用于识别宠物。把下列示例保存为 `pet.json`，与对应的 `spritesheet.webp` 放在同一目录，返回[桌面宠物设置](https://learn.chatgpt.com/docs/pets#create-a-custom-pet)刷新后选择。

```json
{
  "id": "huapet",
  "displayName": "花伴",
  "description": "陪你工作的桌面伙伴",
  "spritesheetPath": "spritesheet.webp"
}
```

公开基础规格为透明 PNG 或 WebP，整图 1536 × 1872，8 列 × 9 行，每格 192 × 208，无边距。按[官方动作与时长表](https://github.com/openai/skills/blob/main/skills/.curated/hatch-pet/references/animation-rows.md)逐行从第 0 列开始，共 57 帧，剩余 15 格必须全透明。下表时长单位为毫秒，乘号代表连续帧数。

| 行号 | 动作 | 用途 | 帧数 | 各帧时长 |
| --- | --- | --- | ---: | --- |
| 0 | `idle` | 待机，首帧兼作静态图 | 6 | 280、110、110、140、140、320 |
| 1 | `running-right` | 向右移动 | 8 | 120 × 7、220 |
| 2 | `running-left` | 向左移动 | 8 | 120 × 7、220 |
| 3 | `waving` | 招手 | 4 | 140 × 3、280 |
| 4 | `jumping` | 跳跃 | 5 | 140 × 4、280 |
| 5 | `failed` | 任务出错 | 8 | 140 × 7、240 |
| 6 | `waiting` | 等待回答或批准 | 6 | 150 × 5、260 |
| 7 | `running` | 专注工作，区别于左右移动 | 6 | 120 × 5、220 |
| 8 | `review` | 结果待查看 | 6 | 150 × 5、280 |

## 从其他应用打开桌面客户端

[官方深层链接文档](https://learn.chatgpt.com/docs/reference/commands#deep-links)列出了以下入口。查询参数值需逐个进行 URL 编码。

- `codex://new?prompt=<text>&path=<absolute-path>` 打开本地项目的新对话并预填内容，由用户确认发送。只需空白聊天时可用 `codex://threads/new`。
- `codex://threads/<thread-id>` 打开已知 ID 的本地会话。这个入口本身不提供会话列表或状态推送。
- `codex://pets/install?name=<name>&imageUrl=<https-url>` 在支持此功能的客户端打开宠物安装流程。图片地址必须是绝对 HTTPS URL，本地路径不能直接使用。链接允许指定 `spriteVersionNumber` 为 1（默认）或 2。睡衣版素材限本地使用，建议只走本地目录。

本机随附的 ChatGPT Work Pets 0.1.6 规范（`work-pets/0.1.6/references/sprite-sheet-contract.md`）另列出 v2 图集为 1536 × 2288，共 11 行、73 个有效格。新增两行表示 16 个注视方向。花伴导入时可按尺寸区分，先处理公共的前九行。桌面本地导出优先用上述九行规范，尚未验证该客户端从本地目录加载 v2 的行为。

## 首选方案：让花伴跟随本机任务

### 事件从哪里来

先为一个受信任的测试项目配置 `.codex/hooks.json`，在桌面端的 Settings → Hooks 审核。确认事件可用后再考虑用户级 `$CODEX_HOME/hooks.json`，避免两处重复注册。建议使用 [Codex 异步命令 Hooks](https://learn.chatgpt.com/docs/hooks)，只观察事件。处理器读取标准输入中的 JSON，短超时、静默退出，不返回审批决定，不修改任务。以下均为设计映射。

| 信号 | 花伴表现 | 含义与限制 |
| --- | --- | --- |
| `UserPromptSubmit` | 开始时播一次 `code`，保留忙碌标记 | 收到提交，后续可能被阻止 |
| `PermissionRequest` | `wave`，提示「去 Codex 看看审批」 | 即将请求权限，仅覆盖部分待输入场景。审批留在 Codex |
| `Stop` | `read`，提示「有回复了」 | 其他 Hook 可以要求续跑，无法确认成功或是否未读 |
| `Interrupt` / `SessionEnd` | 清除相应轮次或会话状态 | 手动中断和会话退出不播放庆祝动作 |

只要轮次结束提醒时，可评估 [`notify` 的 `agent-turn-complete`](https://developers.openai.com/codex/config-advanced/)。它只覆盖一种事件，且参数可能带有对话正文。不要替换已有通知配置。若需要可靠区分成功、失败、中断，或在花伴内直接发起对话，可用 [Codex App Server](https://learn.chatgpt.com/docs/app-server) 的标准输入输出协议，针对花伴管理的会话处理 `thread/status/changed`、`turn/started` 与 `turn/completed`。最后一个事件的 `turn.status` 给出 `completed`、`failed` 或 `interrupted`。另起进程不能假定会订阅现有桌面客户端的全部对话。

审批提醒建议短暂显示。[事件字段表](https://learn.chatgpt.com/docs/hooks#permissionrequest)在 `PostToolUse` 中列出了 `tool_use_id`，在 `PermissionRequest` 中没有保证提供同一字段。同一轮并发调用同名工具时，不能凭工具名断定哪条审批已经解决。

### 花伴要改哪里

1. **本机接收。** 新增轻量 Hook 处理器和主进程接收模块，建议走仅当前 Windows 用户可访问的命名管道。只转发事件枚举、会话和轮次标识、时间。用 Zod 校验，限制消息长度，花伴未运行就丢弃。不记录提示词、命令、回复、项目路径，不读取会话日志，不进入情侣信箱或中转。
2. **排队和消重。** 每个会话按轮次维护状态。重复事件不重播，旧轮次的结束不清除新轮次，过期状态自动回收。多任务时优先展示待处理项。Hook 不能完整识别官方四种状态，缺少明确失败事件时不显示「失败」。
3. **复用舞台。** [main.ts](../apps/desktop/main.ts) 已有透明置顶窗、菜单及 `play`。在 [desktop.ts](../apps/desktop/desktop.ts) 增加低优先级入口，先检查勿扰、睡眠、隐藏、拖拽、运动与当前动作占用。现有 `Desktop.action` 会停止移动并覆盖忙碌时限，直接调用可能打断来信。[runtime.ts](../apps/desktop/runtime.ts) 的 `code` 只持续 5.6 秒，长任务应单独保存状态。通过 [model.ts](../apps/desktop/model.ts) 和 [canvas.tsx](../apps/desktop/canvas.tsx) 展示固定提示，低动态时保留静态提示。保留单击摸头、爪印读信。
4. **跳转和开关。** 在偏好中加默认关闭的「跟随 Codex」，右键提供「新建对话」和「返回任务」。只由主进程构造固定的深层链接，确认事件标识对应本地 thread ID 后再开放精确跳转。未注册协议时给出提示，不自动发送消息。关闭联动时清空状态。

### 如何再加一个功能

例如想在 Codex 中说「让噜噜弹吉他」，可以加一个[本机 STDIO MCP 服务](https://developers.openai.com/codex/mcp/)，只提供 `play_motion`。参数限定为 [tricks](../apps/desktop/model.ts) 中允许的动作名，通过同一条本机管道请求播放 `guitar`，舞台忙时返回忙碌。这样既能主动点播，也不用把发信、配对或任意命令暴露为工具。

若要新增「检查代码」动作，先在 [model.ts](../apps/desktop/model.ts) 登记动作、分组和图标，在 [runtime.ts](../apps/desktop/runtime.ts) 定义时长和姿势，在 [behavior.ts](../apps/desktop/behavior.ts) 配气泡，按需在 [props.ts](../apps/desktop/props.ts) 画放大镜。只想在任务中触发时，要从 `quietMotions` 排除，否则会进入日常随机表演。最后补[动作测试](../tests/animation.test.ts)和[离屏绘制测试](../tests/paint.test.ts)。

## 外观互转怎么做

**Codex → 花伴。** [现有导入器](../packages/petpack.ts) 将普通图片视为单帧并裁透明边。[宠物包协议](../packages/protocol.ts) 只接受横排的 `idle / walk / wave / happy` 四条轨道，每条一个固定帧率。[绘制函数](../apps/desktop/paint.ts) 按朝向镜像并为缺失动作回退到待机。可以仿照 [WebM 转包脚本](../scripts/webm.ts) 用 Sharp 按行切条，保留统一脚底锚点，以 `帧数 × 1000 / 行总毫秒数` 近似帧率。用现有 `importFile` 回读检验，保留 10 MiB 等约束，不覆盖已有文件。

| 花伴轨道 | 取图行 | 横条尺寸 | 取舍 |
| --- | --- | --- | --- |
| `idle` | 0 | 1152 × 208 | 保留总周期，眨眼与停顿节奏会变 |
| `walk` | 1 | 1536 × 208 | 用镜像向左，不保留非对称细节 |
| `wave` | 3 | 768 × 208 | 只取前四格 |
| `happy` | 4 | 960 × 208 | 用跳跃近似，需检查花伴额外位移是否导致跳得过高 |

若要完整保留工作、等待、出错、查看和独立左右跑，建议新增本地专用图集渲染分支，按行、累计帧时长和朝向取格，避免二次镜像或位移。现有 `code` 对应 `type` 姿势，自定义四轨角色会回退到 `idle`，所以联动首版优先用内置角色。

**花伴 → Codex。** 参考 [离屏预览](../scripts/preview.ts)，用 [角色绘制逻辑](../apps/desktop/companion.ts) 按上表时间采样。用 `code`、`wave`、`read` 表达工作、等待和查看，另补失败表情。统一比例、基线和透明留白，去掉气泡、信物、桌面阴影，校验 57 个有效格及 15 个空格后生成新目录。导出只带画面，拖甩、睡眠和双人互动仍由花伴负责。

## 验证范围

- 在内存中生成九行与十一行两组透明 WebP 测试数据，各有效格放不同的像素标记。两组直接经 `importFile(data, false)` 均只得到一帧。分别截取第 0、1、3、4 行封装成 ZIP，再经 `importFile(data, true)` 回读，四轨共 23 帧的尺寸和像素顺序全部匹配。给现有轨道增加 `waiting` 时校验拒绝。此实验只验证数据通路，未新增转换工具。
- 未修改 Codex 设置、安装宠物或启动桌面窗口。开发时应再测真实 Hook 到达顺序、重复与中断、双会话竞争、协议不可用、花伴退出、勿扰和来信抢占，并检查无对话正文进入日志或中转。
