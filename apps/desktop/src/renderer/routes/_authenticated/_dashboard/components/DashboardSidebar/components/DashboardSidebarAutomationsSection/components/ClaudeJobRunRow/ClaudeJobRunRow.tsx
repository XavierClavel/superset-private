import { useLingui } from "@lingui/react/macro";
import { i18n } from "@superset/i18n";
import { formatCompactRelativeTime } from "@superset/i18n/format";
import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { LuX } from "react-icons/lu";
import { useOpenClaudeJobRun } from "renderer/routes/_authenticated/_dashboard/hooks/useOpenClaudeJobRun";
import { CLAUDE_JOB_RUN_STATUS_META } from "renderer/routes/_authenticated/_dashboard/utils/claudeJobRunStatus";
import { STROKE_WIDTH } from "renderer/screens/main/components/WorkspaceSidebar/constants";
import { DashboardSidebarWorkspaceLeadIndicator } from "../../../DashboardSidebarWorkspaceLeadIndicator";
import type { SidebarClaudeJobRun } from "../../utils/sidebarClaudeJobRuns";

interface ClaudeJobRunRowProps {
	run: SidebarClaudeJobRun;
	readRun: (run: SidebarClaudeJobRun) => Promise<SidebarClaudeJobRun>;
	isRemoving: boolean;
	onRemove: () => void;
}

export function ClaudeJobRunRow({
	run,
	readRun,
	isRemoving,
	onRemove,
}: ClaudeJobRunRowProps) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const openRun = useOpenClaudeJobRun();
	const statusLabel = run.status
		? i18n._(CLAUDE_JOB_RUN_STATUS_META[run.status].label)
		: undefined;
	const isRemovable = run.chatIds.length > 0;

	const open = async () => {
		const current = await readRun(run);
		if (current.tmuxSession || current.harnessSessionId) {
			openRun.mutate({ ...current, jobName: current.job?.name ?? null });
		} else if (current.job) {
			void navigate({
				to: "/automations/$automationId",
				params: { automationId: current.job.id },
			});
		}
	};

	return (
		<div className="group/row flex h-7 items-center gap-1 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground">
			<button
				type="button"
				disabled={openRun.isPending || isRemoving}
				onClick={() => void open()}
				className="flex h-full min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
			>
				<span
					role="img"
					aria-label={statusLabel}
					aria-hidden={!statusLabel}
					title={statusLabel}
					className="flex size-4 shrink-0 items-center justify-center"
				>
					<DashboardSidebarWorkspaceLeadIndicator
						workspaceStatus={run.agentStatus}
						isCreatePending={false}
						pullRequestState={null}
					/>
				</span>
				<span className="min-w-0 flex-1 truncate">
					{run.job?.name ?? t({ message: "Automation run" })}
				</span>
				<span
					className={cn(
						"shrink-0 text-xs tabular-nums",
						isRemovable &&
							"group-focus-within/row:hidden group-hover/row:hidden",
					)}
				>
					{formatCompactRelativeTime(run.at)}
				</span>
			</button>
			{isRemovable && (
				<button
					type="button"
					onClick={onRemove}
					disabled={isRemoving}
					aria-label={t({ message: "Remove" })}
					className="hidden size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring group-focus-within/row:flex group-hover/row:flex"
				>
					<LuX className="size-3" strokeWidth={STROKE_WIDTH} />
				</button>
			)}
		</div>
	);
}
