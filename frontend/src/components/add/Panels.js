import React, { useEffect, useMemo, useState } from 'react';
import { Box } from '@mui/material';
import { format, subMonths } from 'date-fns';
import { CY, CyButton, Surface, labelSx, numSx } from './cyber';

// ── Strength curve ──────────────────────────────────────────────────────────
// Same data as before (6 months of sets grouped by rep count: median line and
// min–max band), plus a yellow dot for whatever the rollers currently say.
const MONTHS = { Jan:'01',Feb:'02',Mar:'03',Apr:'04',May:'05',Jun:'06',Jul:'07',Aug:'08',Sep:'09',Oct:'10',Nov:'11',Dec:'12' };
const parseDateKey = (df) => {
  if (!df) return null;
  const m = df.match(/(\d{2})\s+(\w{3})\s+(\d{2})/);
  return m ? `20${m[3]}-${MONTHS[m[2]]}-${m[1]}` : null;
};

export const StrengthCurve = React.memo(({ historicalSets, currentSets, selection }) => {
  const base = useMemo(() => {
    const sixAgo = format(subMonths(new Date(), 6), 'yyyy-MM-dd');
    const byReps = {};
    historicalSets.forEach((s) => {
      const d = parseDateKey(s.date_formatted);
      if (!d || d < sixAgo) return;
      const r = parseInt(s.reps, 10);
      const w = parseFloat(s.weight);
      if (r >= 1 && r <= 30 && w > 0) (byReps[r] = byReps[r] || []).push(w);
    });
    const ribbon = Object.keys(byReps).map(Number).sort((a, b) => a - b).map((r) => {
      const v = [...byReps[r]].sort((a, b) => a - b);
      const n = v.length;
      const median = n % 2 === 0 ? (v[n / 2 - 1] + v[n / 2]) / 2 : v[Math.floor(n / 2)];
      return { r, min: v[0], max: v[n - 1], median };
    });
    const today = (currentSets || [])
      .map((s) => ({ r: parseInt(s.reps, 10), w: parseFloat(s.weight) }))
      .filter((p) => p.r >= 1 && p.r <= 30 && p.w > 0);
    return { ribbon, today };
  }, [historicalSets, currentSets]);

  const sel = selection && selection.r >= 1 && selection.r <= 30 && selection.w > 0 ? selection : null;
  const { ribbon, today } = base;
  if (!ribbon.length && !today.length && !sel) return null;

  const allW = [...ribbon.flatMap((p) => [p.min, p.max]), ...today.map((p) => p.w), ...(sel ? [sel.w] : [])];
  const allR = [...ribbon.map((p) => p.r), ...today.map((p) => p.r), ...(sel ? [sel.r] : [])];
  const xMin = Math.max(1, Math.min(...allR) - 1);
  const xMax = Math.min(30, Math.max(...allR) + 2);
  const yMin = Math.floor(Math.min(...allW) * 0.9);
  const yMax = Math.ceil(Math.max(...allW) * 1.06);

  const W = 300, H = 128, PL = 30, PR = 8, PT = 8, PB = 20;
  const iW = W - PL - PR, iH = H - PT - PB;
  const xS = (r) => PL + ((r - xMin) / ((xMax - xMin) || 1)) * iW;
  const yS = (w) => PT + (1 - (w - yMin) / ((yMax - yMin) || 1)) * iH;

  const band = ribbon.length >= 2
    ? `${ribbon.map((p) => `${xS(p.r).toFixed(1)},${yS(p.max).toFixed(1)}`).join(' ')} ${[...ribbon].reverse().map((p) => `${xS(p.r).toFixed(1)},${yS(p.min).toFixed(1)}`).join(' ')}`
    : null;
  const median = ribbon.map((p, i) => `${i ? 'L' : 'M'}${xS(p.r).toFixed(1)},${yS(p.median).toFixed(1)}`).join(' ');

  const spread = yMax - yMin;
  const tStep = spread <= 20 ? 5 : spread <= 60 ? 10 : spread <= 120 ? 20 : 50;
  const yTicks = [];
  for (let w = Math.ceil(yMin / tStep) * tStep; w <= yMax; w += tStep) yTicks.push(w);
  const xSpan = xMax - xMin;
  const xStep = xSpan <= 6 ? 1 : xSpan <= 14 ? 2 : 5;
  const xTicks = [];
  for (let r = Math.ceil(xMin / xStep) * xStep; r <= xMax; r += xStep) xTicks.push(r);

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', overflow: 'visible', fontFamily: 'inherit' }} role="img" aria-label="Strength curve: weight by reps over the last six months">
      {yTicks.map((w) => <line key={w} x1={PL} x2={W - PR} y1={yS(w)} y2={yS(w)} stroke={CY.divider} strokeWidth="1" />)}
      {band && <polygon points={band} fill={CY.cyan} fillOpacity="0.12" />}
      {ribbon.length >= 2 && <path d={median} fill="none" stroke={CY.cyan} strokeWidth="2" strokeLinejoin="miter" />}
      {ribbon.map((p) => <rect key={p.r} x={xS(p.r) - 2} y={yS(p.median) - 2} width="4" height="4" fill={CY.cyan} />)}
      {today.map((p, i) => (
        <circle key={i} cx={xS(p.r)} cy={yS(p.w)} r="3" fill="none" stroke={CY.text} strokeWidth="1.5" />
      ))}
      {sel && (
        <g style={{ transition: 'transform .15s ease' }}>
          <circle cx={xS(sel.r)} cy={yS(sel.w)} r="8" fill={CY.yellow} fillOpacity="0.18" />
          <circle cx={xS(sel.r)} cy={yS(sel.w)} r="4.5" fill={CY.yellow} stroke={CY.bg} strokeWidth="1.5" />
        </g>
      )}
      <line x1={PL} x2={PL} y1={PT} y2={PT + iH} stroke={CY.border} strokeWidth="1" />
      <line x1={PL} x2={W - PR} y1={PT + iH} y2={PT + iH} stroke={CY.border} strokeWidth="1" />
      {yTicks.map((w) => <text key={w} x={PL - 4} y={yS(w) + 3} textAnchor="end" fontSize="9" fill={CY.muted}>{w}</text>)}
      {xTicks.map((r) => <text key={r} x={xS(r)} y={H - 5} textAnchor="middle" fontSize="9" fill={CY.muted}>{r}</text>)}
      <text x={W - PR} y={H - 5} textAnchor="end" fontSize="8" fill={CY.muted} dx="10">REPS</text>
      <text x={PL - 4} y={PT - 1} textAnchor="end" fontSize="8" fill={CY.muted}>KG</text>
    </svg>
  );
});

// ── Rest timer ──────────────────────────────────────────────────────────────
const REST_PRESETS = [0, 60, 90, 120, 180];
const clock = (secs) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

const segSx = (on) => ({
  flex: 1, height: 44, display: 'grid', placeItems: 'center',
  fontSize: 13, fontWeight: 600, letterSpacing: '0.06em', ...numSx,
  color: on ? CY.ink : CY.muted,
  backgroundColor: on ? CY.yellow : 'transparent',
  borderLeft: `1px solid ${CY.border}`,
  '&:first-of-type': { borderLeft: 'none' },
});

export const RestTimer = ({ rest, seconds, onSeconds, onAdjust, onSkip }) => {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!rest) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [rest]);

  if (rest) {
    const remaining = Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000));
    const pct = rest.total > 0 ? Math.min(100, (remaining / rest.total) * 100) : 0;
    return (
      <Surface sx={{ borderColor: CY.tintBorder }}>
        <Box sx={{ display: 'flex', alignItems: 'stretch', height: 44 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 1.5, flex: 1, minWidth: 0 }}>
            <Box sx={labelSx}>Rest</Box>
            <Box aria-live="off" sx={{ fontSize: 22, fontWeight: 700, color: CY.yellow, ...numSx }}>{clock(remaining)}</Box>
          </Box>
          <CyButton onClick={() => onAdjust(-15)} aria-label="15 seconds less" sx={{ ...segSx(false), flex: '0 0 52px', borderLeft: `1px solid ${CY.border}`, color: CY.text }}>−15</CyButton>
          <CyButton onClick={() => onAdjust(15)} aria-label="15 seconds more" sx={{ ...segSx(false), flex: '0 0 52px', borderLeft: `1px solid ${CY.border}`, color: CY.text }}>+15</CyButton>
          <CyButton onClick={onSkip} sx={{ ...segSx(false), flex: '0 0 60px', borderLeft: `1px solid ${CY.border}`, color: CY.yellow }}>SKIP</CyButton>
        </Box>
        <Box sx={{ height: 3, backgroundColor: CY.divider }}>
          <Box sx={{ height: '100%', width: `${pct}%`, backgroundColor: CY.yellow, transition: 'width .25s linear' }} />
        </Box>
      </Surface>
    );
  }

  return (
    <Surface sx={{ display: 'flex', alignItems: 'stretch' }}>
      <Box sx={{ ...labelSx, display: 'flex', alignItems: 'center', px: 1.5, borderRight: `1px solid ${CY.border}` }}>Rest</Box>
      <Box role="group" aria-label="Rest timer length" sx={{ display: 'flex', flex: 1 }}>
        {REST_PRESETS.map((s) => (
          <CyButton key={s} aria-pressed={seconds === s} onClick={() => onSeconds(s)} sx={segSx(seconds === s)}>
            {s === 0 ? 'OFF' : clock(s)}
          </CyButton>
        ))}
      </Box>
    </Surface>
  );
};

// ── Goal ────────────────────────────────────────────────────────────────────
export const GoalRow = ({ goal, daysLeft, target, onUseTarget }) => {
  const status = goal.achieved ? 'ACHIEVED' : goal.on_track ? 'ON TRACK' : 'BEHIND';
  const statusColour = goal.achieved || goal.on_track ? CY.cyan : '#FF9F1C';
  return (
    <CyButton
      onClick={onUseTarget}
      aria-label={`Goal ${goal.current_one_rm} of ${goal.target_one_rm} kg, ${status.toLowerCase()}. Fill on-pace target ${target} kg for 5 reps`}
      sx={{ width: '100%', display: 'block', backgroundColor: CY.surface, border: `1px solid ${CY.border}`, px: 1.5, pt: 1, pb: 1 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 28 }}>
        <Box sx={labelSx}>Goal</Box>
        <Box sx={{ fontSize: 15, fontWeight: 700, color: CY.text, ...numSx }}>
          {goal.current_one_rm}
          <Box component="span" sx={{ color: CY.muted, fontWeight: 500 }}> → {goal.target_one_rm} KG</Box>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Box sx={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', color: statusColour }}>{status}</Box>
        {daysLeft != null && <Box sx={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: CY.muted, ...numSx }}>{daysLeft}D</Box>}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mt: 0.5 }}>
        <Box sx={{ flex: 1, height: 3, backgroundColor: CY.raised }}>
          <Box sx={{ height: '100%', width: `${Math.min(100, (goal.progress || 0) * 100)}%`, backgroundColor: CY.yellow }} />
        </Box>
        <Box sx={{ fontSize: 12, fontWeight: 600, color: CY.muted, whiteSpace: 'nowrap', ...numSx }}>
          TODAY <Box component="span" sx={{ color: CY.yellow }}>{target}×5</Box>
        </Box>
      </Box>
    </CyButton>
  );
};
