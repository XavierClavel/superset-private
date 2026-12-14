import { useMemo } from "react";
import { AcpChatPane } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatPane/components/AcpChatPane";
import {
	pendingChatPrompts,
	prependChatPrompts,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatPane/utils/pendingChatPrompts";
import { restartedChatPaneData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatPane/utils/restartedChatPaneData";
import { sessionInfoPaneData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatPane/utils/sessionInfoPaneData";
import type { ChatPaneData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { usePullRequestChatStore } from "../../../../stores/pullRequestChatStore";

interface PullRequestChatSessionProps {
	chatKey: string;
	workspaceId: string;
	data: ChatPaneData;
}

/** The workspace chat pane, with its pane state kept in the PR chat store. */
export function PullRequestChatSession({
	chatKey,
	workspaceId,
	data,
}: PullRequestChatSessionProps) {
	const updateChatData = usePullRequestChatStore(
		(state) => state.updateChatData,
	);
	const latest = (): ChatPaneData =>
		usePullRequestChatStore.getState().chats[chatKey]?.data ?? data;
	const update = (next: ChatPaneData) => updateChatData(chatKey, next);

	const { pendingPrompt, pendingAttachments, queuedPrompts } = data;
	const pendingPrompts = useMemo(
		() =>
			pendingChatPrompts({ pendingPrompt, pendingAttachments, queuedPrompts }),
		[pendingPrompt, pendingAttachments, queuedPrompts],
	);

	return (
		<AcpChatPane
			key={`${data.terminalId}:${data.agent?.id}`}
			agent={data.agent}
			isActive
			sessionId={data.sessionId}
			terminalId={data.terminalId}
			workspaceId={workspaceId}
			pendingPrompts={pendingPrompts}
			modelId={data.chatModelId}
			effortId={data.chatEffortId}
			modeId={data.chatModeId}
			onPendingPromptsSent={() => {
				const {
					pendingPrompt: _sent,
					pendingAttachments: _attached,
					queuedPrompts: _queued,
					...rest
				} = latest();
				update(rest);
			}}
			onQueuePrompt={(content) => {
				const current = latest();
				update({
					...current,
					queuedPrompts: [...(current.queuedPrompts ?? []), content],
				});
			}}
			onRestoreQueuedPrompts={(prompts) =>
				update(prependChatPrompts(latest(), prompts))
			}
			onSessionCreated={(sessionId, pending) =>
				update({
					...latest(),
					sessionId,
					...(pending ? { pendingPrompt: pending } : {}),
				})
			}
			onSessionInfo={(info) => {
				const next = sessionInfoPaneData(latest(), info);
				if (next) update(next);
			}}
			onModeChange={(chatModeId) => update({ ...latest(), chatModeId })}
			onSwitchAgent={({ presetId, model, modeId, handoffPrompt }) =>
				update(
					restartedChatPaneData(latest(), {
						agent: { id: presetId },
						...(model ? { chatModelId: model.id } : {}),
						...(modeId ? { chatModeId: modeId } : {}),
						...(handoffPrompt ? { pendingPrompt: handoffPrompt } : {}),
					}),
				)
			}
			onRewound={(prompt) => {
				const { agent, chatModelId, chatEffortId, chatModeId } = latest();
				update(
					restartedChatPaneData(latest(), {
						...(agent ? { agent: { id: agent.id } } : {}),
						...(chatModelId ? { chatModelId } : {}),
						...(chatEffortId ? { chatEffortId } : {}),
						...(chatModeId ? { chatModeId } : {}),
						pendingPrompt: prompt,
					}),
				);
			}}
		/>
	);
}
