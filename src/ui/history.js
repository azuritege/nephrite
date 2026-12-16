import { useEffect, useRef, useState } from "preact/hooks";
import { cloneAsset, sameAsset } from "../core/assets.js";

const MAX_HISTORY = 100;

/**
 * Undo and redo for edits to assets. One entry is one stroke or one action,
 * and an entry can be for any slot. The history is cleared when `assets` is a
 * different array, such as after loading a project.
 * @param {(import("../core/assets.js").Asset | null)[]} assets
 * @param {(slot: number) => void} restored Called after undo or redo changes a slot.
 */
export function useHistory(assets, restored) {
	const stacks = useRef({ undo: [], redo: [] });
	const [, setTick] = useState(0);
	const changed = () => setTick((n) => n + 1);

	useEffect(() => {
		stacks.current = { undo: [], redo: [] };
		changed();
	}, [assets]);

	const record = (slot, before, after) => {
		if (sameAsset(before, after)) return;
		const { undo } = stacks.current;
		undo.push({ slot, before, after: cloneAsset(after) });
		if (undo.length > MAX_HISTORY) undo.shift();
		stacks.current.redo = [];
		changed();
	};

	const move = (from, to, key) => {
		const entry = stacks.current[from].pop();
		if (!entry) return;
		stacks.current[to].push(entry);
		assets[entry.slot] = cloneAsset(entry[key]);
		restored(entry.slot);
	};

	return {
		record,

		/**
		 * Run a change to one slot and record it as a single step.
		 * @param {number} slot
		 * @param {() => void} change
		 */
		atomic(slot, change) {
			const before = cloneAsset(assets[slot]);
			change();
			record(slot, before, assets[slot]);
		},

		undo: () => move("undo", "redo", "before"),
		redo: () => move("redo", "undo", "after"),
		canUndo: stacks.current.undo.length > 0,
		canRedo: stacks.current.redo.length > 0,
	};
}
