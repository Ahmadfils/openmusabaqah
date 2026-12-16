'use client';

import { Component, type ReactNode } from 'react';
import { AlertCircle, X } from 'lucide-react';

export default class ReaderErrorBoundary extends Component<
    { children: ReactNode; onClose: () => void },
    { error: Error | null }
> {
    state = { error: null as Error | null };

    static getDerivedStateFromError(error: Error) {
        return { error };
    }

    render() {
        if (this.state.error) {
            return (
                <div className="fixed inset-0 z-[130] flex items-center justify-center bg-turquoise-950 p-6">
                    <div className="max-w-md rounded-2xl border border-gold-500/20 bg-turquoise-950 p-6 text-center">
                        <AlertCircle size={28} className="mx-auto mb-3 text-gold-400" />
                        <h2 className="text-lg font-black text-white">The Mushaf reader stopped</h2>
                        <p className="mt-2 text-xs leading-relaxed text-turquoise-400">
                            {this.state.error.message || 'An unexpected error occurred while rendering the reader.'}
                        </p>
                        <button
                            type="button"
                            onClick={this.props.onClose}
                            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-gold-500/30 bg-gold-500/10 px-4 py-2 text-xs font-bold text-gold-300 hover:bg-gold-500/20"
                        >
                            <X size={14} /> Back to the judge console
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}
