import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	canInstallPackageType,
	isCommandOnPath,
	readPackageType,
} from "./linux-package-installer";

const has =
	(...commands: string[]) =>
	(command: string) =>
		commands.includes(command);

describe("canInstallPackageType", () => {
	test("a deb unpacked on a machine without dpkg or apt cannot install", () => {
		expect(canInstallPackageType("deb", has("pacman"))).toBe(false);
	});

	test("a deb installs with dpkg or apt", () => {
		expect(canInstallPackageType("deb", has("dpkg"))).toBe(true);
		expect(canInstallPackageType("deb", has("apt"))).toBe(true);
	});

	test("an AppImage has no package type and needs no package manager", () => {
		expect(canInstallPackageType(null, has())).toBe(true);
	});
});

describe("readPackageType", () => {
	test("reads the type electron-builder wrote, and null without the file", () => {
		const resources = mkdtempSync(join(tmpdir(), "package-type-"));
		expect(readPackageType(resources)).toBeNull();
		writeFileSync(join(resources, "package-type"), "deb\n");
		expect(readPackageType(resources)).toBe("deb");
	});
});

describe("isCommandOnPath", () => {
	test("finds only executable files", () => {
		const bin = mkdtempSync(join(tmpdir(), "path-bin-"));
		writeFileSync(join(bin, "dpkg"), "");
		expect(isCommandOnPath("dpkg", bin)).toBe(false);
		chmodSync(join(bin, "dpkg"), 0o755);
		expect(isCommandOnPath("dpkg", bin)).toBe(true);
		expect(isCommandOnPath("apt", bin)).toBe(false);
	});
});
