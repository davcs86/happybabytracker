import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// The page of the signed-in devices until kit v1.7.0, which lists them on the account page.
export const load: PageServerLoad = () => redirect(308, '/account');
