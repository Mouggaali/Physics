import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { ResonanceParams } from '@/physics/resonance';

export const RESONANCE_GROUPS: ParamGroup<ResonanceParams>[] = [
  {
    title: 'System',
    params: [
      { kind: 'number', key: 'mass', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.1, max: 20, step: 0.1, description: 'Oscillating mass.' },
      { kind: 'number', key: 'stiffness', label: 'Stiffness', symbol: 'k', unit: 'N/m', min: 10, max: 5000, step: 1, description: 'Spring constant. Together with $m$ it sets $f_n = \\frac{1}{2\\pi}\\sqrt{k/m}$.' },
      { kind: 'number', key: 'zeta', label: 'Damping ratio', symbol: '\\zeta', unit: '', min: 0.005, max: 1.5, step: 0.005, description: 'Damping as a fraction of critical damping, $\\zeta = c/(2\\sqrt{km})$. The corresponding $c$ is shown in the results.' },
    ],
  },
  {
    title: 'Excitation',
    params: [
      { kind: 'number', key: 'forcingFreq', label: 'Excitation frequency', symbol: 'f', unit: 'Hz', min: 0.05, max: 10, step: 0.01, description: 'Frequency of the harmonic force $F_0\\sin(2\\pi f t)$.' },
      { kind: 'number', key: 'F0', label: 'Excitation amplitude', symbol: 'F_0', unit: 'N', min: 1, max: 200, step: 1, description: 'Force amplitude. The response scales linearly with $F_0$.' },
    ],
  },
  {
    title: 'Simulation',
    params: [{ kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 5, max: 120, step: 1, description: 'Length of the computed time window, starting from rest.' }],
  },
];

export const RESONANCE_EDU: EduContent<ResonanceParams> = {
  theory: [
    {
      title: 'Forced vibration',
      paragraphs: [
        'When a harmonic force $F_0\\sin\\Omega t$ drives a damped oscillator from rest, the response is the sum of a **transient** at the damped natural frequency, which decays as $e^{-\\zeta\\omega_n t}$, and a **steady-state** response at the forcing frequency $\\Omega$.',
        'The steady-state amplitude, relative to the static deflection $F_0/k$, is the **dynamic amplification factor** (DAF). It depends only on the frequency ratio $r = \\Omega/\\omega_n$ and the damping ratio $\\zeta$.',
      ],
    },
    {
      title: 'Three frequency regions',
      paragraphs: [
        '**$r \\ll 1$ — stiffness controlled.** The load varies slowly, the mass follows quasi-statically, DAF ≈ 1 and the displacement is in phase with the force.',
        '**$r \\approx 1$ — damping controlled (resonance).** Spring and inertia forces cancel; only damping limits the amplitude, DAF ≈ $1/(2\\zeta)$ and the displacement lags the force by 90°.',
        '**$r \\gg 1$ — mass controlled.** The mass cannot follow the load, DAF ≈ $1/r^2 \\to 0$, and the displacement is in anti-phase (180°). This is the principle of vibration isolation.',
      ],
    },
    {
      title: 'Energy at resonance',
      paragraphs: [
        'At resonance the velocity is in phase with the force, so the load does positive work during every cycle. The amplitude grows until the energy dissipated per cycle, $\\pi c\\Omega X^2$, equals the work input. Without damping nothing limits the growth: the amplitude increases linearly in time.',
      ],
    },
  ],
  equations: [
    { label: 'Equation of motion', tex: 'm\\ddot x + c\\dot x + kx = F_0\\sin\\Omega t' },
    { label: 'Steady-state response', tex: 'x_p(t) = X\\sin(\\Omega t - \\varphi)' },
    { label: 'Dynamic amplification factor', tex: '\\frac{X}{F_0/k} = \\frac{1}{\\sqrt{(1-r^2)^2 + (2\\zeta r)^2}}, \\qquad r = \\frac{\\Omega}{\\omega_n}' },
    { label: 'Phase lag', tex: '\\tan\\varphi = \\frac{2\\zeta r}{1-r^2}, \\qquad 0 \\le \\varphi \\le \\pi' },
    { label: 'Resonance peak', tex: 'r_{peak} = \\sqrt{1-2\\zeta^2}, \\qquad \\mathrm{DAF}_{max} = \\frac{1}{2\\zeta\\sqrt{1-\\zeta^2}}', note: 'Only exists for $\\zeta < 1/\\sqrt2 \\approx 0.707$.' },
    { label: 'Sharpness of resonance', tex: 'Q = \\frac{1}{2\\zeta}, \\qquad \\Delta f_{-3\\,\\mathrm{dB}} \\approx 2\\zeta f_n', note: 'Half-power bandwidth; used to estimate damping from measured response curves.' },
  ],
  assumptions: [
    'Linear SDOF system with viscous damping; starts at rest, $x(0) = \\dot x(0) = 0$.',
    'Frequency-response curves are **analytical** steady-state solutions.',
    'The time response (including the transient) is computed **numerically** with RK4 and converges to the analytical amplitude.',
  ],
  experiments: [
    {
      title: 'Find the resonance',
      steps: 'Slowly increase the excitation frequency from 1 Hz to 5 Hz and watch the marker on the response curve.',
      observe: 'The amplitude peaks close to $f_n$ and the phase passes through 90° exactly at $f = f_n$.',
      preset: { forcingFreq: 1, zeta: 0.05 },
    },
    {
      title: 'Beating near resonance',
      steps: 'Set $\\zeta$ = 0.01 and $f$ slightly below $f_n$, simulate 60 s.',
      observe: 'The amplitude swells and shrinks (beats) at the difference frequency until the transient has decayed.',
      preset: { zeta: 0.01, forcingFreq: 3.0, duration: 60 },
    },
    {
      title: 'The role of damping',
      steps: 'Excite exactly at resonance and change $\\zeta$ from 0.02 to 0.5.',
      observe: 'At resonance the amplitude scales as $1/(2\\zeta)$: halving damping doubles the response, and the build-up takes twice as long.',
      preset: { zeta: 0.02, forcingFreq: 3.183, duration: 60 },
    },
    {
      title: 'Vibration isolation',
      steps: 'Excite at $f = 3 f_n$ (≈ 9.5 Hz).',
      observe: 'DAF ≈ 1/8: the mass barely moves and oscillates in anti-phase with the force.',
      preset: { forcingFreq: 9.5, zeta: 0.05 },
    },
  ],
  insights: [
    { title: 'Why bridges and buildings care', body: 'Footsteps, wind vortices and machinery are periodic loads. If their frequency matches a natural frequency, a small load can produce large motions — the Millennium Bridge in London is a famous example.' },
    { title: 'Phase tells you where you are', body: 'In measurements the 90° phase crossing is a more precise indicator of the natural frequency than the amplitude peak, which shifts to $f_n\\sqrt{1-2\\zeta^2}$.' },
    { title: 'Damping matters mostly at resonance', body: 'Away from resonance all curves almost coincide: the response is controlled by stiffness ($r<1$) or mass ($r>1$). Adding damping is only effective near $r = 1$.' },
  ],
};
