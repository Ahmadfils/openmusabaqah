'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

function pageWindow(page: number, totalPages: number): number[] {
    const size = Math.min(5, totalPages);
    const start = Math.max(1, Math.min(page - Math.floor(size / 2), totalPages - size + 1));
    return Array.from({ length: size }, (_, index) => start + index);
}

export default function Pagination({
    page,
    totalPages,
    onPageChange,
}: {
    page: number;
    totalPages: number;
    onPageChange: (page: number) => void;
}) {
    if (totalPages <= 1) return null;

    return (
        <nav className="flex flex-wrap items-center justify-center gap-2" aria-label="Pagination">
            <button
                type="button"
                onClick={() => onPageChange(page - 1)}
                disabled={page <= 1}
                className="rounded-lg border border-white/10 p-2 text-turquoise-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
                aria-label="Previous page"
            >
                <ChevronLeft size={15} />
            </button>
            {pageWindow(page, totalPages).map((number) => (
                <button
                    key={number}
                    type="button"
                    onClick={() => onPageChange(number)}
                    aria-current={number === page ? 'page' : undefined}
                    className={`h-8 min-w-8 rounded-lg px-2 text-xs font-bold transition ${
                        number === page
                            ? 'bg-gold-500 text-turquoise-950'
                            : 'border border-white/10 text-turquoise-300 hover:bg-white/10 hover:text-white'
                    }`}
                >
                    {number}
                </button>
            ))}
            <button
                type="button"
                onClick={() => onPageChange(page + 1)}
                disabled={page >= totalPages}
                className="rounded-lg border border-white/10 p-2 text-turquoise-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
                aria-label="Next page"
            >
                <ChevronRight size={15} />
            </button>
            <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-turquoise-600">
                Page {page} of {totalPages}
            </span>
        </nav>
    );
}
