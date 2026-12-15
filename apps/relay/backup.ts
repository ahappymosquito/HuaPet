// 使用 SQLite 在线备份，复制不可变资源并逐项核对摘要和数据库完整性。
import { backup, DatabaseSync } from "node:sqlite";
import {
  mkdirSync,
  copyFileSync,
  readFileSync,
  readdirSync,
  rmSync,
  renameSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { dataDir, hash } from "./db";
export async function snapshot(src: string, dest: string) {
  const temp = dest + ".partial";
  mkdirSync(join(temp, "assets"), { recursive: true, mode: 0o700 });
  const path = join(temp, "relay.sqlite");
  const db = new DatabaseSync(join(src, "relay.sqlite"), { readOnly: true });
  try {
    await backup(db, path);
  } finally {
    db.close();
  }
  const copy = new DatabaseSync(path);
  try {
    if (copy.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok")
      throw Error("数据库校验失败");
    for (const r of copy
      .prepare("SELECT id,sha FROM versions WHERE revoked=0")
      .all()) {
      const f = String(r.id),
        out = join(temp, "assets", f);
      copyFileSync(join(src, "assets", f), out);
      if (hash(readFileSync(out)) !== r.sha) throw Error("素材校验失败");
    }
  } finally {
    copy.close();
  }
  renameSync(temp, dest);
}
if (process.argv[1]?.endsWith("backup.cjs")) {
  const root = resolve(dataDir(), "backups");
  snapshot(dataDir(), join(root, String(Date.now())))
    .then(() => {
      for (const f of readdirSync(root))
        if (
          /^\d{13}(\.partial)?$/.test(f) &&
          Number(f.slice(0, 13)) < Date.now() - 3 * 86400000
        )
          rmSync(join(root, f), { recursive: true });
    })
    .catch(() => {
      console.error("备份失败");
      process.exitCode = 1;
    });
}
