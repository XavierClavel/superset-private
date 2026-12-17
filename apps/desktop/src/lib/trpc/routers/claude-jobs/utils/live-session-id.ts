import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const processFile = z.object({ sessionId: z.string().min(1) });

/**
 * The conversation of a running Claude Code process, from the file Claude Code
 * keeps for each of its processes. Null when there is none.
 */
export async function liveSessionId(
	pid: number,
	sessionsDir = join(homedir(), ".claude", "sessions"),
): Promise<string | null> {
	try {
		const file = await readFile(join(sessionsDir, `${pid}.json`), "utf8");
		return processFile.parse(JSON.parse(file)).sessionId;
	} catch {
		return null;
	}
}
