import { loadAgain } from '@hom3lab/tenant-kit-ui';
import { HELD_PRESSES_MS, SEEN_AGAIN_MS } from './constants';

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;

function holdPresses() {
	const held = (event: MouseEvent) => {
		// A key's press is for the button that has the focus.
		if (!event.detail || !(event.target as Element).closest('main button')) return;
		event.preventDefault();
		event.stopImmediatePropagation();
	};
	document.addEventListener('click', held, true);
	setTimeout(() => document.removeEventListener('click', held, true), HELD_PRESSES_MS);
}

/** The server's moment while the page is open, in whole steps from its load's now on: a phone's own clock may be a day
    off or be put right meanwhile, and it stops the timers of a page out of sight. */
export function ticking(loaded: () => number, step: number) {
	let now = $state(loaded());
	// The page has asked for its data by itself, and they have not come yet.
	let asked = false;
	$effect(() => {
		let moment = loaded();
		if (asked) holdPresses();
		asked = false;
		let clock = Date.now();
		let steady = performance.now();
		let seen = moment;
		const tick = () => {
			const passed = Date.now() - clock;
			const ran = performance.now() - steady;
			clock += passed;
			steady += ran;
			// No clock's setting moves the steady one, but it may stand still in sleep: only the server tells the two apart.
			moment += Math.max(passed, ran);
			now = Math.floor(moment / step) * step;
			const away = !document.hidden && moment - seen > SEEN_AGAIN_MS;
			if (!document.hidden) seen = moment;
			if (!away && Math.abs(passed - ran) <= MINUTE) return;
			asked = true;
			loadAgain();
		};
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
