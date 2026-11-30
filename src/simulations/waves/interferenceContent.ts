import type { EduContent, ParamDef, ParamGroup } from '@/components/sim/types';
import type { InterferenceParams } from '@/physics/waves';

const dirOptions = [
  { value: 'right', label: '→ +x' },
  { value: 'left', label: '← −x' },
];
const is1d = (p: InterferenceParams) => p.mode === '1d';

function waveGroup(i: 1 | 2 | 3, visible?: (p: InterferenceParams) => boolean): ParamGroup<InterferenceParams> {
  const k = (s: string) => `${s}${i}` as keyof InterferenceParams & string;
  const params: ParamDef<InterferenceParams>[] = [
    { kind: 'number', key: k('A'), label: 'Amplitude', symbol: `A_${i}`, unit: 'm', min: 0, max: 0.6, step: 0.01, visible, description: `Amplitude of wave ${i}.` },
    { kind: 'number', key: k('f'), label: 'Frequency', symbol: `f_${i}`, unit: 'Hz', min: 0.05, max: 3, step: 0.01, visible: i === 1 ? visible : (p) => is1d(p) && (!visible || visible(p)), description: `Frequency of wave ${i}; its wavelength is $\\lambda_${i} = v/f_${i}$.` },
    { kind: 'number', key: `phi${i}Deg` as keyof InterferenceParams & string, label: 'Phase', symbol: `\\varphi_${i}`, unit: '°', min: -180, max: 180, step: 1, visible, description: `Phase constant of wave ${i}.` },
    { kind: 'select', key: `dir${i}` as keyof InterferenceParams & string, label: 'Direction', options: dirOptions, visible: (p) => is1d(p) && (!visible || visible(p)), description: 'Propagation direction.' },
  ];
  return { title: `Wave ${i}`, params };
}

export const INTERFERENCE_GROUPS: ParamGroup<InterferenceParams>[] = [
  {
    title: 'Set-up',
    params: [
      {
        kind: 'select',
        key: 'mode',
        label: 'Geometry',
        description: '1-D: waves along a line. 2-D: circular waves from two point sources (ripple tank).',
        options: [
          { value: '1d', label: '1-D waves' },
          { value: '2d', label: '2-D sources' },
        ],
      },
      {
        kind: 'select',
        key: 'count',
        label: 'Number of waves',
        visible: is1d,
        description: 'Superpose two or three waves.',
        options: [
          { value: '2', label: 'Two' },
          { value: '3', label: 'Three' },
        ],
      },
      { kind: 'number', key: 'speed', label: 'Wave speed', symbol: 'v', unit: 'm/s', min: 0.2, max: 10, step: 0.05, description: 'Propagation speed of the medium (the same for all waves: non-dispersive).' },
      { kind: 'number', key: 'separation', label: 'Source separation', symbol: 'd', unit: 'm', min: 0.2, max: 8, step: 0.05, visible: (p) => p.mode === '2d', description: 'Distance between the two point sources.' },
    ],
  },
  waveGroup(1),
  waveGroup(2),
  waveGroup(3, (p) => p.mode === '1d' && p.count === '3'),
  {
    title: 'View',
    params: [
      { kind: 'number', key: 'window', label: 'Window size', symbol: 'L_w', unit: 'm', min: 4, max: 30, step: 0.5, description: 'Width of the visible region.' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 5, max: 120, step: 1, description: 'Length of the time window.' },
    ],
  },
];

export const INTERFERENCE_EDU: EduContent<InterferenceParams> = {
  theory: [
    {
      title: 'Superposition',
      paragraphs: [
        'In a linear medium the displacements of overlapping waves simply **add**: $y = y_1 + y_2 + \\dots$. The waves pass through each other unchanged; only where they overlap does the medium show their sum.',
        'For two waves with the same frequency and direction the sum is again a harmonic wave, whose amplitude depends only on the **phase difference** $\\Delta\\varphi$. A phasor diagram makes this visible: each wave is an arrow of length $A_i$ at angle $\\varphi_i$; the resultant is their vector sum.',
      ],
    },
    {
      title: 'Constructive and destructive',
      paragraphs: [
        '**Constructive** interference ($\\Delta\\varphi = 0, 2\\pi, \\dots$): crests meet crests, $A_R = A_1 + A_2$. **Destructive** ($\\Delta\\varphi = \\pi, 3\\pi, \\dots$): crests meet troughs, $A_R = |A_1 - A_2|$ — complete cancellation for equal amplitudes.',
        'Waves of slightly different frequency drift in and out of phase: the result **beats** at $f_{beat} = |f_1 - f_2|$. Equal waves travelling in **opposite** directions form a standing wave.',
      ],
    },
    {
      title: 'Two sources in a plane',
      paragraphs: [
        'With two coherent point sources the phase difference at a point depends on the **path difference** $\\Delta r = r_1 - r_2$. Along hyperbolas with $\\Delta r = m\\lambda$ the waves reinforce; along $\\Delta r = (m+\\tfrac12)\\lambda$ they cancel (nodal lines). This is the principle of Young’s double slit.',
      ],
    },
  ],
  equations: [
    { label: 'Superposition', tex: 'y(x,t) = \\sum_i A_i\\sin(k_i x \\mp \\omega_i t + \\varphi_i)' },
    { label: 'Resultant amplitude (equal f, same direction)', tex: 'A_R = \\sqrt{A_1^2 + A_2^2 + 2A_1A_2\\cos\\Delta\\varphi}' },
    { label: 'Beats', tex: 'y = 2A\\cos\\!\\left(\\frac{\\Delta\\omega}{2}t\\right)\\sin(\\bar k x - \\bar\\omega t), \\qquad f_{beat} = |f_1 - f_2|' },
    { label: 'Two-source interference', tex: '\\Delta r = m\\lambda \\;(\\text{constructive}), \\qquad \\Delta r = \\left(m+\\tfrac12\\right)\\lambda \\;(\\text{destructive})', note: 'For sources in phase. A phase difference between the sources shifts the pattern.' },
    { label: 'Time-averaged intensity', tex: 'I \\propto \\left|\\tfrac{A_1}{\\sqrt{r_1}}e^{i(kr_1+\\varphi_1)} + \\tfrac{A_2}{\\sqrt{r_2}}e^{i(kr_2+\\varphi_2)}\\right|^2' },
  ],
  assumptions: [
    'Linear, non-dispersive, lossless medium: all waves travel at the same speed $v$ and superpose exactly.',
    'Small amplitudes ($kA \\ll 1$).',
    '2-D: point sources radiating circular waves whose amplitude decays as $1/\\sqrt r$.',
    'All results are exact (analytical).',
  ],
  experiments: [
    { title: 'Perfect cancellation', steps: 'Two equal waves in the same direction, $\\Delta\\varphi = 180°$.', observe: 'The medium stays flat although both waves are present — the energy is not lost, the waves are simply out of phase everywhere.', preset: { A1: 0.2, A2: 0.2, phi2Deg: 180 } },
    { title: 'Constructive interference', steps: 'Set $\\Delta\\varphi = 0$.', observe: 'The resultant amplitude is $A_1 + A_2$; the phasors line up.', preset: { A1: 0.2, A2: 0.12, phi2Deg: 0 } },
    { title: 'Beats', steps: 'Two waves with $f_1 = 0.5$ Hz and $f_2 = 0.6$ Hz, same direction.', observe: 'The envelope swells and fades with period $1/|f_1-f_2|$ = 10 s, visible in the time chart.', preset: { A1: 0.15, A2: 0.15, f1: 0.5, f2: 0.6, phi2Deg: 0, duration: 40 } },
    { title: 'Standing wave from two travelling waves', steps: 'Equal waves in opposite directions.', observe: 'Nodes stay at rest, separated by $\\lambda/2$; the pattern no longer travels.', preset: { A1: 0.15, A2: 0.15, phi2Deg: 0, dir2: 'left' } },
    { title: 'Ripple tank', steps: 'Switch to 2-D sources, then increase the source separation.', observe: 'More nodal lines appear: their number grows with $d/\\lambda$.', preset: { mode: '2d', A1: 0.3, A2: 0.3, phi2Deg: 0, separation: 4, f1: 1 } },
  ],
  insights: [
    { title: 'Energy is redistributed, not destroyed', body: 'In the two-source pattern the intensity is zero on nodal lines but up to four times a single source on the bright lines. Averaged over space, energy is conserved.' },
    { title: 'Coherence matters', body: 'Stable interference requires a constant phase difference, i.e. equal frequencies. Different frequencies give beats instead of a fixed pattern.' },
    { title: 'Noise-cancelling headphones', body: 'They generate a wave in anti-phase with the incoming sound, so the two interfere destructively at your ear.' },
  ],
};
