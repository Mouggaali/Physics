import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { PendulumParams } from '@/physics/pendulum';

export const PENDULUM_GROUPS: ParamGroup<PendulumParams>[] = [
  {
    title: 'Pendulum',
    params: [
      { kind: 'number', key: 'length', label: 'Length', symbol: 'L', unit: 'm', min: 0.1, max: 10, step: 0.01, description: 'Distance from the pivot to the centre of the bob (massless rigid rod).' },
      { kind: 'number', key: 'mass', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.1, max: 10, step: 0.1, description: 'Mass of the bob. It cancels from the undamped equation of motion; with damping the decay rate is $c/m$.' },
    ],
  },
  {
    title: 'Initial conditions',
    params: [
      { kind: 'number', key: 'theta0Deg', label: 'Initial angle', symbol: '\\theta_0', unit: '°', min: -179, max: 179, step: 0.5, description: 'Angle from the downward vertical at $t = 0$.' },
      { kind: 'number', key: 'omega0', label: 'Initial angular velocity', symbol: '\\dot\\theta_0', unit: 'rad/s', min: -10, max: 10, step: 0.05, description: 'Angular velocity at $t = 0$. A large value can send the pendulum over the top.' },
    ],
  },
  {
    title: 'Environment',
    params: [
      { kind: 'number', key: 'g', label: 'Gravity', symbol: 'g', unit: 'm/s²', min: 0.5, max: 30, step: 0.01, description: 'Gravitational acceleration.' },
      { kind: 'number', key: 'damping', label: 'Damping coefficient', symbol: 'c', unit: 'kg/s', min: 0, max: 5, step: 0.01, description: 'Linear viscous damping on the bob, force $-c\\,v$ (e.g. slow motion through air or oil).' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 5, max: 120, step: 1, description: 'Length of the computed time window.' },
    ],
  },
];

export const PENDULUM_EDU: EduContent<PendulumParams> = {
  theory: [
    {
      title: 'Restoring torque',
      paragraphs: [
        'Gravity acting on the bob has a component $mg\\sin\\theta$ along the circular path, always pointing back towards the lowest point. Newton’s second law for rotation about the pivot, with moment of inertia $mL^2$, gives the equation of motion.',
        'The equation is **non-linear** because of $\\sin\\theta$. For small angles $\\sin\\theta \\approx \\theta$ and the pendulum becomes a harmonic oscillator with period $T_0 = 2\\pi\\sqrt{L/g}$, independent of amplitude (isochronism, discovered by Galileo).',
      ],
    },
    {
      title: 'Large amplitudes',
      paragraphs: [
        'At larger amplitudes the restoring torque grows more slowly than $\\theta$, so the pendulum takes longer to swing back: the period increases. The exact period of the undamped pendulum follows from energy conservation and is expressed with the complete elliptic integral of the first kind $K(k)$, evaluated here with the arithmetic–geometric mean.',
        'This simulation integrates the **full** non-linear equation with RK4 (at least 1000 steps per period), so the amplitude dependence is reproduced exactly — compare the solid curve with the dashed small-angle solution.',
      ],
    },
    {
      title: 'Energy',
      paragraphs: [
        'Without damping the total mechanical energy $E = \\tfrac12 mL^2\\dot\\theta^2 + mgL(1-\\cos\\theta)$ is conserved and swaps continuously between kinetic and potential form. With damping, energy is dissipated at rate $cL^2\\dot\\theta^2$; the simulation tracks this so that the energy balance $E + E_{diss} = E_0$ can be checked.',
      ],
    },
  ],
  equations: [
    { label: 'Equation of motion', tex: 'mL^2\\ddot\\theta = -mgL\\sin\\theta - cL^2\\dot\\theta \\;\\;\\Rightarrow\\;\\; \\ddot\\theta + \\frac{c}{m}\\dot\\theta + \\frac{g}{L}\\sin\\theta = 0' },
    { label: 'Small-angle period', tex: 'T_0 = 2\\pi\\sqrt{\\frac{L}{g}}, \\qquad \\omega_0 = \\sqrt{\\frac{g}{L}}' },
    { label: 'Exact period (undamped)', tex: 'T = 4\\sqrt{\\frac{L}{g}}\\;K\\!\\left(\\sin\\frac{\\theta_0}{2}\\right) \\approx T_0\\left(1 + \\frac{\\theta_0^2}{16} + \\frac{11\\theta_0^4}{3072}+\\dots\\right)' },
    { label: 'Energy', tex: 'E = \\underbrace{\\tfrac12 m L^2 \\dot\\theta^2}_{E_k} + \\underbrace{m g L (1-\\cos\\theta)}_{E_p}, \\qquad \\frac{dE}{dt} = -cL^2\\dot\\theta^2' },
    { label: 'Linearised damping', tex: '\\zeta = \\frac{c}{2m\\omega_0}, \\qquad Q = \\frac{1}{2\\zeta}', note: 'The amplitude decays approximately as $e^{-\\zeta\\omega_0 t}$.' },
  ],
  assumptions: [
    'Point mass on a massless, rigid rod (it can go over the top, unlike a string).',
    'Frictionless pivot; damping is purely viscous, proportional to the bob velocity.',
    'Uniform gravitational field; motion in a single vertical plane.',
    'Numerical: RK4 with $\\Delta t \\le T_0/1000$. The energy error is reported as a quality measure.',
  ],
  experiments: [
    {
      title: 'Isochronism at small angles',
      steps: 'Compare $\\theta_0 = 5°$ with $\\theta_0 = 10°$ (no damping).',
      observe: 'The measured period hardly changes and equals $2\\pi\\sqrt{L/g}$ to within 0.2 %.',
      preset: { theta0Deg: 5, damping: 0 },
    },
    {
      title: 'Breakdown of the small-angle approximation',
      steps: 'Release at 150° without damping and look at the angle chart.',
      observe: 'The full solution (solid) lags further and further behind the linear solution (dashed); $T/T_0 \\approx 1.76$. The motion is no longer sinusoidal.',
      preset: { theta0Deg: 150, damping: 0 },
    },
    {
      title: 'Over the top',
      steps: 'Start at the bottom with $\\dot\\theta_0 = 2\\sqrt{g/L}$ + a little extra.',
      observe: 'With enough kinetic energy ($E_0 > 2mgL$) the pendulum rotates. In the phase portrait the orbit no longer closes.',
      preset: { theta0Deg: 0, omega0: 5.4, damping: 0 },
    },
    {
      title: 'Mass and damping',
      steps: 'Keep $c = 0.3$ kg/s and change the mass from 0.5 to 5 kg.',
      observe: 'A heavier bob decays more slowly, because the damping rate is $c/m$. Without damping the mass has no influence at all.',
      preset: { damping: 0.3, mass: 0.5 },
    },
  ],
  insights: [
    { title: 'Phase portrait', body: 'Undamped orbits in the $(\\theta, \\dot\\theta)$ plane are closed curves of constant energy. Damping turns them into spirals that end at the stable equilibrium.' },
    { title: 'Energy exchange at twice the frequency', body: 'Kinetic and potential energy each oscillate at **twice** the pendulum frequency, because the bob passes the lowest point twice per period.' },
    { title: 'Why the period grows', body: '$\\sin\\theta < \\theta$ for $\\theta > 0$: the restoring torque is weaker than the linear model assumes, so the bob accelerates less and the swing takes longer.' },
  ],
};
