import Image, { type ImageProps } from "next/image";
import { isUpload } from "@/lib/site";

/** next/image for shop pictures, which may be built in (/images) or uploaded in the back office. */
export function Pic({ src, alt, ...rest }: Omit<ImageProps, "src"> & { src: string }) {
  return <Image {...rest} src={src} alt={alt} unoptimized={isUpload(src)} />;
}
