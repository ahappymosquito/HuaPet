# 噜噜和噜妹的透明待机与逐帧动作

## 提起与玩具跨跳

左键按住约 240 毫秒或拖动即可提起。草莓裤噜噜使用第一版收爪、垂腿、偶尔眨眼的悬挂姿势。短拖快甩的速度门槛为每秒 520 像素，拖满 480 毫秒后提高到 760。松手前停顿超过 85 毫秒则放在手边。甩出后落到工作区底部，逐次减低地弹三下。

内置角色可从「玩耍 → 跨跳」开始一段 8.26 秒的玩具跨跳，也会在空闲且头顶空间足够时自行开演。三次跃起依次越过毛线球、草莓软垫和星星，最后和小兔一起跳。[互动图集](../apps/desktop/art/play.webp)共三列七行，[分镜](../apps/desktop/play-poses.ts)计算抓点、关节和玩具轨迹。其他内置衣服沿用自己那套角色帧。自定义待机或跳跃保留原有绑定。

## 草莓裤噜噜的待机和 Codex 动作

在「装扮」选中噜噜和草莓裤。选角舞台挥爪 3 秒后播放待机，桌面和小窝空闲时直接播放。想连续看几轮，在「导入与动作 → 预览动作」选「待机」。噜噜沿用[双人原画](../apps/desktop/art/pair.png)左侧的暖金色绒毛、橘色口鼻和三分之四侧脸。它会眨眼、转头、歪头微笑，再回到开场的角度。

这套待机使用 [512 × 512 透明 VP9 WebM](../apps/desktop/art/berry-idle.webm)，10 秒、30 fps。桌面和小窝为它预留约 10 秒再自动挑选日常动作，走动、拖拽、互动和任务仍可随时打断。窗口隐藏时暂停，切换素材时释放上一个解码器。对应槽位的自定义横条、图集和宠物包仍优先，开启减少动态时保持静止。其他装扮继续使用原图集。

在「配对 → Codex 联动 → 预览任务提醒」可以依次看完四个动作，共 16.4 秒。四段均为 384 × 384、30 fps。

| 提醒 | 动作 | 时长 | 自定义槽位 |
| --- | --- | ---: | --- |
| 处理中 | [双爪轮流敲键，中途停下看屏幕](../apps/desktop/art/berry-running.webm) | 5.6 秒 | running |
| 等你回复 | [歪头抬爪，旁边浮出三个圆点](../apps/desktop/art/berry-input.webm) | 2.6 秒 | waiting |
| 请确认审批 | [抬爪连挥，爪边亮起提示线](../apps/desktop/art/berry-waiting.webm) | 2.6 秒 | waiting |
| 有回复 | [低头看绘本，跟随翻页移动视线](../apps/desktop/art/berry-review.webm) | 5.6 秒 | review |

[播放器](../apps/desktop/companion-video.ts)在首帧检查透明背景和角色中心。换片时短暂保留上一帧，解码失败则回到图集。短片在构建时嵌入本地 ui.js，沿用现有签名文件清单，直接绘制到角色的 Canvas，不叠加第二次呼吸和点头。

### 重新制作透明短片

[离屏渲染脚本](../scripts/berry-idle.mjs)用原画贴合头部、口鼻、身体和果实曲面。[任务动作脚本](../scripts/berry-tasks.mjs)编排眼神、短爪、键盘和绘本。修改脚本后，在仓库根目录运行以下命令。编码需要带 libvpx 的 FFmpeg，常规构建直接使用仓库内已编码的素材。

```powershell
$frames = @{ idle = 300; running = 168; input = 78; waiting = 78; review = 168 }
foreach ($slot in $frames.Keys) {
  node scripts/berry-idle.mjs $slot
  if ($LASTEXITCODE) { throw "渲染失败 $slot" }
  $crf = if ($slot -eq "idle") { 16 } else { 29 }
  ffmpeg -n -framerate 30 -i ".tmp/berry-$slot/%03d.png" -frames:v $frames[$slot] -c:v libvpx-vp9 -pix_fmt yuva420p -row-mt 1 -threads 6 -b:v 0 -crf $crf -deadline good -cpu-used 2 -auto-alt-ref 0 -g 90 -an ".tmp/berry-$slot.webm"
}
```

待机序列只包含第 0 至 299 帧，避免首帧在接缝处重复。校验新片透明通道、边距、脚底线与签名包大小后，替换 `apps/desktop/art/berry-对应动作.webm`，重新构建并重启桌面端。

## 角色参考

[水豚噜噜百科](https://zh.wikipedia.org/wiki/水豚噜噜)和[角色授权资料](https://www.ip365x.com/ip/info/1849)可用来核对黄色水豚、头顶橘子、性格平和、喜欢泡澡等特征。[公开短片的评论](https://www.douyin.com/video/7626549143112929215)中能看到“恶霸西瓜噜”的称呼。未找到权威的三套内裤性格对照表，花伴按用户提供的床边、街头和合照三张图设计角色，采用用户指定的西瓜噜爱使坏设定。

- 橙裤噜仰头望向头顶的橘子，张大嘴打哈欠，闭眼缓一会儿。
- 草莓噜歪头看人，脸颊泛红后捧脸送飞吻。保留白底红草莓。
- 西瓜噜穿绿腰边西瓜裤。先斜眼偷瞄，再转头露出坏笑，捂嘴笑过才站好。跳跃时多蹦一次。
- 噜妹穿粉色草莓裙，戴有嫩芽的荷叶帽。先抬眼，歪头露出圆口惊讶表情，再捧脸笑开。

## 选角与配色

选角页选中角色后，先用 3 秒挥爪、眨眼、收手，再进入待机。草莓裤短片持续循环，使用图集的角色每两轮 6.4 秒待机后重播挥爪。候选角色只做待机。舞台按经过时间取样，最高每秒绘制 60 次。切换服饰、角色或重播时保留上一帧并过渡 180 毫秒。点击角色或聚焦后按左右方向键切换，再次点选可重播。

「宠物名字」直接输入，默认是「噜噜」和「撸妹」。输入法组词结束后停顿 350 毫秒保存，回车或移开焦点立即生效。按 Esc 取消尚未保存的输入。清空再按回车可恢复内置默认名。

进入装扮页时，角色待机与桌宠共用 HuaPet 的「减少动态效果」偏好。Windows 关闭系统动画时仍可播放角色动作。舞台左上角可以临时暂停或播放，不改桌宠设置。重新进入装扮页时恢复应用偏好。

换角色会分别记住本机的服装、名字、脚底锚点和动作横条。沿用原有分享规则，更换角色、改名或移动锚点会清除当前共享版本和自动来信计划，单独换服装不会。

[婚礼玩偶](https://lululumi.store/zh-hans/products/lulu-lumi-wedding-doll-set-10cm)和[圣诞礼盒](https://lululumi.store/zh-hans/products/lulu-lumi-xmas-doll-full-set-10cm)提供了两种造型参考。花伴用原有的草莓裙做了雪绒白和冬青红两种配色，没有引入商品图片。三色共用噜妹的 180 张原画和 24 张程序补帧。[绘制器](../apps/desktop/companion.ts)按原画坐标和布料颜色限制换色区域，更新图集时需一起检查帽檐、手持道具和裙摆边缘。自定义横条按导入原色播放。

### 舞台背景

在选角舞台右上角点「换背景」选择 JPG、PNG 或 WebP 静态图片（最大 10 MiB、3200 万像素）。程序按照片方向居中裁成 2∶1，清除元数据后保存在本机。取消选择或导入失败会保留当前背景。点击还原图标恢复默认舞台，不影响小窝和桌面。

[空舞台](../apps/desktop/art/theatre.webp)用内置 ImageGen 生成，转为 WebP 后在构建时嵌入 CSS。聚光灯、脚下的光圈和姓名由界面叠加。生成提示词如下。

```text
Use case: stylized-concept
Asset type: production 2:1 landscape game background plate, edge-to-edge, no UI.
An empty miniature toy theatre stage for a cozy plush-animal character selection screen. Straight-on frontal view, slight look down at the floor. Symmetrical composition with lush berry-red velvet curtains pulled to the extreme left and right edges, tied with small golden cords, just a shallow scalloped velvet valance along the very top. A small handful of charming padded gold stars and a tiny crescent moon dangling by threads near the upper corners. Behind is a soft dark muted midnight indigo blue cloth backdrop with a sparse scattering of little golden pinprick stars, very soft atmospheric bokeh. Floor starts at 64 percent height and extends to bottom edge, a single broad smooth continuous empty caramel wooden stage floor with subtle plank lines, softly lit, soft reflections, darker towards bottom. The middle 76 percent wide is quiet and open, intentionally empty for two large toy characters to be added later. Beautiful premium 3D miniature diorama, tactile fabric, magical warm rim light, rich shadows, soft diffuse ambient light. Restrained detailing, crisp, cinematic. NO spotlight beams, NO light pools (these will be added dynamically), NO pedestals or steps, no stand, no props on the floor, no characters, no audience, no letters, no logo, no text, no borders. Wide image 2048x1024.
```

## 画下一套动作

先画全身起势、动作顶点和收势，再补中间的姿势。以躲猫猫为例，双手抬起、遮眼、睁一只眼偷看、再次遮眼、摊手、笑出声。转圈需要正面、斜侧、侧面和背面的完整轮廓。保持同一镜头、脚底线、光源和衣料。读绘本时让视线落在文字上，翻页时先抬手再抬头。单帧留透明边距，特别检查帽芽、鱼线、画架和鼓槌。

自己导入请按[横条或 Codex 图集规范](pet-authoring.md)导出。单个动作只需一条同尺寸透明横排，长停顿可以重复同一格。下面的布局专供内置角色，不能把整张内置图集当作 Codex 图集导入。

## 内置图集

[frames.png](../apps/desktop/art/frames.png) 每格 176 × 176 像素，共 24 列、30 行。每行按橙裤、草莓、西瓜、噜妹排列，每套占连续六格。列序与 [outfits](../apps/desktop/artwork.ts) 对应，改顺序时需同步移动整组图片。

| 行号（从 0 起） | 每行的内容，按顺序列出 |
| --- | --- |
| 0–5 | 待机、挥爪、跳跃、走路、电脑、绘本 |
| 6–11 | 转圈、鞠躬、躲猫猫、打盹、拥抱和飞吻、扭扭舞 |
| 12–17 | 西瓜、面条、奶茶、饼干、吉他、小鼓 |
| 18–23 | 耳机、相机、爆米花、被子、温泉、泡泡 |
| 24–29 | 魔杖、风车、画画、钓鱼、滑板、篮球 |

[播放表](../apps/desktop/companion.ts)中 `row(8, "01112211333344555")` 表示取第 8 行，按字符串从左到右播放。每个数字指这一套的第 0 到 5 格，连续重复会延长停顿。同一排可以通过不同顺序、时长和次数组合出其他动作。所有角色姿势均在本地预先画好。桌面仍计算整只角色的移动和落点，并独立绘制跳绳、风筝、蝴蝶、抛球、互动信物和提示气泡。

## 日常与 Codex 动作补帧

[补帧脚本](../scripts/poses.ts)在构建和离屏预览时，按头部转角、点头幅度、爪部及迈步位置生成每套 24 格补帧。四套合计新增 96 格。原始图集保持不变，构建后的 `dist/costume.png` 为 24 列、34 行。每套的新增帧编号如下。

| 动作 | 补帧编号 | 不同姿势数 | 播放场景 |
| --- | --- | ---: | --- |
| `idle` | 180–185 | 12 | 待机、选角 |
| `walk` | 186–191 | 12 | 散步、小跑 |
| `wave` | 192–195 | 10 | 挥爪、选角、Codex 等待输入或审批 |
| `code` | 196–199 | 10 | 敲键盘、Codex 提交任务 |
| `read` | 200–203 | 10 | 读绘本、Codex 有回复 |

播放表中的大写字母从该动作的补帧起点依次取格。例如行走的 `0A1B2C3D4E5F` 交替播放原画和补帧，最后一格接回第一格。修改原画时同步核对补帧脚本中的关节位置。自定义横条和导入图集仍按各自时序播放。

## 刷新率与动作节拍

桌面和小窝使用 `requestAnimationFrame` 的时间戳，按经过的毫秒数推进动作，走路按实际位移推进。每次刷新都计算呼吸和重心变化。待机在换格前后各 36 毫秒内按权重混合，挥爪、敲键盘和读绘本按单拍时长缩短混合窗口，每侧最多 36 毫秒。其他动作沿用每侧 24 毫秒，行走将这段时间换算成对应的步幅。「减少动态效果」保留静态角色。

更换原画后运行 `npm run check`、`npm test` 和 `npm run preview:wardrobe`。离屏测试模拟 60、120、144、165 和 240 Hz，检查待机、挥爪、敲键盘的连续画面，另测换格幅度和身体透明度。预览视频的 60 fps 是输出采样率，实际桌面帧率取决于系统调度和显示器。重新构建并重启桌面端即可载入新图集。
