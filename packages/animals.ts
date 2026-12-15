// 原创分层矢量角色。按动作相位控制耳尖、脚掌、尾巴、围巾和表情。
export type Pose =
  "rest" | "blink" | "happy" | "sleep" | "wave" | "run" | "sniff" | "stretch";
export function animal(bunny: boolean, pose: Pose = "rest", step = 0) {
  const t = (step * Math.PI) / 4,
    swing = Math.sin(t),
    bob = Math.cos(t);
  const fur = bunny ? "#fffcf1" : "#ff9953",
    light = bunny ? "#ffffff" : "#ffb865",
    shadow = bunny ? "#e4d9d1" : "#dc6336";
  const ink = bunny ? "#67505a" : "#62352e",
    scarf = bunny ? "#70b4db" : "#27816c",
    dark = bunny ? "#427da9" : "#155956";
  const happy = pose === "happy" || pose === "wave",
    sleep = pose === "sleep",
    run = pose === "run";
  const wag = swing * (happy ? 19 : 10),
    nod = sleep
      ? 12
      : pose === "sniff"
        ? 7 * bob
        : pose === "stretch"
          ? -10
          : happy
            ? swing * 5
            : 2 * bob;
  const bodyY = run ? Math.abs(swing) * -8 : pose === "stretch" ? 9 : 2 * bob;
  const faceY = sleep ? 14 : pose === "stretch" ? 15 : 0;
  const eyes = [-1, 1]
    .map((d) => {
      const x = 132 + d * 30;
      return `<g transform="translate(${x} 123)">
  <ellipse cx="${d * 10}" cy="13" rx="12" ry="6" fill="#f88780" opacity=".65" stroke="none"/>
  ${sleep || pose === "blink" || pose === "sniff" ? '<path d="M-8 1Q0 7 8 1" fill="none"/>' : happy ? '<path d="M-9 1Q0 -12 9 1" fill="none"/>' : '<ellipse cy="-1" rx="7" ry="10" fill="#422b31" stroke="none"/><circle cx="-2" cy="-5" r="2.6" fill="white" stroke="none"/>'}
  </g>`;
    })
    .join("");
  const ears = [-1, 1]
    .map(
      (
        d,
      ) => `<g transform="translate(${126 + 48 * d} 91) rotate(${d * (sleep ? 26 : 5 + swing * 4)}) scale(${d} 1)">
 ${
   !bunny
     ? `<path fill="${fur}" d="M-34 -17 Q-1 -69 24 -67 Q37 -65 31 6Z"/>
 <path fill="#ffdbb4" stroke="none" d="M-17 -16 Q6 -50 20 -51 L20 -1Z"/>`
     : d < 0
       ? `<path fill="${fur}" d="M-20 -10 C-41 -87 12 -110 18 -66 Q23 -51 10 -5Z"/><path stroke="none" fill="#ffc0b8" d="M-10 -11 C-25 -77 10 -95 7 -56 L0 -13Z"/>`
       : `<path fill="${fur}" d="M-31 -17 C-27 -83 44 -77 44 -25 Q43 1 24 -3 Q14 -5 9 -34 L1 -11Z"/><path stroke="none" fill="#ffc0b8" d="M-19 -23 Q-14 -54 10 -48 Q-2 -42 -6 -19Z"/>`
 }
 </g>`,
    )
    .join("");
  const feet = [-1, 1]
    .map(
      (d) =>
        `<ellipse cx="${126 + 26 * d + (run ? swing * 13 * d : 0)}" cy="${222 + (run ? Math.min(0, bob * d * 15) : 0)}" rx="18" ry="12" fill="#fff5e5"/>`,
    )
    .join("");
  const arms = [-1, 1]
    .map((d) => {
      const raised = (pose === "wave" && d === 1) || pose === "happy";
      return `<g transform="translate(${126 + d * 35} 181) rotate(${raised ? -d * (124 + 18 * swing) : run ? d * 40 * swing : pose === "stretch" ? -d * 47 : d * 12})">
   <rect x="-12" y="-5" width="24" height="36" rx="12" fill="${fur}"/>
   <ellipse cy="23" rx="12" ry="11" fill="#fff4e3"/>
   ${raised ? '<ellipse cy="21" rx="5.5" ry="4" fill="#ed958a" stroke="none"/>' : ""}
  </g>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" stroke="${ink}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">
 <defs><linearGradient id="fur" x2=".28" y2="1"><stop stop-color="${light}"/><stop offset=".8" stop-color="${fur}"/><stop offset="1" stop-color="${shadow}"/></linearGradient></defs>
 <g transform="translate(0 ${bodyY})">
 <g transform="rotate(${wag} 87 200)">
 ${
   bunny
     ? `<circle cx="74" cy="198" r="24" fill="${fur}"/>`
     : `<path fill="${fur}" d="M97 215 Q43 235 23 194 Q9 165 27 140 Q35 169 64 166 Q100 160 97 215Z"/>
 <path fill="#fff4d8" d="M27 140 Q35 169 64 166 L47 180 L59 187 L37 194 L40 212 Q5 190 27 140Z"/>`
 }
 </g>
 <path fill="url(#fur)" d="M75 202 Q77 140 126 140 Q177 140 177 202 Q177 230 126 228 Q75 230 75 202Z"/>
 <ellipse cx="126" cy="197" rx="30" ry="27" fill="#fff6e2" stroke="none"/>
 </g>
 ${feet}
 <g transform="translate(0 ${bodyY})">
 <path fill="${dark}" d="M155 167 Q189 ${170 + swing * 8} 208 186 L192 190 L193 202 Q169 199 155 176Z"/>
 <path fill="${scarf}" d="M76 151 Q127 169 176 151 Q185 169 166 176 Q127 194 85 176 Q70 171 76 151Z"/>
 <path fill="#ffd862" stroke-width="3" d="M139 172 L144 180 L154 181 L147 189 L148 198 L139 193 L130 198 L132 188 L125 181 L135 180Z"/>
 <g transform="translate(0 ${faceY}) rotate(${nod} 126 146)">
 ${ears}
 <path fill="url(#fur)" d="M48 111 Q53 76 91 65 Q111 59 126 62 Q145 54 154 61 L148 65 Q198 74 204 113 Q207 123 216 127 L208 132 L213 137 Q194 167 130 167 Q68 167 39 137 L46 132 L37 126 Q46 121 48 111Z"/>
 ${bunny ? "" : `<path fill="#fff3d9" stroke="none" d="M49 136 Q73 119 104 135 Q130 149 154 133 Q184 119 204 137 Q184 165 128 164 Q77 165 49 136Z"/><path d="M86 100l7 -3M168 97l8 3" stroke="#fff3d9" stroke-width="6"/>`}
 ${eyes}
 <path d="M127 133Q132 129 137 133Q132 139 127 133" fill="${ink}" stroke-width="2"/>
 <path d="M121 140Q127 147 132 138Q137 147 143 140" fill="none" stroke-width="3.5"/>
 ${happy ? '<path d="M126 144Q132 158 138 144" fill="#ed8782" stroke-width="2.5"/>' : ""}
 </g>${arms}</g></svg>`;
}
