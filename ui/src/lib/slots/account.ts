import type { ServerLoadEvent } from '@sveltejs/kit';
import type { Component } from 'svelte';
import type { Clients } from '@hom3lab/tenant-kit-server';
import ChildrenSection from '../components/account/ChildrenSection.svelte';
import DetailsSection from '../components/account/DetailsSection.svelte';
import DevicesSection from '../components/account/DevicesSection.svelte';
import NotificationsSection from '../components/account/NotificationsSection.svelte';

/** A section of the account page: the kit draws it after its own, in a card titled title. */
export type AccountSection = {
	/** Unique among the sections: keys the section's data. */
	id: string;
	title: string;
	/** Drawn in the card, given what load returned as data. */
	component: Component<{ data: any }>;
	/**
	 * Runs on the server for the account page, with the API's clients for the signed-in person. This module reaches the
	 * browser too, so nothing here may import server-only code ($lib/server): call the API through api.
	 */
	load?: (event: ServerLoadEvent, api: Clients) => unknown;
};

// Each section's forms post to a route of its own under /account (profile, sessions, notifications), which also
// shows the section as a page without JavaScript; the app's API is the request's (locals.api, lib/slots/handle.ts).
const parentOf = (event: ServerLoadEvent) =>
	event.locals.session?.kind === 'parent' ? (event.locals.session.parent ?? null) : null;

/** The app's own sections of the account page, in order. */
export const sections: AccountSection[] = [
	{
		id: 'details',
		title: 'Details',
		component: DetailsSection,
		load: (event) => ({ parent: parentOf(event) })
	},
	{
		id: 'devices',
		title: 'Signed-in devices',
		component: DevicesSection,
		load: async (event) => {
			const r = await event.locals.api.listSessions();
			return { sessions: r.ok ? r.data : null };
		}
	},
	{ id: 'children', title: 'Children you can see', component: ChildrenSection },
	{
		id: 'notifications',
		title: 'Notifications',
		component: NotificationsSection,
		load: (event) => ({ parent: parentOf(event) !== null })
	}
];
