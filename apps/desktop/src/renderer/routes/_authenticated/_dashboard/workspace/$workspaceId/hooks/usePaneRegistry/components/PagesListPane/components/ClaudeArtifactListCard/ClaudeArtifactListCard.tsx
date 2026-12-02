import { useLingui } from "@lingui/react/macro";
import type { ClaudeArtifact } from "@superset/agent-setup/claude-artifacts";
import { useFormat } from "@superset/i18n/react";
import { claudeIcon } from "@superset/ui/icons/preset-icons";
import { useNow } from "renderer/hooks/useNow";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { PageThumbnail } from "renderer/routes/_authenticated/_dashboard/components/PageThumbnail";

export function ClaudeArtifactListCard({
	artifact,
}: {
	artifact: ClaudeArtifact;
}) {
	const now = useNow(60_000);
	const { t } = useLingui();
	const { formatCompactRelativeTime } = useFormat();
	const openUrl = electronTrpc.external.openUrl.useMutation();

	return (
		<button
			type="button"
			onClick={() => openUrl.mutate(artifact.url)}
			title={artifact.title}
			className="group flex flex-col overflow-hidden rounded-md border border-border/60 text-left outline-none transition-colors hover:border-border focus-visible:ring-1 focus-visible:ring-ring"
		>
			<PageThumbnail src={null} />
			<div className="flex items-center gap-1.5 border-border/60 border-t px-2 py-1.5 transition-colors group-hover:bg-accent/40">
				<span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
					{artifact.title}
				</span>
				<img
					src={claudeIcon}
					alt={t({ message: "Claude artifact" })}
					title={t({ message: "Claude artifact" })}
					className="size-3 shrink-0"
				/>
				<span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
					{formatCompactRelativeTime(artifact.updatedAt, now)}
				</span>
			</div>
		</button>
	);
}
