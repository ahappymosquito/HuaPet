// 管理安静时的动作池、睡眠和本地气泡，不发起网络请求。
import { tricks, type Motion } from "./model";
import { wishes, responses } from "../../packages/protocol";
// 每个舞台独立洗牌，完整轮转后再重排。跑动由桌面控制器单独调度。
export const quietMotions = (
  Object.keys(tricks) as (keyof typeof tricks)[]
).filter((m) => m !== "zoom");
export function idleDeck(random = Math.random) {
  const queue: (keyof typeof tricks)[] = [];
  let previous: keyof typeof tricks | undefined;
  return () => {
    if (!queue.length) {
      queue.push(...quietMotions);
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      if (queue[0] === previous) [queue[0], queue[1]] = [queue[1], queue[0]];
    }
    previous = queue.shift()!;
    return previous;
  };
}
const lines: Partial<Record<Motion, string>> = {
  ...wishes,
  ...responses,
  ...tricks,
  bath: "泡一会儿就好",
  quilt: "再赖五分钟…",
  noodle: "呼噜呼噜！",
  melon: "中间那口给你",
  milk: "最后一颗珍珠",
  corn: "嘭，又开花啦！",
  drum: "咚哒咚哒！",
  guitar: "为你弹一曲",
  camera: "看镜头，笑一个！",
  paint: "雨过天晴啦",
  windmill: "起风了",
  butterfly: "等等我！",
  fishing: "有鱼上钩啦",
  basket: "再来一个",
  rope: "一二，起跳！",
  skate: "滑过来啦",
  wave: "嗨，看这边！",
  pat: "再摸一下嘛",
  sleep: "眯一会儿…",
  wake: "睡饱啦！",
  juggle: "一、二、三！",
  read: "再翻一页",
  munch: "咔嚓！",
  code: "认真敲两下",
  bubbles: "呼——",
  magic: "看我的！",
  kite: "有风啦",
  sneeze: "阿嚏！",
  heart: "给你一颗心",
  rain: "一起躲雨吧",
  star: "星星送给你",
  flower: "刚摘的小花",
};
export function hintFor(m: Motion) {
  return lines[m] ?? "";
}
