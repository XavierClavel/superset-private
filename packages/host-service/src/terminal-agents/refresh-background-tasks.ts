import type { EventBus } from "../events";
import type { SqliteTerminalAgentBindingPersistence } from "./persistence";
import type { TerminalAgentStore } from "./store";

interface Host {
	terminalAgentStore: TerminalAgentStore;
	eventBus: Pick<EventBus, "broadcastAgentBindingsChanged">;
}

/** Re-read a terminal's background tasks and tell renderers when they changed. */
export function refreshBackgroundTasks(
	host: Host,
	terminal: { terminalId: string; workspaceId: string; transcriptPath: string },
): Promise<void> {
	return host.terminalAgentStore
		.refreshBackgroundTasks(terminal.terminalId, terminal.transcriptPath)
		.then((changed) => {
			if (!changed) return;
			host.eventBus.broadcastAgentBindingsChanged({
				workspaceId: terminal.workspaceId,
				occurredAt: Date.now(),
			});
		})
		.catch(() => {});
}

/**
 * The store keeps background tasks in memory only, so a host that starts
 * reads them back from the transcript of every live agent.
 */
export async function restoreBackgroundTasks(
	host: Host,
	persistence: Pick<
		SqliteTerminalAgentBindingPersistence,
		"listLiveTranscripts"
	>,
): Promise<void> {
	await Promise.all(
		persistence
			.listLiveTranscripts()
			.map((terminal) => refreshBackgroundTasks(host, terminal)),
	);
}
