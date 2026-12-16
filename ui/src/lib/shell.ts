/** A child as the shell shows it: the header's button and the switcher's rows. */
export type ShellKid = { id: string; name: string; role: 'guardian' | 'caregiver' };

/**
 * What the shell shows of the signed-in parent's children. A page's data carries it as `shell` (Task B9b's layout
 * load, from the API); a page without it, as every page is until then, gets the shell with no child.
 */
export type ShellData = {
	kids: ShellKid[];
	kid: ShellKid | null;
	/** Each child's age, by id. */
	ages: Record<string, string>;
	/** The current child's age, and a baby born early's corrected age. */
	kidAge: { born: string; corrected: string | null } | null;
};

/** The shell's data in a page's data, if the page carries it. */
export const shellOf = (data: Record<string, unknown>): ShellData | null =>
	(data.shell as ShellData | undefined) ?? null;
