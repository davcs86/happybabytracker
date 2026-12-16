/** How a link's page lets the person finish: a password, single sign-on, either, or neither (password sign-in off). */
export type FinishBy = 'password' | 'sso' | 'both' | 'off';

/** What /invite/[token] and /reset/[token] render. */
export type SetPasswordPage =
	| { valid: true; username: string; finishBy: FinishBy }
	| { valid: false; finishBy: FinishBy };
