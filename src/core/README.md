# The core

The game engine and project format. Nothing here touches the editor's UI, and
everything but `graphics.js`, `audio.js` and `input.js` runs in Node, which is
how the tests run it.

```
core/
  assets.js          images and maps (the 256 asset slots)
  project.js         scenes, prefabs, saving (localStorage, .neph), loading
  migrate.js         old file formats -> current (v1 -> v2 -> v3)
  play.js            the running game: steps, pause, restart, scene changes
  play-scene.js      builds a playable copy of an editor scene
  transitions.js     scene transition effects
  graphics.js        WebGL renderer, palette    (browser only)
  audio.js input.js  sound and keys             (browser only)
  font.js zip.js labels.js
  ecs/
    index.js         World: entities + components over bitECS
    components.js    ** every component and its default fields, in sections **
    slots.js         components you can add several times ("Sound 2")
    signals.js       which component sends which signal
    behaviors/       what components do each step (see below)
    systems.js       what components draw
    check.js         the editor's "Check" button, one rule per function
    hierarchy.js scene.js parse.js
```

## Adding or changing a component

1. **Define it** in `ecs/components.js`, in the section it belongs to (or add a section; the editor's menu follows). Give every field a sensible default
   so it works the moment it is added (`[Float32Array, 1.5]`).
2. **Make it do something**: a function in `ecs/behaviors/` (movement,
   interactions, stats, logic, camera), listed in `BEHAVIORS` in
   `behaviors/index.js` at the point in the step where it belongs. Or, for
   drawing, a system in `ecs/systems.js`.
3. If it can send signals, add them to `ecs/signals.js`; its
   `<signal>_target` fields appear by themselves.
4. Add a rule to `ecs/check.js` if there is an easy mistake to warn about.
5. Document it in `CLAUDE.md`.
6. If an existing field is removed or renamed, bump `FORMAT_VERSION` in
   `project.js` and add a `migrateVn` in `migrate.js`.

A behavior is `(kit) => void`; the `kit` (see `behaviors/kit.js`) has the world,
component arrays, `state(id)`, `box(id)`, `tagged(tag)`, `signal(...)`,
`kill(id)`, and `physics`. Read a neighbouring behavior to see the pattern.

## Tests

`npm test` plays ten scripted games and checks saving, loading, migration,
the problem checker and transitions against `tests/golden.json`. If you change
behavior on purpose, re-record it and look at the diff:

```
node tests/record.mjs src/core
```
