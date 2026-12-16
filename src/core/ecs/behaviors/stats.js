/** Health and XP: the numbers other behaviors change, and what happens when they run out. */

/** Counts down the hurt timer, caps at max, and ends the object at 0. */
export function health({ world, c, system, state, kill }) {
	system(["Health"], (ids) => {
		for (const id of ids) {
			if (!world.isAlive(id)) continue;
			const s = state(id);
			if (s.hurt > 0) s.hurt--;
			if (c.Health.value[id] > c.Health.max[id]) c.Health.value[id] = c.Health.max[id];
			if (c.Health.value[id] <= 0) kill(id);
		}
	});
}

/** Levels up whenever the value reaches `next_level`. */
export function xp({ c, system, emit, signal }) {
	system(["XP"], (ids) => {
		for (const id of ids) {
			const next = c.XP.next_level[id];
			while (next > 0 && c.XP.value[id] >= next) {
				c.XP.value[id] -= next;
				c.XP.level[id] += 1;
				emit(`level ${c.XP.level[id]}`);
				signal(id, "XP", "level_up");
			}
		}
	});
}
