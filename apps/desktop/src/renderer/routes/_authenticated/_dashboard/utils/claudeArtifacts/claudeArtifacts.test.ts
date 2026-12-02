import { describe, expect, it } from "bun:test";
import type { ClaudeArtifact } from "@superset/agent-setup/claude-artifacts";
import type { PageCardItem } from "renderer/routes/_authenticated/_dashboard/pages/components/PagesGrid/components/PageCard";
import {
	addClaudeArtifactWorkspaceCounts,
	type ClaudeArtifactEntry,
	filterClaudeArtifacts,
	mergeClaudeArtifacts,
} from "./claudeArtifacts";

const WORKSPACE_A = "workspace-a";
const WORKSPACE_B = "workspace-b";

function artifact(id: string, createdAt: string, workspaceId = WORKSPACE_A) {
	return {
		id,
		url: `https://claude.ai/artifact/${id}`,
		title: `Artifact ${id}`,
		workspaceId,
		terminalId: null,
		createdAt: Date.parse(createdAt),
		updatedAt: Date.parse(createdAt),
	} satisfies ClaudeArtifact;
}

function page(id: string, createdAt: string): PageCardItem {
	return {
		id,
		slug: id,
		title: `Page ${id}`,
		url: `https://app.superset.sh/page/${id}`,
		thumbnailUrl: null,
		visibility: "just_me",
		createdAt,
		updatedAt: createdAt,
		latestVersion: 1,
		sharedVersion: null,
		createdByUserId: null,
		ownerName: null,
		commentCount: 0,
		commentPreview: null,
	};
}

const ids = (entries: ClaudeArtifactEntry<PageCardItem>[]) =>
	entries.map((entry) =>
		entry.kind === "page" ? entry.page.id : entry.artifact.id,
	);

describe("filterClaudeArtifacts", () => {
	const review = artifact("review", "2026-01-02");
	const dashboard = artifact("dashboard", "2026-01-01");

	it("matches the search against the title, ignoring case", () => {
		expect(
			filterClaudeArtifacts([review, dashboard], {
				search: review.title.toUpperCase(),
				authorId: null,
				currentUserId: "me",
			}),
		).toEqual([review]);
	});

	it("keeps every artifact for the current user and none for another author", () => {
		const filter = { search: "", currentUserId: "me" };
		expect(
			filterClaudeArtifacts([review, dashboard], { ...filter, authorId: "me" }),
		).toEqual([review, dashboard]);
		expect(
			filterClaudeArtifacts([review, dashboard], {
				...filter,
				authorId: "someone",
			}),
		).toEqual([]);
	});
});

describe("addClaudeArtifactWorkspaceCounts", () => {
	it("adds each artifact to its workspace's page count", () => {
		expect(
			addClaudeArtifactWorkspaceCounts(
				[{ workspaceId: WORKSPACE_A, count: 3 }],
				[
					artifact("one", "2026-01-01", WORKSPACE_A),
					artifact("two", "2026-01-01", WORKSPACE_B),
				],
			),
		).toEqual([
			{ workspaceId: WORKSPACE_A, count: 4 },
			{ workspaceId: WORKSPACE_B, count: 1 },
		]);
	});
});

describe("mergeClaudeArtifacts", () => {
	const pages = [page("march", "2026-03-01"), page("january", "2026-01-01")];

	it("interleaves artifacts with the pages by creation date", () => {
		const february = artifact("february", "2026-02-01");
		const april = artifact("april", "2026-04-01");
		expect(ids(mergeClaudeArtifacts(pages, [april, february], false))).toEqual([
			april.id,
			"march",
			february.id,
			"january",
		]);
	});

	it("holds back an artifact older than the loaded pages until the last batch", () => {
		const older = artifact("older", "2025-12-01");
		expect(ids(mergeClaudeArtifacts(pages, [older], true))).toEqual([
			"march",
			"january",
		]);
		expect(ids(mergeClaudeArtifacts(pages, [older], false))).toEqual([
			"march",
			"january",
			older.id,
		]);
	});
});
