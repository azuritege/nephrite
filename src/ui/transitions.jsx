import { MAX_TIME, TRANSITIONS } from "../core/transitions.js";
import { PALETTE } from "../core/graphics.js";
import { INPUT, SELECT } from "./kit.jsx";
import { css } from "./paint.js";

function Swatch({ color }) {
	return <span class="size-5 shrink-0 rounded-sm ring-1 ring-white/20" style={{ background: css(PALETTE[color]) }} />;
}

const LABEL = "flex items-center gap-2 text-muted";

/**
 * Edit the color a scene is cleared to before anything is drawn.
 * @param {{ background: number }} scene
 * @param {() => void} refresh
 */
export function SceneBackground({ scene, refresh }) {
	return (
		<div class="flex flex-col gap-2">
			<h3 class="font-semibold">Background</h3>
			<label class={LABEL}>
				<span>Color</span>
				<input
					class={`${INPUT} w-20`}
					type="number"
					min="0"
					max={PALETTE.length - 1}
					step="1"
					key={`background:${scene.background}`}
					defaultValue={scene.background}
					onFocus={(e) => e.target.select()}
					onChange={(e) => {
						const value = e.target.valueAsNumber;
						if (!Number.isInteger(value)) return;
						scene.background = Math.min(PALETTE.length - 1, Math.max(0, value));
						refresh();
					}}
				/>
				<Swatch color={scene.background} />
			</label>
		</div>
	);
}

const PHASES = [
	["out", "Leaving this scene"],
	["in", "Entering this scene"],
];

/**
 * Edit how a scene is left and entered: an effect, its time and its color for
 * each direction.
 * @param {{ scene: { transition: { out: object, in: object } }, refresh: () => void }} props
 */
export function SceneTransitions({ scene, refresh }) {
	const change = (phase, field, value) => {
		scene.transition[phase][field] = value;
		refresh();
	};

	return (
		<div class="flex flex-col gap-2">
			<h3 class="font-semibold">Transitions</h3>
			{PHASES.map(([phase, label]) => {
				const t = scene.transition[phase];
				return (
					<div class="flex flex-col gap-2 rounded-md bg-base p-3" key={phase}>
						<span class="text-muted">{label}</span>
						<select
							class={SELECT}
							value={t.effect}
							aria-label={`${label}: effect`}
							onChange={(e) => change(phase, "effect", e.target.value)}
						>
							{Object.entries(TRANSITIONS).map(([key, { label: name }]) => (
								<option value={key}>{name}</option>
							))}
						</select>
						<div class="flex flex-wrap gap-x-4 gap-y-2">
							<label class={LABEL}>
								<span>Seconds</span>
								<input
									class={`${INPUT} w-20`}
									type="number"
									min="0"
									max={MAX_TIME}
									step="0.1"
									key={`${phase}:time:${t.time}`}
									defaultValue={t.time}
									onFocus={(e) => e.target.select()}
									onChange={(e) => {
										const value = e.target.valueAsNumber;
										if (Number.isNaN(value)) return;
										change(phase, "time", Math.min(MAX_TIME, Math.max(0, value)));
									}}
								/>
							</label>
							<label class={LABEL}>
								<span>Color</span>
								<input
									class={`${INPUT} w-20`}
									type="number"
									min="1"
									max={PALETTE.length - 1}
									step="1"
									key={`${phase}:color:${t.color}`}
									defaultValue={t.color}
									onFocus={(e) => e.target.select()}
									onChange={(e) => {
										const value = e.target.valueAsNumber;
										if (!Number.isInteger(value)) return;
										change(phase, "color", Math.min(PALETTE.length - 1, Math.max(1, value)));
									}}
								/>
								<Swatch color={t.color} />
							</label>
						</div>
					</div>
				);
			})}
		</div>
	);
}
