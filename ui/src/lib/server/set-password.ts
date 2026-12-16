import { error, type RequestEvent } from '@sveltejs/kit';
import { TOKEN_PATTERN, UNAVAILABLE_MESSAGE } from './constants.js';
import { server } from './api.js';
import type { FinishBy, SetPasswordPage } from '../set-password.js';

/** Which link: an invite sets a new parent's first password, a reset a forgotten one. */
export type LinkKind = 'invite' | 'reset';

const finishBy = (kind: LinkKind): FinishBy => {
	const { offer } = server();
	if (kind === 'reset') return offer.password ? 'password' : 'off';
	return offer.password ? (offer.sso ? 'both' : 'password') : 'sso';
};

/**
 * The load of /invite/[token] and /reset/[token]. A token outside TOKEN_PATTERN is an invalid link without a call;
 * any other is looked up through the API, which Task B9b wires (B8's RPC), so until then the page answers 503.
 */
export const setPasswordLoad =
	(kind: LinkKind) =>
	({ params }: RequestEvent<{ token: string }>): SetPasswordPage => {
		if (!TOKEN_PATTERN.test(params.token)) return { valid: false, finishBy: finishBy(kind) };
		error(503, UNAVAILABLE_MESSAGE);
	};
