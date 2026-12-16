// 桌面与离屏预览共用原尺寸纹理，部位裁剪和曲面投影在绘制时完成。
import { createCanvas, loadImage } from "@napi-rs/canvas";
export async function costume() {
  const img = await loadImage("apps/desktop/art/pair.png");
  const sheet = createCanvas(img.width, img.height);
  sheet.getContext("2d").drawImage(img, 0, 0);
  return sheet;
}
