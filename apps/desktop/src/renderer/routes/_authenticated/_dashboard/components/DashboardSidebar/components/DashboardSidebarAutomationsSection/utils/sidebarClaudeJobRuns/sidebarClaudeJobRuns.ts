import type {
	ClaudeJob,
	ClaudeJobRun,
	ClaudeJobRunStatus,
} from "lib/trpc/routers/claude-jobs/types";
import type { ActivePaneStatus } from "shared/tabs-types";

export interface ListedChat {
	sessionId: string;
	harnessSessionId: string | null;
	status: string;
	live: boolean;
	updatedAt: number;
	closedAt: number | null;
	closedByUser: boolean;
}

export interface SidebarClaudeJobRun {
	id: string;
	/** Null for a run Claude Jobs no longer lists. */
	job: { id: string; name: string } | null;
	/** The run's conversation. Null for a run that has none, or not yet. */
	harnessSessionId: string | null;
	/** The tmux session an interactive run is running in. */
	tmuxSession: string | null;
	isRunning: boolean;
	endedAt: number | null;
	/** Null for a run Claude Jobs no longer lists, unless its chat is running. */
	status: ClaudeJobRunStatus | null;
	/** What a workspace row would show for this run. Null when idle. */
	agentStatus: ActivePaneStatus | null;
	/** When the run started, else when its chat was last active. */
	at: number;
	/** Every chat of a continued run, which removing the run closes. */
	chatIds: string[];
}

const AGENT_STATUS_BY_RUN_STATUS: Record<
	ClaudeJobRunStatus,
	ActivePaneStatus | null
> = {
	running: "working",
	ok: "review",
	warning: "permission",
	failed: "failed",
	timeout: "failed",
	interrupted: null,
};

/**
 * The runs that are running or ran today, and the runs of any day whose chats
 * took a prompt after the job's result. Running ones come first, then the
 * newest activity. A run reopened after a close has several chats and shows
 * once. A continued run whose chats are all closed, the last one by a person,
 * was removed.
 */
export function sidebarClaudeJobRuns({
	chats,
	prompted,
	jobs,
	now,
}: {
	chats: readonly ListedChat[];
	prompted: readonly string[];
	jobs: readonly ClaudeJob[];
	now: Date;
}): SidebarClaudeJobRun[] {
	const continued = continuedRunChats(chats, prompted);
	const listed = jobs.flatMap((job) =>
		job.recent.map((run) => ({
			id: `${job.id}:${run.id}`,
			job: { id: job.id, name: job.name },
			run,
			harnessSessionId: run.session_id,
			runChats: continued.get(run.session_id ?? "") ?? [],
		})),
	);
	const listedSessionIds = new Set(listed.map((run) => run.harnessSessionId));
	const unlisted = [...continued]
		.filter(([harnessSessionId]) => !listedSessionIds.has(harnessSessionId))
		.map(([harnessSessionId, runChats]) => ({
			id: harnessSessionId,
			job: null,
			run: null,
			harnessSessionId,
			runChats,
		}));

	return [...listed, ...unlisted]
		.filter(({ run, runChats }) =>
			runChats.length > 0
				? !isRemoved(runChats)
				: run !== null && isSameDay(lastActivityAt(run, now), now),
		)
		.map(({ id, job, run, harnessSessionId, runChats }) => {
			const isRunning = run?.status === "running";
			const endedAt = run?.ended_at ? Date.parse(run.ended_at) : null;
			const isChatRunning = runChats.some(
				(chat) => chat.live && chat.status === "running",
			);
			const status = isChatRunning
				? ("running" as const)
				: (run?.status ?? null);
			const agentStatus = status && AGENT_STATUS_BY_RUN_STATUS[status];
			const isSeen = chats.some(
				(chat) =>
					chat.harnessSessionId !== null &&
					chat.harnessSessionId === harnessSessionId &&
					chat.updatedAt >= (endedAt ?? 0),
			);
			const activeAt = Math.max(
				...runChats.map((chat) => chat.updatedAt),
				...(run ? [lastActivityAt(run, now)] : []),
			);
			return {
				activeAt,
				row: {
					id,
					job,
					harnessSessionId,
					tmuxSession: isRunning ? run.tmux_session : null,
					isRunning,
					endedAt,
					status,
					agentStatus: agentStatus === "review" && isSeen ? null : agentStatus,
					at: run ? Date.parse(run.started_at) : activeAt,
					chatIds: runChats.map((chat) => chat.sessionId),
				},
			};
		})
		.sort(
			(left, right) =>
				Number(right.row.status === "running") -
					Number(left.row.status === "running") ||
				right.activeAt - left.activeAt,
		)
		.map(({ row }) => row);
}

/** Every chat of the runs that took a prompt, by the run's conversation. */
function continuedRunChats(
	chats: readonly ListedChat[],
	prompted: readonly string[],
): Map<string, ListedChat[]> {
	const promptedIds = new Set(prompted);
	const byRun = new Map<string, ListedChat[]>();
	for (const chat of chats) {
		if (!chat.harnessSessionId) continue;
		byRun.set(chat.harnessSessionId, [
			...(byRun.get(chat.harnessSessionId) ?? []),
			chat,
		]);
	}
	return new Map(
		[...byRun].filter(([, runChats]) =>
			runChats.some((chat) => promptedIds.has(chat.sessionId)),
		),
	);
}

function lastActivityAt(run: ClaudeJobRun, now: Date): number {
	return run.status === "running"
		? now.getTime()
		: Date.parse(run.ended_at ?? run.started_at);
}

function isSameDay(at: number, now: Date): boolean {
	return new Date(at).toDateString() === now.toDateString();
}

function isRemoved(runChats: readonly ListedChat[]): boolean {
	if (runChats.some((chat) => chat.closedAt === null)) return false;
	const [lastClosed] = [...runChats].sort(
		(left, right) => (right.closedAt ?? 0) - (left.closedAt ?? 0),
	);
	return lastClosed?.closedByUser ?? false;
}
