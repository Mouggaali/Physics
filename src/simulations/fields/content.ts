import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { FieldParams } from '@/physics/fields';

export const FIELD_GROUPS: ParamGroup<FieldParams>[] = [
  {
    title: 'Particle',
    params: [
      {
        kind: 'select',
        key: 'particle',
        label: 'Particle',
        description: 'Charge and mass of the particle. Electron and positron have equal mass but opposite charge.',
        options: [
          { value: 'electron', label: 'Electron' },
          { value: 'positron', label: 'Positron' },
          { value: 'proton', label: 'Proton' },
          { value: 'alpha', label: 'Alpha' },
        ],
      },
      { kind: 'number', key: 'speed', label: 'Initial speed', symbol: 'v_0', unit: 'km/s', min: 1, max: 100000, step: 1, description: 'Speed at $t = 0$. Above ≈ 0.1 c (30 000 km/s) relativistic effects become noticeable.' },
      { kind: 'number', key: 'angle', label: 'Direction', symbol: '\\alpha_0', unit: '°', min: -180, max: 180, step: 1, description: 'Direction of the initial velocity, measured from the +x axis.' },
    ],
  },
  {
    title: 'Fields',
    params: [
      { kind: 'number', key: 'Bz', label: 'Magnetic field', symbol: 'B_z', unit: 'mT', min: -100, max: 100, step: 0.1, description: 'Uniform magnetic flux density perpendicular to the screen (+ = out of the screen, shown as dots).' },
      { kind: 'number', key: 'Ex', label: 'Electric field x', symbol: 'E_x', unit: 'V/m', min: -20000, max: 20000, step: 10, description: 'Uniform electric field component along x.' },
      { kind: 'number', key: 'Ey', label: 'Electric field y', symbol: 'E_y', unit: 'V/m', min: -20000, max: 20000, step: 10, description: 'Uniform electric field component along y.' },
    ],
  },
  {
    title: 'Simulation',
    params: [{ kind: 'number', key: 'periods', label: 'Simulated time', symbol: 't_{end}/T_c', unit: 'T_c', min: 0.25, max: 20, step: 0.25, description: 'Duration in cyclotron periods $T_c = 2\\pi m/|q|B$ (without magnetic field: in units of the time to change the speed by $v_0$).' }],
  },
];

export const FIELD_EDU: EduContent<FieldParams> = {
  theory: [
    {
      title: 'The Lorentz force',
      paragraphs: [
        'A charge $q$ moving with velocity $\\vec v$ feels $\\vec F = q(\\vec E + \\vec v\\times\\vec B)$. The electric part acts along $\\vec E$ and changes the kinetic energy; the magnetic part is always **perpendicular** to the velocity, so it bends the path but never does work.',
      ],
    },
    {
      title: 'Gyration',
      paragraphs: [
        'In a uniform magnetic field alone the particle moves on a circle with the **Larmor radius** $r_L = mv_\\perp/|q|B$, at the **cyclotron frequency** $\\omega_c = |q|B/m$ — independent of the speed. Faster particles make bigger circles in the same time. Positive charges gyrate clockwise when $\\vec B$ points out of the screen, negative charges counter-clockwise.',
      ],
    },
    {
      title: 'E × B drift',
      paragraphs: [
        'Add an electric field perpendicular to $\\vec B$ and the circle turns into a **cycloid** that drifts with $\\vec v_d = \\vec E\\times\\vec B/B^2$. The drift is the same for every particle — independent of charge, mass and speed: on the half-orbit where the particle is accelerated by $\\vec E$ its radius is larger, on the other half smaller, and the net effect is a sideways displacement.',
        'In the frame moving with $\\vec v_d$ the electric field vanishes and the particle simply gyrates. This is exactly how the solution here is constructed. The Boris pusher — the standard integrator in plasma simulations — is run as a numerical check.',
      ],
    },
  ],
  equations: [
    { label: 'Equation of motion', tex: 'm\\frac{d\\vec v}{dt} = q\\left(\\vec E + \\vec v\\times\\vec B\\right)' },
    { label: 'Cyclotron frequency and Larmor radius', tex: '\\omega_c = \\frac{|q|B}{m}, \\qquad T_c = \\frac{2\\pi m}{|q|B}, \\qquad r_L = \\frac{m v_\\perp}{|q|B}' },
    { label: 'E × B drift', tex: '\\vec v_d = \\frac{\\vec E\\times\\vec B}{B^2}, \\qquad |\\vec v_d| = \\frac{E}{B}' },
    { label: 'Exact solution (drift frame)', tex: '\\vec v(t) = \\vec v_d + \\mathsf R(-\\omega_c t)\\,(\\vec v_0 - \\vec v_d), \\qquad \\omega_c = \\frac{qB}{m}' },
    { label: 'Work–energy', tex: '\\frac{dE_k}{dt} = q\\,\\vec E\\cdot\\vec v \\qquad (\\vec v\\times\\vec B\\text{ does no work})' },
  ],
  assumptions: [
    'Uniform, static fields; $\\vec B$ perpendicular to the plane of motion.',
    'Non-relativistic mechanics ($v \\ll c$); radiation (synchrotron losses) neglected.',
    'A single particle: no interaction with other charges, no self-field.',
    'Exact analytical solution; the Boris pusher serves as an independent numerical check.',
  ],
  experiments: [
    { title: 'Pure gyration', steps: 'Switch the electric field off.', observe: 'A closed circle; the speed and kinetic energy remain exactly constant.', preset: { Ex: 0, Ey: 0 } },
    { title: 'Speed does not change the period', steps: 'Double the speed without electric field.', observe: 'The radius doubles but the period $T_c$ stays the same — the principle of the cyclotron accelerator.', preset: { Ex: 0, Ey: 0, speed: 4000 } },
    { title: 'Charge sign', steps: 'Compare electron and positron.', observe: 'They gyrate in opposite directions but drift in the same direction.', preset: { particle: 'positron' } },
    { title: 'Cycloid', steps: 'Start from rest-like speed with $E_y = 500$ V/m.', observe: 'When $v_0 \\approx v_d$ the particle drifts in a straight line (velocity selector, $v = E/B$). Away from it, loops or cusps appear.', preset: { speed: 500, Ey: 500, Bz: 1, angle: 0 } },
    { title: 'Mass spectrometer', steps: 'Compare a proton and an alpha particle at the same speed in 50 mT.', observe: 'The alpha particle ($m/q$ twice as large) gyrates on a circle twice as big — the basis of mass spectrometry.', preset: { particle: 'proton', Ex: 0, Ey: 0, Bz: 50, speed: 1000 } },
  ],
  insights: [
    { title: 'Velocity selector', body: 'Crossed fields only let particles with $v = E/B$ pass undeflected, whatever their mass or charge.' },
    { title: 'Auroras and radiation belts', body: 'Charged particles from the Sun spiral along Earth’s magnetic field lines and are trapped in the Van Allen belts — gyration on a planetary scale.' },
    { title: 'The hodograph', body: 'Plot $v_y$ against $v_x$: the velocity runs around a circle of radius $v_\\perp$ centred on the drift velocity — a compact picture of the whole motion.' },
  ],
};
