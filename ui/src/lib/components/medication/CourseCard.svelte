<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PillIcon from '@lucide/svelte/icons/pill';
	import DoseForm from '#lib/components/medication/DoseForm.svelte';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { Button } from '@hom3lab/tenant-kit-ui';
	import { inSentence, when } from '#lib/dates.js';
	import { overdueDose } from '#lib/due.js';
	import { dueTime, lastDoseLabel, scheduleLabel } from '#lib/medication.js';
	import { medicationEntryPath, medicationPath } from '#lib/paths.js';
	import type { Medication } from '#lib/types.js';

	let {
		course,
		kidId,
		requestKey,
		zone,
		now,
		filtered = false,
		amount = '',
		error = null
	}: {
		course: Medication;
		kidId: string;
		requestKey: string;
		zone: string;
		now: number;
		// The list beside the cards shows this course's doses only.
		filtered?: boolean;
		// What a refused one-tap submit for this course sent back.
		amount?: string;
		error?: string | null;
	} = $props();
</script>

<li class="@container flex flex-col gap-3 rounded-xl border bg-card p-3.5 [overflow-wrap:anywhere]">
	<!-- At 200 % text on a phone the name stands on a line of its own. -->
	<div class="flex items-center gap-3 @max-[14rem]:flex-wrap @max-[14rem]:justify-between">
		<span
			aria-hidden="true"
			class="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary-ink"
		>
			<PillIcon class="size-[22px]" />
		</span>
		<div
			class="flex min-w-0 flex-1 flex-col gap-0.5 @max-[14rem]:order-last @max-[14rem]:basis-full"
		>
			<h3 class="text-[17px] font-semibold">{course.name}</h3>
			<p class="text-[15px]">{course.dose}</p>
		</div>
		<Button
			href={medicationEntryPath(kidId, course.id)}
			data-drawer="Edit course"
			variant="outline"
			size="icon"
			aria-label="Edit {course.name}"
			title="Edit {course.name}"
		>
			<PencilIcon aria-hidden="true" class="size-5!" />
		</Button>
	</div>
	<div class="flex flex-col gap-0.5 text-sm">
		{#if course.overdue}
			<p class="mb-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] font-semibold">
				{overdueDose(when(course.overdue.dueAt, now, zone))}
				<!-- The words say it already. -->
				<StatusBadge status="overdue" aria-hidden="true" />
			</p>
		{/if}
		<p class="text-[13.5px] text-muted-foreground">
			{scheduleLabel(course.schedule, course.startAt, zone)}
		</p>
		<p>
			{#if course.lastDose}
				{lastDoseLabel(course.lastDose.givenAt, now, zone)}
			{:else}
				No dose logged yet
			{/if}
		</p>
		{#if course.nextDue}
			<p>Next due {inSentence(dueTime(course.nextDue.dueAt, now, zone))}</p>
		{/if}
	</div>
	<DoseForm id={course.id} name={course.name} {requestKey} value={amount} {error}>
		{#snippet actions()}
			<Button
				href="{medicationPath(kidId)}?medication={course.id}#doses-heading"
				aria-current={filtered ? 'true' : undefined}
				variant="outline"
				class="max-w-full px-4 text-center whitespace-normal aria-[current=true]:border-primary aria-[current=true]:bg-accent"
			>
				Show doses<span class="sr-only"> of {course.name}</span>
			</Button>
		{/snippet}
	</DoseForm>
</li>
