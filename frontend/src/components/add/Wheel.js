import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { CY, numSx } from './cyber';

export const ITEM_H = 28;
const VISIBLE = 5;
const PAD = ((VISIBLE - 1) / 2) * ITEM_H;

const hideScrollbar = {
  '&::-webkit-scrollbar': { display: 'none' },
  msOverflowStyle: 'none',
  scrollbarWidth: 'none',
};

// Snap-scroll wheel (iOS-timer style). Native scroll + snap points keep real
// momentum. Behaviour is unchanged from the previous wheel: moving it
// programmatically (parking on a suggestion) never commits a value, and it
// follows the value when that changes from outside. New: tap a neighbouring
// row to jump to it, tap the selected row to type a value, arrow keys step.
const Wheel = ({
  value,
  onChange,
  onType,
  parkAt = 0,
  min = 0,
  max,
  step,
  format = String,
  label,
  inputMode = 'decimal',
}) => {
  const ref = useRef(null);
  const scrolling = useRef(false);
  const endTimer = useRef(null);
  const frame = useRef(null);
  const programmatic = useRef(false);
  const progTimer = useRef(null);
  const progTarget = useRef(0);
  const settled = useRef(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const options = useMemo(
    () => Array.from(
      { length: Math.round((max - min) / step) + 1 },
      (_, i) => Math.round((min + i * step) * 10) / 10
    ),
    [min, max, step]
  );

  useEffect(() => { settled.current = false; }, [step, min, max]);

  const clampIndex = (i) => Math.max(0, Math.min(options.length - 1, i));

  const numericValue = parseFloat(value);
  const hasValue = Number.isFinite(numericValue) && numericValue >= min;
  const rawIndex = (numericValue - min) / step;
  const onGrid = hasValue && Math.abs(rawIndex - Math.round(rawIndex)) < 1e-6;
  const restIndex = hasValue
    ? clampIndex(Math.round(rawIndex))
    : (parkAt > min ? clampIndex(Math.round((parkAt - min) / step)) : 0);

  useEffect(() => {
    const el = ref.current;
    if (!el || scrolling.current) return;
    const target = restIndex * ITEM_H;
    if (Math.abs(el.scrollTop - target) > 1) {
      programmatic.current = true;
      progTarget.current = target;
      clearTimeout(progTimer.current);
      el.scrollTo({ top: target, behavior: settled.current ? 'smooth' : 'auto' });
      settled.current = true;
      progTimer.current = setTimeout(() => { programmatic.current = false; }, 1200);
    }
  }, [restIndex]);

  const commit = (next) => {
    if (parseFloat(value) === next) return;
    try { navigator.vibrate?.(4); } catch {}
    onChange(next);
  };

  const handleScroll = () => {
    if (programmatic.current) {
      const el = ref.current;
      if (el && Math.abs(el.scrollTop - progTarget.current) <= 1) {
        programmatic.current = false;
        clearTimeout(progTimer.current);
      }
      return;
    }
    scrolling.current = true;
    clearTimeout(endTimer.current);
    endTimer.current = setTimeout(() => { scrolling.current = false; }, 140);
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      commit(options[clampIndex(Math.round(el.scrollTop / ITEM_H))]);
    });
  };

  useEffect(() => () => {
    clearTimeout(endTimer.current);
    clearTimeout(progTimer.current);
    if (frame.current) cancelAnimationFrame(frame.current);
  }, []);

  const startEditing = () => {
    setDraft(hasValue ? format(numericValue) : '');
    setEditing(true);
  };

  const finishEditing = () => {
    setEditing(false);
    const t = draft.trim();
    if (t !== '' && t !== String(value)) onType?.(t);
  };

  const handleClick = (e) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const offset = Math.round((e.clientY - rect.top - rect.height / 2) / ITEM_H);
    if (offset === 0) {
      if (onType) startEditing();
      else if (!hasValue) commit(options[restIndex]);
      return;
    }
    commit(options[clampIndex(restIndex + offset)]);
  };

  const handleKey = (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      commit(options[clampIndex(restIndex + (e.key === 'ArrowUp' ? -1 : 1))]);
    } else if (e.key === 'Enter' && onType) {
      e.preventDefault();
      startEditing();
    }
  };

  return (
    <Box sx={{ position: 'relative', height: ITEM_H * VISIBLE }}>
      {/* selection band */}
      <Box
        sx={{
          position: 'absolute', left: 0, right: 0, top: PAD, height: ITEM_H, pointerEvents: 'none',
          backgroundColor: CY.tintBg,
          borderTop: `1px solid ${CY.tintBorder}`,
          borderBottom: `1px solid ${CY.tintBorder}`,
        }}
      />
      <Box
        ref={ref}
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={hasValue ? numericValue : undefined}
        aria-valuetext={hasValue ? format(numericValue) : 'not set'}
        aria-valuemin={min}
        aria-valuemax={max}
        onScroll={handleScroll}
        onClick={handleClick}
        onKeyDown={handleKey}
        sx={{
          position: 'relative',
          height: '100%',
          overflowY: 'auto',
          scrollSnapType: 'y mandatory',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          py: `${PAD}px`,
          cursor: 'pointer',
          outline: 'none',
          '&:focus-visible': { outline: `2px solid ${CY.cyan}`, outlineOffset: -2 },
          ...hideScrollbar,
        }}
      >
        {options.map((opt, i) => {
          const d = Math.abs(i - restIndex);
          const centre = d === 0;
          // A value that sits off this increment (typed, or from history) is
          // drawn over the band instead, so no row claims it.
          const chosen = centre && onGrid;
          return (
            <Box
              key={opt}
              sx={{
                height: ITEM_H,
                scrollSnapAlign: 'center',
                display: 'grid',
                placeItems: 'center',
                fontSize: d === 0 ? 24 : d === 1 ? 18 : 15,
                fontWeight: d === 0 ? 700 : 500,
                lineHeight: 1,
                // Unselected rows are muted grey so the selected value stands out;
                // the nearest ones stay at readable contrast.
                opacity: d === 0 ? (hasValue && !onGrid ? 0 : 1) : d === 1 ? 1 : d === 2 ? 0.55 : 0.3,
                color: chosen ? CY.text : CY.muted,
                ...numSx,
              }}
            >
              {format(opt)}
            </Box>
          );
        })}
      </Box>
      {hasValue && !onGrid && !editing && (
        <Box
          sx={{
            position: 'absolute', left: 0, right: 0, top: PAD, height: ITEM_H, pointerEvents: 'none',
            display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 700, lineHeight: 1, color: CY.text, ...numSx,
          }}
        >
          {String(value)}
        </Box>
      )}
      {editing && (
        <Box
          component="input"
          autoFocus
          value={draft}
          inputMode={inputMode}
          aria-label={`Type ${label}`}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={finishEditing}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') { setDraft(String(value ?? '')); setEditing(false); }
          }}
          sx={{
            position: 'absolute', left: 4, right: 4, top: PAD, height: ITEM_H, boxSizing: 'border-box',
            textAlign: 'center', fontFamily: 'inherit', fontSize: 22, fontWeight: 700, color: CY.text,
            backgroundColor: CY.raised, border: `1px solid ${CY.yellow}`, borderRadius: 0, outline: 'none',
            caretColor: CY.yellow, ...numSx,
          }}
        />
      )}
    </Box>
  );
};

export default Wheel;
