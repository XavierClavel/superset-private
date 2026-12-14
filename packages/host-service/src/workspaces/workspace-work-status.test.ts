import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import type { HostDb } from "../db";
import * as schema from "../db/schema";
import type { EventBus } from "../events";
import type { WorkspaceChangedMessage } from "../events/types";
import {
	archiveLocalWorkspace,
	getLocalWorkspace,
	insertLocalWorkspace,
	setLocalWorkspaceWorkStatus,
} from "./local-workspace-store";

const MIGRATIONS_FOLDER = resolve(import.meta.dir, "../../drizzle");
const WORKSPACE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function setup() {
	const sqlite = new Database(":memory:");
	sqlite.run("PRAGMA foreign_keys = ON");
	const sqliteDb = drizzle(sqlite, { schema });
	migrate(sqliteDb, { migrationsFolder: MIGRATIONS_FOLDER });
	const db = sqliteDb as unknown as HostDb;
	const messages: WorkspaceChangedMessage[] = [];
	const eventBus = {
		broadcastWorkspaceChanged: (
			message: Omit<WorkspaceChangedMessage, "type">,
		) => {
			messages.push({ type: "workspace:changed", ...message });
		},
	} as unknown as EventBus;
	insertLocalWorkspace(
		{ db, eventBus },
		{
			id: WORKSPACE_ID,
			projectId: null,
			worktreePath: `/tmp/${WORKSPACE_ID}`,
			branch: "feature",
			name: "feature",
		},
	);
	messages.length = 0;
	return { ctx: { db, eventBus }, db, messages };
}

describe("setLocalWorkspaceWorkStatus", () => {
	it("starts unjudged", () => {
		const { db } = setup();
		expect(getLocalWorkspace(db, WORKSPACE_ID)?.workStatus).toBeNull();
	});

	it("stores the verdict and broadcasts it in the snapshot", () => {
		const { ctx, db, messages } = setup();
		const verdict = {
			status: "ongoing",
			reason: "Question pending",
			at: 42,
		} as const;
		expect(setLocalWorkspaceWorkStatus(ctx, WORKSPACE_ID, verdict)).toBe(true);
		const row = getLocalWorkspace(db, WORKSPACE_ID);
		expect(row?.workStatus).toBe("ongoing");
		expect(row?.workStatusAt).toBe(42);
		expect(messages).toHaveLength(1);
		expect(messages[0]?.workspace).toMatchObject({
			workStatus: "ongoing",
			workStatusReason: "Question pending",
		});
	});

	it("writes nothing for an unchanged verdict", () => {
		const { ctx, messages } = setup();
		const verdict = { status: "done", reason: "PR merged", at: 1 } as const;
		setLocalWorkspaceWorkStatus(ctx, WORKSPACE_ID, verdict);
		expect(
			setLocalWorkspaceWorkStatus(ctx, WORKSPACE_ID, { ...verdict, at: 2 }),
		).toBe(false);
		expect(messages).toHaveLength(1);
	});

	it("ignores archived rows", () => {
		const { ctx, db } = setup();
		archiveLocalWorkspace(ctx, WORKSPACE_ID, "deleted");
		expect(
			setLocalWorkspaceWorkStatus(ctx, WORKSPACE_ID, {
				status: "done",
				reason: "",
				at: 1,
			}),
		).toBe(false);
		expect(getLocalWorkspace(db, WORKSPACE_ID)?.workStatus).toBeNull();
	});
});
