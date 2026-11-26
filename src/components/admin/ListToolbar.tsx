'use client';

import { useId, type ReactNode } from 'react';
import { Search } from 'lucide-react';

export default function ListToolbar({
    search,
    onSearchChange,
    placeholder = 'Search…',
    label = 'Search',
    count,
    countLabel,
    children,
}: {
    search: string;
    onSearchChange: (value: string) => void;
    placeholder?: string;
    label?: string;
    count?: number;
    countLabel?: string;
    children?: ReactNode;
}) {
    const searchId = useId();

    return (
        <div className="glass-card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative min-w-0 flex-1 sm:max-w-xs">
                    <label htmlFor={searchId} className="sr-only">
                        {label}
                    </label>
                    <Search
                        size={15}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-turquoise-500"
                    />
                    <input
                        id={searchId}
                        value={search}
                        onChange={(event) => onSearchChange(event.target.value)}
                        placeholder={placeholder}
                        className="admin-input pl-9"
                        autoComplete="off"
                        type="search"
                    />
                </div>
                {children}
            </div>
            {count !== undefined && (
                <p className="text-xs font-bold uppercase tracking-widest text-turquoise-500">
                    {count} {countLabel ?? 'result'}{count === 1 ? '' : 's'}
                </p>
            )}
        </div>
    );
}
