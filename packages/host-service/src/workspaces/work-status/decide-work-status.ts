import type { WorkStatus } from "@superset/shared/workspace-work-status";
import type { PullRequestState } from "../../runtime/pull-requests/utils/pull-request-mappers";

export interface WorkStatusFacts {
	/** State of the linked PR; null when no PR is linked. */
	prState: PullRequestState | null;
	/** Null when the worktree could not be read. */
	hasChanges: boolean | null;
	/** Null when the worktree could not be read. */
	hasUnpushedCommits: boolean | null;
}

export type WorkStatusTrigger = "agent-stop" | "pr-merged";

export type WorkStatusDecision =
	| { kind: "verdict"; status: WorkStatus; reason: string }
	| { kind: "ask-agent" }
	| { kind: "keep" };

const OPEN_PR_STATES: ReadonlySet<PullRequestState> = new Set([
	"open",
	"draft",
	"queued",
]);

export function decideWorkStatus(
	facts: WorkStatusFacts,
	{
		trigger,
		canAskAgent,
	}: { trigger: WorkStatusTrigger; canAskAgent: boolean },
): WorkStatusDecision {
	if (
		facts.prState === "merged" &&
		facts.hasChanges === false &&
		facts.hasUnpushedCommits === false
	) {
		return { kind: "verdict", status: "done", reason: "PR merged" };
	}
	if (trigger === "pr-merged") return { kind: "keep" };
	if (facts.prState !== null && OPEN_PR_STATES.has(facts.prState)) {
		return { kind: "verdict", status: "ongoing", reason: "PR not merged yet" };
	}
	return canAskAgent ? { kind: "ask-agent" } : { kind: "keep" };
}
