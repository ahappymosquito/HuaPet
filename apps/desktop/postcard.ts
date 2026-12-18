// 从串门双方的内置装扮组成明信片，校验本机收藏和赠送范围，不读取屏幕或外部图片。
import type { GuestLook, OutingState } from "../../packages/protocol";
import { visitingLook } from "./artwork";
import { visitActors } from "./journey";
import type { Local } from "./local";
import type { Snapshot } from "./model";
export type Card = {
  id: string;
  at: number;
  guest: GuestLook;
  host: GuestLook;
};
export function photograph(
  s: Pick<Snapshot, "pet" | "closet" | "outing" | "demo">,
  now: number,
): Card {
  const trip = s.outing?.current,
    actors = visitActors(s);
  if (!trip || !actors.visitor || trip.expires <= now)
    throw Error("等两只桌宠凑在一起再拍吧");
  return {
    id: trip.id,
    at: now,
    guest: visitingLook(actors.visitor) ?? {
      skin: "plum",
      skirt: "strawberry",
    },
    host: visitingLook(actors.pet) ?? { skin: "citrus", outfit: "berry" },
  };
}
export function shareable(card: Card, outing?: OutingState) {
  const v = outing?.current;
  return !!(
    outing?.postcards &&
    v?.guest &&
    v.host &&
    v.phase === "away" &&
    v.id === card.id
  );
}
export function album(db: Local) {
  return {
    card: db.get<Card | undefined>("card", undefined),
    album: db.get<Card[]>("album", []),
  };
}
export function keepCard(db: Local, id: string) {
  const { card, album: cards } = album(db);
  if (!card || card.id !== id) throw Error("请重新选择明信片");
  if (!cards.some((c) => c.id === id)) db.set("album", [card, ...cards]);
}
