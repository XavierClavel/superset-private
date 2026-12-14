import { describe, expect, test } from "bun:test";
import { groupPullRequestStacks } from "./groupPullRequestStacks";

function pr(
	prNumber: number,
	headRefName: string | null,
	baseRefName: string | null | undefined,
	overrides: { projectId?: string; state?: "open" | "closed" | "merged" } = {},
) {
	return {
		projectId: overrides.projectId ?? "p",
		prNumber,
		state: overrides.state ?? "open",
		headRefName,
		baseRefName,
	};
}

function numbers(entries: ReturnType<typeof groupPullRequestStacks>) {
	return entries.map((entry) =>
		entry.kind === "single"
			? entry.row.prNumber
			: entry.layers.map((layer) => layer.prNumber),
	);
}

describe("groupPullRequestStacks", () => {
	test("groups a chain top-down where its first layer appears in the list", () => {
		const rows = [
			pr(9, "solo", "main"),
			pr(2, "middle", "bottom"),
			pr(1, "bottom", "main"),
			pr(3, "top", "middle"),
		];
		expect(numbers(groupPullRequestStacks(rows))).toEqual([9, [3, 2, 1]]);
	});

	test("keys a stack by its trunk-most layer", () => {
		const [stack] = groupPullRequestStacks([
			pr(2, "top", "bottom"),
			pr(1, "bottom", "main"),
		]);
		expect(stack).toMatchObject({ kind: "stack", key: "p:1" });
	});

	test("keeps rows flat when the host sends no base branch", () => {
		const rows = [pr(2, "top", undefined), pr(1, "bottom", undefined)];
		expect(numbers(groupPullRequestStacks(rows))).toEqual([2, 1]);
	});

	test("does not link branches across projects", () => {
		const rows = [
			pr(2, "top", "bottom", { projectId: "a" }),
			pr(1, "bottom", "main", { projectId: "b" }),
		];
		expect(numbers(groupPullRequestStacks(rows))).toEqual([2, 1]);
	});

	test("does not stack on a closed or merged pull request", () => {
		const rows = [
			pr(2, "top", "bottom"),
			pr(1, "bottom", "main", { state: "merged" }),
		];
		expect(numbers(groupPullRequestStacks(rows))).toEqual([2, 1]);
	});

	test("puts every branch of a forked stack in the same group", () => {
		const rows = [
			pr(3, "right", "bottom"),
			pr(2, "left", "bottom"),
			pr(1, "bottom", "main"),
		];
		expect(numbers(groupPullRequestStacks(rows))).toEqual([[2, 3, 1]]);
	});

	test("survives branches that target each other", () => {
		const rows = [pr(1, "a", "b"), pr(2, "b", "a")];
		const entries = groupPullRequestStacks(rows);
		expect(
			entries.flatMap((entry) =>
				entry.kind === "single" ? [entry.row] : entry.layers,
			),
		).toHaveLength(2);
	});
});
