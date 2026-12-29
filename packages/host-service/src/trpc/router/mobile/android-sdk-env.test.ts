import { describe, expect, test } from "bun:test";
import { delimiter, join } from "node:path";
import { androidSdkEnv } from "./android-sdk-env";

describe("androidSdkEnv", () => {
	test("puts the SDK's platform-tools first on PATH", () => {
		const sdk = join("/home", "me", "Android", "Sdk");
		expect(androidSdkEnv(sdk, ["/usr/bin", "/bin"].join(delimiter))).toEqual({
			ANDROID_HOME: sdk,
			ANDROID_SDK_ROOT: sdk,
			PATH: [join(sdk, "platform-tools"), "/usr/bin", "/bin"].join(delimiter),
		});
	});
});
