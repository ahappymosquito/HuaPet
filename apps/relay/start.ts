// 仅在本机回环地址提供中转服务，支持 systemd 优雅退出。
import { createRelay } from "./server";
import { dataDir } from "./db";
const app = createRelay(dataDir());
app
  .listen({ host: "127.0.0.1", port: Number(process.env.PORT || 17861) })
  .catch(() => {
    console.error("中转启动失败");
    process.exit(1);
  });
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => void app.close());
