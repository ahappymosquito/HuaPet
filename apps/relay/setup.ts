// 仅在中转服务器终端签发首次初始化码或独立的七天测试管理员。
import { Store, dataDir, hash, secret } from "./db";
import { derive } from "./portal";
import { hour } from "../../packages/protocol";

export async function testAdmin(db: Store) {
  if (
    !db.one("SELECT 1 FROM accounts WHERE pair IS NULL AND admin_until IS NULL")
  )
    throw Error("请先初始化站点管理员");
  const name = "test_" + secret().slice(0, 12).toLowerCase();
  const password = secret(),
    salt = secret();
  const verifier = (await derive(password, salt)).toString("hex");
  const expires = Date.now() + 7 * 24 * hour;
  db.run(
    "INSERT INTO accounts(name,salt,verifier,created,admin_until) VALUES(?,?,?,?,?)",
    name,
    salt,
    verifier,
    Date.now(),
    expires,
  );
  return { name, password, expires };
}
async function setup() {
  const db = new Store(dataDir());
  try {
    if (process.argv[2] === "--test-admin") {
      console.log(JSON.stringify(await testAdmin(db)));
      return;
    }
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
}
if (/[\\/]setup\.(?:ts|cjs)$/.test(process.argv[1] ?? "")) void setup();
