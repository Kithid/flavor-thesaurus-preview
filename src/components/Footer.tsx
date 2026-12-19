import Link from "next/link";

export function Footer() {
  return (
    <footer className="footer">
      <div className="editorial">
        <p className="wordmark" style={{ color: "var(--ink-inverse)", margin: 0 }}>
          Flavor <em>Thesaurus</em>
        </p>
        <p style={{ maxWidth: 560, color: "rgba(250,247,242,.78)" }}>
          A public field guide to culinary aroma. Chemical identifiers are verified against PubChem;
          pairing notes distinguish harmonic, contrasting, and bridge relationships.
        </p>
        <div className="rule" />
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 14 }}>
          <Link href="/foods">Foods</Link>
          <Link href="/compounds">Compounds</Link>
          <Link href="/notes">Flavor notes</Link>
          <Link href="/techniques">Techniques</Link>
          <Link href="/search">Search</Link>
          {process.env.NEXT_PUBLIC_STATIC_EXPORT !== "1" ? <Link href="/admin">Admin</Link> : null}
        </div>
      </div>
    </footer>
  );
}
