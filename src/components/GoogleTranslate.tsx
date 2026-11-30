'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Languages, Loader2, X } from 'lucide-react';

type TranslateOptions = {
    pageLanguage: string;
    includedLanguages?: string;
    autoDisplay?: boolean;
};

type TranslateElementConstructor = new (options: TranslateOptions, elementId: string) => unknown;

type GoogleTranslateWindow = Window & {
    google?: {
        translate?: {
            TranslateElement?: TranslateElementConstructor;
        };
    };
    googleTranslateElementInit?: () => void;
};

const SCRIPT_ID = 'google-translate-script';
const CONTAINER_ID = 'google_translate_element';
const INCLUDED_LANGUAGES = 'en,fr,ar,rn,sw';
let scriptPromise: Promise<void> | null = null;

function googleWindow(): GoogleTranslateWindow {
    return window as GoogleTranslateWindow;
}

function loadScript(): Promise<void> {
    if (typeof window === 'undefined') return Promise.resolve();

    const win = googleWindow();
    if (win.google?.translate?.TranslateElement) return Promise.resolve();
    if (scriptPromise) return scriptPromise;

    scriptPromise = new Promise<void>((resolve, reject) => {
        win.googleTranslateElementInit = () => resolve();

        if (document.getElementById(SCRIPT_ID)) return;

        const script = document.createElement('script');
        script.id = SCRIPT_ID;
        script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
        script.async = true;
        script.onerror = () => {
            scriptPromise = null;
            script.remove();
            reject(new Error('Unable to load Google Translate'));
        };
        document.body.appendChild(script);
    });

    return scriptPromise;
}

function initializeWidget(): boolean {
    const win = googleWindow();
    const TranslateElement = win.google?.translate?.TranslateElement;
    const container = document.getElementById(CONTAINER_ID);
    if (!TranslateElement || !container) return false;
    if (container.childElementCount > 0) return true;

    new TranslateElement(
        {
            pageLanguage: 'en',
            includedLanguages: INCLUDED_LANGUAGES,
            autoDisplay: false,
        },
        CONTAINER_ID,
    );
    return true;
}

// Google labels the rn option "Rundi"; keep the app's preferred name.
function relabelLanguages(root: HTMLElement | null): void {
    if (!root) return;
    root.querySelectorAll<HTMLOptionElement>('select.goog-te-combo option').forEach((option) => {
        if (option.value === 'rn' && option.textContent !== 'Kirundi') {
            option.textContent = 'Kirundi';
        }
    });
}

function translationTarget(): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]+)/);
    if (!match) return null;
    return decodeURIComponent(match[1]).split('/').filter(Boolean).pop() ?? null;
}

function hasActiveTranslation(): boolean {
    const target = translationTarget();
    return Boolean(target && target !== 'en');
}

function isConsolePath(pathname: string): boolean {
    return ['/admin', '/judge', '/superadmin'].some(
        (path) => pathname === path || pathname.startsWith(`${path}/`),
    );
}

function isDocumentTranslated(): boolean {
    const html = document.documentElement;
    const body = document.body;
    return (
        html.classList.contains('translated-ltr') ||
        html.classList.contains('translated-rtl') ||
        body.classList.contains('translated-ltr') ||
        body.classList.contains('translated-rtl') ||
        Boolean(document.querySelector('body > .skiptranslate'))
    );
}

function forceEnglishTranslation(): void {
    const { hostname } = window.location;
    document.cookie = 'googtrans=/en/en; path=/';
    document.cookie = `googtrans=/en/en; path=/; domain=${hostname}`;
    document.cookie = `googtrans=/en/en; path=/; domain=.${hostname}`;
}

export default function GoogleTranslate() {
    const pathname = usePathname();
    const hidden = isConsolePath(pathname);

    const containerRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(false);
    const [mounted, setMounted] = useState(false);
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

    useEffect(() => {
        if (!hidden) return;
        const translated = isDocumentTranslated();
        const target = translationTarget();
        if (!translated && (!target || target === 'en')) return;
        forceEnglishTranslation();
        if (translated) window.location.reload();
    }, [hidden]);

    useEffect(() => {
        if (hidden || !hasActiveTranslation()) return;
        const timer = window.setTimeout(() => setMounted(true), 0);
        return () => window.clearTimeout(timer);
    }, [hidden]);

    useEffect(() => {
        if (hidden || !mounted) return;

        let cancelled = false;
        let closeTimer: number | null = null;
        let labelObserver: MutationObserver | null = null;
        const container = containerRef.current;
        const onLanguageChange = (event: Event) => {
            if (!(event.target as HTMLElement)?.classList?.contains('goog-te-combo')) return;
            if (closeTimer) window.clearTimeout(closeTimer);
            closeTimer = window.setTimeout(() => setActive(false), 600);
        };
        container?.addEventListener('change', onLanguageChange);

        const timer = window.setTimeout(() => {
            loadScript()
                .then(() => {
                    if (cancelled) return;
                    setStatus(initializeWidget() ? 'ready' : 'error');
                    relabelLanguages(container);
                    if (container) {
                        labelObserver = new MutationObserver(() => relabelLanguages(container));
                        labelObserver.observe(container, { childList: true, subtree: true, characterData: true });
                    }
                })
                .catch(() => {
                    if (!cancelled) setStatus('error');
                });
        }, 0);

        return () => {
            labelObserver?.disconnect();
            container?.removeEventListener('change', onLanguageChange);
            if (closeTimer) window.clearTimeout(closeTimer);
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [mounted, hidden]);

    if (hidden) return null;

    return (
        <div className="fixed bottom-5 left-5 z-40 print:hidden">
            {!active && (
                <button
                    type="button"
                    onClick={() => {
                        setMounted(true);
                        setActive(true);
                    }}
                    aria-label="Translate page"
                    title="Translate page"
                    translate="no"
                    data-testid="google-translate-toggle"
                    className="flex items-center gap-2 rounded-full border border-white/10 bg-[#042f2e]/90 px-3.5 py-2 text-xs font-semibold text-turquoise-200 shadow-lg shadow-black/20 backdrop-blur transition-colors hover:border-gold-500/40 hover:text-gold-300"
                >
                    <Languages size={15} /> Translate
                </button>
            )}
            {mounted && (
                <div
                    className={`relative rounded-xl border border-white/10 bg-[#042f2e]/95 px-3 py-2 shadow-xl shadow-black/30 backdrop-blur ${
                        active ? '' : 'invisible pointer-events-none'
                    }`}
                >
                    <button
                        type="button"
                        onClick={() => setActive(false)}
                        aria-label="Close translator"
                        title="Close translator"
                        translate="no"
                        data-testid="google-translate-close"
                        className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-[#042f2e] text-turquoise-300 shadow-md transition-colors hover:border-gold-500/40 hover:text-gold-300"
                    >
                        <X size={12} />
                    </button>
                    <div id={CONTAINER_ID} ref={containerRef} />
                    {status === 'loading' && (
                        <span className="mt-1 flex items-center gap-1.5 text-[10px] text-turquoise-400">
                            <Loader2 size={11} className="animate-spin" /> Loading…
                        </span>
                    )}
                    {status === 'error' && (
                        <span className="block max-w-[180px] text-[10px] leading-snug text-amber-300">
                            Translation unavailable. Check your connection and reload.
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
