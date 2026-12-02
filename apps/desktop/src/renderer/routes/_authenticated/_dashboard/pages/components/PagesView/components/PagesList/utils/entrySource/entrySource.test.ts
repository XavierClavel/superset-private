import { describe, expect, it } from "bun:test";
import type { ClaudeArtifact } from "@superset/agent-setup/claude-artifacts";
import type { PageCardItem } from "../../../../../PagesGrid/components/PageCard";
import { entrySource } from "./entrySource";

const WORKSPACE = { id: "workspace-a", name: "Workspace A" };
const workspaceNames = new Map([[WORKSPACE.id, WORKSPACE.name]]);

function page(
	workspaceLinks: PageCardItem["workspaceLinks"] = [],
): PageCardItem {
	return {
		id: "page-1",
		slug: "page-1",
		title: "Page 1",
		url: "https://app.superset.sh/page/page-1",
		thumbnailUrl: null,
		visibility: "org",
		createdAt: "2026-01-01",
		updatedAt: "2026-01-01",
		latestVersion: 1,
		sharedVersion: null,
		createdByUserId: null,
		ownerName: null,
		commentCount: 0,
		commentPreview: null,
		workspaceLinks,
	};
}

const artifact: ClaudeArtifact = {
	id: "artifact-1",
	url: "https://claude.ai/artifact/artifact-1",
	title: "Artifact 1",
	workspaceId: WORKSPACE.id,
	terminalId: "terminal-a",
	createdAt: 0,
	updatedAt: 0,
};

describe("entrySource", () => {
	it("links a page to the workspace and terminal recorded when it was published here", () => {
		const recorded = { workspaceId: WORKSPACE.id, terminalId: "terminal-a" };
		expect(
			entrySource(
				{ kind: "page", page: page() },
				{ pageSources: { "page-1": recorded }, workspaceNames },
			),
		).toEqual({ ...recorded, workspaceName: WORKSPACE.name });
	});

	it("falls back to the server's workspace link, without a terminal", () => {
		expect(
			entrySource(
				{
					kind: "page",
					page: page([{ workspaceId: WORKSPACE.id, entryPath: "report.html" }]),
				},
				{ pageSources: {}, workspaceNames },
			),
		).toEqual({
			workspaceId: WORKSPACE.id,
			workspaceName: WORKSPACE.name,
			terminalId: null,
		});
	});

	it("links an artifact to its workspace and terminal", () => {
		expect(
			entrySource(
				{ kind: "artifact", artifact },
				{ pageSources: {}, workspaceNames },
			),
		).toEqual({
			workspaceId: WORKSPACE.id,
			workspaceName: WORKSPACE.name,
			terminalId: artifact.terminalId,
		});
	});

	it("gives no link when the workspace is unknown on this machine", () => {
		expect(
			entrySource(
				{ kind: "artifact", artifact: { ...artifact, workspaceId: "gone" } },
				{ pageSources: {}, workspaceNames },
			),
		).toBeNull();
		expect(
			entrySource(
				{ kind: "page", page: page() },
				{ pageSources: {}, workspaceNames },
			),
		).toBeNull();
	});
});
