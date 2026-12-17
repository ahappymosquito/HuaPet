// 双人心跳检测与在线动作转发。仅同一配对的活跃连接可协商位置，断线后立即撤销，不落库。
import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";
import { upstream, type DuetState } from "../../packages/duet";
import type { Store } from "./db";

type Room = {
  pair: string;
  members: Map<string, WebSocket>;
  request?: string;
  starter?: string;
  linked?: boolean;
  timer?: NodeJS.Timeout;
};
export class Duets {
  private rooms = new Map<string, Room>();
  constructor(
    private db: Store,
    private sockets: Map<string, WebSocket>,
  ) {}
  private clear(room: Room) {
    clearTimeout(room.timer);
    room.request = room.starter = undefined;
    room.linked = false;
  }
  private publish(room: Room) {
    const ids = [...room.members.keys()].sort();
    for (const [id, ws] of room.members) {
      const state: DuetState = {
        type: "state",
        pair: room.pair,
        leader: id === ids[0],
        request: room.request,
        mode:
          ids.length !== 2
            ? undefined
            : room.linked
              ? "linked"
              : room.request
                ? room.starter === id
                  ? "asking"
                  : "asked"
                : "motion",
      };
      if (ws.readyState === 1) ws.send(JSON.stringify(state));
    }
  }
  attach(id: string, ws: WebSocket) {
    let room: Room | undefined;
    const leave = () => {
      if (!room || room.members.get(id) !== ws) return;
      this.clear(room);
      room.members.delete(id);
      if (!room.members.size) this.rooms.delete(room.pair);
      else this.publish(room);
      room = undefined;
    };
    // 断网或休眠时可能收不到 close，主动探测以免另一端一直显示在线。
    let alive = true;
    ws.on("pong", () => {
      alive = true;
    });
    const heartbeat = setInterval(() => {
      if (!alive || ws.readyState !== 1) {
        ws.terminate();
        return;
      }
      alive = false;
      ws.ping();
    }, 30000);
    heartbeat.unref();
    ws.once("close", () => {
      clearInterval(heartbeat);
      leave();
    });
    let start = 0,
      count = 0;
    ws.on("message", (buf, binary) => {
      if (binary || ws.readyState !== 1 || this.sockets.get(id) !== ws) return;
      if (Date.now() - start >= 1000) {
        start = Date.now();
        count = 0;
      }
      if (++count > 20) {
        ws.close(1008);
        return;
      }
      let raw: unknown;
      try {
        raw = JSON.parse(buf.toString());
      } catch {
        return;
      }
      const packet = upstream.safeParse(raw);
      if (!packet.success) return;
      const msg = packet.data,
        p = this.db.pair(id);
      if (!p || p.pair !== msg.pair) {
        leave();
        return;
      }
      if (msg.type === "hello") {
        if (room?.pair === p.pair) return;
        leave();
        room = this.rooms.get(p.pair) ?? { pair: p.pair, members: new Map() };
        if (room.members.has(id)) this.clear(room);
        room.members.set(id, ws);
        this.rooms.set(p.pair, room);
        this.publish(room);
        return;
      }
      if (!room || room.pair !== p.pair || room.members.get(id) !== ws) return;
      const peer = room.members.get(p.peer);
      if (!peer || peer.readyState !== 1 || this.sockets.get(p.peer) !== peer)
        return;
      if (msg.type === "move") {
        if (msg.move.type === "place" && !room.linked) return;
        if (peer.bufferedAmount < 8192) peer.send(JSON.stringify(msg));
        return;
      }
      const current = room;
      if (msg.action === "ask") {
        if (current.request || current.linked) return;
        current.request = randomUUID();
        current.starter = id;
        current.timer = setTimeout(() => {
          this.clear(current);
          this.publish(current);
        }, 30000);
        current.timer.unref();
      } else if (msg.action === "stop") {
        this.clear(current);
      } else {
        if (
          !current.request ||
          msg.request !== current.request ||
          current.starter === id ||
          current.linked
        )
          return;
        this.clear(current);
        current.linked = msg.action === "accept";
      }
      this.publish(current);
    });
  }
}
