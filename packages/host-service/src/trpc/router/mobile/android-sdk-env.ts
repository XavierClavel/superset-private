import { delimiter, join } from "node:path";

/** serve-emu runs a bare `adb` from PATH and ignores ANDROID_HOME. */
export function androidSdkEnv(
	sdk: string,
	path = process.env.PATH,
): Record<string, string> {
	const platformTools = join(sdk, "platform-tools");
	return {
		ANDROID_HOME: sdk,
		ANDROID_SDK_ROOT: sdk,
		PATH: path ? `${platformTools}${delimiter}${path}` : platformTools,
	};
}
