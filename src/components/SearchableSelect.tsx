'use client';

import {
    Children,
    isValidElement,
    type KeyboardEvent,
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useI18n } from '@/i18n/client';

type Option = { value: string; label: string };

function textOf(node: ReactNode): string {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(textOf).join('');
    if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
    return '';
}

function extractOptions(children: ReactNode): Option[] {
    return Children.toArray(children).flatMap((child) => {
        if (!isValidElement(child)) return [];
        const props = child.props as { value?: unknown; children?: ReactNode };
        return [{ value: props.value === undefined ? '' : String(props.value), label: textOf(props.children) }];
    });
}

/**
 * Drop-in replacement for a native <select>: it keeps <option> children but
 * renders a filterable popover. onChange receives a select-like event so
 * existing handlers keep working unchanged.
 */
export default function SearchableSelect({
    value,
    onChange,
    children,
    className = 'admin-input',
    disabled = false,
    id,
    title,
    placeholder,
    'aria-label': ariaLabel,
}: {
    value?: string | number;
    onChange?: (event: { target: { value: string } }) => void;
    children?: ReactNode;
    className?: string;
    disabled?: boolean;
    id?: string;
    title?: string;
    placeholder?: string;
    'aria-label'?: string;
}) {
    const { dict } = useI18n();
    const placeholderText = placeholder ?? dict.searchable.select;
    const options = useMemo(() => extractOptions(children), [children]);
    const currentValue = String(value ?? '');
    const selected = options.find((option) => option.value === currentValue) ?? null;

    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [highlight, setHighlight] = useState(0);
    const [rect, setRect] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(
        null,
    );
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (!needle) return options;
        return options.filter((option) => option.label.toLowerCase().includes(needle));
    }, [options, query]);

    const updateRect = useCallback(() => {
        if (!triggerRef.current) return;
        const trigger = triggerRef.current.getBoundingClientRect();
        const width = Math.min(Math.max(trigger.width, 220), window.innerWidth - 16);
        const left = Math.min(Math.max(8, trigger.left), window.innerWidth - width - 8);
        const spaceBelow = window.innerHeight - trigger.bottom;
        const openUp = spaceBelow < 260 && trigger.top > spaceBelow;
        const maxHeight = Math.min(320, (openUp ? trigger.top : spaceBelow) - 12);
        setRect(
            openUp
                ? { left, width, bottom: window.innerHeight - trigger.top + 4, maxHeight }
                : { left, width, top: trigger.bottom + 4, maxHeight },
        );
    }, []);

    const openList = () => {
        if (disabled) return;
        setQuery('');
        setHighlight(0);
        updateRect();
        setOpen(true);
    };

    const close = useCallback(() => {
        setOpen(false);
        setQuery('');
    }, []);

    const choose = (option: Option) => {
        onChange?.({ target: { value: option.value } });
        close();
        triggerRef.current?.focus();
    };

    useEffect(() => {
        if (!open) return;
        const focusFrame = requestAnimationFrame(() => searchRef.current?.focus());
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
            close();
        };
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') close();
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        window.addEventListener('scroll', updateRect, true);
        window.addEventListener('resize', updateRect);
        return () => {
            cancelAnimationFrame(focusFrame);
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('scroll', updateRect, true);
            window.removeEventListener('resize', updateRect);
        };
    }, [open, close, updateRect]);

    const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setHighlight((index) => Math.min(filtered.length - 1, index + 1));
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setHighlight((index) => Math.max(0, index - 1));
        } else if (event.key === 'Enter') {
            event.preventDefault();
            const option = filtered[highlight];
            if (option) choose(option);
        } else if (event.key === 'Escape') {
            close();
            triggerRef.current?.focus();
        }
    };

    const label = selected?.label || (currentValue ? currentValue : placeholderText);

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                id={id}
                title={title}
                aria-label={ariaLabel}
                aria-haspopup="listbox"
                aria-expanded={open}
                disabled={disabled}
                onClick={() => (open ? close() : openList())}
                className={`${className} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-40`}
            >
                <span className={`truncate ${selected || currentValue ? 'text-white' : 'text-turquoise-500'}`}>{label}</span>
                <ChevronDown
                    size={14}
                    className={`shrink-0 text-turquoise-400 transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </button>

            {open &&
                rect &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        ref={popoverRef}
                        className="fixed z-[1000] overflow-hidden rounded-xl border border-turquoise-600/40 bg-turquoise-950 shadow-2xl"
                        style={{
                            left: rect.left,
                            width: rect.width,
                            top: rect.top,
                            bottom: rect.bottom,
                            maxHeight: rect.maxHeight,
                        }}
                    >
                        <div className="relative border-b border-white/10 p-2">
                            <Search
                                size={14}
                                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-turquoise-500"
                            />
                            <input
                                ref={searchRef}
                                value={query}
                                onChange={(event) => {
                                    setQuery(event.target.value);
                                    setHighlight(0);
                                }}
                                onKeyDown={onSearchKeyDown}
                                placeholder={dict.searchable.search}
                                aria-label={dict.searchable.search}
                                className="w-full rounded-lg border border-turquoise-700/40 bg-turquoise-900/40 py-1.5 pl-8 pr-2 text-sm text-white focus:outline-none"
                            />
                        </div>
                        <ul role="listbox" className="overflow-y-auto p-1" style={{ maxHeight: Math.max(120, rect.maxHeight - 52) }}>
                            {filtered.length === 0 && (
                                <li className="px-3 py-2 text-xs text-turquoise-500">{dict.searchable.noResults}</li>
                            )}
                            {filtered.map((option, index) => {
                                const isSelected = option.value === currentValue;
                                return (
                                    <li key={`${option.value}-${index}`} role="option" aria-selected={isSelected}>
                                        <button
                                            type="button"
                                            onMouseEnter={() => setHighlight(index)}
                                            onClick={() => choose(option)}
                                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                                                index === highlight
                                                    ? 'bg-white/10 text-white'
                                                    : 'text-turquoise-200 hover:bg-white/5'
                                            } ${isSelected ? 'font-semibold' : ''}`}
                                        >
                                            <span className="truncate">{option.label || '—'}</span>
                                            {isSelected && <Check size={14} className="shrink-0 text-gold-400" />}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>,
                    document.body,
                )}
        </>
    );
}
