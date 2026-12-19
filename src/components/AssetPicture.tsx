const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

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
  return (
    <picture className={className}>
      <source srcSet={webp} type="image/webp" />
      <img src={webp} alt={alt} />
    </picture>
  );
}
