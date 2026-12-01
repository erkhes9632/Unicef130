"use client";

/**
 * An above-the-fold `<img fetchPriority="high">` rendered as a client component. In a Server
 * Component React adds a preload hint for such an image to the RSC payload, so every
 * prefetch of that page (the header logo links to /, news cards link to their posts) downloaded
 * its full-size cover at high priority and slowed the current page's LCP. As a client
 * component the image is still preloaded in the page's own HTML, but prefetches carry no hint.
 */
export function PriorityImg(props: React.ComponentProps<"img">) {
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- callers pass alt; plain img on purpose
  return <img {...props} />;
}
