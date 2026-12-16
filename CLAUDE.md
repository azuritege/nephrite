# CLAUDE.md

## What is Nephrite?

Nephrite is a Scratch-like editor for making simple games. Scenes are made with a Hierarchy. Logic is built in a tree, like the scene hierarchy, and games use an Entity Component System (ECS) architecture. The target feel is Game Boy Advance / Super Nintendo era games.

### Components

A component does something useful the moment it is added: fields start at a sensible value (for example Health at 3/3, Platformer speed 1.5, Particles a burst of 8). Fields without a stated default start at 0 or empty. Defaults are in `src/core/ecs/components.js`.

**The player:** an empty `tag` field on Chase, Hazard, Collectible, Checkpoint, Goal, Trigger or Camera (`target_tag`) means "the player": any object with **Platformer** or **Top-down**. A **Tag** is only needed to single out something else.

**Sound**, **Particles**, **Music**, **Timer**, **Spawner**, **Trigger** and **Text** can be added up to 4 times to one object. The extra ones are named `Sound 2`, `Sound 3` and so on, and each works on its own with its own fields.

#### Core

- **Transform:** A position in pixels (`x`, `y`) and scale (`scale_x`, `scale_y`, default 1). A negative scale flips the sprite.
- **Z:** Draw order for a **Sprite** or **TileMap** (`z`). Higher is drawn in front, lower behind, and an object without one is at 0.
- **Tag:** A name (`name`) that other components match against, such as `player` or `enemy`.
- **Parent:** Nests an object under another object, by ID (`id`). Children are positioned relative to their parent, and are removed with it.

#### Installing and working offline

Nephrite is a progressive web app. `public/manifest.json` lets a browser install it (the icons are in `public/icons/`; every app icon is the logo filling the whole square, rendered from `design/icon-square.svg` by `sh design/make-icons.sh`; only the browser tab icon, `public/favicon.svg`, keeps its rounded corners), and `public/sw.js` is a service worker that keeps the built app so it opens with no network. The build (`serviceWorker` in `vite.config.js`) fills in the list of files to keep and a version made from their contents, so each deploy replaces the last one's cache. The page and other fixed-name files are fetched from the network first, so an update arrives on the next load with a network, and the Inter font is kept after its first load. It is only registered in a built app, not in `npm run dev`. Projects are in `localStorage` and `.neph` files, which the service worker never touches.

The loading screen is plain HTML and CSS in `index.html` (`#splash`), so it appears before any script or stylesheet arrives, and from the offline cache. `src/main.jsx` fades it out once the editor has had a frame and the font has loaded (it waits at most 1.2 s for the font). If the app hasn't appeared after 8 s it adds a "taking a while" message with a reload link.

## Graphics

- **Sprite:** An image from an asset ID, 0-255 (`id`).
- **Animator:** Works with the **Sprite** component to make it animated (`frames`, `speed`).
- **TileMap:** A level, drawn from a map asset (`id`).
- **Parallax:** A background layer that scrolls relative to the **Camera** (`factor_x`, `factor_y`), can drift on its own (`speed_x`, `speed_y`), and can repeat forever (`repeat_x`, `repeat_y`).
- **Text:** Draws text, or a bound component value such as a score (`text`, `bind`).

#### Camera and Effects

- **Camera:** Follows the player, or the object with a specified tag (`target_tag`), with optional bounds and smoothing (`bounds`, `smoothing`).
- **Shake:** Shakes the screen when something happens to its own object, such as it dying or being hurt (`on`, `strength`, `duration`, `decay`). It needs no Camera or tags.
- **Particles:** Short bursts of small sprites or squares, such as for pickups or hits. It works with its defaults: add it, and it bursts when something happens to its object (set `on` to pick which, such as `died`), or over and over with an `interval`. Many fields shape a burst (`colors`, `images`, `count`, `lifetime`, `speed`, `angle`, `spread`, `gravity`, `bursts`, `shrink`, `fade`, ...).

#### Audio

- **Sound:** An audio source, 2D or global, that plays a short sound from an asset ID (`id`) with a pitch and volume variation (`pitch_variation`, `volume_variation`).
- **Music:** An audio source, 2D or global, that plays a long sound from an asset ID (`id`) with loop (`loop`).

#### Stats

- **Value:** A plain number (`value`) that a **Collectible** can add to, such as a coin count or score.
- **Health:** A number that a **Hazard** subtracts from (`value`, `max`, `respawn`, `respawn_delay`). When it reaches 0 the object is destroyed, or with `respawn` on the scene restarts, at the last **Checkpoint** if there is one.
- **XP:** An experience number (`value`, `next_level`) that levels up when it reaches the threshold (`level`).

#### Movement

- **Platformer:** A behavior with a customizable speed and jump force, in pixels per frame (`speed`, `jump`).
- **Top-down:** A behavior with a customizable speed per frame (`speed`).
- **Patrol:** Walks back and forth over a distance, in pixels per frame (`speed`, `distance`).
- **Chase:** Moves toward any object with a specified tag (`tag`) when within range (`speed`, `range`).
- **Projectile:** Moves in a direction and despawns after a lifetime (`direction`, `speed`, `lifetime`).
- **MovingPlatform:** A platform that blocks like a solid image, moves between two points, and carries objects standing on it (`speed`, `offset`).

#### Interaction

- **Collectible:** A behavior that makes any object collectible, and adds a number to any object with a specified tag (`tag`)'s value component (`value`).
- **Hazard:** A behavior that takes away from another object with a specified tag (`tag`)'s Health component if existent.
- **Key:** A behavior that makes any object collectible as a key, opening any **Door** with a matching tag (`tag`).
- **Door:** A behavior that blocks like a solid image until an object with a matching **Key** touches it (`tag`, `consume`).
- **Checkpoint:** An optional behavior that makes the object that touches it (the player, or the one with `tag`) start from its position when the scene restarts after it dies.
- **Goal:** A behavior that travels to another scene (`scene`, 0-63) when any object with a specified tag (`tag`) enters it.
- **Trigger:** An invisible zone that fires an event when any object with a specified tag (`tag`) enters or exits it (`event`).

#### Logic

- **Timer:** Fires an event, or destroys the object, after a delay (`seconds`, `loop`).
- **Spawner:** Instantiates a prefab on an interval (`prefab`, `interval`).

### How components behave

Behaviors run when you press **Run**, on a copy of the scene, in fixed steps of 1/60 s. Code is in `src/core/ecs/behaviors/` (logic) and `systems.js` (drawing). See `src/core/README.md`.

- **Units:** movement is in pixels per step. Durations (`seconds`, `lifetime`, `interval`) are in seconds. A sprite or zone is 16x16 px times its scale.
- **Tags:** a `tag` field on a behavior matches objects whose **Tag** has that `name`, or the player if it is empty.
- **Controls:** arrows or WASD are the direction pad, Space or Z is A, X is B, C is X, V is Y, Enter is Start and Right Shift or Backspace is Select. Jump is A or Up. On touch screens, on-screen buttons for all ten appear in the Viewport while the game runs. Start pauses and resumes, and Select restarts the scene.
- **Particles:** with an `interval` above 0 it bursts every `interval` seconds, starting at once, without any signal. A burst makes `count` particles at the object's center, and then `bursts` sets in total, `burst_interval` seconds apart (0 or 1 makes one set). Each particle starts `radius` px from the center and moves at `speed` px per step (varied by up to `speed_variation`, 0-1), in a direction within `spread` degrees (0 or 360 is a full circle) around `angle` (0 is right, 90 is down). With `even` on, the directions are spaced evenly across that arc instead of random, which gives a ring. `gravity` adds to the downward speed each step. A particle lives `lifetime` seconds, varied by up to `lifetime_variation` (0-1). It is a square of `size` px (2 if 0), or, if `images` lists asset IDs, a sprite scaled by `scale` (1 if 0) that cycles through them. `colors` are palette indices, one per particle in turn, or a gradient over each particle's life if `gradient` is on. `shrink` (0-1) is how much of its size a particle loses by the end of its life. `fade` (0-1) is the last part of its life in which it fades out smoothly. At most 1024 particles exist at once.
- **Shake:** a **Shake** that receives a signal it listens for (`on`, empty for all) moves the view by a random amount up to `strength` px each step, for `duration` seconds. `decay` (0-1) is how much of that strength is lost by the end, so 1 fades out to nothing and 0 stays constant. A new signal restarts that Shake, several Shakes add up, and a shake outlives its object, so a death can shake the screen. It doesn't move the camera itself, and **Text** stays still. Put it on the object the signal comes from: a Shake and a **Health** on the same object shake when it is hurt or dies.
- **Background:** each scene has a background color, a palette index from 0 to 31, set under **Background** in the Hierarchy. The screen is cleared to it before anything is drawn, in the editor and while the game runs, and a new scene uses the darkest gray. Picking index 0 shows the transparent color as the background.
- **Scene transitions:** every scene has two transitions, set under **Transitions** in the Hierarchy: **Leaving this scene** plays when a **Goal** takes the game out of it, and **Entering this scene** plays when the game comes into it, including when **Run** starts. Each has its own effect, time in seconds (0-10) and palette color (1-31), and either can be **None**. The game is frozen while one plays. Effects: **Fade** (blends to the color and back), **Dissolve** (4 px blocks appear and vanish at random), **Wipe horizontal** and **Wipe vertical** (a line sweeps across, left to right or top to bottom, like a printer, and the same sweep uncovers the next scene), and **Circle** (the view shrinks to nothing as a circle, exact to the pixel, on the way out and grows back on the way in). Restarting the scene, after dying at a **Checkpoint** or with **Select**, plays the scene's own leaving and then entering transitions.
- **Signals:** when something happens to an object (it is collected, hurts something, dies, ...), the component on it sends a signal. Each signal has a `<signal>_target` field: **Tag** names separated by commas, or empty for the object itself. The word `self` in the list means the object itself, so `self,cam` reaches both it and the object tagged `cam`. A **Sound**, **Particles** or **Shake** on the receiving object reacts if its `on` field lists the signal (comma-separated), or is empty to react to every signal. With no target set, that object is the receiver, so a Shake, Particles or Sound next to a Health needs no wiring at all. A target is looked for among the object's own children first, then the whole scene, and every object with the tag gets the signal.
  - **Platformer:** `jumped`, `landed`. **Health:** `hurt`, `died`. **XP:** `level_up`. **Hazard:** `hit`. **Projectile:** `hit`, `expired`. **Spawner:** `spawned`. **Collectible:** `collected`. **Checkpoint:** `activated`. **Goal:** `reached`. **Trigger:** `entered`, `exited`. **Door:** `opened`. **Key:** `taken`. **Timer:** `fired`.
- **Z:** sprites and tile maps are drawn back to front by `z`. At the same `z`, **Parallax** sprites come first, then tile maps, then other sprites, each in the order the objects were made. Particles and **Text** are always in front. A child's `z` is its own, not added to its parent's.
- **Platformer:** gravity pulls the object down. It stands on solid objects, and falls out of the world past y = 600.
- **Top-down:** moves in four directions and is blocked by solid objects.
- **Patrol:** walks right by `distance` px from where it started and back. It also turns around at solid objects.
- **Chase:** moves toward the nearest object with the tag, within `range` px.
- **Projectile:** moves along `direction` in degrees (0 is right, 90 is down). It is removed after `lifetime`, or when it hits a solid object.
- **Spawner:** every `interval` seconds, creates a copy of prefab number `prefab` at its own position. Make a prefab with **Make Prefab** on a selected object.
- **Animator:** cycles **Sprite**'s `id` through `frames` (comma-separated asset IDs) at `speed` frames per second.
- **Collectible:** when an object with the tag touches it, adds `value` to that object's **Value** (or its **XP** if it has no **Value**), and is removed.
- **XP:** when `value` reaches `next_level`, `level` goes up and `value` is reduced by `next_level`.
- **Hazard:** takes 1 from the **Health** of an object with the tag that touches it, then that object is safe for half a second.
- **Health:** at 0 the object is destroyed, unless `respawn` is on or it has reached a **Checkpoint**. Then the scene restarts, with it at that checkpoint if it reached one, after `respawn_delay` seconds (0 restarts at once). The `died` signal is sent first.
- **Checkpoint:** touching it with the player (or an object with the tag) remembers its position for that object, until the game moves to another scene.
- **Key and Door:** a **Key** is picked up by any object with **Platformer** or **Top-down**. A **Door** blocks like a solid image until such an object holding a **Key** with the same `tag` touches it. It then opens (is removed), and `consume` removes the key too.
- **Solid images:** an image marked **Solid** in the image editor blocks movement wherever it is used. Any **Sprite** that shows it blocks, and so does every cell of a **TileMap** that holds it. **Door** and **MovingPlatform** also block.
- **MovingPlatform:** moves sideways between where it started and `offset` px away, carrying objects standing on it.
- **Trigger:** logs an event named `event` when an object with the tag enters or leaves its area.
- **Goal:** when an object with the tag touches it, the game continues in scene number `scene` (0 is the first). A scene that doesn't exist is ignored.
- **Timer:** with `loop` on, fires an event every `seconds`. With `loop` off, it removes its object after `seconds`.
- **TileMap:** `id` picks a map asset. Each cell of the map holds the slot of an image, or is blank. Cells are 16x16 px, starting at the object's position. Prefabs placed on the map are spawned when the scene starts, each at its cell, relative to the TileMap.
- **Camera:** follows the object with `target_tag`, or the player. `bounds` is `x,y,width,height` and `smoothing` is 0 (snap) to 1 (barely move).
- **Parallax:** with a **Sprite** or **TileMap**, scrolls with the camera by the `factor`s: 1 moves like the world, 0 stays fixed on screen. `speed_x` and `speed_y` also move the layer by that many pixels per step, right and down when positive, for clouds and the like. It keeps drifting while the game runs. With `repeat_x` or `repeat_y` on, the layer repeats along that axis without end, so it never runs out: a **Sprite** repeats every 16 px times its scale, and a **TileMap** every width (or height) of its map, so a one-screen map makes a seamless background. The object's own position is where the first copy sits. Without repeat, a layer doesn't repeat, so make it wide enough for how far it goes.
- **Text:** drawn on screen, not in the world, at its **Transform** position, with the `scale_x` as its size. `{}` in `text` is replaced by the bound value, or the value follows the text if there is no `{}`. `bind` is `tag.Component.field`, such as `player.Value.value`, or `Component.field`, such as `Health.value`, for the first object that has the component.
- **Music and Sound:** there are no sound assets yet, so a **Sound**'s `id` picks the pitch of a short blip and a **Music** `id` picks the key of a short looping melody. Music starts when the scene starts.

### Project limits

Limits are sized to fit the fields that refer to them, so every reference is a single byte.

- **256 assets** (images, maps and sounds together): the range of **Sprite**'s and **TileMap**'s `id`, 0-255.
- **64 scenes:** the range **Goal** can travel to.
- **32 prefabs:** the range **Spawner**'s `prefab` can pick from.

## Saving

- **Autosave:** the project is saved to the browser's `localStorage` (key `nephrite.project`) half a second after each change, and loaded when the page opens. It isn't saved while the game is running.
- **.neph files:** **Save Project** and **Load Project** at the bottom of the Hierarchy write and read a `.neph` file. It is a zip archive (served as `application/octet-stream`) containing one file, `game.json`, with the format `version`, the `active` scene, every scene's entities with their components and names, and its background color and transitions, the prefabs, and the assets (an image is 256 base-32 digits, the same as a text sprite, plus its Solid flag, and a map is its size and cells). Loading a file replaces the current project. **New Project**, next to them, replaces it with an empty one (a single empty scene and no assets), after asking to confirm. The format `version` is 3; older files are converted on load (`src/core/migrate.js`). Code is in `src/core/project.js` and `zip.js`.

## Graphics

- **Screen:** 320x240 px, scaled up to the window in whole-number steps. That is 20 by 15 tiles at 16x16 px per tile.
- **Palette:** ENDESGA32, 32 colors, indexed. Sprites store a palette index per pixel, not a color. The reddest red, `ff0044`, is moved to index 0; the other 31 colors keep their order. The blue-tinted grays are replaced with neutral grays of the same lightness, and the darkest (index 26) is `121212`, matching the UI's viewport background.
- **Transparency:** Index 0 (`ff0044`) is the transparent color, so sprites have 31 usable colors (1-31). It only shows as the screen's clear color if you pick it, which makes accidental transparency easy to spot.
- **Sprites:** Every sprite is 16x16 px.
- **Text sprites:** Sprites can be written as text, one base-32 digit per pixel (`0-9`, `A-V`) for the palette index, with `0` transparent.

## How assets are made

Images, maps and sounds are created with in-app editors.

- **Assets panel:** images and maps are made in the **Assets** panel. A new project has no assets, and an empty slot offers **New Image** and **New Map**. It is a popup on wide screens (the **Assets** button in the Viewport header) and a tab on narrow ones. It shows all 256 slots, each holding one image, one map, or nothing. There is undo and redo, and copy, paste, clear and delete.
- **Asset picker:** fields that refer to an asset (**Sprite** `id`, **TileMap** `id`, **Animator** `frames` and **Particles** `images`) are picked from a grid of thumbnails in the inspector, which lists only the right kind of asset: images, or maps. Fields that take several assets show them as thumbnails to click to remove, with Add and Clear.
- **Images:** Drawn on the 32-color palette described above, with a pencil, eraser, fill, pick, rectangle and circle tool (shapes can be outlined or filled). An image can be marked **Solid**.
- **Maps:** Made with **New Map**, 1-64 cells wide and tall (20x15 by default, one screen). The map editor paints cells with images from the other slots, using the same tools plus pan and a zoom. It can also place prefabs on cells, and remove them. A **TileMap** draws a map.
- **Sounds:** The sound editor is similar to a chiptune tracker (e.g. Furnace, DefleMask). Music is made by placing notes at different positions.
