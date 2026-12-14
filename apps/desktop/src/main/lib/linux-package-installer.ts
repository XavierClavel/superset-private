import { accessSync, constants, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";

// Must match what electron-updater's DebUpdater, RpmUpdater and PacmanUpdater run.
const INSTALL_COMMANDS: Record<string, string[]> = {
	deb: ["dpkg", "apt"],
	rpm: ["zypper", "dnf", "yum", "rpm"],
	pacman: ["pacman"],
};

export function canInstallPackageType(
	packageType: string | null,
	hasCommand: (command: string) => boolean,
): boolean {
	const commands = packageType ? INSTALL_COMMANDS[packageType] : undefined;
	if (!commands) return true;
	return commands.some(hasCommand);
}

// electron-builder writes this file into the resources of each Linux package,
// and electron-updater picks its updater from it.
export function readPackageType(resourcesPath: string): string | null {
	try {
		return readFileSync(join(resourcesPath, "package-type"), "utf8").trim();
	} catch {
		return null;
	}
}

export function isCommandOnPath(
	command: string,
	path = process.env.PATH ?? "",
): boolean {
	return path
		.split(delimiter)
		.filter(Boolean)
		.some((dir) => {
			try {
				accessSync(join(dir, command), constants.X_OK);
				return true;
			} catch {
				return false;
			}
		});
}
