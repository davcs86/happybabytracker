import { error, fail, redirect } from '@sveltejs/kit';
import type { SENTENCES } from '@hom3lab/tenant-kit-ui';
import type { ApiResult } from './hbt-api';
import { SAVE_FAILED, UNREACHABLE } from '../constants';
import { NOT_FOUND_MESSAGE } from './constants';

export type ApiFailure = Extract<ApiResult<unknown>, { ok: false }>;

// No grant (404) and a caregiver on a guardian page (403) show the same 404 page.
export function failPage(r: ApiFailure): never {
	if (r.reason === 'not_found' || r.reason === 'forbidden') error(404, NOT_FOUND_MESSAGE);
	if (r.reason === 'unauthorized' && r.code === 'no_session') redirect(303, '/login');
	// Any other 401 (internal token refused) is a deployment fault, shown as unavailable.
	if (r.reason === 'unavailable' || r.reason === 'unauthorized') error(503, UNREACHABLE);
	error(500, 'Something went wrong');
}

// The kit's own sentence: its type, which pnpm check holds this to. Node, which runs the unit specs, cannot load the kit.
const NO_ANSWER: (typeof SENTENCES)['noAnswer'] =
	'No answer. We can’t tell whether it worked. Check before you try again.';

// The kit's own sentence, as above, for a save that was sent again after a change to it.
const ALREADY_SAVED: (typeof SENTENCES)['alreadySaved'] =
	'This was already saved, with the values from before your change. You can change it in the list.';

/** The status and the words of a save that the API did not refuse. Past its time limit it may have been stored. */
export function saveFailed(r: ApiFailure) {
	if (r.code === 'idempotency_key_reused') return { status: 409, message: ALREADY_SAVED };
	if (r.code === 'no_answer') return { status: 504, message: NO_ANSWER };
	return {
		status: r.reason === 'unavailable' ? 503 : 500,
		message: SAVE_FAILED['server-error'].sentence
	};
}

// The catch-all for an action: a refused page is 404, anything else a page-level message.
export function failAction<T extends object>(r: ApiFailure, extra: T) {
	if (r.reason === 'not_found' || r.reason === 'forbidden' || r.reason === 'unauthorized') {
		failPage(r);
	}
	const { status, message } = saveFailed(r);
	return fail(status, { ...extra, message });
}
