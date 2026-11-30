import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

// Guards the MouseService hunk of the bun patch on @xterm/xterm
// (patches/README.md). patchedDependencies is keyed to an exact version, so a
// bump silently drops the patch while everything still builds. If this fails
// after a bump, regenerate the patch per patches/README.md; do NOT delete it.

const CELL = { width: 8, height: 16 };

// The DOM renderer measures glyphs through a 2d context happy-dom does not
// implement. The stub lives on happy-dom's prototypes, which outlive this file,
// so it is restored in afterAll.
const context2d = {
	font: "",
	measureText: () => ({
		width: CELL.width,
		fontBoundingBoxAscent: CELL.height,
		fontBoundingBoxDescent: 0,
	}),
};
const stubbedCanvases: Array<{
	prototype: object;
	descriptor: PropertyDescriptor | undefined;
}> = [];
for (const canvas of [
	globalThis.OffscreenCanvas,
	globalThis.HTMLCanvasElement,
]) {
	if (!canvas) continue;
	stubbedCanvases.push({
		prototype: canvas.prototype,
		descriptor: Object.getOwnPropertyDescriptor(canvas.prototype, "getContext"),
	});
	Object.defineProperty(canvas.prototype, "getContext", {
		configurable: true,
		writable: true,
		value: () => context2d,
	});
}

afterAll(() => {
	for (const { prototype, descriptor } of stubbedCanvases) {
		if (descriptor) Object.defineProperty(prototype, "getContext", descriptor);
		else delete (prototype as { getContext?: unknown }).getContext;
	}
});

const { Terminal } = await import("@xterm/xterm");

const MOUSE_ON = "\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006h";
const MOUSE_OFF = "\x1b[?1006l\x1b[?1003l\x1b[?1002l\x1b[?1000l";
const LEFT = 0;
const LEFT_DRAG = 32;

interface Cell {
	col: number;
	row: number;
}

function openTerminal() {
	const host = document.createElement("div");
	document.body.appendChild(host);
	const terminal = new Terminal({ cols: 40, rows: 10 });
	terminal.open(host);
	const screen = host.querySelector<HTMLElement>(".xterm-screen");
	if (!screen) throw new Error("xterm did not render its screen");
	screen.style.padding = "0px";
	screen.getBoundingClientRect = () =>
		new DOMRect(0, 0, terminal.cols * CELL.width, terminal.rows * CELL.height);
	const sent: string[] = [];
	terminal.onData((data) => sent.push(data));
	const write = (data: string) =>
		new Promise<void>((resolve) => terminal.write(data, resolve));
	const close = () => {
		terminal.dispose();
		host.remove();
	};
	return { terminal, sent, write, close };
}

function at({ col, row }: Cell) {
	return { clientX: col * CELL.width + 1, clientY: row * CELL.height + 1 };
}

function sgrReport(button: number, { col, row }: Cell, final: "M" | "m") {
	return `\x1b[<${button};${col + 1};${row + 1}${final}`;
}

function press(target: EventTarget, cell: Cell) {
	target.dispatchEvent(
		new MouseEvent("mousedown", {
			bubbles: true,
			...at(cell),
			button: 0,
			buttons: 1,
		}),
	);
}

function drag(cell: Cell) {
	document.dispatchEvent(
		new MouseEvent("mousemove", { bubbles: true, ...at(cell), buttons: 1 }),
	);
}

function release(cell: Cell) {
	document.dispatchEvent(
		new MouseEvent("mouseup", {
			bubbles: true,
			...at(cell),
			button: 0,
			buttons: 0,
		}),
	);
}

describe("@xterm/xterm mouse drag and release listener patch", () => {
	const libDir = dirname(require.resolve("@xterm/xterm"));
	for (const name of ["xterm.js", "xterm.mjs"] as const) {
		test(`${name} carries the patch`, () => {
			const src = readFileSync(join(libDir, name), "utf8");
			expect(src).toMatch(/mouseup\?\?=\w+\.mouseup:\w+\.mouseup=null,/);
			expect(src).toMatch(/mousedrag\?\?=\w+\.mousedrag:\w+\.mousedrag=null/);
			expect(src).toMatch(
				/mouseupListener\.clear\(\),\w+\.mousedragListener\.clear\(\),\w+\.requestedEvents\.mouseup&&/,
			);
		});
	}

	const start: Cell = { col: 2, row: 1 };
	const end: Cell = { col: 10, row: 3 };

	test("a drag keeps reporting after the app sets its mouse modes again", async () => {
		const { terminal, sent, write, close } = openTerminal();
		await write(MOUSE_ON);

		press(terminal.element as HTMLElement, start);
		await write(MOUSE_ON);
		drag(end);
		release(end);

		expect(sent).toEqual([
			sgrReport(LEFT, start, "M"),
			sgrReport(LEFT_DRAG, end, "M"),
			sgrReport(LEFT, end, "m"),
		]);
		close();
	});

	test("a press reports its release after the app turns mouse reporting off and on", async () => {
		const { terminal, sent, write, close } = openTerminal();
		await write(MOUSE_ON);

		press(terminal.element as HTMLElement, start);
		await write(MOUSE_OFF + MOUSE_ON);
		release(end);

		expect(sent).toEqual([
			sgrReport(LEFT, start, "M"),
			sgrReport(LEFT, end, "m"),
		]);
		close();
	});

	test("a drag reports after a press whose release never arrived", async () => {
		const { terminal, sent, write, close } = openTerminal();
		await write(MOUSE_ON);

		press(terminal.element as HTMLElement, start);
		press(terminal.element as HTMLElement, start);
		drag(end);
		release(end);

		expect(sent).toEqual([
			sgrReport(LEFT, start, "M"),
			sgrReport(LEFT, start, "M"),
			sgrReport(LEFT_DRAG, end, "M"),
			sgrReport(LEFT, end, "m"),
		]);
		close();
	});
});
