import Link from "next/link";

// Links to a section of the home page ("/#yhteys"). On the home page itself
// they render as plain in-page anchors, so the browser moves keyboard focus
// to the target along with the scroll.
export function NavLink({
  href,
  home = false,
  className,
  children
}: {
  href: string;
  home?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  if (href.startsWith("#") || (home && href.startsWith("/#"))) {
    return (
      <a href={href.startsWith("/") ? href.slice(1) : href} className={className}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
