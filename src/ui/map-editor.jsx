import { useEffect, useRef, useState } from "preact/hooks";
import { Button, Hint, INPUT, cx } from "./kit.jsx";
import { GRID_STYLE, SheetSelection, ToolBar } from "./tools.jsx";
import { EMPTY_CELL, MAX_MAP_SIZE, cloneAsset, isImage, resizeMap } from "../core/assets.js";
import {
	COLUMNS,
	ROWS,
	SHEET_SCALE,
	SIZE,
	clamp,
	drawMap,
	drawSheet,
	ellipse,
	floodFill,
	line,
	rectangle,
} from "./paint.js";

const TOOLS = [
	["pencil", "Pencil"],
	["eraser", "Eraser"],
	["fill", "Fill"],
	["pick", "Pick"],
	["rectangle", "Rectangle"],
	["circle", "Circle"],
	["place", "Place Prefab"],
	["remove", "Remove Prefab"],
	["pan", "Pan"],
];

const SHAPES = new Set(["rectangle", "circle"]);
const ZOOMS = [1, 2];

/**
 * The map editor: paint cells with images from the other slots. A cell holds
 * the slot number of its image.
 * @param {{
 *   slot: number,
 *   map: import("../core/assets.js").MapAsset,
 *   assets: (import("../core/assets.js").Asset | null)[],
 *   prefabs: ({ name: string, data: object[] } | null)[],
 *   onEdit: (slot: number) => void,
 *   history: ReturnType<typeof import("./history.js").useHistory>,
 * }} props
 */
export function MapEditor({ slot, map, assets, prefabs, onEdit, history }) {
	const [tool, setTool] = useState("pencil");
	const [tile, setTile] = useState(() => Math.max(0, assets.findIndex(isImage)));
	const [picked, setPrefab] = useState(-1);
	const [filled, setFilled] = useState(false);
	const [zoom, setZoom] = useState(1);
	const canvas = useRef(null);
	const picker = useRef(null);
	const scroller = useRef(null);
	const stroke = useRef(null);

	useEffect(() => {
		drawMap(canvas.current, map, assets, prefabs);
		drawSheet(picker.current, assets, false);
	});

	const prefab = prefabs[picked] ? picked : prefabs.findIndex(Boolean);
	const cell = SIZE * zoom;
	const canPaint = isImage(assets[tile]);

	const set = (x, y, value) => {
		if (x >= 0 && y >= 0 && x < map.width && y < map.height) map.cells[y * map.width + x] = value;
	};

	const cellAt = (event) => {
		const box = canvas.current.getBoundingClientRect();
		return [Math.floor((event.clientX - box.left) / cell), Math.floor((event.clientY - box.top) / cell)];
	};

	const value = () => (tool === "eraser" ? EMPTY_CELL : tile);

	const drawShape = (x, y) => {
		const { base, start } = stroke.current;
		map.cells.set(base.cells);
		const draw = tool === "rectangle" ? rectangle : ellipse;
		draw((px, py) => set(px, py, tile), start[0], start[1], x, y, filled);
		onEdit(slot);
	};

	const onDown = (event) => {
		event.preventDefault();
		const [x, y] = cellAt(event);
		if (tool === "pan") {
			event.currentTarget.setPointerCapture(event.pointerId);
			const { scrollLeft, scrollTop } = scroller.current;
			stroke.current = { pan: [event.clientX, event.clientY, scrollLeft, scrollTop] };
			return;
		}
		if (x < 0 || y < 0 || x >= map.width || y >= map.height) return;
		if (tool === "place" || tool === "remove") {
			if (tool === "place" && !prefabs[prefab]) return;
			history.atomic(slot, () => {
				map.objects = map.objects.filter((object) => object.x !== x || object.y !== y);
				if (tool === "place") map.objects.push({ prefab, x, y });
				onEdit(slot);
			});
		} else if (tool === "pick") {
			const picked = map.cells[y * map.width + x];
			if (picked >= 0) setTile(picked);
			setTool("pencil");
		} else if (tool === "fill") {
			if (!canPaint) return;
			history.atomic(slot, () => {
				floodFill(map.cells, map.width, map.height, x, y, tile);
				onEdit(slot);
			});
		} else if (tool === "eraser" || canPaint) {
			event.currentTarget.setPointerCapture(event.pointerId);
			stroke.current = { base: cloneAsset(map), last: [x, y], start: [x, y] };
			if (SHAPES.has(tool)) drawShape(x, y);
			else {
				set(x, y, value());
				onEdit(slot);
			}
		}
	};

	const onMove = (event) => {
		const current = stroke.current;
		if (!current) return;
		if (current.pan) {
			const [startX, startY, left, top] = current.pan;
			scroller.current.scrollLeft = left - (event.clientX - startX);
			scroller.current.scrollTop = top - (event.clientY - startY);
			return;
		}
		const [rawX, rawY] = cellAt(event);
		const [fromX, fromY] = current.last;
		if (SHAPES.has(tool)) {
			const [x, y] = [clamp(rawX, map.width), clamp(rawY, map.height)];
			if (x === fromX && y === fromY) return;
			current.last = [x, y];
			drawShape(x, y);
			return;
		}
		if (rawX === fromX && rawY === fromY) return;
		current.last = [rawX, rawY];
		line(fromX, fromY, rawX, rawY, (px, py) => set(px, py, value()));
		onEdit(slot);
	};

	const onUp = () => {
		const current = stroke.current;
		stroke.current = null;
		if (current?.base) history.record(slot, current.base, map);
	};

	const pickTile = (event) => {
		const box = picker.current.getBoundingClientRect();
		const column = Math.floor(((event.clientX - box.left) / box.width) * COLUMNS);
		const row = Math.floor(((event.clientY - box.top) / box.height) * ROWS);
		const chosen = row * COLUMNS + column;
		if (!isImage(assets[chosen])) return;
		setTile(chosen);
		if (tool === "eraser" || tool === "pick" || tool === "pan") setTool("pencil");
	};

	const resize = (width, height) => {
		const fit = (n, fallback) => (Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_MAP_SIZE) : fallback);
		const w = fit(width, map.width);
		const h = fit(height, map.height);
		if (w === map.width && h === map.height) return onEdit(slot);
		history.atomic(slot, () => {
			resizeMap(map, w, h);
			onEdit(slot);
		});
	};

	return (
		<>
			<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
				<label class="flex items-center gap-2 text-muted">
					<span>Width</span>
					<input
						class={`${INPUT} w-20`}
						type="number"
						min="1"
						max={MAX_MAP_SIZE}
						key={`w${slot}:${map.width}`}
						defaultValue={map.width}
						onFocus={(e) => e.target.select()}
						onChange={(e) => resize(Number(e.target.value), map.height)}
					/>
				</label>
				<label class="flex items-center gap-2 text-muted">
					<span>Height</span>
					<input
						class={`${INPUT} w-20`}
						type="number"
						min="1"
						max={MAX_MAP_SIZE}
						key={`h${slot}:${map.height}`}
						defaultValue={map.height}
						onFocus={(e) => e.target.select()}
						onChange={(e) => resize(map.width, Number(e.target.value))}
					/>
				</label>
				<span class="flex gap-2">
					{ZOOMS.map((level) => (
						<Button
							key={level}
							tone={zoom === level ? "accent" : "default"}
							pressed={zoom === level}
							onClick={() => setZoom(level)}
						>
							{level}x
						</Button>
					))}
				</span>
			</div>

			<div class="max-h-[min(320px,40dvh)] flex-none overflow-auto rounded-lg ring-1 ring-line" ref={scroller}>
				<div class="relative w-max leading-none">
					<canvas
						class="pixelated cursor-crosshair touch-none"
						ref={canvas}
						width={map.width * SIZE}
						height={map.height * SIZE}
						style={{ width: `${map.width * cell}px`, height: `${map.height * cell}px` }}
						aria-label={`Cells of map ${slot}`}
						onPointerDown={onDown}
						onPointerMove={onMove}
						onPointerUp={onUp}
						onPointerCancel={onUp}
					/>
					<div
						class="pointer-events-none absolute inset-0"
						style={{ ...GRID_STYLE, backgroundSize: `${cell}px ${cell}px` }}
					/>
				</div>
			</div>

			<ToolBar tools={TOOLS} tool={tool} onTool={setTool} filled={filled} onFilled={setFilled} />

			<Hint>{canPaint ? `Tile ${tile}` : "Choose an image below to paint with."}</Hint>
			<div class="max-h-[min(192px,25dvh)] flex-none overflow-y-auto rounded-lg bg-sunken">
				<div class="relative w-max leading-none">
					<canvas
						class="pixelated cursor-pointer"
						ref={picker}
						width={COLUMNS * SIZE}
						height={ROWS * SIZE}
						style={{ width: `${COLUMNS * SIZE * SHEET_SCALE}px`, height: `${ROWS * SIZE * SHEET_SCALE}px` }}
						aria-label="Tiles"
						onClick={pickTile}
					/>
					<SheetSelection slot={tile} columns={COLUMNS} size={SIZE * SHEET_SCALE} />
				</div>
			</div>

			<Hint>
				{prefabs.some(Boolean)
					? `Prefab ${prefab}, placed when the scene starts`
					: "Make a prefab from an object in the Hierarchy to place it here."}
			</Hint>
			<div class="flex flex-wrap gap-2">
				{prefabs.map(
					(entry, i) =>
						entry && (
							<Button
								key={i}
								pressed={prefab === i}
								onClick={() => {
									setPrefab(i);
									if (tool !== "remove") setTool("place");
								}}
							>
								{i} {entry.name}
							</Button>
						),
				)}
			</div>
		</>
	);
}
