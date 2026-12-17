// 信箱按日期和消息类型整理往来记录，保护未读正文，提供回复、回礼与动画回放。
import React, { useState, useEffect, useRef } from "react";
import {
  Mail,
  MailOpen,
  Gift,
  ChevronDown,
  Reply,
  PawPrint,
} from "lucide-react";
import { wishes, responses } from "../../packages/protocol";
import { Stage } from "./canvas";
import { Mailbox, peerName } from "./personal";
import { WeatherCard } from "./weather-panel";
import type { Bridge, Command, Snapshot, Scene, Mail as Letter } from "./model";
type Props = {
  s: Snapshot;
  run: (command: Command, message?: string) => ReturnType<Bridge["run"]>;
  focus: number;
  opened: string;
  scene?: Scene;
  open: (id: string) => void;
  compose: () => void;
  toPair: () => void;
  clearScene: () => void;
};
const filters = ["全部", "未读", "留言", "心意"] as const;
type Filter = (typeof filters)[number];
export function filterMail(mail: Letter[], filter: Filter, opened: string) {
  if (filter === "全部") return mail;
  if (filter === "未读") return mail.filter((m) => !m.seen || m.id === opened);
  return mail.filter((m) => !!m.text === (filter === "留言"));
}
const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("zh-CN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const actions = Object.keys(responses) as (keyof typeof responses)[];
const labels = { ...wishes, ...responses };
export function Inbox({
  s,
  run,
  focus,
  opened,
  scene,
  open,
  compose,
  toPair,
  clearScene,
}: Props) {
  const [filter, choose] = useState<Filter>("全部");
  const [limit, more] = useState(40);
  const attached = useRef<HTMLElement>(null);
  const unread = s.mail.filter((m) => !m.seen).length;
  const visible = filterMail(s.mail, filter, opened);
  const current = s.mail.find((m) => m.id === opened);
  const today = dateFormat.format(Date.now());
  useEffect(() => {
    if (!opened) return;
    if (!visible.some((m) => m.id === opened)) choose("全部");
    if (current && !current.text)
      attached.current?.scrollIntoView({ block: "nearest" });
  }, [opened, filter, limit]);
  function read(m: Letter) {
    if (opened === m.id) {
      open("");
      return;
    }
    open(m.id);
    if (m.text) {
      if (m.incoming && s.messages) compose();
      if (!m.seen) void run({ op: "open", id: m.id });
    } else {
      clearScene();
      void run({ op: "open", id: m.id });
    }
  }
  const max = Math.max(
    limit,
    opened ? visible.findIndex((m) => m.id === opened) + 1 : 0,
  );
  return (
    <div className="inbox">
      <Mailbox
        s={s}
        run={run}
        focus={focus}
        opened={opened}
        toPair={toPair}
        closeReply={() => open("")}
      />
      <WeatherCard s={s} run={run} inbox />
      <div
        className="choice-tabs mail-filters"
        role="group"
        aria-label="筛选信件"
      >
        {filters.map((value) => (
          <button
            key={value}
            aria-pressed={value === filter}
            onClick={() => {
              choose(value);
              open("");
              more(40);
            }}
          >
            {value}
            {value === "未读" && unread > 0 && <b>{unread}</b>}
          </button>
        ))}
      </div>
      {!visible.length && (
        <section className="empty">
          <MailOpen size={34} />
          <h3>
            {filter === "未读"
              ? "没有未读消息"
              : filter === "全部"
                ? "还没有往来记录"
                : "还没有" + filter}
          </h3>
          {filter === "全部" && !s.pair && (
            <button onClick={() => run({ op: "simulate" })}>
              <PawPrint />
              接收模拟来信
            </button>
          )}
        </section>
      )}
      {visible.slice(0, max).map((m, i) => {
        const date = dateFormat.format(m.created);
        const active = opened === m.id;
        const hidden = !m.seen && m.incoming && !active;
        const Icon = m.text ? (hidden ? Mail : MailOpen) : Gift;
        const sender = m.mock ? "模拟来信" : m.incoming ? peerName(s) : "我";
        const content = hidden
          ? m.text
            ? "有一句新留言，点开查看"
            : "有一份新心意，点开查看"
          : (m.text ?? wishes[m.kind]);
        return (
          <React.Fragment key={m.id}>
            {(!i || date !== dateFormat.format(visible[i - 1].created)) && (
              <h3 className="mail-date">{date === today ? "今天" : date}</h3>
            )}
            <article
              className="mail-item"
              ref={active ? attached : undefined}
              data-unread={!m.seen}
              data-active={active}
            >
              <button
                className="letter"
                aria-expanded={active}
                onClick={() => read(m)}
              >
                <span className="mail-mark" data-note={!!m.text}>
                  <Icon />
                </span>
                <span className="letter-copy">
                  <span className="letter-meta">
                    <strong>{sender}</strong>
                    {m.automatic && <small>自动</small>}
                    {!m.seen && <small className="unread-tag">未读</small>}
                    {m.pending && <small>待投递</small>}
                    <time dateTime={new Date(m.created).toISOString()}>
                      {timeFormat.format(m.created)}
                    </time>
                  </span>
                  <span className="letter-body">
                    {content}
                    {!hidden && m.answer && (
                      <small>
                        {m.incoming ? "我的回礼" : "收到回礼"} ·{" "}
                        {responses[m.answer]}
                      </small>
                    )}
                  </span>
                </span>
                {m.text ? (
                  m.incoming && s.messages ? (
                    <Reply aria-label="回复" />
                  ) : null
                ) : (
                  <ChevronDown />
                )}
              </button>
              {active && !m.text && (
                <div className="answers">
                  {scene?.exchange && scene.letterId === m.id && (
                    <div className="replay">
                      <Stage state={s} scene={scene} />
                      <span>
                        {scene.exchange === "in" ? "收到" : "送出"} ·{" "}
                        {labels[scene.motion]}
                      </span>
                    </div>
                  )}
                  {!m.answer &&
                    (m.pending ? (
                      <small>等待投递</small>
                    ) : m.incoming ? (
                      <div className="line">
                        <strong>回礼</strong>
                        {actions.map((kind) => (
                          <button
                            key={kind}
                            onClick={() =>
                              run({ op: "respond", id: m.id, kind })
                            }
                          >
                            {responses[kind]}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <small>已寄出，等待伙伴回礼</small>
                    ))}
                </div>
              )}
            </article>
          </React.Fragment>
        );
      })}
      {visible.length > max && (
        <button onClick={() => more(max + 40)}>查看更早的消息</button>
      )}
    </div>
  );
}
