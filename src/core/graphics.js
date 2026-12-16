export const WIDTH = 320;
export const HEIGHT = 240;
export const PALETTE_SIZE = 32;

export const PALETTE = [
	0xff0044, 0xbe4a2f, 0xd77643, 0xead4aa, 0xe4a672, 0xb86f50, 0x733e39,
	0x3e2731, 0xa22633, 0xe43b44, 0xf77622, 0xfeae34, 0xfee761, 0x63c74d,
	0x3e8948, 0x265c42, 0x193c3e, 0x124e89, 0x0099db, 0x2ce8f5, 0xffffff,
	0xcacaca, 0x9a9a9a, 0x696969, 0x464646, 0x2d2d2d, 0x121212, 0x68386c,
	0xb55088, 0xf6757a, 0xe8b796, 0xc28569,
];

const MAX_QUADS = 2048;
const FLOATS_PER_VERTEX = 6;
const VERTS_PER_QUAD = 4;

const VERTEX_SRC = `#version 300 es
in vec2 a_pos;
in vec2 a_uv;
in float a_index;
in float a_alpha;
uniform vec2 u_size;
out vec2 v_uv;
flat out float v_index;
flat out float v_alpha;
void main() {
  vec2 p = a_pos / u_size * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  v_uv = a_uv;
  v_index = a_index;
  v_alpha = a_alpha;
}`;

const FRAGMENT_SRC = `#version 300 es
precision mediump float;
precision mediump int;
precision mediump usampler2D;
in vec2 v_uv;
flat in float v_index;
flat in float v_alpha;
uniform usampler2D u_tex;
uniform vec3 u_palette[${PALETTE_SIZE}];
out vec4 outColor;
void main() {
  int i = v_index < 0.0 ? int(texture(u_tex, v_uv).r) : int(v_index + 0.5);
  if (i == 0) discard;
  outColor = vec4(u_palette[i & ${PALETTE_SIZE - 1}], v_alpha);
}`;

function compile(gl, type, src) {
	const shader = gl.createShader(type);
	gl.shaderSource(shader, src);
	gl.compileShader(shader);
	if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
		const log = gl.getShaderInfoLog(shader);
		gl.deleteShader(shader);
		throw new Error(`Shader compile failed: ${log}`);
	}
	return shader;
}

export class Graphics {
	/**
	 * @param {HTMLCanvasElement} [canvas] Existing canvas, or one is created.
	 */
	constructor(canvas = document.createElement("canvas")) {
		this.canvas = canvas;
		canvas.width = WIDTH;
		canvas.height = HEIGHT;
		canvas.style.imageRendering = "pixelated";

		const gl = canvas.getContext("webgl2", {
			antialias: false,
			alpha: false,
		});
		if (!gl) throw new Error("WebGL2 is not supported");
		this.gl = gl;

		this.cameraX = 0;
		this.cameraY = 0;
		this._palette = new Float32Array(PALETTE_SIZE * 3);

		this._initProgram();
		this._initBuffers();

		gl.viewport(0, 0, WIDTH, HEIGHT);

		this._solid = this.createTexture(new Uint8Array([1]), 1, 1);

		this._vertices = new Float32Array(
			MAX_QUADS * VERTS_PER_QUAD * FLOATS_PER_VERTEX,
		);
		this._quadCount = 0;
		this._boundTexture = null;

		this.setPalette(PALETTE);

		this.fit();
	}

	/**
	 * Resize the canvas on the page to the largest whole-number multiple of
	 * 320x240 device pixels that fits the given area. Call it again whenever
	 * the area changes.
	 * @param {number} [width] Available width in CSS pixels. Defaults to the window.
	 * @param {number} [height] Available height in CSS pixels. Defaults to the window.
	 */
	fit(width = window.innerWidth, height = window.innerHeight) {
		const dpr = window.devicePixelRatio || 1;
		const scale = Math.max(
			1,
			Math.floor(
				Math.min((width * dpr) / WIDTH, (height * dpr) / HEIGHT),
			),
		);
		this.canvas.style.width = `${(WIDTH * scale) / dpr}px`;
		this.canvas.style.height = `${(HEIGHT * scale) / dpr}px`;
	}

	_initProgram() {
		const gl = this.gl;
		const program = gl.createProgram();
		const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SRC);
		const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SRC);
		gl.attachShader(program, vs);
		gl.attachShader(program, fs);
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
			throw new Error(
				`Program link failed: ${gl.getProgramInfoLog(program)}`,
			);
		}
		gl.deleteShader(vs);
		gl.deleteShader(fs);
		this.program = program;
		gl.useProgram(program);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
		gl.uniform2f(gl.getUniformLocation(program, "u_size"), WIDTH, HEIGHT);
		gl.uniform1i(gl.getUniformLocation(program, "u_tex"), 0);
		this._paletteLoc = gl.getUniformLocation(program, "u_palette");
	}

	_initBuffers() {
		const gl = this.gl;
		const stride = FLOATS_PER_VERTEX * 4;

		this._vao = gl.createVertexArray();
		gl.bindVertexArray(this._vao);

		this._vbo = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
		gl.bufferData(
			gl.ARRAY_BUFFER,
			MAX_QUADS * VERTS_PER_QUAD * stride,
			gl.DYNAMIC_DRAW,
		);

		const attribs = [
			["a_pos", 2, 0],
			["a_uv", 2, 8],
			["a_index", 1, 16],
			["a_alpha", 1, 20],
		];
		for (const [name, size, offset] of attribs) {
			const loc = gl.getAttribLocation(this.program, name);
			gl.enableVertexAttribArray(loc);
			gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
		}

		const indices = new Uint16Array(MAX_QUADS * 6);
		for (let i = 0; i < MAX_QUADS; i++) {
			const v = i * 4;
			indices.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6);
		}
		this._ibo = gl.createBuffer();
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._ibo);
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
	}

	/**
	 * Set the palette. Up to 32 colors as 0xRRGGBB numbers. Missing entries are
	 * black. The default is the Endesga 32 `PALETTE`. Index 0 is transparent for sprites, but its color is still used by
	 * begin() as the default background.
	 * @param {number[]} colors
	 */
	setPalette(colors) {
		if (colors.length > PALETTE_SIZE) {
			throw new Error(
				`Palette has ${colors.length} colors; the maximum is ${PALETTE_SIZE}`,
			);
		}
		this.flush();
		this._palette.fill(0);
		colors.forEach((c, i) => {
			this._palette[i * 3] = ((c >> 16) & 255) / 255;
			this._palette[i * 3 + 1] = ((c >> 8) & 255) / 255;
			this._palette[i * 3 + 2] = (c & 255) / 255;
		});
		this.gl.uniform3fv(this._paletteLoc, this._palette);
	}

	/**
	 * Upload indexed pixels as a texture: one palette index (0-31) per byte.
	 * Index 0 is transparent.
	 * @param {Uint8Array} indices Row-major, top row first. Length is width*height.
	 * @param {number} width
	 * @param {number} height
	 * @returns {{texture: WebGLTexture, width: number, height: number}}
	 */
	createTexture(indices, width, height) {
		if (indices.length !== width * height) {
			throw new Error(
				`Expected ${width * height} indices, got ${indices.length}`,
			);
		}
		const gl = this.gl;
		const texture = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.R8UI,
			width,
			height,
			0,
			gl.RED_INTEGER,
			gl.UNSIGNED_BYTE,
			indices,
		);
		return { texture, width, height };
	}

	/**
	 * Replace the pixels of a texture made by `createTexture`, keeping its size.
	 * @param {{texture: WebGLTexture, width: number, height: number}} tex
	 * @param {Uint8Array} indices Row-major, top row first. Length is width*height.
	 */
	updateTexture(tex, indices) {
		if (indices.length !== tex.width * tex.height) {
			throw new Error(
				`Expected ${tex.width * tex.height} indices, got ${indices.length}`,
			);
		}
		if (this._boundTexture === tex) this.flush();
		const gl = this.gl;
		gl.bindTexture(gl.TEXTURE_2D, tex.texture);
		gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
		gl.texSubImage2D(
			gl.TEXTURE_2D,
			0,
			0,
			0,
			tex.width,
			tex.height,
			gl.RED_INTEGER,
			gl.UNSIGNED_BYTE,
			indices,
		);
	}

	/**
	 * Create a texture from text, one base-32 digit (0-9, A-V) per pixel, as a palette
	 * index. 0 is transparent. Accepts an array of rows or a multi-line string
	 * (blank lines and surrounding whitespace are ignored).
	 * @param {string[] | string} rows All rows must be the same length.
	 * @returns {{texture: WebGLTexture, width: number, height: number}}
	 */
	createSprite(rows) {
		if (typeof rows === "string") {
			rows = rows
				.split("\n")
				.map((r) => r.trim())
				.filter(Boolean);
		}
		const width = rows[0]?.length ?? 0;
		if (width === 0) throw new Error("Sprite has no pixels");
		const indices = new Uint8Array(width * rows.length);
		rows.forEach((row, y) => {
			if (row.length !== width) {
				throw new Error(
					`Sprite row ${y} has ${row.length} pixels; expected ${width}`,
				);
			}
			if (!/^[0-9a-v]+$/i.test(row)) {
				throw new Error(`Sprite row ${y} has a character outside 0-V`);
			}
			for (let x = 0; x < width; x++)
				indices[y * width + x] = parseInt(row[x], 32);
		});
		return this.createTexture(indices, width, rows.length);
	}

	deleteTexture(tex) {
		if (this._boundTexture === tex) this.flush();
		this.gl.deleteTexture(tex.texture);
	}

	/** Set the camera's top-left position, in pixels. */
	setCamera(x, y) {
		this.cameraX = Math.round(x);
		this.cameraY = Math.round(y);
	}

	/** Start a frame and clear to a palette index. */
	begin(index = 0) {
		const gl = this.gl;
		const i = (index & (PALETTE_SIZE - 1)) * 3;
		gl.clearColor(
			this._palette[i],
			this._palette[i + 1],
			this._palette[i + 2],
			1,
		);
		gl.clear(gl.COLOR_BUFFER_BIT);
	}

	/** Finish the frame by flushing any queued draws. */
	end() {
		this.flush();
	}

	/**
	 * Draw a solid rectangle in world pixels.
	 * @param {number} color Palette index (1-31; 0 is transparent).
	 * @param {number} [alpha=1] How opaque it is, 0 to 1, blended over what is
	 * already drawn.
	 */
	drawRect(x, y, w, h, color = 1, alpha = 1) {
		this._quad(this._solid, x, y, w, h, 0, 0, 1, 1, color, alpha);
	}

	/**
	 * Draw part of an indexed texture. Positions and sizes are in pixels.
	 * @param {{texture: WebGLTexture, width: number, height: number}} tex
	 * @param {number} sx Source x in the texture.
	 * @param {number} sy Source y in the texture.
	 * @param {number} sw Source width.
	 * @param {number} sh Source height.
	 * @param {number} dx Destination x in the world.
	 * @param {number} dy Destination y in the world.
	 * @param {object} [opts]
	 * @param {number} [opts.scaleX=1]
	 * @param {number} [opts.scaleY=1]
	 * @param {boolean} [opts.flipX=false]
	 * @param {boolean} [opts.flipY=false]
	 * @param {number} [opts.alpha=1] How opaque it is, 0 to 1.
	 */
	drawImage(tex, sx, sy, sw, sh, dx, dy, opts = {}) {
		const { scaleX = 1, scaleY = 1, flipX = false, flipY = false, alpha = 1 } = opts;
		let u0 = sx / tex.width;
		let v0 = sy / tex.height;
		let u1 = (sx + sw) / tex.width;
		let v1 = (sy + sh) / tex.height;
		if (flipX) [u0, u1] = [u1, u0];
		if (flipY) [v0, v1] = [v1, v0];
		this._quad(tex, dx, dy, sw * scaleX, sh * scaleY, u0, v0, u1, v1, -1, alpha);
	}

	_quad(tex, x, y, w, h, u0, v0, u1, v1, index, alpha) {
		if (this._boundTexture !== tex) {
			this.flush();
			this._boundTexture = tex;
		}
		if (this._quadCount >= MAX_QUADS) this.flush();
		this._boundTexture = tex;

		const x0 = Math.round(x) - this.cameraX;
		const y0 = Math.round(y) - this.cameraY;
		const x1 = x0 + Math.round(w);
		const y1 = y0 + Math.round(h);

		this._vertices.set(
			[
				x0, y0, u0, v0, index, alpha,
				x1, y0, u1, v0, index, alpha,
				x0, y1, u0, v1, index, alpha,
				x1, y1, u1, v1, index, alpha,
			],
			this._quadCount * VERTS_PER_QUAD * FLOATS_PER_VERTEX,
		);
		this._quadCount++;
	}

	/** Send queued quads to the GPU. */
	flush() {
		if (this._quadCount === 0 || !this._boundTexture) {
			this._quadCount = 0;
			return;
		}
		const gl = this.gl;
		gl.bindTexture(gl.TEXTURE_2D, this._boundTexture.texture);
		gl.bindVertexArray(this._vao);
		gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
		gl.bufferSubData(
			gl.ARRAY_BUFFER,
			0,
			this._vertices,
			0,
			this._quadCount * VERTS_PER_QUAD * FLOATS_PER_VERTEX,
		);
		gl.drawElements(
			gl.TRIANGLES,
			this._quadCount * 6,
			gl.UNSIGNED_SHORT,
			0,
		);
		this._quadCount = 0;
	}
}
