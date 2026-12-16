import { IconPlus, IconX } from "@tabler/icons-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { isImage, isMap } from "../core/assets.js";
import { baseName } from "../core/ecs/slots.js";
import { parseList } from "../core/ecs/parse.js";
import { Button, cx } from "./kit.jsx";
import { drawThumbnail } from "./paint.js";

const ASSET_FIELDS = {
	Sprite: { id: { kind: "image" } },
	TileMap: { id: { kind: "map" } },
	Animator: { frames: { kind: "image", multiple: true } },
	Particles: { images: { kind: "image", multiple: true } },
};

/**
 * What kind of asset a component field refers to, if it refers to one.
 * @param {string} component A component name, such as "Particles 2".
 * @param {string} field
 * @returns {{ kind: "image" | "map", multiple?: boolean } | undefined}
 */
export function assetField(component, field) {
	return ASSET_FIELDS[baseName(component)]?.[field];
}

function Thumbnail({ asset, assets }) {
	const canvas = useRef(null);
	useEffect(() => {
		drawThumbnail(canvas.current, asset, assets);
	});
	return <canvas class="pixelated size-8 shrink-0 rounded-sm" ref={canvas} width="16" height="16" />;
}

/**
 * Pick the asset a field refers to, or several. A single field holds a slot
 * number; a list field holds slot numbers as comma-separated text. A list
 * can repeat a slot, and clicking a slot in it removes it.
 * @param {{
 *   assets: (import("../core/assets.js").Asset | null)[],
 *   kind: "image" | "map",
 *   multiple?: boolean,
 *   value: number | string,
 *   onChange: (value: number | string) => void,
 * }} props
 */
export function AssetPicker({ assets, kind, multiple = false, value, onChange }) {
	const [open, setOpen] = useState(false);
	const slots = multiple ? parseList(value) : [value];
	const fits = kind === "image" ? isImage : isMap;
	const choices = assets.flatMap((asset, slot) => (fits(asset) ? [slot] : []));

	const choose = (slot) => {
		if (multiple) {
			onChange([...slots, slot].join(","));
		} else {
			onChange(slot);
			setOpen(false);
		}
	};

	const removeAt = (index) => onChange(slots.filter((_, i) => i !== index).join(","));

	return (
		<div class="flex min-w-0 flex-col gap-2">
			<div class="flex flex-wrap items-center gap-2">
				{slots.map((slot, index) => (
					<button
						type="button"
						class={cx(
							"group relative flex items-center gap-2 rounded-md bg-control p-1.5 pr-2.5 hover:bg-control-hover pointer-coarse:min-h-11",
							!fits(assets[slot]) && "text-danger",
						)}
						key={`${index}:${slot}`}
						title={multiple ? `Remove ${slot}` : `Asset ${slot}`}
						aria-label={multiple ? `Remove asset ${slot}` : `Asset ${slot}`}
						onClick={() => (multiple ? removeAt(index) : setOpen(!open))}
					>
						<Thumbnail asset={assets[slot]} assets={assets} />
						<span>{slot}</span>
						{multiple && <IconX size={14} class="text-muted group-hover:text-danger" aria-hidden="true" />}
					</button>
				))}
				<Button icon={open ? undefined : IconPlus} onClick={() => setOpen(!open)}>
					{open ? "Done" : multiple ? "Add" : "Choose"}
				</Button>
				{multiple && slots.length > 0 && (
					<Button tone="ghost" onClick={() => onChange("")}>
						Clear
					</Button>
				)}
			</div>
			{open && (
				<div class="grid max-h-48 grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2 overflow-y-auto rounded-md bg-base p-2">
					{choices.length === 0 ? (
						<p class="col-span-full text-muted">
							No {kind === "image" ? "images" : "maps"} yet. Make one in Assets.
						</p>
					) : (
						choices.map((slot) => (
							<button
								type="button"
								class={cx(
									"flex flex-col items-center gap-1 rounded-md bg-control p-2 hover:bg-control-hover pointer-coarse:min-h-16",
									!multiple && slot === value && "outline-2 outline-accent",
								)}
								key={slot}
								title={`Asset ${slot}`}
								aria-label={`Asset ${slot}`}
								onClick={() => choose(slot)}
							>
								<Thumbnail asset={assets[slot]} assets={assets} />
								<span class="text-xs text-muted">{slot}</span>
							</button>
						))
					)}
				</div>
			)}
		</div>
	);
}
