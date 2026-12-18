// 互动页：实时串门、明信片与接待、心意和回礼的本机预览、手动寄送、自动计划和旧版信笺管理。
import React, { useState } from "react";
import {
  Bell,
  ChevronDown,
  Cookie,
  CupSoda,
  Flower2,
  Heart,
  HandHeart,
  Music,
  PartyPopper,
  Star,
  Umbrella,
  Moon,
  Footprints,
  Send,
  Settings2,
  Clock3,
  PawPrint,
  Mail,
  House,
  Camera,
} from "lucide-react";
import { wishes, responses } from "../../packages/protocol";
import { Stage, Portrait } from "./canvas";
import { journey, modes } from "./journey";
import { guestPet, visitingLook } from "./artwork";
import { shareable, type Card } from "./postcard";
import { peerName } from "./personal";
import { routines } from "./exchange";
import type { Bridge, Command, Snapshot, Interaction } from "./model";
type Run = (c: Command, message?: string) => ReturnType<Bridge["run"]>;
type Props = { s: Snapshot; run: Run; page: (tab: 3 | 4) => void };
const icons = {
  heart: Heart,
  hug: HandHeart,
  flower: Flower2,
  snack: Cookie,
  rain: Umbrella,
  star: Star,
  dance: Footprints,
  bell: Bell,
  tea: CupSoda,
  nap: Moon,
  cheer: PartyPopper,
  music: Music,
};
const labels = { ...wishes, ...responses };
const kinds = Object.keys(wishes) as (keyof typeof wishes)[];
const replies = Object.keys(responses) as (keyof typeof responses)[];

const intervals = [6, 12, 24] as const;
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
      <p>
        {" "}
        {door.peerHours
          ? `每 ${door.peerHours} 小时最多接收一次自动来信`
          : "伙伴目前只收手动来信"}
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
                  `让「${s.pet.displayName}」每隔至少 ${gap} 小时自动给 ${peerName(s)} ${wishes[kind]}？可随时停止。`,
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

export function OutingControls({ s, run, page }: Props) {
  const { pair, outing: t } = s;
  const current = t?.current;
  const { buttons, hint } = journey(t);
  const active =
    !s.demo && (current?.phase === "away" || current?.phase === "pending");
  const hosting = active && current.host;
  const look = active ? current.guest : undefined;
  const pet = look ? guestPet(look) : s.pet;
  const needsUpdate = !!pair && !t?.guestLooks;
  const title = current ? hint : "好友串门";
  const sub = !pair
    ? s.demo
      ? "正在本机演示，不会发邀请"
      : "配对前也能在本机体验串门"
    : !t
      ? "同步后查看伙伴的接待方式"
      : hosting
        ? look
          ? pet.displayName + " · " + peerName(s) + " 的桌宠"
          : "伙伴未提供装扮，使用本机替身"
        : current?.phase === "away"
          ? "最多停留 30 秒，随时可以召回"
          : current?.phase === "pending"
            ? "伙伴同意后，桌宠才会出发"
            : t.peerMode === "off"
              ? "伙伴暂不接待，仍可寄送心意"
              : needsUpdate
                ? "请先升级中转，旧版无法同步装扮"
                : !visitingLook(s.pet)
                  ? "自定义图片仅留在本机，伙伴会看到替身"
                  : s.pet.displayName +
                    " · " +
                    modes[t.peerMode] +
                    " · 最多 30 秒";
  return (
    <section className="visit-bar">
      {hosting && !look ? <House size={32} /> : <Portrait p={pet} />}
      <div className="visit-copy" aria-live="polite">
        <strong>{title}</strong>
        <small title={sub}>{sub}</small>
      </div>
      {!pair ? (
        <button onClick={() => run({ op: "outingDemo", start: !s.demo })}>
          {s.demo ? "结束演示" : "演示串门 · 12 秒"}
        </button>
      ) : (
        buttons.map(({ action, label }, index) => (
          <button
            key={action}
            className={index === 0 ? "visit-action" : ""}
            onClick={() =>
              run({
                op: "outing",
                body: {
                  pair,
                  id: action === "invite" ? crypto.randomUUID() : current!.id,
                  action,
                },
              })
            }
          >
            {label}
          </button>
        ))
      )}
      {pair && (
        <button
          className="visit-settings"
          aria-label="串门接待设置"
          title={"接待设置 · 近 7 天带回 " + (t?.gifts ?? 0) + " 朵花"}
          onClick={() => page(4)}
        >
          <Settings2 />
          {!buttons.length && "接待设置"}
        </button>
      )}
    </section>
  );
}
function Postcard({ card }: { card: Card }) {
  return (
    <figure className="visit-photo">
      <div>
        <Portrait p={guestPet(card.guest)} frame={9} />
        <Portrait p={guestPet(card.host)} frame={4} />
      </div>
      <figcaption>
        一起串门的日子　{new Date(card.at).toLocaleDateString("zh-CN")}
      </figcaption>
    </figure>
  );
}
function Postcards({ s, run }: Pick<Props, "s" | "run">) {
  const { card, album = [], outing } = s;
  const together = journey(outing).visitor;
  const saved = album.some((c) => c.id === card?.id);
  if (!together && !card && !album.length) return null;
  return (
    <section className="postcards">
      <div className="row">
        {card && <Postcard card={card} />}
        <div>
          <strong>{card ? "串门明信片" : "来张合影吧"}</strong>
          <p>只画两只桌宠和布景，自定义形象使用内置替身。</p>
          <div className="line">
            {together && (
              <button onClick={() => run({ op: "photo" })}>
                <Camera size={16} /> 合影
              </button>
            )}
            {card && (
              <button
                disabled={saved}
                onClick={() =>
                  run({ op: "card", action: "save", id: card.id }, "已放进相册")
                }
              >
                {saved ? "已收藏" : "收进相册"}
              </button>
            )}
            {card && shareable(card, outing) && (
              <button
                onClick={() =>
                  confirm(
                    "把这张合影随花送给伙伴，并结束本次串门？只会发送内置装扮，不含桌面内容。",
                  ) &&
                  run(
                    { op: "card", action: "share", id: card.id },
                    "花和明信片已送出",
                  )
                }
              >
                随花送给伙伴
              </button>
            )}
          </div>
          {together &&
            !s.demo &&
            (!outing?.postcards || !outing.current?.guest) && (
              <small>中转或访客未提供合影所需的装扮，本次可在本机收藏。</small>
            )}
        </div>
      </div>
      {!!album.length && (
        <details>
          <summary>我的相册 · {album.length} 张</summary>
          <div>
            {album.map((c) => (
              <Postcard key={c.id} card={c} />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
export function InteractionPage({ s, run, page }: Props) {
  const [demo, preview] = useState<{
    motion: Interaction;
    exchange: "in" | "out";
  }>({ motion: "flower", exchange: "out" });
  const [kind, pick] = useState<keyof typeof wishes>("flower");
  const reply = demo.motion in responses;
  const shares = new Set(
    [
      s.shared,
      s.door?.current,
      ...s.mail.filter((m) => !m.incoming).map((m) => m.asset?.id),
    ].filter(Boolean) as string[],
  );
  const { pair, peer } = s;
  const select = (motion: Interaction) => preview({ ...demo, motion });
  return (
    <div className="interactions">
      <OutingControls s={s} run={run} page={page} />
      <Postcards s={s} run={run} />
      <section className="meadow exchange">
        <div className="greeting">
          <div className="preview-switch" role="group" aria-label="预览方向">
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
          <h2>{labels[demo.motion]}</h2>
          <p>{routines[demo.motion][demo.exchange][3]}</p>
        </div>
        <Stage state={s} scene={demo} />
      </section>
      <div className="exchange-heading">
        <div className="choice-tabs" role="group" aria-label="动作类型">
          <button aria-pressed={!reply} onClick={() => select(kind)}>
            送心意
          </button>
          <button aria-pressed={reply} onClick={() => select("pat")}>
            回礼预览
          </button>
        </div>
        <small>
          {s.prefs.reduced
            ? "已开启减少动态"
            : reply
              ? "打开来信后才能回礼"
              : "点选预览，确认后寄出"}
        </small>
      </div>
      <div className="gift-grid" data-reply={reply}>
        {reply
          ? replies.map((k) => (
              <button
                key={k}
                aria-pressed={demo.motion === k}
                onClick={() => select(k)}
              >
                {responses[k]}
              </button>
            ))
          : kinds.map((k) => {
              const Icon = icons[k];
              return (
                <button
                  key={k}
                  aria-pressed={demo.motion === k}
                  onClick={() => {
                    pick(k);
                    select(k);
                  }}
                >
                  <Icon aria-hidden="true" />
                  {wishes[k]}
                </button>
              );
            })}
      </div>
      <div className="gift-send">
        <button
          className="sample-mail"
          onClick={() =>
            run(
              { op: "simulate", kind: reply ? "heart" : kind },
              "收到一封模拟来信",
            )
          }
        >
          <PawPrint />
          模拟来信
        </button>
        {reply ? (
          <button className="primary" onClick={() => page(3)}>
            <Mail />
            去信箱回礼
          </button>
        ) : !pair ? (
          <button className="primary" onClick={() => page(4)}>
            去配对
          </button>
        ) : !s.actionsOnly && !s.shared ? (
          <button
            className="primary"
            disabled={!peer}
            onClick={() => {
              if (
                peer &&
                confirm(
                  "旧版中转需要内置狐狸信笺。为当前配对启用信笺？不会上传你的自定义形象或昵称。",
                )
              )
                void run({ op: "share", pair, peer }, "已启用信笺");
            }}
          >
            启用信笺
          </button>
        ) : (
          <button
            className="primary"
            onClick={() =>
              run(
                { op: "send", pair, kind },
                s.online ? "已加入发件箱" : "已暂存，联网后投递",
              )
            }
          >
            <Send />
            <span>
              寄给{peerName(s)} · {wishes[kind]}
            </span>
          </button>
        )}
      </div>
      {pair && s.door && (!reply || s.schedule) && (
        <details className="fold team-devices">
          <summary>
            <Clock3 size={16} />
            自动互动{" "}
            <small>
              {s.schedule ? "已开启 · " + wishes[s.schedule.kind] : "未开启"}
            </small>
            <ChevronDown size={16} />
          </summary>
          <Visits key={pair} s={s} run={run} kind={kind} />
        </details>
      )}
      {!!shares.size && (
        <details className="fold team-devices">
          <summary>
            旧版信笺与共享记录
            <ChevronDown size={16} />
          </summary>
          {[...shares].map((id) => (
            <div key={id} className="row">
              <small>
                {id === s.shared ? "当前记录" : "历史记录"} · {id.slice(0, 8)}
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
        </details>
      )}
    </div>
  );
}
