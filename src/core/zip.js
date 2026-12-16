const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_DIRECTORY = 0x06054b50;
const STORED = 0;
const DEFLATED = 8;
const UTF8_NAMES = 0x0800;

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});

function crc32(data) {
	let crc = 0xffffffff;
	for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

async function transform(data, stream) {
	const piped = new Blob([data]).stream().pipeThrough(stream);
	return new Uint8Array(await new Response(piped).arrayBuffer());
}

function dosDateTime(date) {
	const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
	const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
	return { time, day };
}

/**
 * Create a zip archive, compressing each file with deflate.
 * @param {{ name: string, data: Uint8Array }[]} files
 * @returns {Promise<Uint8Array>}
 */
export async function zip(files) {
	const encoder = new TextEncoder();
	const { time, day } = dosDateTime(new Date());
	const parts = [];
	const directory = [];
	let offset = 0;

	for (const { name, data } of files) {
		const nameBytes = encoder.encode(name);
		const packed = await transform(data, new CompressionStream("deflate-raw"));
		const crc = crc32(data);

		const local = new DataView(new ArrayBuffer(30));
		local.setUint32(0, LOCAL_HEADER, true);
		local.setUint16(4, 20, true);
		local.setUint16(6, UTF8_NAMES, true);
		local.setUint16(8, DEFLATED, true);
		local.setUint16(10, time, true);
		local.setUint16(12, day, true);
		local.setUint32(14, crc, true);
		local.setUint32(18, packed.length, true);
		local.setUint32(22, data.length, true);
		local.setUint16(26, nameBytes.length, true);
		parts.push(new Uint8Array(local.buffer), nameBytes, packed);

		const central = new DataView(new ArrayBuffer(46));
		central.setUint32(0, CENTRAL_HEADER, true);
		central.setUint16(4, 20, true);
		central.setUint16(6, 20, true);
		central.setUint16(8, UTF8_NAMES, true);
		central.setUint16(10, DEFLATED, true);
		central.setUint16(12, time, true);
		central.setUint16(14, day, true);
		central.setUint32(16, crc, true);
		central.setUint32(20, packed.length, true);
		central.setUint32(24, data.length, true);
		central.setUint16(28, nameBytes.length, true);
		central.setUint32(42, offset, true);
		directory.push(new Uint8Array(central.buffer), nameBytes);

		offset += 30 + nameBytes.length + packed.length;
	}

	const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
	const end = new DataView(new ArrayBuffer(22));
	end.setUint32(0, END_OF_DIRECTORY, true);
	end.setUint16(8, files.length, true);
	end.setUint16(10, files.length, true);
	end.setUint32(12, directorySize, true);
	end.setUint32(16, offset, true);

	return new Uint8Array(await new Blob([...parts, ...directory, new Uint8Array(end.buffer)]).arrayBuffer());
}

/**
 * Read the files out of a zip archive. Supports stored and deflated entries.
 * @param {ArrayBuffer} buffer
 * @returns {Promise<Map<string, Uint8Array>>} File contents by name.
 */
export async function unzip(buffer) {
	const view = new DataView(buffer);
	const bytes = new Uint8Array(buffer);
	const decoder = new TextDecoder();

	let end = -1;
	for (let i = buffer.byteLength - 22; i >= 0 && i >= buffer.byteLength - 22 - 0xffff; i--) {
		if (view.getUint32(i, true) === END_OF_DIRECTORY) {
			end = i;
			break;
		}
	}
	if (end < 0) throw new Error("Not a zip file");

	const count = view.getUint16(end + 10, true);
	const files = new Map();
	let cursor = view.getUint32(end + 16, true);

	for (let n = 0; n < count; n++) {
		if (view.getUint32(cursor, true) !== CENTRAL_HEADER) throw new Error("Corrupt zip file");
		const method = view.getUint16(cursor + 10, true);
		const packedSize = view.getUint32(cursor + 20, true);
		const nameLength = view.getUint16(cursor + 28, true);
		const extraLength = view.getUint16(cursor + 30, true);
		const commentLength = view.getUint16(cursor + 32, true);
		const localOffset = view.getUint32(cursor + 42, true);
		const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
		cursor += 46 + nameLength + extraLength + commentLength;

		if (view.getUint32(localOffset, true) !== LOCAL_HEADER) throw new Error("Corrupt zip file");
		const start = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
		const packed = bytes.subarray(start, start + packedSize);

		if (method === STORED) files.set(name, packed);
		else if (method === DEFLATED) files.set(name, await transform(packed, new DecompressionStream("deflate-raw")));
		else throw new Error(`Unsupported zip compression (${method})`);
	}
	return files;
}
