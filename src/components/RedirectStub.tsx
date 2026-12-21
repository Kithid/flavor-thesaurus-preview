import { BASE_PATH } from "@/lib/i18n";

/**
 * Lightweight static HTML redirect stub for GitHub Pages.
 * Preserves query string and hash (important for /search/?q=... and /explore/compare/?...).
 */
export function RedirectStub({ to }: { to: string }) {
  const normalized = to.startsWith("/") ? to : "/" + to;
  const withTrailing = normalized.endsWith("/") ? normalized : normalized + "/";
  const target = `${BASE_PATH}${withTrailing}`;
  const script = `(function(){var t=${JSON.stringify(target)};var q=window.location.search||"";var h=window.location.hash||"";window.location.replace(t+q+h);})();`;

  return (
    <>
      <meta httpEquiv="refresh" content={`0; url=${target}`} />
      <link rel="canonical" href={target} />
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <main
        style={{
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "32px 24px",
          maxWidth: 560,
          margin: "0 auto",
          color: "#2A211C",
        }}
      >
        <p style={{ fontSize: 15 }}>
          Redirecting to <a href={target}>{target}</a>…
        </p>
      </main>
    </>
  );
}
