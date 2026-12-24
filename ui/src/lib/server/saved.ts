import { redirect } from '@sveltejs/kit';
import type { Saved } from '../constants';

/** Goes where a save leads. The script says there what was saved; without it the address does, for the layout. */
export function redirectSaved(request: Request, path: string, said: Saved): never {
	const to = new URL(path, request.url);
	if (!request.headers.has('x-sveltekit-action')) to.searchParams.set('saved', said);
	redirect(303, `${to.pathname}${to.search}${to.hash}`);
}
