// HuaPet 小窝与舞台入口，连接资料、设置、正式版更新、天气关心、配对向导和双人信箱。
import { presenceLabel, together } from "./attention";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  Mail,
  Paintbrush,
  Send,
  Users,
  PawPrint,
  Upload,
  ArrowRight,
  RefreshCw,
  Heart,
  Settings2,
  ChevronRight,
} from "lucide-react";
import { dress, prepareTransition } from "./companion";
import { routines } from "./exchange";
import { Stage, Portrait } from "./canvas";
import { UpdateButton } from "./update-button";
import { WeatherCard, WeatherSettings } from "./weather-panel";
import { wardrobe } from "./artwork";
import { CodexSettings, HookDemo, OutfitPicker } from "./pairing";
import {
  Identity,
  Personalization,
  Mailbox,
  peerName,
  peerStatus,
} from "./personal";
import { journey, modes } from "./journey";
import {
  slots,
  slotNames,
  fallback,
  type LocalPet,
  type Slot,
} from "./artwork";
import {
  builtin,
  wishes,
  responses,
  defaultServer,
  type Door,
  type Pet,
} from "../../packages/protocol";
import {
  tricks,
  groups,
  trickIcons,
  type Interaction,
  type Command,
  type Scene,
  type Snapshot,
  type UpdateInfo,
  type Bridge,
} from "./model";
const isStage = location.hash === "#stage";
const names = { ...wishes, ...responses };
const tabs = ["小窝", "装扮", "互动", "信箱", "配对", "设置"];
const icons = [Home, Paintbrush, Send, Mail, Users, Settings2];
const entries = <T extends Record<string, string>>(o: T) =>
  Object.entries(o) as [keyof T & string, string][];
type Run = (c: Command, message?: string) => ReturnType<Bridge["run"]>;
function Feedback({ s, version }: { s: Snapshot; version: string }) {
  const [detail, edit] = useState("");
  const [result, report] = useState("");
  const body = [
    "HuaPet " + version + (s.linux ? " · Linux" : " · Windows"),
    "配对 " +
      (s.pair ? "已配对" : "未配对") +
      " · 推送 " +
      (s.push ? "已连接" : "未连接") +
      " · Codex " +
      (s.codex?.listening ? "监听中" : "未监听"),
    "桌宠 " +
      (s.desktopSize ?? s.prefs.size) +
      " px · 减少动态 " +
      (s.prefs.reduced ? "开" : "关"),
    detail.trim(),
  ].join("\n");
  return (
    <details className="fold feedback">
      <summary>问题反馈</summary>
      <label>
        遇到了什么问题？
        <textarea
          maxLength={500}
          rows={3}
          placeholder="做了什么、实际发生了什么、希望看到什么"
          value={detail}
          onChange={(e) => {
            edit(e.target.value);
            report("");
          }}
        />
      </label>
      <small>附上版本、连接状态和桌宠显示设置。请勿填写密钥或私信内容。</small>
      <div className="line">
        <button
          disabled={!detail.trim()}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(body);
              report("已复制，可粘贴给开发者");
            } catch {
              report("复制失败，请选中下方文字手动复制");
            }
          }}
        >
          复制反馈
        </button>
        <small role="status">{result}</small>
      </div>
      {result.startsWith("复制失败") && (
        <textarea readOnly value={body} aria-label="反馈内容" />
      )}
    </details>
  );
}
function UpdateSettings({
  run,
  s,
  status,
}: {
  run: Run;
  s: Snapshot;
  status: UpdateInfo;
}) {
  const [url, setUrl] = useState(
    status.source.startsWith("https:") ? status.source : "",
  );
  const busy =
    status.checking || status.progress !== undefined || !!status.pending;
  const save = (change: {
    auto?: boolean;
    customAuto?: boolean;
    https?: string;
  }) => run({ op: "upgrade", task: "save", ...change });
  return (
    <section className="updating">
      <Feedback version={status.current} s={s} />
      <h2>软件更新 · {status.current}</h2>
      <label className="row">
        <span>
          自动检查 GitHub 正式版
          <small>
            启动时及每 6 小时检查一次。发现新版时，左下角会出现下载图标。
          </small>
        </span>
        <input
          type="checkbox"
          checked={status.auto}
          disabled={busy}
          onChange={(e) => void save({ auto: e.target.checked })}
        />
      </label>
      <p role="status">
        {status.note || "点击下载后会自动验签并重启 HuaPet。"}
      </p>
      <div className="line">
        <button
          disabled={busy}
          onClick={() => void run({ op: "upgrade", task: "check" })}
        >
          立即检查更新
        </button>
        <UpdateButton status={status} run={run} />
      </div>
      <details>
        <summary>高级选项 · 本地目录与自定义更新源</summary>
        <p>
          {status.source ||
            "可选择已下载的签名包所在目录，或使用自建 HTTPS 直链。"}
        </p>
        <div className="line">
          <button
            disabled={busy}
            onClick={() => {
              void run({ op: "upgrade", task: "folder" }).then((r) => {
                if (r.update && !r.update.source.startsWith("https:"))
                  setUrl("");
              });
            }}
          >
            选择更新目录
          </button>
          <button
            disabled={busy || !status.source}
            onClick={() => void run({ op: "upgrade", task: "custom" })}
          >
            检查自定义源
          </button>
        </div>
        <div className="line">
          <input
            aria-label="更新包地址"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="HTTPS 更新包直链"
          />
          <button
            disabled={busy || !url.trim()}
            onClick={() => void save({ https: url.trim() })}
          >
            使用此地址
          </button>
        </div>
        <label className="row">
          <span>
            自动下载自定义源更新<small>通过验签后，下次启动时启用。</small>
          </span>
          <input
            type="checkbox"
            disabled={busy || !status.source}
            checked={status.customAuto}
            onChange={(e) => void save({ customAuto: e.target.checked })}
          />
        </label>
      </details>
    </section>
  );
}
function Editor({ s, run }: { s: Snapshot; run: Run }) {
  const [p, set] = useState(s.pet);
  const [custom, keep] = useState<LocalPet | undefined>(
    s.pet.skin === "custom" ? s.pet : undefined,
  );
  const [draft, remember] = useState<string>();
  const [slot, pickSlot] = useState<Slot>("idle");
  const [frames, setFrames] = useState(4),
    [fps, setFps] = useState(8);
  const applyArt = async (action: "atlas" | "strip" | "reset") => {
    const result = await run({
      op: "art",
      action,
      skin: p.skin,
      slot,
      frames: action === "strip" ? frames : 1,
      fps: action === "strip" ? fps : 1,
      draft,
    });
    if (!result.imported) return;
    const next =
      action === "atlas"
        ? result.imported
        : {
            ...result.imported,
            anchor: p.anchor,
            displayName: p.displayName,
            outfit: p.outfit,
          };
    if (next.skin === "custom") keep(next);
    set(next);
    remember(result.draft);
  };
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
      <h2>换个模样</h2>
      <p>选择噜噜或噜妹，分别在自己的电脑上保存。也可以导入图片和宠物包。</p>
      <div className="line choices">
        {[
          builtin("citrus"),
          builtin("plum"),
          builtin("fox"),
          builtin("bun"),
          ...(custom ? [custom] : []),
        ].map((item) => (
          <button
            key={item.skin}
            aria-pressed={item.skin === p.skin}
            onClick={() => {
              if (item.skin === p.skin) return;
              set(item.skin === s.pet.skin ? s.pet : item);
              remember(undefined);
              keep(s.pet.skin === "custom" ? s.pet : undefined);
            }}
          >
            <Portrait p={item.skin === p.skin ? p : item} />
            {item.displayName}
          </button>
        ))}
        <button
          onClick={async () => {
            const { imported, draft } = await run({ op: "import" });
            if (imported) {
              remember(draft);
              keep(imported);
              set(imported);
            }
          }}
        >
          <Upload />
          导入
        </button>
      </div>
      {p.skin === "citrus" && (
        <section className="art-tools">
          <h3>噜噜的内裤 · 点击试穿</h3>
          <OutfitPicker
            value={p.outfit ?? "berry"}
            choose={(id) => set({ ...p, outfit: id })}
          />
          <small>
            {wardrobe[p.outfit ?? "berry"].detail}
            。切换款式会保留当前预览动作，已绑定的横条优先。
          </small>
        </section>
      )}
      <div className="art-tools">
        <div className="line">
          <button onClick={() => applyArt("atlas")}>
            <Upload />
            导入 Codex 图集
          </button>
          <small>
            {p.atlas
              ? p.atlas.version === 1
                ? "v1 · 57 帧"
                : "v2 · 73 帧 · 支持注视"
              : "透明 PNG / WebP · 1536 × 1872 或 2288"}
          </small>
        </div>
        <div className="line">
          <div className="art-preview">
            <Stage
              key={slot + (draft ?? "") + p.skin + (p.outfit ?? "")}
              state={{ ...s, pet: p }}
              preview={slot}
            />
          </div>
          <div>
            <div className="line">
              <label>
                预览动作
                <select
                  value={slot}
                  onChange={(e) => pickSlot(e.target.value as Slot)}
                >
                  {slotNames.map((k) => (
                    <option value={k} key={k}>
                      {slots[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                帧数
                <input
                  type="number"
                  min="1"
                  max="32"
                  value={frames}
                  onChange={(e) => setFrames(+e.target.value)}
                />
              </label>
              <label>
                帧率
                <input
                  type="number"
                  min="0.1"
                  max="24"
                  step="0.1"
                  value={fps}
                  onChange={(e) => setFps(+e.target.value)}
                />
              </label>
            </div>
            <small>
              {p.bindings?.[slot]
                ? "独立横条 · " + p.bindings[slot].frames + " 帧"
                : p.atlas && slotNames.indexOf(slot) < 9
                  ? "使用图集"
                  : p.skin === "custom"
                    ? "回退到 " +
                      (p.tracks?.[fallback(slot)] ? fallback(slot) : "idle")
                    : "内置角色"}
            </small>
            <div className="line">
              <button
                disabled={
                  !(
                    Number.isInteger(frames) &&
                    frames >= 1 &&
                    frames <= 32 &&
                    fps > 0 &&
                    fps <= 24
                  )
                }
                onClick={() => applyArt("strip")}
              >
                替换为横条
              </button>
              {p.bindings?.[slot] && (
                <button onClick={() => applyArt("reset")}>恢复默认</button>
              )}
            </div>
          </div>
        </div>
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
      <button
        className="primary"
        disabled={!p.displayName.trim()}
        onClick={() =>
          run(
            {
              op: "save",
              outfit: p.outfit,
              draft,
              name: p.displayName,
              skin: p.skin,
              anchor: p.anchor,
            },
            "已保存到本机",
          ).then((r) => {
            if (!r.error) remember(undefined);
          })
        }
      >
        保存到本机
      </button>
    </>
  );
}
const intervals = [6, 12, 24] as const;
function DoorSign({ pair, door, run }: { pair: string; door: Door; run: Run }) {
  const [hours, setHours] = useState(door.hours);
  return (
    <>
      <h2>我的门牌</h2>
      <p>
        对方只会看到你选择的收信频率。手动来信照常接收，桌面是否播放由本机设置决定。
      </p>
      <div className="row">
        <label className="line">
          自动来信
          <select
            value={hours}
            onChange={(e) => setHours(Number(e.target.value) as Door["hours"])}
          >
            <option value={0}>不接收</option>
            {intervals.map((h) => (
              <option key={h} value={h}>
                每 {h} 小时最多一次
              </option>
            ))}
          </select>
        </label>
        <button
          className="primary"
          disabled={hours === door.hours}
          onClick={() => run({ op: "door", pair, hours }, "已更新门牌")}
        >
          更新门牌
        </button>
      </div>
    </>
  );
}
function Visits({
  s,
  run,
  kind,
}: {
  s: Snapshot;
  run: Run;
  kind: keyof typeof wishes;
}) {
  const [hours, setHours] = useState<(typeof intervals)[number]>(24);
  const { pair, door, schedule, shared } = s;
  if (!pair || !door) return null;
  const selected = schedule?.hours ?? hours;
  const gap =
    door.peerHours && door.peerHours > selected ? door.peerHours : selected;
  return (
    <>
      <h2>自动互动</h2>
      <p>
        对方门牌 ·{" "}
        {door.peerHours
          ? `每 ${door.peerHours} 小时最多接收一次自动来信`
          : "只收手动来信"}
      </p>
      {schedule ? (
        <div className="row">
          <span>
            {wishes[schedule.kind]} · 每 {gap} 小时一次
            <small>
              下次预计在 {new Date(schedule.next).toLocaleString("zh-CN")}
            </small>
          </span>
          <button
            className="danger"
            onClick={() => run({ op: "stopSchedule" }, "自动互动已关闭")}
          >
            停止自动互动
          </button>
        </div>
      ) : (
        !!door.peerHours &&
        (!s.actionsOnly && (!shared || shared !== door.current) ? (
          <p>旧版中转需要先启用信笺并同步，再开启自动互动。</p>
        ) : (
          <div className="row">
            <label className="line">
              {wishes[kind]}
              <select
                aria-label="自动互动间隔"
                value={gap}
                onChange={(e) =>
                  setHours(Number(e.target.value) as typeof hours)
                }
              >
                {intervals
                  .filter((h) => h >= door.peerHours)
                  .map((h) => (
                    <option key={h} value={h}>
                      每 {h} 小时
                    </option>
                  ))}
              </select>
            </label>
            <button
              disabled={!s.online}
              onClick={() =>
                confirm(
                  `让「${s.pet.displayName}」每隔至少 ${gap} 小时自动给 ${s.peer} ${wishes[kind]}？可随时停止。`,
                ) &&
                run(
                  {
                    op: "schedule",
                    pair,
                    version: s.actionsOnly ? undefined : shared,
                    kind,
                    hours: gap,
                  },
                  "已开启自动互动",
                )
              }
            >
              开启自动互动
            </button>
          </div>
        ))
      )}
      {!!door.peerHours && (
        <p>
          按双方间隔中较长的一个执行。勿扰、锁屏、全屏或宠物睡眠时跳过，错过两分钟不补寄。更换形象后需重新开启。
        </p>
      )}
    </>
  );
}
function OutingControls({ s, run }: { s: Snapshot; run: Run }) {
  const t = s.outing,
    pair = s.pair;
  const { hint, buttons } = journey(t);
  return (
    <section className="outing-card">
      <h3>好友串门{t?.current ? " · " + hint : ""}</h3>
      {!pair ? (
        <>
          <p>本机依次演示出门、好友视角和带花回家，不发邀请，也不计入礼物。</p>
          <button onClick={() => run({ op: "outingDemo", start: !s.demo })}>
            {s.demo ? "结束演示" : "演示串门 · 12 秒"}
          </button>
        </>
      ) : !t ? (
        <p>请同步，确认双方和中转已更新至支持串门的版本。</p>
      ) : (
        <>
          <p>
            好友 · {modes[t.peerMode]}　近 7 天带回 {t.gifts} 朵花
          </p>
          <p>
            对方同意后才出门，最多停留 30
            秒。只发送串门状态，访客外观来自接待方本机。
          </p>
          <div className="line">
            {buttons.map(({ action, label }) => (
              <button
                key={action}
                onClick={() =>
                  run({
                    op: "outing",
                    body: {
                      pair,
                      id:
                        action === "invite"
                          ? crypto.randomUUID()
                          : t.current!.id,
                      action,
                    },
                  })
                }
              >
                {label}
              </button>
            ))}
          </div>
          <small>
            在「配对 → 双人配对」设置接待方式。桌宠离家时可右键托盘召回。
          </small>
        </>
      )}
    </section>
  );
}
function Pair({ s, run }: { s: Snapshot; run: Run }) {
  const [url, setUrl] = useState(defaultServer),
    [value, set] = useState(""),
    [invite, show] = useState("");
  return (
    <>
      <h2>
        {s.peer
          ? peerName(s) + (peerStatus(s) ? " · " + peerStatus(s) : "")
          : s.account
            ? "邀请另一半"
            : "连接私人中转"}
      </h2>
      {!s.account ? (
        <>
          <p>
            向管理员领取 A 或 B
            端密钥，两人各用一把。核对中转地址后粘贴自己的密钥，连接后自动配对，无需注册。
          </p>
          <label>
            中转地址
            <input value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <label>
            本机连接密钥
            <input
              type="password"
              autoComplete="off"
              placeholder="粘贴 A 或 B 端密钥"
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
          <p>
            {s.managed ? "已连接双人中转 · " : ""}本机编号　{s.account}
          </p>
          <p>
            {s.server} · {s.push ? "推送已连接" : "推送重连中"} ·{" "}
            {s.lastSync
              ? "最近同步 " + new Date(s.lastSync).toLocaleTimeString()
              : "等待首次同步"}
          </p>
          {s.peer ? (
            <>
              <h3>一起动一动</h3>
              <p>
                {s.duet
                  ? "双方在线 · 摸头、拖动会提醒对方。同步位置需单独同意。"
                  : "双方都打开新版桌宠后，自动同步散步与小动作。"}
              </p>
              {s.pair && s.duet && (
                <>
                  <div className="line">
                    {s.duet.mode === "asked" ? (
                      <>
                        <strong>对方想同步桌宠位置</strong>
                        <button
                          className="primary"
                          onClick={() =>
                            run({
                              op: "duet",
                              action: "accept",
                              pair: s.pair!,
                              request: s.duet?.request,
                            })
                          }
                        >
                          同意
                        </button>
                        <button
                          onClick={() =>
                            run({
                              op: "duet",
                              action: "decline",
                              pair: s.pair!,
                              request: s.duet?.request,
                            })
                          }
                        >
                          暂不同步
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() =>
                          run({
                            op: "duet",
                            action: s.duet?.mode === "motion" ? "ask" : "stop",
                            pair: s.pair!,
                          })
                        }
                      >
                        {s.duet.mode === "linked"
                          ? "停止位置同步"
                          : s.duet.mode === "asking"
                            ? "等待对方同意 · 取消邀请"
                            : "让噜噜问问对方，是否同步位置"}
                      </button>
                    )}
                  </div>
                  <small>
                    双方同意后，按各自屏幕比例同步落点。任一方可随时停止，断线后需重新邀请。
                  </small>
                </>
              )}
              <details>
                <summary>对方设备编号</summary>
                <small>{s.peer}</small>
              </details>
              {s.outing && s.pair && (
                <>
                  <h3>好友串门 · 我的接待方式</h3>
                  <div className="line">
                    {entries(modes).map(([mode, label]) => (
                      <button
                        key={mode}
                        aria-pressed={s.outing!.mode === mode}
                        onClick={() =>
                          run({ op: "outing", body: { pair: s.pair!, mode } })
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p>
                    仅影响实时串门。关闭会送走当前访客。勿扰、锁屏、全屏、睡眠和减少动态时暂停自动接待。
                  </p>
                </>
              )}
              {s.door && s.pair ? (
                <DoorSign
                  key={s.pair + s.door.hours}
                  pair={s.pair}
                  door={s.door}
                  run={run}
                />
              ) : (
                <p>当前中转未提供门牌，仍可手动互动。</p>
              )}
              {s.managed ? (
                <p>
                  换机请向管理员领取本端新密钥。原情侣账户仍可在后台自行管理设备。
                </p>
              ) : (
                <>
                  {" "}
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
              )}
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
          <button
            onClick={() =>
              confirm(
                "移除本机连接、同步信件和待发记录？保留桌宠和对方的数据。要作废凭据，请在后台撤销设备。",
              ) && run({ op: "forget" }, "已移除本机连接")
            }
          >
            移除本机连接
          </button>
        </>
      )}
    </>
  );
}
function App() {
  const [s, set] = useState<Snapshot>(),
    [scene, play] = useState<Scene>(),
    [tab, go] = useState(0),
    [friends, showFriends] = useState(false),
    [groupIndex, pickGroup] = useState(0),
    [note, tell] = useState(""),
    [busy, lock] = useState(false);
  const [demo, preview] = useState<{
    motion: Interaction;
    exchange: "in" | "out";
  }>({ motion: "heart", exchange: "out" });
  const [update, showUpdate] = useState<UpdateInfo>();
  const [mailCount, moreMail] = useState(40);
  const [focus, compose] = useState(0);
  const [opened, open] = useState(""),
    [kind, pick] = useState<keyof typeof wishes>("heart");
  useEffect(() => {
    window.pet.listen(set);
    if (!isStage) {
      window.pet.update(showUpdate);
      void window.pet.run({ op: "upgrade", task: "status" }).then((r) => {
        if (r.update) showUpdate((previous) => previous ?? r.update);
      });
    }
    window.pet.size((size, autoSize) =>
      set(
        (prev) =>
          prev && {
            ...prev,
            desktopSize: size,
            prefs: { ...prev.prefs, size, autoSize },
          },
      ),
    );
    window.pet.tasks((codex) =>
      set((previous) => previous && { ...previous, codex }),
    );
    window.pet.play(play);
    window.pet.home(() => {
      go(0);
      open("");
      tell("");
    });
    window.pet.inbox((id) => {
      go(3);
      open(id ?? "");
      compose((v) => v + 1);
      if (id) void window.pet.run({ op: "open", id });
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
    if (
      c.op === "upgrade" ||
      c.op === "preferences" ||
      c.op === "profile" ||
      c.op === "introSeen" ||
      c.op === "open" ||
      c.op === "message"
    ) {
      const result = await window.pet.run(c);
      if (result.error || message) tell(result.error || message || "");
      return result;
    }
    if (busy) return { error: "请稍候" };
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
  const page = (i: number, friendLink = false) => {
    showFriends(friendLink);
    go(i);
    open("");
    tell("");
  };
  const visibleMail = s.mail.find((m) => m.id === opened);
  const shares = new Set(
    [
      s.shared,
      s.door?.current,
      ...s.mail.filter((m) => !m.incoming).map((m) => m.asset?.id),
    ].filter(Boolean) as string[],
  );
  return (
    <div className="shell">
      <aside>
        <Identity s={s} run={run} />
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
          <button
            onClick={() => page(4, true)}
            title={s.pair ? peerName(s) + " · " + presenceLabel(s) : "待配对"}
          >
            <span
              role="img"
              aria-label={presenceLabel(s)}
              className={together(s) ? "dot online" : "dot"}
            />
            <span>{peerName(s)}</span>
          </button>
          <UpdateButton status={update} run={run} compact />
        </footer>
      </aside>
      <main>
        <div className="top">
          <strong>{tabs[tab]}</strong>
          {tab === 0 && (
            <button
              disabled={busy}
              onClick={() => run({ op: "recover" }, "桌宠已回到主屏右下角")}
            >
              <Home />
              {s.prefs.dnd ? "关闭勿扰并找回" : "找回桌宠"}
            </button>
          )}
          {s.pending > 0 && <small>{s.pending} 封待投递</small>}
          {s.account && (
            <button disabled={busy} onClick={() => run({ op: "sync" })}>
              <RefreshCw />
              同步
            </button>
          )}
          {(tab === 2 || (tab === 3 && !s.pair)) && (
            <button
              onClick={() =>
                run(
                  {
                    op: "simulate",
                    kind: tab === 2 && demo.motion in wishes ? kind : "heart",
                  },
                  "收到一封模拟来信",
                )
              }
            >
              <PawPrint />
              模拟来信
            </button>
          )}
        </div>
        {s.error && <p role="status">{s.error}</p>}
        <fieldset disabled={busy}>
          {tab === 0 && (
            <>
              <section className="meadow">
                <div className="greeting">
                  <h1>{s.pet.displayName}</h1>
                  <p>
                    {s.prefs.dnd
                      ? "正在勿扰，信箱依旧开着。"
                      : s.prefs.reduced
                        ? "今天安安静静地陪着你。"
                        : s.outing?.current
                          ? journey(s.outing).hint
                          : s.pair
                            ? peerStatus(s)
                              ? peerName(s) + " · " + peerStatus(s)
                              : "点红爪印看私信，点任务气泡回 Codex。"
                            : s.codex?.enabled
                              ? "点桌宠回小窝，点任务气泡回 Codex。"
                              : "点桌宠回小窝，拖动移动，右键更多。"}
                  </p>
                  <button
                    className="primary"
                    onClick={() => page(s.pair ? 3 : 2)}
                  >
                    <Send />
                    {s.pair ? "留句话" : "去互动"}
                    <ArrowRight />
                  </button>
                </div>
                {s.pair ? (
                  <button
                    className="meadow-pet"
                    aria-label="打开配对信箱"
                    onClick={() => {
                      page(3);
                      compose((v) => v + 1);
                    }}
                  >
                    <Stage state={s} scene={scene} />
                  </button>
                ) : (
                  <Stage state={s} scene={scene} />
                )}
              </section>
              <WeatherCard s={s} run={run} />
              <div className="row title">
                <h2>陪它玩一会儿</h2>
                <button onClick={() => page(1)}>
                  换装扮
                  <ChevronRight />
                </button>
              </div>
              <div
                className="line play-groups"
                role="group"
                aria-label="动作分类"
              >
                {groups.map((g, i) => (
                  <button
                    key={g.title}
                    aria-pressed={groupIndex === i}
                    onClick={() => pickGroup(i)}
                  >
                    {g.title}
                  </button>
                ))}
                <small>共 {Object.keys(tricks).length} 个动作</small>
              </div>
              <div className="grid">
                {groups[groupIndex].items.map((motion) => (
                  <button
                    key={motion}
                    disabled={s.prefs.reduced}
                    onClick={() => run({ op: "do", motion })}
                  >
                    <span aria-hidden="true">{trickIcons[motion]}</span>
                    {tricks[motion]}
                  </button>
                ))}
              </div>
              {s.prefs.reduced && (
                <p>在设置里关闭「减少动态效果」即可播放动作。</p>
              )}
            </>
          )}
          {tab === 1 && <Editor s={s} run={run} />}
          {tab === 5 && (
            <>
              <Personalization s={s} run={run} />
              <WeatherSettings s={s} run={run} />
              {update && <UpdateSettings run={run} s={s} status={update} />}
            </>
          )}
          {tab === 2 && (
            <>
              <OutingControls s={s} run={run} />
              <section className="meadow exchange">
                <div className="greeting">
                  <h2>
                    {names[demo.motion]} ·{" "}
                    {demo.exchange === "out" ? "送出" : "收到"}
                  </h2>
                  <p>
                    {s.pet.displayName}「
                    {routines[demo.motion][demo.exchange][3]}」
                  </p>
                  <div className="line">
                    {(["out", "in"] as const).map((exchange) => (
                      <button
                        key={exchange}
                        aria-pressed={demo.exchange === exchange}
                        onClick={() => preview({ ...demo, exchange })}
                      >
                        {exchange === "out" ? "预览送出" : "预览接收"}
                      </button>
                    ))}
                  </div>
                </div>
                <Stage state={s} scene={demo} />
              </section>
              <p className="preview-note">
                每端只显示自己的角色。点选动作可在本机预览，点击「寄出去」才会发信。
              </p>
              <div className="grid">
                {entries(wishes).map(([k, v], i) => (
                  <button
                    key={k}
                    aria-pressed={demo.motion === k}
                    onClick={() => {
                      pick(k);
                      preview({ ...demo, motion: k });
                    }}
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
              <div className="line reply-preview">
                <small>试试回礼</small>
                {entries(responses).map(([k, label]) => (
                  <button
                    key={k}
                    aria-pressed={demo.motion === k}
                    onClick={() => preview({ ...demo, motion: k })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {demo.motion in responses ? (
                <p>回礼只能在信箱中打开来信后主动送出。</p>
              ) : (
                <>
                  <div className="line share">
                    <div>
                      <strong>
                        {s.pet.displayName} · {wishes[kind]}
                      </strong>
                      <small>
                        {!s.pair
                          ? "配对后才能寄心意"
                          : s.actionsOnly
                            ? "只寄动作，不上传形象。对方离线时会留信。"
                            : "旧中转需要一张信笺。两端仍各自展示自己的角色。"}
                      </small>
                    </div>
                    {!s.pair ? (
                      <button className="primary" onClick={() => page(4, true)}>
                        去配对
                      </button>
                    ) : !s.actionsOnly && !s.shared ? (
                      <button
                        className="primary"
                        onClick={() => {
                          if (
                            confirm(
                              "当前是旧版中转。是否给已配对的 " +
                                s.peer +
                                " 启用一张内置狐狸信笺？不会上传你的自定义形象或昵称。",
                            )
                          )
                            void run(
                              { op: "share", pair: s.pair!, peer: s.peer! },
                              "已启用信笺",
                            );
                        }}
                      >
                        启用信笺
                      </button>
                    ) : (
                      <button
                        className="primary"
                        onClick={() =>
                          run(
                            { op: "send", pair: s.pair!, kind },
                            "已加入发件箱",
                          )
                        }
                      >
                        <Send />
                        寄出去
                      </button>
                    )}
                  </div>
                </>
              )}
              {(!(demo.motion in responses) || s.schedule) && (
                <Visits key={s.pair} s={s} run={run} kind={kind} />
              )}
              {!!shares.size && <h2>旧版信笺与共享记录</h2>}
              {[...shares].map((id) => (
                <div key={id} className="row">
                  <small>
                    {id === s.shared ? "当前记录" : "历史记录"} ·{" "}
                    {id.slice(0, 8)}
                  </small>
                  <button
                    onClick={() =>
                      confirm("撤回这份共享？原信件仍可用本机角色回放。") &&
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
              <WeatherCard s={s} run={run} inbox />
              <Mailbox
                key={s.pair ?? "local"}
                s={s}
                run={run}
                focus={focus}
                opened={opened}
                toPair={() => page(4, true)}
              />
              {visibleMail &&
                scene?.exchange &&
                scene.letterId === visibleMail.id && (
                  <section className="meadow mailbox">
                    <div className="greeting">
                      <h2>
                        {scene.exchange === "in" ? "收到" : "送出"} ·{" "}
                        {names[scene.motion]}
                      </h2>
                      <p>
                        {s.pet.displayName}「
                        {routines[scene.motion][scene.exchange][3]}」
                      </p>
                    </div>
                    <Stage state={s} scene={scene} />
                  </section>
                )}
              {!s.mail.length && !s.pair && (
                <div className="empty">
                  <Mail size={42} />
                  <h3>还没有来信</h3>
                  <button onClick={() => run({ op: "simulate" })}>
                    接收一封模拟来信
                  </button>
                </div>
              )}
              {s.mail.slice(0, mailCount).map((m) =>
                m.text ? (
                  <article key={m.id} className="note-letter">
                    <button
                      className="letter"
                      onClick={() => {
                        open(m.id);
                        compose((v) => v + 1);
                        if (!m.seen) void run({ op: "open", id: m.id });
                      }}
                    >
                      <Mail className={!m.seen ? "new" : ""} />
                      <span>
                        <strong>{m.incoming ? peerName(s) : "我"}</strong>
                        <span>
                          {m.seen || !m.incoming || opened === m.id
                            ? m.text
                            : "有一句新留言，点开查看"}
                        </span>
                      </span>
                      <small>
                        {new Date(m.created).toLocaleString("zh-CN")}
                      </small>
                      {m.incoming && <span className="reply-label">回复</span>}
                    </button>
                  </article>
                ) : (
                  <article key={m.id}>
                    <button
                      className="letter"
                      onClick={() => {
                        play(undefined);
                        open(m.id);
                        if (!m.mock && s.messages) compose((v) => v + 1);
                        void run({ op: "open", id: m.id });
                      }}
                    >
                      <Heart className={!m.seen ? "new" : ""} />
                      <strong>
                        {m.mock
                          ? "模拟来信"
                          : m.incoming
                            ? m.automatic
                              ? "自动来信"
                              : "收到来信"
                            : m.answer
                              ? "收到回礼"
                              : m.automatic
                                ? "自动寄出"
                                : "已寄出"}
                      </strong>
                      <span>
                        {m.seen || !m.incoming
                          ? wishes[m.kind]
                          : "有一枚新爪印"}
                      </span>
                      <small>
                        {new Date(m.created).toLocaleString("zh-CN")}
                      </small>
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
                ),
              )}
              {s.mail.length > mailCount && (
                <button onClick={() => moreMail((n) => n + 40)}>
                  查看更早的消息
                </button>
              )}
            </>
          )}
          {tab === 4 && (
            <>
              {s.codex && (
                <div
                  className="line pair-switch"
                  role="group"
                  aria-label="配对方式"
                >
                  <button
                    aria-pressed={!friends}
                    onClick={() => showFriends(false)}
                  >
                    Codex 联动
                  </button>
                  <button
                    aria-pressed={friends}
                    onClick={() => showFriends(true)}
                  >
                    <Users />
                    双人配对
                  </button>
                </div>
              )}
              {s.codex && !friends && (
                <>
                  <HookDemo s={s} run={run} />
                  <CodexSettings state={s.codex} run={run} />
                </>
              )}
              <div hidden={!!s.codex && !friends}>
                <Pair s={s} run={run} />
              </div>
            </>
          )}
        </fieldset>
      </main>
      {note && <output>{note}</output>}
    </div>
  );
}
const atlas = new Image();
atlas.src = "costume.png";
void atlas
  .decode()
  .then(() => {
    prepareTransition(document.createElement("canvas"));
    dress(atlas);
    createRoot(document.getElementById("root")!).render(<App />);
  })
  .catch(() => {
    document.getElementById("root")!.textContent =
      "未能加载角色素材，请检查完整安装目录。";
  });
