import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { useState } from "react";

interface PullRequestChatStarterProps {
	disabled: boolean;
	onSend: (prompt: string) => void;
}

/** The first message, before the chat has a workspace to run in. */
export function PullRequestChatStarter({
	disabled,
	onSend,
}: PullRequestChatStarterProps) {
	const { t } = useLingui();
	const [draft, setDraft] = useState("");
	const prompt = draft.trim();
	const send = () => {
		if (!prompt || disabled) return;
		onSend(prompt);
		setDraft("");
	};

	return (
		<div className="flex flex-col gap-2">
			<Textarea
				value={draft}
				onChange={(event) => setDraft(event.target.value)}
				onKeyDown={(event) => {
					if (event.key === "Enter" && !event.shiftKey) {
						event.preventDefault();
						send();
					}
				}}
				placeholder={t({ message: "Ask anything about this pull request…" })}
				aria-label={t({ message: "Message the agent about this pull request" })}
				disabled={disabled}
				className="min-h-20 resize-none text-sm"
			/>
			<div className="flex justify-end">
				<Button size="sm" disabled={disabled || !prompt} onClick={send}>
					<Trans>Send</Trans>
				</Button>
			</div>
		</div>
	);
}
