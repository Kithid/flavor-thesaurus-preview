import { FAMILIES, type FamilyId, type FamilyShape } from "@/lib/families";

export function familyShapePath(shape: FamilyShape): string {
  switch (shape) {
    case "circle":
      return "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16z";
    case "pentagon":
      return "M12 3.2 20.2 9.1 17.1 18.8H6.9L3.8 9.1z";
    case "drop":
      return "M12 3.5c3.8 4.6 6.5 7.6 6.5 11A6.5 6.5 0 0 1 5.5 14.5c0-3.4 2.7-6.4 6.5-11z";
    case "ring":
      return "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 4.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z";
    case "square":
      return "M5 5h14v14H5z";
    case "cross":
      return "M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z";
    case "hexagon":
      return "M12 3.2 19.5 7.5v9L12 20.8 4.5 16.5v-9z";
    case "octagon":
      return "M8.2 3.5h7.6L20.5 8.2v7.6L15.8 20.5H8.2L3.5 15.8V8.2z";
    case "square-dot":
      return "M5 5h14v14H5zm7 4.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z";
    case "leaf":
      return "M5 19c8-1 13-7 14-15-8 1-14 7-14 15zm3.2-3.4c2.4-2.6 5.2-4.6 8.4-5.6";
    case "circle-dot":
      return "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z";
    case "triangle":
      return "M12 4 21 19H3z";
    case "diamond":
      return "M12 3 21 12 12 21 3 12z";
    case "inv-triangle":
      return "M3 5h18L12 20z";
    case "star":
      return "M12 3.2 14.4 9h6.1l-4.9 3.7 1.9 6.1L12 15.8 6.5 18.8l1.9-6.1L3.5 9h6.1z";
  }
}

export function FamilyGlyph({
  familyId,
  size = 16,
  title,
}: {
  familyId?: string | null;
  size?: number;
  title?: string;
}) {
  const family = familyId && familyId in FAMILIES ? FAMILIES[familyId as FamilyId] : null;
  const fill = family?.primary ?? "#CFC4B3";
  const stroke = family?.deep ?? "#5A4E45";
  const shape = family?.shape ?? "circle";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden={!title} role={title ? "img" : undefined}>
      {title ? <title>{title}</title> : null}
      <path d={familyShapePath(shape)} fill={fill} stroke={stroke} strokeWidth="1.5" fillRule="evenodd" />
    </svg>
  );
}
