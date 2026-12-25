import type { ServerLoadEvent } from '@sveltejs/kit';
import type { AccountSection } from '../account-sections.js';
import ChildrenSection from '../components/account/ChildrenSection.svelte';
import DetailsSection from '../components/account/DetailsSection.svelte';
import NotificationsSection from '../components/account/NotificationsSection.svelte';
import { devicesSection } from '../devices-section.js';

// The Details form posts to a route of its own, /account/profile, which also shows a refusal without JavaScript; the
// parent is the request's (locals.session, lib/slots/handle.ts).
const parentOf = (event: ServerLoadEvent) =>
	event.locals.session?.kind === 'parent' ? (event.locals.session.parent ?? null) : null;

/** The app's own sections of the account page, in order. */
export const sections: AccountSection[] = [
	{
		id: 'details',
		title: 'Details',
		column: 'main',
		component: DetailsSection,
		load: (event) => ({ parent: parentOf(event) })
	},
	devicesSection,
	{ id: 'children', title: 'Children you can see', component: ChildrenSection },
	{
		id: 'notifications',
		title: 'Notifications',
		component: NotificationsSection,
		load: (event) => ({ parent: parentOf(event) !== null })
	}
];
