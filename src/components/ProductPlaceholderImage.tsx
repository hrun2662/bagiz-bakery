import { useState } from 'react';
import { Croissant } from 'lucide-react';
import { getPublicStorageUrl } from '../lib/supabase';

interface ProductPlaceholderImageProps {
  imagePath: string | null;
  alt: string;
  className?: string;
}

export function ProductPlaceholderImage({
  imagePath,
  alt,
  className = 'aspect-[4/3] w-full',
}: ProductPlaceholderImageProps) {
  const [failed, setFailed] = useState(false);
  const publicUrl = getPublicStorageUrl('product-images', imagePath);

  if (publicUrl && !failed) {
    return (
      <div className={`overflow-hidden bg-stone-100 ${className}`}>
        <img
          src={publicUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 bg-stone-100 text-stone-400 ${className}`}
      aria-label={`Ilustrasi netral ${alt}`}
    >
      <Croissant className="h-9 w-9 stroke-[1.5]" />
      <span className="text-[11px] font-medium text-stone-400">Foto belum diunggah</span>
    </div>
  );
}
