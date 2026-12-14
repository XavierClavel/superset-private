import { describe, expect, test } from "bun:test";
import {
	MAX_PULL_REQUEST_CHATS,
	type PullRequestChat,
	withChat,
	withPrompt,
} from "./pullRequestChatStore";

function chat(workspaceId: string): PullRequestChat {
	return {
		workspaceId,
		data: { terminalId: "t", sessionId: null, agent: { id: "claude" } },
	};
}

describe("withChat", () => {
	test("drops the oldest chat past the limit and keeps the newest last", () => {
		let chats = {};
		for (let index = 0; index <= MAX_PULL_REQUEST_CHATS; index++) {
			chats = withChat(chats, `pr-${index}`, chat(`ws-${index}`));
		}
		const keys = Object.keys(chats);
		expect(keys).toHaveLength(MAX_PULL_REQUEST_CHATS);
		expect(keys).not.toContain("pr-0");
		expect(keys.at(-1)).toBe(`pr-${MAX_PULL_REQUEST_CHATS}`);
	});

	test("moves a replaced chat to the end", () => {
		const chats = withChat(
			withChat(withChat({}, "a", chat("1")), "b", chat("2")),
			"a",
			chat("3"),
		);
		expect(Object.keys(chats)).toEqual(["b", "a"]);
		expect(chats.a?.workspaceId).toBe("3");
	});
});

describe("withPrompt", () => {
	test("sends the prompt now when nothing waits", () => {
		expect(withPrompt(chat("1").data, "Review").pendingPrompt).toBe("Review");
	});

	test("queues the prompt behind a waiting one", () => {
		const data = withPrompt(withPrompt(chat("1").data, "first"), "second");
		expect(data.pendingPrompt).toBe("first");
		expect(data.queuedPrompts).toEqual([[{ type: "text", text: "second" }]]);
	});
});
