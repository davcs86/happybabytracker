import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// A parent lands on their current child's home, with what the last save said; with no child, here, to add one.
export const load: PageServerLoad = async ({ parent, url }) => {
	const { kid } = await parent();
	if (kid) redirect(303, `/kids/${kid.id}${url.search}`);
};
