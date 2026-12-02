import { describe, expect, it } from "bun:test";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	getPageSourcesDir,
	readPageSources,
	writePageSource,
} from "./page-sources";

function freshHome(): string {
	return mkdtempSync(path.join(tmpdir(), "page-sources-"));
}

const PAGE_ID = "0b1c2d3e-0000-4000-8000-00000000b001";
const source = { workspaceId: "workspace-a", terminalId: "terminal-a" };

describe("page sources", () => {
	it("reads back the source written for a page", () => {
		const home = freshHome();
		writePageSource(PAGE_ID, source, home);
		expect(readPageSources(home)).toEqual({ [PAGE_ID]: source });
	});

	it("keeps the last source when a page is published again", () => {
		const home = freshHome();
		writePageSource(PAGE_ID, source, home);
		const later = { ...source, terminalId: "terminal-b" };
		writePageSource(PAGE_ID, later, home);
		expect(readPageSources(home)[PAGE_ID]).toEqual(later);
	});

	it("skips unreadable records and refuses an id that is not a file name", () => {
		const home = freshHome();
		writePageSource("../escape", source, home);
		writePageSource(PAGE_ID, source, home);
		writeFileSync(path.join(getPageSourcesDir(home), "broken.json"), "{");
		expect(Object.keys(readPageSources(home))).toEqual([PAGE_ID]);
		expect(existsSync(path.join(home, "escape.json"))).toBe(false);
	});

	it("returns nothing before any page is published", () => {
		expect(readPageSources(freshHome())).toEqual({});
	});
});
