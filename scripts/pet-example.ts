// 从花伴自带小狐狸绘制可直接导入的 v1 样例图集和回家横条，再用正式导入器校验。
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { animal, type Ink, type Pose } from "../packages/animals";
import { rows } from "../apps/desktop/artwork";
import { importAtlas, bindStrip } from "../apps/desktop/import-art";

Object.assign(globalThis, { Path2D });
const poses: Pose[] = [
  "rest",
  "run",
  "run",
  "wave",
  "air",
  "sleep",
  "sniff",
  "type",
  "read",
];
function draw(poses: Pose[], counts: number[]) {
  const canvas = createCanvas(1536, 208 * poses.length);
  const c = canvas.getContext("2d");
  for (const [r, pose] of poses.entries()) {
    for (let i = 0; i < counts[r]; i++) {
      const phase = (2 * Math.PI * i) / counts[r];
      c.save();
      c.translate(
        i * 192 + 96,
        r * 208 +
          191 -
          (pose === "air" ? 30 * Math.sin((Math.PI * i) / (counts[r] - 1)) : 0),
      );
      c.scale(r === 2 ? -0.65 : 0.65, 0.65);
      c.translate(-128, -236);
      animal(c as unknown as Ink, false, pose, phase, 0, 1);
      c.restore();
    }
  }
  return canvas.toBuffer("image/png");
}
const atlas = draw(
    poses,
    rows.map((row) => row.length),
  ),
  home = draw(["happy"], [8]);
await bindStrip(await importAtlas(atlas), "return", home, 8, 8);
mkdirSync(".tmp", { recursive: true });
const dir = mkdtempSync(resolve(".tmp", "pet-example-"));
writeFileSync(join(dir, "fox-v1.png"), atlas);
writeFileSync(join(dir, "return-8x8fps.png"), home);
console.log(dir);
