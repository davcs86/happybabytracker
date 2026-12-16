import { setPasswordLoad } from '../../../lib/server/set-password.js';
import type { PageServerLoad } from './$types';

// The actions (a password, single sign-on) come with the RPCs they call, in Task B9b.
export const load: PageServerLoad = setPasswordLoad('invite');
