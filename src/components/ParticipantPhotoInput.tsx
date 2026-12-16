'use client';

import { useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import { compressParticipantPhoto } from '@/lib/photo-compress';

export default function ParticipantPhotoInput({
    photo,
    existingUrl,
    onPhotoChange,
    onRemove,
    disabled = false,
    label = 'Passport photo (optional)',
}: {
    photo: string;
    existingUrl?: string | null;
    onPhotoChange: (dataUrl: string) => void;
    onRemove: () => void;
    disabled?: boolean;
    label?: string;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const preview = photo || existingUrl || null;

    const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setBusy(true);
        setError('');
        try {
            const dataUrl = await compressParticipantPhoto(file);
            onPhotoChange(dataUrl);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to process this image');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div>
            <label className="admin-label">{label}</label>
            <div className="flex items-center gap-3">
                <ParticipantAvatar src={preview} size="lg" />
                <div className="min-w-0">
                    <input
                        ref={inputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleFile}
                    />
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={disabled || busy}
                            onClick={() => inputRef.current?.click()}
                            className="flex items-center gap-1.5 rounded-lg border border-gold-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-40"
                        >
                            {busy ? <Loader2 size={12} className="animate-spin" /> : <Camera size={12} />}
                            {preview ? 'Change photo' : 'Upload photo'}
                        </button>
                        {preview && (
                            <button
                                type="button"
                                disabled={disabled || busy}
                                onClick={onRemove}
                                className="flex items-center gap-1.5 rounded-lg border border-red-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-40"
                            >
                                <Trash2 size={12} /> Remove
                            </button>
                        )}
                    </div>
                    <p className="mt-1 text-[10px] text-turquoise-500">Compressed automatically before upload.</p>
                    {error && <p className="mt-1 text-[10px] text-red-300">{error}</p>}
                </div>
            </div>
        </div>
    );
}
