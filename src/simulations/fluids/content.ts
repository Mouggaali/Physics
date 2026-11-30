import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { VenturiParams } from '@/physics/fluids';

export const VENTURI_GROUPS: ParamGroup<VenturiParams>[] = [
  {
    title: 'Fluid',
    params: [
      {
        kind: 'select',
        key: 'fluid',
        label: 'Fluid',
        description: 'Density, viscosity and vapour pressure of the fluid.',
        options: [
          { value: 'water', label: 'Water' },
          { value: 'air', label: 'Air' },
          { value: 'oil', label: 'Oil' },
        ],
      },
      { kind: 'number', key: 'v1', label: 'Inlet velocity', symbol: 'v_1', unit: 'm/s', min: 0.1, max: 30, step: 0.05, description: 'Mean flow velocity in the inlet section. Sets the volume flow rate $Q = A_1v_1$.' },
      { kind: 'number', key: 'p1', label: 'Inlet pressure', symbol: 'p_1', unit: 'kPa', min: 20, max: 1000, step: 1, description: 'Absolute static pressure at the inlet (atmospheric ≈ 101.3 kPa).' },
    ],
  },
  {
    title: 'Geometry',
    params: [
      { kind: 'number', key: 'D1', label: 'Inlet diameter', symbol: 'D_1', unit: 'cm', min: 2, max: 30, step: 0.1, description: 'Diameter of the inlet and outlet pipe.' },
      { kind: 'number', key: 'D2', label: 'Throat diameter', symbol: 'D_2', unit: 'cm', min: 0.5, max: 30, step: 0.1, description: 'Diameter of the narrowest section (clamped to $D_1$).' },
      { kind: 'number', key: 'dz', label: 'Throat elevation', symbol: '\\Delta z', unit: 'm', min: -3, max: 3, step: 0.05, description: 'Height of the throat above the inlet (the tube bends up and back down).' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 5, max: 120, step: 1, description: 'Length of the animation.' },
    ],
  },
];

export const VENTURI_EDU: EduContent<VenturiParams> = {
  theory: [
    {
      title: 'Continuity',
      paragraphs: [
        'An incompressible fluid cannot pile up: the same volume per second must pass every cross-section, $Q = A_1v_1 = A_2v_2$. Where the tube narrows the fluid must **speed up**; halving the diameter quadruples the velocity.',
      ],
    },
    {
      title: 'Bernoulli’s equation',
      paragraphs: [
        'To accelerate a fluid parcel something must push it: the pressure behind it must be higher than in front. Energy conservation along a streamline gives Bernoulli’s equation $p + \\tfrac12\\rho v^2 + \\rho g z = $ constant. In the throat the velocity is high, so the **pressure is low** — not the other way around, as intuition often suggests.',
        'Dividing by $\\rho g$ gives **heads** (in metres of fluid): pressure head $p/\\rho g$, velocity head $v^2/2g$ and elevation $z$. Their sum, the total head, is constant for ideal flow — the energy line is flat.',
      ],
    },
    {
      title: 'The venturi meter',
      paragraphs: [
        'Measuring the pressure drop between inlet and throat gives the flow rate without any moving parts: $Q = A_2\\sqrt{2\\Delta p/\\rho(1-(A_2/A_1)^2)}$. The same suction effect drives carburettors, aspirators and the lift on a roof in a storm.',
      ],
    },
  ],
  equations: [
    { label: 'Continuity', tex: 'Q = A_1 v_1 = A_2 v_2, \\qquad A = \\frac{\\pi D^2}{4}' },
    { label: 'Bernoulli', tex: 'p_1 + \\tfrac12\\rho v_1^2 + \\rho g z_1 = p_2 + \\tfrac12\\rho v_2^2 + \\rho g z_2' },
    { label: 'Pressure drop at the throat', tex: '\\Delta p = p_1 - p_2 = \\tfrac12\\rho\\left(v_2^2 - v_1^2\\right) + \\rho g\\,\\Delta z' },
    { label: 'Venturi meter', tex: 'Q = A_2\\sqrt{\\frac{2\\,\\Delta p}{\\rho\\left(1 - (A_2/A_1)^2\\right)}}' },
    { label: 'Reynolds number', tex: 'Re = \\frac{\\rho v D}{\\mu}', note: 'Laminar below ≈ 2300, turbulent above ≈ 4000.' },
  ],
  assumptions: [
    'Steady, incompressible, inviscid flow; one-dimensional (uniform velocity over each cross-section).',
    'No friction losses, no separation in the diffuser — real venturis recover ≈ 85–95 % of the pressure drop.',
    'Gravity along −z; the tube centreline rises by $\\Delta z$ at the throat.',
    'All values are exact solutions of the continuity and Bernoulli equations.',
  ],
  experiments: [
    { title: 'Halve the diameter', steps: 'Compare $D_2 = D_1$ with $D_2 = D_1/2$.', observe: 'The velocity at the throat rises ×4 and the pressure drops by $\\tfrac12\\rho(v_2^2 - v_1^2)$.', preset: { D2: 5 } },
    { title: 'Cavitation', steps: 'Water at low inlet pressure and high speed.', observe: 'The throat pressure falls below the vapour pressure: bubbles would form — a warning appears.', preset: { p1: 110, v1: 4, D2: 4 } },
    { title: 'Air flow', steps: 'Switch to air at 10 m/s.', observe: 'Because air is ~800× lighter, the pressure difference is tiny (tens of Pa) for the same velocities.', preset: { fluid: 'air', v1: 10, p1: 101.3 } },
    { title: 'Uphill', steps: 'Raise the throat by 2 m.', observe: 'Pressure is also traded for height: the pressure head drops further while the total head stays constant.', preset: { dz: 2 } },
  ],
  insights: [
    { title: 'Fast means low pressure', body: 'The pressure is lowest where the fluid is fastest. That is why two ships sailing side by side are pulled together.' },
    { title: 'Energy, not force', body: 'Bernoulli’s equation is the work–energy theorem per unit volume: pressure work turns into kinetic or potential energy.' },
    { title: 'Where the model fails', body: 'Real flows lose energy to friction and turbulence; the total head then decreases along the pipe. Bernoulli still gives an excellent first estimate for short, smooth contractions.' },
  ],
};
