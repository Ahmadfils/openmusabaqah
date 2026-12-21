'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityField, ActivityPoint } from '@/lib/superadmin-stats';

const METRICS: { key: ActivityField; label: string; short: string; unit: string }[] = [
    { key: 'users', label: 'New users', short: 'Users', unit: 'new users' },
    { key: 'participants', label: 'New participants', short: 'Participants', unit: 'new participants' },
    { key: 'scores', label: 'Scores submitted', short: 'Scores', unit: 'scores submitted' },
    { key: 'organizations', label: 'New organizations', short: 'Organizations', unit: 'new organizations' },
    { key: 'competitions', label: 'New competitions', short: 'Competitions', unit: 'new competitions' },
];

const SERIES_COLOR = '#22A28D';
const GRID_COLOR = '#254645';
const AXIS_TEXT = '#BEC4CD';
const CHART_WIDTH = 760;
const CHART_HEIGHT = 280;
const MARGIN = { top: 18, right: 18, bottom: 36, left: 46 };
const PLOT_WIDTH = CHART_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = CHART_HEIGHT - MARGIN.top - MARGIN.bottom;

function niceScale(maxValue: number): { max: number; step: number } {
    if (maxValue <= 4) return { max: 4, step: 1 };
    const rough = maxValue / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const residual = rough / magnitude;
    const niceResidual = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
    const step = niceResidual * magnitude;
    return { max: Math.ceil(maxValue / step) * step, step };
}

function formatDayLabel(date: string): string {
    const [year, month, day] = date.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatTick(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export default function ActivityChart({ points, days }: { points: ActivityPoint[]; days: number }) {
    const [metric, setMetric] = useState<ActivityField>('users');
    const [activeIndex, setActiveIndex] = useState<number | null>(null);
    const svgRef = useRef<SVGSVGElement>(null);

    useEffect(() => {
        setActiveIndex(null);
    }, [metric, points]);

    const activeMetric = METRICS.find((item) => item.key === metric) ?? METRICS[0];
    const values = useMemo(() => points.map((point) => point[metric]), [points, metric]);
    const total = values.reduce((sum, value) => sum + value, 0);
    const average = values.length ? total / values.length : 0;
    const maxValue = values.length ? Math.max(...values) : 0;
    const { max: yMax, step } = niceScale(maxValue);
    const ticks: number[] = [];
    for (let value = 0; value <= yMax + step / 2; value += step) {
        ticks.push(Number(value.toFixed(6)));
    }

    const xFor = (index: number) =>
        MARGIN.left + (points.length <= 1 ? PLOT_WIDTH / 2 : (index / (points.length - 1)) * PLOT_WIDTH);
    const yFor = (value: number) => MARGIN.top + PLOT_HEIGHT - (value / yMax) * PLOT_HEIGHT;

    const linePath = values
        .map((value, index) => `${index === 0 ? 'M' : 'L'} ${xFor(index).toFixed(1)} ${yFor(value).toFixed(1)}`)
        .join(' ');
    const areaPath = values.length
        ? `${linePath} L ${xFor(values.length - 1).toFixed(1)} ${(MARGIN.top + PLOT_HEIGHT).toFixed(1)} L ${xFor(0).toFixed(1)} ${(MARGIN.top + PLOT_HEIGHT).toFixed(1)} Z`
        : '';

    const labelCount = points.length <= 7 ? points.length : 6;
    const labelIndices = useMemo(() => {
        if (!points.length) return [] as number[];
        if (labelCount === points.length) return points.map((_, index) => index);
        const indices = new Set<number>();
        for (let i = 0; i < labelCount; i += 1) {
            indices.add(Math.round((i * (points.length - 1)) / (labelCount - 1)));
        }
        return [...indices];
    }, [points, labelCount]);

    const activePoint = activeIndex !== null ? points[activeIndex] : null;
    const activeValue = activePoint ? activePoint[metric] : 0;

    const handlePointer = (event: React.PointerEvent<SVGRectElement>) => {
        const rect = svgRef.current?.getBoundingClientRect();
        if (!rect || !points.length) return;
        const svgX = ((event.clientX - rect.left) / rect.width) * CHART_WIDTH;
        const clamped = Math.min(CHART_WIDTH - MARGIN.right, Math.max(MARGIN.left, svgX));
        const ratio = PLOT_WIDTH > 0 ? (clamped - MARGIN.left) / PLOT_WIDTH : 0;
        setActiveIndex(Math.round(ratio * (points.length - 1)));
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (!points.length) return;
        if (event.key === 'ArrowLeft') {
            event.preventDefault();
            setActiveIndex((index) => Math.max(0, (index ?? points.length) - 1));
        } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            setActiveIndex((index) => Math.min(points.length - 1, (index ?? -1) + 1));
        } else if (event.key === 'Escape') {
            setActiveIndex(null);
        }
    };

    return (
        <section
            className="rounded-2xl border border-turquoise-700/30 p-5 md:p-6"
            style={{ backgroundColor: '#072f2e' }}
        >
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gold-400">Activity graph</p>
                    <h3 className="mt-1 text-xl font-black text-white">Platform activity</h3>
                    <p className="mt-1 text-xs text-turquoise-400">
                        Daily {activeMetric.unit} over the last {days} days
                    </p>
                </div>
                <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-white/5 p-1" role="group" aria-label="Chart metric">
                    {METRICS.map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            onClick={() => setMetric(item.key)}
                            aria-pressed={metric === item.key}
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                metric === item.key
                                    ? 'border-gold-500/40 bg-gold-500/15 text-gold-200'
                                    : 'border-transparent text-turquoise-400 hover:text-white'
                            }`}
                        >
                            {item.short}
                        </button>
                    ))}
                </div>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-turquoise-400">
                <span>
                    <strong className="text-xl font-black tabular-nums text-white">{total.toLocaleString()}</strong> total
                </span>
                <span>{average.toFixed(1)} / day average</span>
                <span>Last {days} days · UTC</span>
            </div>

            <div
                className="relative mt-4 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-gold-500/60"
                tabIndex={0}
                onKeyDown={handleKeyDown}
                aria-label={`Daily ${activeMetric.unit} line chart for the last ${days} days. Use left and right arrow keys to inspect values.`}
            >
                <svg ref={svgRef} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} className="h-auto w-full overflow-visible" role="img" aria-label={`Daily ${activeMetric.unit} over the last ${days} days`}>
                    <defs>
                        <linearGradient id="activity-area-fill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={SERIES_COLOR} stopOpacity="0.34" />
                            <stop offset="100%" stopColor={SERIES_COLOR} stopOpacity="0.02" />
                        </linearGradient>
                    </defs>

                    {ticks.map((tick) => (
                        <g key={tick}>
                            <line
                                x1={MARGIN.left}
                                x2={CHART_WIDTH - MARGIN.right}
                                y1={yFor(tick)}
                                y2={yFor(tick)}
                                stroke={GRID_COLOR}
                                strokeDasharray={tick === 0 ? undefined : '3 4'}
                            />
                            <text x={MARGIN.left - 8} y={yFor(tick) + 4} textAnchor="end" fill={AXIS_TEXT} fontSize={10}>
                                {formatTick(tick)}
                            </text>
                        </g>
                    ))}

                    {labelIndices.map((index) => (
                        <text
                            key={index}
                            x={xFor(index)}
                            y={CHART_HEIGHT - 12}
                            textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
                            fill={AXIS_TEXT}
                            fontSize={10}
                        >
                            {formatDayLabel(points[index].date)}
                        </text>
                    ))}

                    {areaPath && <path d={areaPath} fill="url(#activity-area-fill)" />}
                    {linePath && (
                        <path
                            d={linePath}
                            fill="none"
                            stroke={SERIES_COLOR}
                            strokeWidth={2.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    )}

                    {values.length > 0 && (
                        <circle
                            cx={xFor(values.length - 1)}
                            cy={yFor(values[values.length - 1])}
                            r={4}
                            fill={SERIES_COLOR}
                            stroke="#072f2e"
                            strokeWidth={2}
                        />
                    )}

                    {activePoint && activeIndex !== null && (
                        <>
                            <line
                                x1={xFor(activeIndex)}
                                x2={xFor(activeIndex)}
                                y1={MARGIN.top}
                                y2={MARGIN.top + PLOT_HEIGHT}
                                stroke="#8FB8B2"
                                strokeDasharray="3 4"
                            />
                            <circle
                                cx={xFor(activeIndex)}
                                cy={yFor(activeValue)}
                                r={5}
                                fill={SERIES_COLOR}
                                stroke="#F3F5F7"
                                strokeWidth={2}
                            />
                        </>
                    )}

                    <rect
                        x={MARGIN.left}
                        y={MARGIN.top}
                        width={PLOT_WIDTH}
                        height={PLOT_HEIGHT}
                        fill="transparent"
                        onPointerMove={handlePointer}
                        onPointerDown={handlePointer}
                        onPointerLeave={() => setActiveIndex(null)}
                    />
                </svg>

                {activePoint && activeIndex !== null && (
                    <div
                        className="pointer-events-none absolute z-10 min-w-[130px] rounded-xl border border-white/15 bg-[#042f2e] px-3 py-2 text-xs shadow-xl"
                        style={{
                            left: `${Math.min(88, Math.max(12, (xFor(activeIndex) / CHART_WIDTH) * 100))}%`,
                            top: `${Math.max(6, (yFor(activeValue) / CHART_HEIGHT) * 100)}%`,
                            transform: 'translate(-50%, calc(-100% - 10px))',
                        }}
                    >
                        <p className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                            {formatDayLabel(activePoint.date)}
                        </p>
                        <p className="mt-1 font-bold text-white">
                            {activeMetric.label}: <span className="tabular-nums">{activeValue.toLocaleString()}</span>
                        </p>
                    </div>
                )}
            </div>

            <details className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-turquoise-300">
                <summary className="cursor-pointer font-semibold text-turquoise-400">View exact values</summary>
                <div className="mt-3 max-h-56 overflow-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="text-[10px] uppercase tracking-widest text-turquoise-500">
                                <th className="py-1.5 font-bold">Date</th>
                                <th className="py-1.5 text-right font-bold">{activeMetric.label}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {points.map((point) => (
                                <tr key={point.date} className="border-t border-white/5">
                                    <td className="py-1.5">{formatDayLabel(point.date)}</td>
                                    <td className="py-1.5 text-right tabular-nums text-white">{point[metric]}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </section>
    );
}
