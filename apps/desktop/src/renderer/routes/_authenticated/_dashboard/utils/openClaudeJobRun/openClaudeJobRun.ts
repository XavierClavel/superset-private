import { buildArgvCommand } from "@superset/shared/agent-prompt-launch";
import type { HostServiceClient } from "renderer/lib/host-service-client";
import { markChatSessionClosed } from "../../workspace/$workspaceId/utils/closedChatSessions";
import { isClaudeJobsWorkspace } from "../claudeJobsWorkspace";

const CLAUDE_JOBS_TMUX_SOCKET = "claude-jobs";

export interface OpenableRun {
	/** The run's conversation, opened as a chat. */
	harnessSessionId: string | null;
	/** The tmux session an interactive run is running in, opened as a terminal. */
	tmuxSession: string | null;
	isRunning: boolean;
	endedAt: number | null;
	jobName: string | null;
}

export interface OpenedRun {
	workspaceId: string;
	sessionId: string | null;
	terminalId: string | null;
}

/**
 * Opens a Claude Jobs run in the shared workspace, created the first time: the
 * live session of an interactive run that is running, else a chat. A run
 * already open there is reused, not opened twice.
 */
export async function openClaudeJobRun({
	client,
	run,
	createWorkspace,
}: {
	client: HostServiceClient;
	run: OpenableRun;
	createWorkspace: () => Promise<string>;
}): Promise<OpenedRun> {
	const workspaces = await client.workspace.list.query();
	const shared = workspaces.find(isClaudeJobsWorkspace);
	const workspaceId = shared?.id ?? (await createWorkspace());

	if (run.tmuxSession) {
		return {
			workspaceId,
			sessionId: null,
			terminalId: await attachTerminal({
				client,
				workspaceId,
				tmuxSession: run.tmuxSession,
				title: run.jobName,
			}),
		};
	}
	if (!run.harnessSessionId) throw new Error("The run has no session to open");

	const open = shared
		? await openChat({
				client,
				workspaceId,
				run,
				harnessSessionId: run.harnessSessionId,
			})
		: null;
	if (open) {
		return {
			workspaceId,
			sessionId: open.sessionId,
			terminalId: open.terminalId,
		};
	}

	const created = await client.sessions.create.mutate({
		workspaceId,
		agent: "claude",
		resumeSessionId: run.harnessSessionId,
	});
	return {
		workspaceId,
		sessionId: created.sessionId,
		terminalId: created.terminalId,
	};
}

async function attachTerminal({
	client,
	workspaceId,
	tmuxSession,
	title,
}: {
	client: HostServiceClient;
	workspaceId: string;
	tmuxSession: string;
	title: string | null;
}): Promise<string> {
	// tmux allows no dot in a session name, so one job's prefix never matches another's.
	const idPrefix = `${tmuxSession}.`;
	const { sessions } = await client.terminal.list.query({ workspaceId });
	const attached = sessions.find((session) =>
		session.terminalId.startsWith(idPrefix),
	);
	if (attached) return attached.terminalId;

	const terminalId = `${idPrefix}${crypto.randomUUID()}`;
	// `exec` ends the terminal with the run, so a live terminal is always attached.
	await client.terminal.createSession.mutate({
		workspaceId,
		terminalId,
		initialCommand: buildArgvCommand([
			"exec",
			"tmux",
			"-L",
			CLAUDE_JOBS_TMUX_SOCKET,
			"attach",
			"-t",
			`=${tmuxSession}`,
		]),
	});
	if (title) {
		await client.terminal.rename.mutate({ workspaceId, terminalId, title });
	}
	return terminalId;
}

/**
 * The open chat of the run. A chat keeps the messages the conversation had when
 * it was opened, so one opened before the run ended is closed instead, unless
 * it took a prompt.
 */
async function openChat({
	client,
	workspaceId,
	run,
	harnessSessionId,
}: {
	client: HostServiceClient;
	workspaceId: string;
	run: OpenableRun;
	harnessSessionId: string;
}) {
	const sessions = await client.sessions.list.query({
		workspaceId,
		limit: 200,
	});
	const open = sessions.filter(
		(session) =>
			session.harnessSessionId === harnessSessionId &&
			session.closedAt === null,
	);
	const isOutdated = (session: { updatedAt: number }) =>
		run.isRunning || session.updatedAt < (run.endedAt ?? 0);
	const current = open.find((session) => !isOutdated(session));
	if (current || open.length === 0) return current ?? null;

	const prompted = await client.sessions.prompted.query({ workspaceId });
	const continued = open.find((session) =>
		prompted.includes(session.sessionId),
	);
	if (continued) return continued;

	await Promise.all(
		open.map(async ({ sessionId }) => {
			await client.sessions.close.mutate({ workspaceId, sessionId });
			markChatSessionClosed(sessionId);
		}),
	);
	return null;
}
