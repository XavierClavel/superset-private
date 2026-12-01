import { Database } from "bun:sqlite";
import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path, { resolve } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import type { HostDb } from "../db";
import * as schema from "../db/schema";
import { terminalAgentBindings, terminalSessions } from "../db/schema";
import { SqliteTerminalAgentBindingPersistence } from "./persistence";
import { restoreBackgroundTasks } from "./refresh-background-tasks";
import { TerminalAgentStore } from "./store";

const MIGRATIONS_FOLDER = resolve(import.meta.dir, "../../drizzle");

const dirs: string[] = [];

afterEach(() => {
	for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
});

function createTestDb(): HostDb {
	const db = drizzle(new Database(":memory:"), { schema });
	migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
	return db as unknown as HostDb;
}

function transcriptWithShell(taskId: string): string {
	const dir = mkdtempSync(path.join(tmpdir(), "restore-bg-"));
	dirs.push(dir);
	const file = path.join(dir, "session.jsonl");
	writeFileSync(
		file,
		`${JSON.stringify({
			type: "user",
			message: { content: [{ type: "tool_result", tool_use_id: "u1" }] },
			toolUseResult: { backgroundTaskId: taskId },
		})}\n`,
	);
	return file;
}

function seedClaudeTerminal(
	db: HostDb,
	terminal: { id: string; status: string; transcriptPath: string },
) {
	db.insert(terminalSessions)
		.values({
			id: terminal.id,
			status: terminal.status,
			originWorkspaceId: "ws-1",
			createdAt: 1,
		})
		.run();
	db.insert(terminalAgentBindings)
		.values({
			terminalId: terminal.id,
			workspaceId: "ws-1",
			agentId: "claude",
			agentSessionId: `session-${terminal.id}`,
			startedAt: 1,
			lastEventAt: 2,
			lastEventType: "Stop",
			transcriptPath: terminal.transcriptPath,
		})
		.run();
}

describe("restoreBackgroundTasks", () => {
	it("reads back the background tasks of live agents when the host starts", async () => {
		const db = createTestDb();
		seedClaudeTerminal(db, {
			id: "t-live",
			status: "active",
			transcriptPath: transcriptWithShell("b-live"),
		});
		seedClaudeTerminal(db, {
			id: "t-exited",
			status: "exited",
			transcriptPath: transcriptWithShell("b-exited"),
		});
		const persistence = new SqliteTerminalAgentBindingPersistence(db);
		const terminalAgentStore = new TerminalAgentStore(persistence);
		const broadcasts: string[] = [];

		await restoreBackgroundTasks(
			{
				terminalAgentStore,
				eventBus: {
					broadcastAgentBindingsChanged: ({ workspaceId }) => {
						broadcasts.push(workspaceId);
					},
				},
			},
			persistence,
		);

		expect(
			terminalAgentStore
				.list()
				.flatMap((binding) => binding.backgroundTasks ?? [])
				.map((task) => task.id),
		).toEqual(["b-live"]);
		expect(broadcasts).toEqual(["ws-1"]);
	});
});
