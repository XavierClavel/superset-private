import type { HostServiceContext } from "../../../types";
import { resolveGithubRepo } from "../workspace-creation/shared/project-helpers";

const GITHUB_LOOKUP_TIMEOUT_MS = 5_000;

/**
 * GitHub keeps the commits of squash-merged, deleted and force-pushed
 * branches, which no local remote ref reaches.
 */
export async function isCommitOnGitHub(
	ctx: HostServiceContext,
	projectId: string | null,
	sha: string | null,
	signal?: AbortSignal,
): Promise<boolean> {
	if (!projectId || !sha) return false;
	const timeout = AbortSignal.timeout(GITHUB_LOOKUP_TIMEOUT_MS);
	try {
		const repo = await resolveGithubRepo(ctx, projectId);
		const octokit = await ctx.github();
		await octokit.rest.git.getCommit({
			owner: repo.owner,
			repo: repo.name,
			commit_sha: sha,
			request: {
				signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
			},
		});
		return true;
	} catch {
		return false;
	}
}
