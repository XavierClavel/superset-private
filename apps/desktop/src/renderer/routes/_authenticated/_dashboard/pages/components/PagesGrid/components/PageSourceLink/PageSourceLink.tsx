import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";

export interface PageSourceTarget {
	workspaceId: string;
	workspaceName: string;
	terminalId: string | null;
}

export function PageSourceLink({ source }: { source: PageSourceTarget }) {
	const navigate = useNavigate();
	const { t } = useLingui();
	const { workspaceId, workspaceName, terminalId } = source;

	return (
		<button
			type="button"
			onClick={(event) => {
				event.stopPropagation();
				void navigateToWorkspace(
					workspaceId,
					navigate,
					terminalId
						? {
								search: {
									terminalId,
									focusRequestId: crypto.randomUUID(),
								},
							}
						: undefined,
				);
			}}
			title={
				terminalId
					? t({ message: "Open the session it was published from" })
					: t({ message: "Open the workspace it was published from" })
			}
			className="relative z-10 min-w-0 truncate hover:text-foreground hover:underline"
		>
			{workspaceName}
		</button>
	);
}
