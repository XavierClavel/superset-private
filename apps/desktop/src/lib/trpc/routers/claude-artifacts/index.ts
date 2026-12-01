import { readClaudeArtifacts } from "@superset/agent-setup/claude-artifacts";
import { publicProcedure, router } from "../..";

export const createClaudeArtifactsRouter = () => {
	return router({
		list: publicProcedure.query(() => readClaudeArtifacts()),
	});
};
