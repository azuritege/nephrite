const KEYS = {
	left: ["ArrowLeft", "KeyA"],
	right: ["ArrowRight", "KeyD"],
	up: ["ArrowUp", "KeyW"],
	down: ["ArrowDown", "KeyS"],
	a: ["Space", "KeyZ"],
	b: ["KeyX"],
	x: ["KeyC"],
	y: ["KeyV"],
	start: ["Enter"],
	select: ["ShiftRight", "Backspace"],
};

const HANDLED = new Set(Object.values(KEYS).flat());

/**
 * Whether a key event came from a field the user is typing in, where the game
 * must leave the keys alone.
 * @param {EventTarget | null} target
 * @returns {boolean}
 */
function isTyping(target) {
	return target instanceof Element && target.closest("input, textarea, select, [contenteditable]") !== null;
}

/** Every button a game can read. */
export const ACTIONS = Object.keys(KEYS);

/**
 * Track the keys and on-screen buttons the game uses.
 *
 * Arrows or WASD are the direction pad. Z or Space is A, X is B, C is X, V is
 * Y, Enter is Start and Right Shift or Backspace is Select. The on-screen
 * buttons work the same way through `set`. `jump` is a shortcut for A or Up.
 * @param {Window} [target]
 */
export function createInput(target = window) {
	const down = new Set();
	const virtual = new Set();
	const onKeyDown = (event) => {
		if (!HANDLED.has(event.code) || isTyping(event.target)) return;
		down.add(event.code);
		event.preventDefault();
	};
	const onKeyUp = (event) => down.delete(event.code);
	const onBlur = () => down.clear();

	target.addEventListener("keydown", onKeyDown);
	target.addEventListener("keyup", onKeyUp);
	target.addEventListener("blur", onBlur);

	const pressed = (action) => {
		if (action === "jump") return pressed("a") || pressed("up");
		return virtual.has(action) || KEYS[action].some((code) => down.has(code));
	};

	return {
		pressed,

		/**
		 * Hold or release an on-screen button.
		 * @param {string} action One of `ACTIONS`.
		 * @param {boolean} isDown
		 */
		set(action, isDown) {
			if (isDown) virtual.add(action);
			else virtual.delete(action);
		},

		/** Stop listening for keys. */
		dispose() {
			target.removeEventListener("keydown", onKeyDown);
			target.removeEventListener("keyup", onKeyUp);
			target.removeEventListener("blur", onBlur);
			down.clear();
			virtual.clear();
		},
	};
}
