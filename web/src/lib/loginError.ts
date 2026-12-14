import { ApiError } from '../api/client';

/** What went wrong, in words that tell the user what to do next. */
export function loginError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'Username or password is incorrect.';
    if (err.status === 429) return err.message.startsWith('Too many failed sign-ins')
      ? err.message
      : 'Too many attempts. Wait a minute and try again.';
    return 'The server had a problem signing you in. Try again in a moment.';
  }
  return 'Could not reach the server. Check your connection and try again.';
}
