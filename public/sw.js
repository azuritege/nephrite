// Nephrite's service worker: it lets the editor open and work without a network.
//
// The build (see `serviceWorker` in vite.config.js) fills in VERSION and the
// PRECACHE list, so every deploy gets its own cache and the old one is deleted.
// Projects are kept in the browser's localStorage, not here, so updating the
// app never touches them.

const VERSION = "dev";
const PRECACHE = /*precache*/ [];

const CACHE = `nephrite-${VERSION}`;

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			// "reload" skips the browser's HTTP cache, so the copies are the new ones.
			.then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((names) => Promise.all(names.filter((name) => name.startsWith("nephrite-") && name !== CACHE).map((name) => caches.delete(name))))
			.then(() => self.clients.claim()),
	);
});

/** Keep a copy of a response if it is worth keeping, and hand it back. */
async function remember(request, response) {
	// Opaque responses (such as the font stylesheet, loaded without CORS) can't be inspected but can be cached.
	if (response.ok || response.type === "opaque") {
		const cache = await caches.open(CACHE);
		await cache.put(request, response.clone());
	}
	return response;
}

/** Built files have a hash in their name, so a cached copy is never out of date. */
const cacheFirst = async (request) => (await caches.match(request)) ?? remember(request, await fetch(request));

/** The page and other files with fixed names: the network when it works, so updates arrive, else the copy. */
const networkFirst = async (request) => {
	try {
		return await remember(request, await fetch(request));
	} catch (error) {
		const cached = await caches.match(request, { ignoreSearch: true });
		if (cached) return cached;
		throw error;
	}
};

/** Third-party files (the Inter font): the copy straight away, refreshed in the background. */
const staleWhileRevalidate = async (request) => {
	const cached = await caches.match(request);
	const refresh = fetch(request).then((response) => remember(request, response));
	if (cached) {
		refresh.catch(() => {});
		return cached;
	}
	return refresh;
};

self.addEventListener("fetch", (event) => {
	const { request } = event;
	if (request.method !== "GET") return;
	const url = new URL(request.url);

	if (url.origin !== self.location.origin) {
		event.respondWith(staleWhileRevalidate(request));
	} else if (request.mode === "navigate") {
		// Any page address in the app's scope opens the app.
		event.respondWith(
			networkFirst(request).catch(() => caches.match(new URL("./", self.registration.scope).href)),
		);
	} else if (url.pathname.includes("/assets/")) {
		event.respondWith(cacheFirst(request));
	} else {
		event.respondWith(networkFirst(request));
	}
});
