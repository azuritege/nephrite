/** Moves every live particle one step and drops the ones whose life is over. */
export function particleStep({ ctx, system }) {
	system([], () => {
		for (const p of ctx.particles) {
			if (p.wait > 0) {
				p.wait--;
				continue;
			}
			p.age++;
			p.x += p.vx;
			p.y += p.vy;
			p.vy += p.gravity;
			p.life -= 1;
		}
		ctx.particles = ctx.particles.filter((p) => p.life > 0);
	});
}
