import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { isSafeImageSrc } from '../lib/format';

interface SkuThumbnailProps {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-16 h-16 rounded-2xl',
};

const ICON_CLASSES = {
  sm: 'w-4 h-4',
  md: 'w-4 h-4',
  lg: 'w-6 h-6',
};

export function SkuThumbnail({ src, alt, size = 'md' }: SkuThumbnailProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const valid = isSafeImageSrc(src) && !imgFailed;

  if (!valid) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} bg-[#F4F2EE] border border-[#EAE6E0] text-zinc-500 flex items-center justify-center shrink-0`}
      >
        <Package className={ICON_CLASSES[size]} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${SIZE_CLASSES[size]} object-cover border border-[#EAE6E0] bg-white shrink-0`}
    />
  );
}
