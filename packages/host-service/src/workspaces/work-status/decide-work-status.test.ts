import { describe, expect, it } from "bun:test";
import { decideWorkStatus, type WorkStatusFacts } from "./decide-work-status";

const clean = { hasChanges: false, hasUnpushedCommits: false } as const;

function decide(
	facts: WorkStatusFacts,
	trigger: "agent-stop" | "pr-merged" = "agent-stop",
	canAskAgent = true,
) {
	return decideWorkStatus(facts, { trigger, canAskAgent });
}

describe("decideWorkStatus", () => {
	it("calls a merged PR with nothing left on disk done, without the agent", () => {
		expect(decide({ prState: "merged", ...clean })).toEqual({
			kind: "verdict",
			status: "done",
			reason: "PR merged",
		});
		expect(decide({ prState: "merged", ...clean }, "pr-merged")).toMatchObject({
			kind: "verdict",
			status: "done",
		});
	});

	it("asks the agent about a merged PR with follow-up changes", () => {
		expect(
			decide({
				prState: "merged",
				hasChanges: true,
				hasUnpushedCommits: false,
			}),
		).toEqual({ kind: "ask-agent" });
	});

	it("keeps the verdict on a merge while the worktree is dirty or unread", () => {
		expect(
			decide(
				{ prState: "merged", hasChanges: true, hasUnpushedCommits: false },
				"pr-merged",
			),
		).toEqual({ kind: "keep" });
		expect(
			decide(
				{ prState: "merged", hasChanges: null, hasUnpushedCommits: null },
				"pr-merged",
			),
		).toEqual({ kind: "keep" });
	});

	it("calls an unmerged PR ongoing, without the agent", () => {
		for (const prState of ["open", "draft", "queued"] as const) {
			expect(decide({ prState, ...clean })).toMatchObject({
				kind: "verdict",
				status: "ongoing",
			});
		}
	});

	it("asks the agent when there is no PR or it was closed", () => {
		expect(decide({ prState: null, ...clean })).toEqual({ kind: "ask-agent" });
		expect(decide({ prState: "closed", ...clean })).toEqual({
			kind: "ask-agent",
		});
	});

	it("keeps the verdict when no agent can be asked", () => {
		expect(decide({ prState: null, ...clean }, "agent-stop", false)).toEqual({
			kind: "keep",
		});
	});
});
