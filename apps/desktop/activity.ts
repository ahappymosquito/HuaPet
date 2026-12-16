// 本地日常道具。以脚底为参考，按拍点计算乐器、食物、跳绳和抛接物的轨迹。
import { pen, type Ink } from "../../packages/animals";
import type { Motion } from "./model";

const unit = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => unit(v) ** 2 * (3 - 2 * unit(v));
function cameraLift(t: number) {
  const u = t % 2.6;
  return ease((u - 0.35) / 0.65) * (1 - ease((u - 1.4) / 0.55));
}
export function rope(c: Ink, t: number, behind: boolean) {
  const z = Math.cos(t * 1.42 * 2 * Math.PI);
  if (z > 0 !== behind) return;
  const y = 173 - ((z > 0 ? 214 : 97) * z * 4) / 3;
  pen(c).path("M64 173 C-15 " + y + " 271 " + y + " 192 173", "", 5, "#cb525c");
}
export function activity(c: Ink, m: Motion, t: number) {
  const { group, oval, path, fade } = pen(c, "#56383b");
  const tau = 2 * Math.PI,
    a = t * tau,
    s = Math.sin(a),
    b = Math.cos(a);
  const glint = (x: number, y: number, r = 1) =>
    group(
      x,
      y,
      0.12 * s,
      () =>
        path(
          "M0 -15Q2 -2 12 0Q2 2 0 15Q-2 2 -12 0Q-2 -2 0 -15",
          "#fff4b8",
          2.4,
          "#dc8e32",
        ),
      r,
      r,
    );
  const steam = (x: number, y: number) => {
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.57 + i / 3) % 1;
      group(x + i * 28 + 4 * Math.sin(t * 6 + i), y - 51 * u, 0.08 * s, () => {
        c.globalAlpha *= Math.sin(u * Math.PI);
        path("M0 0Q-9 -8 0 -17T1 -33", "", 7, "#fffef5df");
      });
    }
  };
  switch (m) {
    case "drum": {
      group(128, 200 + 2 * Math.sin(2 * a), 0, () => {
        path(
          "M-56 -14V17C-54 40 54 40 56 17V-14Z",
          fade(-15, 31, "#fa8071", "#c74649"),
        );
        path("M-53 16L-39 -5L-20 26L0 0L19 26L39 -5L54 15", "", 4, "#ffdb82");
        oval(0, -14, 56, 16, "#fff0c7", 4);
        oval(0, -16, 46, 10, "#ffd891");
        for (const d of [-1, 1]) {
          const k = (1 + d * Math.sin(a * 2)) * 0.5;
          const x = d * (20 + 12 * k),
            y = -18 - 44 * k;
          path("M" + d * 66 + " -25L" + x + " " + y, "", 9);
          path("M" + d * 66 + " -25L" + x + " " + y, "", 4, "#ffc276");
          oval(x, y, 9, 9, "#67c4be", 3);
          if (k < 0.12) glint(d * 39, -32, 0.65 * ease(1 - k / 0.12));
        }
      });
      break;
    }
    case "guitar": {
      group(128, 189, -0.33 + 0.05 * s, () => {
        path("M-15 -12L86 -8V7L-16 12Z", "#965343", 3);
        path("M80 -12H110L115 0L110 12H80Z", "#ffc767", 3);
        for (const x of [88, 99, 110])
          for (const side of [-1, 1]) oval(x, side * 14, 4, 5, "#fff4cc", 2);
        path(
          "M-16 -29C20 -49 45 -13 26 6Q40 35 1 31Q-12 28 -26 36C-81 61 -95 -51 -39 -34Q-28 -25 -16 -29Z",
          fade(-36, 36, "#ffdf7d", "#f19145"),
        );
        oval(-10, 0, 16, 16, "#884133", 4, "#fff0ac");
        path("M-47 -9V10", "", 8);
        for (const y of [-5, 0, 5])
          path("M-47 " + y + "H89", "", 1.5, "#ffeecd");
        oval(-35, 12 * Math.sin(a * 2), 12, 9, "#f7c899", 3);
      });
      break;
    }
    case "camera": {
      const u = t % 2.6;
      const take = cameraLift(t);
      group(128, 189 - 54 * take, -0.05 * b, () => {
        if (u > 1.45) {
          const d = ease((u - 1.45) / 0.73);
          group(-27 - 46 * d, -16 - 48 * d, -0.23 * d, () => {
            c.globalAlpha *= ease((2.6 - u) / 0.24);
            path("M-23 -31H23V28H-23Z", "#fff9ed", 3);
            path("M-18 -25H18V14H-18Z", "#96d6ee", 0);
            oval(9, -16, 5, 5, "#ffe781");
            path("M-18 3Q-9 -16 5 2L18 -6V14H-18Z", "#6cb99b", 0);
          });
        }
        path(
          "M-53 -22Q-53 -32 -41 -32H-22L-16 -42H15L22 -32H43Q53 -32 53 -22V22Q53 31 43 31H-43Q-53 31 -53 22Z",
          fade(-32, 32, "#f6fbff", "#a2bfd8"),
        );
        path("M-51 -7H51V12H-51Z", "#4a8ba5", 0);
        oval(0, 0, 25, 25, "#fff8e8", 3.5);
        oval(0, 0, 18, 18, "#30455c", 3);
        oval(-5, -5, 6, 6, "#99e8ef");
        oval(6, 6, 3, 3, "#79a2ef");
        oval(38, -20, 6, 5, "#ffc853", 2.5);
        const flash = Math.max(0, 1 - Math.abs(u - 1.2) * 6);
        if (flash > 0) glint(38, -20, 3 * flash);
      });
      break;
    }
    case "paint": {
      const p = ease(t / 3.7);
      const colors = [
        "#fa7882",
        "#ffb348",
        "#ffe67d",
        "#69c695",
        "#61b8ed",
        "#b69bdc",
      ];
      for (let i = 0; i < colors.length; i++) {
        c.beginPath();
        c.arc(128, 61, 122 - i * 9, 0, -Math.PI * p, true);
        c.lineWidth = 10;
        c.strokeStyle = colors[i];
        c.stroke();
      }
      const x = 128 + 97 * Math.cos(Math.PI * p),
        y = 61 - 97 * Math.sin(Math.PI * p);
      group(225, 61, 0.34, () => {
        path("M-5 10L0 76L6 11Z", "#fcaf64", 3);
        path("M-7 11Q-16 1 2 -20Q-1 -9 7 -4Q16 4 6 12Z", "#f57586", 3);
      });
      glint(x, y, 1 + 0.18 * s);
      glint(212, 48, 0.45 + 0.07 * b);
      break;
    }
    case "windmill": {
      path("M177 185L225 46", "", 8);
      path("M177 185L225 46", "", 3, "#e9bf6b");
      group(225, 46, t * 5 - Math.sin(3 * t) * 0.88, () => {
        for (let i = 0; i < 4; i++)
          group(0, 0, (i * Math.PI) / 2, () => {
            path(
              "M0 0Q-11 -33 29 -45L23 -12Z",
              ["#fb8884", "#ffce61", "#88dcc7", "#9da7ed"][i],
              3,
            );
            path("M0 0L23 -12L12 -22Z", "#ffffff94", 1.5);
          });
        oval(0, 0, 8, 8, "#fffbde", 3);
      });
      break;
    }
    case "butterfly": {
      const u = (t / 2.8) * tau;
      const x = 133 + 119 * Math.cos(u),
        y = 35 - 54 * Math.sin(u) + 14 * Math.sin(u * 2);
      for (let i = 1; i < 5; i++)
        oval(
          133 + 119 * Math.cos(u - 0.1 * i),
          35 - 54 * Math.sin(u - 0.1 * i) + 14 * Math.sin((u - 0.1 * i) * 2),
          4 - i * 0.65,
          4 - i * 0.65,
          "#ed985e",
        );
      group(x, y, 0.31 * Math.sin(u), () => {
        for (const d of [-1, 1])
          group(
            0,
            0,
            0,
            () => {
              path(
                "M0 0C-3 -26 33 -37 28 -13Q28 -5 18 1C42 18 4 31 0 0Z",
                "#aba2ee",
                3,
              );
              oval(16, -13, 6, 7, "#ffdaac");
              oval(12, 8, 4, 4, "#fff2d7");
            },
            d * (0.33 + 0.67 * Math.abs(Math.cos(3 * a))),
            1,
          );
        path("M0 -5V8M0 -5L-5 -11M0 -5L6 -11", "", 3);
      });
      break;
    }
    case "fishing": {
      const u = t % 2.8,
        got = ease((u - 1.55) / 0.58) * (1 - ease((u - 2.42) / 0.38));
      const y = 207 + 3 * s - 104 * got,
        x = 266 - 9 * got;
      oval(261, 225, 57 + 5 * s, 9, "#bde7ecb0", 2.5, "#4c91ad");
      path(
        "M176 193Q206 " + (14 - 70 * got) + " 270 " + (72 - 87 * got),
        "",
        6,
        "#8e4e30",
      );
      path(
        "M270 " + (72 - 87 * got) + "Q" + (263 + 6 * s) + " 78 " + x + " " + y,
        "",
        2,
        "#695259",
      );
      group(x, y, 0.1 * b + 0.19 * got * Math.sin(4 * a), () => {
        const catchFish = ease(got / 0.28);
        if (catchFish < 1)
          group(0, 0, 0, () => {
            c.globalAlpha *= 1 - catchFish;
            oval(0, 0, 8, 12, "#fb7465", 3);
            path("M-7 1H7", "", 5, "#fffadc");
          });
        if (catchFish > 0) {
          c.globalAlpha *= catchFish;
          c.scale(catchFish, catchFish);
          path("M0 20L-16 42L14 42Z", "#ffa762", 3);
          oval(0, 11, 15, 23, "#ff9864", 3);
          oval(-5, 2, 4, 4, "#4e3438");
          path("M-13 13Q0 22 14 13", "", 4, "#ffe3ab");
        }
      });
      break;
    }
    case "basket": {
      const u = t % 1;
      const arc = 1 - (2 * u - 1) ** 2;
      group(219 + 6 * s, 207 - 66 * arc, t * 3, () => {
        oval(0, 0, 27, 27, "#ff9342", 3.8);
        path(
          "M-27 0H27M0 -27V27M-18 -19Q-2 0 -18 19M18 -19Q2 0 18 19",
          "",
          2.7,
        );
      });
      break;
    }
    case "rope": {
      const k = (t * 1.42) % 1;
      rope(c, t, false);
      for (const d of [-1, 1])
        group(128 + 64 * d, 173, d * 0.6 * Math.sin(k * tau), () =>
          path("M0 -12V12", "", 11, "#276575"),
        );
      break;
    }
    case "skate": {
      group(128, 235, 0.025 * s, () => {
        for (const x of [-54, 54]) {
          oval(x, 8, 12, 12, "#46708c", 3);
          group(x, 8, t * 8, () => path("M-6 0H6M0 -6V6", "", 3, "#9de2e0"));
        }
        path(
          "M-92 -9Q-90 5 -62 5H64Q89 4 94 -9Q97 -19 87 -14Q76 -7 54 -7H-58Q-73 -6 -85 -15Q-94 -19 -92 -9Z",
          "#f48566",
          3,
        );
      });
      for (let i = 0; i < 3; i++)
        path(
          "M" +
            (-1 + i * 6) +
            " " +
            (205 - i * 14) +
            "h" +
            (19 + 11 * Math.sin(a + i)),
          "",
          4,
          "#68b7d2",
        );
      break;
    }
    case "bath": {
      steam(34, 94);
      steam(195, 101);
      group(128, 193, 0, () => {
        path(
          "M-110 -13L-96 28C-58 45 58 45 96 28L110 -13Z",
          fade(-13, 38, "#ffce8d", "#cb754b"),
        );
        for (let i = -3; i <= 3; i++)
          path("M" + i * 29 + " -10L" + i * 25 + " 31", "", 2.6, "#a66442");
        path("M-100 15Q0 40 100 15", "", 6, "#65443e");
        oval(0, -13, 110, 18, "#ffda99", 4);
        oval(0, -12, 99, 12, "#84dad8", 3);
        for (let i = 0; i < 14; i++) {
          const r = 10 + 3 * Math.cos(i * 8 + b);
          oval(
            i * 14 - 92,
            -14 + 4 * Math.sin(a + i),
            r,
            r * 0.8,
            "#fffdfa",
            1.5,
            "#92c7cf",
          );
        }
        group(52 + 7 * b, -34 + 3 * s, 0.17 * s, () => {
          oval(2, 6, 22, 12, "#ffcf47", 3);
          oval(-9, -6, 14, 14, "#ffdd54", 3);
          oval(-22, -3, 7, 4, "#ff8534", 2);
          oval(-13, -9, 2.8, 2.8, "#543235");
        });
      });
      break;
    }
    case "quilt": {
      path(
        "M44 155Q127 185 212 155L234 219Q220 244 130 236Q37 242 22 219Z",
        fade(155, 235, "#94bddc", "#637bc1"),
      );
      path("M42 145Q128 178 214 145L220 164Q128 196 36 164Z", "#fff4de", 4);
      for (let i = -2; i <= 2; i++)
        glint(128 + i * 39, 206 - 7 * (i % 2), 0.61);
      break;
    }
    case "noodle": {
      steam(62, 170);
      const u = (t * 0.65) % 1,
        h = 24 + 27 * Math.sin(Math.PI * u);
      for (let i = -1; i <= 1; i++) {
        const x = i * 9 + 132;
        path(
          "M" +
            x +
            " 190q" +
            6 * Math.sin(a + i) +
            " -12 1 -24L" +
            (x + 3) +
            " " +
            (189 - h),
          "",
          5,
          "#e09339",
        );
      }
      for (const dy of [0, 8])
        path(
          "M132 " + (188 - h + dy) + "L222 " + (164 - h + dy),
          "",
          4.5,
          "#844433",
        );
      path("M72 190H184Q171 232 128 232Q85 232 72 190Z", "#ef7666", 4);
      oval(128, 189, 56, 11, "#fff9df", 3.5);
      oval(128, 190, 46, 6, "#ecae56");
      for (let i = 0; i < 6; i++)
        oval(
          95 + i * 13,
          188 + 2 * Math.sin(a + i),
          5,
          2.6,
          i % 2 ? "#68ab68" : "#fff6bb",
        );
      path("M84 208Q128 223 172 208", "", 4, "#fff0d4");
      break;
    }
    case "melon": {
      const u = (t * 0.66) % 1;
      group(128, 182 - 28 * Math.sin(u * Math.PI), 0.1 * b, () => {
        path("M-63 -10H63C52 65 -52 65 -63 -10Z", "#56b786", 4);
        path("M-54 -9H54C43 50 -43 50 -54 -9Z", "#fff6cd", 0);
        const bites = Math.min(3, Math.floor(t * 0.66));
        path(
          "M-47 -8L-25 -8" +
            (bites > 1 ? "q8 17 17 0" : "h17") +
            (bites > 0 ? "q11 23 22 0" : "h22") +
            (bites > 2 ? "q8 17 17 0" : "h17") +
            "H47C34 40 -34 40 -47 -8Z",
          "#ff6571",
          1.8,
          "#b4484b",
        );
        for (const x of [-32, -15, 5, 24])
          oval(x, 14 - Math.abs(x) * 0.29, 2, 3.4, "#673f3a");
      });
      break;
    }
    case "milk": {
      const drink = (1 + Math.cos(a / 2.4)) * 0.5;
      group(136, 187 + 8 * (1 - drink), 0.08 * s, () => {
        path("M-8 -14L-18 -48", "", 9, "#457580");
        path("M-8 -14L-18 -48", "", 4, "#d8fbff");
        path("M-34 -17H34L27 39Q0 47 -27 39Z", "#ffefd8", 4);
        const y = -12 + 32 * unit(t / 5);
        path(
          "M-28 " +
            y +
            "Q0 " +
            (y + 6 * s) +
            " 28 " +
            y +
            "L23 36Q0 41 -23 36Z",
          "#d58c64",
          0,
        );
        for (let i = 0; i < 6; i++)
          oval(
            ((i % 3) - 1) * 15 + 3 * Math.sin(a + i),
            31 - Math.floor(i / 3) * 11,
            5,
            5,
            "#482c37",
          );
        oval(0, -15, 38, 8, "#80cfc3", 3);
      });
      break;
    }
    case "corn": {
      group(128, 192, 0.055 * s, () => {
        path("M-51 -18H51L40 40H-40Z", "#fff5da", 3.7);
        for (let i = -2; i <= 2; i++)
          path("M" + i * 20 + " -17l" + -i * 2 + " 53", "", 9, "#ee6467");
        for (let i = 0; i < 10; i++) {
          const u = (t * 0.9 + i * 0.3) % 1;
          const y =
            -21 -
            (i % 2) * 8 -
            (i % 4 === 0 ? Math.pow(Math.sin(Math.PI * u), 3) * 69 : 0);
          group(i * 10 - 44, y, u * tau, () => {
            oval(-5, -2, 8, 8, "#ffebac", 2.4);
            oval(4, -6, 8, 8, "#fff4c9", 2);
            oval(3, 3, 9, 8, "#ffdd83", 2);
            oval(1, -1, 7, 5, "#ffe9ab");
          });
        }
      });
      break;
    }
  }
}
