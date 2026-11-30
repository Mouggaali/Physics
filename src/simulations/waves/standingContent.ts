import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { StandingParams } from '@/physics/waves';

export const STANDING_GROUPS: ParamGroup<StandingParams>[] = [
  {
    title: 'String',
    params: [
      { kind: 'number', key: 'length', label: 'Length', symbol: 'L', unit: 'm', min: 0.2, max: 10, step: 0.01, description: 'Length of the vibrating part of the string.' },
      { kind: 'number', key: 'tension', label: 'Tension', symbol: 'T', unit: 'N', min: 0.5, max: 500, step: 0.5, description: 'Tensile force in the string. Higher tension → faster waves → higher pitch.' },
      { kind: 'number', key: 'mu', label: 'Mass per length', symbol: '\\mu', unit: 'kg/m', min: 0.0002, max: 2, step: 0.0001, description: 'Linear mass density. Heavier strings (bass strings) vibrate more slowly.' },
      {
        kind: 'select',
        key: 'boundary',
        label: 'Boundary conditions',
        description: 'Fixed end: displacement zero (node). Free end: slope zero (antinode).',
        options: [
          { value: 'fixed-fixed', label: 'Fixed – fixed' },
          { value: 'fixed-free', label: 'Fixed – free' },
          { value: 'free-free', label: 'Free – free' },
        ],
      },
    ],
  },
  {
    title: 'Mode',
    params: [
      { kind: 'number', key: 'mode', label: 'Mode number', symbol: 'n', unit: '', min: 1, max: 10, step: 1, description: 'Which natural mode (harmonic) is excited.' },
      { kind: 'number', key: 'amplitude', label: 'Amplitude', symbol: 'A', unit: 'm', min: 0.005, max: 0.6, step: 0.005, description: 'Displacement amplitude at the antinodes.' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 2, max: 120, step: 1, description: 'Length of the time window.' },
    ],
  },
];

export const STANDING_EDU: EduContent<StandingParams> = {
  theory: [
    {
      title: 'Waves trapped between boundaries',
      paragraphs: [
        'A wave on a finite string is reflected at both ends. The incident and reflected waves have the same frequency and travel in opposite directions; their superposition is a **standing wave** $y = 2A\\sin(kx)\\cos(\\omega t)$, whose shape does not travel.',
        'Points with $\\sin(kx) = 0$ never move: **nodes**. Halfway between them the motion is largest: **antinodes**. Neighbouring nodes are $\\lambda/2$ apart, and all points between two nodes move in phase.',
      ],
    },
    {
      title: 'Only certain frequencies fit',
      paragraphs: [
        'The boundary conditions select which wavelengths fit on the string. With two fixed ends a whole number of half wavelengths must fit: $L = n\\lambda/2$. These are the **natural modes** or harmonics, with frequencies $f_n = n\\,v/2L$ — integer multiples of the fundamental.',
        'With one free end (antinode) an odd number of quarter wavelengths must fit, so only **odd harmonics** exist: $f_n = (2n-1)\\,v/4L$. The same mathematics describes closed and open organ pipes.',
      ],
    },
    {
      title: 'Wave speed on a string',
      paragraphs: [
        'The transverse wave speed follows from Newton’s law for a small string element: $v = \\sqrt{T/\\mu}$. Tightening a guitar string or using a thinner string raises the speed and therefore every harmonic.',
      ],
    },
  ],
  equations: [
    { label: 'Wave speed', tex: 'v = \\sqrt{\\frac{T}{\\mu}}' },
    { label: 'Standing wave (fixed–fixed)', tex: 'y(x,t) = A\\sin(k_n x)\\cos(\\omega_n t), \\qquad k_n = \\frac{n\\pi}{L}' },
    { label: 'Natural frequencies', tex: 'f_n = \\frac{n\\,v}{2L} \\;\\;(\\text{fixed–fixed, free–free}), \\qquad f_n = \\frac{(2n-1)\\,v}{4L} \\;\\;(\\text{fixed–free})' },
    { label: 'Superposition of travelling waves', tex: '\\sin(kx-\\omega t) + \\sin(kx+\\omega t) = 2\\sin(kx)\\cos(\\omega t)' },
    { label: 'Node spacing', tex: '\\Delta x_{node} = \\frac{\\lambda}{2}' },
  ],
  assumptions: [
    'Perfectly flexible, uniform string with constant tension; small slopes ($kA \\ll 1$).',
    'No damping and no bending stiffness (ideal string); ideal rigid or free ends.',
    'A single mode is excited; a real pluck excites a superposition of many modes.',
    'All values are exact (analytical).',
  ],
  experiments: [
    { title: 'Counting nodes', steps: 'Step through modes 1–5 with fixed ends.', observe: 'Mode $n$ has $n+1$ nodes (including the ends) and $n$ antinodes; the frequency increases in steps of $f_1$.', preset: { boundary: 'fixed-fixed', mode: 1 } },
    { title: 'Tuning a string', steps: 'Quadruple the tension.', observe: 'Wave speed and all frequencies double — one octave higher — while node positions do not change.', preset: { tension: 80 } },
    { title: 'Guitar string', steps: 'A high E string: $L = 0.65$ m, $T = 70$ N, $\\mu = 0.0004$ kg/m.', observe: '$f_1 \\approx 322$ Hz (close to E4). Use 0.01× playback to see the motion.', preset: { length: 0.65, tension: 70, mu: 0.0004, mode: 1, amplitude: 0.01, duration: 2 } },
    { title: 'One free end', steps: 'Switch to fixed–free.', observe: 'The free end is always an antinode and the frequency ratios become 1 : 3 : 5 : 7.', preset: { boundary: 'fixed-free', mode: 2 } },
  ],
  insights: [
    { title: 'Standing does not mean static', body: 'Energy still flows back and forth between kinetic (string moving through equilibrium) and potential (string maximally bent) — but no net energy travels along the string.' },
    { title: 'Timbre', body: 'A real instrument sounds a mix of harmonics; their relative strengths depend on where the string is plucked. Plucking at a node of mode $n$ does not excite that mode.' },
    { title: 'Same physics, other systems', body: 'Standing waves set the notes of wind instruments, the modes of a vibrating beam, the resonances of a room and the energy levels of an electron in a box.' },
  ],
};
