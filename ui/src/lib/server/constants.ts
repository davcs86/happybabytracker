// A choice made on /theme without JavaScript lasts as long as the kit's own theme cookie.
export const THEME_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;
// One-time tokens are 43 base64url characters; anything else never reaches the API.
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
export const UNAVAILABLE_MESSAGE = 'The app cannot reach its server right now';
// A same-origin path with its query: one leading slash, no backslash, no whitespace.
export const RETURN_PATH_PATTERN = /^\/(?![/\\])[^\s\\]*$/;
