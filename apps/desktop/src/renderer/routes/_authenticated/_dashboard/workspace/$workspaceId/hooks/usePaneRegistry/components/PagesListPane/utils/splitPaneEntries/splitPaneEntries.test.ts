import { describe, expect, it } from "bun:test";
import type { ClaudeArtifact } from "@superset/agent-setup/claude-artifacts";
import type { ClaudeArtifactEntry } from "renderer/routes/_authenticated/_dashboard/utils/claudeArtifacts";
import { splitPaneEntries } from "./splitPaneEntries";

const THIS_WORKSPACE = "workspace-this";
const OTHER_WORKSPACE = "workspace-other";

function artifact(
	id: string,
	createdAt: string,
	workspaceId: string | null,
): ClaudeArtifact {
	return {
		id,
		url: `https://claude.ai/artifact/${id}`,
		title: `Artifact ${id}`,
		workspaceId,
		terminalId: null,
		createdAt: Date.parse(createdAt),
		updatedAt: Date.parse(createdAt),
	};
}

const page = (id: string, createdAt: string) => ({ id, createdAt });

function ids(entries: ClaudeArtifactEntry<{ id: string }>[]) {
	return entries.map((entry) =>
		entry.kind === "page" ? entry.page.id : entry.artifact.id,
	);
}

describe("splitPaneEntries", () => {
	const artifacts = [
		artifact("here", "2026-01-03", THIS_WORKSPACE),
		artifact("there", "2026-01-02", OTHER_WORKSPACE),
		artifact("nowhere", "2026-01-01", null),
	];

	it("puts the artifacts published from this workspace with its pages, newest first", () => {
		const { workspaceEntries, otherEntries } = splitPaneEntries({
			workspaceId: THIS_WORKSPACE,
			search: "",
			artifacts,
			workspace: {
				pages: [page("page-new", "2026-01-04"), page("page-old", "2026-01-01")],
				hasNextPage: false,
			},
			others: { pages: [page("org", "2026-01-05")], hasNextPage: false },
		});

		expect(ids(workspaceEntries)).toEqual(["page-new", "here", "page-old"]);
		expect(ids(otherEntries)).toEqual(["org", "there", "nowhere"]);
	});

	it("keeps only the artifacts whose title matches the search", () => {
		const { workspaceEntries, otherEntries } = splitPaneEntries({
			workspaceId: THIS_WORKSPACE,
			search: "THERE",
			artifacts,
			workspace: { pages: [], hasNextPage: false },
			others: { pages: [], hasNextPage: false },
		});

		expect(ids(workspaceEntries)).toEqual([]);
		expect(ids(otherEntries)).toEqual(["there"]);
	});
});
