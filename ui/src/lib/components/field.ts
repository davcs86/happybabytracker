// Native <select> styled like the Input; the chevron is two currentColor gradients, so it works without JavaScript.
export const SELECT_CLASS =
	'min-h-12 w-full min-w-0 appearance-none rounded-sm border border-input bg-background bg-[image:linear-gradient(to_bottom_left,transparent_calc(50%_-_1px),currentColor_calc(50%_-_1px),currentColor_calc(50%_+_1px),transparent_calc(50%_+_1px)),linear-gradient(to_bottom_right,transparent_calc(50%_-_1px),currentColor_calc(50%_-_1px),currentColor_calc(50%_+_1px),transparent_calc(50%_+_1px))] bg-[position:calc(100%_-_18px)_center,calc(100%_-_12px)_center] bg-size-[6px_6px] bg-no-repeat py-2 pr-9 pl-3 text-base leading-[1.4] text-foreground shadow-xs outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/32 aria-invalid:border-destructive disabled:pointer-events-none disabled:opacity-50';

export const ERROR_CLASS = 'text-[12.5px] leading-snug font-semibold text-destructive';

export const END_RUNNING_HINT = 'Set the end to end the timer';

// A group's legend looks as a field's Label does (the kit's Fieldset).
export const LEGEND_CLASS =
	'mb-1.5 p-0 text-(length:--font-size-secondary-sm) leading-tight font-(--control-weight)';

// Native radio and checkbox: 20 px, drawn by the browser in the primary colour.
export const CHOICE_CLASS = 'size-5 shrink-0 accent-primary';

/** Reads the message of each refused field from the answer to a form. */
export const fieldErrors = (answer: unknown) => (name: string) =>
	(answer as { fields?: Record<string, string> } | null | undefined)?.fields?.[name] ?? null;
