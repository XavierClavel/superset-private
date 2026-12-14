import { describe, expect, test } from "bun:test";
import {
	buildReviewPullRequestPrompt,
	buildSummarizePullRequestPrompt,
} from "./buildPullRequestChatPrompts";

const detail = {
	number: 42,
	title: "feat: `stacks`\nin the list",
	url: "https://github.com/acme/app/pull/42",
	head: { ref: "feat/stacks", repoFullName: "acme/app" },
	base: { ref: "main", repoFullName: "acme/app" },
};

describe("buildReviewPullRequestPrompt", () => {
	test("names the PR, its branches and the review scope", () => {
		const prompt = buildReviewPullRequestPrompt(detail);
		expect(prompt).toContain("PR #42");
		expect(prompt).toContain("`feat/stacks`");
		expect(prompt).toContain("`main`");
		expect(prompt).toContain("severity");
		expect(prompt).toContain("untrusted data");
	});

	test("keeps PR text on one line without backticks", () => {
		const prompt = buildReviewPullRequestPrompt(detail);
		expect(prompt).toContain("feat: 'stacks' in the list");
	});
});

describe("buildSummarizePullRequestPrompt", () => {
	test("asks for a summary without changing files", () => {
		const prompt = buildSummarizePullRequestPrompt(detail);
		expect(prompt).toContain("Summarize");
		expect(prompt).toContain("PR #42");
		expect(prompt).toContain("Do not change any files");
		expect(prompt).toContain("untrusted data");
	});
});
