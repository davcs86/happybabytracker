import { error } from '@sveltejs/kit';
import { SAVE_FAILED } from '../constants';

const KEY = /^[A-Za-z0-9_-]{22,64}$/;

/** The key of a form that adds an entry: the API answers a repeat with the entry it has. None from a page of before. */
export function requestKey(form: FormData): string | undefined {
	const key = form.get('idempotency-key');
	if (key === null) return undefined;
	if (typeof key !== 'string' || !KEY.test(key)) error(400, SAVE_FAILED['server-error'].sentence);
	return key;
}

/** A page's key for the forms on it that add an entry. With JavaScript the kit's once gives each form its own. */
export const newRequestKey = () => crypto.randomUUID();
