import {
	IconCircle,
	IconColorPicker,
	IconCubeOff,
	IconCubePlus,
	IconEraser,
	IconHandMove,
	IconPaint,
	IconPencil,
	IconSquare,
} from "@tabler/icons-preact";
import { IconButton, Button, cx } from "./kit.jsx";

export const TOOL_ICONS = {
	pencil: IconPencil,
	eraser: IconEraser,
	fill: IconPaint,
	pick: IconColorPicker,
	rectangle: IconSquare,
	circle: IconCircle,
	place: IconCubePlus,
	remove: IconCubeOff,
	pan: IconHandMove,
};

/** A row of tool buttons, with a toggle for filled shapes. */
export function ToolBar({ tools, tool, onTool, filled, onFilled }) {
	return (
		<div class="flex flex-wrap items-center gap-2">
			{tools.map(([name, label]) => (
				<IconButton
					key={name}
					icon={TOOL_ICONS[name]}
					label={label}
					tone={tool === name ? "accent" : "default"}
					pressed={tool === name}
					onClick={() => onTool(name)}
				/>
			))}
			<Button pressed={filled} onClick={() => onFilled(!filled)}>
				Filled shapes
			</Button>
		</div>
	);
}

/** A highlighted square over a slot of a sheet. */
export function SheetSelection({ slot, columns, size }) {
	return (
		<div
			class="pointer-events-none absolute outline-2 -outline-offset-2 outline-accent"
			style={{
				left: `${(slot % columns) * size}px`,
				top: `${Math.floor(slot / columns) * size}px`,
				width: `${size}px`,
				height: `${size}px`,
			}}
		/>
	);
}

export const GRID_STYLE = {
	backgroundImage:
		"linear-gradient(to right, rgb(255 255 255 / 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.08) 1px, transparent 1px)",
};

export { cx };
