import { useLingui } from "@lingui/react/macro";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import { DashboardSidebarSectionHeader } from "../DashboardSidebarSectionHeader";
import { ClaudeJobRunRow } from "./components/ClaudeJobRunRow";
import { useSidebarClaudeJobRuns } from "./hooks/useSidebarClaudeJobRuns";

/** Today's Claude Jobs runs, and the ones you continued in a chat. Hidden until there is one. */
export function DashboardSidebarAutomationsSection() {
	const { t } = useLingui();
	const { runs, readRun, removeRun } = useSidebarClaudeJobRuns();
	const isSectionCollapsed = useSidebarSectionsCollapseStore(
		(s) => s.collapsed.automations,
	);
	if (runs.length === 0) return null;
	return (
		<div className="mt-3 pb-1 first:mt-0">
			<DashboardSidebarSectionHeader
				label={t({ message: "Automations" })}
				section="automations"
			/>
			{!isSectionCollapsed && (
				<div className="flex flex-col gap-px px-2">
					{runs.map((run) => (
						<ClaudeJobRunRow
							key={run.id}
							run={run}
							readRun={readRun}
							isRemoving={
								removeRun.isPending && removeRun.variables?.id === run.id
							}
							onRemove={() => removeRun.mutate(run)}
						/>
					))}
				</div>
			)}
		</div>
	);
}
