import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import preact from '@preact/preset-vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

/** Every file under `dir`, as paths relative to it with forward slashes. */
function listFiles(dir, base = dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name)
		return statSync(path).isDirectory() ? listFiles(path, base) : [relative(base, path).split(sep).join('/')]
	})
}

/**
 * After a build, fill in `sw.js` with the list of built files to keep for
 * offline use, and a version made from their contents, so each deploy gets a
 * fresh cache. (In development the service worker isn't registered.)
 */
function serviceWorker() {
	let outDir = 'dist'
	return {
		name: 'nephrite-service-worker',
		apply: 'build',
		configResolved(config) {
			outDir = config.build.outDir
		},
		closeBundle() {
			const files = listFiles(outDir).filter((file) => file !== 'sw.js' && !file.endsWith('.map')).sort()
			const hash = createHash('sha256')
			for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)))
			const path = join(outDir, 'sw.js')
			const source = readFileSync(path, 'utf8')
			const filled = source
				.replace('/*precache*/ []', JSON.stringify(['./', ...files], null, '\t'))
				.replace('const VERSION = "dev"', `const VERSION = "${hash.digest('hex').slice(0, 12)}"`)
			if (filled === source) throw new Error('sw.js has nothing to fill in')
			writeFileSync(path, filled)
		},
	}
}

export default defineConfig({
	base: './',
	plugins: [preact(), tailwindcss(), serviceWorker()],
})
