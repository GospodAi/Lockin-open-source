import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAuthErrorMessage, isUnauthorizedDomainError } from './authError.ts';

test('isUnauthorizedDomainError detects Firebase auth/unauthorized-domain by code or message', () => {
  assert.equal(isUnauthorizedDomainError({ code: 'auth/unauthorized-domain' }), true);
  assert.equal(
    isUnauthorizedDomainError(new Error('Firebase: Error (auth/unauthorized-domain).')),
    true
  );
  assert.equal(isUnauthorizedDomainError({ code: 'auth/popup-closed-by-user' }), false);
  assert.equal(isUnauthorizedDomainError(null), false);
});

test('formatAuthErrorMessage includes hostname when auth/unauthorized-domain is thrown', () => {
  const msg = formatAuthErrorMessage(
    { code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' },
    'ais-dev-example.europe-west2.run.app'
  );
  assert.ok(msg.includes('auth/unauthorized-domain'));
  assert.ok(msg.includes('ais-dev-example.europe-west2.run.app'));
});

test('formatAuthErrorMessage falls back to Error message for other auth errors', () => {
  const msg = formatAuthErrorMessage(new Error('Popup closed by user'), 'localhost');
  assert.equal(msg, 'Popup closed by user');
});
