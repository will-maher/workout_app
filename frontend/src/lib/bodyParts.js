// Body-part colours for the Add page's exercise tiles and exercise bar.
// One place for the whole mapping: the app stores specific muscle groups
// (e.g. "Anterior deltoid", "Quad"), which are folded into these families.

export const BODY_PART_COLOURS = {
  Chest: '#00F0FF',
  Shoulders: '#FCEE0A',
  Triceps: '#FF2A6D',
  Back: '#FF9F1C',
  Legs: '#B14DFF',
  Abs: '#3DFF8C',
  Biceps: '#4D7CFF',
  Other: '#FF6BF0',
};

// Stored muscle group (lower-cased) -> family above.
const FAMILY = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  shoulder: 'Shoulders',
  'anterior deltoid': 'Shoulders',
  'lateral deltoid': 'Shoulders',
  'posterior deltoid': 'Shoulders',
  deltoid: 'Shoulders',
  triceps: 'Triceps',
  tricep: 'Triceps',
  back: 'Back',
  trapezius: 'Back',
  lats: 'Back',
  legs: 'Legs',
  quad: 'Legs',
  quads: 'Legs',
  hamstring: 'Legs',
  hamstrings: 'Legs',
  glutes: 'Legs',
  calf: 'Legs',
  calves: 'Legs',
  abs: 'Abs',
  core: 'Abs',
  bicep: 'Biceps',
  biceps: 'Biceps',
};

export const bodyPartFamily = (muscleGroup) =>
  FAMILY[String(muscleGroup || '').trim().toLowerCase()] || 'Other';

export const bodyPartColour = (muscleGroup) => BODY_PART_COLOURS[bodyPartFamily(muscleGroup)];
