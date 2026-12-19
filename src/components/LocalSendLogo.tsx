import React from 'react';

interface LocalSendLogoProps {
  readonly size?: number;
  readonly className?: string;
}

/**
 * Authentic LocalSend concentric-waves transfer crest: solid teal center disc
 * surrounded by 8 curved radial wave arcs matching the upstream brand icon.
 */
export const LocalSendLogo: React.FC<LocalSendLogoProps> = ({
  size = 28,
  className = '',
}) => {
  const maskId = React.useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={maskId}>
          <circle cx="64" cy="64" r="56" fill="white" />
          <circle cx="64" cy="64" r="41" fill="black" />
          <g fill="black">
            <rect
              x="61"
              y="2"
              width="6"
              height="124"
              transform="rotate(22.5 64 64)"
            />
            <rect
              x="61"
              y="2"
              width="6"
              height="124"
              transform="rotate(67.5 64 64)"
            />
            <rect
              x="61"
              y="2"
              width="6"
              height="124"
              transform="rotate(112.5 64 64)"
            />
            <rect
              x="61"
              y="2"
              width="6"
              height="124"
              transform="rotate(157.5 64 64)"
            />
          </g>
        </mask>
      </defs>
      <circle cx="64" cy="64" r="29" fill="currentColor" />
      <circle
        cx="64"
        cy="64"
        r="56"
        fill="currentColor"
        opacity="0.92"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};
