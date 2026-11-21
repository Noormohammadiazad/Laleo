import { memo } from '../../../lib/teact/teact';

import buildClassName from '../../../util/buildClassName';

import styles from './GramIcon.module.scss';

import GramAppLogo from '../../../assets/icons/gram/gram.avif';
import GramLogo from '../../../assets/icons/gram/gram.svg';

type OwnProps = {
  className?: string;
  style?: string;
  isAppIcon?: boolean;
  isMono?: boolean;
  withWhiteStar?: boolean;
  onClick?: VoidFunction;
};

/* eslint-disable @stylistic/max-len */
const GEM_PATH = 'M15.73 6.02C18.63 2.71 24.6 0 29 0L47 0C51.4 0 57.37 2.71 60.27 6.02L71.39 18.73C73.93 21.63 73.8 26.26 71.11 29.01L42.19 58.7C39.88 61.07 36.12 61.07 33.81 58.7L4.89 29.01C2.2 26.26 2.07 21.63 4.61 18.73Z';
const STAR_PATH = 'M25.48 11.86C26.59 10.29 29.07 9 31 9L45 9C46.92 9 49.41 10.29 50.52 11.86L55.27 18.55C56.22 19.9 55.99 21.9 54.76 23L40.24 36C39.01 37.1 36.99 37.1 35.76 36L21.24 23C20.01 21.9 19.78 19.9 20.73 18.55Z';
/* eslint-enable @stylistic/max-len */
// Gem combined with its table; `evenodd` punches the table out so the shape can be tinted via `currentColor`
const LOGO_PATH = `${GEM_PATH} ${STAR_PATH}`;

const GramIcon = ({
  className, style, isAppIcon, isMono, withWhiteStar, onClick,
}: OwnProps) => {
  if (isMono) {
    return (
      <svg
        viewBox="0 0 76 64"
        className={buildClassName(styles.root, className)}
        style={style}
        aria-hidden
        onClick={onClick}
      >
        <path fill="currentColor" fill-rule="evenodd" d={withWhiteStar ? GEM_PATH : LOGO_PATH} />
        {withWhiteStar && <path fill="#fff" d={STAR_PATH} />}
      </svg>
    );
  }

  return (
    <img
      src={isAppIcon ? GramAppLogo : GramLogo}
      alt=""
      draggable={false}
      className={buildClassName(styles.root, isAppIcon && styles.appIcon, className)}
      style={style}
      onClick={onClick}
    />
  );
};

export default memo(GramIcon);
