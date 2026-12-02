import fs from "node:fs";
import path from "node:path";
import { resolveAppHomeDir } from "./paths";

export const PAGE_SOURCES_DIR_NAME = "page-sources";

/** Where a page was published from: the server keeps the workspace, never the terminal. */
export interface PageSource {
	workspaceId: string;
	terminalId: string;
}

const SAFE_PAGE_ID = /^[A-Za-z0-9-]+$/;

export function getPageSourcesDir(
	homeDir: string = resolveAppHomeDir(),
): string {
	return path.join(homeDir, PAGE_SOURCES_DIR_NAME);
}

export function writePageSource(
	pageId: string,
	source: PageSource,
	homeDir: string = resolveAppHomeDir(),
): void {
	if (!SAFE_PAGE_ID.test(pageId)) return;
	const dir = getPageSourcesDir(homeDir);
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, `${pageId}.json`), JSON.stringify(source));
}

function parseSource(content: string): PageSource | null {
	const source: unknown = JSON.parse(content);
	if (typeof source !== "object" || source === null) return null;
	const { workspaceId, terminalId } = source as Record<string, unknown>;
	return typeof workspaceId === "string" && typeof terminalId === "string"
		? { workspaceId, terminalId }
		: null;
}

export function readPageSources(
	homeDir: string = resolveAppHomeDir(),
): Record<string, PageSource> {
	const dir = getPageSourcesDir(homeDir);
	let names: string[];
	try {
		names = fs.readdirSync(dir);
	} catch {
		return {};
	}
	const sources: Record<string, PageSource> = {};
	for (const name of names) {
		if (!name.endsWith(".json")) continue;
		try {
			const source = parseSource(
				fs.readFileSync(path.join(dir, name), "utf-8"),
			);
			if (source) sources[name.slice(0, -".json".length)] = source;
		} catch {}
	}
	return sources;
}
