// Small shared building blocks. Everything is styled with Tailwind classes.

const cx = (...parts) => parts.filter(Boolean).join(" ");

export { cx };

const BUTTON_BASE =
	"inline-flex items-center justify-center gap-2 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap transition-colors disabled:opacity-40 pointer-coarse:min-h-11";

const TONES = {
	default: "bg-control text-ink enabled:hover:bg-control-hover",
	accent: "bg-accent text-base enabled:hover:bg-accent-hover",
	danger: "bg-danger text-white enabled:hover:bg-danger-hover",
	ghost: "bg-transparent text-muted enabled:hover:bg-control enabled:hover:text-ink",
};

/** A text button, optionally with a leading icon. */
export function Button({ tone = "default", icon: Icon, pressed, class: className, children, ...rest }) {
	return (
		<button
			type="button"
			class={cx(
				BUTTON_BASE,
				TONES[tone],
				pressed && "ring-2 ring-inset ring-ink",
				className,
			)}
			aria-pressed={pressed}
			{...rest}
		>
			{Icon && <Icon size={18} stroke={2} aria-hidden="true" />}
			{children}
		</button>
	);
}

/** A square button holding only an icon. `label` is its tooltip and accessible name. */
export function IconButton({ icon: Icon, label, tone = "ghost", pressed, class: className, size = 20, ...rest }) {
	return (
		<button
			type="button"
			title={label}
			aria-label={label}
			aria-pressed={pressed}
			class={cx(
				"inline-flex size-9 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-40 pointer-coarse:size-11",
				TONES[tone],
				pressed && tone !== "accent" && "ring-2 ring-inset ring-ink",
				className,
			)}
			{...rest}
		>
			<Icon size={size} stroke={2} aria-hidden="true" />
		</button>
	);
}

export const INPUT =
	"min-w-0 rounded-md bg-control px-2.5 py-1.5 text-ink placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-0 pointer-coarse:min-h-11";

export const SELECT = `${INPUT} font-semibold`;

/** A muted, small line of help or status text. */
export function Hint({ class: className, children }) {
	return <span class={cx("text-muted", className)}>{children}</span>;
}

/** A titled group inside a panel body. */
export function Section({ title, actions, children, class: className }) {
	return (
		<section class={cx("flex flex-col gap-3", className)}>
			<div class="flex min-h-9 items-center justify-between gap-2">
				<h2 class="text-xs font-semibold tracking-wider text-muted uppercase">{title}</h2>
				{actions}
			</div>
			{children}
		</section>
	);
}
