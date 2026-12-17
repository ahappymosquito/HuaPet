// 侧栏和配对页共用的双人传球图标。本机常亮，伙伴按当前配对的实时状态从石像变为彩色。
import React from "react";
import { together } from "./attention";
import type { Snapshot } from "./model";

function Player({ partner, active }: { partner?: boolean; active: boolean }) {
  return (
    <g
      data-player={partner ? "partner" : "me"}
      data-active={active}
      transform={partner ? "translate(144 0) scale(-1 1)" : undefined}
      stroke="var(--edge)"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <ellipse
        cx="35"
        cy="58"
        rx="23"
        ry="3"
        fill="#452717"
        opacity=".12"
        stroke="none"
      />
      {!active && <path fill="#b5b7b8" d="M15 58l3-6h33l4 6z" />}
      <g fill="var(--suit)">
        {active ? (
          <>
            <path d="M27 40l-8 6-5-2q-4 1-3 6l7 4q3 1 6-1l9-6m3-1 1 9q1 3 5 2h7q3-5-4-7l-1-10" />
            <path d="M30 31 16 34q-6 2-3 7t9 0l8-2m12-2 9 3q4 1 7-4l2-4q-2-7-8-3l-3 3-5-2" />
          </>
        ) : (
          <>
            <path d="M24 39v9q-6 1-4 5h12l3-8 2 8h12q2-5-4-6v-8" />
            <path d="M27 30q-9 1-9 13l4 3 6-3m14-12q9 0 9 12l-4 3-6-4" />
          </>
        )}
        <path d="M25 31l-2 10 4 5 15 1 4-6-2-11z" />
        <path fill="var(--trim)" d="M25 32l11 6 9-6-1 6-8 5-12-6z" />
        <g transform={active ? "rotate(-7 35 30)" : undefined}>
          <path d="M16 22Q16 6 33 6t19 15q2 14-16 14-20 0-20-13z" />
          <path d="M28 9 35 2l6 10-6 5z" fill="var(--trim)" />
          <path
            d="M23 19q1-5 8-4l17-1q8 0 6 10t-22 7q-11-1-9-12z"
            fill={active ? "#253744" : "#93999e"}
          />
          <path d="M17 16h4v12h-5q-5-6 1-12z" fill="var(--trim)" />
          {active ? (
            <>
              <path
                d="M34 24q2-7 5-1m6 0q2-7 4-1"
                fill="none"
                stroke="#fff8d8"
                strokeWidth="2.5"
              />
              <path d="M23 13l3-2" stroke="white" strokeWidth="2.5" />
            </>
          ) : (
            <>
              <path d="M32 23h5m6 0h5" stroke="#61676d" strokeWidth="2.5" />
              <path
                d="M25 8l4 5-3 4 4 3M45 33l-4-6 3-2"
                fill="none"
                strokeWidth="1.2"
              />
              <path
                d="M32 7l3-4 2 7zM17 16h4l-5 7z"
                stroke="none"
                fill="#edeff0"
              />
            </>
          )}
        </g>
      </g>
      {!active && <path d="M28 37l4 4-3 4 4 3m10 5-4 3" fill="none" />}
    </g>
  );
}

export function Teammates({ s }: { s: Snapshot }) {
  const online = together(s);
  const status = !s.pair
    ? "待连接"
    : online
      ? "在线"
      : !s.push
        ? "待确认"
        : "离线";
  const me = s.profile?.name || "我";
  const peer = (s.pair && s.peerProfile?.name) || "伙伴";
  return (
    <span className="teammates">
      <svg className="players" viewBox="0 0 144 62" aria-hidden="true">
        <Player active />
        <Player partner active={online} />
        <g
          className={online && !s.prefs.reduced ? "team-pass" : undefined}
          fill="none"
          strokeLinecap="round"
          strokeWidth="2"
        >
          {!online && <path d="M56 22q2-5 6-7m1 6 2-2" stroke="#d48225" />}
          <circle cx="73" cy="11" r="8" fill="#fffcdf" stroke="#8c5129" />
          <path d="M66 9q8 5 12-3m-5 5q5 1 5 6" stroke="#df712a" />
        </g>
      </svg>
      <span className="player" data-active="true">
        <b title={me}>{me}</b>
        <small>在线</small>
      </span>
      <span className="player" data-active={online}>
        <b title={peer}>{peer}</b>
        <small aria-live="polite">{status}</small>
      </span>
    </span>
  );
}

export function PairPresence({
  s,
  toPair,
}: {
  s: Snapshot;
  toPair: () => void;
}) {
  return (
    <button
      type="button"
      className="pair-presence"
      title="打开双人配对"
      onClick={toPair}
    >
      <Teammates s={s} />
    </button>
  );
}
