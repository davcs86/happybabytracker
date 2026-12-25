import { fail } from '@sveltejs/kit';

/** A refused field, and what is said of it where the field's own message does not fit. */
export type Refusal = { field: string; message?: string | null };

/** What a form reader answers: the input, or every refused field with its message, the one the API names first. */
export function readResult<V, I>(
	values: V,
	input: I,
	refusals: Refusal[],
	messages: Record<string, string>
): {
	values: V;
	input: I | null;
	field: string | null;
	message: string | null;
	fields: Record<string, string>;
} {
	if (refusals.length === 0) return { values, input, field: null, message: null, fields: {} };
	return {
		values,
		input: null,
		field: refusals[0].field,
		message: refusals[0].message ?? null,
		fields: Object.fromEntries(refusals.map((r) => [r.field, r.message ?? messages[r.field]]))
	};
}

/** The answer of a form with refused fields: each message lands on its input. */
export function fieldsFailure<V, T extends object>(
	values: V,
	fields: Record<string, string>,
	extra: T,
	status = 422
) {
	const [field, message] = Object.entries(fields)[0];
	return fail(status, { ...extra, values, field, message, fields });
}
