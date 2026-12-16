import { text } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

// The API's reminder health (B8's GetRemindersHealth): ok, or the refusal's status, 503 when it does not answer.
export const GET: RequestHandler = async ({ locals }) => {
	const r = await locals.api.remindersHealth();
	if (r.ok) return text('ok');
	return text('unavailable', { status: r.status >= 400 ? r.status : 503 });
};
