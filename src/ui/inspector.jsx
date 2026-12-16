import { useRef, useState } from "preact/hooks";
import { titleCase } from "../core/labels.js";
import { COMPONENT_SECTIONS } from "../core/ecs/components.js";
import { MULTIPLE, baseName, slotNames } from "../core/ecs/slots.js";
import { AssetPicker, assetField } from "./asset-picker.jsx";
import { IconCube, IconChevronDown, IconChevronRight, IconPlus, IconTrash } from "@tabler/icons-preact";
import { Button, IconButton, INPUT, SELECT } from "./kit.jsx";

const FIELD = "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 text-muted";

export function Inspector({ ecs, assets, id, refresh, makePrefab, canMakePrefab }) {
	const { world, names } = ecs;
	const select = useRef(null);
	const [collapsed, setCollapsed] = useState(() => new Set());

	const toggle = (name) => {
		const next = new Set(collapsed);
		if (next.has(name)) next.delete(name);
		else next.add(name);
		setCollapsed(next);
	};

	const editable = world
		.componentNames()
		.filter((name) => name !== "Parent" && name !== "Tag");
	const present = editable.filter((name) => world.hasComponent(id, name));
	const missing = editable.filter(
		(name) => name === baseName(name) && slotNames(name).some((slot) => !world.hasComponent(id, slot)),
	);
	const tag = world.hasComponent(id, "Tag") ? ecs.Tag.name[id] : "";

	const entityName = names.get(id) ?? `Entity ${id}`;

	const rename = (value) => {
		const trimmed = value.trim();
		if (trimmed === "") names.delete(id);
		else names.set(id, trimmed);
		refresh();
	};

	const setTag = (value) => {
		if (value === "") {
			if (world.hasComponent(id, "Tag")) world.removeComponent(id, "Tag");
		} else {
			if (!world.hasComponent(id, "Tag")) world.addComponent(id, "Tag");
			ecs.Tag.name[id] = value;
		}
		refresh();
	};

	const addComponent = () => {
		const base = select.current.value;
		world.addComponent(id, slotNames(base).find((slot) => !world.hasComponent(id, slot)));
		refresh();
	};

	const removeComponent = (name) => {
		world.removeComponent(id, name);
		refresh();
	};

	const setField = (name, field, value) => {
		if (typeof value === "number" && Number.isNaN(value)) return;
		ecs[name][field][id] = value;
		refresh();
	};

	return (
		<div class="flex flex-col gap-4">
			<div class="sticky -top-4 z-10 -mx-4 -mt-4 flex items-center gap-2 border-b border-line bg-panel px-4 py-3">
				<input
					class={`${INPUT} flex-1 font-semibold`}
					type="text"
					key={`${id}:name:${entityName}`}
					defaultValue={entityName}
					aria-label="Name"
					onFocus={(e) => e.target.select()}
					onChange={(e) => rename(e.target.value)}
				/>
				<span class="text-muted">#{id}</span>
				<IconButton
					icon={IconCube}
					label={canMakePrefab ? "Make Prefab" : "No free prefab slots"}
					tone="default"
					disabled={!canMakePrefab}
					onClick={makePrefab}
				/>
			</div>

			<label class={FIELD}>
				<span>Tag</span>
				<input
					class={INPUT}
					type="text"
					key={`${id}:tag:${tag}`}
					defaultValue={tag}
					placeholder="No tag"
					onChange={(e) => setTag(e.target.value)}
				/>
			</label>

			{present.map((name) => {
				const hidden = collapsed.has(name);
				return (
					<section class="flex flex-col gap-3 rounded-lg bg-base p-3" key={name}>
						<div class="flex items-center justify-between gap-2">
							<button
								type="button"
								class="-ml-1 flex flex-1 items-center gap-1 rounded-md px-1 py-1 text-left font-semibold hover:bg-control/60 pointer-coarse:min-h-11"
								aria-expanded={!hidden}
								onClick={() => toggle(name)}
							>
								{hidden ? <IconChevronRight size={18} class="text-muted" /> : <IconChevronDown size={18} class="text-muted" />}
								{name}
							</button>
							<IconButton
								icon={IconTrash}
								label={`Remove ${name}`}
								class="hover:!text-danger"
								onClick={() => removeComponent(name)}
							/>
						</div>
						{!hidden && Object.entries(world.getComponent(id, name)).map(([field, value]) => {
							const isText = typeof value === "string";
							const shown = isText ? value : Math.round(value * 1000) / 1000;
							const picks = assetField(name, field);
							if (picks) {
								return (
									<div class={`${FIELD} items-start`} key={field}>
										<span class="pt-2">{titleCase(field)}</span>
										<AssetPicker
											assets={assets}
											kind={picks.kind}
											multiple={picks.multiple}
											value={value}
											onChange={(next) => setField(name, field, next)}
										/>
									</div>
								);
							}
							return (
								<label class={FIELD} key={field}>
									<span>{titleCase(field)}</span>
									<input
										class={INPUT}
										onFocus={(e) => e.target.select()}
										type={isText ? "text" : "number"}
										step={isText ? undefined : "any"}
										key={`${id}:${name}:${field}:${shown}`}
										defaultValue={shown}
										onChange={(e) =>
											setField(name, field, isText ? e.target.value : e.target.valueAsNumber)
										}
									/>
								</label>
							);
						})}
					</section>
				);
			})}

			{missing.length > 0 && (
				<div class="sticky -bottom-4 -mx-4 -mb-4 flex gap-2 border-t border-line bg-panel p-4">
					<select class={`${SELECT} min-w-0 flex-1`} ref={select} key={`${id}:${missing.join()}`} aria-label="Component">
						{Object.entries(COMPONENT_SECTIONS).map(
							([group, list]) => {
								const here = list.filter((name) => missing.includes(name));
								return (
									here.length > 0 && (
										<optgroup label={group} key={group}>
											{here.map((name) => (
												<option value={name}>
													{name in MULTIPLE && world.hasComponent(id, name) ? `${name} (another)` : name}
												</option>
											))}
										</optgroup>
									)
								);
							},
						)}
					</select>
					<Button tone="accent" icon={IconPlus} onClick={addComponent}>
						Add
					</Button>
				</div>
			)}
		</div>
	);
}
