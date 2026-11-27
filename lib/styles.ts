// Page frame: 1224px of content on a 12-column grid with 32px gutters.
// Left block is columns 1–6, right block is columns 8–12, on every section.
export const container = "mx-auto w-full max-w-page px-5 sm:px-10 lg:px-12";
export const grid = "grid grid-cols-1 gap-x-8 lg:grid-cols-12";
export const colLeft = "lg:col-span-6";
export const colRight = "lg:col-span-5 lg:col-start-8";

const button =
  "inline-flex min-h-[52px] items-center justify-center whitespace-nowrap px-7 text-[1rem] font-medium tracking-[-0.005em] transition-colors duration-quick aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

// On ink: white plate that opens to a frame on hover. The teal stays out of
// fills.
export const buttonOnInk = `${button} border border-white bg-white text-ink-900 hover:bg-transparent hover:text-white`;

// On ink, secondary: the reverse, a hairline frame that fills on hover.
export const buttonOutline = `${button} border border-white/40 text-white hover:border-white hover:bg-white hover:text-ink-900`;

// Underlined links. The line is drawn by .draw-line (globals.css): a resting
// line in --line, and on hover or focus a line in --line-hover that draws in
// from the left.
const link = "group draw-line font-medium";

export const linkOnInk = `${link} text-white [--line-hover:theme(colors.white)] [--line:theme(colors.brand.light)]`;
// On white the text turns teal and a deeper teal draws over the resting line.
export const linkOnWhite = `${link} text-ink hover:text-brand focus-visible:text-brand [--line-hover:#0a4d5b] [--line:theme(colors.brand.DEFAULT)]`;

// A transparent ::before widens a small text link's touch target to about
// 44px without moving the text. Use hitList where links are stacked closely.
export const hitArea = "relative before:absolute before:-inset-x-1 before:-inset-y-[10px] before:content-['']";
const hitList = "relative before:absolute before:-inset-x-1 before:-inset-y-1 before:content-['']";

// Plain links in running lists (header, footer, contact rows): no resting
// line, the tint line draws in on hover.
const quiet = "draw-line [--line-hover:theme(colors.brand.light)] [--line-offset:6px] hover:text-white";
export const quietOnInk = `${quiet} ${hitArea}`;
// The same, in the footer's tight lists: the targets meet halfway across the
// gap instead of overlapping.
export const quietOnInkList = `${quiet} ${hitList}`;

// Section title on white. A touch heavier than on ink, where light type on a
// dark ground already reads stronger.
export const titleOnWhite = "text-title text-ink [font-weight:350]";
