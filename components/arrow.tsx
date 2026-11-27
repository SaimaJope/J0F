// Direction mark after a link: right leads to another page, down to a section
// further on this page. Inherits the text colour of the link.
export function Arrow({ direction = "right" }: { direction?: "right" | "down" }) {
  const motion =
    direction === "down"
      ? "rotate-90 motion-safe:group-hover:translate-y-[3px] motion-safe:group-focus-visible:translate-y-[3px]"
      : "motion-safe:group-hover:translate-x-[3px] motion-safe:group-focus-visible:translate-x-[3px]";

  return (
    <svg
      aria-hidden
      viewBox="0 0 14 12"
      className={`ml-2.5 inline-block h-[0.62em] w-[0.72em] transition-transform duration-base ${motion}`}
    >
      <path d="M0 6h12.5M7.5 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}
