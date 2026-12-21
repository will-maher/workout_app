import React from 'react';
import { Box, Typography } from '@mui/material';

// Shared surface and label primitives, so every screen is built from the same
// parts as the Add tab rather than each defining its own card style. Tokens
// match components/add/cyber.js.

// Primary accent. Kept under its old name so existing imports keep working;
// it is the yellow of the Add tab now, not teal.
export const TEAL = '#FCEE0A';
export const ACCENT = TEAL;
export const CYAN = '#00F0FF';
export const MUTED = '#8F8F94';
export const SURFACE = '#141414';
export const BORDER = '#262626';
export const TINT_BG = '#1C1A05';
export const TINT_BORDER = '#5C5710';
export const clipCorner = (n = 12) =>
  `polygon(0 0, calc(100% - ${n}px) 0, 100% ${n}px, 100% 100%, 0 100%)`;
export const DANGER = '#F09595';

export const hideScrollbarSx = {
  '&::-webkit-scrollbar': { display: 'none' },
  msOverflowStyle: 'none',
  scrollbarWidth: 'none',
};

// Same column as the Add tab: centred, max 480px, the page's 16px gutter only.
export const pageSx = { maxWidth: 480, mx: 'auto', pt: 1.5, pb: 2, px: 0 };

export const dialogPaperProps = {
  sx: { borderRadius: 0, border: `1px solid ${BORDER}`, backgroundColor: SURFACE, backgroundImage: 'none' },
};

export const Panel = ({ children, sx = {}, ...rest }) => (
  <Box
    sx={{
      borderRadius: 0,
      border: `1px solid ${BORDER}`,
      backgroundColor: SURFACE,
      p: 1.5,
      ...sx,
    }}
    {...rest}
  >
    {children}
  </Box>
);

export const PanelLabel = ({ children, right, sx = {} }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1, ...sx }}>
    <Typography
      sx={{
        fontWeight: 600,
        fontSize: 11,
        letterSpacing: '0.18em',
        textTransform: 'uppercase',
        color: MUTED,
        lineHeight: 1.3,
      }}
    >
      {children}
    </Typography>
    {right}
  </Box>
);

export const PageHeader = ({ title, right, left }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.5, minHeight: 34 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
      {left}
      <Typography noWrap sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', pl: 1.25, borderLeft: `3px solid ${ACCENT}`, lineHeight: 1.2 }}>
        {title}
      </Typography>
    </Box>
    {right}
  </Box>
);

export const primaryButtonSx = {
  height: 34,
  px: 1.75,
  borderRadius: 0,
  fontSize: 12.5,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.1em',
  clipPath: clipCorner(8),
  whiteSpace: 'nowrap',
  color: '#0A0A0A',
  backgroundColor: TEAL,
  '&:hover': { backgroundColor: '#E3D509' },
  '&.Mui-disabled': { color: 'rgba(10,10,10,0.45)', backgroundColor: 'rgba(252,238,10,0.28)' },
};

export const StatCard = ({ label, value, unit, accent }) => (
  <Panel sx={{ p: 1.25, minWidth: 0 }}>
    <Typography sx={{ fontSize: 10.5, fontWeight: 600, color: MUTED, textTransform: 'uppercase', letterSpacing: '0.14em', mb: 0.5, lineHeight: 1.3 }}>
      {label}
    </Typography>
    <Typography sx={{ fontSize: 19, fontWeight: 700, color: accent || 'text.primary', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
      {value}
      {unit && (
        <Box component="span" sx={{ fontSize: 10.5, fontWeight: 500, color: '#8F8F94', ml: 0.5, letterSpacing: 0 }}>{unit}</Box>
      )}
    </Typography>
  </Panel>
);
