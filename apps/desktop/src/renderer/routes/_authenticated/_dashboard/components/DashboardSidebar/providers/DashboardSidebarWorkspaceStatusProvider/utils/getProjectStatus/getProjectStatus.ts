import {
	type ActivePaneStatus,
	getHighestPriorityStatus,
} from "shared/tabs-types";

export type ProjectStatus = ActivePaneStatus | "waiting";

interface ProjectStatusInput {
	status: ActivePaneStatus | null;
	isUnread: boolean;
	isWaiting: boolean;
}

/**
 * Unlike STATUS_PRIORITY, every status that asks for the user outranks
 * `working`, so an unread workspace that is also working counts as `review`.
 * A waiting workspace shows the loop spinner on its row, so it counts only as
 * `waiting`, below every other status.
 */
export function getProjectStatus(
	entries: Iterable<ProjectStatusInput>,
): ProjectStatus | null {
	const attentionStatuses: ActivePaneStatus[] = [];
	let isWorking = false;
	let hasWaiting = false;
	for (const { status, isUnread, isWaiting } of entries) {
		if (isWaiting) {
			hasWaiting = true;
			continue;
		}
		if (status === "working") isWorking = true;
		if (status && status !== "working") attentionStatuses.push(status);
		else if (isUnread) attentionStatuses.push("review");
	}
	const attentionStatus = getHighestPriorityStatus(attentionStatuses);
	if (attentionStatus) return attentionStatus;
	if (isWorking) return "working";
	return hasWaiting ? "waiting" : null;
}
