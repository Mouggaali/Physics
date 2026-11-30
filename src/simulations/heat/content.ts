import type { EduContent, ParamGroup } from '@/components/sim/types';
import { MATERIALS, type HeatParams } from '@/physics/heat';

export const HEAT_GROUPS: ParamGroup<HeatParams>[] = [
  {
    title: 'Rod',
    params: [
      {
        kind: 'select',
        key: 'material',
        label: 'Material',
        description: 'Sets conductivity $k$, density $\\rho$ and specific heat $c$, and with them the thermal diffusivity $\\alpha = k/\\rho c$.',
        options: Object.entries(MATERIALS).map(([value, m]) => ({ value, label: m.label })),
      },
      { kind: 'number', key: 'length', label: 'Length', symbol: 'L', unit: 'cm', min: 1, max: 200, step: 1, description: 'Length of the rod. Diffusion times grow with $L^2$.' },
    ],
  },
  {
    title: 'Boundaries',
    params: [
      {
        kind: 'select',
        key: 'left',
        label: 'Left end',
        description: 'Fixed temperature (in contact with a large reservoir) or insulated (no heat flux).',
        options: [
          { value: 'fixed', label: 'Fixed temperature' },
          { value: 'insulated', label: 'Insulated' },
        ],
      },
      { kind: 'number', key: 'TL', label: 'Left temperature', symbol: 'T_L', unit: '°C', min: -50, max: 500, step: 1, visible: (p) => p.left === 'fixed', description: 'Temperature imposed at $x = 0$.' },
      {
        kind: 'select',
        key: 'right',
        label: 'Right end',
        description: 'Fixed temperature, insulated, or convection to the surroundings: $-k\\,\\partial T/\\partial x = h\\,(T - T_\\infty)$.',
        options: [
          { value: 'fixed', label: 'Fixed temperature' },
          { value: 'insulated', label: 'Insulated' },
          { value: 'convection', label: 'Convection' },
        ],
      },
      { kind: 'number', key: 'TR', label: 'Right temperature', symbol: 'T_R', unit: '°C', min: -50, max: 500, step: 1, visible: (p) => p.right === 'fixed', description: 'Temperature imposed at $x = L$.' },
      { kind: 'number', key: 'Tinf', label: 'Ambient temperature', symbol: 'T_\\infty', unit: '°C', min: -50, max: 500, step: 1, visible: (p) => p.right === 'convection', description: 'Temperature of the surrounding fluid.' },
      { kind: 'number', key: 'h', label: 'Heat transfer coefficient', symbol: 'h', unit: 'W/(m²·K)', min: 0.1, max: 10000, step: 0.1, visible: (p) => p.right === 'convection', description: 'Typical values: still air 5–25, forced air 25–250, water 500–10 000.' },
    ],
  },
  {
    title: 'Initial state',
    params: [
      {
        kind: 'select',
        key: 'profile',
        label: 'Initial profile',
        description: 'Uniform temperature, a hot spot in the middle fifth of the rod, or a linear gradient.',
        options: [
          { value: 'uniform', label: 'Uniform' },
          { value: 'hot-spot', label: 'Hot spot' },
          { value: 'linear', label: 'Linear gradient' },
        ],
      },
      { kind: 'number', key: 'T0', label: 'Initial temperature', symbol: 'T_0', unit: '°C', min: -50, max: 500, step: 1, description: 'Initial temperature of the rod (at the left end for the linear profile).' },
      { kind: 'number', key: 'Thot', label: 'Hot-spot / far-end temperature', symbol: 'T_1', unit: '°C', min: -50, max: 1000, step: 1, visible: (p) => p.profile !== 'uniform', description: 'Temperature of the hot spot, or at $x = L$ for the linear profile.' },
    ],
  },
  {
    title: 'Numerics',
    params: [
      {
        kind: 'select',
        key: 'scheme',
        label: 'Time scheme',
        description: 'Explicit (FTCS): cheap but stable only for $r \\le \\tfrac12$. Crank–Nicolson: second order, unconditionally stable. Implicit (BTCS): first order, unconditionally stable and non-oscillatory.',
        options: [
          { value: 'crank-nicolson', label: 'Crank–Nicolson' },
          { value: 'implicit', label: 'Implicit (BTCS)' },
          { value: 'explicit', label: 'Explicit (FTCS)' },
        ],
      },
      { kind: 'number', key: 'nodes', label: 'Grid intervals', symbol: 'N', unit: '', min: 4, max: 200, step: 1, description: 'Number of intervals; $\\Delta x = L/N$.' },
      { kind: 'number', key: 'r', label: 'Mesh Fourier number', symbol: 'r', unit: '', min: 0.05, max: 100, step: 0.05, description: '$r = \\alpha\\,\\Delta t/\\Delta x^2$ sets the time step. The explicit scheme needs $r \\le \\tfrac12$.' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 'min', min: 0.1, max: 2000, step: 0.1, description: 'Length of the computed time window.' },
    ],
  },
];

export const HEAT_EDU: EduContent<HeatParams> = {
  theory: [
    {
      title: 'Fourier’s law and the heat equation',
      paragraphs: [
        'Heat flows from hot to cold at a rate proportional to the temperature gradient: **Fourier’s law** $q = -k\\,\\partial T/\\partial x$. Combining it with the energy balance of a thin slice, $\\rho c\\,\\partial T/\\partial t = -\\partial q/\\partial x$, gives the heat (diffusion) equation $\\partial T/\\partial t = \\alpha\\,\\partial^2 T/\\partial x^2$.',
        'The **thermal diffusivity** $\\alpha = k/\\rho c$ measures how quickly temperature changes spread. Copper ($\\alpha \\approx 117$ mm²/s) evens out hundreds of times faster than glass or wood.',
      ],
    },
    {
      title: 'Diffusion time and the √t law',
      paragraphs: [
        'A temperature change penetrates a distance of order $\\sqrt{\\alpha t}$. Doubling the length of a rod therefore makes it take **four times** as long to warm up: the natural time scale is $L^2/\\alpha$.',
        'The exact solution is a sum of decaying modes $X_n(x)\\,e^{-\\alpha\\lambda_n^2 t}$. Short-wavelength modes (large $\\lambda_n$) die out first, which is why sharp features smooth out quickly and only the slowest mode remains at late times.',
      ],
    },
    {
      title: 'Boundary conditions and the Biot number',
      paragraphs: [
        'A fixed temperature models contact with a large reservoir; an insulated end has zero gradient. At a convective end the heat conducted to the surface is carried away by the surrounding fluid: $-k\\,\\partial T/\\partial x = h\\,(T - T_\\infty)$.',
        'The **Biot number** $\\mathrm{Bi} = hL/k$ compares the resistance inside the rod with the resistance at the surface. For $\\mathrm{Bi} \\ll 1$ the rod is nearly isothermal (lumped capacitance); for $\\mathrm{Bi} \\gg 1$ the surface simply takes the ambient temperature.',
      ],
    },
    {
      title: 'Finite differences and stability',
      paragraphs: [
        'The rod is divided into $N$ intervals and $\\partial^2 T/\\partial x^2$ is replaced by $(T_{j+1} - 2T_j + T_{j-1})/\\Delta x^2$. The θ-scheme then advances in time: explicit (θ = 0), Crank–Nicolson (θ = ½) or implicit (θ = 1).',
        'The explicit scheme is only stable when the **mesh Fourier number** $r = \\alpha\\Delta t/\\Delta x^2 \\le \\tfrac12$ (stricter with convection). Above that, the shortest wave on the grid is amplified by $|1 - 4r| > 1$ each step and the solution explodes. Implicit schemes are stable for any $r$ but need a tridiagonal solve per step (Thomas algorithm).',
        'Every run is checked against the exact eigenfunction series, and the discrete heat balance (stored = in − out) is verified to round-off.',
      ],
    },
  ],
  equations: [
    { label: 'Heat equation', tex: '\\frac{\\partial T}{\\partial t} = \\alpha\\frac{\\partial^2 T}{\\partial x^2}, \\qquad \\alpha = \\frac{k}{\\rho c}' },
    { label: 'Fourier’s law', tex: 'q = -k\\frac{\\partial T}{\\partial x} \\quad [\\mathrm{W/m^2}]' },
    { label: 'Convective boundary', tex: '-k\\left.\\frac{\\partial T}{\\partial x}\\right|_{x=L} = h\\,\\big(T(L) - T_\\infty\\big), \\qquad \\mathrm{Bi} = \\frac{hL}{k}' },
    { label: 'Exact solution', tex: 'T(x,t) = T_s(x) + \\sum_{n} b_n X_n(x)\\,e^{-\\alpha\\lambda_n^2 t}, \\qquad b_n = \\frac{\\int_0^L (T_0 - T_s)X_n\\,dx}{\\int_0^L X_n^2\\,dx}' },
    { label: 'θ-scheme', tex: '\\frac{T_j^{n+1} - T_j^n}{\\Delta t} = \\frac{\\alpha}{\\Delta x^2}\\Big[\\theta\\,\\delta^2 T^{n+1} + (1-\\theta)\\,\\delta^2 T^{n}\\Big]_j' },
    { label: 'Explicit stability', tex: 'r = \\frac{\\alpha\\,\\Delta t}{\\Delta x^2} \\le \\frac12 \\quad\\left(\\le \\frac{1}{2 + 2h\\Delta x/k}\\text{ with convection}\\right)' },
  ],
  assumptions: [
    'One-dimensional conduction: the lateral surface of the rod is perfectly insulated.',
    'Constant material properties (independent of temperature), no internal heat sources.',
    'Ideal boundaries: fixed temperatures are held exactly, the convection coefficient $h$ is constant.',
    'Numerical: second-order finite differences in space, θ-scheme in time; validated against the exact series solution (400 modes).',
  ],
  experiments: [
    {
      title: 'Copper versus glass',
      steps: 'Heat one end of a 10 cm rod for 2 min. Pin the run, then switch the material to glass.',
      observe: 'The copper rod is almost at steady state; in glass the heat has barely penetrated a few millimetres. Their diffusivities differ by a factor of about 250.',
      preset: { material: 'copper', length: 10, left: 'fixed', right: 'insulated', TL: 100, profile: 'uniform', T0: 20, duration: 2 },
    },
    {
      title: 'The L² law',
      steps: 'Note the slowest time constant $\\tau_1$, then double the length.',
      observe: '$\\tau_1$ grows by a factor of four: diffusion times scale with the square of the distance.',
      preset: { material: 'steel', length: 10, left: 'fixed', right: 'fixed', TL: 100, TR: 20, profile: 'uniform', T0: 20, duration: 15 },
    },
    {
      title: 'Explicit instability',
      steps: 'Choose the explicit scheme and raise $r$ just above 0.5.',
      observe: 'A saw-tooth pattern grows from the grid scale and the solution blows up — the famous von Neumann stability limit. Crank–Nicolson with the same $r$ stays well-behaved.',
      preset: { scheme: 'explicit', r: 0.55, profile: 'hot-spot', T0: 20, Thot: 200, left: 'fixed', right: 'fixed', TL: 20, TR: 20, material: 'steel', length: 20, duration: 20, nodes: 40 },
    },
    {
      title: 'Crank–Nicolson ringing',
      steps: 'Hot spot with Crank–Nicolson at $r = 20$, then switch to the implicit scheme.',
      observe: 'Crank–Nicolson stays bounded but the hot spot rings in a slowly decaying zig-zag; the implicit scheme damps it smoothly (at the cost of first-order accuracy). Compare the numerical error chart.',
      preset: { scheme: 'crank-nicolson', r: 20, profile: 'hot-spot', T0: 20, Thot: 200, left: 'insulated', right: 'insulated', material: 'aluminium', length: 30, duration: 10, nodes: 60 },
    },
    {
      title: 'Cooling fin',
      steps: 'Fixed hot base, convection at the tip. Vary $h$ from 5 (still air) to 5000 (water).',
      observe: 'At small Biot number the whole rod stays hot; at large Biot number the tip approaches $T_\\infty$ and the steady heat flux rises.',
      preset: { material: 'aluminium', length: 30, left: 'fixed', right: 'convection', TL: 100, Tinf: 20, h: 5000, profile: 'uniform', T0: 20, duration: 30 },
    },
  ],
  insights: [
    { title: 'Why metal feels cold', body: 'A metal and a wooden bench at the same temperature feel different because metal conducts heat away from your hand much faster — what you sense is the heat flux, not the temperature.' },
    { title: 'Cellars and permafrost', body: 'The yearly temperature wave penetrates soil only a few metres ($\\sqrt{\\alpha t}$ with $t$ = 1 year) and arrives months late — which is why cellars are cool in summer and frost-free in winter.' },
    { title: 'The same equation everywhere', body: 'The heat equation also describes diffusion of dye in water, neutrons in a reactor, and even the pricing of options (Black–Scholes reduces to it).' },
  ],
};
