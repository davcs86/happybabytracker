import { redeemWithPassword, setPasswordLoad } from '../../../lib/server/set-password.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = setPasswordLoad('reset');

export const actions: Actions = { default: redeemWithPassword };
