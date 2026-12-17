import { describe, expect, test } from "bun:test";
import type { HostServiceClient } from "renderer/lib/host-service-client";
import { isChatSessionClosed } from "../../workspace/$workspaceId/utils/closedChatSessions";
import { CLAUDE_JOBS_WORKSPACE_TAG } from "../claudeJobsWorkspace";
import { type OpenableRun, openClaudeJobRun } from "./openClaudeJobRun";

const RUN_SESSION = "fc9652a7-1d7f-4456-b149-ccdc83a7a4f7";
const RUN_ENDED_AT = 100;

const FINISHED: OpenableRun = {
	harnessSessionId: RUN_SESSION,
	tmuxSession: null,
	isRunning: false,
	endedAt: RUN_ENDED_AT,
	jobName: "Daily report",
};

interface FakeSession {
	sessionId: string;
	terminalId: string;
	harnessSessionId: string;
	updatedAt: number;
	closedAt: number | null;
}

function chat(overrides: Partial<FakeSession> & { sessionId: string }) {
	return {
		terminalId: "open-terminal",
		harnessSessionId: RUN_SESSION,
		updatedAt: RUN_ENDED_AT + 1,
		closedAt: null,
		...overrides,
	};
}

const SHARED = {
	id: "shared",
	projectId: null,
	tags: [CLAUDE_JOBS_WORKSPACE_TAG],
};

function fakeHost({
	workspaces = [SHARED],
	sessions = [],
	prompted = [],
	terminals = [],
}: {
	workspaces?: Array<{ id: string; projectId: string | null; tags: string[] }>;
	sessions?: FakeSession[];
	prompted?: string[];
	terminals?: string[];
}) {
	const created: Array<{ workspaceId: string; resumeSessionId: string }> = [];
	const closed: string[] = [];
	const launched: Array<{
		workspaceId: string;
		terminalId: string;
		initialCommand: string;
	}> = [];
	const renamed: Array<{ terminalId: string; title: string }> = [];
	const client = {
		workspace: { list: { query: async () => workspaces } },
		sessions: {
			list: { query: async () => sessions },
			prompted: { query: async () => prompted },
			close: {
				mutate: async ({ sessionId }: { sessionId: string }) => {
					closed.push(sessionId);
				},
			},
			create: {
				mutate: async (input: {
					workspaceId: string;
					resumeSessionId: string;
				}) => {
					created.push(input);
					return { sessionId: "new-chat", terminalId: "new-terminal" };
				},
			},
		},
		terminal: {
			list: {
				query: async () => ({
					sessions: terminals.map((terminalId) => ({ terminalId })),
				}),
			},
			createSession: {
				mutate: async (input: (typeof launched)[number]) => {
					launched.push(input);
				},
			},
			rename: {
				mutate: async (input: (typeof renamed)[number]) => {
					renamed.push(input);
				},
			},
		},
	} as unknown as HostServiceClient;
	const open = (run: OpenableRun, createWorkspace = async () => "created") =>
		openClaudeJobRun({ client, run, createWorkspace });
	return { open, created, closed, launched, renamed };
}

describe("opening a Claude Jobs run as a chat", () => {
	test("creates the shared workspace the first time and resumes the run there", async () => {
		const host = fakeHost({
			workspaces: [
				{ id: "project", projectId: "p", tags: [CLAUDE_JOBS_WORKSPACE_TAG] },
				{ id: "other-session", projectId: null, tags: [] },
			],
		});
		expect(await host.open(FINISHED)).toEqual({
			workspaceId: "created",
			sessionId: "new-chat",
			terminalId: "new-terminal",
		});
		expect(host.created).toMatchObject([
			{ workspaceId: "created", resumeSessionId: RUN_SESSION },
		]);
	});

	test("reuses the shared workspace and a chat of the run still open in it", async () => {
		const host = fakeHost({
			sessions: [
				chat({ sessionId: "other-run-chat", harnessSessionId: "other-run" }),
				chat({ sessionId: "closed-chat", closedAt: 1 }),
				chat({ sessionId: "open-chat" }),
			],
		});
		const opened = await host.open(FINISHED, async () => {
			throw new Error("must not create a second workspace");
		});
		expect(opened).toEqual({
			workspaceId: SHARED.id,
			sessionId: "open-chat",
			terminalId: "open-terminal",
		});
		expect(host.created).toEqual([]);
		expect(host.closed).toEqual([]);
	});

	test("resumes a run whose chat was closed in a new chat", async () => {
		const host = fakeHost({
			sessions: [chat({ sessionId: "closed-chat", closedAt: 1 })],
		});
		expect((await host.open(FINISHED)).sessionId).toBe("new-chat");
		expect(host.closed).toEqual([]);
	});

	test("replaces a chat that misses the end of the run", async () => {
		const early = chat({
			sessionId: "opened-during-the-run",
			updatedAt: RUN_ENDED_AT - 1,
		});
		const host = fakeHost({ sessions: [early] });
		expect((await host.open(FINISHED)).sessionId).toBe("new-chat");
		expect(host.closed).toEqual([early.sessionId]);
		expect(isChatSessionClosed(early.sessionId)).toBe(true);
	});

	test("loads the latest messages of a run that still runs at each opening", async () => {
		const host = fakeHost({ sessions: [chat({ sessionId: "a-moment-ago" })] });
		const running = { ...FINISHED, isRunning: true, endedAt: null };
		expect((await host.open(running)).sessionId).toBe("new-chat");
		expect(host.closed).toEqual(["a-moment-ago"]);
	});

	test("never closes a chat that took a prompt", async () => {
		const host = fakeHost({
			sessions: [chat({ sessionId: "continued", updatedAt: RUN_ENDED_AT - 1 })],
			prompted: ["continued"],
		});
		expect((await host.open(FINISHED)).sessionId).toBe("continued");
		expect(host.closed).toEqual([]);
	});
});

describe("opening an interactive run that is running", () => {
	const live: OpenableRun = {
		...FINISHED,
		harnessSessionId: null,
		tmuxSession: "cj-report",
		isRunning: true,
		endedAt: null,
	};

	test("attaches a terminal named after the job to the run's tmux session", async () => {
		const host = fakeHost({ terminals: ["cj-report-weekly.1", "a-shell"] });
		const opened = await host.open(live);
		expect(host.launched).toEqual([
			{
				workspaceId: SHARED.id,
				terminalId: opened.terminalId ?? "",
				initialCommand: "exec tmux -L claude-jobs attach -t '=cj-report'",
			},
		]);
		expect(host.renamed).toMatchObject([
			{ terminalId: opened.terminalId, title: "Daily report" },
		]);
		expect(opened.sessionId).toBeNull();
		expect(host.created).toEqual([]);
	});

	test("goes back to the terminal already attached to it", async () => {
		const host = fakeHost({ terminals: ["cj-report-weekly.1", "cj-report.2"] });
		expect((await host.open(live)).terminalId).toBe("cj-report.2");
		expect(host.launched).toEqual([]);
	});
});
