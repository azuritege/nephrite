// Stand-ins for the browser APIs the game talks to, so the core runs in Node.

/** A small seeded random generator (mulberry32), so runs repeat exactly. */
export function seededRandom(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A graphics object that records what is drawn instead of drawing it. */
export function fakeGfx() {
	const calls = [];
	const gfx = {
		calls,
		cameraX: 0,
		cameraY: 0,
		setCamera(x, y) {
			gfx.cameraX = x;
			gfx.cameraY = y;
			calls.push(["camera", x, y]);
		},
		drawRect(...args) {
			calls.push(["rect", ...args]);
		},
		drawImage(texture, ...args) {
			calls.push(["image", texture?.slot, ...args.map((arg) => (typeof arg === "object" ? { ...arg } : arg))]);
		},
	};
	return gfx;
}

/** Input that holds whatever buttons the test says are down. */
export function fakeInput() {
	const held = new Set();
	return {
		held,
		pressed(action) {
			if (action === "jump") return held.has("a") || held.has("up");
			return held.has(action);
		},
		set(action, isDown) {
			if (isDown) held.add(action);
			else held.delete(action);
		},
		dispose() {},
	};
}

/** Audio that records what it was asked to play. */
export function fakeAudio() {
	const calls = [];
	return {
		calls,
		blip: (...args) => calls.push(["blip", ...args]),
		music: (...args) => calls.push(["music", ...args]),
		stopMusic: () => calls.push(["stopMusic"]),
		close: () => calls.push(["close"]),
	};
}
