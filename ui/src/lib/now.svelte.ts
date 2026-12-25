export const SECOND = 1000;
export const MINUTE = 60 * SECOND;

/** The moment while the page is open, in whole steps from start on. A phone stops the timers of a page out of sight. */
export function ticking(start: () => number, step: number) {
	let now = $state(start());
	$effect(() => {
		const tick = () => (now = Math.floor(Date.now() / step) * step);
		const id = setInterval(tick, SECOND);
		document.addEventListener('visibilitychange', tick);
		return () => {
			clearInterval(id);
			document.removeEventListener('visibilitychange', tick);
		};
	});
	return {
		get now() {
			return now;
		}
	};
}
