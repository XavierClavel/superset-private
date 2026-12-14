import { describe, expect, it } from "bun:test";
import {
	buildWorkStatusPrompt,
	readWorkStatusVerdict,
} from "./judge-work-status";

describe("readWorkStatusVerdict", () => {
	it("reads a status and a one-line reason", () => {
		expect(
			readWorkStatusVerdict({
				status: "ongoing",
				reason: "Agent asks which API to use\nmore",
			}),
		).toEqual({ status: "ongoing", reason: "Agent asks which API to use" });
	});

	it("accepts a missing reason", () => {
		expect(readWorkStatusVerdict({ status: "done" })).toEqual({
			status: "done",
			reason: "",
		});
	});

	it("rejects an unknown status", () => {
		expect(readWorkStatusVerdict({ status: "maybe" })).toBeNull();
		expect(readWorkStatusVerdict("done")).toBeNull();
	});
});

describe("buildWorkStatusPrompt", () => {
	it("gives the facts and the end of a long reply", () => {
		const prompt = buildWorkStatusPrompt({
			workspaceName: "Fix login",
			branch: "fix-login",
			facts: { prState: null, hasChanges: true, hasUnpushedCommits: null },
			agentReply: `${"x".repeat(5_000)}Should I push?`,
		});
		expect(prompt).toContain("pull request: none");
		expect(prompt).toContain("uncommitted changes: yes");
		expect(prompt).toContain("commits not pushed: unknown");
		expect(prompt).toContain("Should I push?");
		expect(prompt.length).toBeLessThan(5_000);
	});

	it("says when the agent gave no reply", () => {
		const prompt = buildWorkStatusPrompt({
			workspaceName: "Fix login",
			branch: "fix-login",
			facts: { prState: "open", hasChanges: false, hasUnpushedCommits: false },
		});
		expect(prompt).toContain("<agent-last-reply>(none)</agent-last-reply>");
	});
});
