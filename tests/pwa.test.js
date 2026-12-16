// The files that make the app installable and usable offline.
import { ok, strictEqual } from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const manifest = JSON.parse(readFileSync(file("public/manifest.json"), "utf8"));

describe("manifest.json", () => {
	it("has what an installable app needs", () => {
		for (const key of ["name", "short_name", "start_url", "display", "background_color", "theme_color"]) ok(manifest[key], key);
		strictEqual(manifest.display, "standalone");
		// Relative, so the app works from any folder, like GitHub Pages.
		ok(manifest.start_url.startsWith("."), "start_url is relative");
		ok(manifest.scope.startsWith("."), "scope is relative");
	});

	it("has icons that exist, at the sizes it says", () => {
		const sizes = manifest.icons.filter((i) => i.type === "image/png").map((i) => i.sizes);
		ok(sizes.includes("192x192") && sizes.includes("512x512"));
		ok(manifest.icons.some((i) => i.purpose === "maskable"));
		for (const icon of manifest.icons) {
			ok(existsSync(file(`public/${icon.src}`)), icon.src);
			if (icon.type !== "image/png") continue;
			const png = readFileSync(file(`public/${icon.src}`));
			const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
			strictEqual(`${width}x${height}`, icon.sizes, icon.src);
		}
	});
});

describe("index.html and sw.js", () => {
	it("links the manifest, and registers the worker in built apps only", () => {
		ok(readFileSync(file("index.html"), "utf8").includes('rel="manifest" href="./manifest.json"'));
		const main = readFileSync(file("src/main.jsx"), "utf8");
		ok(main.includes("import.meta.env.PROD") && main.includes("serviceWorker.register"));
	});

	it("has an iOS Home Screen icon: 180x180 and opaque", () => {
		ok(readFileSync(file("index.html"), "utf8").includes('rel="apple-touch-icon" href="./icons/apple-touch-icon.png"'));
		const png = readFileSync(file("public/icons/apple-touch-icon.png"));
		strictEqual(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, "180x180");
		// PNG color type 2 is RGB and 0 is gray; 4 and 6 have an alpha channel, which iOS would paint black.
		ok([0, 2, 3].includes(png[25]), "no transparency");
	});

	it("opts in to the whole screen, and the app keeps its margins from the device's edges", () => {
		const html = readFileSync(file("index.html"), "utf8");
		ok(html.includes("viewport-fit=cover"));
		ok(html.includes('name="apple-mobile-web-app-capable"'));
		// "black-translucent" draws the page under the status bar, where iOS fades its top edge.
		ok(html.includes('name="apple-mobile-web-app-status-bar-style" content="black"'));
		const css = readFileSync(file("src/style.css"), "utf8");
		for (const side of ["top", "right", "bottom", "left"]) ok(css.includes(`env(safe-area-inset-${side})`), side);
		ok(readFileSync(file("src/app.jsx"), "utf8").includes("app-insets"));
		// Extra room under the status bar in an iOS Home Screen app, where iOS fades the page's top edge.
		ok(css.includes("--ios-top-clear") && css.includes("-webkit-touch-callout"));
	});

	it("has a loading screen in the page itself, which the app takes down once it has appeared", () => {
		const html = readFileSync(file("index.html"), "utf8");
		// Before the app's script tag, and styled inline, so it shows with nothing else loaded.
		ok(html.indexOf('id="splash"') > 0 && html.indexOf('id="splash"') < html.indexOf("/src/main.jsx"));
		ok(html.includes("#splash {") && html.includes("prefers-reduced-motion"));
		const main = readFileSync(file("src/main.jsx"), "utf8");
		ok(main.includes('getElementById("splash")') && main.includes("splash.remove()"));
	});

	it("sw.js is valid and has the spots the build fills in", () => {
		const sw = readFileSync(file("public/sw.js"), "utf8");
		ok(sw.includes('const VERSION = "dev"') && sw.includes("/*precache*/ []"));
		new Function(sw); // throws on a syntax error
	});
});
