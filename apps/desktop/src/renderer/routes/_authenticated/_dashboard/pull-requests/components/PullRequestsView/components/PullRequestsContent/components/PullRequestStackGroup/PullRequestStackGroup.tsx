import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { HiChevronRight } from "react-icons/hi2";

interface PullRequestStackGroupProps<TLayer> {
	/** Top-down: the first layer heads the group, the rest fold under it. */
	layers: readonly TLayer[];
	isExpanded: boolean;
	onToggle: () => void;
	renderLayer: (layer: TLayer) => ReactNode;
}

export function PullRequestStackGroup<TLayer>({
	layers,
	isExpanded,
	onToggle,
	renderLayer,
}: PullRequestStackGroupProps<TLayer>) {
	const { t } = useLingui();
	const [top, ...below] = layers;
	if (top === undefined) return null;
	const count = layers.length;
	const label = isExpanded
		? t({
				message: plural(count, {
					one: "Hide the stack of # pull request",
					other: "Hide the stack of # pull requests",
				}),
			})
		: t({
				message: plural(count, {
					one: "Show the stack of # pull request",
					other: "Show the stack of # pull requests",
				}),
			});

	return (
		<div className="flex flex-col gap-1.5">
			<div className="flex items-center gap-1">
				<button
					type="button"
					className="flex h-9 shrink-0 items-center gap-0.5 rounded-md px-1 text-[10px] tabular-nums text-muted-foreground outline-none hover:bg-accent/50 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
					onClick={onToggle}
					aria-expanded={isExpanded}
					aria-label={label}
					title={label}
				>
					<HiChevronRight
						className={cn(
							"size-3 transition-transform",
							isExpanded && "rotate-90",
						)}
					/>
					{count}
				</button>
				<div className="min-w-0 flex-1">{renderLayer(top)}</div>
			</div>
			{isExpanded && below.length > 0 && (
				<div className="ml-4 flex flex-col gap-1.5 border-l border-border/60 pl-2">
					{below.map((layer) => renderLayer(layer))}
				</div>
			)}
		</div>
	);
}
