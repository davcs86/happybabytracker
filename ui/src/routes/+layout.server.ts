import { formatAge } from '#lib/format.js';
import { ageHeader, ageLines } from '#lib/growth.js';
import { todayInOrUtc } from '#lib/time-zone.js';
import { justSaved } from '#lib/server/cookie.js';
import { currentKidId } from '#lib/server/current-kid.js';
import { failPage } from '#lib/server/outcome.js';
import type { ShellData } from '#lib/shell.js';
import type { LayoutServerLoad } from './$types';

// A signed-in parent's children for the shell (lib/slots/Layout.svelte) and the pages: the kit's (app) layout gives
// only the user, so this layout reads them, as the legacy (app) layout did.
export const load: LayoutServerLoad = async ({ locals, cookies, params }) => {
	const session = locals.session;
	const saved = justSaved(cookies);
	if (session?.kind !== 'parent') {
		const ages: Record<string, string> = {};
		return { session, saved, kids: [], kid: null, modules: null, kidAge: null, ages, shell: null };
	}
	const r = await locals.api.listKids();
	if (!r.ok) failPage(r);
	const kidId = (params as { kid?: string }).kid ?? currentKidId(r.data, cookies);
	const kid = r.data.find((k) => k.id === kidId) ?? null;
	// The switch is hidden-or-shown only: a failed read hides nothing. Only a kid with a recorded
	// gestation can have a corrected age, and the API alone decides it.
	const [modules, home] = await Promise.all([
		kid ? locals.api.modules(kid.id) : null,
		kid && kid.gestationWeeks !== null ? locals.api.home(kid.id) : null
	]);
	const today = kid ? todayInOrUtc(kid.timeZone) : null;
	const kidAge =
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
			: null;
	const ages = Object.fromEntries(
		r.data.map((k) => [k.id, formatAge(k.birthDate, todayInOrUtc(k.timeZone))])
	);
	const shell: ShellData = { kids: r.data, kid, ages, kidAge };
	return {
		session,
		saved,
		kids: r.data,
		kid,
		modules: modules?.ok ? modules.data : null,
		kidAge,
		ages,
		shell
	};
};
