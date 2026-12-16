// Client-safe: the browser checks these too, so they cannot live under lib/server.
// The child switcher shows its search field above this many children.
export const FIND_CHILD_MIN = 6;
// The API's MinPasswordLen: a parent's password, set from an invite or a reset link.
export const MIN_PASSWORD_LEN = 12;
export const INVITE_VALIDITY = '72 hours';
export const RESET_VALIDITY = '1 hour';
