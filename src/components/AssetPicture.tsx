const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

export function AssetPicture({
  name,
  alt,
  className,
}: {
  name: "hero-botanical-culinary" | "spot-aroma-botanicals";
  alt: string;
  className?: string;
}) {
  const webp = `${BASE_PATH}/assets/${name}.webp`;
  const png = `${BASE_PATH}/assets/${name}.png`;
  return (
    <picture className={className}>
      <source srcSet={webp} type="image/webp" />
      <img src={IS_STATIC ? webp : png} alt={alt} />
    </picture>
  );
}
