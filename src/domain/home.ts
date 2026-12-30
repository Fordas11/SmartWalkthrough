/*
 * Which home is where in the building: a sixteen storey pinwheel tower with four wings.
 * The tower page and the walkthrough both pick homes through this module.
 */
import type { HomeId } from './plans.ts';

export const LOW = 2, FAMILY = 7, TOP = 13, LAST = 15;
/** Floor to floor height in metres. */
export const STOREY = 3;

export const WINGS = { river: 'River wing', park: 'Park wing', town: 'Town wing', back: 'Courtyard wing' } as const;
export type Wing = keyof typeof WINGS;
export interface Home { floor: number; wing: Wing; home: HomeId }

export const homesOn = (floor: number, wing: Wing): HomeId[] => (floor >= TOP ? ['top'] : floor >= FAMILY ? [wing] : ['studio', 'couple']);
export const DEFAULT_HOME: Home = { floor: 9, wing: 'park', home: 'park' };

/** A home that exists, whatever was asked for. */
export function toHome(floor: unknown, wing: unknown, home: unknown): Home {
  const f = Math.round(Number(floor));
  const okFloor = f >= LOW && f <= LAST ? f : DEFAULT_HOME.floor;
  const okWing = typeof wing === 'string' && Object.hasOwn(WINGS, wing) ? (wing as Wing) : DEFAULT_HOME.wing;
  const homes = homesOn(okFloor, okWing);
  return { floor: okFloor, wing: okWing, home: homes.find((h) => h === home) ?? homes[0]! };
}

export const homeQuery = ({ floor, wing, home }: Home) => `?floor=${floor}&wing=${wing}&home=${home}`;
export function homeFromQuery(query: string): Home {
  const p = new URLSearchParams(query);
  return toHome(p.get('floor') ?? NaN, p.get('wing'), p.get('home'));
}
