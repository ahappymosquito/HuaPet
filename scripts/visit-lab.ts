// 仅供离屏实验。模拟串门菜单与双端画面时序，使用测试配对的打招呼、回信事件。
import type { MenuItemConstructorOptions } from "electron";
import type { Letter } from "../packages/protocol";

export function hookMotion(event: string) {
  if (event === "UserPromptSubmit") return "code";
  if (event === "Stop") return "wave";
  return "idle";
}

// 由用户点击后发起。Hook 本身无权寄信或让宠物离开。
export function visitMenu(available: () => boolean, send: () => void) {
  return {
    label: "去好友家串门",
    enabled: available(),
    click: () => {
      if (available()) send();
    },
  } satisfies MenuItemConstructorOptions;
}

export class VisitLab {
  private departed?: number;
  private homeward?: number;
  private gift = false;
  constructor(
    private pair: string,
    private nonce: string,
  ) {}

  // 实验在同一个进程中观察两个客户端。只在好友端确实收到邀请后进入离家状态。
  observe(side: "host" | "guest", letter: Letter, now: number) {
    if (
      letter.pair !== this.pair ||
      letter.nonce !== this.nonce ||
      letter.kind !== "bell" ||
      letter.automatic ||
      this.homeward !== undefined
    )
      return;
    if (side === "host" && letter.incoming && !letter.answer)
      this.departed ??= now;
    if (
      side === "guest" &&
      !letter.incoming &&
      letter.answer === "thanks" &&
      this.departed !== undefined &&
      now >= this.departed &&
      now - this.departed < 30000
    ) {
      this.homeward = now;
      this.gift = true;
    }
  }

  frame(now: number) {
    const start = this.departed;
    if (start === undefined || now < start)
      return { phase: "home", ms: now, gift: false } as const;
    const end = this.homeward ?? start + 30000;
    if (now < end)
      return { phase: "visiting", ms: now - start, gift: false } as const;
    return { phase: "returned", ms: now - end, gift: this.gift } as const;
  }
}
