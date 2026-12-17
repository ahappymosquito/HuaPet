// 本机装扮页。控制舞台待机、选角、服装、名字与背景，按需展开导入和动作编辑。
import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Image as ImageIcon,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Upload,
} from "lucide-react";
import { builtin, petName, type Pet } from "../../packages/protocol";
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

function NamePicker({ s: { pet }, run }: Props) {
  const [draft, setDraft] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const choices =
    pet.skin === "citrus"
      ? ["噜噜", "橙宝", "团团", "布丁"]
      : pet.skin === "plum"
        ? ["噜妹", "莓莓", "桃桃", "糯米"]
        : ["小满", "年糕", "可可", "泡芙"];
  const finish = (value?: string) => {
    setDraft(undefined);
    const result = petName.safeParse(value);
    if (result.success && result.data !== pet.displayName)
      void run({ op: "save", skin: pet.skin, name: result.data });
  };
  return (
    <div
      className="pet-name"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) finish(draft);
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") {
          e.preventDefault();
          input.current?.focus();
          setDraft(undefined);
        } else if (e.key === "Enter" && e.target === input.current) {
          input.current.blur();
        } else if (e.key === "ArrowDown" && e.target === input.current) {
          e.preventDefault();
          if (draft === undefined) setDraft(pet.displayName);
          else e.currentTarget.querySelector("button")?.focus();
        }
      }}
    >
      <label htmlFor="pet-name">宠物名字</label>
      <input
        id="pet-name"
        ref={input}
        maxLength={18}
        value={draft ?? pet.displayName}
        onFocus={(e) => {
          setDraft(draft ?? pet.displayName);
          e.target.select();
        }}
        onClick={() => setDraft(draft ?? pet.displayName)}
        onChange={(e) => setDraft(e.target.value)}
        autoComplete="off"
      />
      <ChevronDown aria-hidden="true" size={15} />
      {draft !== undefined && (
        <div className="name-options" role="group" aria-label="推荐名字">
          {choices.map((name) => (
            <button
              type="button"
              key={name}
              onClick={() => {
                input.current?.focus();
                finish(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Backdrop({ run }: Pick<Props, "run">) {
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void run({ op: "backdrop", action: "read" }).then((result) => {
      setImage(result.backdrop ?? null);
      setLoading(false);
    });
  }, []);
  const change = async (action: "choose" | "reset") => {
    const result = await run({ op: "backdrop", action });
    if (result.backdrop !== undefined) setImage(result.backdrop);
  };
  return (
    <>
      {image && (
        <img
          className="custom-backdrop"
          src={"data:image/webp;base64," + image}
          alt=""
          draggable={false}
        />
      )}
      <div className="backdrop-controls">
        <button onClick={() => void change("choose")} disabled={loading}>
          <ImageIcon />
          换背景
        </button>
        {image && (
          <button
            title="恢复默认背景"
            aria-label="恢复默认背景"
            onClick={() => void change("reset")}
          >
            <RotateCcw />
          </button>
        )}
      </div>
    </>
  );
}

export function Wardrobe({ s, run }: Props) {
  const [more, expand] = useState(false);
  const [greeting, replay] = useState(0);
  const [paused, setPaused] = useState(s.prefs.reduced);
  const motionLabel = paused ? "播放待机动作" : "暂停待机动作";
  const drawer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (more) drawer.current?.scrollIntoView({ block: "nearest" });
  }, [more]);
  const p = s.pet;
  const customName =
    p.skin === "custom" ? p.displayName : s.closet?.names?.custom;
  const cast: LocalPet[] = (["citrus", "plum"] as const).map((skin) => {
    if (p.skin === skin) return p;
    const item = builtin(skin);
    return {
      ...item,
      displayName: s.closet?.names?.[skin] ?? item.displayName,
      ...(skin === "plum"
        ? { skirt: s.closet?.skirt }
        : { outfit: s.closet?.outfit }),
    };
  });
  const guest = p.skin === "custom";
  if (guest) cast.splice(1, 0, p);
  const active = cast.some((item) => item.skin === p.skin);
  return (
    <section className="wardrobe" data-reduced={paused}>
      <div
        className="casting"
        role="group"
        aria-label="选择角色"
        data-selected={p.skin}
        data-guest={guest}
      >
        <Backdrop run={run} />
        <div className="backdrop-controls motion-control">
          <button
            type="button"
            title={motionLabel}
            aria-label={motionLabel}
            onClick={() => setPaused(!paused)}
          >
            {paused ? (
              <>
                <Play />
                播放动作
              </>
            ) : (
              <Pause />
            )}
          </button>
        </div>
        {active && (
          <div className="spotlight" aria-hidden="true">
            <i />
          </div>
        )}
        {cast.map((item) => {
          const selected = p.skin === item.skin;
          return (
            <button
              type="button"
              className="performer"
              key={item.skin}
              aria-pressed={selected}
              aria-label={item.displayName}
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                const next =
                  e.key === "ArrowLeft"
                    ? e.currentTarget.previousElementSibling
                    : e.currentTarget.nextElementSibling;
                if (
                  next instanceof HTMLButtonElement &&
                  next.classList.contains("performer")
                ) {
                  e.preventDefault();
                  next.focus();
                  next.click();
                }
              }}
              onClick={() => {
                const skin = item.skin;
                if (skin !== "citrus" && skin !== "plum") return;
                if (!selected) void run({ op: "selectPet", skin });
                else if (!paused) replay((n) => n + 1);
              }}
            >
              <Portrait
                key={selected ? greeting : 0}
                p={item}
                casting={paused ? undefined : selected ? "selected" : "waiting"}
              />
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
      <div className="wardrobe-tools" ref={drawer}>
        <div className="line wardrobe-toolbar">
          {active && <NamePicker key={p.skin} s={s} run={run} />}
          {customName && !guest && (
            <button
              className="custom-choice"
              onClick={() => void run({ op: "selectPet", skin: "custom" })}
            >
              {customName}
            </button>
          )}
          <button
            aria-expanded={more}
            aria-controls="art-drawer"
            onClick={() => expand(!more)}
          >
            <Settings2 />
            导入与动作
            <ChevronDown />
          </button>
        </div>
        <div id="art-drawer" hidden={!more}>
          {more && <ArtTools key={p.skin} s={s} run={run} />}
        </div>
      </div>
    </section>
  );
}

function ArtTools({ s, run }: Props) {
  const p = s.pet;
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
          <button onClick={() => void run({ op: "import" })}>
            <Upload />
            {p.skin === "custom" || s.closet?.names?.custom
              ? "替换导入宠物"
              : "导入宠物"}
          </button>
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
            void run({ op: "save", skin: p.skin, anchor });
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
          <strong>脚底位置</strong>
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
