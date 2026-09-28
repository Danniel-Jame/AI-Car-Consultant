/**
 * BrandLogo — VinFast brand mark
 * Pure SVG, no external assets
 */

import { motion } from 'framer-motion';

export interface BrandLogoProps {
  size?: number;
  animated?: boolean;
}

export const BrandLogo = ({ size = 36, animated = false }: BrandLogoProps) => {
  const Wrapper = animated ? motion.div : 'div';
  const motionProps = animated
    ? {
        whileHover: { rotate: -8, scale: 1.05 },
        transition: { duration: 0.3 },
      }
    : {};

  return (
    <Wrapper
      {...(motionProps as any)}
      style={{
        width: size,
        height: size,
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg
        viewBox="0 0 40 40"
        width={size}
        height={size}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="vf-brand-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1a3d8c" />
            <stop offset="100%" stopColor="#050d1f" />
          </linearGradient>
        </defs>
        <path
          d="M6 8 L6 32 L12 32 L12 17 L20 32 L28 32 L28 8 L22 8 L22 23 L14 8 Z"
          fill="url(#vf-brand-grad)"
        />
      </svg>
    </Wrapper>
  );
};
