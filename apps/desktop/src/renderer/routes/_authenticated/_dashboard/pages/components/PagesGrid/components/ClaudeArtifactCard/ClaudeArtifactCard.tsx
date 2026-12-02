import { Trans, useLingui } from "@lingui/react/macro";
import type { ClaudeArtifact } from "@superset/agent-setup/claude-artifacts";
import { useFormat } from "@superset/i18n/react";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { claudeIcon } from "@superset/ui/icons/preset-icons";
import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import { Link2, MoreVertical } from "lucide-react";
import { useCopyToClipboard } from "renderer/hooks/useCopyToClipboard";
import { useNow } from "renderer/hooks/useNow";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { PageThumbnail } from "renderer/routes/_authenticated/_dashboard/components/PageThumbnail";
import { PageSourceLink, type PageSourceTarget } from "../PageSourceLink";

export function ClaudeArtifactCard({
	artifact,
	source,
}: {
	artifact: ClaudeArtifact;
	source: PageSourceTarget | null;
}) {
	const now = useNow(60_000);
	const { formatRelativeTime } = useFormat();
	const { t } = useLingui();
	const { copyToClipboard } = useCopyToClipboard();
	const openUrl = electronTrpc.external.openUrl.useMutation();

	const wasEdited = artifact.updatedAt - artifact.createdAt > 60_000;
	const timestamp = formatRelativeTime(
		wasEdited ? artifact.updatedAt : artifact.createdAt,
		now,
	);

	const copyLink = () =>
		toast.promise(copyToClipboard(artifact.url), {
			success: t({ message: "Link copied" }),
			error: t({ message: "Could not copy the link" }),
		});

	return (
		<div className="group relative flex flex-col rounded-lg border border-border bg-card transition-colors hover:border-muted-foreground/30">
			<div aria-hidden="true" className="overflow-hidden rounded-t-[7px]">
				<PageThumbnail src={null} />
			</div>

			<div className="flex flex-col gap-1 border-border/60 border-t px-3 py-2.5">
				<button
					type="button"
					onClick={() => openUrl.mutate(artifact.url)}
					className="min-w-0 text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
				>
					<span className="block truncate font-medium text-sm">
						{artifact.title}
					</span>
				</button>
				<span className="flex items-center gap-1.5 text-muted-foreground text-xs">
					<img
						src={claudeIcon}
						alt={t({ message: "Claude artifact" })}
						title={t({ message: "Claude artifact" })}
						className="size-3 shrink-0"
					/>
					<span aria-hidden="true">·</span>
					<span className="truncate">
						{wasEdited ? <Trans>Edited</Trans> : <Trans>Created</Trans>}{" "}
						{timestamp}
					</span>
					{source ? (
						<>
							<span aria-hidden="true">·</span>
							<PageSourceLink source={source} />
						</>
					) : null}
				</span>
			</div>

			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={t({
							message: `Actions for ${artifact.title}`,
						})}
						className={cn(
							"absolute top-2 right-2 size-7 bg-background/90 transition-opacity",
							"opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100",
						)}
					>
						<MoreVertical className="size-4" />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onSelect={() => void copyLink()}>
						<Link2 className="size-4" />
						<Trans>Copy link</Trans>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
