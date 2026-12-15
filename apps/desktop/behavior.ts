// 管理安静时的动作池、睡眠和本地气泡，不发起网络请求。
import { tricks, type Motion } from "./model";
import { wishes, responses } from "../../packages/protocol";
const pool: Motion[] = [
  "stretch",
  "peek",
  "bow",
  "listen",
  "wave",
  "sneeze",
  "read",
  "munch",
  "code",
  "juggle",
  "bubbles",
  "wiggle",
];
export function chooseIdle(previous: Motion, random = Math.random) {
  const available = pool.filter((k) => k !== previous);
  return available[Math.floor(random() * available.length)];
}
const lines: Partial<Record<Motion, string>> = {
  ...wishes,
  ...responses,
  ...tricks,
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
  enter: "我来串门啦",
  leave: "下次见！",
  heart: "给你一颗心",
  rain: "一起躲雨吧",
  star: "星星送给你",
  flower: "刚摘的小花",
};
export function hintFor(m: Motion) {
  return lines[m] ?? "";
}
