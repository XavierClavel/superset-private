import type { ClaudeArtifact } from "@superset/agent-setup/claude-artifacts";

export type ClaudeArtifactEntry<Page> =
	| { kind: "page"; page: Page }
	| { kind: "artifact"; artifact: ClaudeArtifact };

interface DatedPage {
	createdAt: Date | string;
}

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

function createdAt(entry: ClaudeArtifactEntry<DatedPage>): number {
	return entry.kind === "page"
		? new Date(entry.page.createdAt).getTime()
		: entry.artifact.createdAt;
}

/**
 * Pages arrive newest first, one batch at a time, so an artifact older than
 * the last loaded page waits for the batch that reaches its date.
 */
function oldestShownDate(pages: DatedPage[], hasNextPage: boolean): number {
	if (!hasNextPage) return Number.NEGATIVE_INFINITY;
	const oldest = pages.at(-1);
	return oldest
		? new Date(oldest.createdAt).getTime()
		: Number.POSITIVE_INFINITY;
}

export function mergeClaudeArtifacts<Page extends DatedPage>(
	pages: Page[],
	artifacts: ClaudeArtifact[],
	hasNextPage: boolean,
): ClaudeArtifactEntry<Page>[] {
	const since = oldestShownDate(pages, hasNextPage);
	return [
		...pages.map((page): ClaudeArtifactEntry<Page> => ({ kind: "page", page })),
		...artifacts
			.filter((artifact) => artifact.createdAt >= since)
			.map(
				(artifact): ClaudeArtifactEntry<Page> => ({
					kind: "artifact",
					artifact,
				}),
			),
	].sort((a, b) => createdAt(b) - createdAt(a));
}
