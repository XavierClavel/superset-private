import { describe, expect, it } from "bun:test";
import { getProjectStatus } from "./getProjectStatus";

describe("getProjectStatus", () => {
	it("is null when no workspace has a status", () => {
		expect(getProjectStatus([])).toBeNull();
		expect(
			getProjectStatus([{ status: null, isUnread: false, isWaiting: false }]),
		).toBeNull();
	});

	it("is working when a workspace works and nothing asks for the user", () => {
		expect(
			getProjectStatus([
				{ status: null, isUnread: false, isWaiting: false },
				{ status: "working", isUnread: false, isWaiting: false },
			]),
		).toBe("working");
	});

	it("puts a status that asks for the user above working", () => {
		expect(
			getProjectStatus([
				{ status: "working", isUnread: true, isWaiting: false },
			]),
		).toBe("review");
		expect(
			getProjectStatus([
				{ status: "working", isUnread: false, isWaiting: false },
				{ status: "review", isUnread: true, isWaiting: false },
			]),
		).toBe("review");
	});

	it("picks the highest-priority attention status across workspaces", () => {
		expect(
			getProjectStatus([
				{ status: "review", isUnread: true, isWaiting: false },
				{ status: "permission", isUnread: false, isWaiting: false },
				{ status: "failed", isUnread: true, isWaiting: false },
			]),
		).toBe("permission");
	});

	it("counts a waiting workspace as waiting, below every other status", () => {
		const waiting = {
			status: "review",
			isUnread: true,
			isWaiting: true,
		} as const;
		const looping = {
			status: "working",
			isUnread: false,
			isWaiting: true,
		} as const;
		expect(getProjectStatus([waiting])).toBe("waiting");
		expect(getProjectStatus([looping])).toBe("waiting");
		expect(
			getProjectStatus([
				waiting,
				{ status: "working", isUnread: false, isWaiting: false },
			]),
		).toBe("working");
		expect(
			getProjectStatus([
				waiting,
				{ status: "review", isUnread: true, isWaiting: false },
			]),
		).toBe("review");
	});
});
