import { describe, expect, test } from "bun:test";
import type {
	ClaudeJob,
	ClaudeJobRun,
} from "lib/trpc/routers/claude-jobs/types";
import { type ListedChat, sidebarClaudeJobRuns } from "./sidebarClaudeJobRuns";

const NOW = new Date(2026, 10, 19, 15, 0);
const at = (day: number, hour: number, minute = 0) =>
	new Date(2026, 10, day, hour, minute).toISOString();

function chat(overrides: Partial<ListedChat> & { sessionId: string }) {
	return {
		harnessSessionId: "run-a",
		status: "idle",
		live: true,
		updatedAt: 1,
		closedAt: null,
		closedByUser: false,
		...overrides,
	};
}

function job(id: string, runs: Array<Partial<ClaudeJobRun>>): ClaudeJob {
	return {
		id,
		name: `Job ${id}`,
		prompt: "",
		hour: 9,
		minute: 0,
		weekdays: [],
		month_days: [],
		cron: null,
		cwd: null,
		enabled: true,
		event: null,
		next_run: null,
		recent: runs.map((run) => ({
			id: "run",
			trigger: "schedule",
			status: "ok",
			started_at: at(19, 9),
			ended_at: null,
			duration_s: null,
			cost_usd: null,
			result: null,
			error: null,
			session_id: null,
			claude_pid: null,
			tmux_session: null,
			...run,
		})),
	};
}

function list(
	input: Partial<Omit<Parameters<typeof sidebarClaudeJobRuns>[0], "now">>,
) {
	return sidebarClaudeJobRuns({
		chats: [],
		prompted: [],
		jobs: [],
		...input,
		now: NOW,
	});
}

describe("the Claude Jobs runs of today", () => {
	test("lists the runs that ran today or still run, not the ones of another day", () => {
		const runs = list({
			jobs: [
				job("a", [
					{ id: "today", started_at: at(19, 9), ended_at: at(19, 10) },
					{ id: "past-midnight", started_at: at(18, 23), ended_at: at(19, 0) },
					{ id: "yesterday", started_at: at(18, 9), ended_at: at(18, 10) },
				]),
				job("b", [
					{ id: "long", status: "running", started_at: at(18, 22) },
					{ id: "stopped", status: "interrupted", started_at: at(18, 9) },
				]),
			],
		});
		expect(runs.map((run) => run.id)).toEqual([
			"b:long",
			"a:today",
			"a:past-midnight",
		]);
	});

	test("puts the running ones first, then the last one to end", () => {
		const runs = list({
			jobs: [
				job("a", [{ started_at: at(19, 8), ended_at: at(19, 14) }]),
				job("b", [{ started_at: at(19, 9), ended_at: at(19, 10) }]),
				job("c", [{ status: "running", started_at: at(19, 7) }]),
				job("d", [{ started_at: at(19, 11), ended_at: at(19, 12) }]),
			],
		});
		expect(runs.map((run) => run.job?.id)).toEqual(["c", "a", "d", "b"]);
	});

	test("opens the tmux session of an interactive run only while it runs", () => {
		const runs = list({
			jobs: [
				job("a", [{ status: "running", tmux_session: "cj-a" }]),
				job("b", [{ status: "running", session_id: "headless" }]),
				job("c", [{ session_id: "ended", tmux_session: "cj-c" }]),
			],
		});
		expect(
			runs.map((run) => [run.tmuxSession, run.harnessSessionId, run.isRunning]),
		).toEqual([
			["cj-a", null, true],
			[null, "headless", true],
			[null, "ended", false],
		]);
	});

	test("shows a run like a workspace: working, then ready for review until it is opened", () => {
		const ended = {
			started_at: at(19, 9),
			ended_at: at(19, 10),
			session_id: "run-a",
		};
		const iconOf = (run: Partial<ClaudeJobRun>, chats: ListedChat[] = []) =>
			list({ jobs: [job("a", [run])], chats })[0]?.agentStatus;
		const openedAt = (iso: string) => [
			chat({ sessionId: "opened", updatedAt: Date.parse(iso) }),
		];

		expect(iconOf({ status: "running" })).toBe("working");
		expect(iconOf(ended)).toBe("review");
		expect(iconOf(ended, openedAt(at(19, 9, 30)))).toBe("review");
		expect(iconOf(ended, openedAt(at(19, 11)))).toBeNull();
		expect(iconOf({ ...ended, status: "timeout" }, openedAt(at(19, 11)))).toBe(
			"failed",
		);
	});

	test("keeps a run whose chat was only opened and closed", () => {
		const runs = list({
			chats: [
				chat({
					sessionId: "read-only",
					harnessSessionId: "run-a",
					closedAt: 2,
					closedByUser: true,
				}),
			],
			jobs: [job("a", [{ session_id: "run-a" }])],
		});
		expect(runs.map((run) => [run.harnessSessionId, run.chatIds])).toEqual([
			["run-a", []],
		]);
	});

	test("shows a run continued in a chat once, and leaves it out when removed", () => {
		const jobs = [job("a", [{ session_id: "run-a" }])];
		const continued = chat({ sessionId: "chat", harnessSessionId: "run-a" });
		expect(
			list({ chats: [continued], prompted: ["chat"], jobs }).map(
				(run) => run.chatIds,
			),
		).toEqual([["chat"]]);
		expect(
			list({
				chats: [{ ...continued, closedAt: 2, closedByUser: true }],
				prompted: ["chat"],
				jobs,
			}),
		).toEqual([]);
	});
});

describe("the Claude Jobs runs continued in a chat", () => {
	test("leaves out the runs only opened, and shows a reopened run once", () => {
		const runs = list({
			chats: [
				chat({ sessionId: "closed", harnessSessionId: "run-a", closedAt: 2 }),
				chat({ sessionId: "reopened", harnessSessionId: "run-a" }),
				chat({ sessionId: "read-only", harnessSessionId: "run-b" }),
				chat({ sessionId: "no-agent-session", harnessSessionId: null }),
			],
			prompted: ["closed", "no-agent-session"],
		});
		expect(
			runs.map(({ harnessSessionId, chatIds }) => [harnessSessionId, chatIds]),
		).toEqual([["run-a", ["closed", "reopened"]]]);
	});

	test("leaves out a run a person closed, until it is opened again", () => {
		const removed = chat({
			sessionId: "removed",
			harnessSessionId: "run-a",
			closedAt: 2,
			closedByUser: true,
		});
		const closedByTheHost = chat({
			sessionId: "replaced",
			harnessSessionId: "run-b",
			closedAt: 2,
		});
		const listed = (chats: ListedChat[]) =>
			list({ chats, prompted: ["removed", "replaced"] }).map(
				(run) => run.harnessSessionId,
			);

		expect(listed([removed, closedByTheHost])).toEqual(["run-b"]);
		expect(
			listed([
				removed,
				chat({ sessionId: "reopened", harnessSessionId: "run-a" }),
			]),
		).toEqual(["run-a"]);
	});

	test("keeps a continued run the host closed after a person closed an older chat of it", () => {
		const runs = list({
			chats: [
				chat({ sessionId: "early", closedAt: 2, closedByUser: true }),
				chat({ sessionId: "continued", closedAt: 3 }),
			],
			prompted: ["continued"],
		});
		expect(runs.map((run) => run.harnessSessionId)).toEqual(["run-a"]);
	});

	test("puts a running chat first, then the latest activity", () => {
		const runs = list({
			chats: [
				chat({ sessionId: "older", harnessSessionId: "run-a", updatedAt: 5 }),
				chat({
					sessionId: "stopped",
					harnessSessionId: "run-a",
					status: "running",
					live: false,
				}),
				chat({ sessionId: "newer", harnessSessionId: "run-b", updatedAt: 9 }),
				chat({
					sessionId: "running",
					harnessSessionId: "run-c",
					updatedAt: 1,
					status: "running",
				}),
			],
			prompted: ["older", "newer", "running"],
		});
		expect(
			runs.map(({ harnessSessionId, status }) => [harnessSessionId, status]),
		).toEqual([
			["run-c", "running"],
			["run-b", null],
			["run-a", null],
		]);
	});

	test("names a run of another day after its job, and dates a run Claude Jobs no longer lists by its chat", () => {
		const listed = job("a", [
			{ session_id: "run-a", started_at: at(2, 9), ended_at: at(2, 10) },
			{ started_at: at(1, 9), ended_at: at(1, 10) },
		]);
		const old = chat({
			sessionId: "old",
			harnessSessionId: "run-old",
			updatedAt: 7,
		});
		const runs = list({
			chats: [chat({ sessionId: "listed", harnessSessionId: "run-a" }), old],
			prompted: ["listed", "old"],
			jobs: [listed],
		});
		expect(runs.map((run) => [run.job?.name, run.at])).toEqual([
			[listed.name, Date.parse(at(2, 9))],
			[undefined, old.updatedAt],
		]);
	});
});
