'use client';

import { countryCodeFor } from '@/lib/countries';
import {
    MAX_PHONE_LENGTH,
    formatPhoneInput,
    phonePlaceholder,
    supportsPhoneCountry,
} from '@/lib/validation';

type PhoneInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type'> & {
    value: string;
    country: string | null | undefined;
    onChange: (value: string) => void;
};

export default function PhoneInput({ value, country, onChange, className = '', disabled, ...props }: PhoneInputProps) {
    const code = countryCodeFor(country);
    const supported = code ? supportsPhoneCountry(code) : false;
    const placeholder = code
        ? supported
            ? phonePlaceholder(code)
            : 'Phone not supported for this country'
        : 'Select a country first';

    return (
        <input
            {...props}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={value}
            onChange={(event) => onChange(formatPhoneInput(event.target.value, code))}
            disabled={disabled || !supported}
            maxLength={MAX_PHONE_LENGTH}
            placeholder={placeholder}
            className={className}
        />
    );
}
