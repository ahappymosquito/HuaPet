// 离屏组装关节纹理。脸和头饰采自用户原图，右侧缺失区域、站姿与独立四肢取自补全素材。
import { createCanvas, loadImage, Path2D } from "@napi-rs/canvas";
export async function costume() {
  const [sheet, ref] = await Promise.all(
    ["pair", "reference"].map((k) =>
      loadImage("apps/desktop/art/" + k + ".png"),
    ),
  );
  const atlas = createCanvas(800, 1800),
    c = atlas.getContext("2d");
  const part = (shape: string, draw: () => void) => {
    c.save();
    c.clip(new Path2D(shape));
    draw();
    c.restore();
  };
  c.imageSmoothingQuality = "high";
  for (const girl of [false, true]) {
    c.save();
    if (girl) c.translate(0, 900);
    // 原图前景的人物轮廓足够完整，保留头套褶皱、牙齿与眼神。
    if (girl) {
      c.save();
      c.translate(29, -700);
      c.scale(2.76, 2.76);
      part(
        "M5 376Q6 349 19 346Q5 342 10 325Q15 313 27 319Q33 322 35 318Q47 307 66 304L64 295L47 291Q43 285 55 284L79 282L84 277Q70 271 68 260Q77 255 84 269Q91 254 101 256Q103 268 87 276L101 281L127 283Q138 287 127 291L107 294L105 301Q136 302 144 315Q156 305 165 320Q170 328 161 336Q183 334 179 354Q186 367 176 377Q175 397 162 412Q156 442 97 443Q39 444 19 415Q11 413 11 404Q-6 398 5 376Z",
        () => c.drawImage(ref, 0, 0),
      );
      c.restore();
    } else {
      // 右边被裁切的耳朵和后脑在底层补齐，原图保留到脸颊。
      part(
        "M312 138L370 142L407 152Q505 83 512 200L519 320Q531 487 265 504L312 138Z",
        () => c.drawImage(sheet, -244, 0),
      );
      const face = createCanvas(540, 520),
        f = face.getContext("2d");
      f.save();
      f.translate(38 - 187 * 2.84, 126 - 172 * 2.84);
      f.scale(2.84, 2.84);
      f.clip(
        new Path2D(
          "M188 245Q192 230 201 222L222 188Q218 177 225 173Q230 171 236 177L252 173Q252 151 272 148L274 140L278 141L277 148Q295 150 293 173L318 184L318 279Q303 306 251 304Q185 304 188 245Z",
        ),
      );
      f.drawImage(ref, 0, 0);
      f.restore();
      const mask = f.createLinearGradient(344, 0, 410, 0);
      mask.addColorStop(0, "white");
      mask.addColorStop(1, "transparent");
      f.globalCompositeOperation = "destination-in";
      f.fillStyle = mask;
      f.fillRect(0, 0, 540, 520);
      c.drawImage(face, 0, 0);
    }
    // 站姿、骨盆和脚踝。关节留有遮挡余量，脚跟伸出时由裤脚盖住。
    c.save();
    c.translate(213 - (girl ? 1222 : 531), 534 - 444);
    part(
      girl
        ? "M1101 458Q1222 445 1343 458Q1341 560 1383 613Q1459 740 1372 759Q1294 768 1242 788L1222 773L1198 787L1057 754Q990 737 1061 612Q1110 560 1101 458Z"
        : "M416 464Q521 455 625 467Q644 555 697 604Q764 754 686 753L548 779L520 765L504 778L374 756Q310 743 354 614Q397 538 416 464Z",
      () => c.drawImage(sheet, 0, 0),
    );
    c.restore();
    c.save();
    c.translate(590 - (girl ? 1340 : 632), 25 - 455);
    part(
      girl
        ? "M1345 501Q1398 469 1433 521L1503 594V656H1418L1390 613Q1348 596 1345 527Z"
        : "M641 496Q672 457 702 485L796 558V658H727L703 605Q639 568 641 467Z",
      () => c.drawImage(sheet, 0, 0),
    );
    c.restore();
    c.save();
    c.translate(582 - (girl ? 1239 : 540), 276 - 724);
    part(
      girl
        ? "M1240 754L1376 733L1395 872H1248Z"
        : "M541 752L686 737L704 872H551Z",
      () => c.drawImage(sheet, 0, 0),
    );
    c.restore();
    c.restore();
  }
  return atlas;
}
