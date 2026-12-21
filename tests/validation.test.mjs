import assert from 'node:assert/strict';
import test from 'node:test';
import {
    PHONE_COUNTRY_REQUIRED_MESSAGE,
    formatPhoneInput,
    isDisposableEmailDomain,
    isValidEmail,
    isValidPhone,
    isValidRealEmail,
    phonePlaceholder,
    supportsPhoneCountry,
    validateEmailAddress,
    validatePhone,
} from '../src/lib/validation.ts';

test('phone validation follows the selected country format', () => {
    assert.equal(isValidPhone('+257 69 35 23 15', 'BI'), true);
    assert.equal(isValidPhone('+257 77 12 34 56', 'BI'), true);
    assert.equal(isValidPhone('+1 201 555 0123', 'US'), true);
    assert.equal(isValidPhone('+1 416 555 0123', 'CA'), true);
    assert.equal(isValidPhone('+33 6 12 34 56 78', 'FR'), true);
    assert.equal(isValidPhone('+44 7400 123456', 'GB'), true);

    assert.equal(isValidPhone('69 35 23 15', 'BI'), false);
    assert.equal(isValidPhone('+257 69 35 23 1', 'BI'), false);
    assert.equal(isValidPhone('+257 69 35 23 150', 'BI'), false);
    assert.equal(isValidPhone('+257 69 123 456', 'BI'), false);
    assert.equal(isValidPhone('+258 69 35 23 15', 'BI'), false);
    assert.equal(isValidPhone('+33 6 12 34 56 78', 'BI'), false);
    assert.equal(isValidPhone('+1 201 555 0123', 'CA'), false);

    assert.equal(validatePhone('', 'BI'), 'Phone is required');
    assert.equal(validatePhone('+257 69 35 23 15', null), PHONE_COUNTRY_REQUIRED_MESSAGE);
    assert.equal(
        validatePhone('+25769352315', 'BI'),
        'Phone must use the format +257 69 35 23 15',
    );
    assert.equal(validatePhone('+33 6 12 34 56 78', 'BI'), 'Phone number does not match the selected country');
    assert.equal(validatePhone('+257 69 35 23 15', 'AQ'), 'Phone numbers are not supported for the selected country');
    assert.equal(
        validatePhone('+257 69 35 23 15 ext. 12', 'BI'),
        'Enter a valid phone number for the selected country (format: +257 69 35 23 15)',
    );
    assert.equal(
        validatePhone('+257 69 35 23 15 99', 'BI'),
        'Enter a valid phone number for the selected country (format: +257 69 35 23 15)',
    );
});

test('phone input formats according to the selected country', () => {
    assert.equal(formatPhoneInput('69352315', 'BI'), '+257 69 35 23 15');
    assert.equal(formatPhoneInput('+25769352315', 'BI'), '+257 69 35 23 15');
    assert.equal(formatPhoneInput('069352315', 'BI'), '+257 69 35 23 15');
    assert.equal(formatPhoneInput('6', 'BI'), '+257 6');
    assert.equal(formatPhoneInput('2015550123', 'US'), '+1 201 555 0123');
    assert.equal(formatPhoneInput('0612345678', 'FR'), '+33 6 12 34 56 78');
    assert.equal(formatPhoneInput('+33612345678', 'FR'), '+33 6 12 34 56 78');
    assert.equal(formatPhoneInput('69352315', ''), '');
    assert.equal(formatPhoneInput('', 'BI'), '');
    assert.equal(formatPhoneInput('693523159999', 'BI'), '+257 69 35 23 15');
    assert.equal(formatPhoneInput('+257693523159999', 'BI'), '+257 69 35 23 15');
    assert.equal(formatPhoneInput('201555012399', 'US'), '+1 201 555 0123');
    assert.equal(formatPhoneInput('+3361234567899', 'FR'), '+33 6 12 34 56 78');
    assert.equal(formatPhoneInput('+33612345678', 'BI'), '');
    assert.equal(formatPhoneInput('+257', 'BI'), '+257');
    assert.equal(formatPhoneInput('25712345', 'BI'), '+257 25 71 23 45');

    assert.equal(phonePlaceholder('BI'), '+257 69 35 23 15');
    assert.equal(phonePlaceholder('US'), '+1 ...');
    assert.equal(supportsPhoneCountry('BI'), true);
    assert.equal(supportsPhoneCountry('AQ'), false);
});

test('email validation rejects malformed and non-real addresses', () => {
    assert.equal(isValidEmail('contact@openmusabaqah.org'), true);
    assert.equal(isValidRealEmail('contact@openmusabaqah.org'), true);

    assert.equal(isValidEmail('plainaddress'), false);
    assert.equal(isValidEmail('user@site'), false);
    assert.equal(isValidEmail('user@site.c'), false);
    assert.equal(isValidEmail('user@-site.org'), false);
    assert.equal(isValidEmail('user@site_.org'), false);
    assert.equal(isValidEmail('user..name@site.org'), false);
    assert.equal(isValidEmail(`${'a'.repeat(65)}@site.org`), false);

    assert.equal(isDisposableEmailDomain('mailinator.com'), true);
    assert.equal(isDisposableEmailDomain('sub.yopmail.com'), true);
    assert.equal(isDisposableEmailDomain('example.com'), true);
    assert.equal(isDisposableEmailDomain('site.local'), true);
    assert.equal(validateEmailAddress('user@mailinator.com'), 'Temporary or disposable email addresses are not allowed');
    assert.equal(validateEmailAddress('user@example.org'), 'Temporary or disposable email addresses are not allowed');
    assert.equal(validateEmailAddress('bad-email'), 'Enter a valid email address');
});
