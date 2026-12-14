import { useEffect, useMemo, useRef } from "react";
import { useSidebarWorkspaceStatuses } from "../../providers/DashboardSidebarWorkspaceStatusProvider";
import {
	type ActiveWorkSignals,
	activeWorkSignalsKey,
	collectActiveWorkSignals,
} from "../../utils/filterDashboardSidebarByActiveWork";

interface DashboardSidebarActiveWorkReporterProps {
	openWorkspaceId: string | null;
	onChange: (signals: ActiveWorkSignals) => void;
}

/**
 * Statuses live in DashboardSidebarWorkspaceStatusProvider, below the
 * component that filters the Projects list, so this reports them back up.
 */
export function DashboardSidebarActiveWorkReporter({
	openWorkspaceId,
	onChange,
}: DashboardSidebarActiveWorkReporterProps) {
	const statuses = useSidebarWorkspaceStatuses();
	const signals = useMemo(
		() => collectActiveWorkSignals(statuses, openWorkspaceId),
		[statuses, openWorkspaceId],
	);
	const reportedKeyRef = useRef<string | null>(null);
	useEffect(() => {
		const key = activeWorkSignalsKey(signals);
		if (reportedKeyRef.current === key) return;
		reportedKeyRef.current = key;
		onChange(signals);
	}, [signals, onChange]);
	return null;
}
