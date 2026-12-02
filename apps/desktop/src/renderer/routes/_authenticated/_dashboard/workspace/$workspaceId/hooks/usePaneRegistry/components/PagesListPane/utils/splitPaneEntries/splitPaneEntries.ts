import type { ClaudeArtifact } from "@superset/agent-setup/claude-artifacts";
import {
	type ClaudeArtifactEntry,
	filterClaudeArtifacts,
	mergeClaudeArtifacts,
} from "renderer/routes/_authenticated/_dashboard/utils/claudeArtifacts";

interface PageSection<Page> {
	pages: Page[];
	hasNextPage: boolean;
}

export function splitPaneEntries<Page extends { createdAt: Date | string }>({
	workspaceId,
	search,
	artifacts,
	workspace,
	others,
}: {
	workspaceId: string;
	search: string;
	artifacts: ClaudeArtifact[];
	workspace: PageSection<Page>;
	others: PageSection<Page>;
}): {
	workspaceEntries: ClaudeArtifactEntry<Page>[];
	otherEntries: ClaudeArtifactEntry<Page>[];
} {
	const matching = filterClaudeArtifacts(artifacts, {
		search,
		authorId: null,
		currentUserId: undefined,
	});
	return {
		workspaceEntries: mergeClaudeArtifacts(
			workspace.pages,
			matching.filter((artifact) => artifact.workspaceId === workspaceId),
			workspace.hasNextPage,
		),
		otherEntries: mergeClaudeArtifacts(
			others.pages,
			matching.filter((artifact) => artifact.workspaceId !== workspaceId),
			others.hasNextPage,
		),
	};
}
