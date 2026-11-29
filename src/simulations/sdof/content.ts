import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { SDOFParams } from '@/physics/sdof';

const loaded = (p: SDOFParams) => p.load !== 'free';

export const SDOF_GROUPS: ParamGroup<SDOFParams>[] = [
  {
    title: 'System',
    params: [
      { kind: 'number', key: 'mass', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.1, max: 50, step: 0.1, description: 'Lumped (rigid) mass of the oscillator.' },
      { kind: 'number', key: 'stiffness', label: 'Stiffness', symbol: 'k', unit: 'N/m', min: 1, max: 5000, step: 1, description: 'Spring constant: force per unit displacement.' },
      { kind: 'number', key: 'damping', label: 'Damping coefficient', symbol: 'c', unit: 'N·s/m', min: 0, max: 200, step: 0.1, description: 'Viscous damping: force per unit velocity. Critical damping is $c_{cr} = 2\\sqrt{km}$.' },
    ],
  },
  {
    title: 'Initial conditions',
    params: [
      { kind: 'number', key: 'x0', label: 'Initial displacement', symbol: 'x_0', unit: 'm', min: -0.5, max: 0.5, step: 0.005, description: 'Displacement from the static equilibrium at $t = 0$.' },
      { kind: 'number', key: 'v0', label: 'Initial velocity', symbol: 'v_0', unit: 'm/s', min: -5, max: 5, step: 0.01, description: 'Velocity at $t = 0$.' },
    ],
  },
  {
    title: 'External load',
    params: [
      {
        kind: 'select',
        key: 'load',
        label: 'Load type',
        description: 'Free vibration: $F = 0$. Harmonic: $F_0\\sin\\Omega t$. Impulse: rectangular pulse $F_0$ of duration $t_d$. Step: $F_0$ applied suddenly and held.',
        options: [
          { value: 'free', label: 'Free vibration' },
          { value: 'harmonic', label: 'Harmonic' },
          { value: 'impulse', label: 'Impulse' },
          { value: 'step', label: 'Step' },
        ],
      },
      { kind: 'number', key: 'F0', label: 'Load amplitude', symbol: 'F_0', unit: 'N', min: 0, max: 500, step: 1, visible: loaded, description: 'Magnitude of the external force.' },
      { kind: 'number', key: 'forcingFreq', label: 'Excitation frequency', symbol: 'f', unit: 'Hz', min: 0.01, max: 10, step: 0.01, visible: (p) => p.load === 'harmonic', description: 'Frequency of the harmonic load; $\\Omega = 2\\pi f$.' },
      { kind: 'number', key: 'loadStart', label: 'Load start', symbol: 't_0', unit: 's', min: 0, max: 20, step: 0.05, visible: (p) => p.load === 'step' || p.load === 'impulse', description: 'Time at which the step or pulse is applied.' },
      { kind: 'number', key: 'pulseDuration', label: 'Pulse duration', symbol: 't_d', unit: 's', min: 0.001, max: 2, step: 0.001, visible: (p) => p.load === 'impulse', description: 'Duration of the rectangular pulse. Impulse $I = F_0 t_d$.' },
    ],
  },
  {
    title: 'Simulation',
    params: [{ kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 1, max: 60, step: 0.5, description: 'Length of the computed time window.' }],
  },
];

export const SDOF_EDU: EduContent<SDOFParams> = {
  theory: [
    {
      title: 'The single-degree-of-freedom model',
      paragraphs: [
        'Many structures — a floor, a water tower, a building in its first mode — can be represented by one mass, one spring and one damper. The displacement $x(t)$ is measured from the **static equilibrium**, so gravity does not appear in the equation.',
        'Three forces act on the mass: the elastic force $-kx$, the damping force $-c\\dot x$ and the external load $F(t)$. Newton’s second law gives the equation of motion $m\\ddot x + c\\dot x + kx = F(t)$.',
      ],
    },
    {
      title: 'Natural frequency and damping',
      paragraphs: [
        'Without damping and load the mass oscillates harmonically at the **natural circular frequency** $\\omega_n = \\sqrt{k/m}$. Damping is best described by the dimensionless **damping ratio** $\\zeta = c/c_{cr}$. Real structures typically have $\\zeta$ = 0.5–5 %.',
        'For $\\zeta < 1$ (underdamped) the motion oscillates at the damped frequency $\\omega_d = \\omega_n\\sqrt{1-\\zeta^2}$ inside an exponentially decaying envelope $e^{-\\zeta\\omega_n t}$. At $\\zeta = 1$ (critical) the mass returns to equilibrium as fast as possible without overshoot; for $\\zeta > 1$ (overdamped) it creeps back.',
      ],
    },
    {
      title: 'Loading',
      paragraphs: [
        'A **suddenly applied step** load produces a peak displacement up to twice the static deflection $F_0/k$ (dynamic amplification factor 2 for $\\zeta = 0$). A **short pulse** acts like an impulse $I = F_0 t_d$ that gives the mass an initial velocity $I/m$. A **harmonic** load produces a transient plus a steady-state response at the load frequency — see the Resonance Explorer.',
      ],
    },
    {
      title: 'Numerical solution and verification',
      paragraphs: [
        'The equation is integrated with the 4th-order Runge–Kutta method at $\\Delta t \\le T_n/400$, with load discontinuities placed exactly on the time grid. Because the system is linear, the exact solution is known for every load type (superposition of the free response and step responses). The panel reports the largest difference $|x_{num} - x_{exact}|$, and the energy balance $E_k + E_p + E_{diss} = E_0 + W_{ext}$.',
      ],
    },
  ],
  equations: [
    { label: 'Equation of motion', tex: 'm\\ddot x + c\\dot x + kx = F(t)' },
    { label: 'Modal properties', tex: '\\omega_n = \\sqrt{\\frac{k}{m}}, \\quad f_n = \\frac{\\omega_n}{2\\pi}, \\quad \\zeta = \\frac{c}{2\\sqrt{km}}, \\quad \\omega_d = \\omega_n\\sqrt{1-\\zeta^2}' },
    { label: 'Free vibration (ζ < 1)', tex: 'x(t) = e^{-\\zeta\\omega_n t}\\left[x_0\\cos\\omega_d t + \\frac{v_0 + \\zeta\\omega_n x_0}{\\omega_d}\\sin\\omega_d t\\right]' },
    { label: 'Step response from rest', tex: 'x(t) = \\frac{F_0}{k}\\left[1 - e^{-\\zeta\\omega_n t}\\left(\\cos\\omega_d t + \\frac{\\zeta}{\\sqrt{1-\\zeta^2}}\\sin\\omega_d t\\right)\\right]', note: 'Maximum overshoot: $x_{max}/x_{st} = 1 + e^{-\\zeta\\pi/\\sqrt{1-\\zeta^2}}$.' },
    { label: 'Ideal impulse response', tex: 'x(t) = \\frac{I}{m\\,\\omega_d}\\,e^{-\\zeta\\omega_n t}\\sin\\omega_d t, \\qquad I = \\int F\\,dt' },
    { label: 'Energy balance', tex: '\\tfrac12 m\\dot x^2 + \\tfrac12 kx^2 + \\int_0^t c\\dot x^2\\,d\\tau = E_0 + \\int_0^t F\\dot x\\,d\\tau' },
  ],
  assumptions: [
    'Linear-elastic spring and linear viscous damper; small displacements.',
    'Rigid, lumped mass moving along a single axis; massless spring and damper.',
    '$x$ is measured from static equilibrium, so self-weight is already balanced.',
    'Numerical method: RK4, compared at every step with the exact analytical solution.',
  ],
  experiments: [
    {
      title: 'Three damping regimes',
      steps: 'Start from $x_0 = 0.1$ m and set $c$ = 2, 40 and 120 N·s/m ($c_{cr}$ = 40 N·s/m).',
      observe: 'Oscillating decay, fastest return without overshoot, and slow creep. Note that over-damping is slower than critical damping.',
      preset: { load: 'free', damping: 40, x0: 0.1, v0: 0 },
    },
    {
      title: 'Logarithmic decrement',
      steps: 'With light damping, read two successive peaks $x_i$ and $x_{i+1}$ from the displacement chart.',
      observe: '$\\delta = \\ln(x_i/x_{i+1}) = 2\\pi\\zeta/\\sqrt{1-\\zeta^2}$. This is how damping is measured on real structures.',
      preset: { load: 'free', damping: 1.5, x0: 0.15 },
    },
    {
      title: 'Suddenly applied load',
      steps: 'Choose a step load from rest with nearly zero damping.',
      observe: 'The peak displacement is twice the static deflection $F_0/k$ — a classic reason why dynamic loads are more dangerous than static ones.',
      preset: { load: 'step', x0: 0, v0: 0, damping: 0.2, loadStart: 0.5, F0: 20 },
    },
    {
      title: 'Short vs. long pulse',
      steps: 'Apply an impulse with $t_d = 0.02$ s, then $t_d = 0.5$ s (≈ $T_n$/1.3).',
      observe: 'For $t_d \\ll T_n$ only the impulse $F_0 t_d$ matters. For longer pulses the response depends on $t_d/T_n$ (shock spectrum).',
      preset: { load: 'impulse', x0: 0, v0: 0, pulseDuration: 0.02, F0: 200, loadStart: 0.5 },
    },
  ],
  insights: [
    { title: 'Damping hardly changes the frequency', body: 'For $\\zeta$ = 5 %, $\\omega_d$ differs from $\\omega_n$ by only 0.13 %. Damping mainly controls how fast the vibration decays, not its pace.' },
    { title: 'Phase portrait', body: 'Without damping the orbit in the $(x, \\dot x)$ plane is an ellipse of constant energy. Damping turns it into an inward spiral; the energy chart shows where the energy goes.' },
    { title: 'Why a step load doubles the deflection', body: 'At the moment of loading the spring force is zero, so the mass accelerates and overshoots the new equilibrium $F_0/k$ by the same amount it started below it.' },
  ],
};
