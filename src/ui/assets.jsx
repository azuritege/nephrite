import { useEffect, useRef, useState } from "preact/hooks";
import {
	EMPTY_CELL,
	MAX_ASSETS,
	cloneAsset,
	createImage,
	createMap,
	isImage,
	isMap,
} from "../core/assets.js";
import { ImageEditor } from "./image-editor.jsx";
import { useHistory } from "./history.js";
import { MapEditor } from "./map-editor.jsx";
import { COLUMNS, ROWS, SHEET_SCALE, SIZE, drawSheet } from "./paint.js";
import { Button, Hint, SELECT } from "./kit.jsx";
import { Panel } from "./panel.jsx";
import { SheetSelection } from "./tools.jsx";
import {
	IconArrowBackUp,
	IconArrowForwardUp,
	IconChevronLeft,
	IconClipboard,
	IconCopy,
	IconEraser,
	IconMap,
	IconPhoto,
	IconTrash,
	IconX,
} from "@tabler/icons-preact";

const describe = (asset) => {
	if (isImage(asset)) return asset.solid ? "Solid image" : "Image";
	if (isMap(asset)) return `Map ${asset.width}x${asset.height}`;
	return "Empty";
};

/**
 * The asset manager: a sheet of all 256 slots and an editor for the selected
 * one, which is a pixel editor for an image or a map editor for a map. It is
 * a popup on wide screens and a tab on narrow ones. Edits change `assets` in
 * place and then call `onEdit(slot)`.
 * @param {{
 *   assets: (import("../core/assets.js").Asset | null)[],
 *   prefabs: ({ name: string, data: object[] } | null)[],
 *   onEdit: (slot: number) => void,
 *   active: boolean,
 *   open: boolean,
 *   locked: boolean,
 *   onClose: () => void,
 * }} props
 */
export function Assets({ assets, prefabs, onEdit, active, open, locked, onClose }) {
	const [slot, setSlot] = useState(0);
	const [editing, setEditing] = useState(false);
	const [copied, setCopied] = useState(null);
	const sheet = useRef(null);
	const latest = useRef({});

	const history = useHistory(assets, (restored) => {
		setSlot(restored);
		setEditing(true);
		onEdit(restored);
	});
	latest.current = history;

	const asset = assets[slot];
	const used = assets.filter(Boolean).length;

	useEffect(() => {
		drawSheet(sheet.current, assets, true);
	});

	useEffect(() => {
		if (!open) return;
		const onKey = (event) => {
			if (event.key === "Escape") return onClose();
			if (!(event.ctrlKey || event.metaKey) || event.target.tagName === "SELECT") return;
			const key = event.key.toLowerCase();
			if (key === "z") {
				event.preventDefault();
				if (event.shiftKey) latest.current.redo();
				else latest.current.undo();
			} else if (key === "y") {
				event.preventDefault();
				latest.current.redo();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, onClose]);

	const change = (apply) =>
		history.atomic(slot, () => {
			apply();
			onEdit(slot);
		});

	const selectSlot = (event) => {
		const box = sheet.current.getBoundingClientRect();
		const column = Math.floor(((event.clientX - box.left) / box.width) * COLUMNS);
		const row = Math.floor(((event.clientY - box.top) / box.height) * ROWS);
		setSlot(row * COLUMNS + column);
		setEditing(true);
	};

	return (
		<Panel
			name="Assets"
			icon={IconPhoto}
			active={active}
			open={open}
			locked={locked}
			class={
				open
					? "md:fixed md:top-1/2 md:left-1/2 md:z-20 md:assets-modal-size md:-translate-x-1/2 md:-translate-y-1/2 md:shadow-2xl"
					: "md:hidden"
			}
			bodyClass={`flex flex-col gap-4 overflow-auto p-4 md:flex-row md:overflow-hidden${editing ? " editing" : ""}`}
			actions={
				<>
					{editing && (
						<>
							<Button class="md:hidden" icon={IconChevronLeft} onClick={() => setEditing(false)}>
								Back
							</Button>
							<select
								class={`${SELECT} max-w-40 truncate md:hidden`}
								aria-label="Asset"
								value={slot}
								onChange={(e) => setSlot(Number(e.target.value))}
							>
								{assets.map((entry, i) => (
									<option value={i}>
										{entry ? `Asset ${i}${isMap(entry) ? " (map)" : ""}` : `Asset ${i} (empty)`}
									</option>
								))}
							</select>
						</>
					)}
					<Button class="max-md:hidden" icon={IconX} onClick={onClose}>
						Close
					</Button>
				</>
			}
		>
			<div
				class={`min-h-0 flex-none md:overflow-y-auto md:overflow-x-hidden md:[scrollbar-gutter:stable] ${editing ? "max-md:hidden" : ""}`}
			>
				<div class="relative w-max leading-none">
					<canvas
						class="pixelated cursor-pointer rounded-md"
						ref={sheet}
						width={COLUMNS * SIZE}
						height={ROWS * SIZE}
						style={{ width: `${COLUMNS * SIZE * SHEET_SCALE}px`, height: `${ROWS * SIZE * SHEET_SCALE}px` }}
						aria-label="Asset slots"
						onClick={selectSlot}
					/>
					<SheetSelection slot={slot} columns={COLUMNS} size={SIZE * SHEET_SCALE} />
				</div>
			</div>

			<div
				class={`flex min-h-0 min-w-0 flex-1 flex-col gap-4 md:overflow-y-auto md:overflow-x-hidden md:pr-2 md:[scrollbar-gutter:stable] ${editing ? "" : "max-md:hidden"}`}
			>
				<div class="flex items-baseline justify-between gap-3 font-semibold">
					<span>Asset {slot}</span>
					<Hint class="font-normal">
						{describe(asset)} · {used} / {MAX_ASSETS} used
					</Hint>
				</div>

				{isMap(asset) && (
					<MapEditor
						key={slot}
						slot={slot}
						map={asset}
						assets={assets}
						prefabs={prefabs}
						onEdit={onEdit}
						history={history}
					/>
				)}
				{isImage(asset) && (
					<ImageEditor slot={slot} asset={asset} assets={assets} onEdit={onEdit} history={history} />
				)}
				{!asset && (
					<div class="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line p-4">
						<Hint>This slot is empty. Make something in it:</Hint>
						<div class="flex flex-wrap gap-2">
							<Button tone="accent" icon={IconPhoto} onClick={() => change(() => (assets[slot] = createImage()))}>
								New Image
							</Button>
							<Button tone="accent" icon={IconMap} onClick={() => change(() => (assets[slot] = createMap()))}>
								New Map
							</Button>
						</div>
					</div>
				)}

				<div class="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
					<Button icon={IconArrowBackUp} disabled={!history.canUndo} onClick={history.undo}>
						Undo
					</Button>
					<Button icon={IconArrowForwardUp} disabled={!history.canRedo} onClick={history.redo}>
						Redo
					</Button>
					<Button icon={IconCopy} disabled={!asset} onClick={() => setCopied(cloneAsset(asset))}>
						Copy
					</Button>
					<Button
						icon={IconClipboard}
						disabled={!copied}
						onClick={() => change(() => (assets[slot] = cloneAsset(copied)))}
					>
						Paste
					</Button>
					<Button
						icon={IconEraser}
						disabled={!asset}
						onClick={() =>
							change(() => {
								if (isMap(asset)) asset.cells.fill(EMPTY_CELL);
								else asset.pixels.fill(0);
							})
						}
					>
						Clear
					</Button>
					<Button tone="danger" icon={IconTrash} disabled={!asset} onClick={() => change(() => (assets[slot] = null))}>
						Delete
					</Button>
				</div>
			</div>
		</Panel>
	);
}
