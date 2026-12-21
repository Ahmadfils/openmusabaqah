export const STATS_RANGE_OPTIONS = [7, 30, 90] as const;
export type StatsRangeDays = (typeof STATS_RANGE_OPTIONS)[number];
export const DEFAULT_STATS_RANGE: StatsRangeDays = 30;

export type ActivityField = 'users' | 'organizations' | 'competitions' | 'participants' | 'scores';
export type ActivityPoint = { date: string } & Record<ActivityField, number>;

export function parseStatsRange(value: string | null | undefined): StatsRangeDays {
    const parsed = Number(value);
    return (STATS_RANGE_OPTIONS as readonly number[]).includes(parsed)
        ? (parsed as StatsRangeDays)
        : DEFAULT_STATS_RANGE;
}

export function activityDayKey(date: Date): string {
    return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function buildActivitySeries(today: Date, days: number): ActivityPoint[] {
    const end = startOfUtcDay(today);
    const series: ActivityPoint[] = [];
    for (let offset = days - 1; offset >= 0; offset -= 1) {
        const day = new Date(end.getTime() - offset * 24 * 60 * 60 * 1000);
        series.push({
            date: activityDayKey(day),
            users: 0,
            organizations: 0,
            competitions: 0,
            participants: 0,
            scores: 0,
        });
    }
    return series;
}

export function incrementActivity(series: ActivityPoint[], field: ActivityField, dates: Date[]): void {
    const byDate = new Map(series.map((point) => [point.date, point]));
    for (const date of dates) {
        const point = byDate.get(activityDayKey(date));
        if (point) point[field] += 1;
    }
}

export function activityRangeStart(today: Date, days: number): Date {
    const end = startOfUtcDay(today);
    return new Date(end.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
}

export function activityRangeEnd(today: Date): Date {
    const end = startOfUtcDay(today);
    return new Date(end.getTime() + 24 * 60 * 60 * 1000);
}
