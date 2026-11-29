import type { ParamGroup, EduContent } from '@/components/sim/types';
import type { ProjectileParams } from '@/physics/projectile';

const drag = (p: ProjectileParams) => p.drag;

export const PROJECTILE_GROUPS: ParamGroup<ProjectileParams>[] = [
  {
    title: 'Launch',
    params: [
      { kind: 'number', key: 'v0', label: 'Initial speed', symbol: 'v_0', unit: 'm/s', min: 0.5, max: 150, step: 0.5, description: 'Magnitude of the launch velocity.' },
      { kind: 'number', key: 'angleDeg', label: 'Launch angle', symbol: '\\theta', unit: '°', min: 0, max: 90, step: 0.5, description: 'Angle of the launch velocity above the horizontal.' },
      { kind: 'number', key: 'h0', label: 'Launch height', symbol: 'h_0', unit: 'm', min: 0, max: 100, step: 0.5, description: 'Height of the launch point above the (flat) ground.' },
    ],
  },
  {
    title: 'Body',
    params: [
      { kind: 'number', key: 'mass', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.01, max: 20, step: 0.01, description: 'Mass of the projectile. Only matters when air resistance is on: the drag deceleration scales with $1/m$.' },
      { kind: 'number', key: 'cd', label: 'Drag coefficient', symbol: 'C_d', unit: '', min: 0.05, max: 1.5, step: 0.01, visible: drag, description: 'Dimensionless shape factor. A smooth sphere has $C_d \\approx 0.47$ for $10^3 < Re < 2\\cdot10^5$.' },
      { kind: 'number', key: 'diameter', label: 'Diameter', symbol: 'd', unit: 'm', min: 0.01, max: 1, step: 0.005, visible: drag, description: 'Diameter of the body; the frontal area is $A = \\pi d^2/4$.' },
    ],
  },
  {
    title: 'Environment',
    params: [
      { kind: 'number', key: 'g', label: 'Gravity', symbol: 'g', unit: 'm/s²', min: 0.5, max: 30, step: 0.01, description: 'Gravitational acceleration. Earth 9.81, Moon 1.62, Mars 3.71, Jupiter 24.8 m/s².' },
      { kind: 'toggle', key: 'drag', label: 'Air resistance', description: 'Quadratic drag $F_d = \\tfrac12\\rho C_d A v^2$, opposite to the velocity.' },
      { kind: 'number', key: 'rho', label: 'Air density', symbol: '\\rho', unit: 'kg/m³', min: 0.01, max: 1.5, step: 0.005, visible: drag, description: 'Density of the surrounding air. 1.225 kg/m³ at sea level and 15 °C.' },
    ],
  },
];

export const PROJECTILE_EDU: EduContent<ProjectileParams> = {
  theory: [
    {
      title: 'Independent horizontal and vertical motion',
      paragraphs: [
        'Without air resistance the only force is gravity, which acts vertically. The horizontal velocity $v_x = v_0\\cos\\theta$ therefore stays constant, while the vertical velocity decreases linearly at rate $g$. The combination of uniform and uniformly accelerated motion produces a **parabola**.',
        'All bodies follow the same path regardless of mass — gravitational and inertial mass are equal, so the mass cancels from Newton’s second law.',
      ],
    },
    {
      title: 'Air resistance',
      paragraphs: [
        'At everyday speeds, the drag on a bluff body is approximately quadratic in the speed and points opposite to the velocity: $\\vec F_d = -k|\\vec v|\\,\\vec v$ with $k = \\tfrac12\\rho C_d A$. Because the drag depends on the **total** speed, the horizontal and vertical motions are now coupled and no closed-form solution exists — the equations are integrated numerically with the 4th-order Runge–Kutta method (RK4).',
        'The deceleration $k v^2/m$ is larger for light, large bodies. A falling body approaches the **terminal speed** $v_t = \\sqrt{mg/k}$ at which drag balances weight.',
      ],
    },
  ],
  equations: [
    { label: 'Equation of motion', tex: 'm\\,\\ddot{\\vec r} = -m g\\,\\hat{y} \\;-\\; \\tfrac12 \\rho C_d A\\,|\\dot{\\vec r}|\\,\\dot{\\vec r}', note: 'The drag term is omitted in vacuum.' },
    { label: 'Vacuum trajectory', tex: 'x(t) = v_0\\cos\\theta\\,t, \\qquad y(t) = h_0 + v_0\\sin\\theta\\,t - \\tfrac12 g t^2' },
    { label: 'Flight time (vacuum)', tex: 'T = \\frac{v_0\\sin\\theta + \\sqrt{v_0^2\\sin^2\\theta + 2 g h_0}}{g}' },
    { label: 'Range and apex (vacuum, h₀ = 0)', tex: 'R = \\frac{v_0^2 \\sin 2\\theta}{g}, \\qquad H = \\frac{v_0^2\\sin^2\\theta}{2g}' },
    { label: 'Terminal speed', tex: 'v_t = \\sqrt{\\frac{2 m g}{\\rho C_d A}}' },
    { label: 'Reynolds number', tex: 'Re = \\frac{\\rho v d}{\\mu}', note: 'Used to check whether a constant $C_d$ is a reasonable assumption ($\\mu = 1.81\\cdot10^{-5}$ Pa·s for air).' },
  ],
  assumptions: [
    'Point mass: no rotation, so no Magnus lift from spin.',
    'Uniform gravity $g$ and flat, non-rotating ground (no Coriolis effect).',
    'Still air with constant density; no wind.',
    'Constant drag coefficient $C_d$ — valid for subsonic speeds and moderate Reynolds numbers.',
    'Vacuum results are **exact**; drag results use RK4 with $\\Delta t \\le 1$ ms and linear interpolation of the impact point.',
  ],
  experiments: [
    {
      title: 'Complementary angles',
      steps: 'Without drag, compare the range at 30° and 60°, then at 20° and 70°.',
      observe: 'Complementary angles give the same range because $\\sin 2\\theta = \\sin(180° - 2\\theta)$, but very different heights and flight times.',
      preset: { angleDeg: 30, drag: false },
    },
    {
      title: 'The optimum angle with drag',
      steps: 'Enable air resistance at $v_0 = 40$ m/s and open the “Range vs angle” chart.',
      observe: 'The optimum drops below 45°: a flatter shot spends less time in the air, so drag has less time to act.',
      preset: { v0: 40, drag: true },
    },
    {
      title: 'Feather vs. stone',
      steps: 'With drag on, compare a mass of 0.05 kg with 5 kg at the same diameter.',
      observe: 'In air the light body falls short; switch drag off and both follow the identical parabola.',
      preset: { drag: true, mass: 0.05, v0: 35 },
    },
    {
      title: 'Throwing on the Moon',
      steps: 'Set $g = 1.62$ m/s² (no atmosphere, so leave drag off).',
      observe: 'Range and height scale with $1/g$: the same throw goes about 6× further.',
      preset: { g: 1.62, drag: false, v0: 20 },
    },
    {
      title: 'Launching from a cliff',
      steps: 'Set the launch height to 50 m and vary the angle.',
      observe: 'With $h_0 > 0$ the optimum vacuum angle is smaller than 45°.',
      preset: { h0: 50, angleDeg: 35, drag: false },
    },
  ],
  insights: [
    { title: 'Velocity at the apex is not zero', body: 'At the highest point only the vertical component vanishes; the speed equals $v_0\\cos\\theta$. The acceleration vector (rose) stays exactly vertical in vacuum during the whole flight.' },
    { title: 'Asymmetric flight with drag', body: 'With drag the descent is steeper than the ascent and takes longer: the apex moves past the midpoint of the range, and the impact speed is lower than the launch speed.' },
    { title: 'Why the mass only matters in air', body: 'Gravity scales with $m$, so the acceleration $g$ is mass-independent. Drag does **not** scale with $m$, so its deceleration $kv^2/m$ is largest for light bodies.' },
  ],
};
