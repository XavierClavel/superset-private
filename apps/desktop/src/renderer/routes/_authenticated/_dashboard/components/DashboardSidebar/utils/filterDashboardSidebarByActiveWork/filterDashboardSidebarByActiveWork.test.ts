import { describe, expect, it } from "bun:test";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "../testProjectFixtures";
import {
	type ActiveWorkSignals,
	type ActiveWorkStatus,
	collectActiveWorkSignals,
	filterDashboardSidebarByActiveWork,
	isWorkspaceOngoing,
} from "./filterDashboardSidebarByActiveWork";

const idle: ActiveWorkStatus = { status: null, backgroundWork: [] };

function signals(live: string[], unread: string[] = []): ActiveWorkSignals {
	return { liveIds: new Set(live), unreadIds: new Set(unread) };
}

describe("collectActiveWorkSignals", () => {
	it("splits live work from unread results, and counts the open workspace as live", () => {
		const statuses = new Map<string, ActiveWorkStatus>([
			["w-working", { status: "working", backgroundWork: [] }],
			["w-permission", { status: "permission", backgroundWork: [] }],
			["w-review", { status: "review", backgroundWork: [] }],
			["w-review-shell", { status: "review", backgroundWork: ["npm run dev"] }],
			["w-failed", { status: "failed", backgroundWork: [] }],
			["w-shell", { status: null, backgroundWork: ["npm run dev"] }],
			["w-idle", idle],
			["w-open", idle],
		]);

		const result = collectActiveWorkSignals(statuses, "w-open");

		expect([...result.liveIds].sort()).toEqual([
			"w-failed",
			"w-open",
			"w-permission",
			"w-review-shell",
			"w-shell",
			"w-working",
		]);
		expect([...result.unreadIds]).toEqual(["w-review"]);
	});
});

describe("isWorkspaceOngoing", () => {
	it("keeps live work whatever the verdict says", () => {
		const workspace = makeWorkspace({ id: "w", name: "w", workStatus: "done" });
		expect(isWorkspaceOngoing(workspace, signals(["w"]))).toBe(true);
	});

	it("follows the verdict once the agent is idle", () => {
		const ongoing = makeWorkspace({
			id: "a",
			name: "a",
			workStatus: "ongoing",
		});
		const done = makeWorkspace({ id: "b", name: "b", workStatus: "done" });
		expect(isWorkspaceOngoing(ongoing, signals([]))).toBe(true);
		expect(isWorkspaceOngoing(done, signals([], ["b"]))).toBe(false);
	});

	it("falls back to the unread status without a verdict", () => {
		const workspace = makeWorkspace({ id: "w", name: "w" });
		expect(isWorkspaceOngoing(workspace, signals([], ["w"]))).toBe(true);
		expect(isWorkspaceOngoing(workspace, signals([]))).toBe(false);
	});
});

describe("filterDashboardSidebarByActiveWork", () => {
	it("keeps only active workspaces, expands their project and folder, drops empty projects", () => {
		const api = makeProject({
			id: "p-api",
			name: "api",
			isCollapsed: true,
			children: [
				{
					type: "workspace",
					workspace: makeWorkspace({ id: "w-idle", name: "idle" }),
				},
				{
					type: "section",
					section: makeSection({
						id: "s1",
						name: "folder",
						isCollapsed: true,
						workspaces: [makeWorkspace({ id: "w-busy", name: "busy" })],
					}),
				},
			],
		});
		const web = makeProject({
			id: "p-web",
			name: "web",
			children: [
				{
					type: "workspace",
					workspace: makeWorkspace({ id: "w-old", name: "old" }),
				},
			],
		});

		const result = filterDashboardSidebarByActiveWork(
			[api, web],
			signals(["w-busy"]),
		);

		expect(result.map((project) => project.id)).toEqual(["p-api"]);
		expect(result[0]?.isCollapsed).toBe(false);
		const child = result[0]?.children[0];
		expect(child?.type).toBe("section");
		if (child?.type !== "section") return;
		expect(child.section.isCollapsed).toBe(false);
		expect(child.section.workspaces.map((workspace) => workspace.id)).toEqual([
			"w-busy",
		]);
	});
});
