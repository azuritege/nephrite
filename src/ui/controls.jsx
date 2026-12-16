import {
	IconArrowDown,
	IconArrowLeft,
	IconArrowRight,
	IconArrowUp,
	IconMenu2,
	IconPlayerPlayFilled,
} from "@tabler/icons-preact";
import { cx } from "./kit.jsx";

const ICONS = {
	up: IconArrowUp,
	left: IconArrowLeft,
	right: IconArrowRight,
	down: IconArrowDown,
	start: IconPlayerPlayFilled,
	select: IconMenu2,
};

const PAD = [
	["up", "Up", "col-start-2 row-start-1"],
	["left", "Left", "col-start-1 row-start-2"],
	["right", "Right", "col-start-3 row-start-2"],
	["down", "Down", "col-start-2 row-start-3"],
];

const FACE = [
	["x", "X", "col-start-2 row-start-1"],
	["y", "Y", "col-start-1 row-start-2"],
	["a", "A", "col-start-3 row-start-2"],
	["b", "B", "col-start-2 row-start-3"],
];

const MENU = [
	["select", "Select"],
	["start", "Start"],
];

function Button({ action, label, place, getInput }) {
	const hold = (isDown) => (event) => {
		event.preventDefault();
		if (isDown) event.currentTarget.setPointerCapture(event.pointerId);
		getInput()?.set(action, isDown);
	};
	const Icon = ICONS[action];
	const menu = action === "start" || action === "select";

	return (
		<button
			type="button"
			class={cx(
				"inline-flex touch-none items-center justify-center gap-2 rounded-lg bg-control font-semibold select-none active:bg-accent active:text-base",
				menu ? "h-10 px-2 text-xs" : "size-12 text-base",
				place,
			)}
			onPointerDown={hold(true)}
			onPointerUp={hold(false)}
			onPointerCancel={hold(false)}
			onContextMenu={(event) => event.preventDefault()}
			aria-label={label}
		>
			{Icon ? <Icon size={menu ? 16 : 24} aria-hidden="true" /> : label}
			{menu && label}
		</button>
	);
}

/**
 * On-screen buttons for touch screens: a direction pad, A, B, X and Y, and
 * Start and Select. They are hidden on desktop-sized screens with a mouse.
 * @param {{ getInput: () => ReturnType<typeof import("../core/input.js").createInput> | undefined }} props
 */
export function Controls({ getInput }) {
	return (
		<div class="hidden w-full grid-cols-[auto_auto] justify-between gap-3 max-md:grid pointer-coarse:grid">
			<div class="grid grid-cols-3 grid-rows-3 gap-1.5">
				{PAD.map(([action, label, place]) => (
					<Button key={action} action={action} label={label} place={place} getInput={getInput} />
				))}
			</div>
			<div class="grid grid-cols-3 grid-rows-3 gap-1.5">
				{FACE.map(([action, label, place]) => (
					<Button key={action} action={action} label={label} place={place} getInput={getInput} />
				))}
			</div>
			<div class="col-span-full flex justify-center gap-3">
				{MENU.map(([action, label]) => (
					<Button key={action} action={action} label={label} getInput={getInput} />
				))}
			</div>
		</div>
	);
}
