import { useEffect, useRef, useState } from "preact/hooks";
import { isImage, isMap } from "./core/assets.js";
import { checkWorld } from "./core/ecs/check.js";
import { childrenOf, despawnTree, treeIds } from "./core/ecs/hierarchy.js";
import { instantiate, serialize } from "./core/ecs/scene.js";
import { registerSystems } from "./core/ecs/systems.js";
import { Graphics } from "./core/graphics.js";
import { Play } from "./core/play.js";
import {
	MAX_PREFABS,
	MAX_SCENES,
	createProject,
	createScene,
	exportNeph,
	importNeph,
	loadFromStorage,
	saveToStorage,
} from "./core/project.js";
import {
	IconAlertTriangle,
	IconCheck,
	IconFilePlus,
	IconFolderOpen,
	IconDeviceFloppy,
	IconHierarchy2,
	IconLayersSubtract,
	IconPhoto,
	IconPlayerPlayFilled,
	IconPlayerStopFilled,
	IconPlus,
	IconAdjustments,
	IconDeviceGamepad2,
	IconSubtask,
	IconStethoscope,
	IconTrash,
	IconX,
} from "@tabler/icons-preact";
import { Assets } from "./ui/assets.jsx";
import { Controls } from "./ui/controls.jsx";
import { Button, Hint, INPUT, IconButton, SELECT, Section, cx } from "./ui/kit.jsx";
import { Inspector } from "./ui/inspector.jsx";
import { Panel } from "./ui/panel.jsx";
import { SceneBackground, SceneTransitions } from "./ui/transitions.jsx";

const SAVE_DELAY = 500;

function download(bytes, filename) {
	const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
	const link = Object.assign(document.createElement("a"), { href: url, download: filename });
	link.click();
	URL.revokeObjectURL(url);
}

export function App() {
	const viewport = useRef(null);
	const project = useRef(null);
	if (!project.current) {
		project.current = {
			...(loadFromStorage() ?? createProject()),
			textures: [],
			gfx: null,
			play: null,
		};
	}
	const p = project.current;
	const ecs = p.scenes[p.active];

	const [tab, setTab] = useState("hierarchy");
	const [selected, setSelected] = useState(null);
	const [running, setRunning] = useState(false);
	const [report, setReport] = useState(null);
	const [message, setMessage] = useState("");
	const [confirmNew, setConfirmNew] = useState(false);
	const [assetsOpen, setAssetsOpen] = useState(false);
	const fileInput = useRef(null);
	const [, setVersion] = useState(0);
	const refresh = () => setVersion((v) => v + 1);

	const { world, names, Tag, Parent } = ecs;

	const rows = [];
	const walk = (parent, depth) => {
		for (const id of childrenOf(world, Parent, parent)) {
			rows.push({ id, depth });
			walk(id, depth + 1);
		}
	};
	walk(0, 0);

	const syncTexture = (index) => {
		const gfx = p.gfx;
		const asset = p.assets[index];
		const image = isImage(asset) ? asset.pixels : null;
		const texture = p.textures[index];
		if (!gfx) return;
		if (texture && image) {
			gfx.updateTexture(texture, image);
			return;
		}
		if (texture) gfx.deleteTexture(texture);
		p.textures[index] = image ? gfx.createTexture(image, 16, 16) : undefined;
	};

	const syncTextures = () => {
		for (let i = 0; i < p.assets.length; i++) syncTexture(i);
	};

	const editAsset = (index) => {
		syncTexture(index);
		refresh();
	};

	const spawn = (parent) => {
		const id = world.spawn({
			Transform: {},
			...(parent ? { Parent: { id: parent } } : {}),
		});
		names.set(id, `Entity ${id}`);
		setSelected(id);
		refresh();
	};

	const deleteEntity = () => {
		if (selected == null) return;
		for (const id of despawnTree(world, Parent, selected)) names.delete(id);
		setSelected(null);
		refresh();
	};

	const freeSlot = () => {
		const hole = p.prefabs.findIndex((prefab) => !prefab);
		if (hole >= 0) return hole;
		return p.prefabs.length < MAX_PREFABS ? p.prefabs.length : -1;
	};

	const makePrefab = () => {
		const slot = freeSlot();
		if (selected == null || slot < 0) return;
		const ids = treeIds(world, Parent, selected);
		p.prefabs[slot] = {
			name: names.get(selected) ?? `Entity ${selected}`,
			data: serialize(world, ids),
			names: ids.filter((id) => names.has(id)).map((id) => [id, names.get(id)]),
		};
		refresh();
	};

	const deletePrefab = (index) => {
		p.prefabs[index] = null;
		while (p.prefabs.length > 0 && !p.prefabs.at(-1)) p.prefabs.pop();
		refresh();
	};

	const renamePrefab = (index, value) => {
		const trimmed = value.trim();
		if (trimmed !== "") p.prefabs[index].name = trimmed;
		refresh();
	};

	const spawnPrefab = (index) => {
		const prefab = p.prefabs[index];
		const { map, roots } = instantiate(world, prefab.data);
		for (const [oldId, name] of prefab.names) names.set(map.get(oldId), name);
		for (const id of map.values()) {
			if (!names.has(id)) names.set(id, `Entity ${id}`);
		}
		for (const root of roots) {
			names.set(root, prefab.name);
		}
		setSelected(roots[0] ?? null);
		refresh();
	};

	const addScene = () => {
		if (p.scenes.length >= MAX_SCENES) return;
		p.scenes.push(createScene());
		p.active = p.scenes.length - 1;
		setSelected(null);
		refresh();
	};

	const openScene = (index) => {
		p.active = index;
		setSelected(null);
		refresh();
	};

	const saveProject = async () => {
		download(await exportNeph(p), "project.neph");
		setMessage("Saved project.neph");
	};

	const newProject = () => {
		Object.assign(p, createProject());
		syncTextures();
		setSelected(null);
		setReport(null);
		setConfirmNew(false);
		setMessage("Started a new project");
		refresh();
	};

	const loadProject = async (file) => {
		try {
			Object.assign(p, await importNeph(await file.arrayBuffer()));
			syncTextures();
			setSelected(null);
			setReport(null);
			setMessage(`Loaded ${file.name}`);
			refresh();
		} catch (error) {
			setMessage(`Could not load ${file.name}: ${error.message}`);
		}
	};

	const run = () => {
		p.play = new Play({
			scenes: p.scenes,
			prefabs: p.prefabs,
			textures: p.textures,
			assets: p.assets,
			gfx: p.gfx,
			start: p.active,
		});
		setRunning(true);
	};

	const stop = () => {
		p.play?.stop();
		p.play = null;
		setRunning(false);
	};

	const check = () => {
		setReport(
			checkWorld(world, ecs, {
				isImage: (index) => isImage(p.assets[index]),
				getMap: (index) => (isMap(p.assets[index]) ? p.assets[index] : null),
				sceneCount: p.scenes.length,
				hasPrefab: (index) => Boolean(p.prefabs[index]),
				label: (id) => names.get(id) ?? `Entity ${id}`,
			}),
		);
	};

	useEffect(() => {
		if (running) return;
		const timer = setTimeout(() => {
			if (!saveToStorage(p)) setMessage("Could not save to this browser");
		}, SAVE_DELAY);
		return () => clearTimeout(timer);
	});

	useEffect(() => {
		const gfx = new Graphics();
		p.gfx = gfx;
		viewport.current.appendChild(gfx.canvas);

		const observer = new ResizeObserver(([entry]) => {
			const { width, height } = entry.contentRect;
			if (width > 0 && height > 0) gfx.fit(width, height);
		});
		observer.observe(viewport.current);

		syncTextures();

		const ensureDrawing = (scene) => {
			if (scene.drawing) return;
			registerSystems(scene.world, {
				gfx,
				c: scene,
				textures: p.textures,
				get assets() {
					return p.assets;
				},
				camera: { x: 0, y: 0 },
				particles: [],
			});
			scene.drawing = true;
		};

		let frame = 0;
		let last = performance.now();
		const loop = (now) => {
			const dt = (now - last) / 1000;
			last = now;
			gfx.begin(p.play ? p.play.background : p.scenes[p.active].background);
			if (p.play) {
				p.play.update(dt);
				p.play.draw();
			} else {
				const scene = p.scenes[p.active];
				ensureDrawing(scene);
				scene.world.run("draw");
			}
			gfx.end();
			frame = requestAnimationFrame(loop);
		};
		frame = requestAnimationFrame(loop);

		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			p.play?.stop();
			p.play = null;
			gfx.canvas.remove();
		};
	}, []);

	useEffect(() => {
		const onKey = (event) => {
			if (event.key !== "Delete" || running || selected == null) return;
			if (event.target.closest?.("input, select, textarea")) return;
			deleteEntity();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	const full = rows.length >= world.capacity;

	const TABS = [
		["hierarchy", "Hierarchy", IconHierarchy2],
		["viewport", "Viewport", IconDeviceGamepad2],
		["inspector", "Inspector", IconAdjustments],
		["assets", "Assets", IconPhoto],
	];

	return (
		<div class="grid h-dvh grid-cols-1 grid-rows-[minmax(0,1fr)_4rem] gap-3 app-insets md:grid-cols-[320px_minmax(0,1fr)_320px] md:grid-rows-1 min-[1200px]:grid-cols-[400px_minmax(0,1fr)_360px]">
			<Panel
				name="Hierarchy"
				icon={IconHierarchy2}
				active={tab === "hierarchy"}
				locked={running}
				footer={
					<>
						{confirmNew ? (
							<>
								<span class="basis-full text-muted">Discard this project and start a new one?</span>
								<Button tone="danger" class="flex-1" onClick={newProject}>
									Discard
								</Button>
								<Button class="flex-1" onClick={() => setConfirmNew(false)}>
									Cancel
								</Button>
							</>
						) : (
							<>
								<Button class="flex-1" icon={IconFilePlus} onClick={() => setConfirmNew(true)}>
									New
								</Button>
								<Button class="flex-1" icon={IconDeviceFloppy} onClick={saveProject}>
									Save
								</Button>
								<Button class="flex-1" icon={IconFolderOpen} onClick={() => fileInput.current.click()}>
									Load
								</Button>
							</>
						)}
						<input
							ref={fileInput}
							type="file"
							accept=".neph"
							hidden
							onChange={(e) => {
								const [file] = e.target.files;
								e.target.value = "";
								if (file) loadProject(file);
							}}
						/>
						{message && <Hint class="basis-full">{message}</Hint>}
					</>
				}
				actions={
					<>
						<select
							class={`${SELECT} max-w-32`}
							aria-label="Scene"
							value={p.active}
							onChange={(e) => openScene(Number(e.target.value))}
						>
							{p.scenes.map((_, i) => (
								<option value={i}>{`Scene ${i}`}</option>
							))}
						</select>
						<IconButton
							icon={IconLayersSubtract}
							tone="default"
							label="New Scene"
							disabled={p.scenes.length >= MAX_SCENES}
							onClick={addScene}
						/>
					</>
				}
				bodyClass="flex flex-col gap-6 overflow-auto p-4"
			>
				<Section
					title="Entities"
					actions={
						<Button tone="accent" icon={IconPlus} disabled={full} onClick={() => spawn(0)}>
							Add Entity
						</Button>
					}
				>
					{rows.length === 0 ? (
						<p class="rounded-lg border border-dashed border-line p-4 text-center text-muted">
							No entities yet. Press Add Entity to create one.
						</p>
					) : (
						<ul class="flex flex-col gap-1" role="listbox" aria-label="Entities">
							{rows.map(({ id, depth }) => {
								const tag = world.hasComponent(id, "Tag") ? Tag.name[id] : "";
								const isSelected = id === selected;
								return (
									<li key={id} role="option" aria-selected={isSelected} class="flex flex-col gap-1">
										<button
											type="button"
											class={cx(
												"flex w-full items-center justify-between gap-3 rounded-md py-2 pr-3 text-left transition-colors pointer-coarse:min-h-11",
												isSelected ? "bg-accent text-base" : "hover:bg-control",
											)}
											style={{ paddingLeft: `${0.75 + depth * 1.25}rem` }}
											onClick={() => setSelected(id)}
										>
											<span class="truncate">{names.get(id) ?? `Entity ${id}`}</span>
											<span class={cx("whitespace-nowrap", isSelected ? "text-base/70" : "text-muted")}>
												{tag ? `${tag}  ` : ""}#{id}
											</span>
										</button>
										{isSelected && (
											<div
												class="flex gap-2 pb-1"
												style={{ paddingLeft: `${0.75 + depth * 1.25}rem` }}
											>
												<Button class="flex-1" icon={IconSubtask} disabled={full} onClick={() => spawn(selected)}>
													Add Child
												</Button>
												<Button class="md:hidden" icon={IconAdjustments} onClick={() => setTab("inspector")}>
													Inspect
												</Button>
												<IconButton
													icon={IconTrash}
													tone="danger"
													label="Delete (Del)"
													onClick={deleteEntity}
												/>
											</div>
										)}
									</li>
								);
							})}
						</ul>
					)}
				</Section>

				<Section title="Prefabs" class="border-t border-line pt-6">
					{p.prefabs.some(Boolean) ? (
						<ul class="flex flex-col gap-2">
							{p.prefabs.map(
								(prefab, i) =>
									prefab && (
										<li key={i} class="flex items-center gap-2">
											<span class="w-5 text-center text-muted">{i}</span>
											<input
												class={`${INPUT} flex-1 truncate`}
												type="text"
												key={`${i}:${prefab.name}`}
												defaultValue={prefab.name}
												aria-label={`Prefab ${i} name`}
												onChange={(e) => {
													renamePrefab(i, e.target.value);
													e.target.value = prefab.name;
												}}
											/>
											<IconButton
												icon={IconPlus}
												tone="default"
												label="Spawn"
												disabled={rows.length + prefab.data.length > world.capacity}
												onClick={() => spawnPrefab(i)}
											/>
											<IconButton
												icon={IconTrash}
												label="Delete prefab"
												class="hover:!text-danger"
												onClick={() => deletePrefab(i)}
											/>
										</li>
									),
							)}
						</ul>
					) : (
						<Hint>Select an entity and press the prefab button in the Inspector to save it here.</Hint>
					)}
				</Section>

				<details class="group border-t border-line pt-6" key={`${p.active}:settings`}>
					<summary class="flex min-h-9 cursor-pointer list-none items-center justify-between text-xs font-semibold tracking-wider text-muted uppercase marker:hidden">
						Scene Settings
						<IconPlus size={16} class="group-open:hidden" />
						<IconX size={16} class="hidden group-open:block" />
					</summary>
					<div class="mt-3 flex flex-col gap-5">
						<SceneBackground scene={p.scenes[p.active]} refresh={refresh} />
						<SceneTransitions scene={p.scenes[p.active]} refresh={refresh} />
					</div>
				</details>
			</Panel>

			<Panel
				name="Viewport"
				icon={IconDeviceGamepad2}
				active={tab === "viewport"}
				bodyClass="m-4 mt-3 grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden rounded-lg bg-base"
				bodyRef={viewport}
				actions={
					<>
						<Button class="max-md:hidden" icon={IconPhoto} disabled={running} onClick={() => setAssetsOpen(true)}>
							Assets
						</Button>
						<Button icon={IconStethoscope} onClick={check}>
							Check
						</Button>
						{running ? (
							<Button tone="danger" icon={IconPlayerStopFilled} onClick={stop}>
								Stop
							</Button>
						) : (
							<Button tone="accent" icon={IconPlayerPlayFilled} onClick={run}>
								Run
							</Button>
						)}
					</>
				}
				footer={
					running ? (
						<Controls getInput={() => p.play?.input} />
					) : (
						report && (
							<div class="flex max-h-[30vh] w-full flex-col gap-2 overflow-auto">
								<div class="flex items-center justify-between font-semibold">
									<span class="flex items-center gap-2">
										{report.length === 0 ? (
											<IconCheck size={18} class="text-accent" />
										) : (
											<IconAlertTriangle size={18} class="text-danger" />
										)}
										{report.length === 0
											? "No problems found."
											: `${report.length} ${report.length === 1 ? "problem" : "problems"}`}
									</span>
									<IconButton icon={IconX} label="Close report" onClick={() => setReport(null)} />
								</div>
								{report.length > 0 && (
									<ul class="flex flex-col gap-2 text-muted">
										{report.map(({ level, message }) => (
											<li class="flex gap-2">
												<span
													class={cx(
														"shrink-0 font-semibold",
														level === "error" ? "text-danger" : "text-amber-400",
													)}
												>
													{level === "error" ? "Error" : "Warning"}
												</span>
												{message}
											</li>
										))}
									</ul>
								)}
							</div>
						)
					)
				}
			/>

			<Panel name="Inspector" icon={IconAdjustments} active={tab === "inspector"} locked={running}>
				{selected != null ? (
					<Inspector
						ecs={ecs}
						assets={p.assets}
						id={selected}
						refresh={refresh}
						makePrefab={makePrefab}
						canMakePrefab={freeSlot() >= 0}
					/>
				) : (
					<div class="grid h-full place-items-center gap-3 text-center text-muted">
						<div class="flex flex-col items-center gap-3">
							<IconAdjustments size={32} stroke={1.5} />
							<p>Select an entity in the Hierarchy to edit it.</p>
						</div>
					</div>
				)}
			</Panel>

			{assetsOpen && (
				<div class="fixed inset-0 z-10 bg-black/60 max-md:hidden" onClick={() => setAssetsOpen(false)} />
			)}
			<Assets
				assets={p.assets}
				prefabs={p.prefabs}
				onEdit={editAsset}
				active={tab === "assets"}
				open={assetsOpen}
				locked={running}
				onClose={() => setAssetsOpen(false)}
			/>

			<nav
				class="col-start-1 row-start-2 grid grid-cols-4 gap-1 rounded-xl bg-panel p-1.5 ring-1 ring-line md:hidden"
				role="tablist"
			>
				{TABS.map(([name, label, TabIcon]) => (
					<button
						type="button"
						class={cx(
							"flex flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold",
							tab === name ? "bg-control text-accent" : "text-muted",
						)}
						role="tab"
						aria-selected={tab === name}
						onClick={() => setTab(name)}
					>
						<TabIcon size={22} aria-hidden="true" />
						{label}
					</button>
				))}
			</nav>
		</div>
	);
}
