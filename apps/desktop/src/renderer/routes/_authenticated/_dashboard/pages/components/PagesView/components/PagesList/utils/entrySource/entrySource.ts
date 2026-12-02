import type { PageSource } from "@superset/agent-setup/page-sources";
import type {
	PageSourceTarget,
	PagesGridEntry,
} from "../../../../../PagesGrid";

/**
 * The workspace comes from the server's link, or from this machine's record
 * of the publish, which also knows the terminal. A workspace without a known
 * name was removed or lives on another host, so it gets no link.
 */
export function entrySource(
	entry: PagesGridEntry,
	{
		pageSources,
		workspaceNames,
	}: {
		pageSources: Record<string, PageSource>;
		workspaceNames: Map<string, string>;
	},
): PageSourceTarget | null {
	const { workspaceId, terminalId } =
		entry.kind === "artifact"
			? entry.artifact
			: (pageSources[entry.page.id] ?? {
					workspaceId: entry.page.workspaceLinks?.[0]?.workspaceId ?? null,
					terminalId: null,
				});
	const workspaceName = workspaceId ? workspaceNames.get(workspaceId) : null;
	return workspaceId && workspaceName
		? { workspaceId, workspaceName, terminalId }
		: null;
}
