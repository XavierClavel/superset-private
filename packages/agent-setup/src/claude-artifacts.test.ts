import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { getArtifactGuardScriptContent } from "./artifact-guard-hook";
import { getClaudeArtifactsDir, readClaudeArtifacts } from "./claude-artifacts";

const WORKSPACE_ID = "6f1c2d3e-0000-4000-8000-000000000001";
const TERMINAL_ID = "terminal-test";

function freshHome(): string {
	return mkdtempSync(path.join(tmpdir(), "claude-artifacts-"));
}

function runHook(
	homeDir: string,
	input: Record<string, unknown>,
	envOverrides: Record<string, string> = {},
): void {
	Bun.spawnSync({
		cmd: ["bash", "-c", getArtifactGuardScriptContent()],
		env: {
			...process.env,
			SUPERSET_TERMINAL_ID: TERMINAL_ID,
			SUPERSET_WORKSPACE_ID: WORKSPACE_ID,
			SUPERSET_HOME_DIR: homeDir,
			SUPERSET_ARTIFACT_GUARD_STATE_DIR: path.join(homeDir, "guard-state"),
			...envOverrides,
		},
		stdin: Buffer.from(JSON.stringify(input)),
	});
}

function published(
	response: { artifact_id: string; url: string; title: string },
	toolInput: Record<string, unknown> = { file_path: "/tmp/report.html" },
) {
	return {
		session_id: "session-a",
		hook_event_name: "PostToolUse",
		tool_name: "Artifact",
		tool_input: toolInput,
		tool_response: { ...response, owned: true, seq: 1 },
	};
}

const report = {
	artifact_id: "0b1c2d3e-0000-4000-8000-00000000a001",
	url: "https://claude.ai/artifact/Ex4mpleArtifactId",
	title: "Quarterly report",
};

describe("Claude artifacts", () => {
	it("lists a published artifact with its link, title, workspace and terminal", () => {
		const home = freshHome();
		runHook(home, published(report));

		expect(readClaudeArtifacts(home)).toMatchObject([
			{
				id: report.artifact_id,
				url: report.url,
				title: report.title,
				workspaceId: WORKSPACE_ID,
				terminalId: TERMINAL_ID,
			},
		]);
	});

	it("updates the entry when the same artifact is published again, keeping its creation date", () => {
		const home = freshHome();
		runHook(home, published(report));
		const recordPath = path.join(
			getClaudeArtifactsDir(home),
			`${report.artifact_id}.json`,
		);
		const firstPublishSeconds = 1_700_000_000;
		const record = JSON.parse(readFileSync(recordPath, "utf-8"));
		writeFileSync(
			recordPath,
			JSON.stringify({ ...record, createdAt: firstPublishSeconds }),
		);

		const renamed = { ...report, title: "Quarterly report v2" };
		runHook(home, published(renamed));

		const artifacts = readClaudeArtifacts(home);
		expect(artifacts).toHaveLength(1);
		expect(artifacts[0]?.title).toBe(renamed.title);
		expect(artifacts[0]?.createdAt).toBe(firstPublishSeconds * 1000);
		expect(artifacts[0]?.updatedAt).toBeGreaterThan(firstPublishSeconds * 1000);
	});

	it("ignores other actions, asset uploads and the call before the tool runs", () => {
		const home = freshHome();
		runHook(home, published(report, { action: "read", url: report.url }));
		runHook(
			home,
			published(report, {
				url: report.url,
				file_path: "/tmp/chart.png",
				asset: true,
			}),
		);
		runHook(home, { ...published(report), hook_event_name: "PreToolUse" });

		expect(readClaudeArtifacts(home)).toEqual([]);
	});

	it("records nothing outside a Paradev terminal", () => {
		const home = freshHome();
		runHook(home, published(report), {
			SUPERSET_TERMINAL_ID: "",
			SUPERSET_TAB_ID: "",
		});

		expect(readClaudeArtifacts(home)).toEqual([]);
	});

	it("lists the most recently created first and skips unreadable records", () => {
		const home = freshHome();
		const dir = getClaudeArtifactsDir(home);
		mkdirSync(dir, { recursive: true });
		const record = (id: string, createdAt: number) => ({
			workspaceId: "",
			createdAt,
			updatedAt: createdAt,
			hook: published({ ...report, artifact_id: id }),
		});
		writeFileSync(
			path.join(dir, "a.json"),
			JSON.stringify(record("older", 100)),
		);
		writeFileSync(
			path.join(dir, "b.json"),
			JSON.stringify(record("newer", 200)),
		);
		writeFileSync(path.join(dir, "broken.json"), "{");

		expect(readClaudeArtifacts(home).map((artifact) => artifact.id)).toEqual([
			"newer",
			"older",
		]);
	});
});
