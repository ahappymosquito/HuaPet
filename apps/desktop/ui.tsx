// 花伴设置窗与舞台入口，负责本地编辑、配对授权、主动串门和显式回礼。
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  Mail,
  Paintbrush,
  Send,
  Users,
  Flower2,
  PawPrint,
  Upload,
  ArrowRight,
  RefreshCw,
  Heart,
  Settings2,
  Cloud,
  ChevronRight,
} from "lucide-react";
import { Stage, Portrait } from "./canvas";
import {
  builtin,
  wishes,
  responses,
  defaultServer,
  type Pet,
} from "../../packages/protocol";
import {
  tricks,
  type Command,
  type Scene,
  type Snapshot,
  type Bridge,
} from "./model";
const isStage = location.hash === "#stage";
const tabs = ["小窝", "装扮", "串门", "信箱", "配对", "偏好"];
const icons = [Home, Paintbrush, Send, Mail, Users, Settings2];
const entries = <T extends Record<string, string>>(o: T) =>
  Object.entries(o) as [keyof T & string, string][];
type Run = (c: Command, message?: string) => ReturnType<Bridge["run"]>;
function Editor({
  s,
  run,
  settings,
}: {
  s: Snapshot;
  run: Run;
  settings: boolean;
}) {
  const [p, set] = useState(s.pet),
    [prefs, update] = useState(s.prefs);
  const [custom, keep] = useState<Pet | undefined>(
    s.pet.skin === "custom" ? s.pet : undefined,
  );
  const choose = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget
      .querySelector("canvas")!
      .getBoundingClientRect();
    const unit = (v: number) => Math.max(0, Math.min(1, v));
    set({
      ...p,
      anchor: {
        x: unit((e.clientX - rect.left) / rect.width),
        y: unit((e.clientY - rect.top) / rect.height),
      },
    });
  };
  return (
    <>
      {settings ? (
        <>
          <h2>桌面偏好</h2>
          <label className="row">
            宠物大小 · {prefs.size} px
            <input
              type="range"
              min="80"
              max="180"
              value={prefs.size}
              onChange={(e) => update({ ...prefs, size: +e.target.value })}
            />
          </label>
          <label className="row">
            客人从哪边来
            <select
              value={prefs.side}
              onChange={(e) =>
                update({ ...prefs, side: e.target.value as "left" | "right" })
              }
            >
              <option value="left">左边</option>
              <option value="right">右边</option>
            </select>
          </label>
          {(
            [
              ["roam", "桌面散步", "在当前屏幕走走停停，靠近鼠标时停下。"],
              [
                "inertia",
                "抛掷和回弹",
                "轻放会停在手边，快速甩出会沿惯性弹跳。",
              ],
              ["bubbles", "心情气泡", "在动作、睡醒和来访时偶尔说一句。"],
              ["door", "开门迎客", "新来信可自动播放，关门后只留信。"],
              ["dnd", "勿扰", "隐藏桌宠，信箱照常收信。"],
              ["reduced", "减少动态效果", "保留静态角色和来信，暂停动作。"],
            ] as const
          ).map(([k, v, d]) => (
            <label key={k} className="row">
              <span>
                {v}
                <small>{d}</small>
              </span>
              <input
                type="checkbox"
                checked={prefs[k]}
                onChange={(e) => update({ ...prefs, [k]: e.target.checked })}
              />
            </label>
          ))}
        </>
      ) : (
        <>
          <h2>换个模样</h2>
          <p>选择小伙伴，或导入自己的 PNG、WebP 和 .petpack 文件。</p>
          <div className="line choices">
            {[builtin("fox"), builtin("bun"), ...(custom ? [custom] : [])].map(
              (item) => (
                <button
                  key={item.skin}
                  aria-pressed={item.skin === p.skin}
                  onClick={() => set(item)}
                >
                  <Portrait p={item} />
                  {item.displayName}
                </button>
              ),
            )}
            <button
              onClick={async () => {
                const { imported } = await run({ op: "import" });
                if (imported) {
                  keep(imported);
                  set(imported);
                }
              }}
            >
              <Upload />
              导入
            </button>
          </div>
          <div className="line editor">
            <div
              className="anchor"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                choose(e);
              }}
              onPointerMove={(e) => {
                if (e.buttons) choose(e);
              }}
            >
              <div className="frame">
                <Portrait p={p} />
                <svg aria-hidden="true">
                  <circle
                    cx={p.anchor.x * 100 + "%"}
                    cy={p.anchor.y * 100 + "%"}
                    r="5"
                    fill="currentColor"
                    stroke="white"
                    strokeWidth="2"
                  />
                </svg>
              </div>
            </div>
            <div>
              <label>
                宠物名字
                <input
                  value={p.displayName}
                  maxLength={18}
                  onChange={(e) => set({ ...p, displayName: e.target.value })}
                />
              </label>
              <p>在预览上点选或拖动脚底位置。</p>
              <small>
                横向 {Math.round(p.anchor.x * 100)}% · 纵向{" "}
                {Math.round(p.anchor.y * 100)}%
              </small>
            </div>
          </div>
        </>
      )}
      <button
        className="primary"
        disabled={!p.displayName.trim()}
        onClick={() =>
          run(
            {
              op: "save",
              name: p.displayName,
              skin: p.skin,
              anchor: p.anchor,
              prefs,
            },
            "已保存到本机",
          )
        }
      >
        保存到本机
      </button>
    </>
  );
}
function Pair({ s, run }: { s: Snapshot; run: Run }) {
  const [url, setUrl] = useState(defaultServer),
    [value, set] = useState(""),
    [invite, show] = useState("");
  return (
    <>
      <h2>
        {s.peer ? "已经住到隔壁" : s.account ? "邀请另一半" : "连接私人中转"}
      </h2>
      {!s.account ? (
        <>
          <p>
            本地养宠无需联网。要互相串门，请向中转管理员领取一个 15
            分钟内有效的入驻码。
          </p>
          <label>
            中转地址
            <input value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <label>
            设备入驻码
            <input
              type="password"
              value={value}
              onChange={(e) => set(e.target.value.trim())}
            />
          </label>
          <button
            className="primary"
            disabled={value.length < 16}
            onClick={async () => {
              await run({ op: "enter", url, code: value });
              set("");
            }}
          >
            连接设备
          </button>
        </>
      ) : (
        <>
          <p>本机编号　{s.account}</p>
          {s.peer ? (
            <>
              <p>对方编号　{s.peer}</p>
              <p>
                解除后双方会停止投递并清理配对信件和素材缓存。对方已经另存的副本无法收回。
              </p>
              <button
                className="danger"
                onClick={() =>
                  confirm("解除这段配对，并清除双方的配对信件和共享？") &&
                  run({ op: "unlink" }, "已解除配对")
                }
              >
                解除配对
              </button>
            </>
          ) : (
            <>
              <p>
                把邀请码私下交给另一台已入驻的设备。邀请码 10
                分钟内有效，只能用一次。
              </p>
              <button
                onClick={async () =>
                  show((await run({ op: "invite" })).code ?? "")
                }
              >
                生成邀请码
              </button>
              {invite && (
                <input
                  value={invite}
                  readOnly
                  onFocus={(e) => e.target.select()}
                />
              )}
              <label>
                或输入对方的邀请码
                <input
                  value={value}
                  onChange={(e) => set(e.target.value.trim())}
                />
              </label>
              <button
                className="primary"
                disabled={value.length < 16}
                onClick={() => run({ op: "bind", code: value }, "配对成功")}
              >
                确认配对
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}
function App() {
  const [s, set] = useState<Snapshot>(),
    [scene, play] = useState<Scene>(),
    [tab, go] = useState(0),
    [note, tell] = useState(""),
    [busy, lock] = useState(false);
  const [opened, open] = useState(""),
    [kind, pick] = useState<keyof typeof wishes>("heart");
  useEffect(() => {
    window.pet.listen(set);
    window.pet.play(play);
    window.pet.inbox(() => {
      go(3);
      open("");
    });
    void window.pet.run({ op: "state" }).then((r) => {
      if (r.state) set(r.state);
      else tell(r.error || "无法加载");
    });
  }, []);
  useEffect(() => {
    if (note) {
      const t = setTimeout(() => tell(""), 4000);
      return () => clearTimeout(t);
    }
  }, [note]);
  if (!s) return <>{note}</>;
  if (isStage) return <Stage stage state={s} scene={scene} />;
  const run: Run = async (c, message) => {
    if (busy) return {};
    lock(true);
    try {
      const result = await window.pet.run(c);
      tell(result.error || message || "");
      return result;
    } finally {
      lock(false);
    }
  };
  const unread = s.mail.filter((m) => !m.seen).length;
  const page = (i: number) => {
    go(i);
    open("");
    tell("");
  };
  const visibleMail = s.mail.find((m) => m.id === opened);
  const shares = new Set(
    [
      s.shared,
      ...s.mail.filter((m) => !m.incoming).map((m) => m.asset?.id),
    ].filter(Boolean) as string[],
  );
  return (
    <div className="shell">
      <aside>
        <header>
          <Flower2 size={28} />
          花伴
        </header>
        <nav>
          {tabs.map((v, i) => {
            const Icon = icons[i];
            return (
              <button
                key={v}
                aria-current={i === tab ? "page" : undefined}
                onClick={() => page(i)}
              >
                <Icon />
                {v}
                {i === 3 && !!unread && <b>{unread}</b>}
              </button>
            );
          })}
        </nav>
        <footer>
          <button onClick={() => page(4)}>
            <span className={s.online ? "dot online" : "dot"} />
            {!s.account
              ? "仅本机"
              : !s.online
                ? "离线"
                : s.peer
                  ? "已配对"
                  : "待配对"}
          </button>
          <small>HuaPet</small>
        </footer>
      </aside>
      <main>
        <div className="top">
          <strong>{tabs[tab]}</strong>
          {s.pending > 0 && <small>{s.pending} 封待投递</small>}
          {s.account && (
            <button disabled={busy} onClick={() => run({ op: "sync" })}>
              <RefreshCw />
              同步
            </button>
          )}
          <button onClick={() => run({ op: "simulate" }, "模拟访客已来信")}>
            <PawPrint />
            模拟访客
          </button>
        </div>
        {s.error && <p role="status">{s.error}</p>}
        <fieldset disabled={busy}>
          {tab === 0 && (
            <>
              <section className="meadow">
                <Cloud className="cloud a" />
                <Cloud className="cloud b" />
                <div className="hill" />
                <div className="hill near" />
                <div className="greeting">
                  <h1>{s.pet.displayName}</h1>
                  <p>
                    {s.prefs.dnd
                      ? "正在勿扰，信箱依旧开着。"
                      : s.prefs.reduced
                        ? "今天安安静静地陪着你。"
                        : "点按互动，甩动抛出，右键更多。"}
                  </p>
                  <button className="primary" onClick={() => page(2)}>
                    <Send />
                    去串门
                    <ArrowRight />
                  </button>
                </div>
                <Stage state={s} scene={scene} />
                <span className="daisy">✿　✧　 ✿</span>
              </section>
              <div className="row title">
                <h2>陪它玩一会儿</h2>
                <button onClick={() => page(1)}>
                  换装扮
                  <ChevronRight />
                </button>
              </div>
              <div className="grid">
                {entries(tricks).map(([motion, label], i) => (
                  <button
                    key={motion}
                    disabled={s.prefs.reduced}
                    onClick={() => run({ op: "do", motion })}
                  >
                    <span>
                      {
                        [
                          "👋",
                          "🎈",
                          "🎶",
                          "🌀",
                          "🌼",
                          "🌱",
                          "🌙",
                          "🐾",
                          "🍃",
                          "☀️",
                          "🪁",
                          "🧡",
                          "🤹",
                          "📖",
                          "⌨️",
                          "🫧",
                          "🪁",
                          "🍪",
                          "🎧",
                          "🪄",
                        ][i]
                      }
                    </span>
                    {label}
                  </button>
                ))}
              </div>
              {s.prefs.reduced && (
                <p>在偏好里关闭「减少动态效果」即可播放动作。</p>
              )}
            </>
          )}
          {(tab === 1 || tab === 5) && (
            <Editor
              key={tab + "-" + JSON.stringify(s.prefs)}
              s={s}
              run={run}
              settings={tab === 5}
            />
          )}
          {tab === 2 && (
            <>
              <h2>捎一份心意</h2>
              <p>
                {s.pair
                  ? "收件人　" + s.peer
                  : "配对后可以带着自己的宠物去串门。先挑一个动作试试吧。"}
              </p>
              <div className="grid">
                {entries(wishes).map(([k, v], i) => (
                  <button
                    key={k}
                    aria-pressed={kind === k}
                    onClick={() => pick(k)}
                  >
                    <span>
                      {
                        [
                          "💗",
                          "🫶",
                          "🌷",
                          "🍪",
                          "☂️",
                          "⭐",
                          "🩰",
                          "🔔",
                          "🍵",
                          "🌙",
                          "🎉",
                          "🎵",
                        ][i]
                      }
                    </span>
                    {v}
                  </button>
                ))}
              </div>
              <div className="line share">
                <Portrait p={s.pet} />
                <div>
                  <strong>
                    {s.pet.displayName} · {wishes[kind]}
                  </strong>
                  <small>
                    {s.shared
                      ? "对方离线时会收到一封信"
                      : "只分享处理后的形象与昵称"}
                  </small>
                </div>
                {!s.pair ? (
                  <button className="primary" onClick={() => page(4)}>
                    去配对
                  </button>
                ) : !s.shared ? (
                  <button
                    className="primary"
                    onClick={() =>
                      confirm(
                        "把「" +
                          s.pet.displayName +
                          "」的当前版本分享给 " +
                          s.peer +
                          "？对方可以另存副本。",
                      ) &&
                      run(
                        { op: "share", peer: s.peer!, pair: s.pair! },
                        "当前版本已分享",
                      )
                    }
                  >
                    分享形象
                  </button>
                ) : (
                  <button
                    className="primary"
                    onClick={() =>
                      run({ op: "send", pair: s.pair!, kind }, "已加入发件箱")
                    }
                  >
                    <Send />
                    寄出去
                  </button>
                )}
              </div>
              {[...shares].map((id) => (
                <div key={id} className="row">
                  <small>
                    {id === s.shared ? "当前形象" : "历史形象"} ·{" "}
                    {id.slice(0, 8)}
                  </small>
                  <button
                    onClick={() =>
                      confirm("撤回这个版本？关联信件将改用默认访客。") &&
                      run({ op: "revoke", id }, "已撤回共享")
                    }
                  >
                    撤回共享
                  </button>
                </div>
              ))}
            </>
          )}
          {tab === 3 && (
            <>
              <h2>爪印信箱</h2>
              <p>来信保留 7 天。点开信件才能回礼。</p>
              {visibleMail?.incoming && scene?.visit && (
                <section className="meadow mailbox">
                  <div className="hill" />
                  <div className="hill near" />
                  <div className="greeting">
                    <h2>{scene.pet.displayName} 来啦</h2>
                    <p>{wishes[visibleMail.kind]}</p>
                  </div>
                  <Stage state={{ ...s, pet: scene.pet }} scene={scene} />
                </section>
              )}
              {!s.mail.length && (
                <div className="empty">
                  <Mail size={42} />
                  <h3>还没有来信</h3>
                  <button onClick={() => run({ op: "simulate" })}>
                    请一位模拟访客来玩
                  </button>
                </div>
              )}
              {s.mail.map((m) => (
                <article key={m.id}>
                  <button
                    className="letter"
                    onClick={() => {
                      play(undefined);
                      open(m.id);
                      void run({ op: "open", id: m.id });
                    }}
                  >
                    <Heart className={!m.seen ? "new" : ""} />
                    <strong>
                      {m.mock
                        ? "模拟来信"
                        : m.incoming
                          ? "收到来信"
                          : m.answer
                            ? "收到回礼"
                            : "已寄出"}
                    </strong>
                    <span>
                      {m.seen || !m.incoming ? wishes[m.kind] : "有一枚新爪印"}
                    </span>
                    <small>{new Date(m.created).toLocaleString("zh-CN")}</small>
                    <ChevronRight />
                  </button>
                  {opened === m.id && (
                    <div className="line answers">
                      {m.answer
                        ? "回礼 · " + responses[m.answer]
                        : m.pending
                          ? "回礼待投递"
                          : m.incoming
                            ? entries(responses).map(([kind, v]) => (
                                <button
                                  key={kind}
                                  onClick={() =>
                                    run({ op: "respond", id: m.id, kind })
                                  }
                                >
                                  {v}
                                </button>
                              ))
                            : "已送至中转，等待对方回礼"}
                    </div>
                  )}
                </article>
              ))}
            </>
          )}
          {tab === 4 && <Pair s={s} run={run} />}
        </fieldset>
      </main>
      {note && <output>{note}</output>}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
