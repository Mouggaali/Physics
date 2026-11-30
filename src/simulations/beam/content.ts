import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { BeamParams } from '@/physics/beam';

export const BEAM_GROUPS: ParamGroup<BeamParams>[] = [
  {
    title: 'Beam',
    params: [
      { kind: 'number', key: 'length', label: 'Span', symbol: 'L', unit: 'm', min: 1, max: 30, step: 0.1, description: 'Length of the beam between the supports.' },
      { kind: 'number', key: 'E', label: 'Elastic modulus', symbol: 'E', unit: 'GPa', min: 1, max: 400, step: 1, description: 'Young’s modulus. Steel ≈ 210 GPa, aluminium ≈ 70 GPa, concrete ≈ 30 GPa, timber ≈ 11 GPa.' },
      { kind: 'number', key: 'I', label: 'Second moment of area', symbol: 'I', unit: 'cm⁴', min: 10, max: 100000, step: 10, description: 'Bending stiffness of the cross-section (1 cm⁴ = 10⁻⁸ m⁴). An IPE 300 has $I_y$ = 8356 cm⁴.' },
      { kind: 'number', key: 'mu', label: 'Mass per length', symbol: '\\mu', unit: 'kg/m', min: 1, max: 1000, step: 0.1, description: 'Mass per unit length (IPE 300: 42.2 kg/m).' },
      {
        kind: 'select',
        key: 'support',
        label: 'Boundary conditions',
        description: 'Simply supported: pinned at both ends. Clamped–clamped: fixed against rotation at both ends. Cantilever: clamped at the left, free at the right. Clamped–pinned: clamped left, pinned right.',
        options: [
          { value: 'ss', label: 'Simply supported' },
          { value: 'cc', label: 'Clamped–clamped' },
          { value: 'cf', label: 'Cantilever' },
          { value: 'cp', label: 'Clamped–pinned' },
        ],
      },
      { kind: 'number', key: 'zeta', label: 'Modal damping ratio', symbol: '\\zeta', unit: '', min: 0, max: 0.1, step: 0.001, description: 'Damping ratio in every mode (steel structures ≈ 0.5–2 %).' },
    ],
  },
  {
    title: 'Load',
    params: [
      {
        kind: 'select',
        key: 'load',
        label: 'Load case',
        description: 'Release: deflected statically by the load, then released at $t = 0$. Step: load applied suddenly. Harmonic: $F_0\\sin(2\\pi f t)$. Impulse: short rectangular hammer blow.',
        options: [
          { value: 'release', label: 'Release' },
          { value: 'step', label: 'Sudden load' },
          { value: 'harmonic', label: 'Harmonic' },
          { value: 'impulse', label: 'Impulse' },
        ],
      },
      { kind: 'number', key: 'F0', label: 'Point load', symbol: 'F_0', unit: 'kN', min: 0.1, max: 200, step: 0.1, description: 'Magnitude of the point load (positive downwards).' },
      { kind: 'number', key: 'loadPos', label: 'Load position', symbol: 'a/L', unit: '', min: 0, max: 1, step: 0.01, description: 'Position of the load as a fraction of the span.' },
      { kind: 'number', key: 'forcingFreq', label: 'Excitation frequency', symbol: 'f', unit: 'Hz', min: 0.5, max: 200, step: 0.1, visible: (p) => p.load === 'harmonic', description: 'Frequency of the harmonic load.' },
      { kind: 'number', key: 'pulseMs', label: 'Pulse duration', symbol: 't_d', unit: 'ms', min: 0.1, max: 100, step: 0.1, visible: (p) => p.load === 'impulse', description: 'Duration of the rectangular pulse.' },
    ],
  },
  {
    title: 'Analysis',
    params: [
      { kind: 'number', key: 'modes', label: 'Number of modes', symbol: 'N', unit: '', min: 1, max: 10, step: 1, description: 'Modes included in the superposition. More modes → more accurate near the load.' },
      { kind: 'number', key: 'probePos', label: 'Probe position', symbol: 'x_p/L', unit: '', min: 0, max: 1, step: 0.01, description: 'Where the deflection time history is recorded.' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 0.05, max: 10, step: 0.05, description: 'Length of the computed time window.' },
    ],
  },
];

export const BEAM_EDU: EduContent<BeamParams> = {
  theory: [
    {
      title: 'A continuous structure',
      paragraphs: [
        'Unlike the lumped MDOF model, a beam has its mass and stiffness distributed along its length — infinitely many degrees of freedom. Euler–Bernoulli theory assumes that plane cross-sections remain plane and perpendicular to the deflected axis, so bending is the only deformation.',
        'Free vibration in a single shape leads to $\\varphi^{\\prime\\prime\\prime\\prime} = \\beta^4\\varphi$ with $\\beta^4 = \\mu\\omega^2/EI$. The general solution combines $\\sin$, $\\cos$, $\\sinh$ and $\\cosh$; the four boundary conditions give a **frequency equation** whose roots $\\beta_nL$ fix the natural frequencies.',
      ],
    },
    {
      title: 'Frequencies grow with n²',
      paragraphs: [
        'Because $\\omega_n = (\\beta_n L)^2\\sqrt{EI/\\mu L^4}$, the frequencies of a beam grow roughly with $n^2$ — much faster than the harmonics of a string ($\\propto n$). Clamping the ends raises all frequencies; a cantilever is the most flexible.',
        'Doubling the span lowers every frequency by a factor four. Doubling $EI$ raises them by $\\sqrt 2$.',
      ],
    },
    {
      title: 'Modal superposition and truncation',
      paragraphs: [
        'The response is a sum of mode shapes times modal coordinates, each governed by an SDOF equation that is solved exactly. The only approximation is the **number of modes** included. The static deflection under the load converges quickly for a simply supported beam (terms fall off as $1/n^4$), and the panel shows the remaining truncation error.',
      ],
    },
  ],
  equations: [
    { label: 'Equation of motion', tex: 'EI\\,\\frac{\\partial^4 w}{\\partial x^4} + \\mu\\,\\frac{\\partial^2 w}{\\partial t^2} = F(t)\\,\\delta(x-a)' },
    { label: 'Natural frequencies', tex: '\\omega_n = (\\beta_n L)^2\\sqrt{\\frac{EI}{\\mu L^4}}', note: '$\\beta_nL$: $n\\pi$ (simply supported); 4.730, 7.853 (clamped–clamped); 1.875, 4.694 (cantilever); 3.927, 7.069 (clamped–pinned).' },
    { label: 'Mode shapes', tex: '\\varphi_n(x) = \\sin\\frac{n\\pi x}{L} \\;\\;(\\text{s.s.}), \\qquad \\varphi_n = \\cosh\\beta x - \\cos\\beta x - \\sigma_n(\\sinh\\beta x - \\sin\\beta x)' },
    { label: 'Modal equations', tex: '\\ddot q_n + 2\\zeta\\omega_n\\dot q_n + \\omega_n^2 q_n = \\varphi_n(a)\\,F(t), \\qquad \\int_0^L\\mu\\varphi_n^2\\,dx = 1' },
    { label: 'Static check', tex: 'w_{max} = \\frac{PL^3}{48EI}\\;(\\text{s.s., midspan}), \\qquad w_{tip} = \\frac{PL^3}{3EI}\\;(\\text{cantilever})' },
  ],
  assumptions: [
    'Euler–Bernoulli: slender beam, no shear deformation and no rotary inertia (valid when the wavelength ≫ depth).',
    'Uniform, linear-elastic beam with small deflections; modal (classical) damping.',
    'Point load at a fixed position. The slenderness check assumes steel density (7850 kg/m³) to estimate the cross-sectional area.',
    'Exact mode shapes and exact modal responses; truncated to $N$ modes.',
  ],
  experiments: [
    { title: 'Compare supports', steps: 'Switch between simply supported, clamped–clamped and cantilever.', observe: 'Clamping both ends raises $f_1$ by a factor 2.27; the cantilever has only 36 % of the simply supported $f_1$.', preset: { support: 'ss' } },
    { title: 'Modal truncation', steps: 'Use 1 mode and then 6 modes; compare the static deflection with the exact value.', observe: 'Even one mode gives 98.6 % of the midspan deflection of a simply supported beam — the first mode dominates.', preset: { modes: 1 } },
    { title: 'Excite a node', steps: 'Place the load at midspan and look at mode 2.', observe: 'Antisymmetric modes have a node at midspan and are not excited at all.', preset: { loadPos: 0.5, load: 'impulse', modes: 6 } },
    { title: 'Resonance', steps: 'Harmonic load close to $f_1$ (≈ 15.8 Hz for the default IPE 300).', observe: 'The deflection builds up far beyond the static value, limited only by damping.', preset: { load: 'harmonic', forcingFreq: 15.8, duration: 3 } },
    { title: 'Hammer test', steps: 'Short impulse near the support.', observe: 'A short blow excites many modes — the basis of experimental modal analysis.', preset: { load: 'impulse', loadPos: 0.2, pulseMs: 1, modes: 8 } },
  ],
  insights: [
    { title: 'Higher modes are stiffer', body: 'More curvature means more bending energy for the same amplitude, hence $\\omega_n \\propto n^2$ for a simply supported beam.' },
    { title: 'Floor vibrations', body: 'Codes often require $f_1 \\gtrsim 3$–8 Hz for floors to stay clear of the walking frequency (~2 Hz) and its harmonics.' },
    { title: 'Where Euler–Bernoulli fails', body: 'For short, deep beams or high modes the wavelength approaches the depth; shear deformation and rotary inertia then lower the frequencies (Timoshenko beam theory).' },
  ],
};
