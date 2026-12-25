import { loadAgain } from '@hom3lab/tenant-kit-ui';
import { LOAD_AGAIN_MS } from './constants';

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;

/** The server's moment while the page is open, in whole steps from its load's now on: a phone's own clock may be a day
    off or be put right meanwhile, and it stops the timers of a page out of sight. */
export function ticking(loaded: () => number, step: number) {
	let now = $state(loaded());
	$effect(() => {
		let moment = loaded();
		let clock = Date.now();
		let steady = performance.now();
		let asked = moment;
		const tick = () => {
			const passed = Date.now() - clock;
			const ran = performance.now() - steady;
			clock += passed;
			steady += ran;
			// No clock's setting moves the steady one, but it may stand still in sleep: only the server tells the two apart.
			moment += Math.max(passed, ran);
			now = Math.floor(moment / step) * step;
			if (Math.abs(passed - ran) > MINUTE) loadAgain();
			if (document.hidden || moment - asked <= LOAD_AGAIN_MS) return;
			asked = moment;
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
