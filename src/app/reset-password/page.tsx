import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import ResetPasswordClient from './ResetPasswordClient';

export default function ResetPasswordPage() {
    return (
        <Suspense
            fallback={
                <main className="min-h-screen flex items-center justify-center">
                    <Loader2 className="animate-spin text-gold-500" size={36} />
                </main>
            }
        >
            <ResetPasswordClient />
        </Suspense>
    );
}
