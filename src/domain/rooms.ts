import type { HomeId } from './plans.ts';

/** The two rooms the scroll walk visits in each home. Names match the rooms in plans.ts. */
export const ROOMS: Record<HomeId, [string, string]> = {
  river: ['Living, kitchen', 'Main bedroom'],
  park: ['Living, dining, kitchen', 'Bedroom'],
  town: ['Living, dining, kitchen', 'Main bedroom'],
  back: ['Living room', 'Kitchen, dining'],
  studio: ['Studio', 'Bathroom'],
  couple: ['Living, kitchen', 'Bedroom'],
  top: ['Living, dining, kitchen', 'Loggia'],
};
