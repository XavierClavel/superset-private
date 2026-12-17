import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { isMissingProcedureError } from "@superset/shared/missing-procedure-error";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { ClaudeJobsStatus } from "lib/trpc/routers/claude-jobs/types";
import { useCallback, useMemo } from "react";
import { useWorkspaceEvent } from "renderer/hooks/host-service/useWorkspaceEvent";
import { useNow } from "renderer/hooks/useNow";
import { usePlanBackend } from "renderer/hooks/usePlanBackend";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { isClaudeJobsWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/claudeJobsWorkspace";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import {
	type SidebarClaudeJobRun,
	sidebarClaudeJobRuns,
} from "../../utils/sidebarClaudeJobRuns";

const STATUS_REFRESH_MS = 15_000;
const NOW_TICK_MS = 60_000;

export function useSidebarClaudeJobRuns() {
	const { t } = useLingui();
	const { workspaces } = useHostWorkspaces();
	const { machineId, activeHostUrl } = useLocalHostService();
	const workspaceId =
		workspaces.find(
			(workspace) =>
				workspace.hostId === machineId && isClaudeJobsWorkspace(workspace),
		)?.id ?? null;
	const enabled = workspaceId !== null && activeHostUrl !== null;

	const chatsQuery = useQuery({
		queryKey: ["claude-job-chats", activeHostUrl, workspaceId],
		enabled,
		queryFn: async () => {
			if (!workspaceId || !activeHostUrl) return null;
			const client = getHostServiceClientByUrl(activeHostUrl);
			const [chats, prompted] = await Promise.all([
				client.sessions.list.query({ workspaceId, limit: 200 }),
				client.sessions.prompted
					.query({ workspaceId })
					.catch((error: unknown) => {
						if (isMissingProcedureError(error)) return [];
						throw error;
					}),
			]);
			return { chats, prompted };
		},
	});
	useWorkspaceEvent(
		"chat:sessions-changed",
		workspaceId ?? "",
		() => void chatsQuery.refetch(),
		enabled,
	);

	const removeRun = useMutation({
		mutationFn: async (run: SidebarClaudeJobRun) => {
			if (!workspaceId || !activeHostUrl) return;
			const client = getHostServiceClientByUrl(activeHostUrl);
			await Promise.all(
				run.chatIds.map((sessionId) =>
					client.sessions.close.mutate({ workspaceId, sessionId }),
				),
			);
		},
		onSettled: () => chatsQuery.refetch(),
		onError: (error) =>
			toast.error(
				errorMessage(error, t({ message: "Couldn't remove the run" })),
			),
	});

	const hasPrompted = (chatsQuery.data?.prompted.length ?? 0) > 0;
	const usesClaudeJobs = usePlanBackend() === "local";
	const statusQuery = electronTrpc.claudeJobs.status.useQuery(undefined, {
		enabled: usesClaudeJobs || hasPrompted,
		refetchInterval: STATUS_REFRESH_MS,
	});
	const now = useNow(NOW_TICK_MS);

	// Only its chats tell that a run was removed, so wait for them.
	const isLoadingChats = enabled && chatsQuery.isPending;
	const listRuns = useCallback(
		(status: ClaudeJobsStatus | undefined) =>
			sidebarClaudeJobRuns({
				chats: chatsQuery.data?.chats ?? [],
				prompted: chatsQuery.data?.prompted ?? [],
				jobs: status?.state === "ready" ? status.jobs : [],
				now,
			}),
		[chatsQuery.data, now],
	);
	const runs = useMemo(
		() => (isLoadingChats ? [] : listRuns(statusQuery.data)),
		[isLoadingChats, listRuns, statusQuery.data],
	);

	/** The run as it is now: the list is as old as the last refresh, and a run may have ended since. */
	const readRun = async (
		run: SidebarClaudeJobRun,
	): Promise<SidebarClaudeJobRun> => {
		if (!run.isRunning) return run;
		const { data } = await statusQuery.refetch();
		return listRuns(data).find(({ id }) => id === run.id) ?? run;
	};

	return { runs, readRun, removeRun };
}
