import {
	Not,
	addComponent,
	addEntity,
	createWorld,
	entityExists,
	getAllEntities,
	hasComponent,
	query,
	removeComponent,
	removeEntity,
} from "bitecs";

/**
 * Entities and their components, stored as typed arrays indexed by entity id.
 * A thin layer over bitECS that registers components by name. Entity ids run
 * from 1 to `capacity`; bitECS reserves 0.
 */
export class World {
	/**
	 * Create an empty world holding up to `capacity` entities.
	 * @param {number} [capacity=32768]
	 */
	constructor(capacity = 32768) {
		this.capacity = capacity;

		/** Global singleton values (e.g. a graphics context, a clock) shared by systems. */
		this.resources = {};

		this._world = createWorld();
		this._components = new Map();
		this._defaults = new Map();
		this._systems = new Map();
		this._alive = 0;
	}

	_component(name) {
		const comp = this._components.get(name);
		if (!comp) throw new Error(`no component named '${name}'`);
		return comp;
	}

	_checkAlive(id) {
		if (!entityExists(this._world, id)) throw new RangeError(`no entity with id ${id}`);
	}

	_checkFields(name, values) {
		const comp = this._component(name);
		for (const f of Object.keys(values)) {
			if (!(f in comp)) throw new Error(`component '${name}' has no field '${f}'`);
		}
	}

	/**
	 * Define a component from `field: ArrayConstructor` pairs, where the
	 * constructor is a typed array or `Array` (for text), and return its arrays.
	 * A field may also be `field: [ArrayConstructor, default]`.
	 * The default is used whenever the component is added without a value for
	 * that field (otherwise it is zero). A component with no fields is a tag.
	 * @param {string} name
	 * @param {Record<string, Function | [Function, number | string]>} [fields]
	 * @returns {Record<string, ArrayLike<number | string>>}
	 */
	registerComponent(name, fields = {}) {
		if (this._components.has(name)) throw new Error(`component '${name}' is already registered`);
		const comp = {};
		const defaults = {};
		for (const [f, spec] of Object.entries(fields)) {
			const [Type, value] = Array.isArray(spec) ? spec : [spec, 0];
			comp[f] = new Type(this.capacity + 1).fill(value);
			defaults[f] = value;
		}
		this._components.set(name, comp);
		this._defaults.set(name, defaults);
		return comp;
	}

	/**
	 * Allocate an entity and return its id. Throws a RangeError if full.
	 *
	 * Components can be attached in the same call, as `{ name: { field: value } }`
	 * (or `{ name: null }` for defaults and tags). If any of them is invalid,
	 * no entity is created.
	 * @param {Record<string, Record<string, number | string> | null>} [components]
	 * @returns {number}
	 */
	spawn(components = {}) {
		for (const [name, values] of Object.entries(components)) {
			this._checkFields(name, values ?? {});
		}
		if (this._alive >= this.capacity) throw new RangeError("world is at capacity");
		const id = addEntity(this._world);
		this._alive++;
		for (const [name, values] of Object.entries(components)) {
			this.addComponent(id, name, values ?? {});
		}
		return id;
	}

	/**
	 * Destroy an entity and its components. Throws a RangeError if not alive.
	 * @param {number} id
	 */
	despawn(id) {
		this._checkAlive(id);
		removeEntity(this._world, id);
		this._alive--;
	}

	/** Destroy all entities and reset all component data; keep registrations. */
	clear() {
		for (const id of [...getAllEntities(this._world)]) removeEntity(this._world, id);
		this._alive = 0;
		for (const [name, comp] of this._components) {
			const defaults = this._defaults.get(name);
			for (const f of Object.keys(comp)) comp[f].fill(defaults[f]);
		}
	}

	/**
	 * Return whether an entity with this id is alive.
	 * @param {number} id
	 * @returns {boolean}
	 */
	isAlive(id) {
		return entityExists(this._world, id);
	}

	/**
	 * Return the names of all registered components, in registration order.
	 * @returns {string[]}
	 */
	componentNames() {
		return [...this._components.keys()];
	}

	/**
	 * Attach a component to an entity, setting the given field values.
	 *
	 * Fields not given are reset to their defaults, so data from a previous
	 * owner of a recycled id never leaks through.
	 * @param {number} id
	 * @param {string} name
	 * @param {Record<string, number | string>} [values]
	 */
	addComponent(id, name, values = {}) {
		this._checkAlive(id);
		this._checkFields(name, values);
		const comp = this._component(name);
		for (const [f, value] of Object.entries(this._defaults.get(name))) {
			comp[f][id] = f in values ? values[f] : value;
		}
		addComponent(this._world, id, comp);
	}

	/**
	 * Detach a component from an entity. Throws a RangeError if not alive.
	 * @param {number} id
	 * @param {string} name
	 */
	removeComponent(id, name) {
		this._checkAlive(id);
		removeComponent(this._world, id, this._component(name));
	}

	/**
	 * Return whether the entity is alive and has the named component.
	 * @param {number} id
	 * @param {string} name
	 * @returns {boolean}
	 */
	hasComponent(id, name) {
		const comp = this._component(name);
		return entityExists(this._world, id) && hasComponent(this._world, id, comp);
	}

	/**
	 * Return the entity's component as a `{ field: value }` object.
	 * @param {number} id
	 * @param {string} name
	 * @returns {Record<string, number | string>}
	 */
	getComponent(id, name) {
		this._checkAlive(id);
		if (!this.hasComponent(id, name)) throw new Error(`entity ${id} has no component '${name}'`);
		const comp = this._component(name);
		return Object.fromEntries(Object.keys(comp).map((f) => [f, comp[f][id]]));
	}

	/**
	 * Return ids of living entities that have all the named components.
	 * Entities that have any component listed in `without` are excluded.
	 * @param {string[]} names
	 * @param {string[]} [without]
	 * @returns {ArrayLike<number>}
	 */
	query(names, without = []) {
		if (names.length === 0 && without.length === 0) return getAllEntities(this._world);
		const terms = [
			...names.map((n) => this._component(n)),
			...without.map((n) => Not(this._component(n))),
		];
		return query(this._world, terms);
	}

	/**
	 * Turn `fn(ids, ...args)` into a system run over `query(names, without)`.
	 *
	 * Calling the returned function runs a fresh query and passes the matching
	 * ids as the first argument, followed by any other arguments. The system is
	 * also registered, in definition order, under `group` so `run(group, ...)`
	 * can run it with the rest.
	 * @param {string[]} names
	 * @param {(ids: ArrayLike<number>, ...args: any[]) => void} fn
	 * @param {{ without?: string[], group?: string }} [options]
	 * @returns {(...args: any[]) => void}
	 */
	system(names, fn, { without = [], group = "update" } = {}) {
		const run = (...args) => fn(this.query(names, without), ...args);
		if (!this._systems.has(group)) this._systems.set(group, []);
		this._systems.get(group).push(run);
		return run;
	}

	/**
	 * Run every system registered under `group`, in definition order. Extra
	 * arguments are passed to each system after its ids.
	 * @param {string} [group="update"]
	 * @param {...any} args
	 */
	run(group = "update", ...args) {
		for (const system of this._systems.get(group) ?? []) system(...args);
	}
}
