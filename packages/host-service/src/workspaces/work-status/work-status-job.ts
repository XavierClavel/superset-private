import { eq } from "drizzle-orm";
import { resolveHeadlessAgentCommand } from "../../agent-cli/headless-agent-prompt";
import { pullRequests, workspaces } from "../../db/schema";
import { coercePullRequestState } from "../../runtime/pull-requests/utils/pull-request-mappers";
import { cleanupGitOps } from "../../trpc/router/workspace-cleanup/git-ops";
import { isCommitOnGitHub } from "../../trpc/router/workspace-cleanup/is-commit-on-github";
import type { HostServiceContext } from "../../types";
import {
	getLocalWorkspace,
	type HostWorkspaceRow,
	setLocalWorkspaceWorkStatus,
} from "../local-workspace-store";
import {
	decideWorkStatus,
	type WorkStatusFacts,
	type WorkStatusTrigger,
} from "./decide-work-status";
import { judgeWorkStatus } from "./judge-work-status";

export type WorkStatusReview =
	| { trigger: "agent-stop"; agent?: string; agentReply?: string }
	| { trigger: "pr-merged" };

interface WorkspaceReviewSlot {
	running: boolean;
	/** The newest review asked for while one runs; it replaces older ones. */
	next: WorkStatusReview | null;
}

const slotsByContext = new WeakMap<
	HostServiceContext["db"],
	Map<string, WorkspaceReviewSlot>
>();

function slots(ctx: HostServiceContext): Map<string, WorkspaceReviewSlot> {
	let map = slotsByContext.get(ctx.db);
	if (!map) {
		map = new Map();
		slotsByContext.set(ctx.db, map);
	}
	return map;
}

/**
 * Queues a work-status review. Reviews of one workspace run one at a time;
 * reviews asked for meanwhile collapse into the newest one.
 */
export function scheduleWorkStatusReview(
	ctx: HostServiceContext,
	workspaceId: string,
	review: WorkStatusReview,
): void {
	const map = slots(ctx);
	const slot = map.get(workspaceId);
	if (slot?.running) {
		slot.next = mergeQueuedReview(slot.next, review);
		return;
	}
	map.set(workspaceId, { running: true, next: null });
	void drain(ctx, workspaceId, review);
}

// An agent stop can ask the agent; a merge cannot, so it never replaces one.
function mergeQueuedReview(
	queued: WorkStatusReview | null,
	incoming: WorkStatusReview,
): WorkStatusReview {
	if (queued?.trigger === "agent-stop" && incoming.trigger === "pr-merged") {
		return queued;
	}
	return incoming;
}

async function drain(
	ctx: HostServiceContext,
	workspaceId: string,
	first: WorkStatusReview,
): Promise<void> {
	const map = slots(ctx);
	let review: WorkStatusReview | null = first;
	while (review) {
		try {
			await reviewWorkStatus(ctx, workspaceId, review);
		} catch (err) {
			console.warn(
				`[work-status] review failed for workspace ${workspaceId}:`,
				err,
			);
		}
		const slot = map.get(workspaceId);
		review = slot?.next ?? null;
		if (slot) slot.next = null;
	}
	map.delete(workspaceId);
}

export async function reviewWorkStatus(
	ctx: HostServiceContext,
	workspaceId: string,
	review: WorkStatusReview,
): Promise<void> {
	const workspace = getLocalWorkspace(ctx.db, workspaceId);
	if (!workspace || workspace.archivedAt != null) return;

	const facts = await readWorkStatusFacts(ctx, workspace);
	const command =
		review.trigger === "agent-stop" && review.agent
			? resolveHeadlessAgentCommand(ctx.db, review.agent)
			: null;
	const trigger: WorkStatusTrigger = review.trigger;
	const decision = decideWorkStatus(facts, {
		trigger,
		canAskAgent: command !== null,
	});

	if (decision.kind === "keep") return;
	if (decision.kind === "verdict") {
		setLocalWorkspaceWorkStatus(ctx, workspaceId, {
			status: decision.status,
			reason: decision.reason,
			at: Date.now(),
		});
		return;
	}
	if (!command || review.trigger !== "agent-stop") return;

	const verdict = await judgeWorkStatus(command, {
		workspaceName: workspace.name || workspace.branch,
		branch: workspace.branch,
		facts,
		agentReply: review.agentReply,
	});
	if (!verdict) return;
	setLocalWorkspaceWorkStatus(ctx, workspaceId, {
		status: verdict.status,
		reason: verdict.reason,
		at: Date.now(),
	});
}

async function readWorkStatusFacts(
	ctx: HostServiceContext,
	workspace: HostWorkspaceRow,
): Promise<WorkStatusFacts> {
	const prState = readLinkedPullRequestState(ctx, workspace.id);
	try {
		const gitEnv = await cleanupGitOps.resolveGitEnv(
			ctx,
			workspace.worktreePath,
		);
		const state = await cleanupGitOps.readWorktreeState({
			worktreePath: workspace.worktreePath,
			gitEnv,
			ignoreInitialCommit: workspace.type === "session",
		});
		// A merged PR whose remote branch was deleted leaves its commits on no
		// remote ref; GitHub still has them.
		const hasUnpushedCommits =
			state.hasUnpushedCommits &&
			!(
				prState === "merged" &&
				(await isCommitOnGitHub(ctx, workspace.projectId, state.headSha))
			);
		return { prState, hasChanges: state.hasChanges, hasUnpushedCommits };
	} catch (err) {
		console.warn(
			`[work-status] could not read the worktree of workspace ${workspace.id}:`,
			err,
		);
		return { prState, hasChanges: null, hasUnpushedCommits: null };
	}
}

function readLinkedPullRequestState(
	ctx: HostServiceContext,
	workspaceId: string,
): WorkStatusFacts["prState"] {
	const row = ctx.db
		.select({ state: pullRequests.state })
		.from(workspaces)
		.innerJoin(pullRequests, eq(workspaces.pullRequestId, pullRequests.id))
		.where(eq(workspaces.id, workspaceId))
		.get();
	return row ? coercePullRequestState(row.state) : null;
}

export function scheduleWorkStatusReviewsForMergedPullRequest(
	ctx: HostServiceContext,
	pullRequestId: string,
): void {
	const linked = ctx.db
		.select({ id: workspaces.id })
		.from(workspaces)
		.where(eq(workspaces.pullRequestId, pullRequestId))
		.all();
	for (const { id } of linked) {
		scheduleWorkStatusReview(ctx, id, { trigger: "pr-merged" });
	}
}
