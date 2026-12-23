<script lang="ts">
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import CheckIcon from '@lucide/svelte/icons/check';
	import CircleIcon from '@lucide/svelte/icons/circle';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { Badge } from '@hom3lab/tenant-kit-ui';
	import type { VaccineStatus } from '#lib/types.js';
	import { statusLabel } from '#lib/vaccines.js';

	let { status, ...rest }: { status: VaccineStatus; id?: string; 'aria-hidden'?: 'true' } = $props();

	// A status is a word, an icon and a border shape; colour is never the only signal.
	const BADGE: Record<VaccineStatus, { icon: typeof CheckIcon; class: string }> = {
		given: { icon: CheckIcon, class: 'border-transparent bg-accent text-primary-ink' },
		due: { icon: CircleIcon, class: 'border-[1.5px] border-primary text-primary-ink' },
		overdue: {
			icon: ClockIcon,
			class: 'border-[1.5px] border-dashed border-primary text-primary-ink'
		},
		upcoming: { icon: CalendarIcon, class: '' },
		dismissed: { icon: MinusIcon, class: '' },
		available: { icon: PlusIcon, class: 'border-dotted border-muted-foreground' }
	};
	const b = $derived(BADGE[status]);
</script>

<Badge {...rest} class={b.class}><b.icon aria-hidden="true" />{statusLabel(status)}</Badge>
