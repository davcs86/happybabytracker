import { redeemWithPassword, setPasswordLoad, startInviteSso } from '../../../lib/server/set-password.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = setPasswordLoad('invite');

export const actions: Actions = { password: redeemWithPassword, sso: startInviteSso };
