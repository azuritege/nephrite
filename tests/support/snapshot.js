/** Everything about a world that a player or a save file could notice. */
export function dumpWorld(world) {
	const names = world.componentNames();
	return [...world.query([])]
		.sort((a, b) => a - b)
		.map((id) => [
			id,
			Object.fromEntries(names.filter((n) => world.hasComponent(id, n)).map((n) => [n, world.getComponent(id, n)])),
		]);
}

/** A short fingerprint of any JSON-able value. */
export function hash(value) {
	const text = JSON.stringify(value, (_, v) => (typeof v === "number" && !Number.isFinite(v) ? String(v) : v));
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
	return (h >>> 0).toString(16);
}
