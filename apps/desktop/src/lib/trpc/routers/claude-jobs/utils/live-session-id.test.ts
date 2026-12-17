import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { liveSessionId } from "./live-session-id";

let dir: string;

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "claude-sessions-"));
	await writeFile(
		join(dir, "42.json"),
		JSON.stringify({ pid: 42, sessionId: "live", status: "busy" }),
	);
	await writeFile(join(dir, "43.json"), '{"pid":43,"sess');
	await writeFile(join(dir, "44.json"), JSON.stringify({ pid: 44 }));
});
afterAll(() => rm(dir, { recursive: true }));

test("reads the conversation of a running process, and null when the file does not tell", async () => {
	expect(await liveSessionId(42, dir)).toBe("live");
	expect(await liveSessionId(43, dir)).toBeNull();
	expect(await liveSessionId(44, dir)).toBeNull();
	expect(await liveSessionId(45, dir)).toBeNull();
});
