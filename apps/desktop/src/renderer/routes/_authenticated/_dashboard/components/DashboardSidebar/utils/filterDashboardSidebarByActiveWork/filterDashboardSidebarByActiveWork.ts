import type { ActivePaneStatus } from "shared/tabs-types";
import type {
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "../../types";
import { filterProjectsByWorkspace } from "../filterDashboardSidebarByLabel";

export interface ActiveWorkStatus {
	status: ActivePaneStatus | null;
	backgroundWork: readonly unknown[];
}

export interface ActiveWorkSignals {
	/** An agent works or asks for the user, background work runs, or it is open. */
	liveIds: ReadonlySet<string>;
	/** The agent finished and the user has not looked yet. */
	unreadIds: ReadonlySet<string>;
}

/**
 * The open workspace counts as live: opening it clears its "review" status,
 * and it must not leave the list then.
 */
export function collectActiveWorkSignals(
	statuses: ReadonlyMap<string, ActiveWorkStatus>,
	openWorkspaceId: string | null,
): ActiveWorkSignals {
	const liveIds = new Set<string>();
	const unreadIds = new Set<string>();
	for (const [workspaceId, entry] of statuses) {
		const agentIsLive = entry.status !== null && entry.status !== "review";
		if (agentIsLive || entry.backgroundWork.length > 0) {
			liveIds.add(workspaceId);
		} else if (entry.status === "review") {
			unreadIds.add(workspaceId);
		}
	}
	if (openWorkspaceId) liveIds.add(openWorkspaceId);
	return { liveIds, unreadIds };
}

export function isWorkspaceOngoing(
	workspace: Pick<DashboardSidebarWorkspace, "id" | "workStatus">,
	signals: ActiveWorkSignals,
): boolean {
	if (signals.liveIds.has(workspace.id)) return true;
	if (workspace.workStatus !== null) return workspace.workStatus === "ongoing";
	return signals.unreadIds.has(workspace.id);
}

export function activeWorkSignalsKey(signals: ActiveWorkSignals): string {
	return [
		[...signals.liveIds].sort().join(","),
		[...signals.unreadIds].sort().join(","),
	].join("|");
}

export function filterDashboardSidebarByActiveWork(
	projects: DashboardSidebarProject[],
	signals: ActiveWorkSignals,
): DashboardSidebarProject[] {
	return filterProjectsByWorkspace(
		projects,
		(workspace) => isWorkspaceOngoing(workspace, signals),
		{ expand: true },
	);
}
