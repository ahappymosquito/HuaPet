// 串门权限、阶段提示与按场次区分合影的离线演示时间线。按邀请记录区分访客和主人的角色。
import type { OutingState, outingAction } from "../../packages/protocol";
import { castPet, guestPet, type LocalPet } from "./artwork";
import type { Snapshot } from "./model";

export function visitActors(
  s: Pick<Snapshot, "pet" | "closet" | "outing" | "demo">,
): { pet: LocalPet; visitor?: LocalPet } {
  const current = s.outing?.current;
  if (!current?.host || current.phase !== "away") return { pet: s.pet };
  const other = () => castPet(s, s.pet.skin === "plum" ? "citrus" : "plum");
  if (s.demo) return { pet: other(), visitor: s.pet };
  return {
    pet: s.pet,
    visitor: current.guest ? guestPet(current.guest) : other(),
  };
}
export const modes = {
  off: "暂不接待",
  ask: "每次询问",
  allow: "空闲时自动接待",
};
const labels = {
  invite: "去好友家串门",
  accept: "请进",
  decline: "婉拒",
  gift: "送花带回家",
  sendHome: "送客",
  recall: "召回桌宠",
};
type Action = (typeof outingAction.options)[number];
export function journey(t?: OutingState) {
  const v = t?.current;
  let hint = "",
    actions: Action[] = [];
  if (v?.phase === "pending") {
    hint = v.host ? "好友想来串门" : "等好友开门";
    actions = v.host ? ["accept", "decline"] : ["recall"];
  } else if (v?.phase === "away") {
    hint = v.host ? "好友来做客了" : "正在好友家，可从托盘召回";
    actions = v.host ? ["gift", "sendHome"] : ["recall"];
  } else if (t) {
    hint =
      v?.phase === "gift"
        ? v.host
          ? "已经送花道别"
          : "带着花回来了"
        : v?.phase === "ended"
          ? "串门已结束"
          : "好友 · " + modes[t.peerMode];
    if (t.peerMode !== "off") actions = ["invite"];
  }
  return {
    hint,
    buttons: actions.map((action) => ({ action, label: labels[action] })),
    away: v?.phase === "away" && !v.host,
    visitor: v?.phase === "away" && v.host,
    key: v ? [v.id, v.phase, v.host].join("/") : "",
  };
}
export function demoOuting(
  start: number,
  now: number,
): OutingState | undefined {
  const age = now - start;
  if (!start || age < 0 || age >= 12000) return;
  return {
    now,
    mode: "off",
    peerMode: "ask",
    gifts: 0,
    current: {
      id: "demo-" + start,
      phase: age < 1500 ? "pending" : age < 8500 ? "away" : "gift",
      host: age >= 3500 && age < 8500,
      expires: start + 12000,
    },
  };
}
