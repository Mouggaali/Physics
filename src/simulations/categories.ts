import {
  Atom,
  Building2,
  Droplets,
  Flame,
  Magnet,
  Orbit,
  ScanLine,
  Waves,
  type LucideIcon,
} from 'lucide-react';

export type CategoryId =
  | 'classical-mechanics'
  | 'structural-dynamics'
  | 'vibrations-waves'
  | 'fluid-mechanics'
  | 'electromagnetism'
  | 'thermodynamics'
  | 'optics'
  | 'astrophysics';

export interface Category {
  id: CategoryId;
  title: string;
  short: string;
  description: string;
  icon: LucideIcon;
  /** accent colour used for badges and icons */
  color: string;
}

export const CATEGORIES: Category[] = [
  {
    id: 'classical-mechanics',
    title: 'Classical Mechanics',
    short: 'Mechanics',
    description: 'Motion of particles and rigid bodies under forces — Newton’s laws, energy and momentum.',
    icon: Atom,
    color: '#3ee0cf',
  },
  {
    id: 'structural-dynamics',
    title: 'Structural Dynamics',
    short: 'Structures',
    description: 'Vibration of structures: oscillators, modal analysis, damping and resonance.',
    icon: Building2,
    color: '#f5b84b',
  },
  {
    id: 'vibrations-waves',
    title: 'Vibrations and Waves',
    short: 'Waves',
    description: 'Propagation, superposition and interference of mechanical waves.',
    icon: Waves,
    color: '#a993ff',
  },
  {
    id: 'fluid-mechanics',
    title: 'Fluid Mechanics',
    short: 'Fluids',
    description: 'Flow, pressure and buoyancy in liquids and gases.',
    icon: Droplets,
    color: '#5aa9ff',
  },
  {
    id: 'electromagnetism',
    title: 'Electromagnetism',
    short: 'E&M',
    description: 'Electric and magnetic fields, charges and circuits.',
    icon: Magnet,
    color: '#ff7a93',
  },
  {
    id: 'thermodynamics',
    title: 'Thermodynamics',
    short: 'Thermo',
    description: 'Heat, temperature, entropy and the statistical behaviour of gases.',
    icon: Flame,
    color: '#ff9f5a',
  },
  {
    id: 'optics',
    title: 'Optics',
    short: 'Optics',
    description: 'Reflection, refraction, lenses and wave optics.',
    icon: ScanLine,
    color: '#a3e36b',
  },
  {
    id: 'astrophysics',
    title: 'Astrophysics',
    short: 'Astro',
    description: 'Gravitation, orbits and the dynamics of celestial bodies.',
    icon: Orbit,
    color: '#c7a4ff',
  },
];

export const categoryById = (id: string) => CATEGORIES.find((c) => c.id === id);
