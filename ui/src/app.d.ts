import type { Api } from '#lib/server/hbt-api.js';
import type { Session } from '#lib/types.js';

declare global {
	namespace App {
		interface Locals {
			/** happybabytracker's API for this request, as the person who made it (lib/slots/handle.ts). */
			api: Api;
			/** The signed-in parent's profile or the admin; null when signed out or the session is the kit's alone. */
			session: Session | null;
		}
	}
}

export {};
