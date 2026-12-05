import React from 'react';

export const ALISHA_CIRCLE_ASSET = '/assets/aistudio/file_000000009fc8821096720953a5509329_a8b35d58.png';
export const ALISHA_SCENE_ASSET = '/assets/aistudio/file_00000000d2e4821080aa0bac5ff10df5_2f47344f.png';

/**
 * Renders the clean circular/square portrait of Alisha Nur cropped cleanly
 * from the center ring of the user-provided attachment without outer chrome.
 */
export function AlishaPortrait({
  className = 'w-10 h-10 rounded-full',
  alt = 'Alisha Nur',
  style,
}: {
  className?: string;
  alt?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`relative overflow-hidden bg-[#120b29] shrink-0 ${className}`} style={style}>
      <img
        src={ALISHA_CIRCLE_ASSET}
        alt={alt}
        referrerPolicy="no-referrer"
        className="absolute left-1/2 top-1/2 max-w-none h-auto pointer-events-none select-none"
        style={{
          width: '194%',
          transform: 'translate(-50%, -30.04%)',
        }}
      />
    </div>
  );
}
