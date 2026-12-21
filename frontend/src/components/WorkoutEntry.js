import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Box,
  Typography,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { format, differenceInCalendarDays, parseISO } from 'date-fns';
import axios from 'axios';
import { API_BASE_URL } from '../App';
import ScrollablePicker from './ScrollablePicker';
import { migratePlan, groupExercises, describeTarget } from '../lib/plan';
import { bodyPartColour } from '../lib/bodyParts';
import { dialogPaperProps } from './ui';
import {
  CY, Bar, Count, CyButton, RollOut, Surface, Chevron,
  clipTopRight, clipTopRightBottomLeft, labelSx, numSx,
} from './add/cyber';
import Wheel from './add/Wheel';
import { StrengthCurve, RestTimer, GoalRow } from './add/Panels';

// Format a hold duration for display, e.g. 45 -> "45s", 90 -> "1:30".
const formatDuration = (secs) => {
  if (secs == null) return '';
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return s === 0 ? `${m}m` : `${m}:${String(s).padStart(2, '0')}`;
};

// ── Scroll wheels ───────────────────────────────────────────────────────────
const WEIGHT_STEPS = [2.5, 1];
const DEFAULT_WEIGHT_STEP = 2.5;
const WEIGHT_MAX = 300;
const REPS_MIN = 1;
const REPS_MAX = 30;

// Snap a weight onto a given increment, so switching steps keeps the wheel and
// the typed value in agreement (97.5 -> 98 at 1kg, 98 -> 97.5 at 2.5kg).
const snapToStep = (w, step) => Math.round(w / step) * step;

const formatWeight = (w) => (w % 1 === 0 ? String(w) : w.toFixed(1));

// Reps this load is worth at a given 1RM — inverse Brzycki, the exact mirror of
// calculateWeightForReps so the two directions always agree.
const repsAtWeight = (w, oneRm) => {
  if (!oneRm || oneRm <= 0 || !w || w <= 0) return null;
  return (1.0278 - w / oneRm) / 0.0278;
};

const WorkoutEntry = ({ onStatusMessage, onHeaderAction }) => {
  const setMessage = onStatusMessage ?? (() => {});
  const [exercises, setExercises] = useState([]);
  const [selectedExercise, setSelectedExercise] = useState('');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [duration, setDuration] = useState('30');
  const [restSeconds, setRestSeconds] = useState(() => {
    try {
      const v = parseInt(localStorage.getItem('rest_seconds'), 10);
      return Number.isFinite(v) && v >= 0 ? v : 90;
    } catch { return 90; }
  });
  const [rest, setRest] = useState(() => {
    try {
      const r = JSON.parse(localStorage.getItem('rest_timer'));
      return r && r.endsAt > Date.now() ? r : null;
    } catch { return null; }
  });
  const audioCtxRef = useRef(null);
  const [sets, setSets] = useState([]);
  const [saving, setSaving] = useState(false);
  const [recentSets, setRecentSets] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [sliderReps, setSliderReps] = useState(8); // Default to 8 reps for slider
  const [userPlan, setUserPlan] = useState(null);
  const [selectedPlannedWorkout, setSelectedPlannedWorkout] = useState('');
  const [isInitializing, setIsInitializing] = useState(true);
  const [recentExerciseIds, setRecentExerciseIds] = useState([]);
  // Which roll-out is open: the day list or the exercise grid (never both).
  const [openPanel, setOpenPanel] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exerciseBarEl, setExerciseBarEl] = useState(null);
  // Exercise whose recentSets are currently loaded, and an exercise chosen
  // from the grid that is waiting for that data to fill its target.
  const [recentFor, setRecentFor] = useState('');
  const pendingTargetFor = useRef(null);
  const navigate = useNavigate();
  const [weightStep, setWeightStep] = useState(() => {
    try {
      const v = parseFloat(localStorage.getItem('weight_step'));
      return WEIGHT_STEPS.includes(v) ? v : DEFAULT_WEIGHT_STEP;
    } catch { return DEFAULT_WEIGHT_STEP; }
  });
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [goals, setGoals] = useState([]);
  const [temporaryExercises, setTemporaryExercises] = useState([]);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const haptic = (ms = 10) => { try { navigator.vibrate?.(ms); } catch {} };

  // Target reps from a planned row, carried across the exercise-change reset.
  const pendingRepsRef = useRef(null);

  // Surface "save workout" in the app bar rather than as a bar over the page,
  // so it is always reachable without covering content.
  useEffect(() => {
    if (!onHeaderAction) return undefined;
    onHeaderAction(
      sets.length > 0
        ? {
            label: saving ? 'Saving…' : `Save · ${sets.length}`,
            disabled: saving,
            onClick: () => setSaveConfirmOpen(true),
          }
        : null
    );
    return undefined;
  }, [sets.length, saving, onHeaderAction]);

  // Clear it when leaving the tab so the button doesn't linger on other pages.
  useEffect(() => () => { onHeaderAction?.(null); }, [onHeaderAction]);

  const changeWeightStep = (next) => {
    if (next === weightStep) return;
    setWeightStep(next);
    try { localStorage.setItem('weight_step', String(next)); } catch {}
    // Re-snap an entered weight onto the new increment, so the row the wheel
    // highlights always matches the number shown above it.
    const current = parseFloat(weight);
    if (Number.isFinite(current) && current > 0) {
      setWeight(formatWeight(snapToStep(current, next)));
    }
    haptic();
  };

  // Calculate weight for given reps using Brzycki formula (reversed)
  const calculateWeightForReps = (targetReps, oneRepMax) => {
    if (!oneRepMax || targetReps <= 0) return 0;
    // Brzycki formula reversed: weight = 1RM * (1.0278 - 0.0278 * reps)
    return oneRepMax * (1.0278 - 0.0278 * targetReps);
  };

  // Calculate 1RM from weight and reps (same as Performance tab)
  const calc1RM = (weight, reps) => {
    if (!weight || !reps) return 0;
    return weight / (1.0278 - 0.0278 * reps);
  };



  // Simple LOESS implementation (same as Performance tab)
  const loess = (xs, ys, bandwidth = 0.08) => {
    const n = xs.length;
    const bw = Math.max(2, Math.floor(bandwidth * n));
    const result = [];
    for (let i = 0; i < n; i++) {
      const distances = xs.map(x => Math.abs(x - xs[i]));
      const idxs = distances
        .map((d, idx) => [d, idx])
        .sort((a, b) => a[0] - b[0])
        .slice(0, bw)
        .map(pair => pair[1]);
      const xw = idxs.map(j => xs[j]);
      const yw = idxs.map(j => ys[j]);
      const xbar = xw.reduce((a, b) => a + b, 0) / bw;
      const ybar = yw.reduce((a, b) => a + b, 0) / bw;
      const num = xw.reduce((sum, xj, k) => sum + (xj - xbar) * (yw[k] - ybar), 0);
      const den = xw.reduce((sum, xj) => sum + (xj - xbar) ** 2, 0);
      const beta = den === 0 ? 0 : num / den;
      const alpha = ybar - beta * xbar;
      result.push([xs[i], alpha + beta * xs[i]]);
    }
    return result;
  };

  // Estimated 1RM using LOESS from performance data (heaviest set per workout)
  const estimatedOneRepMax = useMemo(() => {
    if (!selectedExercise || recentSets.length === 0) return 0;
    
    try {
      // Group sets by workout date and get the heaviest set from each workout
      const workoutGroups = {};
      recentSets.forEach(set => {
        // Extract date from the formatted date string (e.g., "15 Dec 23")
        const dateMatch = set.date_formatted.match(/(\d{2})\s+(\w{3})\s+(\d{2})/);
        if (dateMatch) {
          const [, day, month, year] = dateMatch;
          const monthMap = {
            'Jan': '01', 'Feb': '02', 'Mar': '03', 'Apr': '04', 'May': '05', 'Jun': '06',
            'Jul': '07', 'Aug': '08', 'Sep': '09', 'Oct': '10', 'Nov': '11', 'Dec': '12'
          };
          const dateKey = `20${year}-${monthMap[month]}-${day}`;
          
          if (!workoutGroups[dateKey]) {
            workoutGroups[dateKey] = [];
          }
          workoutGroups[dateKey].push(set);
        }
      });
      
      // Get the heaviest set from each workout
      const heaviestSetsPerWorkout = Object.entries(workoutGroups).map(([date, sets]) => {
        const heaviestSet = sets.reduce((max, set) => 
          calc1RM(set.weight, set.reps) > calc1RM(max.weight, max.reps) ? set : max
        );
        return {
          date: date,
          one_rm: calc1RM(heaviestSet.weight, heaviestSet.reps),
        };
      }).sort((a, b) => a.date.localeCompare(b.date));
      
      if (heaviestSetsPerWorkout.length < 2) {
        // If not enough data for LOESS, use the latest 1RM
        return heaviestSetsPerWorkout.length > 0 ? heaviestSetsPerWorkout[heaviestSetsPerWorkout.length - 1].one_rm : 0;
      }
      
      // Prepare data for LOESS
      const scatterData = heaviestSetsPerWorkout.map(pt => [
        new Date(pt.date).getTime(),
        pt.one_rm
      ]);
      
      const xs = scatterData.map(d => d[0]);
      const ys = scatterData.map(d => d[1]);
      
      // Calculate LOESS smoothed line
      const loessLine = loess(xs, ys, 0.08);
      
      // Return the latest LOESS estimate (most recent point)
      return loessLine.length > 0 ? loessLine[loessLine.length - 1][1] : 0;
    } catch (error) {
      console.error('Error calculating LOESS estimate:', error);
      // Fallback to latest set's 1RM
      return recentSets.length > 0 ? calc1RM(recentSets[0].weight, recentSets[0].reps) : 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExercise, recentSets]);

  // Round weight to nearest 2.5kg increment
  const roundToNearest2_5 = (weight) => {
    return Math.round(weight / 2.5) * 2.5;
  };

  // A saved selection can be stale: it used to be a day name, and workout ids
  // disappear when a workout is deleted. Fall back to the first workout.
  useEffect(() => {
    if (!userPlan?.workouts?.length) return;
    if (!userPlan.workouts.some((w) => w.id === selectedPlannedWorkout)) {
      setSelectedPlannedWorkout(userPlan.workouts[0].id);
    }
  }, [userPlan]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedWorkout = useMemo(
    () => (userPlan?.workouts || []).find((w) => w.id === selectedPlannedWorkout) || null,
    [userPlan, selectedPlannedWorkout]
  );


  const plannedWorkoutStats = useMemo(() => {
    const plannedExercises = selectedWorkout?.exercises || [];
    if (!plannedExercises.length) {
      return { total: 0, completed: 0 };
    }

    const plannedCounts = plannedExercises.reduce((acc, ex) => {
      const key = ex.exercise;
      acc[key] = (acc[key] || 0) + (parseInt(ex.sets, 10) || 0);
      return acc;
    }, {});

    const total = Object.values(plannedCounts).reduce((sum, count) => sum + count, 0);

    const completedCounts = sets.reduce((acc, set) => {
      const key = set.exercise_name;
      if (!plannedCounts[key]) return acc;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    const completed = Object.keys(plannedCounts).reduce((sum, key) => {
      const planned = plannedCounts[key] || 0;
      const done = completedCounts[key] || 0;
      return sum + Math.min(planned, done);
    }, 0);

    return { total, completed };
  }, [sets, selectedWorkout]);

  // Group exercises by muscle group
  const groupedExercises = useMemo(() => {
    if (!Array.isArray(exercises) || exercises.length === 0) {
      return [];
    }

    const grouped = exercises.reduce((acc, exercise) => {
      const muscleGroup = exercise.muscle_group || 'Other';
      if (!acc[muscleGroup]) {
        acc[muscleGroup] = [];
      }
      acc[muscleGroup].push(exercise);
      return acc;
    }, {});

    // Convert to array format and sort
    return Object.keys(grouped)
      .sort()
      .map(muscleGroup => ({
        label: muscleGroup,
        items: grouped[muscleGroup].sort((a, b) => a.name.localeCompare(b.name))
      }));
  }, [exercises]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('recent_exercises');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setRecentExerciseIds(parsed);
        }
      }
    } catch (error) {
      console.warn('Unable to load recent exercises:', error);
    }
  }, []);

  useEffect(() => {
    if (!selectedExercise) return;
    const selectedId = parseInt(selectedExercise, 10);
    if (!selectedId) return;
    setRecentExerciseIds((prev) => {
      const updated = [selectedId, ...prev.filter((id) => id !== selectedId)].slice(0, 3);
      try {
        localStorage.setItem('recent_exercises', JSON.stringify(updated));
      } catch (error) {
        console.warn('Unable to save recent exercises:', error);
      }
      return updated;
    });
  }, [selectedExercise]);

  const recentExercises = useMemo(() => {
    if (!recentExerciseIds.length) return [];
    const exerciseMap = new Map(exercises.map((ex) => [ex.id, ex]));
    return recentExerciseIds
      .map((id) => exerciseMap.get(id))
      .filter(Boolean);
  }, [recentExerciseIds, exercises]);

  useEffect(() => {
    const initializeComponent = async () => {
      setIsInitializing(true);
      
      // Add timeout to prevent hanging
      const timeoutId = setTimeout(() => {
        setIsInitializing(false);
      }, 10000); // 10 second timeout
      
      try {
        await fetchExercises();
        await fetchUserPlan();
        await fetchGoals();
      } catch (error) {
        console.error('Error initializing WorkoutEntry component:', error);
      } finally {
        clearTimeout(timeoutId);
        setIsInitializing(false);
      }
    };
    
    initializeComponent();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchExercises = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/api/exercises`);
      // Ensure exercises is always an array
      const exercisesArray = Array.isArray(response.data) ? response.data : [];
      setExercises(exercisesArray);
    } catch (error) {
      console.error('Error loading exercises:', error);
      setMessage('Error loading exercises');
      setExercises([]); // Set empty array on error
    }
  };

  const fetchUserPlan = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/api/plan`);
      // migratePlan accepts both the legacy day-keyed shape and the current
      // named-workout one, so an un-migrated plan still loads here.
      setUserPlan(response.data ? migratePlan(response.data) : null);
    } catch (error) {
      console.error('Error loading user plan:', error);
      setUserPlan(null);
    }
  };

  const fetchGoals = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/api/goals`);
      setGoals(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      setGoals([]);
    }
  };

  const activeGoal = useMemo(() => {
    if (!selectedExercise || !goals.length) return null;
    return goals.find((g) => g.exercise_id === parseInt(selectedExercise, 10)) || null;
  }, [goals, selectedExercise]);

  const daysToGoal = useMemo(() => {
    if (!activeGoal) return null;
    return Math.max(0, differenceInCalendarDays(parseISO(activeGoal.target_date), new Date()));
  }, [activeGoal]);

  const fetchRecentData = useCallback(async () => {
    if (!selectedExercise) {
      setRecentSets([]);
      return;
    }
    try {
      setLoadingData(true);
      const response = await axios.get(`${API_BASE_URL}/api/stats/recent-sets?exercise_id=${selectedExercise}&limit=200`);
      setRecentSets(response.data);
    } catch (error) {
      console.error('Error fetching recent data:', error);
      setRecentSets([]);
    } finally {
      setRecentFor(selectedExercise);
      setLoadingData(false);
    }
  }, [selectedExercise]);

  // Switching exercise clears the entry fields — unless a planned row asked for
  // a specific target rep count, which is carried across the change.
  useEffect(() => {
    if (selectedExercise !== '') {
      setWeight('');
      if (pendingRepsRef.current != null) {
        setReps(String(pendingRepsRef.current));
        setSliderReps(pendingRepsRef.current);
        pendingRepsRef.current = null;
      } else {
        setReps('');
      }
      fetchRecentData();
    }
  }, [selectedExercise, fetchRecentData]);

  const currentExerciseSets = useMemo(
    () => sets.filter(s => s.exercise_id === parseInt(selectedExercise, 10)),
    [sets, selectedExercise]
  );

  // Mobility exercises are logged as a timed hold or a plain check-off rather
  // than weight/reps, so the Add-tab form and 1RM machinery adapt accordingly.
  const selectedExerciseInfo = useMemo(
    () => exercises.find(ex => ex.id === parseInt(selectedExercise, 10)) || null,
    [exercises, selectedExercise]
  );
  const isMobility = selectedExerciseInfo?.category === 'mobility';
  const trackingType = selectedExerciseInfo?.tracking_type
    || (isMobility ? 'duration' : 'weight_reps');

  // Sets logged so far per exercise name — drives the per-exercise set pips
  // in the planned list.
  const completedByExercise = useMemo(
    () => sets.reduce((acc, s) => {
      acc[s.exercise_name] = (acc[s.exercise_name] || 0) + 1;
      return acc;
    }, {}),
    [sets]
  );

  // Reps currently being previewed: whatever is typed, else the last strip pick.
  const hasReps = Boolean(reps) && parseInt(reps, 10) > 0;
  const previewReps = hasReps ? parseInt(reps, 10) : sliderReps;

  // Suggested working weight for the previewed rep count, from the LOESS 1RM.
  // Replaces the old slider + "Use" pairing with an inline, tappable hint.
  const suggestedWeight = useMemo(() => {
    if (!estimatedOneRepMax || estimatedOneRepMax <= 0) return 0;
    // Snap to the increment in use, so tapping USE always lands on a row the
    // wheel can actually highlight.
    return snapToStep(calculateWeightForReps(previewReps, estimatedOneRepMax), weightStep);
  }, [estimatedOneRepMax, previewReps, weightStep]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live read of what the wheel's current load is worth, so scrolling the
  // weight immediately answers "how many reps should this be?".
  const weightEquivalent = useMemo(() => {
    const w = parseFloat(weight);
    if (!estimatedOneRepMax || estimatedOneRepMax <= 0 || !Number.isFinite(w) || w <= 0) return null;
    const raw = repsAtWeight(w, estimatedOneRepMax);
    if (raw == null || !Number.isFinite(raw)) return null;
    const pct = Math.round((w / estimatedOneRepMax) * 100);
    // Past your estimated max the rep count stops meaning anything, so lead
    // with the percentage instead of an unhelpful "<1 reps".
    if (raw < 1) return { label: `${pct}%`, unit: 'of 1RM', sub: null, hint: 'above your estimated max', pct, reps: null };
    if (raw > 30) return { label: '30+', unit: 'reps', sub: `${pct}% of 1RM`, hint: 'warm-up / light', pct, reps: null };
    const rounded = Math.round(raw);
    return {
      label: String(rounded),
      unit: 'reps',
      sub: `${pct}% of 1RM`,
      hint: rounded <= 3 ? 'max strength' : rounded <= 6 ? 'strength range' : rounded <= 12 ? 'hypertrophy range' : 'endurance range',
      pct,
      reps: rounded,
    };
  }, [weight, estimatedOneRepMax]);


  useEffect(() => {
    if (!selectedExercise) return;
    const goal = goals.find((g) => g.exercise_id === parseInt(selectedExercise, 10));
    if (goal) setSliderReps(5);
  }, [selectedExercise, goals]);

  // When the selected day changes, discard temporary exercises
  useEffect(() => {
    setTemporaryExercises([]);
  }, [selectedPlannedWorkout]);

  // Auto-add the selected exercise to the plan view if it isn't already there
  useEffect(() => {
    if (!selectedExercise || !selectedPlannedWorkout || !userPlan) return;
    const exercise = exercises.find(ex => ex.id === parseInt(selectedExercise, 10));
    if (!exercise) return;
    const planExercises = (userPlan.workouts || []).find(w => w.id === selectedPlannedWorkout)?.exercises || [];
    const isInPlan = planExercises.some(pe => pe.exercise === exercise.name);
    if (!isInPlan) {
      setTemporaryExercises(prev =>
        prev.some(te => te.id === exercise.id) ? prev : [...prev, exercise]
      );
    }
  }, [selectedExercise]); // eslint-disable-line react-hooks/exhaustive-deps

  // Validate numeric input
  const isNumeric = (val) => /^\d+(\.\d+)?$/.test(val);

  // Where an exercise sits inside a superset of the selected workout, if any.
  const supersetSlot = (exerciseName) => {
    const group = groupExercises(selectedWorkout?.exercises || [])
      .find((g) => g.items.length > 1 && g.items.some((it) => it.exercise.exercise === exerciseName));
    if (!group) return null;
    return { items: group.items, pos: group.items.findIndex((it) => it.exercise.exercise === exerciseName) };
  };

  // In a superset you alternate exercises set by set, so logging one moves
  // straight to its partner (wrapping round) with that exercise's targets.
  const advanceWithinSuperset = (exerciseName) => {
    const slot = supersetSlot(exerciseName);
    if (!slot) return;
    const next = slot.items[(slot.pos + 1) % slot.items.length].exercise;
    const nextData = exercises.find((ex) => ex.name === next.exercise);
    if (!nextData || nextData.id === parseInt(selectedExercise, 10)) return;
    pendingRepsRef.current = next.targetReps ? parseInt(next.targetReps, 10) : null;
    if (next.targetSeconds) setDuration(String(next.targetSeconds));
    setSelectedExercise(nextData.id);
  };

  // ── Rest timer ───────────────────────────────────────────────────────────
  // Stored as an end timestamp rather than a ticking counter, so it stays
  // correct if the tab is backgrounded or the app is reopened mid-rest.
  const startRest = () => {
    if (!restSeconds) return;
    // Created on the tap that adds the set: browsers only allow sound that
    // starts from a user gesture, and the beep fires long after it.
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx && !audioCtxRef.current) audioCtxRef.current = new Ctx();
      audioCtxRef.current?.resume?.();
    } catch { /* sound is a bonus; the timer works without it */ }
    setRest({ endsAt: Date.now() + restSeconds * 1000, total: restSeconds });
  };

  const adjustRest = (deltaSeconds) => {
    setRest((r) => {
      if (!r) return r;
      const endsAt = Math.max(Date.now(), r.endsAt + deltaSeconds * 1000);
      return { endsAt, total: Math.max(r.total + deltaSeconds, Math.ceil((endsAt - Date.now()) / 1000)) };
    });
  };

  const handleAddSet = () => {
    if (!selectedExercise) {
      setMessage('Please select an exercise');
      return;
    }
    const exercise = exercises.find(ex => ex.id === parseInt(selectedExercise));
    const base = {
      id: Date.now(),
      exercise_id: parseInt(selectedExercise),
      exercise_name: exercise.name,
      muscle_group: exercise.muscle_group,
      tracking_type: trackingType,
      date: format(new Date(), 'yyyy-MM-dd'),
    };

    // Mobility: log a timed hold or a plain completion instead of weight/reps.
    if (isMobility) {
      if (trackingType === 'duration') {
        if (!duration || !isNumeric(duration) || parseInt(duration, 10) <= 0) {
          setMessage('Enter a hold duration in seconds');
          return;
        }
        setSets([...sets, { ...base, weight: null, reps: null, duration_seconds: parseInt(duration, 10) }]);
      } else {
        // checkoff — a row with no metrics simply means "done"
        setSets([...sets, { ...base, weight: null, reps: null, duration_seconds: null }]);
      }
      haptic();
      setMessage('');
      advanceWithinSuperset(exercise.name);
      return;
    }

    if (!weight || !reps) {
      setMessage('Please fill in all fields');
      return;
    }
    if (!isNumeric(weight) || !isNumeric(reps)) {
      setMessage('Weight and reps must be numeric');
      return;
    }
    setSets([...sets, {
      ...base,
      weight: parseFloat(weight),
      reps: parseInt(reps),
      duration_seconds: null,
    }]);
    haptic();
    setMessage('');
    setReps('');
    // Inside a superset you only rest once the round is finished.
    const slot = supersetSlot(exercise.name);
    if (!slot || slot.pos === slot.items.length - 1) startRest();
    advanceWithinSuperset(exercise.name);
  };

  const handleRemoveSet = (setId) => {
    setSets(sets.filter(set => set.id !== setId));
  };

  useEffect(() => {
    try { localStorage.setItem('rest_seconds', String(restSeconds)); } catch {}
  }, [restSeconds]);

  useEffect(() => {
    try {
      if (rest) localStorage.setItem('rest_timer', JSON.stringify(rest));
      else localStorage.removeItem('rest_timer');
    } catch {}
  }, [rest]);

  // Announce the end of a rest: vibration where the device supports it, a
  // short double beep, and a line in the app bar.
  useEffect(() => {
    if (!rest) return undefined;
    const id = setInterval(() => {
      if (Date.now() < rest.endsAt) return;
      setRest(null);
      try { navigator.vibrate?.([200, 100, 200]); } catch {}
      try {
        const ctx = audioCtxRef.current;
        if (ctx) {
          [0, 0.22].forEach((offset) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = 880;
            gain.gain.value = 0.12;
            osc.connect(gain).connect(ctx.destination);
            osc.start(ctx.currentTime + offset);
            osc.stop(ctx.currentTime + offset + 0.14);
          });
        }
      } catch {}
      setMessage('Rest over — next set');
    }, 250);
    return () => clearInterval(id);
  }, [rest]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- LocalStorage persistence for sets ---
  // Load sets from localStorage on mount
  useEffect(() => {
    try {
      const savedSets = localStorage.getItem('workout_sets');
      if (savedSets) {
        const parsedSets = JSON.parse(savedSets);
        if (Array.isArray(parsedSets)) {
          setSets(parsedSets);
        } else {
          console.warn('Invalid sets data in localStorage, clearing...');
          localStorage.removeItem('workout_sets');
        }
      }
    } catch (e) {
      console.error('Error parsing localStorage sets:', e);
      // Clear corrupted localStorage
      localStorage.removeItem('workout_sets');
    }
  }, []);

  // Save sets to localStorage whenever they change
  useEffect(() => {
    try {
      if (sets.length > 0) {
        localStorage.setItem('workout_sets', JSON.stringify(sets));
      } else {
        // Only clear localStorage if sets are empty and we're not in the middle of loading
        const savedSets = localStorage.getItem('workout_sets');
        if (savedSets) {
          localStorage.removeItem('workout_sets');
        }
      }
    } catch (error) {
      console.error('Error saving sets to localStorage:', error);
    }
  }, [sets]);

  // --- LocalStorage persistence for selected planned workout ---
  // Load selected planned workout from localStorage on mount
  useEffect(() => {
    try {
      const savedPlannedWorkout = localStorage.getItem('selected_planned_workout');
      if (savedPlannedWorkout) {
        setSelectedPlannedWorkout(savedPlannedWorkout);
      }
    } catch (error) {
      console.error('Error loading selected planned workout from localStorage:', error);
      localStorage.removeItem('selected_planned_workout');
    }
  }, []);

  // Save selected planned workout to localStorage whenever it changes
  useEffect(() => {
    try {
      if (selectedPlannedWorkout) {
        localStorage.setItem('selected_planned_workout', selectedPlannedWorkout);
      } else {
        localStorage.removeItem('selected_planned_workout');
      }
    } catch (error) {
      console.error('Error saving selected planned workout to localStorage:', error);
    }
  }, [selectedPlannedWorkout]);

  const handleSaveSets = async () => {
    setSaveConfirmOpen(false);
    if (sets.length === 0) {
      setMessage('Please add at least one set');
      return;
    }
    try {
      setSaving(true);
      
      // Group sets by date
      const setsByDate = {};
      sets.forEach((set, index) => {
        if (!setsByDate[set.date]) {
          setsByDate[set.date] = [];
        }
        setsByDate[set.date].push({
          exercise_id: set.exercise_id,
          weight: set.weight ?? null,
          reps: set.reps ?? null,
          duration_seconds: set.duration_seconds ?? null,
          set_number: setsByDate[set.date].length + 1,
        });
      });
      
      // Save each date as a separate workout
      for (const [date, dateSets] of Object.entries(setsByDate)) {
        await axios.post(`${API_BASE_URL}/api/workouts`, {
          date: date,
          sets: dateSets,
        });
      }
      
      setMessage('Sets saved successfully!');
      haptic(20);
      setSets([]);
      localStorage.removeItem('workout_sets'); // Clear localStorage after saving
    } catch (error) {
      console.error('Error saving sets:', error);
      setMessage('Error saving sets: ' + (error.response?.data?.error || error.message));
    } finally {
      setSaving(false);
    }
  };

  const recentBestSets = useMemo(() => {
    if (!Array.isArray(recentSets) || recentSets.length === 0) {
      return [];
    }

    const toDate = (value) => {
      if (!value) return null;
      if (typeof value === 'string' && value.includes('-')) {
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    };

    const groupedByDate = recentSets.reduce((acc, set) => {
      const key = set.date_formatted || set.date;
      if (!key) return acc;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(set);
      return acc;
    }, {});

    const sortedDates = Object.keys(groupedByDate).sort((a, b) => {
      const dateA = toDate(a);
      const dateB = toDate(b);
      if (!dateA || !dateB) return 0;
      return dateB - dateA;
    });

    return sortedDates.slice(0, 10).map((dateKey) => {
      const setsForDate = groupedByDate[dateKey];
      const bestSet = setsForDate.reduce((best, current) => {
        if (!best) return current;
        return Number(current.weight) > Number(best.weight) ? current : best;
      }, null);

      return {
        date: dateKey,
        weight: bestSet?.weight ?? 0,
        reps: bestSet?.reps ?? 0,
      };
    });
  }, [recentSets]);

  const bestSetPastYear = useMemo(() => {
    if (!Array.isArray(recentSets) || recentSets.length === 0) {
      return null;
    }

    const now = new Date();
    const yearAgo = new Date(now);
    yearAgo.setFullYear(now.getFullYear() - 1);

    const filtered = recentSets.filter((set) => {
      const rawDate = set.date || set.date_formatted;
      const parsed = rawDate ? new Date(rawDate) : null;
      if (!parsed || Number.isNaN(parsed.getTime())) return false;
      return parsed >= yearAgo && parsed <= now;
    });

    if (filtered.length === 0) return null;

    const bestSet = filtered.reduce((best, current) => {
      if (!best) return current;
      return Number(current.weight) > Number(best.weight) ? current : best;
    }, null);

    return {
      label: 'Past year best',
      weight: bestSet?.weight ?? 0,
      reps: bestSet?.reps ?? 0,
    };
  }, [recentSets]);

  // ── Derived view data for the redesigned page ─────────────────────────────
  const hasPlan = (userPlan?.workouts?.length || 0) > 0;
  const exerciseByName = useMemo(() => new Map(exercises.map((ex) => [ex.name, ex])), [exercises]);

  // Planned exercises in order, with what each one needs for its tile.
  const plannedList = useMemo(() => {
    const out = [];
    groupExercises(selectedWorkout?.exercises || []).forEach((group) => {
      group.items.forEach(({ exercise, index }) => {
        out.push({ planned: exercise, index, data: exerciseByName.get(exercise.exercise) || null, superset: group.items.length > 1 });
      });
    });
    return out;
  }, [selectedWorkout, exerciseByName]);

  const currentPlannedIndex = selectedExerciseInfo
    ? plannedList.findIndex((p) => p.planned.exercise === selectedExerciseInfo.name)
    : -1;
  const currentPlanned = currentPlannedIndex >= 0 ? plannedList[currentPlannedIndex].planned : null;
  // An exercise whose planned sets are all done turns grey, on its tile and
  // on the exercise bar.
  const currentPlannedSets = currentPlanned ? (parseInt(currentPlanned.sets, 10) || 0) : 0;
  const currentComplete = currentPlannedSets > 0 && currentExerciseSets.length >= currentPlannedSets;
  const exerciseColour = !selectedExerciseInfo
    ? CY.yellow
    : currentComplete ? CY.muted : bodyPartColour(selectedExerciseInfo.muscle_group);

  const toNum = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };
  const fmtW = (v) => {
    const n = toNum(v);
    return n == null ? '—' : formatWeight(n);
  };

  // Most recent set: today's last one for this exercise, else the final set
  // of the latest logged workout (recent-sets is newest date first).
  const lastSet = useMemo(() => {
    if (currentExerciseSets.length) return currentExerciseSets[currentExerciseSets.length - 1];
    if (!recentSets.length) return null;
    const latest = recentSets[0].date_formatted;
    const sameDay = recentSets.filter((s) => s.date_formatted === latest);
    return sameDay[sameDay.length - 1];
  }, [currentExerciseSets, recentSets]);

  const fillRollers = (w, r) => {
    const wn = toNum(w);
    const rn = parseInt(r, 10);
    if (wn != null && wn > 0) setWeight(formatWeight(wn));
    if (rn > 0) { setReps(String(rn)); setSliderReps(rn); }
    haptic();
  };

  // Choosing a tile: same as tapping a planned row before (target reps and
  // hold carried over), and its target weight is filled once data arrives.
  // ── Swap a planned exercise (long-press a tile) ──────────────────────────
  // Replaces the exercise in this workout of the saved plan, keeping its slot,
  // sets and superset link, so the change is there next time too.
  const [swapIndex, setSwapIndex] = useState(null);
  const longPress = useRef({ timer: null, fired: false, x: 0, y: 0 });

  const cancelLongPress = () => { clearTimeout(longPress.current.timer); longPress.current.timer = null; };
  const tilePressHandlers = (index) => (index == null ? {} : {
    onPointerDown: (e) => {
      cancelLongPress();
      longPress.current.fired = false;
      longPress.current.x = e.clientX;
      longPress.current.y = e.clientY;
      longPress.current.timer = setTimeout(() => {
        longPress.current.fired = true;
        haptic(30);
        setSwapIndex(index);
      }, 500);
    },
    onPointerMove: (e) => {
      if (Math.abs(e.clientX - longPress.current.x) > 10 || Math.abs(e.clientY - longPress.current.y) > 10) cancelLongPress();
    },
    onPointerUp: cancelLongPress,
    onPointerLeave: cancelLongPress,
    onPointerCancel: cancelLongPress,
    // Right-click on desktop; also the long-press menu on some phones.
    onContextMenu: (e) => {
      e.preventDefault();
      if (longPress.current.fired) return;
      cancelLongPress();
      longPress.current.fired = true;
      setSwapIndex(index);
    },
  });
  useEffect(() => () => clearTimeout(longPress.current.timer), []);

  const swapPlannedExercise = async (index, newId) => {
    setSwapIndex(null);
    const workout = selectedWorkout;
    const old = workout?.exercises?.[index];
    const next = exercises.find((ex) => ex.id === newId);
    if (!old || !next || next.name === old.exercise) return;
    if (workout.exercises.some((ex) => ex.exercise === next.name)) {
      setMessage('Already in this workout');
      return;
    }
    const isMob = next.category === 'mobility';
    const replacement = {
      ...old,
      exercise: next.name,
      notes: '',
      targetReps: isMob ? null : (old.targetReps || 8),
      targetSeconds: isMob && (next.tracking_type || 'duration') === 'duration' ? (old.targetSeconds || 30) : null,
    };
    const previousPlan = userPlan;
    const newPlan = {
      ...userPlan,
      workouts: userPlan.workouts.map((w) => (w.id !== workout.id ? w : {
        ...w,
        exercises: w.exercises.map((ex, i) => (i === index ? replacement : ex)),
      })),
    };
    setUserPlan(newPlan);
    // Sets already logged today for the old exercise stay in the session, so
    // keep a tile for it.
    const oldData = exerciseByName.get(old.exercise);
    if (oldData && completedByExercise[old.exercise]) {
      setTemporaryExercises((prev) => (prev.some((t) => t.id === oldData.id) ? prev : [...prev, oldData]));
    }
    if (oldData && oldData.id === selectedExercise) {
      pendingRepsRef.current = replacement.targetReps;
      if (replacement.targetSeconds) setDuration(String(replacement.targetSeconds));
      pendingTargetFor.current = next.id;
      setSelectedExercise(next.id);
    }
    haptic(20);
    try {
      await axios.post(`${API_BASE_URL}/api/plan`, { plan_json: newPlan });
      try { localStorage.setItem('cachedPlan', JSON.stringify(newPlan)); } catch {}
      setMessage('Plan updated');
    } catch (error) {
      console.error('Error saving plan:', error);
      setUserPlan(previousPlan);
      setMessage('Error saving plan');
    }
  };

  const chooseExercise = (data, planned) => {
    setOpenPanel(null);
    if (!data) return;
    const t = planned?.targetReps ? parseInt(planned.targetReps, 10) : null;
    if (planned?.targetSeconds) setDuration(String(planned.targetSeconds));
    if (selectedExercise === data.id) {
      if (t) { setReps(String(t)); setSliderReps(t); }
      if (suggestedWeight > 0 && !isMobility) setWeight(formatWeight(snapToStep(calculateWeightForReps(t || previewReps, estimatedOneRepMax), weightStep)));
    } else {
      pendingRepsRef.current = t;
      pendingTargetFor.current = data.id;
      setSelectedExercise(data.id);
    }
    haptic();
  };

  useEffect(() => {
    if (pendingTargetFor.current == null || pendingTargetFor.current !== selectedExercise) return;
    if (loadingData || recentFor !== selectedExercise) return;
    pendingTargetFor.current = null;
    if (!isMobility && suggestedWeight > 0) {
      setWeight(formatWeight(suggestedWeight));
      setReps(String(previewReps));
    }
  }, [loadingData, recentFor, selectedExercise, suggestedWeight, previewReps, isMobility]);

  const togglePanel = (name) => {
    haptic();
    setOpenPanel((p) => (p === name ? null : name));
  };

  const formatSet = (s) => (s.duration_seconds != null
    ? formatDuration(s.duration_seconds)
    : (s.weight == null && s.reps == null) ? 'DONE' : `${fmtW(s.weight)} × ${s.reps}`);

  const goalTarget = activeGoal ? roundToNearest2_5(activeGoal.expected_one_rm * (1.0278 - 0.0278 * 5)) : null;
  const selW = toNum(weight);
  const selR = parseInt(reps, 10);
  const selectionE1rm = selW > 0 && selR > 0 ? calc1RM(selW, selR) : 0;

  const chipSx = {
    flex: 1, minWidth: 0, height: 42, px: 1, gap: 0.75,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    backgroundColor: CY.raised, border: `1px solid ${CY.border}`,
    fontSize: 13, fontWeight: 600, letterSpacing: '0.04em', color: CY.text, whiteSpace: 'nowrap',
    '&.Mui-disabled': { opacity: 0.5 },
  };
  const chipLabel = { fontSize: 10.5, letterSpacing: '0.14em', color: CY.muted, fontWeight: 600 };

  const stepToggle = (
    <Box role="group" aria-label="Weight increment" sx={{ display: 'flex', border: `1px solid ${CY.border}` }}>
      {WEIGHT_STEPS.map((s) => {
        const on = weightStep === s;
        return (
          <CyButton
            key={s}
            aria-pressed={on}
            aria-label={`${s} kg increments`}
            onClick={() => changeWeightStep(s)}
            sx={{
              minWidth: 32, height: 26, justifyContent: 'center', fontSize: 12, fontWeight: 700, ...numSx,
              color: on ? CY.ink : CY.muted, backgroundColor: on ? CY.yellow : 'transparent',
              // Visible box is small; the hit area is padded out to 44px.
              position: 'relative', '&::after': { content: '""', position: 'absolute', inset: '-9px 0' },
            }}
          >
            {s}
          </CyButton>
        );
      })}
    </Box>
  );

  const wheelPanelSx = { backgroundColor: CY.surface, border: `1px solid ${CY.border}`, minWidth: 0 };
  const wheelHeadSx = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 36, px: 1.25, borderBottom: `1px solid ${CY.divider}` };

  return (
    <Box
      sx={{
        maxWidth: 480, mx: 'auto', pt: 1.5, pb: 2,
        fontFamily: CY.font, color: CY.text, ...numSx,
        '& *': { fontFamily: 'inherit' },
      }}
    >
      {isInitializing ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {[56, 56, 42, 180, 56].map((h, i) => (
            <Box
              key={i}
              sx={{
                height: h, backgroundColor: CY.surface,
                '@media (prefers-reduced-motion: no-preference)': {
                  animation: 'cyPulse 1.4s ease-in-out infinite',
                },
                '@keyframes cyPulse': { '0%,100%': { opacity: 0.5 }, '50%': { opacity: 0.9 } },
              }}
            />
          ))}
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>

          {/* ── 1. Day bar ──────────────────────────────────────────────── */}
          <Box>
            <Bar
              open={openPanel === 'day'}
              controls="day-list"
              onClick={() => togglePanel('day')}
              label={`Day · ${format(new Date(), 'EEE d MMM')}`}
              title={selectedWorkout?.name || 'Free session'}
              right={
                plannedWorkoutStats.total > 0
                  ? <Count done={plannedWorkoutStats.completed} total={plannedWorkoutStats.total} />
                  : <Count done={sets.length} />
              }
            />
            <RollOut open={openPanel === 'day'} id="day-list">
              <Box role="list" sx={{ backgroundColor: CY.surface, borderTop: `1px solid ${CY.divider}` }}>
                {hasPlan ? userPlan.workouts.map((w) => {
                  const active = w.id === selectedPlannedWorkout;
                  return (
                    <CyButton
                      key={w.id}
                      role="listitem"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => { setSelectedPlannedWorkout(w.id); setOpenPanel(null); haptic(); }}
                      sx={{
                        width: '100%', minHeight: 56, px: 1.5, gap: 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        borderBottom: `1px solid ${CY.divider}`,
                        borderLeft: `3px solid ${active ? CY.yellow : 'transparent'}`,
                        backgroundColor: active ? CY.tintBg : 'transparent',
                        outline: active ? `1px solid ${CY.tintBorder}` : 'none', outlineOffset: -1,
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Box sx={{ fontSize: 16, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: CY.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {w.name}
                        </Box>
                        <Box sx={{ fontSize: 12, color: CY.muted, mt: '2px' }}>
                          {w.exercises.length} exercise{w.exercises.length === 1 ? '' : 's'}
                        </Box>
                      </Box>
                      {active && (
                        <Box sx={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.18em', color: CY.yellow, border: `1px solid ${CY.tintBorder}`, px: 0.75, py: '2px' }}>
                          ACTIVE
                        </Box>
                      )}
                    </CyButton>
                  );
                }) : (
                  <CyButton
                    onClick={() => navigate('/plan')}
                    sx={{ width: '100%', minHeight: 56, px: 1.5, display: 'flex', justifyContent: 'space-between', color: CY.muted, fontSize: 13, letterSpacing: '0.08em' }}
                  >
                    NO SAVED WORKOUTS
                    <Box component="span" sx={{ color: CY.yellow, fontWeight: 700 }}>BUILD A PLAN →</Box>
                  </CyButton>
                )}
              </Box>
            </RollOut>
          </Box>

          {/* ── 2. Progress strip ───────────────────────────────────────── */}
          {plannedWorkoutStats.total > 0 && (
            <Box
              role="progressbar"
              aria-label="Planned sets done"
              aria-valuenow={plannedWorkoutStats.completed}
              aria-valuemin={0}
              aria-valuemax={plannedWorkoutStats.total}
              sx={{ display: 'flex', gap: '3px' }}
            >
              {Array.from({ length: plannedWorkoutStats.total }).map((_, i) => (
                <Box key={i} sx={{ flex: 1, height: 4, backgroundColor: i < plannedWorkoutStats.completed ? CY.yellow : CY.border }} />
              ))}
            </Box>
          )}

          {/* ── 3. Exercise bar + tile grid ─────────────────────────────── */}
          <Box>
            <Bar
              ref={setExerciseBarEl}
              colour={exerciseColour}
              open={openPanel === 'exercise'}
              controls="exercise-grid"
              onClick={() => togglePanel('exercise')}
              label={selectedExerciseInfo
                ? [
                    selectedExerciseInfo.muscle_group,
                    currentPlanned ? `${currentPlannedIndex + 1}/${plannedList.length}` : 'Extra',
                    currentPlanned ? describeTarget(currentPlanned, selectedExerciseInfo) : null,
                  ].filter(Boolean).join(' · ')
                : 'Exercise'}
              title={selectedExerciseInfo?.name || 'Select exercise'}
              right={selectedExerciseInfo ? (
                <Count
                  colour={exerciseColour}
                  done={currentExerciseSets.length}
                  total={currentPlanned ? (parseInt(currentPlanned.sets, 10) || 0) : null}
                />
              ) : null}
            />
            <RollOut open={openPanel === 'exercise'} id="exercise-grid">
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, pt: 1 }}>
                {[
                  ...plannedList.map((p) => ({ key: `p-${p.index}`, index: p.index, data: p.data, planned: p.planned, superset: p.superset, name: p.planned.exercise })),
                  ...temporaryExercises
                    .filter((ex) => !plannedList.some((p) => p.planned.exercise === ex.name))
                    .map((ex) => ({ key: `t-${ex.id}`, index: null, data: ex, planned: null, superset: false, name: ex.name })),
                ].map((tile) => {
                  const target = tile.planned ? (parseInt(tile.planned.sets, 10) || 0) : 0;
                  const done = completedByExercise[tile.name] || 0;
                  const complete = target > 0 && done >= target;
                  const colour = complete ? CY.raised : bodyPartColour(tile.data?.muscle_group);
                  const ink = complete ? CY.muted : CY.ink;
                  const current = tile.data && tile.data.id === selectedExercise;
                  return (
                    <CyButton
                      key={tile.key}
                      disabled={!tile.data}
                      aria-current={current ? 'true' : undefined}
                      aria-label={`${tile.name}, ${done}${target ? ` of ${target}` : ''} sets`}
                      aria-description={tile.index != null ? 'Long press to swap for another exercise' : undefined}
                      {...tilePressHandlers(tile.index)}
                      onClick={() => {
                        if (longPress.current.fired) { longPress.current.fired = false; return; }
                        chooseExercise(tile.data, tile.planned);
                      }}
                      onKeyDown={(e) => {
                        // Keyboard equivalent of the long press.
                        if (tile.index != null && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) {
                          e.preventDefault();
                          setSwapIndex(tile.index);
                        }
                      }}
                      sx={{
                        WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none',
                        position: 'relative', height: 88, p: 1, pb: 1.25,
                        display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'space-between',
                        backgroundColor: colour, color: ink,
                        clipPath: clipTopRight(14),
                        boxShadow: current ? `inset 0 0 0 3px ${CY.text}` : 'none',
                        '&::after': current ? {
                          content: '""', position: 'absolute', top: 0, right: 0, width: 14, height: 14,
                          background: `linear-gradient(to bottom left, transparent 50%, ${CY.text} 50%, ${CY.text} 72%, transparent 72%)`,
                        } : {},
                        '&.Mui-disabled': { opacity: 0.45 },
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 0.5, pr: 1.25, fontSize: 10.5, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                        <Box sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {tile.data?.muscle_group || '—'}{tile.superset ? ' · SS' : ''}{!tile.planned ? ' · EXTRA' : ''}
                        </Box>
                        <Box sx={{ flexShrink: 0 }}>{target ? `${done}/${target}` : done}</Box>
                      </Box>
                      <Box sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.15, textTransform: 'uppercase', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {tile.name}
                      </Box>
                      <Box sx={{ position: 'absolute', left: 8, right: 8, bottom: 6, height: 3, backgroundColor: complete ? CY.border : 'rgba(10,10,10,0.22)' }}>
                        <Box sx={{ height: '100%', width: `${target ? Math.min(100, (done / target) * 100) : (done ? 100 : 0)}%`, backgroundColor: ink }} />
                      </Box>
                    </CyButton>
                  );
                })}
                <CyButton
                  onClick={() => { setOpenPanel(null); setPickerOpen(true); }}
                  aria-haspopup="listbox"
                  sx={{
                    height: 88, justifyContent: 'center', gap: 0.75,
                    border: `1px dashed ${CY.muted}`, color: CY.text,
                    fontSize: 15, fontWeight: 700, letterSpacing: '0.14em',
                  }}
                >
                  <Box component="span" sx={{ color: CY.yellow, fontSize: 20, lineHeight: 1 }}>+</Box> OTHER
                </CyButton>
              </Box>
            </RollOut>
            <ScrollablePicker
              hideButton
              open={pickerOpen || swapIndex != null}
              onOpenChange={(o) => { if (!o) { setPickerOpen(false); setSwapIndex(null); } else setPickerOpen(true); }}
              header={swapIndex != null && selectedWorkout?.exercises?.[swapIndex] ? (
                <Box sx={{ px: 1.5, py: 1, borderBottom: `1px solid ${CY.border}`, fontFamily: CY.font }}>
                  <Box sx={labelSx}>Swap in {selectedWorkout.name}</Box>
                  <Box sx={{ mt: '2px', fontSize: 15, fontWeight: 700, textTransform: 'uppercase', color: CY.text }}>
                    {selectedWorkout.exercises[swapIndex].exercise} <Box component="span" sx={{ color: CY.yellow }}>→</Box> …
                  </Box>
                </Box>
              ) : null}
              anchorEl={exerciseBarEl}
              paperSx={{ borderRadius: 0, backgroundColor: CY.surface, borderColor: CY.border, fontFamily: CY.font }}
              items={
                groupedExercises.length > 0
                  ? [
                      ...(recentExercises.length > 0 ? [{ label: 'Recent', items: recentExercises }] : []),
                      ...groupedExercises,
                    ]
                  : [{ label: 'Loading...', items: [] }]
              }
              // While swapping, highlight the exercise being swapped out.
              value={swapIndex != null
                ? (exerciseByName.get(selectedWorkout?.exercises?.[swapIndex]?.exercise)?.id ?? '')
                : selectedExercise}
              onChange={(id) => {
                if (swapIndex != null) { swapPlannedExercise(swapIndex, id); return; }
                pendingTargetFor.current = id;
                setSelectedExercise(id);
              }}
              label="Select an exercise"
              getItemLabel={(item) => item.name}
              getItemValue={(item) => item.id}
              grouped
              getGroupLabel={(group) => group.label}
              searchEnabled
              searchPlaceholder="Search exercises..."
              inputBackground={CY.raised}
              autoFocusSearch={!isMobile}
            />
          </Box>

          {(selectedExerciseInfo?.notes || currentPlanned?.notes) && (
            <Box sx={{ fontSize: 12, color: CY.muted, lineHeight: 1.45, px: 0.25 }}>
              {[currentPlanned?.notes, selectedExerciseInfo?.notes].filter(Boolean).join(' · ')}
            </Box>
          )}

          {!selectedExercise ? (
            <Surface sx={{ height: 120, display: 'grid', placeItems: 'center', ...labelSx }}>
              Choose an exercise to start logging
            </Surface>
          ) : (
            <>
              {/* ── 4. Quick-fill chips ──────────────────────────────────── */}
              {!isMobility ? (
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <CyButton disabled={!lastSet} onClick={() => fillRollers(lastSet.weight, lastSet.reps)} sx={chipSx} aria-label={lastSet ? `Fill last set ${fmtW(lastSet.weight)} by ${lastSet.reps}` : 'No last set'}>
                    <Box component="span" sx={chipLabel}>LAST</Box>
                    {lastSet ? `${fmtW(lastSet.weight)}×${lastSet.reps}` : '—'}
                  </CyButton>
                  <CyButton
                    disabled={!(suggestedWeight > 0)}
                    onClick={() => fillRollers(suggestedWeight, previewReps)}
                    aria-label={suggestedWeight > 0 ? `Fill target ${formatWeight(suggestedWeight)} by ${previewReps}` : 'No target yet'}
                    sx={{ ...chipSx, backgroundColor: CY.tintBg, borderColor: CY.tintBorder, color: CY.yellow }}
                  >
                    <Box component="span" sx={chipLabel}>TARGET</Box>
                    {suggestedWeight > 0 ? `${formatWeight(suggestedWeight)}×${previewReps}` : '—'}
                  </CyButton>
                  <CyButton
                    disabled={!bestSetPastYear}
                    onClick={() => fillRollers(bestSetPastYear.weight, bestSetPastYear.reps)}
                    aria-label={bestSetPastYear ? `Fill past-year best ${fmtW(bestSetPastYear.weight)} by ${bestSetPastYear.reps}` : 'No best yet'}
                    sx={{ ...chipSx, color: CY.cyan }}
                  >
                    <Box component="span" sx={chipLabel}>PB</Box>
                    {bestSetPastYear ? `${fmtW(bestSetPastYear.weight)}×${bestSetPastYear.reps}` : '—'}
                  </CyButton>
                </Box>
              ) : trackingType === 'duration' ? (
                <Box sx={{ display: 'flex', gap: 1 }}>
                  {[15, 30, 45, 60].map((sec) => {
                    const on = String(sec) === String(duration);
                    return (
                      <CyButton
                        key={sec}
                        aria-pressed={on}
                        onClick={() => { setDuration(String(sec)); haptic(); }}
                        sx={{ ...chipSx, ...(on ? { backgroundColor: CY.tintBg, borderColor: CY.tintBorder, color: CY.yellow } : {}) }}
                      >
                        {sec}s
                      </CyButton>
                    );
                  })}
                </Box>
              ) : null}

              {/* ── 5. Rollers ───────────────────────────────────────────── */}
              {!isMobility ? (
                <Box>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 1 }}>
                    <Box sx={wheelPanelSx}>
                      <Box sx={wheelHeadSx}>
                        <Box sx={{ ...labelSx, whiteSpace: 'nowrap', letterSpacing: { xs: '0.12em', sm: '0.18em' } }}>Weight · kg</Box>
                        {stepToggle}
                      </Box>
                      <Wheel
                        label="Weight in kg"
                        value={weight}
                        onChange={(v) => setWeight(formatWeight(v))}
                        onType={(t) => { if (isNumeric(t)) setWeight(t); }}
                        parkAt={suggestedWeight}
                        min={0}
                        max={WEIGHT_MAX}
                        step={weightStep}
                        format={formatWeight}
                      />
                    </Box>
                    <Box sx={wheelPanelSx}>
                      <Box sx={wheelHeadSx}>
                        <Box sx={labelSx}>Reps</Box>
                      </Box>
                      <Wheel
                        label="Reps"
                        value={reps}
                        onChange={(v) => { setReps(String(v)); setSliderReps(v); }}
                        onType={(t) => { const n = parseInt(t, 10); if (n > 0 && /^\d+$/.test(t)) { setReps(String(n)); setSliderReps(n); } }}
                        parkAt={previewReps}
                        min={REPS_MIN}
                        max={REPS_MAX}
                        step={1}
                        inputMode="numeric"
                      />
                    </Box>
                  </Box>
                  <Box aria-live="polite" sx={{ mt: 0.75, px: 0.25, fontSize: 12, color: CY.muted, letterSpacing: '0.04em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {weightEquivalent ? (
                      <>
                        ≈ <Box component="span" sx={{ color: CY.text, fontWeight: 700 }}>{weightEquivalent.label} {weightEquivalent.unit.toUpperCase()}</Box>
                        {weightEquivalent.sub ? ` · ${weightEquivalent.sub.toUpperCase()}` : ''} · {weightEquivalent.hint.toUpperCase()}
                      </>
                    ) : estimatedOneRepMax <= 0 ? 'LOG A FEW SETS TO UNLOCK TARGETS FOR THIS LIFT' : 'SCROLL OR TAP THE CENTRE ROW TO TYPE'}
                  </Box>
                </Box>
              ) : trackingType === 'duration' ? (
                <Box sx={wheelPanelSx}>
                  <Box sx={wheelHeadSx}><Box sx={labelSx}>Hold · sec</Box></Box>
                  <Wheel
                    label="Hold in seconds"
                    value={duration}
                    onChange={(v) => setDuration(String(v))}
                    onType={(t) => { if (/^\d+$/.test(t) && parseInt(t, 10) > 0) setDuration(t); }}
                    parkAt={30}
                    min={5}
                    max={600}
                    step={5}
                    inputMode="numeric"
                  />
                </Box>
              ) : (
                <Surface sx={{ height: 72, display: 'grid', placeItems: 'center', ...labelSx }}>
                  Log this as completed for today
                </Surface>
              )}

              {/* ── 6. Log set ───────────────────────────────────────────── */}
              <CyButton
                onClick={handleAddSet}
                sx={{
                  width: '100%', height: 56, justifyContent: 'center',
                  backgroundColor: CY.yellow, color: CY.ink,
                  fontSize: 20, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase',
                  clipPath: clipTopRightBottomLeft(18),
                  '&:active': { backgroundColor: '#E3D509' },
                }}
              >
                {isMobility
                  ? (trackingType === 'duration' ? `Log hold ${currentExerciseSets.length + 1}` : 'Log done')
                  : `Log set ${currentExerciseSets.length + 1}`}
              </CyButton>

              {/* ── 7. Today ─────────────────────────────────────────────── */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 44 }}>
                <Box sx={{ ...labelSx, flexShrink: 0 }}>Today</Box>
                <Box
                  sx={{
                    flex: 1, minWidth: 0, display: 'flex', gap: 0.75, overflowX: 'auto',
                    '&::-webkit-scrollbar': { display: 'none' }, scrollbarWidth: 'none',
                  }}
                >
                  {currentExerciseSets.length === 0 ? (
                    <Box sx={{ fontSize: 12, color: CY.muted }}>No sets yet</Box>
                  ) : currentExerciseSets.map((s, i) => (
                    <Box
                      key={s.id}
                      sx={{
                        flexShrink: 0, height: 32, px: 1, display: 'flex', alignItems: 'center', gap: 0.75,
                        backgroundColor: CY.tintBg, border: `1px solid ${CY.tintBorder}`,
                        fontSize: 13, fontWeight: 600, color: CY.text, whiteSpace: 'nowrap',
                      }}
                    >
                      <Box component="span" sx={{ color: CY.yellow, fontWeight: 700 }}>{i + 1}</Box>
                      {formatSet(s)}
                    </Box>
                  ))}
                </Box>
                <CyButton
                  disabled={currentExerciseSets.length === 0}
                  onClick={() => { handleRemoveSet(currentExerciseSets[currentExerciseSets.length - 1].id); haptic(); }}
                  aria-label="Undo last set"
                  sx={{
                    flexShrink: 0, height: 44, px: 1, fontSize: 12, fontWeight: 700, letterSpacing: '0.16em',
                    color: CY.yellow, '&.Mui-disabled': { color: CY.muted, opacity: 0.6 },
                  }}
                >
                  UNDO
                </CyButton>
              </Box>

              {/* ── 8. History ───────────────────────────────────────────── */}
              {!isMobility && (
                <Box>
                  <CyButton
                    aria-expanded={historyOpen}
                    aria-controls="history-grid"
                    onClick={() => { setHistoryOpen((o) => !o); haptic(); }}
                    sx={{
                      width: '100%', height: 44, px: 1.5, display: 'flex', justifyContent: 'space-between',
                      backgroundColor: CY.surface, border: `1px solid ${CY.border}`,
                    }}
                  >
                    <Box sx={labelSx}>History · last 10 workouts</Box>
                    <Chevron open={historyOpen} colour={CY.muted} size={16} />
                  </CyButton>
                  <RollOut open={historyOpen} id="history-grid">
                    <Box sx={{ backgroundColor: CY.surface, border: `1px solid ${CY.border}`, borderTop: 'none' }}>
                      {loadingData ? (
                        <Box sx={{ ...labelSx, p: 1.5 }}>Loading…</Box>
                      ) : recentBestSets.length === 0 ? (
                        <Box sx={{ ...labelSx, p: 1.5 }}>No history yet</Box>
                      ) : (
                        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                          {recentBestSets.map((set, i) => (
                            <CyButton
                              key={`${set.date}-${i}`}
                              onClick={() => fillRollers(set.weight, set.reps)}
                              aria-label={`${set.date}: fill ${fmtW(set.weight)} by ${set.reps}`}
                              sx={{
                                minHeight: 44, px: 1.5, display: 'flex', justifyContent: 'space-between', gap: 1,
                                borderBottom: `1px solid ${CY.divider}`,
                                borderRight: i % 2 === 0 ? `1px solid ${CY.divider}` : 'none',
                              }}
                            >
                              <Box sx={{ fontSize: 12, color: CY.muted, textTransform: 'uppercase' }}>{set.date}</Box>
                              <Box sx={{ fontSize: 14, fontWeight: 600 }}>{fmtW(set.weight)} × {set.reps}</Box>
                            </CyButton>
                          ))}
                        </Box>
                      )}
                      {bestSetPastYear && (
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 44, px: 1.5 }}>
                          <Box sx={labelSx}>Past year best</Box>
                          <Box sx={{ fontSize: 15, fontWeight: 700, color: CY.yellow }}>
                            {fmtW(bestSetPastYear.weight)} × {bestSetPastYear.reps}
                          </Box>
                        </Box>
                      )}
                    </Box>
                  </RollOut>
                </Box>
              )}

              {/* ── 9. Strength curve ────────────────────────────────────── */}
              {!isMobility && (recentSets.length > 0 || currentExerciseSets.length > 0) && (
                <Surface sx={{ p: 1.5 }}>
                  <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', mb: 0.5 }}>
                    <Box sx={labelSx}>Strength curve</Box>
                    <Box sx={{ fontSize: 13, fontWeight: 600, color: CY.muted, letterSpacing: '0.06em' }}>
                      e1RM <Box component="span" sx={{ color: CY.yellow, fontWeight: 700 }}>{selectionE1rm > 0 ? selectionE1rm.toFixed(1) : '—'}</Box>
                    </Box>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1.5, mb: 1, fontSize: 11, color: CY.muted, letterSpacing: '0.08em' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Box sx={{ width: 12, height: 2, backgroundColor: CY.cyan }} />MEDIAN</Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Box sx={{ width: 10, height: 8, backgroundColor: 'rgba(0,240,255,0.25)' }} />RANGE</Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: CY.yellow }} />SELECTED</Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Box sx={{ width: 7, height: 7, borderRadius: '50%', border: `1.5px solid ${CY.text}` }} />TODAY</Box>
                  </Box>
                  <StrengthCurve
                    historicalSets={recentSets}
                    currentSets={currentExerciseSets}
                    selection={selW > 0 && selR > 0 ? { w: selW, r: selR } : null}
                  />
                </Surface>
              )}

              {/* ── 10. Goal + rest timer ────────────────────────────────── */}
              {activeGoal && (
                <GoalRow
                  goal={activeGoal}
                  daysLeft={daysToGoal}
                  target={goalTarget}
                  onUseTarget={() => fillRollers(goalTarget, 5)}
                />
              )}
            </>
          )}

          {(rest || (selectedExercise && !isMobility)) && (
            <RestTimer
              rest={rest}
              seconds={restSeconds}
              onSeconds={(v) => { setRestSeconds(v); haptic(); }}
              onAdjust={adjustRest}
              onSkip={() => setRest(null)}
            />
          )}

          <Dialog
            open={saveConfirmOpen}
            onClose={() => setSaveConfirmOpen(false)}
            PaperProps={dialogPaperProps}
          >
            <DialogTitle sx={{ fontSize: 15, fontWeight: 700 }}>Save workout?</DialogTitle>
            <DialogContent>
              <Typography sx={{ fontSize: 13, color: 'rgba(255,255,255,0.6)' }}>
                This will log {sets.length} set{sets.length !== 1 ? 's' : ''} to your history.
              </Typography>
            </DialogContent>
            <DialogActions sx={{ px: 2.5, pb: 2 }}>
              <Button onClick={() => setSaveConfirmOpen(false)} sx={{ fontSize: 13, textTransform: 'none', color: 'text.secondary' }}>
                Cancel
              </Button>
              <Button
                onClick={handleSaveSets}
                disabled={saving}
                sx={{
                  fontSize: 13, fontWeight: 700, textTransform: 'none', px: 2, borderRadius: 2,
                  color: '#0A0A0A', backgroundColor: 'primary.main', '&:hover': { backgroundColor: '#E3D509' },
                }}
              >
                Yes, save
              </Button>
            </DialogActions>
          </Dialog>
        </Box>
      )}
    </Box>
  );
};

export default WorkoutEntry; 