export const WORK_STATUSES = ["ongoing", "done"] as const;

export type WorkStatus = (typeof WORK_STATUSES)[number];

export function isWorkStatus(value: unknown): value is WorkStatus {
	return (WORK_STATUSES as readonly unknown[]).includes(value);
}
