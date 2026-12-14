import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const repoRoot = join(import.meta.dir, "../../../../../..");
const patched: Record<string, string> =
	JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"))
		.patchedDependencies ?? {};
const lockfile = readFileSync(join(repoRoot, "bun.lock"), "utf8");

describe("expo-device-hub avd list patch", () => {
	test("every resolved expo-device-hub version is patched", () => {
		const resolved = [
			...lockfile.matchAll(/"expo-device-hub": \["expo-device-hub@([^"]+)"/g),
		].map((match) => `expo-device-hub@${match[1]}`);

		expect(resolved.length).toBeGreaterThan(0);
		for (const version of resolved) {
			expect(patched[version]).toBeString();
		}
	});

	test("the installed hub lists AVDs without avdmanager", () => {
		const packageDir = dirname(
			createRequire(import.meta.url).resolve("expo-device-hub/package.json"),
		);
		const server = readFileSync(
			join(packageDir, "dist/server/index.mjs"),
			"utf8",
		);
		expect(server).toContain("await listAvdBlocks(env, home)");
		expect(server).toContain('["-list-avds"]');
	});
});
