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
  /** Load at once, for photos in view when the page opens (Next warns when they wait). */
  readonly isEager?: boolean;
};

/** A house photo that fills its box, cropped to it. The box sets the size. */
export const HousePhoto = ({ photo, alt, sizes, className, isEager = false }: HousePhotoProps) => {
  const source = photoSource(photo);
  const loading = isEager ? 'eager' : 'lazy';
  return (
    <span className={cn('relative block overflow-hidden bg-surface-2', className)}>
      {source.kind === 'bundled' ? (
        <Image
          src={source.image}
          alt={alt}
          fill
          sizes={sizes}
          loading={loading}
          className="object-cover"
        />
      ) : (
        <Image
          src={source.url}
          alt={alt}
          fill
          sizes={sizes}
          loading={loading}
          // The worker already made every size and the media domain caches them.
          unoptimized
          className="object-cover"
        />
      )}
    </span>
  );
};
