<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';
	import ZoomInIcon from '@lucide/svelte/icons/zoom-in';
	import ZoomOutIcon from '@lucide/svelte/icons/zoom-out';
	import { Chart, ChartClipPath, Svg, Tooltip, type ChartState } from 'layerchart';
	import { onMount, tick } from 'svelte';
	import { Button } from '@hom3lab/tenant-kit-ui';
	import { CHART_VALUE_DECIMALS, GROWTH_ZOOM_MAX } from '#lib/constants.js';
	import { dayHeading } from '#lib/dates.js';
	import {
		buildChart,
		CHART,
		LABEL_GAP,
		linePath,
		MEASURE_LABEL,
		ordinal,
		percentilesAt,
		spreadLabels,
		ticks,
		X_TICKS,
		Y_TICKS,
		yDomainWithin,
		type ChartInput
	} from '#lib/growth-chart.js';

	let {
		curves,
		rows,
		measure,
		units,
		sourceName,
		kidName,
		selected = null,
		selectHref,
		zone,
		now
	}: ChartInput & {
		sourceName: string;
		kidName: string;
		selected?: string | null;
		selectHref: (id: string) => string;
		zone: string;
		now: number;
	} = $props();

	const chart = $derived(buildChart({ curves, rows, measure, units }));
	const title = $derived(`${MEASURE_LABEL[measure]} for age, ${sourceName}`);
	const desc = $derived(
		(chart.series.length > 0
			? `Percentile lines ${chart.series.map((l) => l.label).join(', ')}`
			: 'No percentile lines') +
			`, ${chart.xLabel.toLowerCase()} on the horizontal axis, ${chart.yLabel} on the vertical axis; ` +
			`${chart.points.length} ${chart.points.length === 1 ? 'measurement' : 'measurements'} plotted. ` +
			'The values are in the chart data below.'
	);
	const shown = (v: number | null) => (v === null ? '–' : v.toFixed(CHART_VALUE_DECIMALS));

	// Until mounted the chart draws at its own size, as the server does, so the SVG is whole without JavaScript.
	let mounted = $state(false);
	onMount(() => (mounted = true));
	let context = $state<ChartState>();
	// The first range is scale 1, which Reset goes back to; zooming out from it reaches the whole chart.
	const first = $derived(chart.firstDomain);
	const whole = $derived((first.max - first.min) / (chart.xDomain.max - chart.xDomain.min));
	// The ages in view, read after each zoom or pan; null is the first range. The scales depend on
	// the y domain, so reading them inside a derived would loop.
	let zoomed = $state<{ min: number; max: number } | null>(null);
	const onTransform = () =>
		tick().then(() => {
			const [min, max] = (context?.xScale.domain() ?? []) as number[];
			zoomed = Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null;
		});
	const viewMin = $derived(zoomed?.min ?? first.min);
	const viewMax = $derived(zoomed?.max ?? first.max);
	const view = $derived({ min: viewMin, max: viewMax });
	const yMin = $derived(yDomainWithin(chart, viewMin, viewMax).min);
	const yMax = $derived(yDomainWithin(chart, viewMin, viewMax).max);
	const yDomain = $derived({ min: yMin, max: yMax });
	const xTicks = $derived(ticks(view.min, view.max, X_TICKS));
	const yTicks = $derived(ticks(yDomain.min, yDomain.max, Y_TICKS));
	const scoreOf = (id: string) => {
		const s = rows.find((r) => r.id === id)?.scores[measure];
		return s && s.scored ? ordinal(Math.round(s.percentile)) : null;
	};
	// A tap keeps the tooltip open so its link can be reached; another tap lets it go.
	let locked = $state(false);
</script>

<figure class="m-0 flex flex-col gap-2 rounded-2xl border bg-card px-2 pt-3 pb-2">
	{#if mounted}
		<div class="flex justify-end gap-1">
			<Button
				variant="outline"
				size="icon"
				aria-label="Zoom in"
				title="Zoom in"
				onclick={() => context?.transform.zoomIn()}
				><ZoomInIcon aria-hidden="true" class="size-5" /></Button
			>
			<Button
				variant="outline"
				size="icon"
				aria-label="Zoom out"
				title="Zoom out"
				onclick={() => context?.transform.zoomOut()}
				><ZoomOutIcon aria-hidden="true" class="size-5" /></Button
			>
			<Button
				variant="outline"
				size="icon"
				aria-label="Reset zoom"
				title="Reset zoom"
				onclick={() => context?.transform.reset()}
				><RotateCcwIcon aria-hidden="true" class="size-5" /></Button
			>
		</div>
	{/if}
	<!-- Above the axis and not along it, so the plot keeps its width on a phone. It lies over the chart's top
	     padding by 24px, and by less with larger text: the top tick label grows towards it. -->
	<p class="mb-[calc(0.25rem-28px)] pl-[2px] text-xs text-muted-foreground">{chart.yLabel}</p>
	<div class="relative aspect-[340/250] w-full">
		{#key `${measure} ${first.max}`}
			<Chart
				ssr
				bind:context
				data={chart.points}
				x="x"
				y="y"
				xDomain={[first.min, first.max]}
				yDomain={[yMin, yMax]}
				padding={{ left: CHART.left, right: CHART.right, top: CHART.top, bottom: CHART.bottom }}
				width={mounted ? undefined : CHART.width}
				height={mounted ? undefined : CHART.height}
				transform={{
					mode: 'domain',
					axis: 'x',
					scrollMode: 'none',
					scaleExtent: [whole, whole * GROWTH_ZOOM_MAX],
					domainExtent: { x: { min: chart.xDomain.min, max: chart.xDomain.max } }
				}}
				tooltipContext={{ mode: 'bisect-x', locked, onclick: () => (locked = !locked) }}
				{onTransform}
			>
				{#snippet children({ context: c })}
					{@const sx = (v: number) => c.xScale(v) as number}
					{@const sy = (v: number) => c.yScale(v) as number}
					{@const ends = chart.series.map((s) => {
						const v = percentilesAt(chart, view.max).find((p) => p.label === s.label)?.value;
						return v === null || v === undefined ? sy(s.data.at(-1)?.y ?? yDomain.min) : sy(v);
					})}
					{@const labelYs = spreadLabels(ends, LABEL_GAP, 0, c.height)}
					<Svg
						role="img"
						aria-labelledby="growth-chart-title"
						aria-describedby="growth-chart-desc"
						viewBox={mounted ? undefined : `0 0 ${CHART.width} ${CHART.height}`}
						class="block text-xs"
					>
						<!-- The <g> makes them SVG elements: beside a <title>, a <text> here is HTML and draws nothing. -->
						<g>
							<title id="growth-chart-title">{title}</title>
							<desc id="growth-chart-desc">{desc}</desc>
							{#each yTicks as t (t)}
								<line x1={0} x2={c.width} y1={sy(t)} y2={sy(t)} class="stroke-border" />
								<text
									x={-4}
									y={sy(t)}
									text-anchor="end"
									dominant-baseline="middle"
									class="fill-muted-foreground"
								>
									{t}
								</text>
							{/each}
							{#each xTicks as t (t)}
								<line x1={sx(t)} x2={sx(t)} y1={0} y2={c.height} class="stroke-border" />
								<text
									x={sx(t)}
									y={c.height + 12}
									text-anchor="middle"
									class="fill-muted-foreground"
								>
									{t}
								</text>
							{/each}
							<text
								x={c.width / 2}
								y={c.height + CHART.bottom - 6}
								text-anchor="middle"
								class="fill-muted-foreground"
							>
								{chart.xLabel}
							</text>
							<ChartClipPath>
								{#each chart.series as line (line.percentile)}
									<path
										data-line={line.percentile}
										d={linePath(line.data, sx, sy)}
										fill="none"
										stroke-dasharray={line.dash || undefined}
										class="stroke-muted-foreground"
										stroke-width="1"
									/>
								{/each}
								{#if chart.points.length > 1}
									<path
										d={linePath(chart.points, sx, sy)}
										fill="none"
										class="stroke-primary"
										stroke-width="2"
									/>
								{/if}
								{#each chart.points as p (p.id)}
									{#if p.id === selected}
										<circle
											cx={sx(p.x)}
											cy={sy(p.y)}
											r="8"
											fill="none"
											class="stroke-primary"
											stroke-width="2"
										/>
									{/if}
									<circle
										data-point
										data-selected={p.id === selected ? '' : undefined}
										cx={sx(p.x)}
										cy={sy(p.y)}
										r="4"
										class="fill-primary stroke-background"
									/>
								{/each}
								{#if c.tooltip.data}
									<line
										x1={sx(c.tooltip.data.x)}
										x2={sx(c.tooltip.data.x)}
										y1={0}
										y2={c.height}
										class="stroke-foreground"
										stroke-dasharray="3 3"
									/>
								{/if}
							</ChartClipPath>
							{#each chart.series as line, i (line.percentile)}
								<text
									x={c.width + 4}
									y={labelYs[i]}
									dominant-baseline="middle"
									class="fill-muted-foreground"
								>
									{line.label}
								</text>
							{/each}
						</g>
					</Svg>
					<Tooltip.Root
						motion="none"
						fadeDuration={0}
						portal={false}
						contained="container"
						pointerEvents={locked}
						class="text-xs"
					>
						{#snippet children({ data })}
							<p class="font-semibold">{dayHeading(data.measuredOn, now, zone)}</p>
							<p>{chart.pointAgeLabel}: {shown(data.x)}</p>
							<p>
								{chart.yLabel}: {shown(data.y)}{#if scoreOf(data.id)}, {scoreOf(data.id)} percentile{/if}
							</p>
							{#if chart.series.length > 0}
								<ul class="mt-1">
									{#each percentilesAt(chart, data.x) as p (p.label)}
										<li>{p.label}: {shown(p.value)}</li>
									{/each}
								</ul>
							{/if}
							<!-- eslint-disable svelte/no-navigation-without-resolve -- selectHref builds the path with growthMeasurePath -->
							<a href={selectHref(data.id)} class="mt-1 inline-flex min-h-11 items-center underline"
								>Show this measurement</a
							>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</Chart>
		{/key}
	</div>
	<p class="flex flex-wrap gap-x-3.5 gap-y-1.5 px-2 pb-1 text-xs text-muted-foreground">
		<span class="inline-flex items-center gap-1.5">
			<svg width="22" height="8" aria-hidden="true" data-key="kid">
				<line x1="0" y1="4" x2="22" y2="4" class="stroke-primary" stroke-width="2" /><circle
					cx="11"
					cy="4"
					r="3"
					class="fill-primary"
				/>
			</svg>{kidName}
		</span>
		{#if chart.series.length > 0}
			<span class="inline-flex items-center gap-1.5">
				<svg width="22" height="8" aria-hidden="true"
					><line
						x1="0"
						y1="4"
						x2="22"
						y2="4"
						stroke="currentColor"
						stroke-width="1.4"
						stroke-dasharray="4 3"
					/></svg
				>{sourceName} percentiles: {chart.series.map((l) => l.percentile).join(', ')}
			</span>
		{/if}
	</p>
</figure>

<details class="group text-[13px]">
	<summary
		class="flex min-h-12 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden"
		>Chart data<ChevronDownIcon
			aria-hidden="true"
			class="size-4 flex-none text-muted-foreground group-open:rotate-180 motion-safe:transition-transform"
		/></summary
	>
	<div class="flex flex-col gap-3">
		<div class="overflow-x-auto rounded-lg border bg-card">
			<table class="w-full text-left">
				<caption class="px-3 pt-2 text-left font-semibold">Measurements plotted</caption>
				<thead class="text-muted-foreground">
					<tr>
						<th scope="col" class="px-3 py-2 font-semibold">Date</th>
						<th scope="col" class="px-3 py-2 font-semibold">{chart.pointAgeLabel}</th>
						<th scope="col" class="px-3 py-2 font-semibold">{chart.yLabel}</th>
					</tr>
				</thead>
				<tbody>
					{#each chart.points as p (p.id)}
						<tr class="border-t">
							<td class="px-3 py-2">{dayHeading(p.measuredOn, now, zone)}</td>
							<td class="px-3 py-2">{shown(p.x)}</td>
							<td class="px-3 py-2">{shown(p.y)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if chart.table.lines.length > 0}
			<div class="overflow-x-auto rounded-lg border bg-card">
				<table class="w-full text-left">
					<caption class="px-3 pt-2 text-left font-semibold">Percentile values</caption>
					<thead class="text-muted-foreground">
						<tr>
							<th scope="col" class="px-3 py-2 font-semibold">{chart.xLabel}</th>
							{#each chart.table.lines as line (line.label)}
								<th scope="col" class="px-3 py-2 font-semibold">{line.label}</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each chart.table.ticks as tick, i (tick)}
							<tr class="border-t">
								<th scope="row" class="px-3 py-2 font-normal">{tick}</th>
								{#each chart.table.lines as line (line.label)}
									<td class="px-3 py-2">{shown(line.values[i])}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>
</details>
