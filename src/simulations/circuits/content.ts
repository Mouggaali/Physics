import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { CircuitParams } from '@/physics/circuits';

export const CIRCUIT_GROUPS: ParamGroup<CircuitParams>[] = [
  {
    title: 'Circuit',
    params: [
      {
        kind: 'select',
        key: 'circuit',
        label: 'Topology',
        description: 'Series connection of the source with a resistor and a capacitor (RC), an inductor (RL), or both (RLC).',
        options: [
          { value: 'RC', label: 'RC' },
          { value: 'RL', label: 'RL' },
          { value: 'RLC', label: 'RLC' },
        ],
      },
      { kind: 'number', key: 'R', label: 'Resistance', symbol: 'R', unit: 'Ω', min: 0, max: 1000, step: 0.1, description: 'Ohmic resistance; it is the only element that dissipates energy.' },
      { kind: 'number', key: 'L', label: 'Inductance', symbol: 'L', unit: 'mH', min: 1, max: 1000, step: 1, visible: (p) => p.circuit !== 'RC', description: 'Inductance of the coil: it opposes changes of the current ($v_L = L\\,di/dt$).' },
      { kind: 'number', key: 'C', label: 'Capacitance', symbol: 'C', unit: 'µF', min: 0.1, max: 2000, step: 0.1, visible: (p) => p.circuit !== 'RL', description: 'Capacitance: charge stored per volt ($q = C\\,v_C$).' },
    ],
  },
  {
    title: 'Source',
    params: [
      {
        kind: 'select',
        key: 'source',
        label: 'Source',
        description: 'DC step: a battery is connected at $t = 0$. Discharge: the circuit starts energised (capacitor charged to $V_0$, or current $V_0/R$ in the coil) and the source is shorted. AC: sinusoidal voltage $V_0\\sin(2\\pi f t)$.',
        options: [
          { value: 'step', label: 'DC switch-on' },
          { value: 'discharge', label: 'Discharge' },
          { value: 'ac', label: 'AC' },
        ],
      },
      { kind: 'number', key: 'V0', label: 'Voltage', symbol: 'V_0', unit: 'V', min: 0.1, max: 100, step: 0.1, description: 'DC voltage, initial voltage or AC amplitude.' },
      { kind: 'number', key: 'freq', label: 'Frequency', symbol: 'f', unit: 'Hz', min: 1, max: 2000, step: 0.1, visible: (p) => p.source === 'ac', description: 'Frequency of the AC source.' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 'ms', min: 1, max: 2000, step: 1, description: 'Length of the computed time window.' },
    ],
  },
];

export const CIRCUIT_EDU: EduContent<CircuitParams> = {
  theory: [
    {
      title: 'Kirchhoff’s voltage law',
      paragraphs: [
        'In a series loop the source voltage is shared by the elements: $V(t) = v_R + v_L + v_C$. Each element has its own law: Ohm’s law $v_R = Ri$, the inductor $v_L = L\\,di/dt$ and the capacitor $v_C = q/C$, with $i = dq/dt$. Together they form a differential equation for the charge.',
      ],
    },
    {
      title: 'First-order circuits',
      paragraphs: [
        'An RC or RL circuit stores energy in a single element and relaxes exponentially with **time constant** $\\tau = RC$ or $\\tau = L/R$. After one $\\tau$ the transient has decayed to 37 %, after $5\\tau$ to below 1 %. A capacitor blocks steady DC current; an inductor passes it freely but resists every change.',
      ],
    },
    {
      title: 'The RLC circuit — an electrical oscillator',
      paragraphs: [
        'With both a capacitor and an inductor, energy sloshes between the electric field of the capacitor and the magnetic field of the coil. The equation $L\\ddot q + R\\dot q + q/C = V(t)$ is exactly the mass–spring–damper equation with $L \\leftrightarrow m$, $R \\leftrightarrow c$, $1/C \\leftrightarrow k$. Everything from the SDOF and Resonance simulations carries over: natural frequency $\\omega_0 = 1/\\sqrt{LC}$, damping ratio $\\zeta = \\tfrac R2\\sqrt{C/L}$ and quality factor $Q = 1/2\\zeta$.',
        'The RLC case is integrated with RK4 and checked against the exact solution at every step; RC and RL use their closed-form solutions.',
      ],
    },
    {
      title: 'AC: impedance and phase',
      paragraphs: [
        'For a sinusoidal source each element behaves like a complex resistance: $Z_R = R$, $Z_L = j\\omega L$, $Z_C = 1/(j\\omega C)$. The inductor voltage leads the current by 90°, the capacitor voltage lags by 90°. At $\\omega_0$ these reactances cancel: **series resonance**, where the current is maximal and the capacitor and inductor voltages can be many times the source voltage.',
      ],
    },
  ],
  equations: [
    { label: 'Kirchhoff (series loop)', tex: 'L\\frac{d^2q}{dt^2} + R\\frac{dq}{dt} + \\frac{q}{C} = V(t), \\qquad i = \\frac{dq}{dt}' },
    { label: 'RC charging', tex: 'q(t) = CV_0\\left(1 - e^{-t/RC}\\right), \\qquad i(t) = \\frac{V_0}{R}e^{-t/RC}' },
    { label: 'RL switch-on', tex: 'i(t) = \\frac{V_0}{R}\\left(1 - e^{-tR/L}\\right)' },
    { label: 'RLC parameters', tex: '\\omega_0 = \\frac{1}{\\sqrt{LC}}, \\qquad \\zeta = \\frac{R}{2}\\sqrt{\\frac{C}{L}}, \\qquad Q = \\frac{1}{R}\\sqrt{\\frac{L}{C}}' },
    { label: 'Impedance', tex: '|Z| = \\sqrt{R^2 + \\left(\\omega L - \\frac{1}{\\omega C}\\right)^2}, \\qquad \\tan\\varphi = \\frac{1/\\omega C - \\omega L}{R}' },
    { label: 'Energy', tex: 'E_C = \\frac{q^2}{2C}, \\qquad E_L = \\tfrac12 L i^2, \\qquad P_R = i^2R' },
  ],
  assumptions: [
    'Ideal lumped elements: no wire resistance, no stray capacitance or inductance, linear components.',
    'Ideal voltage source (zero internal resistance), switching at $t = 0$ is instantaneous.',
    'Low frequencies: the circuit is small compared with the wavelength, so radiation is negligible.',
    'RC and RL: exact closed forms. RLC: RK4 checked against the exact solution.',
  ],
  experiments: [
    { title: 'Charging a capacitor', steps: 'RC circuit, DC switch-on. Read the voltage after one time constant.', observe: '$v_C$ reaches 63 % of $V_0$ after $\\tau = RC$. Exactly half of the energy delivered by the battery ends up in the capacitor; the other half is lost in the resistor — whatever the value of R.', preset: { circuit: 'RC', source: 'step', R: 100, C: 100, duration: 60 } },
    { title: 'Ringing', steps: 'RLC with small R, DC switch-on.', observe: 'The capacitor voltage overshoots to almost $2V_0$ and oscillates at $f_0$ — like the step-loaded mass–spring system.', preset: { circuit: 'RLC', source: 'step', R: 2, duration: 150 } },
    { title: 'Critical damping', steps: 'Set $R = 2\\sqrt{L/C}$ ≈ 63 Ω.', observe: 'The capacitor charges as fast as possible without overshoot ($\\zeta = 1$).', preset: { circuit: 'RLC', source: 'step', R: 63.2, duration: 80 } },
    { title: 'Series resonance', steps: 'AC source at $f_0$ ≈ 50.3 Hz with R = 2.5 Ω.', observe: 'The current grows to $V_0/R$ and the capacitor voltage reaches $Q\\cdot V_0$ — over 12× the source voltage.', preset: { circuit: 'RLC', source: 'ac', freq: 50.3, R: 2.5, duration: 600 } },
    { title: 'Low-pass filter', steps: 'RC with AC, compare 10 Hz and 500 Hz.', observe: 'At high frequency the capacitor shorts the signal: $v_C$ becomes small and lags by almost 90°.', preset: { circuit: 'RC', source: 'ac', R: 100, C: 100, freq: 10, duration: 300 } },
  ],
  insights: [
    { title: 'One equation, many systems', body: 'The RLC circuit, the mass–spring–damper and the pendulum (for small angles) obey the same equation — the reason analogue computers could simulate mechanical systems with electronics.' },
    { title: 'Why inductive loads spark', body: 'An inductor resists sudden changes in current. Breaking an inductive circuit abruptly forces $di/dt$ to be huge, so $v_L = L\\,di/dt$ spikes — the spark at a relay contact or a car’s ignition coil.' },
    { title: 'Tuning a radio', body: 'A radio receiver uses a series or parallel LC circuit tuned to the station frequency; a high $Q$ makes it selective.' },
  ],
};
