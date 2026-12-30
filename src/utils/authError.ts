export function isUnauthorizedDomainError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybeCode = (err as { code?: unknown }).code;
  if (maybeCode === 'auth/unauthorized-domain') return true;
  const maybeMessage = (err as { message?: unknown }).message;
  return typeof maybeMessage === 'string' && maybeMessage.includes('auth/unauthorized-domain');
}

export function formatAuthErrorMessage(err: unknown, hostname?: string): string {
  const resolvedHost =
    hostname !== undefined
      ? hostname
      : typeof window !== 'undefined'
        ? window.location.hostname
        : '';

  if (isUnauthorizedDomainError(err)) {
    const hostDisplay = resolvedHost || 'unknown-host';
    return `Firebase Auth error (auth/unauthorized-domain). Add this hostname to Authorized Domains in Firebase Console: ${hostDisplay}`;
  }

  return err instanceof Error ? err.message : 'Google Sign-In failed.';
}
