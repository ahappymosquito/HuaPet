// 侧栏与配对页共用的角色状态。自己使用当前装扮，伙伴到访时使用邀请中的装扮，离线时灰显。
import React from "react";
import { together } from "./attention";
import { castPet, guestPet } from "./artwork";
import { Portrait } from "./canvas";
import type { Snapshot } from "./model";

export function Teammates({ s }: { s: Snapshot }) {
  const online = together(s);
  const visit = s.outing?.current;
  const partner =
    visit?.host &&
    visit.guest &&
    (visit.phase === "pending" || visit.phase === "away")
      ? guestPet(visit.guest)
      : castPet(s, s.pet.skin === "plum" ? "citrus" : "plum");
  const status = !s.pair
    ? "待连接"
    : online
      ? "在线"
      : s.push
        ? "离线"
        : "待确认";
  return (
    <span className="teammates">
      {[s.pet, partner].map((pet, i) => {
        const active = !i || online;
        const owner = i
          ? (s.pair && s.peerProfile?.name) || "伙伴"
          : s.profile?.name || "我";
        return (
          <span
            key={i}
            className="player"
            data-player={i ? "partner" : "me"}
            data-active={active}
            title={owner + " · " + pet.displayName}
            data-skin={pet.skin}
          >
            <Portrait p={pet} frame={active ? 9 : 0} />
            <b>{pet.displayName}</b>
            <small aria-live={i ? "polite" : undefined}>
              {i ? status : "在线"}
            </small>
          </span>
        );
      })}
      {online && (
        <span
          aria-hidden="true"
          className={s.prefs.reduced ? "team-ball" : "team-ball team-pass"}
        />
      )}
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
