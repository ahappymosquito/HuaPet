// 按串门编号保存内置装扮与明确随花送出的合影，校验访客、期限和终态，重复请求不重复结算。
import {
  lifetime,
  outingDuration,
  outingRequest,
  guestLook,
  postcard,
  type OutingState,
} from "../../packages/protocol";
import type { Store } from "./db";
function check(ok: unknown, statusCode = 409): asserts ok {
  if (!ok) throw Object.assign(Error("outing"), { statusCode });
}
function mode(s: Store, user: string, pair: string) {
  return (
    s.one("SELECT mode FROM hospitality WHERE user=? AND pair=?", user, pair)
      ?.mode ?? "off"
  );
}
export function readOuting(
  s: Store,
  u: string,
  pair: string,
  peer: string,
  now = Date.now(),
): OutingState {
  const row = s.one(
    "SELECT o.*,g.appearance,c.card FROM outings o LEFT JOIN outing_looks g ON g.id=o.id LEFT JOIN outing_cards c ON c.id=o.id WHERE o.pair=? ORDER BY o.rowid DESC LIMIT 1",
    pair,
  );
  return {
    guestLooks: true,
    postcards: true,
    now,
    mode: mode(s, u, pair),
    peerMode: mode(s, peer, pair),
    current:
      row && row.expires > now
        ? {
            id: row.id,
            host: row.guest !== u,
            guest: row.appearance
              ? guestLook.parse(JSON.parse(row.appearance))
              : undefined,
            card: row.card ? postcard.parse(JSON.parse(row.card)) : undefined,
            phase: row.phase,
            expires: row.expires,
          }
        : undefined,
    gifts: s.one(
      "SELECT COUNT(*) n FROM outings WHERE pair=? AND guest=? AND phase='gift' AND expires>?",
      pair,
      u,
      now - lifetime + outingDuration,
    )!.n,
  };
}
export function changeOuting(
  s: Store,
  u: string,
  raw: unknown,
  now = Date.now(),
) {
  const b = outingRequest.parse(raw);
  return s.tx(() => {
    const p = s.pair(u);
    check(p && p.pair === b.pair, 403);
    const { pair, peer } = p;
    const expires = now + outingDuration;
    if ("mode" in b) {
      s.run(
        "INSERT OR REPLACE INTO hospitality VALUES(?,?,?)",
        u,
        pair,
        b.mode,
      );
      if (b.mode === "off")
        s.run(
          "UPDATE outings SET phase='ended' WHERE pair=? AND guest=? AND phase IN ('pending','away')",
          pair,
          peer,
        );
      return peer;
    }
    const row = s.one("SELECT * FROM outings WHERE id=?", b.id);
    if (b.action === "invite") {
      if (row) {
        check(row.pair === pair && row.guest === u);
        return peer;
      }
      check(mode(s, peer, pair) !== "off", 403);
      check(
        !s.one(
          "SELECT 1 FROM outings WHERE pair=? AND phase IN ('pending','away') AND expires>?",
          pair,
          now,
        ),
      );
      s.run(
        "INSERT INTO outings VALUES(?,?,?,'pending',?)",
        b.id,
        pair,
        u,
        expires,
      );
      if (b.guest)
        s.run(
          "INSERT INTO outing_looks(id,appearance) VALUES (?,?)",
          b.id,
          JSON.stringify(b.guest),
        );
      return peer;
    }
    check(row && row.pair === pair, 403);
    const guest = row.guest === u;
    check(guest === (b.action === "recall"), 403);
    const phase =
      b.action === "accept" ? "away" : b.action === "gift" ? "gift" : "ended";
    if (row.phase === phase) return peer;
    check(row.expires > now);
    if (b.action === "accept" || b.action === "decline")
      check(row.phase === "pending");
    else if (guest) check(row.phase === "pending" || row.phase === "away");
    else check(row.phase === "away");
    if (b.action === "gift" && b.hostLook) {
      const look = s.one(
        "SELECT appearance FROM outing_looks WHERE id=?",
        b.id,
      );
      check(look);
      const card = postcard.parse({
        guest: JSON.parse(look.appearance),
        host: b.hostLook,
      });
      s.run("INSERT INTO outing_cards VALUES(?,?)", b.id, JSON.stringify(card));
    }
    s.run(
      "UPDATE outings SET phase=?,expires=? WHERE id=?",
      phase,
      expires,
      b.id,
    );
    return peer;
  });
}
