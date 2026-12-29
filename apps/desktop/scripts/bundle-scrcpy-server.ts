/**
 * Puts serve-emu's scrcpy-server into the expo-device-hub package before it is
 * packaged. serve-emu otherwise downloads it on the first Android stream into
 * its own package folder, which is read-only in an AppImage.
 */

import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const hubDir = dirname(
	createRequire(import.meta.url).resolve("expo-device-hub/package.json"),
);
const { ensureScrcpyServer } = (await import(
	pathToFileURL(join(hubDir, "vendor", "serve-emu", "dist", "scrcpy-server.js"))
		.href
)) as { ensureScrcpyServer: () => Promise<string> };

console.log(`scrcpy-server: ${await ensureScrcpyServer()}`);
