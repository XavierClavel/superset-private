import { execFile, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import {
	getBuiltinAgentDefinition,
	isBuiltinAgentId,
	isTerminalAgentDefinition,
} from "@superset/shared/agent-catalog";
import {
	buildAgentModelArgs,
	buildAgentModelEnv,
} from "@superset/shared/agent-models";
import {
	envOverlayPrefix,
	quoteSingleShell,
} from "@superset/shared/agent-prompt-launch";
import type { HostDb } from "../db";
import { resolveHostAgentConfig } from "../terminal-agents/agent-config";

const CLEANUP_TIMEOUT_MS = 750;
const TASKKILL_TIMEOUT_MS = 500;

// Small/fast model per agent for headless calls, validated against the
// curated catalog in agent-models.ts. Only presets with an unambiguous
// cheap tier are listed — the rest run their default model (opencode's
// model ids are provider-scoped, copilot's catalog has no small tier,
// and cursor-agent rejects ids outside the account's live model list,
// so forcing one could break the call for those users).
const SMALL_MODELS: Record<string, string> = {
	claude: "haiku",
	codex: "gpt-5.6-luna",
	gemini: "gemini-2.5-flash",
	vibe: "devstral-small",
};

/**
 * The shell command that runs a one-shot prompt through the agent's own
 * headless CLI on its small model, or null when the agent has none. The
 * agent id is an instance id or a preset id.
 */
export function resolveHeadlessAgentCommand(
	db: HostDb,
	agent: string,
): string | null {
	const presetId = resolveHostAgentConfig(db, agent)?.presetId ?? agent;
	if (!isBuiltinAgentId(presetId)) return null;
	const definition = getBuiltinAgentDefinition(presetId);
	if (!isTerminalAgentDefinition(definition)) return null;
	const base = definition.nonInteractiveCommand;
	if (!base) return null;

	const smallModel = SMALL_MODELS[presetId];
	// Model args go right after the binary: trailing flags like gemini's
	// `-p` consume the next token, so appending would swallow the prompt.
	const modelArgs = buildAgentModelArgs(presetId, smallModel);
	const [bin, ...flags] = base.split(" ");
	const command = [bin, ...modelArgs.map(quoteSingleShell), ...flags].join(" ");
	return `${envOverlayPrefix(buildAgentModelEnv(presetId, smallModel))}${command}`;
}

export interface HeadlessAgentPromptOptions {
	timeoutMs: number;
	/** Prefix of the log lines, to tell the callers apart. */
	logTag: string;
	signal?: AbortSignal;
}

/**
 * Runs `command prompt` and resolves with its stdout, or null when it fails,
 * times out or is aborted. The whole process group is killed on stop.
 */
export function runHeadlessAgentPrompt(
	command: string,
	prompt: string,
	{ timeoutMs, logTag, signal }: HeadlessAgentPromptOptions,
): Promise<string | null> {
	if (signal?.aborted) return Promise.resolve(null);
	const shell =
		process.env.SHELL ||
		(process.platform === "darwin" ? "/bin/zsh" : "/bin/bash");
	// Login shell so the agent binary resolves like it does in the user's
	// terminal (nvm/bun-global paths a GUI-launched host-service lacks).
	// cwd is a scratch dir: the agent must not pick up repo context or act
	// on files.
	const shellCommand = `${command} ${quoteSingleShell(prompt)}`;

	// The CLIs prefer provider keys in the environment over their own stored
	// auth (claude disables its claude.ai login when ANTHROPIC_API_KEY is
	// set). Strip them so the agent runs with the credentials the user
	// actually signed the CLI in with.
	const env = { ...process.env };
	delete env.ANTHROPIC_API_KEY;
	delete env.OPENAI_API_KEY;

	return new Promise<string | null>((resolve) => {
		const child = spawn(shell, ["-lc", shellCommand], {
			cwd: tmpdir(),
			env,
			detached: process.platform !== "win32",
			stdio: ["ignore", "pipe", "pipe"],
		});
		let stdout = "";
		let stderr = "";
		let settled = false;
		let stopping = false;
		let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
		const settle = (value: string | null) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			clearTimeout(cleanupTimer);
			signal?.removeEventListener("abort", stop);
			resolve(value);
		};
		const stop = () => {
			if (settled || stopping) return;
			stopping = true;
			cleanupTimer = setTimeout(() => {
				child.stdout.destroy();
				child.stderr.destroy();
				child.unref();
				settle(null);
			}, CLEANUP_TIMEOUT_MS);
			if (!child.pid) {
				settle(null);
				return;
			}
			if (process.platform === "win32") {
				execFile(
					"taskkill",
					["/pid", String(child.pid), "/T", "/F"],
					{ timeout: TASKKILL_TIMEOUT_MS },
					(error) => {
						if (error) child.kill("SIGKILL");
					},
				);
				return;
			}
			try {
				process.kill(-child.pid, "SIGKILL");
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== "ESRCH") {
					console.warn(`[${logTag}] process group cleanup failed:`, error);
					child.kill("SIGKILL");
				}
			}
		};
		const timer = setTimeout(() => {
			console.warn(`[${logTag}] timed out after ${timeoutMs}ms`);
			stop();
		}, timeoutMs);
		signal?.addEventListener("abort", stop, { once: true });
		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString();
		});
		child.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString();
		});
		child.on("error", (error) => {
			console.warn(`[${logTag}] spawn failed:`, error);
			settle(null);
		});
		child.on("close", (code) => {
			if (code !== 0 && !stopping) {
				console.warn(
					`[${logTag}] exit ${code}; stderr tail: ${stderr.slice(-500)}; stdout tail: ${stdout.slice(-200)}`,
				);
			}
			settle(code === 0 && !stopping ? stdout : null);
		});
	});
}

/** The last flat JSON object in `output` that `accept` takes, or null. */
export function extractLastJsonObject<T>(
	output: string,
	accept: (value: unknown) => T | null,
): T | null {
	// Agent CLIs may prepend banners (skill/hook load lines) or wrap the
	// object in fences, so every flat object is a candidate.
	const candidates = output.match(/\{[^{}]*\}/g);
	if (!candidates) return null;
	for (const candidate of candidates.reverse()) {
		let parsed: unknown;
		try {
			parsed = JSON.parse(candidate);
		} catch {
			continue;
		}
		const accepted = accept(parsed);
		if (accepted !== null) return accepted;
	}
	return null;
}
