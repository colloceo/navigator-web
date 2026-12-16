import { useState } from 'react';
import { initials } from '../../utils/format';

const SIZES = {
  xs: { box: 'h-6 w-6 text-xs', dot: 'h-2 w-2' },
  sm: { box: 'h-8 w-8 text-xs', dot: 'h-2.5 w-2.5' },
  md: { box: 'h-10 w-10 text-sm', dot: 'h-3 w-3' },
  lg: { box: 'h-14 w-14 text-lg', dot: 'h-3.5 w-3.5' },
};

type Props = {
  name?: string | null;
  src?: string | null;
  online?: boolean;
  size?: keyof typeof SIZES;
};

export function Avatar({ name, src, online, size = 'md' }: Props) {
  const [failed, setFailed] = useState(false);
  const { box, dot } = SIZES[size];
  const showImage = !!src && !failed && !/default|avatar-placeholder/i.test(src);
  return (
    <div className="relative shrink-0">
      <div className={`${box} flex items-center justify-center overflow-hidden rounded-full bg-accent/15 font-bold uppercase text-accent`}>
        {showImage ? <img src={src!} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} /> : initials(name)}
      </div>
      {online && (
        <span className={`${dot} absolute bottom-0 right-0 rounded-full border-2 border-sheet bg-ok`}>
          <span className="sr-only">Online</span>
        </span>
      )}
    </div>
  );
}
