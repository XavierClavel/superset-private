import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";

interface PullRequestChatQuickActionsProps {
	disabled: boolean;
	onReview: () => void;
	onSummarize: () => void;
}

export function PullRequestChatQuickActions({
	disabled,
	onReview,
	onSummarize,
}: PullRequestChatQuickActionsProps) {
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<Button
				variant="outline"
				size="xs"
				disabled={disabled}
				onClick={onReview}
			>
				<Trans>Review the PR</Trans>
			</Button>
			<Button
				variant="outline"
				size="xs"
				disabled={disabled}
				onClick={onSummarize}
			>
				<Trans>Summarize changes</Trans>
			</Button>
		</div>
	);
}
