import fs from "node:fs";
import path from "node:path";
import { resolveAppHomeDir } from "./paths";

/** Written by artifact-guard.template.sh too: keep the directory name in sync. */
export const CLAUDE_ARTIFACTS_DIR_NAME = "claude-artifacts";

export interface ClaudeArtifact {
	id: string;
	url: string;
	title: string;
	workspaceId: string | null;
	terminalId: string | null;
	createdAt: number;
	updatedAt: number;
}

export function getClaudeArtifactsDir(
	homeDir: string = resolveAppHomeDir(),
): string {
	return path.join(homeDir, CLAUDE_ARTIFACTS_DIR_NAME);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function nonEmptyString(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value : null;
}

function parseRecord(content: string): ClaudeArtifact | null {
	const record: unknown = JSON.parse(content);
	if (!isRecord(record) || !isRecord(record.hook)) return null;
	const response = record.hook.tool_response;
	if (!isRecord(response)) return null;

	const id = nonEmptyString(response.artifact_id);
	const url = nonEmptyString(response.url);
	const { createdAt, updatedAt } = record;
	if (
		!id ||
		!url ||
		typeof createdAt !== "number" ||
		typeof updatedAt !== "number"
	) {
		return null;
	}

	return {
		id,
		url,
		title: nonEmptyString(response.title) ?? url,
		workspaceId: nonEmptyString(record.workspaceId),
		terminalId: nonEmptyString(record.terminalId),
		createdAt: createdAt * 1000,
		updatedAt: updatedAt * 1000,
	};
}

/** Newest first, the order the server lists pages in. */
export function readClaudeArtifacts(
	homeDir: string = resolveAppHomeDir(),
): ClaudeArtifact[] {
	const dir = getClaudeArtifactsDir(homeDir);
	let names: string[];
	try {
		names = fs.readdirSync(dir);
	} catch {
		return [];
	}
	return names
		.filter((name) => name.endsWith(".json"))
		.flatMap((name) => {
			try {
				const artifact = parseRecord(
					fs.readFileSync(path.join(dir, name), "utf-8"),
				);
				return artifact ? [artifact] : [];
			} catch {
				return [];
			}
		})
		.sort((a, b) => b.createdAt - a.createdAt);
}
