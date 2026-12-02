import { formatAge } from '#lib/format.js';
import { ageHeader, ageLines } from '#lib/growth.js';
import { todayInOrUtc } from '#lib/time-zone.js';
import { currentKidId } from '#lib/server/current-kid.js';
import { failPage } from '#lib/server/outcome.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, cookies, params }) => {
	const r = await locals.api.listKids();
	if (!r.ok) failPage(r);
	const kidId = params.kid ?? currentKidId(r.data, cookies);
	const kid = r.data.find((k) => k.id === kidId) ?? null;
	// The switch is hidden-or-shown only: a failed read hides nothing. Only a kid with a recorded
	// gestation can have a corrected age, and the API alone decides it.
	const [modules, home] = await Promise.all([
		kid ? locals.api.modules(kid.id) : null,
		kid && kid.gestationWeeks !== null ? locals.api.home(kid.id) : null
	]);
	const today = kid ? todayInOrUtc(kid.timeZone) : null;
	return {
		kids: r.data,
		kid,
		modules: modules?.ok ? modules.data : null,
		kidAge:
			kid && today
				? ageLines(
						ageHeader(
							formatAge(kid.birthDate, today),
							home?.ok ? home.data.correctedBirthDate : null,
							today
						),
						kid.gestationWeeks,
						kid.gestationDays
					)
				: null,
		ages: Object.fromEntries(
			r.data.map((k) => [k.id, formatAge(k.birthDate, todayInOrUtc(k.timeZone))])
		)
	};
};
