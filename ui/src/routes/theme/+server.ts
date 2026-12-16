import { redirect } from '@sveltejs/kit';
import { THEME_COOKIE } from '@hom3lab/tenant-kit-ui';
import { THEME_COOKIE_MAX_AGE_S } from '../../lib/server/constants.js';
import { parseTheme, returnPath } from '../../lib/server/theme.js';
import type { RequestHandler } from './$types';

// Works without JavaScript: the page posts here and comes back. The cookie is the kit's, which its script reads.
export const POST: RequestHandler = async ({ request, cookies, url }) => {
	const form = await request.formData();
	const theme = parseTheme(form.get('theme'));
	if (theme) {
		cookies.set(THEME_COOKIE, theme, {
			path: '/',
			httpOnly: false,
			secure: url.protocol === 'https:',
			sameSite: 'lax',
			maxAge: THEME_COOKIE_MAX_AGE_S
		});
	}
	redirect(303, returnPath(form.get('return')));
};
