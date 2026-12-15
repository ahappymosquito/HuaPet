// 管理员在私有终端生成一次性入驻码，可指定已有用户进行换机。
import { Store, dataDir } from "./db";
import { uuid } from "../../packages/protocol";
const db = new Store(dataDir());
const id = process.argv[2];
if (id && !db.one("SELECT id FROM users WHERE id=?", uuid.parse(id)))
  throw Error("用户不存在");
process.stdout.write(db.issue(id) + "\n");
db.db.close();
