import { afterEach, expect, jest, test } from "bun:test";
import { formatTimer } from "@superset/i18n/format";
import { act, cleanup, render, screen } from "@testing-library/react";
import { BackgroundWorkList } from "./BackgroundWorkList";

afterEach(() => {
	cleanup();
	jest.useRealTimers();
});

test("each task shows a timer that ticks every second", () => {
	jest.useFakeTimers();
	const now = Date.now();
	const work = [
		{
			kind: "shell" as const,
			description: "Start the dev server",
			startedAtMs: now - 90 * 60_000,
		},
		{
			kind: "subagent" as const,
			description: "Review the diff",
			startedAtMs: now - 201_000,
		},
	];
	render(<BackgroundWorkList work={work} />);

	const expectTimersAt = (at: number) => {
		for (const { description, startedAtMs } of work) {
			expect(screen.getByText(description).nextSibling?.textContent).toBe(
				formatTimer(startedAtMs, at),
			);
		}
	};
	expectTimersAt(now);
	act(() => jest.advanceTimersByTime(1000));
	expectTimersAt(now + 1000);
});

test("each task starts with the icon and the name of its type", () => {
	const work = [
		{ kind: "subagent" as const, icon: "lucide-bot", label: "Subagent" },
		{ kind: "shell" as const, icon: "lucide-square-terminal", label: "Shell" },
		{ kind: "monitor" as const, icon: "lucide-eye", label: "Monitor" },
	];
	render(
		<BackgroundWorkList
			work={work.map(({ kind }) => ({
				kind,
				description: `${kind} task`,
				startedAtMs: Date.now(),
			}))}
		/>,
	);

	for (const { kind, icon, label } of work) {
		const row = screen.getByText(`${kind} task`).parentElement;
		const [iconElement, labelElement] = row?.children ?? [];
		expect(iconElement?.getAttribute("class")).toContain(icon);
		expect(labelElement?.textContent).toBe(label);
	}
});
