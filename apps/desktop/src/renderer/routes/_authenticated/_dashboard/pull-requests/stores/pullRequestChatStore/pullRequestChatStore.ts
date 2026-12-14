import type { ChatPaneData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { create } from "zustand";

/** Chats kept for the PRs visited last; older ones stay in their workspace. */
export const MAX_PULL_REQUEST_CHATS = 20;

export interface PullRequestChat {
	workspaceId: string;
	data: ChatPaneData;
}

type PullRequestChats = Readonly<Record<string, PullRequestChat>>;

interface PullRequestChatState {
	isOpen: boolean;
	chats: PullRequestChats;
	toggleOpen: () => void;
	open: () => void;
	setChat: (key: string, chat: PullRequestChat) => void;
	updateChatData: (key: string, data: ChatPaneData) => void;
}

export function withChat(
	chats: PullRequestChats,
	key: string,
	chat: PullRequestChat,
): PullRequestChats {
	const { [key]: _previous, ...rest } = chats;
	const kept = Object.entries(rest).slice(-(MAX_PULL_REQUEST_CHATS - 1));
	return { ...Object.fromEntries(kept), [key]: chat };
}

/** Sends `text` now when the chat has nothing waiting, else after what waits. */
export function withPrompt(data: ChatPaneData, text: string): ChatPaneData {
	if (!data.pendingPrompt && !data.queuedPrompts?.length) {
		return { ...data, pendingPrompt: text };
	}
	return {
		...data,
		queuedPrompts: [...(data.queuedPrompts ?? []), [{ type: "text", text }]],
	};
}

export const usePullRequestChatStore = create<PullRequestChatState>()(
	(set) => ({
		isOpen: false,
		chats: {},
		toggleOpen: () => set((state) => ({ isOpen: !state.isOpen })),
		open: () => set({ isOpen: true }),
		setChat: (key, chat) =>
			set((state) => ({ chats: withChat(state.chats, key, chat) })),
		updateChatData: (key, data) =>
			set((state) => {
				const chat = state.chats[key];
				if (!chat) return state;
				return { chats: { ...state.chats, [key]: { ...chat, data } } };
			}),
	}),
);
