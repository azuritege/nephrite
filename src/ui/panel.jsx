import { cx } from "./kit.jsx";

/**
 * A titled card. On narrow screens only the `active` panel shows; the Assets
 * panel is a modal on wide screens when `open`.
 */
export function Panel({
	name,
	icon: Icon,
	active,
	open,
	actions,
	footer,
	footerClass,
	locked,
	bodyClass,
	bodyRef,
	class: className,
	children,
}) {
	return (
		<section
			class={cx(
				"col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-panel ring-1 ring-line md:col-auto md:row-auto",
				!active && "max-md:hidden",
				locked && "pointer-events-none opacity-50",
				className,
			)}
			inert={locked}
		>
			<header class="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-2">
				<h1 class="flex items-center gap-2 font-semibold">
					{Icon && <Icon size={18} class="text-muted" aria-hidden="true" />}
					{name}
				</h1>
				{actions && <div class="flex min-w-0 items-center gap-2">{actions}</div>}
			</header>
			<div class={cx("min-h-0 flex-1", bodyClass ?? "overflow-auto p-4")} ref={bodyRef}>
				{children}
			</div>
			{footer && (
				<footer class={cx("flex shrink-0 flex-wrap items-center gap-2 border-t border-line p-3", footerClass)}>
					{footer}
				</footer>
			)}
		</section>
	);
}
