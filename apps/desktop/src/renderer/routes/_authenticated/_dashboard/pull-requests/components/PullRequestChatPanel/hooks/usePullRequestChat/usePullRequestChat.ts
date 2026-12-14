import { useLingui } from "@lingui/react/macro";
import { acpHarnessForPreset } from "@superset/chat/core";
import { errorMessage } from "@superset/i18n/errors";
import { resolveAgentLaunchPresetId } from "@superset/shared/agent-models";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { HostShapedWorkspace } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { useAgentConfigs } from "renderer/hooks/useAgentConfigs";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useWorkspaceCreates } from "renderer/stores/workspace-creates";
import {
	type PullRequestChat,
	usePullRequestChatStore,
	withPrompt,
} from "../../../../stores/pullRequestChatStore";

export interface PullRequestChatTarget {
	projectId: string;
	hostId: string;
	hostUrl: string;
	prNumber: number;
}

export interface PullRequestChatState {
	chatKey: string | null;
	chat: PullRequestChat | null;
	/** The chat's workspace once the host lists it. */
	workspace: HostShapedWorkspace | null;
	/** No agent on the host can run as a chat. */
	hasNoChatAgent: boolean;
	isStarting: boolean;
	send: (prompt: string) => void;
}

function pullRequestChatKey(target: PullRequestChatTarget): string {
	return `${target.hostId}:${target.projectId}:${target.prNumber}`;
}

/**
 * A chat about one pull request, run in the workspace checked out on it.
 * The first prompt picks that workspace, or creates it when there is none.
 */
export function usePullRequestChat(
	target: PullRequestChatTarget | null,
): PullRequestChatState {
	const { t } = useLingui();
	const queryClient = useQueryClient();
	const chatKey = target ? pullRequestChatKey(target) : null;
	const chat = usePullRequestChatStore((state) =>
		chatKey ? (state.chats[chatKey] ?? null) : null,
	);
	const setChat = usePullRequestChatStore((state) => state.setChat);
	const updateChatData = usePullRequestChatStore(
		(state) => state.updateChatData,
	);
	const { workspaces } = useHostWorkspaces();
	const workspace = chat
		? (workspaces.find((candidate) => candidate.id === chat.workspaceId) ??
			null)
		: null;
	const { data: agentConfigs, isLoading: agentsLoading } = useAgentConfigs(
		target?.hostUrl ?? null,
	);
	const chatPresetId =
		(agentConfigs ?? [])
			.map((config) =>
				resolveAgentLaunchPresetId(config.presetId, config.command),
			)
			.find((presetId) => acpHarnessForPreset(presetId)) ?? null;

	const linkedWorkspaceQuery = {
		queryKey: [
			"pullRequests",
			"linkedWorkspace",
			target?.projectId,
			target?.hostUrl,
			target?.prNumber,
		],
		queryFn: () =>
			target
				? getHostServiceClientByUrl(
						target.hostUrl,
					).pullRequests.getLinkedWorkspace.query({
						projectId: target.projectId,
						prNumber: target.prNumber,
					})
				: null,
		staleTime: 30_000,
	};
	useQuery({ ...linkedWorkspaceQuery, enabled: target !== null });
	const { submit: submitWorkspaceCreate } = useWorkspaceCreates();

	const resolveWorkspaceId = async (
		current: PullRequestChatTarget,
	): Promise<string> => {
		const linked = (await queryClient.fetchQuery(linkedWorkspaceQuery))
			?.workspaceId;
		if (linked) return linked;
		const { completed } = submitWorkspaceCreate({
			hostId: current.hostId,
			snapshot: {
				id: crypto.randomUUID(),
				projectId: current.projectId,
				pr: current.prNumber,
			},
		});
		const outcome = await completed;
		if (!outcome.ok) throw new Error(outcome.error);
		void queryClient.invalidateQueries({
			queryKey: linkedWorkspaceQuery.queryKey,
		});
		return outcome.workspaceId;
	};

	const mutation = useMutation({
		mutationFn: async (prompt: string) => {
			if (!target || !chatKey) {
				throw new Error(
					t({ message: "This pull request has no host to act through" }),
				);
			}
			if (chat) {
				updateChatData(chatKey, withPrompt(chat.data, prompt));
				return;
			}
			if (!chatPresetId) {
				throw new Error(
					t({ message: "No agent on this host can run as a chat." }),
				);
			}
			const workspaceId = await resolveWorkspaceId(target);
			setChat(chatKey, {
				workspaceId,
				data: withPrompt(
					{
						terminalId: crypto.randomUUID(),
						sessionId: null,
						agent: { id: chatPresetId },
					},
					prompt,
				),
			});
		},
		onError: (error) => {
			toast.error(t({ message: "Couldn't start the chat" }), {
				description: errorMessage(error),
			});
		},
	});

	return {
		chatKey,
		chat,
		workspace,
		hasNoChatAgent: !agentsLoading && chatPresetId === null,
		isStarting: mutation.isPending,
		send: mutation.mutate,
	};
}
