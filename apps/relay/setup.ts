// 仅由服务器终端签发首位站点管理员的限时初始化码，数据库只留摘要。
import { Store, dataDir, hash, secret } from "./db";
const db = new Store(dataDir());
try {
  const value = secret();
  const changed = db.run(
    "UPDATE site SET setup=?,expires=? WHERE id=1 AND NOT EXISTS(SELECT 1 FROM accounts WHERE pair IS NULL)",
    hash(value),
    Date.now() + 30 * 60000,
  ).changes;
  console.log(
    changed
      ? "Admin setup code (30 min): " + value
      : "Site administrator already configured.",
  );
} finally {
  db.db.close();
}
