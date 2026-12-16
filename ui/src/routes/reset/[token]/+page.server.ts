import { setPasswordLoad } from '../../../lib/server/set-password.js';
import type { PageServerLoad } from './$types';

// The action comes with the RPC it calls, in Task B9b.
export const load: PageServerLoad = setPasswordLoad('reset');
