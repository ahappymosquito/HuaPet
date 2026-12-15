// 模拟断电重启和游标恢复，确保发件箱、已读状态和动作认领保持一致。
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Local } from "../apps/desktop/local";
import { builtin, type Letter } from "../packages/protocol";
test("本地换装、模拟来信、待发记录跨重启，恢复快照不重播已读信", () => {
  const dir = mkdtempSync(join(tmpdir(), "huapet-recovery-"));
  const file = join(dir, "local.sqlite");
  let db = new Local(file);
  try {
    const pair = randomUUID(),
      peer = randomUUID();
    const letter: Letter = {
      id: randomUUID(),
      pair,
      nonce: randomUUID(),
      incoming: true,
      created: Date.now(),
      answer: null,
      asset: null,
      kind: "cheer",
    };
    const batch = {
      pair,
      peer,
      more: false,
      cursor: 10,
      reset: false,
      letters: [letter],
      revoked: [],
    };
    const mock = db.simulate();
    db.set("pet", builtin("bun"));
    assert.equal(db.apply(batch, true).length, 1);
    db.put({ ...letter, seen: true });
    const nonce = randomUUID();
    db.enqueue({
      path: "visits",
      body: { pair, nonce, version: randomUUID(), kind: "tea" },
    });
    db.db.close();
    db = new Local(file);
    assert.equal(db.pet.skin, "bun");
    assert.ok(db.mail().some((m) => m.id === mock.id));
    assert.equal(db.jobs()[0].body.nonce, nonce);
    assert.equal(db.apply(batch, true).length, 0);
    assert.equal(db.apply({ ...batch, reset: true }, true).length, 0);
    assert.ok(db.mail().find((m) => m.id === letter.id)?.seen);
    assert.equal(db.get("cursor", 0), 10);
    db.apply(
      {
        ...batch,
        letters: [{ ...letter, incoming: false, id: randomUUID(), nonce }],
      },
      true,
    );
    assert.equal(db.jobs().length, 0);
  } finally {
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("关闭来访和过期动画都只留信，解绑时清除对应本地记录", () => {
  const db = new Local(":memory:");
  const pair = randomUUID(),
    peer = randomUUID();
  const m: Letter = {
    id: randomUUID(),
    pair,
    nonce: randomUUID(),
    incoming: true,
    created: Date.now() - 180000,
    answer: null,
    asset: null,
    kind: "star",
  };
  const batch = {
    pair,
    peer,
    more: false,
    cursor: 55,
    reset: false,
    letters: [m],
    revoked: [],
  };
  assert.equal(db.apply(batch, true).length, 0);
  assert.equal(
    db.apply(
      { ...batch, letters: [{ ...m, id: randomUUID(), created: Date.now() }] },
      false,
    ).length,
    0,
  );
  assert.equal(db.mail().length, 2);
  db.apply(
    { ...batch, pair: null, peer: null, letters: [], reset: true, cursor: 0 },
    true,
  );
  assert.equal(db.mail().length, 0);
  db.db.close();
});
