'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useI18n } from '@/i18n/client';

type PasswordInputProps = React.InputHTMLAttributes<HTMLInputElement> & {
    leftIcon?: React.ReactNode;
};

export default function PasswordInput({ leftIcon, className = '', ...props }: PasswordInputProps) {
    const { dict } = useI18n();
    const [visible, setVisible] = useState(false);

    return (
        <div className="relative">
            {leftIcon && (
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-turquoise-500">
                    {leftIcon}
                </span>
            )}
            <input
                {...props}
                type={visible ? 'text' : 'password'}
                className={`${className} pr-11 ${leftIcon ? 'pl-11' : ''}`}
            />
            <button
                type="button"
                onClick={() => setVisible((current) => !current)}
                aria-label={visible ? dict.password.hide : dict.password.show}
                title={visible ? dict.password.hide : dict.password.show}
                tabIndex={-1}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-turquoise-500 transition-colors hover:text-gold-300 focus:outline-none focus-visible:text-gold-300"
            >
                {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
        </div>
    );
}
