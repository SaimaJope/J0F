"use client";

import { useEffect } from "react";
import { quoteEvent } from "./contact-form";

// Page-level behaviour that needs a few lines of script. Renders nothing.
//
// - Header: sets data-scrolled on <html> once the page has moved, which gives
//   the sticky header its bottom hairline.
// - Reveal: list items marked data-reveal that start below the first screen
//   are held back (.reveal-wait) and released just before they scroll into
//   view, so nothing on screen is ever left waiting. Nothing is
//   hidden before this runs, so without JavaScript, before hydration or with
//   reduced motion everything is simply there.
// - Quote shortcut: a click on a link with data-quote-topic asks the contact
//   form to preselect that topic. If no form answers, the link's own #yhteys
//   href does the work.
export function Motion() {
  useEffect(() => {
    const root = document.documentElement;

    let frame = 0;
    const updateScrolled = () => {
      frame = 0;
      root.toggleAttribute("data-scrolled", window.scrollY > 4);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(updateScrolled);
    };
    updateScrolled();
    window.addEventListener("scroll", onScroll, { passive: true });

    let observer: IntersectionObserver | undefined;
    const waiting: HTMLElement[] = [];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!reduce && "IntersectionObserver" in window) {
      const release = (element: HTMLElement, index: number) => {
        // A short stagger for items that arrive together, capped so a long
        // batch never keeps the last one waiting.
        element.style.setProperty("--i", String(Math.min(index, 4)));
        element.classList.remove("reveal-wait");
        observer?.unobserve(element);
      };

      observer = new IntersectionObserver(
        (entries) => {
          entries
            .filter((entry) => entry.isIntersecting)
            .sort(
              (a, b) =>
                a.boundingClientRect.top - b.boundingClientRect.top ||
                a.boundingClientRect.left - b.boundingClientRect.left
            )
            .forEach((entry, index) => release(entry.target as HTMLElement, index));
        },
        { rootMargin: "0px 0px 10% 0px", threshold: 0 }
      );

      for (const element of document.querySelectorAll<HTMLElement>("[data-reveal]")) {
        if (element.getBoundingClientRect().top < window.innerHeight) continue;
        element.classList.add("reveal-wait");
        waiting.push(element);
        observer.observe(element);
      }
    }

    // Printing shows the page as it is, finished.
    const revealAll = () => {
      for (const element of waiting) element.classList.remove("reveal-wait");
      observer?.disconnect();
    };
    window.addEventListener("beforeprint", revealAll);

    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link = (event.target as Element | null)?.closest<HTMLElement>("a[data-quote-topic]");
      if (!link) return;

      const request = new CustomEvent(quoteEvent, {
        detail: link.dataset.quoteTopic,
        cancelable: true
      });
      // The form cancels the request when it has taken it.
      if (!window.dispatchEvent(request)) event.preventDefault();
    };
    document.addEventListener("click", onClick);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("beforeprint", revealAll);
      document.removeEventListener("click", onClick);
      revealAll();
    };
  }, []);

  return null;
}
