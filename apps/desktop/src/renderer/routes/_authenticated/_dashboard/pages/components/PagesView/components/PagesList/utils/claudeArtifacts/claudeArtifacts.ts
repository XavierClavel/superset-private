import type { ClaudeArtifact } from "@superset/agent-setup/claude-artifacts";
import type { PagesGridEntry } from "../../../../../PagesGrid";
import type { PageCardItem } from "../../../../../PagesGrid/components/PageCard";

/** Artifacts are always the current user's own: another author matches none. */
export function filterClaudeArtifacts(
	artifacts: ClaudeArtifact[],
	{
		search,
		authorId,
		currentUserId,
	}: {
		search: string;
		authorId: string | null;
		currentUserId: string | undefined;
	},
): ClaudeArtifact[] {
	if (authorId !== null && authorId !== currentUserId) return [];
	const query = search.trim().toLowerCase();
	return artifacts.filter((artifact) =>
		artifact.title.toLowerCase().includes(query),
	);
}

export function addClaudeArtifactWorkspaceCounts(
	rows: Array<{ workspaceId: string; count: number }>,
	artifacts: ClaudeArtifact[],
): Array<{ workspaceId: string; count: number }> {
	const counts = new Map(rows.map((row) => [row.workspaceId, row.count]));
	for (const { workspaceId } of artifacts) {
		if (workspaceId)
			counts.set(workspaceId, (counts.get(workspaceId) ?? 0) + 1);
	}
	return [...counts].map(([workspaceId, count]) => ({ workspaceId, count }));
}

function createdAt(entry: PagesGridEntry): number {
	return entry.kind === "page"
		? new Date(entry.page.createdAt).getTime()
		: entry.artifact.createdAt;
}

/**
 * Pages arrive newest first, one batch at a time, so an artifact older than
 * the last loaded page waits for the batch that reaches its date.
 */
function oldestShownDate(pages: PageCardItem[], hasNextPage: boolean): number {
	if (!hasNextPage) return Number.NEGATIVE_INFINITY;
	const oldest = pages.at(-1);
	return oldest
		? new Date(oldest.createdAt).getTime()
		: Number.POSITIVE_INFINITY;
}

export function mergeClaudeArtifacts(
	pages: PageCardItem[],
	artifacts: ClaudeArtifact[],
	hasNextPage: boolean,
): PagesGridEntry[] {
	const since = oldestShownDate(pages, hasNextPage);
	return [
		...pages.map((page): PagesGridEntry => ({ kind: "page", page })),
		...artifacts
			.filter((artifact) => artifact.createdAt >= since)
			.map((artifact): PagesGridEntry => ({ kind: "artifact", artifact })),
	].sort((a, b) => createdAt(b) - createdAt(a));
}
