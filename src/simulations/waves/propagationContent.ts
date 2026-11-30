import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { WaveParams } from '@/physics/waves';

export const PROPAGATION_GROUPS: ParamGroup<WaveParams>[] = [
  {
    title: 'Wave type',
    params: [
      {
        kind: 'select',
        key: 'kind',
        label: 'Polarisation',
        description: 'Transverse: particles move perpendicular to the propagation direction (string, surface wave). Longitudinal: particles move along it (sound, spring coil).',
        options: [
          { value: 'transverse', label: 'Transverse' },
          { value: 'longitudinal', label: 'Longitudinal' },
        ],
      },
      {
        kind: 'select',
        key: 'direction',
        label: 'Direction',
        description: 'Propagation towards $+x$ (right) or $-x$ (left).',
        options: [
          { value: 'right', label: '→ +x' },
          { value: 'left', label: '← −x' },
        ],
      },
    ],
  },
  {
    title: 'Wave',
    params: [
      {
        kind: 'select',
        key: 'derive',
        label: 'Derived from v = f·λ',
        description: 'Only two of $v$, $f$ and $\\lambda$ are independent. Choose which one follows from the other two.',
        options: [
          { value: 'speed', label: 'Speed v' },
          { value: 'wavelength', label: 'Wavelength λ' },
          { value: 'frequency', label: 'Frequency f' },
        ],
      },
      { kind: 'number', key: 'amplitude', label: 'Amplitude', symbol: 'A', unit: 'm', min: 0.01, max: 1, step: 0.01, description: 'Maximum displacement of a particle from its rest position.' },
      { kind: 'number', key: 'frequency', label: 'Frequency', symbol: 'f', unit: 'Hz', min: 0.05, max: 5, step: 0.01, visible: (p) => p.derive !== 'frequency', description: 'Number of oscillations per second of every particle; set by the source.' },
      { kind: 'number', key: 'wavelength', label: 'Wavelength', symbol: '\\lambda', unit: 'm', min: 0.2, max: 20, step: 0.05, visible: (p) => p.derive !== 'wavelength', description: 'Distance between two successive points in the same phase (e.g. crest to crest).' },
      { kind: 'number', key: 'speed', label: 'Propagation speed', symbol: 'v', unit: 'm/s', min: 0.1, max: 20, step: 0.05, visible: (p) => p.derive !== 'speed', description: 'Speed at which the pattern (the phase) travels. Determined by the medium, e.g. $v = \\sqrt{T/\\mu}$ on a string.' },
      { kind: 'number', key: 'phaseDeg', label: 'Phase constant', symbol: '\\varphi', unit: '°', min: -180, max: 180, step: 1, description: 'Shifts the whole wave: the state at $x = 0$, $t = 0$.' },
    ],
  },
  {
    title: 'View',
    params: [
      { kind: 'number', key: 'window', label: 'Window length', symbol: 'L_w', unit: 'm', min: 2, max: 40, step: 0.5, description: 'Length of the medium shown.' },
      { kind: 'number', key: 'probe', label: 'Tracked particle', symbol: 'x_p', unit: 'm', min: 0, max: 40, step: 0.05, description: 'Rest position of the highlighted particle whose motion is plotted against time.' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 5, max: 120, step: 1, description: 'Length of the time window.' },
    ],
  },
];

export const PROPAGATION_EDU: EduContent<WaveParams> = {
  theory: [
    {
      title: 'What travels in a wave?',
      paragraphs: [
        'In a mechanical wave every particle only oscillates around its own rest position. What travels is the **disturbance** — the pattern of phases — and with it energy and momentum, but not matter. Follow the highlighted particle: it never leaves its place.',
        'A harmonic wave is periodic in space (wavelength $\\lambda$) and in time (period $T$). In one period the pattern advances exactly one wavelength, so the propagation speed is $v = \\lambda/T = f\\lambda$.',
      ],
    },
    {
      title: 'Transverse and longitudinal',
      paragraphs: [
        'In a **transverse** wave the displacement is perpendicular to the propagation direction (waves on a string). In a **longitudinal** wave it is parallel (sound): particles crowd together in **compressions** and spread out in **rarefactions**. Both obey the same wave equation; only the direction of the displacement differs.',
      ],
    },
    {
      title: 'Phase speed vs particle speed',
      paragraphs: [
        'The pattern moves at $v$; the particles move at most at $A\\omega$. Their ratio $A\\omega / v = kA$ is the maximum slope (or strain). Linear wave theory requires $kA \\ll 1$ — the particles are much slower than the wave.',
      ],
    },
  ],
  equations: [
    { label: 'Harmonic travelling wave', tex: 'y(x,t) = A\\sin(kx \\mp \\omega t + \\varphi)', note: 'Minus sign: travelling towards $+x$; plus sign: towards $-x$.' },
    { label: 'Wave number and angular frequency', tex: 'k = \\frac{2\\pi}{\\lambda}, \\qquad \\omega = 2\\pi f = \\frac{2\\pi}{T}' },
    { label: 'Dispersion relation (non-dispersive medium)', tex: 'v = \\frac{\\omega}{k} = f\\lambda' },
    { label: 'Wave equation', tex: '\\frac{\\partial^2 y}{\\partial t^2} = v^2\\,\\frac{\\partial^2 y}{\\partial x^2}' },
    { label: 'Particle velocity and acceleration', tex: '\\dot y_{max} = A\\omega, \\qquad \\ddot y_{max} = A\\omega^2' },
  ],
  assumptions: [
    'Linear, homogeneous, non-dispersive and lossless medium (constant $v$, no damping).',
    'Small amplitudes: $kA \\ll 1$.',
    'Infinite medium — no reflections at the ends of the window.',
    'All values are exact (analytical solution of the wave equation).',
  ],
  experiments: [
    {
      title: 'Particles stay put',
      steps: 'Watch the highlighted particle and the crest marker at the same time.',
      observe: 'The crest travels across the window; the particle only moves up and down (or back and forth).',
      preset: {},
    },
    {
      title: 'v = f·λ',
      steps: 'Let the speed be derived and double the frequency.',
      observe: 'With fixed $\\lambda$ the speed doubles. Now derive $\\lambda$ instead and change $f$: in a given medium (fixed $v$) a higher frequency gives a shorter wavelength.',
      preset: { derive: 'wavelength', speed: 2, frequency: 0.5 },
    },
    {
      title: 'Sound-like wave',
      steps: 'Switch to a longitudinal wave.',
      observe: 'Compressions and rarefactions travel; the space–time diagram is identical to that of the transverse wave.',
      preset: { kind: 'longitudinal', amplitude: 0.15 },
    },
    {
      title: 'Reverse the direction',
      steps: 'Change the direction to $-x$ and compare the space–time diagram.',
      observe: 'The stripes tilt the other way: their slope $dx/dt$ is the propagation velocity.',
      preset: { direction: 'left' },
    },
  ],
  insights: [
    { title: 'Reading a space–time diagram', body: 'Each horizontal line is a snapshot $y(x)$; each vertical line is the motion $y(t)$ of one particle. The stripes are lines of constant phase; their slope is $v$.' },
    { title: 'Phase one wavelength ahead', body: 'Particles one wavelength apart move in exact step. Particles half a wavelength apart always move in opposite directions.' },
    { title: 'Energy without matter', body: 'The power carried by a wave on a string is $P = \\tfrac12\\mu v\\omega^2A^2$: it grows with the square of both amplitude and frequency.' },
  ],
};
