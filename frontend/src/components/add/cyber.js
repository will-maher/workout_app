import React from 'react';
import { Box, ButtonBase, Collapse, useMediaQuery } from '@mui/material';

// Design tokens for the Add page ("Cyberpunk" design). Sharp corners
// everywhere; a few key elements get clipped corners instead.
export const CY = {
  font: '"Chakra Petch", "Inter", -apple-system, BlinkMacSystemFont, sans-serif',
  bg: '#0A0A0A',
  surface: '#141414',
  raised: '#222222',
  border: '#262626',
  divider: '#1C1C1C',
  text: '#F1F1EE',
  muted: '#8F8F94',
  yellow: '#FCEE0A',
  cyan: '#00F0FF',
  tintBg: '#1C1A05',
  tintBorder: '#5C5710',
  ink: '#0A0A0A', // near-black text on bright fills
  danger: '#FF2A6D',
};

export const clipTopRight = (n = 14) =>
  `polygon(0 0, calc(100% - ${n}px) 0, 100% ${n}px, 100% 100%, 0 100%)`;
export const clipTopRightBottomLeft = (n = 18) =>
  `polygon(0 0, calc(100% - ${n}px) 0, 100% ${n}px, 100% 100%, ${n}px 100%, 0 calc(100% - ${n}px))`;

export const labelSx = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.18em',
  textTransform: 'uppercase',
  color: CY.muted,
  lineHeight: 1.2,
};

export const numSx = { fontVariantNumeric: 'tabular-nums' };

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

// Height roll-out, ≤200ms, instant under prefers-reduced-motion.
export const RollOut = ({ open, children, id }) => {
  const reduced = useReducedMotion();
  return (
    <Collapse in={open} timeout={reduced ? 0 : 180} unmountOnExit id={id}>
      {children}
    </Collapse>
  );
};

export const Chevron = ({ open, colour = CY.yellow, size = 18 }) => {
  const reduced = useReducedMotion();
  return (
    <Box
      component="svg"
      viewBox="0 0 24 24"
      aria-hidden="true"
      sx={{
        width: size, height: size, flexShrink: 0, display: 'block',
        transform: open ? 'rotate(180deg)' : 'none',
        transition: reduced ? 'none' : 'transform .18s ease',
      }}
    >
      <path d="M5 9l7 7 7-7" fill="none" stroke={colour} strokeWidth="2.5" strokeLinecap="square" />
    </Box>
  );
};

// A real <button> with the page font and no MUI typography on it.
export const CyButton = React.forwardRef(({ sx = {}, children, ...rest }, ref) => (
  <ButtonBase
    ref={ref}
    focusRipple
    sx={{
      fontFamily: 'inherit',
      color: 'inherit',
      textAlign: 'left',
      borderRadius: 0,
      '&.Mui-focusVisible': { outline: `2px solid ${CY.cyan}`, outlineOffset: 2 },
      ...sx,
    }}
    {...rest}
  >
    {children}
  </ButtonBase>
));

// Day bar / exercise bar: 56px surface bar with a coloured left border and a
// clipped top-right corner.
export const Bar = React.forwardRef(({ colour = CY.yellow, open, controls, label, title, right, onClick, ariaLabel }, ref) => (
  <CyButton
    ref={ref}
    onClick={onClick}
    aria-expanded={open}
    aria-controls={controls}
    aria-label={ariaLabel}
    sx={{
      width: '100%', height: 56, px: 1.5, gap: 1.25,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      backgroundColor: CY.surface,
      borderLeft: `3px solid ${colour}`,
      clipPath: clipTopRight(14),
    }}
  >
    <Box sx={{ minWidth: 0, flex: 1 }}>
      <Box sx={{ ...labelSx, fontSize: 10.5, letterSpacing: '0.16em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {label}
      </Box>
      <Box
        sx={{
          mt: '3px', fontSize: 19, fontWeight: 700, lineHeight: 1.1, letterSpacing: '0.02em',
          textTransform: 'uppercase', color: CY.text,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}
      >
        {title}
      </Box>
    </Box>
    {right}
    <Chevron open={open} colour={colour} />
  </CyButton>
));

export const Count = ({ done, total, colour = CY.yellow }) => (
  <Box sx={{ fontSize: 17, fontWeight: 700, ...numSx, color: CY.muted, flexShrink: 0 }}>
    <Box component="span" sx={{ color: colour }}>{done}</Box>
    {total != null ? `/${total}` : ''}
  </Box>
);

export const Surface = ({ sx = {}, children, ...rest }) => (
  <Box sx={{ backgroundColor: CY.surface, border: `1px solid ${CY.border}`, ...sx }} {...rest}>
    {children}
  </Box>
);
