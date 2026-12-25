export const SECOND = 1000;
export const MINUTE = 60 * SECOND;

/** The server's moment while the page is open, in whole steps from its load's now on: a phone's own clock may be a day
    off, and it stops the timers of a page out of sight. */
export function ticking(loaded: () => number, step: number) {
	let now = $state(loaded());
	$effect(() => {
		const ahead = loaded() - Date.now();
		const tick = () => (now = Math.floor((Date.now() + ahead) / step) * step);
		tick();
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
