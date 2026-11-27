// Page frame: 1224px of content on a 12-column grid with 32px gutters.
// Left block is columns 1–6, right block is columns 8–12, on every section.
export const container = "mx-auto w-full max-w-page px-5 sm:px-10 lg:px-12";
export const grid = "grid grid-cols-1 gap-x-8 lg:grid-cols-12";
export const colLeft = "lg:col-span-6";
export const colRight = "lg:col-span-5 lg:col-start-8";

const button =
  "inline-flex min-h-[52px] items-center justify-center whitespace-nowrap px-7 text-[1rem] font-medium tracking-[-0.005em] transition-colors duration-200 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

// On ink: white plate that opens to a frame on hover. The teal stays out of
// fills.
export const buttonOnInk = `${button} border border-white bg-white text-ink-900 hover:bg-transparent hover:text-white`;

// On ink, secondary: the reverse, a hairline frame that fills on hover.
export const buttonOutline = `${button} border border-white/40 text-white hover:border-white hover:bg-white hover:text-ink-900`;

const link =
  "group font-medium underline decoration-1 underline-offset-[7px] transition-colors duration-200";

export const linkOnInk = `${link} text-white decoration-brand-light hover:decoration-white`;
export const linkOnWhite = `${link} text-ink decoration-brand hover:text-brand`;

// Plain links in running lists (header, footer, contact rows).
export const quietOnInk =
  "underline decoration-transparent decoration-1 underline-offset-[6px] transition-colors duration-200 hover:text-white hover:decoration-brand-light";

// Section title on white. A touch heavier than on ink, where light type on a
// dark ground already reads stronger.
export const titleOnWhite = "text-title text-ink [font-weight:350]";
