const SCALE = [0, 3, 5, 7, 10, 12, 10, 7];
const MUSIC_STEPS = 32;

/**
 * Play synthesized sounds. There are no sound assets yet, so a sound's `id`
 * picks its pitch and a music `id` picks the key of a short melody.
 */
export function createAudio() {
	let context = null;
	const players = new Set();
	const get = () => (context ??= new AudioContext());

	const tone = (frequency, duration, volume, type) => {
		const ctx = get();
		const start = ctx.currentTime;
		const oscillator = ctx.createOscillator();
		const gain = ctx.createGain();
		oscillator.type = type;
		oscillator.frequency.value = frequency;
		gain.gain.setValueAtTime(volume, start);
		gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
		oscillator.connect(gain).connect(ctx.destination);
		oscillator.start(start);
		oscillator.stop(start + duration);
	};

	return {
		/**
		 * Play a short sound.
		 * @param {number} id
		 * @param {number} pitchVariation 0-1, how much the pitch varies at random.
		 * @param {number} volumeVariation 0-1, how much the volume varies at random.
		 */
		blip(id, pitchVariation, volumeVariation) {
			const spread = (amount) => 1 + (Math.random() * 2 - 1) * amount;
			const frequency = 220 * 2 ** ((id % 24) / 12) * spread(pitchVariation);
			tone(frequency, 0.12, Math.min(0.3, 0.1 * spread(volumeVariation)), "square");
		},

		/**
		 * Play a melody, once or on a loop.
		 * @param {number} id
		 * @param {boolean} loop
		 */
		music(id, loop) {
			let step = 0;
			const timer = setInterval(() => {
				const note = SCALE[step % SCALE.length] + (id % 12);
				tone(220 * 2 ** (note / 12), 0.18, 0.05, "triangle");
				step++;
				if (!loop && step >= MUSIC_STEPS) {
					clearInterval(timer);
					players.delete(timer);
				}
			}, 200);
			players.add(timer);
		},

		/** Stop all music. */
		stopMusic() {
			for (const timer of players) clearInterval(timer);
			players.clear();
		},

		/** Stop everything and release the audio device. */
		close() {
			this.stopMusic();
			context?.close();
			context = null;
		},
	};
}
