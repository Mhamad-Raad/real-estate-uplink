import type { Photo } from '@uplink/contracts';
import Image from 'next/image';
import { photoSource } from '@/lib/photo-source';
import { cn } from './cn';

type HousePhotoProps = {
  readonly photo: Photo;
  readonly alt: string;
  /** How wide it shows, for the browser to pick a size, such as "96px" or "(min-width: 1024px) 25vw, 50vw". */
  readonly sizes: string;
  readonly className?: string;
};

/** A house photo that fills its box, cropped to it. The box sets the size. */
export const HousePhoto = ({ photo, alt, sizes, className }: HousePhotoProps) => {
  const source = photoSource(photo);
  return (
    <span className={cn('relative block overflow-hidden bg-surface-2', className)}>
      {source.kind === 'bundled' ? (
        <Image src={source.image} alt={alt} fill sizes={sizes} className="object-cover" />
      ) : (
        <Image
          src={source.url}
          alt={alt}
          fill
          sizes={sizes}
          // Remote media has no image host in the config yet (Iteration 3).
          unoptimized
          className="object-cover"
        />
      )}
    </span>
  );
};
