import { readPageSources } from "@superset/agent-setup/page-sources";
import { publicProcedure, router } from "../..";

export const createPageSourcesRouter = () => {
	return router({
		list: publicProcedure.query(() => readPageSources()),
	});
};
