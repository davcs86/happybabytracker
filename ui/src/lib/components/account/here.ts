import { applyAction, type SubmitFunction } from '$app/forms';
import { invalidateAll } from '$app/navigation';

/**
 * A section's form posts to a route of its own (the kit's account page has only its password action); its answer
 * is applied to the page the section is on, and a save reloads that page's data.
 */
export const inSection: SubmitFunction = () => {
	return async ({ result, update }) => {
		if (result.type === 'success' || result.type === 'failure') {
			// Reloading first: an invalidation would clear the answer applied before it.
			if (result.type === 'success') await invalidateAll();
			await applyAction(result);
			return;
		}
		await update({ reset: false });
	};
};
