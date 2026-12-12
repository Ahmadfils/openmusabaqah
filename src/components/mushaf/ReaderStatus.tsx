'use client';

import { useEffect, useState } from 'react';
import { HardDrive, Wifi, WifiOff } from 'lucide-react';

import { getMushafCache } from '@/lib/mushaf/cache/store';

export default function ReaderStatus() {
    const [online, setOnline] = useState(true);
    const [cached, setCached] = useState<number | null>(null);

    useEffect(() => {
        const update = () => setOnline(navigator.onLine);
        update();
        window.addEventListener('online', update);
        window.addEventListener('offline', update);
        return () => {
            window.removeEventListener('online', update);
            window.removeEventListener('offline', update);
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const usage = await getMushafCache().usage();
                if (!cancelled) setCached(usage.count);
            } catch {
                if (!cancelled) setCached(null);
            }
        };
        void load();
        const timer = setInterval(load, 30_000);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, []);

    return (
        <div className="pointer-events-none absolute bottom-16 right-3 z-20 flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-turquoise-400 backdrop-blur">
            {online ? <Wifi size={11} className="text-emerald-400" /> : <WifiOff size={11} className="text-gold-400" />}
            <span>{online ? 'Online' : 'Offline'}</span>
            {cached !== null && (
                <span className="flex items-center gap-1 text-turquoise-500">
                    <HardDrive size={11} /> {cached}
                </span>
            )}
        </div>
    );
}
