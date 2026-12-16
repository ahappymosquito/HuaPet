# 花伴 0.2.1 桌面效果验收

本次对照 [dsh-pet 41adc39](https://github.com/PC2005-cloud/dsh-pet/tree/41adc398ee51c7cd966e01f8d97a906c7a363199) 的桌面行为。完整检出位于本地 `.tmp/dsh-pet`，不随应用、源代码提交或便携包分发。使用 ffprobe 检查 `dsh-pet/assets/webm` 中全部 115 个 WebM，均为 VP9、640 × 360、24 fps，带 ALPHA_MODE=1 标志。没有运行上游程序或引入上游角色、视频、声音、代码及宿主功能。

花伴采用原创分层绘制，按时间相位驱动耳朵、视线、头、四肢、围巾与尾巴。内置角色支持 20 个日常动作、12 种串门心意及 4 种回礼。导入的单图支持整体运动和道具，只有带对应轨道的宠物包才有自定义的逐帧肢体动作。素材库规模、角色画风和实机帧率不作等同声明。

| 对照项 | 参考项目 Electron helper | 花伴实现与验收 |
| --- | --- | --- |
| 工作区移动 | sprite/motion.js、sprite/window-fit.js | 以脚底为物理中心，窗口随真实坐标移动。检查负坐标、四角、散步距离、关闭散步和重启落点 |
| 拖放与惯性 | sprite/input.js、sprite/tilt.js | 弹簧跟随、轻放、快速抛出、飞行倾角、边缘碰撞、落地形变和摩擦。30、60、120 Hz 积分测试均能停稳。跨屏拖动后在松手所在屏幕内反弹 |
| 点击与打断 | sprite/input.js、sprite/menu.js | 实心像素接管指针，按住期间锁定输入，支持取消、空中抓停和右键快捷菜单。控制器使用记录式窗口适配器验证 |
| 动作与睡眠 | sprite/playback.js、sprite/bubble.js | 休息与唤醒、随机动作不连续重复、来访优先于散步，主人与访客同框并自动迎送。只有用户操作才能寄出回礼 |
| 连续画面 | 透明动作片段 | 实际 Canvas 绘制路径按每秒 30 个时间点采样，每个动作检查从第 250 毫秒开始的连续一秒。要求至少 24 个不同帧、有足够不透明像素、四边无明显截断。两种角色共检查 256 个姿势关键帧 |

## 复现

在 Windows x64 的项目根目录运行以下命令。最后一项使用本机 FFmpeg 生成演示背景中的离屏录像。

```powershell
npm ci
npm run check
npm test
npm run make
npm run verify
npm run preview
ffprobe -v error -show_entries stream=nb_frames,width,height,duration,avg_frame_rate -of compact release/资料/预览/HuaPet-0.2.1-motion.mp4
```

本次 TypeScript 检查通过，15 项自动化测试通过。预览为 960 × 540、30 fps、24 秒、720 帧，已通过全片解码。开头演示自由行走与甩出回弹，随后是吹泡泡、读绘本和抛彩球，最后 8 秒演示双宠串门。测试输入由脚本提供，场景按时间切换，背景只用于预览。

## 仍需实机确认

按项目要求未启动或操控 Windows 图形应用。离屏测试覆盖 1、1.25、1.5 倍画布，无法据此断言真实多屏 DPI 切换、任务栏层级、全屏游戏避让、系统级鼠标穿透、托盘弹出位置或真实机器帧时间已通过。尚无两台实体电脑的联合验收结果。
