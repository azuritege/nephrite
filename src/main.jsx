import { render } from "preact";
import { App } from "./app.jsx";

import "./style.css";

render(<App />, document.getElementById("app"));

// Take down the loading screen (in index.html) once the editor has had a frame
// to appear, and the font has loaded, but don't wait on a slow font for long.
const MAX_FONT_WAIT = 1200;
requestAnimationFrame(() =>
	requestAnimationFrame(() => {
		const font = Promise.race([document.fonts?.ready, new Promise((done) => setTimeout(done, MAX_FONT_WAIT))]);
		font.then(() => {
			const splash = document.getElementById("splash");
			if (!splash) return;
			splash.classList.add("done");
			splash.addEventListener("transitionend", () => splash.remove(), { once: true });
			// A browser that skips the transition (reduced motion) still removes it.
			setTimeout(() => splash.remove(), 600);
		});
	}),
);

document.addEventListener("gesturestart", (e) => e.preventDefault());
window.addEventListener(
	"wheel",
	(e) => {
		if (e.ctrlKey) e.preventDefault();
	},
	{ passive: false },
);

// Work offline once the app has loaded. Only in a built app: in development a
// service worker would serve stale files.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
	window.addEventListener("load", () => {
		navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error) => {
			console.warn("Offline support is unavailable:", error);
		});
	});
}
