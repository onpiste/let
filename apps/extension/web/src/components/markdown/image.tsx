import NextImage from "next/image";
import type { ComponentProps } from "react";

type NextImageProps = ComponentProps<typeof NextImage>;

interface ImageProps {
  src?: string;
  alt?: string;
  width?: string | number;
  height?: string | number;
  className?: string;
  title?: string;
}

export default function Image({
  src,
  alt = "alt",
  width = 900,
  height = 350,
  className,
  title,
}: ImageProps) {
  if (!src) {
    return null;
  }

  // Convert string to number if needed
  const numWidth = typeof width === "string" ? Number.parseInt(width, 10) : width;
  const numHeight = typeof height === "string" ? Number.parseInt(height, 10) : height;

  return (
    <NextImage
      src={src}
      alt={alt}
      width={numWidth as NextImageProps["width"]}
      height={numHeight as NextImageProps["height"]}
      quality={40}
      className={className}
      title={title}
    />
  );
}
