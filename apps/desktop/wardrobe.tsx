// 本机装扮页。舞台选角和服装即时生效，按需展开其他角色、导入和动作编辑。
import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Settings2, Upload } from "lucide-react";
import { builtin, type Pet } from "../../packages/protocol";
import { Portrait, Stage } from "./canvas";
import {
  outfits,
  wardrobe,
  skirts,
  skirtNames,
  slots,
  slotNames,
  fallback,
  type Outfit,
  type Skirt,
  type LocalPet,
  type Slot,
} from "./artwork";
import type { Bridge, Command, Snapshot } from "./model";

type Props = {
  s: Snapshot;
  run: (command: Command) => ReturnType<Bridge["run"]>;
};

type PickerProps =
  | { skin?: "citrus"; value: Outfit; choose: (id: Outfit) => void }
  | { skin: "plum"; value: Skirt; choose: (id: Skirt) => void };
export function OutfitPicker(props: PickerProps) {
  const items =
    props.skin === "plum"
      ? skirts.map((skirt) => ({
          id: skirt,
          label: skirtNames[skirt],
          pet: { ...builtin("plum"), skirt },
          select: () => props.choose(skirt),
        }))
      : outfits.map((outfit) => ({
          id: outfit,
          label: wardrobe[outfit].title,
          pet: { ...builtin("citrus"), outfit },
          select: () => props.choose(outfit),
        }));
  return (
    <div className="outfit-picker" role="group" aria-label="服装">
      {items.map(({ id, label, pet, select }) => (
        <button
          key={id}
          type="button"
          data-outfit={id}
          aria-label={label}
          aria-pressed={props.value === id}
          onClick={() => {
            if (props.value !== id) select();
          }}
        >
          <Portrait p={pet} />
          {label}
          {props.value === id && <Check aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

export function Wardrobe({ s, run }: Props) {
  const [more, expand] = useState(false);
  const drawer = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (more) drawer.current?.scrollIntoView({ block: "nearest" });
  }, [more]);
  const p = s.pet;
  const candidate = (skin: Exclude<Pet["skin"], "custom">) => {
    if (p.skin === skin) return p;
    const pet = builtin(skin);
    return { ...pet, displayName: s.closet?.names?.[skin] ?? pet.displayName };
  };
  const customName =
    p.skin === "custom" ? p.displayName : s.closet?.names?.custom;
  const cast: LocalPet[] = [
    p.skin === "citrus"
      ? p
      : { ...candidate("citrus"), outfit: s.closet?.outfit },
    p.skin === "plum" ? p : { ...candidate("plum"), skirt: s.closet?.skirt },
  ];
  const guest = p.skin !== "citrus" && p.skin !== "plum";
  if (guest) cast.splice(1, 0, p);
  const choose = (skin: Pet["skin"]) => {
    if (skin !== p.skin) void run({ op: "selectPet", skin });
  };
  return (
    <section className="wardrobe" data-reduced={s.prefs.reduced}>
      <div
        className="casting"
        role="group"
        aria-label="选择角色"
        data-selected={p.skin}
        data-guest={guest}
      >
        <div className="spotlight" aria-hidden="true">
          <i />
        </div>
        {cast.map((item) => {
          const selected = p.skin === item.skin;
          return (
            <button
              type="button"
              className="performer"
              key={item.skin}
              aria-pressed={selected}
              aria-label={item.displayName}
              onClick={() => choose(item.skin)}
            >
              <Portrait p={item} greet={selected && !s.prefs.reduced} />
              <span>
                {selected && <Check aria-hidden="true" />}
                <b>{item.displayName}</b>
              </span>
            </button>
          );
        })}
      </div>
      {p.skin === "citrus" && (
        <OutfitPicker
          value={p.outfit ?? "berry"}
          choose={(outfit) => void run({ op: "outfit", outfit })}
        />
      )}
      {p.skin === "plum" && (
        <OutfitPicker
          skin="plum"
          value={p.skirt ?? "strawberry"}
          choose={(skirt) => void run({ op: "skirt", skirt })}
        />
      )}
      <details
        ref={drawer}
        className="fold"
        onToggle={(e) => expand(e.currentTarget.open)}
      >
        <summary>
          <Settings2 size={17} />
          更多装扮
          <ChevronDown size={17} />
        </summary>
        {more && (
          <>
            <div className="line alternatives">
              {(["fox", "bun"] as const).map((skin) => (
                <button
                  key={skin}
                  aria-pressed={skin === p.skin}
                  onClick={() => choose(skin)}
                >
                  <Portrait p={candidate(skin)} />
                  {candidate(skin).displayName}
                </button>
              ))}
              {customName && (
                <button
                  aria-pressed={p.skin === "custom"}
                  onClick={() => choose("custom")}
                >
                  {customName}
                </button>
              )}
              <button onClick={() => void run({ op: "import" })}>
                <Upload />
                {customName ? "替换导入宠物" : "导入宠物"}
              </button>
            </div>
            <ArtTools key={p.skin} s={s} run={run} />
          </>
        )}
      </details>
    </section>
  );
}

function ArtTools({ s, run }: Props) {
  const p = s.pet;
  const [name, setName] = useState<string>();
  const [drag, setPoint] = useState<Pet["anchor"]>();
  const anchor = drag ?? p.anchor;
  const [slot, pickSlot] = useState<Slot>("idle");
  const [frames, setFrames] = useState(4),
    [fps, setFps] = useState(8);
  const applyArt = (action: "atlas" | "strip" | "reset") =>
    run({
      op: "art",
      action,
      skin: p.skin,
      slot,
      frames: action === "strip" ? frames : 1,
      fps: action === "strip" ? fps : 1,
    });
  const save = (change: { name?: string; anchor?: Pet["anchor"] }) =>
    run({
      op: "save",
      skin: p.skin,
      name: p.displayName,
      anchor: p.anchor,
      ...change,
    });
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget
      .querySelector("canvas")!
      .getBoundingClientRect();
    const unit = (v: number) => Math.max(0, Math.min(1, v));
    return {
      x: unit((e.clientX - rect.left) / rect.width),
      y: unit((e.clientY - rect.top) / rect.height),
    };
  };
  return (
    <>
      <div className="art-tools">
        <div className="line">
          <button onClick={() => applyArt("atlas")}>
            <Upload />
            导入 Codex 图集
          </button>
          {p.atlas && (
            <small>
              v{p.atlas.version} · {p.atlas.version === 1 ? 57 : 73} 帧
            </small>
          )}
        </div>
        <div className="line">
          <div className="art-preview">
            <Stage key={slot + p.skin} state={s} preview={slot} />
          </div>
          <div>
            <div className="line">
              <label>
                预览动作
                <select
                  value={slot}
                  onChange={(e) => pickSlot(e.target.value as Slot)}
                >
                  {slotNames.map((k) => (
                    <option value={k} key={k}>
                      {slots[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                帧数
                <input
                  type="number"
                  min="1"
                  max="32"
                  value={frames}
                  onChange={(e) => setFrames(+e.target.value)}
                />
              </label>
              <label>
                帧率
                <input
                  type="number"
                  min="0.1"
                  max="24"
                  step="0.1"
                  value={fps}
                  onChange={(e) => setFps(+e.target.value)}
                />
              </label>
            </div>
            <small>
              {p.bindings?.[slot]
                ? "独立横条 · " + p.bindings[slot].frames + " 帧"
                : p.atlas && slotNames.indexOf(slot) < 9
                  ? "使用图集"
                  : p.skin === "custom"
                    ? "回退到 " +
                      (p.tracks?.[fallback(slot)] ? fallback(slot) : "idle")
                    : "内置角色"}
            </small>
            <div className="line">
              <button
                disabled={
                  !(
                    Number.isInteger(frames) &&
                    frames >= 1 &&
                    frames <= 32 &&
                    fps > 0 &&
                    fps <= 24
                  )
                }
                onClick={() => applyArt("strip")}
              >
                替换为横条
              </button>
              {p.bindings?.[slot] && (
                <button onClick={() => applyArt("reset")}>恢复默认</button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="line editor">
        <div
          className="anchor"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setPoint(point(e));
          }}
          onPointerUp={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const anchor = point(e);
            setPoint(undefined);
            void save({ anchor });
          }}
          onPointerCancel={() => setPoint(undefined)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              setPoint(point(e));
          }}
        >
          <div className="frame">
            <Portrait p={p} />
            <svg aria-hidden="true">
              <circle
                cx={anchor.x * 100 + "%"}
                cy={anchor.y * 100 + "%"}
                r="5"
                fill="currentColor"
                stroke="white"
                strokeWidth="2"
              />
            </svg>
          </div>
        </div>
        <div>
          <label>
            宠物名字
            <input
              value={name ?? p.displayName}
              maxLength={18}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing)
                  e.currentTarget.blur();
              }}
              onBlur={(e) => {
                const name = e.target.value.trim();
                setName(undefined);
                if (name && name !== p.displayName) void save({ name });
              }}
            />
          </label>
          <p>在预览上点选或拖动脚底位置。</p>
          <small>
            横向 {Math.round(anchor.x * 100)}% · 纵向{" "}
            {Math.round(anchor.y * 100)}%
          </small>
        </div>
      </div>
    </>
  );
}
