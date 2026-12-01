"use client";

// Last-resort error page (replaces the root layout, so no providers or fonts are available).
export default function GlobalError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="mn">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "grid",
          placeItems: "center",
          minHeight: "100dvh",
          margin: 0,
          textAlign: "center",
          padding: 16,
        }}
      >
        <div>
          {/* No CSS or theme here (white page): the light mark, fixed size. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG, no providers here */}
          <img
            src="/brand/logo-mark-light.svg"
            alt="130-р сургуулийн UNICEF клуб"
            width={120}
            height={120}
            style={{ display: "block", margin: "0 auto 16px" }}
          />
          <h1>Уучлаарай, алдаа гарлаа</h1>
          <p>Sorry, something went wrong.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              padding: "10px 20px",
              borderRadius: 999,
              border: 0,
              background: "#2563c9",
              color: "#ffffff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Дахин оролдох / Try again
          </button>
        </div>
      </body>
    </html>
  );
}
