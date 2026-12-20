import assert from 'node:assert/strict';
import test from 'node:test';
import {
    PHONE_ERROR_MESSAGE,
    formatPhoneInput,
    isDisposableEmailDomain,
    isValidEmail,
    isValidPhone,
    isValidRealEmail,
    validateEmailAddress,
    validatePhone,
} from '../src/lib/validation.ts';

test('phone accepts the strict +257 format only', () => {
    assert.equal(isValidPhone('+257 69 35 23 15'), true);
    assert.equal(isValidPhone('+257 77 12 34 56'), true);

    assert.equal(isValidPhone('69 35 23 15'), false);
    assert.equal(isValidPhone('+257 69 35 23 1'), false);
    assert.equal(isValidPhone('+257 69 35 23 150'), false);
    assert.equal(isValidPhone('+257 69 123 456'), false);
    assert.equal(isValidPhone('+258 69 35 23 15'), false);
    assert.equal(isValidPhone('+257 09 35 23 15'), false);
    assert.equal(validatePhone(''), 'Phone is required');
    assert.equal(validatePhone('069352315'), PHONE_ERROR_MESSAGE);
});

test('phone input is formatted as the user types', () => {
    assert.equal(formatPhoneInput('69352315'), '+257 69 35 23 15');
    assert.equal(formatPhoneInput('+25769352315'), '+257 69 35 23 15');
    assert.equal(formatPhoneInput('069352315'), '+257 69 35 23 15');
    assert.equal(formatPhoneInput('6'), '+257 6');
    assert.equal(formatPhoneInput('+257 69'), '+257 69');
    assert.equal(formatPhoneInput(''), '');
    assert.equal(formatPhoneInput('69352315999'), '+257 69 35 23 15');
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
