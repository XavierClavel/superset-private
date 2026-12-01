import { useLingui } from "@lingui/react/macro";
import { formatTimer } from "@superset/i18n/format";
import { Bot, Eye, type LucideIcon, SquareTerminal } from "lucide-react";
import { useNow } from "renderer/hooks/useNow";
import type { BackgroundWorkItem } from "../../../../../../../../providers/DashboardSidebarWorkspaceStatusProvider";

const KIND_ICONS: Record<BackgroundWorkItem["kind"], LucideIcon> = {
	subagent: Bot,
	shell: SquareTerminal,
	monitor: Eye,
};

export function BackgroundWorkList({
	work,
}: {
	work: readonly BackgroundWorkItem[];
}) {
	const { t } = useLingui();
	const now = useNow().getTime();
	const kindLabels: Record<BackgroundWorkItem["kind"], string> = {
		subagent: t({ message: "Subagent" }),
		shell: t({ message: "Shell" }),
		monitor: t({ message: "Monitor", context: "background task type" }),
	};
	return (
		<ul className="mt-1 space-y-0.5">
			{work.map(({ kind, description, startedAtMs }, index) => {
				const Icon = KIND_ICONS[kind];
				return (
					<li
						// biome-ignore lint/suspicious/noArrayIndexKey: descriptions can repeat
						key={index}
						className="flex items-center gap-2"
					>
						<Icon
							aria-hidden="true"
							className="size-3 shrink-0 text-muted-foreground"
						/>
						<span className="sr-only">{kindLabels[kind]}</span>
						<span className="min-w-0 truncate">{description}</span>
						<span className="ml-auto shrink-0 text-muted-foreground/70 tabular-nums">
							{formatTimer(startedAtMs, now)}
						</span>
					</li>
				);
			})}
		</ul>
	);
}
