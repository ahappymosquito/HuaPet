// 侧栏身份、双人在线状态、实时桌宠设置、配对信箱中的永久私信和快捷表情。
import { presenceLabel, together } from "./attention";
import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Heart,
  Send,
  Settings2,
  Mail,
  Pencil,
  UserRound,
  UserRoundPlus,
} from "lucide-react";
import {
  messageLimit,
  countChars,
  workStates,
  profile,
  newMessage,
} from "../../packages/protocol";
import type { Bridge, Command, Snapshot } from "./model";

type Props = {
  s: Snapshot;
  run: (command: Command, message?: string) => ReturnType<Bridge["run"]>;
};
export function peerName(s: Snapshot) {
  return s.pair ? s.peerProfile?.name || "伙伴" : "待配对";
}
export function PairPresence({
  s,
  toPair,
}: {
  s: Snapshot;
  toPair: () => void;
}) {
  const online = together(s);
  const me = s.profile?.name || "我";
  const partner = s.pair ? peerName(s) : "伙伴";
  const status = !s.pair
    ? "待连接"
    : online
      ? "双方在线"
      : s.push
        ? "伙伴离线"
        : "连接已断开";
  const label = "双人配对 · " + me + " 与 " + partner + " · " + status;
  return (
    <button
      type="button"
      className="pair-presence"
      data-online={online}
      onClick={toPair}
      title={label}
      aria-label={label}
    >
      <span className="pair-member">
        <span className="pair-avatar" aria-hidden="true">
          <UserRound />
        </span>
        <span className="pair-name">{me}</span>
      </span>
      <span className="pair-link" aria-hidden="true">
        <Heart />
      </span>
      <span className="pair-member">
        <span className="pair-avatar" aria-hidden="true">
          {s.pair ? <UserRound /> : <UserRoundPlus />}
        </span>
        <span className="pair-name">{partner}</span>
      </span>
      <span className="pair-status" aria-live="polite">
        {status}
      </span>
    </button>
  );
}
export function peerStatus(s: Snapshot) {
  return s.peerProfile && s.peerProfile.status !== "unset"
    ? workStates[s.peerProfile.status]
    : "";
}
export function Identity({ s, run }: Props) {
  const saved = s.profile?.name ?? "";
  const [name, set] = useState(saved);
  const [error, warn] = useState("");
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function close(e: MouseEvent) {
      if (menu.current?.open && !menu.current.contains(e.target as Node))
        menu.current.open = false;
    }
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  useEffect(() => set(saved), [saved]);
  const status = s.profile?.status ?? "unset";
  function apply() {
    const value = name.trim();
    if (!profile.shape.name.safeParse(value).success) {
      warn("请用 18 字以内的昵称");
      return;
    }
    set(value);
    warn("");
    if (value !== saved) void run({ op: "profile", patch: { name: value } });
  }
  return (
    <details className="identity" ref={menu}>
      <summary title="修改我的昵称和状态">
        <img src="./icon.png" width="34" height="34" alt="" />
        <span>
          <strong>{saved || "HuaPet"}</strong>
          <small>{status === "unset" ? "设置状态" : workStates[status]}</small>
        </span>
        <Pencil size={14} />
      </summary>
      <section>
        <label>
          我的昵称
          <input
            maxLength={18}
            placeholder="起个昵称"
            value={name}
            onChange={(e) => set(e.target.value)}
            onBlur={apply}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing)
                e.currentTarget.blur();
              if (e.key === "Escape") {
                set(saved);
                warn("");
              }
            }}
          />
        </label>
        {error && <small role="alert">{error}</small>}
        <label>
          我的状态
          <select
            value={status}
            onChange={(e) =>
              void run({
                op: "profile",
                patch: { status: profile.shape.status.parse(e.target.value) },
              })
            }
          >
            {Object.entries(workStates).map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <small>
          {s.pair && !s.messages
            ? "中转升级后才能同步资料。"
            : "配对后对方可见。Codex 任务只留在本机。"}
        </small>
        <button
          onClick={(e) =>
            e.currentTarget.closest("details")?.removeAttribute("open")
          }
        >
          收起
        </button>
      </section>
    </details>
  );
}

const toggles = [
  ["autoStart", "开机自启", "登录 Windows 后自动启动桌宠。"],
  [
    "previewMessages",
    "桌面显示私信内容",
    "开启后，噜噜挥手再显示简短预览，旁人也可能看到。",
  ],
  ["hideFullscreen", "全屏时隐藏", "关闭后，普通全屏窗口上也会保留桌宠。"],
  ["roam", "桌面散步", "在当前屏幕走走停停，靠近鼠标时停下。"],
  ["inertia", "抛掷和回弹", "轻放停在手边，快速甩出时沿惯性弹跳。"],
  ["bubbles", "心情气泡", "动作和来访时偶尔说一句。"],
  ["door", "自动播放来信", "关闭后只显示未读爪印。"],
  ["dnd", "勿扰", "隐藏桌宠，信箱照常收信。"],
  ["reduced", "减少动态效果", "暂停表演和散步，保留静态提示。"],
] as const;

export function Personalization({ s, run }: Props) {
  const p = s.prefs;
  const size = p.autoSize ? (s.desktopSize ?? p.size) : p.size;
  const [drag, setDrag] = useState<number>();
  const apply = (patch: Partial<Snapshot["prefs"]>) =>
    run({ op: "preferences", patch });
  return (
    <>
      <section className="size-setting">
        <div className="row">
          <div>
            <h2>桌宠大小</h2>
            <small>
              {p.autoSize
                ? "随当前屏幕调整，拖动可手动设置。"
                : "手动大小在各屏幕保持一致。"}
            </small>
          </div>
          <button
            aria-pressed={p.autoSize}
            onClick={() => apply({ autoSize: !p.autoSize, size })}
          >
            跟随屏幕
          </button>
        </div>
        <label className="line">
          <small>小</small>
          <input
            type="range"
            aria-label="桌宠大小"
            min="80"
            max="240"
            value={drag ?? size}
            onChange={(e) => {
              const value = +e.target.value;
              setDrag(value);
              void apply({ size: value, autoSize: false }).finally(() =>
                setDrag((last) => (last === value ? undefined : last)),
              );
            }}
          />
          <small>大</small>
          <strong>{drag ?? size} px</strong>
        </label>
      </section>
      <details className="fold">
        <summary>
          <Settings2 size={19} />
          个性化配置
          <ChevronDown size={18} />
        </summary>
        <label className="row">
          心意从哪边来
          <select
            value={p.side}
            onChange={(e) =>
              apply({ side: e.target.value === "left" ? "left" : "right" })
            }
          >
            <option value="left">左边</option>
            <option value="right">右边</option>
          </select>
        </label>
        {toggles
          .filter(
            ([k]) => !s.linux || (k !== "autoStart" && k !== "hideFullscreen"),
          )
          .map(([k, title, desc]) => (
            <label className="row" key={k}>
              <span>
                {title}
                <small>{desc}</small>
              </span>
              <input
                type="checkbox"
                checked={p[k]}
                onChange={(e) => apply({ [k]: e.target.checked })}
              />
            </label>
          ))}
      </details>
    </>
  );
}
const replies = ["收到啦", "忙完找你", "记得喝水", "想你了"];
const emoji = ["❤️", "🥰", "🤗", "💪", "☕", "🌻"] as const;
export function Mailbox({
  s,
  run,
  focus,
  toPair,
  opened,
}: Props & { focus: number; toPair: () => void; opened?: string }) {
  const [text, set] = useState("");
  const editor = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus && editor.current) {
      editor.current.scrollIntoView({ block: "center" });
      editor.current.focus();
    }
  }, [focus]);
  const selected = s.mail.find((m) => m.id === opened && m.incoming && m.text);
  const status = peerStatus(s);
  const sending = useRef(false);
  const send = async (value: string, clear = false) => {
    if (!s.pair || !newMessage.safeParse(value).success || sending.current)
      return;
    sending.current = true;
    try {
      const result = await run(
        { op: "message", pair: s.pair, text: value.trim() },
        s.online ? undefined : "已暂存，联网后投递",
      );
      if (!result.error && clear) set((prev) => (prev === value ? "" : prev));
    } finally {
      sending.current = false;
    }
  };
  return (
    <section className="mail-head">
      <div className="row">
        <div>
          <h2>{s.pair ? peerName(s) : "爪印信箱"}</h2>
          {s.pair && (
            <small>
              {presenceLabel(s)}
              {status && " · " + status}
            </small>
          )}
        </div>
        <small>{s.pending ? s.pending + " 条待发送" : "永久保存"}</small>
      </div>
      {!s.pair ? (
        <button onClick={toPair}>
          <Mail />
          配对后给对方留句话
        </button>
      ) : !s.messages ? (
        <small>
          {s.lastSync
            ? "请先将中转升级至 0.3.20，支持永久保存后即可发私信。"
            : "正在等待中转同步，连接后可给对方留言。"}
        </small>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(text, true);
          }}
        >
          {selected && <blockquote>{selected.text}</blockquote>}
          <div className="line">
            <input
              ref={editor}
              aria-label="给对方留一句话"
              placeholder="忙完了，记得喝口水"
              autoComplete="off"
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  (e.nativeEvent.isComposing || e.keyCode === 229)
                )
                  e.preventDefault();
              }}
              value={text}
              onChange={(e) =>
                set(Array.from(e.target.value).slice(0, messageLimit).join(""))
              }
            />
            <button
              className="primary"
              disabled={!newMessage.safeParse(text).success}
            >
              <Send />
              发送
            </button>
          </div>
          <div className="line quick" role="group" aria-label="快捷回复表情">
            {emoji.map((value) => (
              <button
                type="button"
                key={value}
                aria-label={"发送" + value}
                onClick={() => send(value)}
              >
                {value}
              </button>
            ))}
            <small>
              {countChars(text)} / {messageLimit}
            </small>
          </div>
          <div className="line phrases" role="group" aria-label="快捷短句">
            {replies.map((v) => (
              <button type="button" key={v} onClick={() => send(v)}>
                {v}
              </button>
            ))}
          </div>
          <small>回车发送，点击短句或表情直接发出。中转可读取正文。</small>
        </form>
      )}
    </section>
  );
}
