import { memo } from '../../../lib/teact/teact';

import buildClassName from '../../../util/buildClassName';

import useUniqueId from '../../../hooks/useUniqueId';

import styles from './StarIcon.module.scss';

import StarWebp from '../../../assets/icons/star/star.webp';

type OwnProps = {
  type?: 'gold' | 'premium' | 'regular';
  size?: 'small' | 'middle' | 'big' | 'adaptive';
  className?: string;
  style?: string;
  forceVector?: boolean;
  testId?: string;
  onClick?: VoidFunction;
};

/* eslint-disable @stylistic/max-len */
const STAR_PATH = 'M6.38 2.83C6.72 2.26 7.28 2.26 7.62 2.83L8.67 4.57C8.84 4.85 9.24 5.14 9.56 5.22L11.54 5.68C12.18 5.82 12.35 6.35 11.92 6.85L10.59 8.39C10.37 8.63 10.22 9.11 10.25 9.44L10.42 11.46C10.48 12.12 10.03 12.44 9.42 12.19L7.55 11.39C7.25 11.27 6.75 11.27 6.45 11.39L4.58 12.19C3.97 12.44 3.52 12.12 3.58 11.46L3.75 9.44C3.78 9.11 3.63 8.63 3.41 8.39L2.08 6.85C1.65 6.35 1.82 5.82 2.46 5.68L4.44 5.22C4.76 5.14 5.16 4.85 5.33 4.57Z';
/* eslint-enable @stylistic/max-len */

const StarIcon = ({
  type = 'regular',
  size = 'small',
  className,
  style,
  forceVector,
  testId,
  onClick,
}: OwnProps) => {
  const randomId = useUniqueId();
  const validSvgRandomId = `svg-${randomId}`; // ID must start with a letter

  const renderIcon = () => {
    switch (type) {
      case 'gold':
        return <GoldStarIcon randomId={validSvgRandomId} asVector={forceVector} />;
      case 'premium':
        return <PremiumStarIcon randomId={validSvgRandomId} />;
      default:
        return <RegularStarIcon />;
    }
  };

  return (
    <i
      onClick={onClick}
      className={buildClassName(
        'StarIcon',
        styles.root,
        className,
        onClick && styles.clickable,
        styles[size],
      )}
      style={style}
      data-testid={testId}
      aria-hidden
    >
      {renderIcon()}
    </i>
  );
};

function GoldStarIcon({ randomId, asVector }: { randomId: string; asVector?: boolean }) {
  if (!asVector) {
    return (
      <img src={StarWebp} alt="" className={styles.img} />
    );
  }

  const mask1Id = `${randomId}-mask1`;
  const mask2Id = `${randomId}-mask2`;
  const gradient1Id = `${randomId}-gradient1`;
  const gradient2Id = `${randomId}-gradient2`;
  const gradient3Id = `${randomId}-gradient3`;

  return (
    <svg className={styles.svg} width="20" height="20" viewBox="0 0 20 20" fill="none">
      <g clip-path="url(#clip0_4913_7387)">
        <mask id={mask1Id} style="mask-type:luminance" maskUnits="userSpaceOnUse" x="-2" y="-2" width="24" height="24">
          <path d="M21.416 -1.42493H-1.08398V21.0751H21.416V-1.42493Z" fill="white" />
        </mask>
        <g mask={`url(#${mask1Id})`}>
          <mask
            id={mask2Id}
            style="mask-type:luminance"
            maskUnits="userSpaceOnUse"
            x="-2"
            y="-2"
            width="24"
            height="24"
          >
            <path d="M-1.08398 -1.42493H21.416V21.0751H-1.08398V-1.42493Z" fill="white" />
          </mask>
          <g mask={`url(#${mask2Id})`}>
            <path d="M9.11 3.47C9.6 2.66 10.4 2.66 10.89 3.47L12.39 5.97C12.63 6.37 13.21 6.79 13.67 6.9L16.5 7.55C17.43 7.77 17.67 8.53 17.05 9.24L15.14 11.44C14.83 11.8 14.61 12.47 14.65 12.95L14.91 15.84C14.99 16.79 14.34 17.26 13.47 16.89L10.79 15.75C10.36 15.57 9.64 15.57 9.21 15.75L6.53 16.89C5.66 17.26 5.01 16.79 5.09 15.84L5.35 12.95C5.39 12.47 5.17 11.8 4.86 11.44L2.95 9.24C2.33 8.53 2.57 7.77 3.5 7.55L6.33 6.9C6.79 6.79 7.37 6.37 7.61 5.97Z" fill={`url(#${gradient1Id})`} />
            <path d="M9.22 4.3C9.65 3.59 10.35 3.59 10.78 4.3L12.11 6.51C12.33 6.86 12.83 7.23 13.24 7.33L15.75 7.91C16.56 8.1 16.78 8.77 16.23 9.4L14.55 11.34C14.27 11.66 14.08 12.26 14.11 12.67L14.34 15.23C14.41 16.07 13.84 16.48 13.07 16.16L10.7 15.15C10.31 14.99 9.69 14.99 9.3 15.15L6.93 16.16C6.16 16.48 5.59 16.07 5.66 15.23L5.89 12.67C5.92 12.26 5.73 11.66 5.45 11.34L3.77 9.4C3.22 8.77 3.44 8.1 4.25 7.91L6.76 7.33C7.17 7.23 7.67 6.86 7.89 6.51Z" fill={`url(#${gradient2Id})`} />
            <path d="M9.05 2.98C9.57 2.11 10.43 2.11 10.95 2.98L12.55 5.64C12.81 6.08 13.43 6.53 13.92 6.64L16.96 7.34C17.94 7.57 18.21 8.38 17.54 9.15L15.5 11.5C15.17 11.88 14.94 12.6 14.98 13.11L15.25 16.21C15.34 17.22 14.65 17.72 13.71 17.33L10.85 16.11C10.38 15.91 9.62 15.91 9.15 16.11L6.29 17.33C5.35 17.72 4.66 17.22 4.75 16.21L5.02 13.11C5.06 12.6 4.83 11.88 4.5 11.5L2.46 9.15C1.79 8.38 2.06 7.57 3.04 7.34L6.08 6.64C6.57 6.53 7.19 6.08 7.45 5.64ZM7.81 6.34C7.58 6.72 7.05 7.1 6.63 7.2L4.03 7.8C3.18 8 2.95 8.7 3.52 9.35L5.27 11.37C5.56 11.7 5.76 12.32 5.72 12.75L5.49 15.42C5.42 16.28 6.01 16.71 6.81 16.37L9.27 15.33C9.67 15.16 10.33 15.16 10.73 15.33L13.19 16.37C13.99 16.71 14.58 16.28 14.51 15.42L14.28 12.75C14.24 12.32 14.44 11.7 14.73 11.37L16.48 9.35C17.05 8.7 16.82 8 15.97 7.8L13.37 7.2C12.95 7.1 12.42 6.72 12.19 6.34L10.81 4.05C10.37 3.31 9.63 3.31 9.19 4.05Z" fill={`url(#${gradient3Id})`} />
          </g>
        </g>
      </g>
      <defs>
        <linearGradient
          id={gradient1Id}
          x1="10.1547"
          y1="1.70752"
          x2="10.1547"
          y2="17.9134"
          gradientUnits="userSpaceOnUse"
        >
          <stop stop-color="#FFF0C2" />
          <stop offset="1" stop-color="#FFEBBA" />
        </linearGradient>
        <linearGradient
          id={gradient2Id}
          x1="10.2842"
          y1="2.92009"
          x2="14.7304"
          y2="17.4713"
          gradientUnits="userSpaceOnUse"
        >
          <stop stop-color="#FFD147" />
          <stop offset="1" stop-color="#FFB526" />
        </linearGradient>
        <linearGradient
          id={gradient3Id}
          x1="10.1547"
          y1="1.26556"
          x2="14.0546"
          y2="18.3525"
          gradientUnits="userSpaceOnUse"
        >
          <stop stop-color="#E58F0D" />
          <stop offset="1" stop-color="#EB7814" />
        </linearGradient>
        <clipPath id="clip0_4913_7387">
          <rect width="20" height="20" fill="white" />
        </clipPath>
      </defs>
    </svg>
  );
}

function PremiumStarIcon({ randomId }: { randomId: string }) {
  return (
    <svg className={styles.svg} width="14" height="15" viewBox="0 0 14 15" fill="none">
      <defs>
        <linearGradient id={randomId} x1="3" y1="63.5001" x2="84.1475" y2="-1.32262" gradientUnits="userSpaceOnUse">
          <stop stop-color="#6B93FF" />
          <stop offset="0.439058" stop-color="#976FFF" />
          <stop offset="1" stop-color="#E46ACE" />
        </linearGradient>
      </defs>
      <path fill-rule="evenodd" clip-rule="evenodd" d={STAR_PATH} fill={`url(#${randomId})`} />
    </svg>
  );
}

function RegularStarIcon() {
  return (
    <svg className={styles.svg} width="14" height="15" viewBox="0 0 14 15" fill="none">
      <path fill-rule="evenodd" clip-rule="evenodd" d={STAR_PATH} fill="var(--color-fill)" />
    </svg>
  );
}

export default memo(StarIcon);
