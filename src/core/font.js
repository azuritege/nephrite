const GLYPHS = {
	"0": "111 101 101 101 111",
	"1": "010 110 010 010 111",
	"2": "111 001 111 100 111",
	"3": "111 001 111 001 111",
	"4": "101 101 111 001 001",
	"5": "111 100 111 001 111",
	"6": "111 100 111 101 111",
	"7": "111 001 010 010 010",
	"8": "111 101 111 101 111",
	"9": "111 101 111 001 111",
	"A": "010 101 111 101 101",
	"B": "110 101 110 101 110",
	"C": "011 100 100 100 011",
	"D": "110 101 101 101 110",
	"E": "111 100 110 100 111",
	"F": "111 100 110 100 100",
	"G": "011 100 101 101 011",
	"H": "101 101 111 101 101",
	"I": "111 010 010 010 111",
	"J": "001 001 001 101 010",
	"K": "101 101 110 101 101",
	"L": "100 100 100 100 111",
	"M": "101 111 111 101 101",
	"N": "110 101 101 101 101",
	"O": "010 101 101 101 010",
	"P": "110 101 110 100 100",
	"Q": "010 101 101 110 011",
	"R": "110 101 110 101 101",
	"S": "011 100 010 001 110",
	"T": "111 010 010 010 010",
	"U": "101 101 101 101 111",
	"V": "101 101 101 101 010",
	"W": "101 101 111 111 101",
	"X": "101 101 010 101 101",
	"Y": "101 101 010 010 010",
	"Z": "111 001 010 100 111",
	".": "000 000 000 000 010",
	",": "000 000 000 010 100",
	":": "000 010 000 010 000",
	"!": "010 010 010 000 010",
	"?": "110 001 010 000 010",
	"-": "000 000 111 000 000",
	"+": "000 010 111 010 000",
	"/": "001 001 010 100 100",
	"=": "000 111 000 111 000",
	"(": "010 100 100 100 010",
	")": "010 001 001 001 010",
	"#": "101 111 101 111 101",
	"%": "101 001 010 100 101",
	"*": "000 101 010 101 000",
	"'": "010 010 000 000 000",
	" ": "000 000 000 000 000",
};

const GLYPH_WIDTH = 3;

/**
 * Draw text with a 3x5 pixel font. Lowercase letters are drawn as capitals.
 * Characters the font doesn't have are drawn as a question mark.
 * @param {import("./graphics.js").Graphics} gfx
 * @param {string} text
 * @param {number} x Left edge in screen pixels.
 * @param {number} y Top edge in screen pixels.
 * @param {number} [scale=1] Whole-number pixel size.
 * @param {number} [color=20] Palette index.
 */
export function drawText(gfx, text, x, y, scale = 1, color = 20) {
	let cursor = x;
	for (const char of text.toUpperCase()) {
		const rows = (GLYPHS[char] ?? GLYPHS["?"]).split(" ");
		rows.forEach((row, ry) => {
			for (let rx = 0; rx < GLYPH_WIDTH; rx++) {
				if (row[rx] === "1") {
					gfx.drawRect(cursor + rx * scale, y + ry * scale, scale, scale, color);
				}
			}
		});
		cursor += (GLYPH_WIDTH + 1) * scale;
	}
}
