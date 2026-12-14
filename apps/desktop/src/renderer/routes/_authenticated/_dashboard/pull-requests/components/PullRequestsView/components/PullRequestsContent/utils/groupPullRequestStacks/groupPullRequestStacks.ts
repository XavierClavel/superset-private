import { pullRequestRowKey } from "../../../../hooks/usePullRequestsList";

export interface StackableRow {
	projectId: string;
	prNumber: number;
	state: "open" | "closed" | "merged";
	headRefName: string | null;
	/** Absent when the host predates base branches in list rows. */
	baseRefName?: string | null;
}

export type PullRequestListEntry<TRow extends StackableRow> =
	| { kind: "single"; row: TRow }
	/** `layers` run top-down; `key` is the trunk-most layer's row key. */
	| { kind: "stack"; key: string; layers: TRow[] };

function branchKey(projectId: string, branch: string): string {
	return `${projectId}\0${branch}`;
}

function indexOpenHeads<TRow extends StackableRow>(
	rows: readonly TRow[],
): Map<string, TRow> {
	const byHead = new Map<string, TRow>();
	for (const row of rows) {
		if (row.state !== "open" || !row.headRefName) continue;
		const key = branchKey(row.projectId, row.headRefName);
		if (!byHead.has(key)) byHead.set(key, row);
	}
	return byHead;
}

function parentOf<TRow extends StackableRow>(
	row: TRow,
	byHead: Map<string, TRow>,
): TRow | null {
	if (row.state !== "open" || !row.baseRefName) return null;
	const parent = byHead.get(branchKey(row.projectId, row.baseRefName));
	return parent && parent !== row ? parent : null;
}

/** The trunk-most open ancestor, or null when the branches loop. */
function rootOf<TRow extends StackableRow>(
	row: TRow,
	byHead: Map<string, TRow>,
): TRow | null {
	const seen = new Set<TRow>([row]);
	let current = row;
	for (let parent = parentOf(current, byHead); parent; ) {
		if (seen.has(parent)) return null;
		seen.add(parent);
		current = parent;
		parent = parentOf(current, byHead);
	}
	return current;
}

function trunkFirst<TRow>(root: TRow, childrenOf: Map<TRow, TRow[]>): TRow[] {
	return [
		root,
		...(childrenOf.get(root) ?? []).flatMap((child) =>
			trunkFirst(child, childrenOf),
		),
	];
}

/**
 * Folds open PRs whose base branch is another listed PR's head branch into
 * one stack entry, placed where its first layer appears in the list.
 */
export function groupPullRequestStacks<TRow extends StackableRow>(
	rows: readonly TRow[],
): PullRequestListEntry<TRow>[] {
	const byHead = indexOpenHeads(rows);
	const rootByRow = new Map<TRow, TRow>();
	const childrenOf = new Map<TRow, TRow[]>();
	for (const row of rows) {
		const parent = parentOf(row, byHead);
		const root = parent ? rootOf(row, byHead) : null;
		if (!parent || !root) continue;
		rootByRow.set(row, root);
		rootByRow.set(root, root);
		childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), row]);
	}

	const emittedRoots = new Set<TRow>();
	return rows.flatMap((row): PullRequestListEntry<TRow>[] => {
		const root = rootByRow.get(row);
		if (!root) return [{ kind: "single", row }];
		if (emittedRoots.has(root)) return [];
		emittedRoots.add(root);
		return [
			{
				kind: "stack",
				key: pullRequestRowKey(root),
				layers: trunkFirst(root, childrenOf).reverse(),
			},
		];
	});
}
