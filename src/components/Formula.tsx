export function Formula({ value }: { value: string }) {
  const parts = value.split(/(\d+)/);
  return (
    <span className="formula">
      {parts.map((part, i) =>
        /^\d+$/.test(part) ? (
          <sub key={i} style={{ fontSize: "0.75em" }}>
            {part}
          </sub>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </span>
  );
}
