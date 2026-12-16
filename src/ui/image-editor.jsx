import { useEffect, useRef, useState } from "preact/hooks";
import { cloneAsset } from "../core/assets.js";
import { PALETTE } from "../core/graphics.js";
import { Button, Hint, cx } from "./kit.jsx";
import { GRID_STYLE, ToolBar } from "./tools.jsx";
import {
	SIZE,
	checker,
	clamp,
	css,
	drawCanvas,
	ellipse,
	floodFill,
	line,
	paintImage,
	rectangle,
} from "./paint.js";

const TOOLS = [
	["pencil", "Pencil"],
	["eraser", "Eraser"],
	["fill", "Fill"],
	["pick", "Pick"],
	["rectangle", "Rectangle"],
	["circle", "Circle"],
];

const SHAPES = new Set(["rectangle", "circle"]);
const DEFAULT_COLOR = 20;

/**
 * The pixel editor for an image. It also holds the image's Solid flag.
 * @param {{
 *   slot: number,
 *   asset: import("../core/assets.js").ImageAsset,
 *   assets: (import("../core/assets.js").Asset | null)[],
 *   onEdit: (slot: number) => void,
 *   history: ReturnType<typeof import("./history.js").useHistory>,
 * }} props
 */
export function ImageEditor({ slot, asset, assets, onEdit, history }) {
	const [tool, setTool] = useState("pencil");
	const [color, setColor] = useState(DEFAULT_COLOR);
	const [filled, setFilled] = useState(false);
	const canvas = useRef(null);
	const stroke = useRef(null);

	useEffect(() => {
		drawCanvas(canvas.current, SIZE, SIZE, (pixels) => {
			paintImage(pixels, SIZE, 0, 0, asset.pixels, checker);
		});
	});

	const edit = (change) => {
		change(asset.pixels);
		onEdit(slot);
	};

	const pixelAt = (event) => {
		const box = canvas.current.getBoundingClientRect();
		return [
			Math.floor(((event.clientX - box.left) / box.width) * SIZE),
			Math.floor(((event.clientY - box.top) / box.height) * SIZE),
		];
	};

	const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

	const drawShape = (x, y) => {
		const { base, start } = stroke.current;
		edit((pixels) => {
			pixels.set(base.pixels);
			const draw = tool === "rectangle" ? rectangle : ellipse;
			draw((px, py) => (pixels[py * SIZE + px] = color), start[0], start[1], x, y, filled);
		});
	};

	const onDown = (event) => {
		event.preventDefault();
		const [x, y] = pixelAt(event);
		if (!inside(x, y)) return;
		if (tool === "pick") {
			setColor(asset.pixels[y * SIZE + x]);
			setTool("pencil");
		} else if (tool === "fill") {
			history.atomic(slot, () => edit((pixels) => floodFill(pixels, SIZE, SIZE, x, y, color)));
		} else {
			event.currentTarget.setPointerCapture(event.pointerId);
			stroke.current = { base: cloneAsset(asset), last: [x, y], start: [x, y] };
			if (SHAPES.has(tool)) drawShape(x, y);
			else edit((pixels) => (pixels[y * SIZE + x] = tool === "eraser" ? 0 : color));
		}
	};

	const onMove = (event) => {
		if (!stroke.current) return;
		const [rawX, rawY] = pixelAt(event);
		const [fromX, fromY] = stroke.current.last;
		if (SHAPES.has(tool)) {
			const [x, y] = [clamp(rawX, SIZE), clamp(rawY, SIZE)];
			if (x === fromX && y === fromY) return;
			stroke.current.last = [x, y];
			drawShape(x, y);
			return;
		}
		if (rawX === fromX && rawY === fromY) return;
		stroke.current.last = [rawX, rawY];
		const value = tool === "eraser" ? 0 : color;
		edit((pixels) =>
			line(fromX, fromY, rawX, rawY, (px, py) => {
				if (inside(px, py)) pixels[py * SIZE + px] = value;
			}),
		);
	};

	const onUp = () => {
		if (!stroke.current) return;
		const { base } = stroke.current;
		stroke.current = null;
		history.record(slot, base, assets[slot]);
	};

	return (
		<>
			<div class="relative aspect-square w-[min(100%,320px,45dvh)] flex-none overflow-hidden rounded-lg leading-none ring-1 ring-line">
				<canvas
					class="pixelated size-full cursor-crosshair touch-none"
					ref={canvas}
					width={SIZE}
					height={SIZE}
					aria-label={`Pixels of asset ${slot}`}
					onPointerDown={onDown}
					onPointerMove={onMove}
					onPointerUp={onUp}
					onPointerCancel={onUp}
				/>
				<div
					class="pointer-events-none absolute inset-0"
					style={{ ...GRID_STYLE, backgroundSize: `${100 / SIZE}% ${100 / SIZE}%` }}
				/>
			</div>

			<ToolBar tools={TOOLS} tool={tool} onTool={setTool} filled={filled} onFilled={setFilled} />

			<div class="flex flex-col gap-2">
				<div class="grid grid-cols-8 gap-1.5 md:grid-cols-16" role="listbox" aria-label="Palette">
					{PALETTE.map((value, i) => (
						<button
							type="button"
							class={cx(
								"aspect-square rounded-md",
								i === 0 && "bg-[repeating-conic-gradient(#2e2e2e_0_25%,#262626_0_50%)] bg-[length:12px_12px]",
								color === i && "outline-2 outline-offset-2 outline-ink",
							)}
							style={i === 0 ? undefined : { background: css(value) }}
							role="option"
							aria-selected={color === i}
							aria-label={i === 0 ? "Color 0, transparent" : `Color ${i}`}
							title={`Color ${i}`}
							onClick={() => {
								setColor(i);
								if (tool === "eraser" || tool === "pick") setTool("pencil");
							}}
						/>
					))}
				</div>
				<Hint>Color {color}</Hint>
			</div>

			<div class="flex flex-wrap items-center gap-3">
				<Button
					pressed={asset.solid}
					onClick={() =>
						history.atomic(slot, () => {
							assets[slot].solid = !assets[slot].solid;
							onEdit(slot);
						})
					}
				>
					Solid
				</Button>
				<Hint>Blocks movement wherever this image is used.</Hint>
			</div>
		</>
	);
}
