import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { HiXMark } from "react-icons/hi2";
import { WorkspaceProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import type { PullRequestDetail } from "../../hooks/usePullRequestDetail";
import { PullRequestChatQuickActions } from "./components/PullRequestChatQuickActions";
import { PullRequestChatSession } from "./components/PullRequestChatSession";
import { PullRequestChatStarter } from "./components/PullRequestChatStarter";
import {
	type PullRequestChatTarget,
	usePullRequestChat,
} from "./hooks/usePullRequestChat";
import {
	buildReviewPullRequestPrompt,
	buildSummarizePullRequestPrompt,
} from "./utils/buildPullRequestChatPrompts";

interface PullRequestChatPanelProps {
	target: PullRequestChatTarget | null;
	detail: Pick<
		PullRequestDetail,
		"number" | "title" | "url" | "head" | "base"
	> | null;
	onClose: () => void;
}

export function PullRequestChatPanel({
	target,
	detail,
	onClose,
}: PullRequestChatPanelProps) {
	const { t } = useLingui();
	const { chatKey, chat, workspace, hasNoChatAgent, isStarting, send } =
		usePullRequestChat(target);
	const canSend = target !== null && !hasNoChatAgent && !isStarting;

	return (
		<aside
			className="flex h-full min-h-0 flex-col border-l border-border bg-background"
			aria-label={t({ message: "Pull request chat" })}
		>
			<div className="flex shrink-0 flex-col gap-2 border-b border-border px-3 py-2">
				<div className="flex items-center justify-between gap-2">
					<span className="text-sm font-medium">
						<Trans>Chat</Trans>
					</span>
					<Button
						variant="ghost"
						size="icon-xs"
						onClick={onClose}
						aria-label={t({ message: "Close the chat" })}
					>
						<HiXMark className="size-3.5" />
					</Button>
				</div>
				<PullRequestChatQuickActions
					disabled={!canSend || detail === null}
					onReview={() => detail && send(buildReviewPullRequestPrompt(detail))}
					onSummarize={() =>
						detail && send(buildSummarizePullRequestPrompt(detail))
					}
				/>
			</div>
			<div className="flex min-h-0 flex-1 flex-col">
				{chat && chatKey && workspace ? (
					<WorkspaceProvider workspace={workspace}>
						<PullRequestChatSession
							chatKey={chatKey}
							workspaceId={workspace.id}
							data={chat.data}
						/>
					</WorkspaceProvider>
				) : (
					<div className="flex flex-col gap-3 p-3 text-sm text-muted-foreground">
						{target === null ? (
							<span>
								<Trans>
									This pull request has no project on a host, so no agent can
									read it.
								</Trans>
							</span>
						) : hasNoChatAgent ? (
							<span>
								<Trans>No agent on this host can run as a chat.</Trans>
							</span>
						) : isStarting || chat ? (
							<span>
								<Trans>Preparing a workspace on this pull request…</Trans>
							</span>
						) : (
							<>
								<span className="text-wrap-pretty">
									<Trans>
										Ask an agent about this pull request. It works in a
										workspace checked out on the PR, created on your first
										message if none exists.
									</Trans>
								</span>
								<PullRequestChatStarter disabled={!canSend} onSend={send} />
							</>
						)}
					</div>
				)}
			</div>
		</aside>
	);
}
