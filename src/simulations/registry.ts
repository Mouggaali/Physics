import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { CategoryId } from './categories';

export type SimStatus = 'available' | 'planned';
export type Level = 'Introductory' | 'Intermediate' | 'Advanced';

export interface SimulationMeta {
  id: string;
  title: string;
  category: CategoryId;
  summary: string;
  status: SimStatus;
  level: Level;
  tags: string[];
  featured?: boolean;
  /** roadmap phase for planned simulations */
  phase?: number;
  component?: LazyExoticComponent<ComponentType>;
}

/**
 * Central registry. Adding a simulation = add an entry here (and its folder).
 * Planned entries are shown in the library as "coming soon".
 */
export const SIMULATIONS: SimulationMeta[] = [
  // ── Classical mechanics ────────────────────────────────────────────
  {
    id: 'projectile-motion',
    title: 'Projectile Motion',
    category: 'classical-mechanics',
    summary: 'Ballistic trajectories in vacuum and with quadratic air drag. Range, apex and flight time.',
    status: 'available',
    level: 'Introductory',
    tags: ['kinematics', 'drag', 'RK4', 'vectors'],
    featured: true,
    component: lazy(() => import('./projectile/ProjectileSim')),
  },
  {
    id: 'simple-pendulum',
    title: 'Simple Pendulum',
    category: 'classical-mechanics',
    summary: 'Full non-linear pendulum with damping, phase portrait and energy exchange.',
    status: 'available',
    level: 'Introductory',
    tags: ['oscillation', 'energy', 'non-linear', 'phase space'],
    featured: true,
    component: lazy(() => import('./pendulum/PendulumSim')),
  },
  {
    id: 'collisions',
    title: 'Collision Simulator',
    category: 'classical-mechanics',
    summary: 'Elastic and inelastic collisions between multiple bodies; momentum and energy balance.',
    status: 'available',
    level: 'Introductory',
    tags: ['momentum', 'restitution'],
    component: lazy(() => import('./collisions/CollisionSim')),
  },
  // ── Structural dynamics ────────────────────────────────────────────
  {
    id: 'sdof-system',
    title: 'SDOF System',
    category: 'structural-dynamics',
    summary: 'Damped mass–spring oscillator m·ẍ + c·ẋ + k·x = F(t) under free, harmonic, impulse and step loading.',
    status: 'available',
    level: 'Intermediate',
    tags: ['vibration', 'damping', 'loading', 'energy'],
    featured: true,
    component: lazy(() => import('./sdof/SDOFSim')),
  },
  {
    id: 'resonance-explorer',
    title: 'Resonance Explorer',
    category: 'structural-dynamics',
    summary: 'Frequency response, dynamic amplification and phase lag of a harmonically driven oscillator.',
    status: 'available',
    level: 'Intermediate',
    tags: ['resonance', 'frequency response', 'DAF', 'phase'],
    featured: true,
    component: lazy(() => import('./resonance/ResonanceSim')),
  },
  {
    id: 'mdof-system',
    title: 'MDOF System',
    category: 'structural-dynamics',
    summary: 'Chain of masses and springs: eigenfrequencies, mode shapes and modal superposition.',
    status: 'available',
    level: 'Advanced',
    tags: ['modal analysis', 'eigenvalues'],
    component: lazy(() => import('./mdof/MDOFSim')),
    featured: true,
  },
  {
    id: 'euler-bernoulli-beam',
    title: 'Euler–Bernoulli Beam',
    category: 'structural-dynamics',
    summary: 'Bending vibration of simply supported and clamped beams; mode shapes and dynamic response.',
    status: 'available',
    level: 'Advanced',
    tags: ['continuum', 'beam theory'],
    component: lazy(() => import('./beam/BeamSim')),
  },
  // ── Vibrations & waves ─────────────────────────────────────────────
  {
    id: 'wave-propagation',
    title: 'Wave Propagation',
    category: 'vibrations-waves',
    summary: 'Transverse and longitudinal travelling waves; dispersion relation v = fλ.',
    status: 'available',
    level: 'Introductory',
    tags: ['travelling waves'],
    component: lazy(() => import('./waves/WavePropagationSim')),
  },
  {
    id: 'wave-interference',
    title: 'Wave Interference',
    category: 'vibrations-waves',
    summary: 'Superposition of two or more waves; constructive and destructive interference.',
    status: 'available',
    level: 'Introductory',
    tags: ['superposition'],
    component: lazy(() => import('./waves/WaveInterferenceSim')),
    featured: true,
  },
  {
    id: 'standing-waves',
    title: 'Standing Waves',
    category: 'vibrations-waves',
    summary: 'Modes of a string: nodes, antinodes and harmonic frequencies fₙ = n·v / 2L.',
    status: 'available',
    level: 'Introductory',
    tags: ['modes', 'harmonics'],
    component: lazy(() => import('./waves/StandingWavesSim')),
  },
  // ── Future disciplines ─────────────────────────────────────────────
  {
    id: 'bernoulli-flow',
    title: 'Bernoulli Flow',
    category: 'fluid-mechanics',
    summary: 'Pressure–velocity trade-off along a streamline through a venturi tube.',
    status: 'available',
    level: 'Introductory',
    tags: ['pressure', 'continuity'],
    component: lazy(() => import('./fluids/VenturiSim')),
  },
  {
    id: 'rlc-circuit',
    title: 'RC, RL & RLC Circuits',
    category: 'electromagnetism',
    summary: 'Charging, discharging and AC response of series circuits: time constants, ringing, impedance and series resonance.',
    status: 'available',
    level: 'Intermediate',
    tags: ['circuits', 'impedance', 'resonance', 'time constant'],
    component: lazy(() => import('./circuits/CircuitSim')),
  },
  {
    id: 'charged-particle',
    title: 'Charged Particle in Fields',
    category: 'electromagnetism',
    summary: 'Lorentz force motion in uniform electric and magnetic fields.',
    status: 'available',
    level: 'Intermediate',
    tags: ['Lorentz force', 'cyclotron'],
    component: lazy(() => import('./fields/FieldSim')),
    featured: true,
  },
  {
    id: 'ideal-gas',
    title: 'Ideal Gas',
    category: 'thermodynamics',
    summary: 'Kinetic theory: particles in a box, pressure and the Maxwell–Boltzmann distribution.',
    status: 'available',
    level: 'Intermediate',
    tags: ['kinetic theory'],
    component: lazy(() => import('./gas/GasSim')),
    featured: true,
  },
  {
    id: 'heat-conduction',
    title: 'Heat Conduction',
    category: 'thermodynamics',
    summary: 'Transient heat flow in a rod: Fourier’s law, diffusion times, convective ends and the stability of finite-difference schemes.',
    status: 'available',
    level: 'Intermediate',
    tags: ['diffusion', 'Fourier', 'finite differences', 'stability'],
    component: lazy(() => import('./heat/HeatSim')),
  },
  {
    id: 'refraction',
    title: 'Refraction & Lenses',
    category: 'optics',
    summary: 'Snell’s law, total internal reflection and thin-lens imaging.',
    status: 'available',
    level: 'Introductory',
    tags: ['Snell', 'ray optics'],
    component: lazy(() => import('./optics/OpticsSim')),
  },
  {
    id: 'diffraction',
    title: 'Diffraction & Gratings',
    category: 'optics',
    summary: 'Single and double slits, gratings and the Airy disc: Fraunhofer formulas checked against a Huygens–Fresnel wavelet sum, near field included.',
    status: 'available',
    level: 'Intermediate',
    tags: ['interference', 'Huygens', 'Fraunhofer', 'Fresnel', 'resolution'],
    component: lazy(() => import('./diffraction/DiffractionSim')),
  },
  {
    id: 'orbital-mechanics',
    title: 'Orbital Mechanics',
    category: 'astrophysics',
    summary: 'Kepler orbits, escape velocity and the two-body problem.',
    status: 'available',
    level: 'Intermediate',
    tags: ['Kepler', 'gravitation'],
    component: lazy(() => import('./orbit/OrbitSim')),
    featured: true,
  },
];

export const simById = (id: string) => SIMULATIONS.find((s) => s.id === id);
export const simsInCategory = (id: CategoryId) => SIMULATIONS.filter((s) => s.category === id);
export const AVAILABLE = SIMULATIONS.filter((s) => s.status === 'available');

export function searchSimulations(query: string): SimulationMeta[] {
  const q = query.trim().toLowerCase();
  if (!q) return SIMULATIONS;
  return SIMULATIONS.filter((s) =>
    [s.title, s.summary, s.category, ...s.tags].some((f) => f.toLowerCase().includes(q)),
  );
}
