'use client';

import type { LeaderboardGroup } from '@/lib/types';
import { useI18n } from '@/i18n/client';

export default function GroupTabs({
    groups,
    selectedId,
    onChange,
}: {
    groups: LeaderboardGroup[];
    selectedId: string | null;
    onChange: (groupId: string) => void;
}) {
    const { dict } = useI18n();
    if (groups.length === 0) return null;

    return (
        <div
            role="tablist"
            aria-label={dict.groupTabs.ariaLabel}
            className="flex flex-wrap gap-2"
        >
            {groups.map((group) => {
                const selected = group.id === selectedId;
                return (
                    <button
                        key={group.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => onChange(group.id)}
                        className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                            selected
                                ? 'border-gold-500/60 bg-gold-500 text-turquoise-950'
                                : 'border-white/10 bg-white/5 text-turquoise-300 hover:border-turquoise-500/40 hover:text-white'
                        }`}
                    >
                        {group.name}
                        <span
                            className={`rounded-full px-1.5 text-[10px] font-bold ${
                                selected ? 'bg-turquoise-950/20 text-turquoise-950' : 'bg-white/10 text-turquoise-400'
                            }`}
                        >
                            {group.count}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
