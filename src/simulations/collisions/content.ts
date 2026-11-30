import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { CollisionParams } from '@/physics/collisions';

const is1d = (p: CollisionParams) => p.mode === '1d';
const is2d = (p: CollisionParams) => p.mode === '2d';
const nOf = (p: CollisionParams) => Number(p.count);

export const COLLISION_GROUPS: ParamGroup<CollisionParams>[] = [
  {
    title: 'Set-up',
    params: [
      {
        kind: 'select',
        key: 'mode',
        label: 'Geometry',
        description: '1-D: carts on a straight frictionless track (head-on collisions). 2-D: discs on a frictionless table (oblique collisions).',
        options: [
          { value: '1d', label: '1-D track' },
          { value: '2d', label: '2-D table' },
        ],
      },
      {
        kind: 'select',
        key: 'count',
        label: 'Number of carts',
        visible: is1d,
        description: 'Two to four carts, placed 2.5 m apart.',
        options: [
          { value: '2', label: 'Two' },
          { value: '3', label: 'Three' },
          { value: '4', label: 'Four' },
        ],
      },
      { kind: 'number', key: 'e', label: 'Restitution coefficient', symbol: 'e', unit: '', min: 0, max: 1, step: 0.01, description: 'Ratio of separation to approach speed along the line of impact. 1 = perfectly elastic, 0 = perfectly inelastic (bodies move together).' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 1, max: 30, step: 0.5, description: 'Length of the time window.' },
    ],
  },
  {
    title: 'Carts (1-D)',
    params: [
      ...[1, 2, 3, 4].flatMap((i) => [
        { kind: 'number' as const, key: `m${i}` as keyof CollisionParams & string, label: `Mass ${i}`, symbol: `m_${i}`, unit: 'kg', min: 0.1, max: 10, step: 0.1, visible: (p: CollisionParams) => is1d(p) && nOf(p) >= i, description: `Mass of cart ${i}; its size grows with $\\sqrt[3]{m}$.` },
        { kind: 'number' as const, key: `v${i}` as keyof CollisionParams & string, label: `Velocity ${i}`, symbol: `u_${i}`, unit: 'm/s', min: -5, max: 5, step: 0.05, visible: (p: CollisionParams) => is1d(p) && nOf(p) >= i, description: `Initial velocity of cart ${i} (positive = to the right).` },
      ]),
    ],
  },
  {
    title: 'Discs (2-D)',
    params: [
      { kind: 'number', key: 'm1', label: 'Mass 1', symbol: 'm_1', unit: 'kg', min: 0.1, max: 10, step: 0.1, visible: is2d, description: 'Mass of disc 1 (moving to the right).' },
      { kind: 'number', key: 'v1', label: 'Speed 1', symbol: 'u_1', unit: 'm/s', min: 0, max: 5, step: 0.05, visible: is2d, description: 'Speed of disc 1, directed along $+x$.' },
      { kind: 'number', key: 'm2', label: 'Mass 2', symbol: 'm_2', unit: 'kg', min: 0.1, max: 10, step: 0.1, visible: is2d, description: 'Mass of disc 2.' },
      { kind: 'number', key: 'v2', label: 'Speed 2', symbol: 'u_2', unit: 'm/s', min: 0, max: 5, step: 0.05, visible: is2d, description: 'Speed of disc 2.' },
      { kind: 'number', key: 'angle2', label: 'Direction 2', symbol: '\\alpha_2', unit: '°', min: -180, max: 180, step: 1, visible: is2d, description: 'Direction of disc 2’s velocity (180° = towards disc 1, head-on).' },
      { kind: 'number', key: 'offset', label: 'Impact parameter', symbol: 'b', unit: 'm', min: -1.5, max: 1.5, step: 0.01, visible: is2d, description: 'Perpendicular distance between the centre paths (collision direction). $b = 0$ is head-on; $|b| \\ge r_1 + r_2$ is a miss.' },
    ],
  },
];

export const COLLISION_EDU: EduContent<CollisionParams> = {
  theory: [
    {
      title: 'Conservation of momentum',
      paragraphs: [
        'During a collision the bodies exert equal and opposite forces on each other (Newton’s third law). With no external horizontal forces, the **total momentum** $\\sum m_i\\vec v_i$ is the same before and after — whatever the material. Equivalently, the centre of mass keeps moving at constant velocity (watch the ▲ marker).',
      ],
    },
    {
      title: 'Energy and the restitution coefficient',
      paragraphs: [
        'Kinetic energy is only conserved in a **perfectly elastic** collision ($e = 1$). The coefficient of restitution $e$ relates the relative normal velocity after impact to that before: $v_{n,after} = -e\\,v_{n,before}$. The lost kinetic energy, $\\tfrac12\\mu(1-e^2)v_{n}^2$ with reduced mass $\\mu$, becomes heat, sound and permanent deformation.',
        'For $e = 0$ the bodies stick together (perfectly inelastic). This loses the most kinetic energy that momentum conservation allows: only the kinetic energy of the centre-of-mass motion remains.',
      ],
    },
    {
      title: 'Oblique collisions',
      paragraphs: [
        'For smooth discs the impulsive force acts along the **line of centres** at contact. The velocity components along that line obey the 1-D rules; the tangential components are unchanged. The impact parameter $b$ (offset between the paths) therefore sets the deflection angle.',
      ],
    },
    {
      title: 'Numerical method',
      paragraphs: [
        'The simulation is **event-driven** and exact: between collisions every body moves uniformly, so the next contact time is the root of a quadratic equation. No time-stepping error accumulates; momentum is conserved to machine precision.',
      ],
    },
  ],
  equations: [
    { label: 'Momentum conservation', tex: '\\sum_i m_i\\vec u_i = \\sum_i m_i\\vec v_i' },
    { label: 'Restitution (Newton’s law of impact)', tex: '(\\vec v_2 - \\vec v_1)\\cdot\\hat n = -e\\,(\\vec u_2 - \\vec u_1)\\cdot\\hat n' },
    { label: 'Impulse along the line of centres', tex: 'J = -\\frac{(1+e)\\,(\\vec u_2-\\vec u_1)\\cdot\\hat n}{1/m_1 + 1/m_2}, \\qquad \\vec v_{1,2} = \\vec u_{1,2} \\mp \\frac{J}{m_{1,2}}\\hat n' },
    { label: '1-D final velocities', tex: 'v_1 = \\frac{m_1u_1 + m_2u_2 + m_2e(u_2-u_1)}{m_1+m_2}, \\qquad v_2 = \\frac{m_1u_1 + m_2u_2 + m_1e(u_1-u_2)}{m_1+m_2}' },
    { label: 'Kinetic energy loss', tex: '\\Delta E_k = \\tfrac12\\,\\frac{m_1m_2}{m_1+m_2}\\,(1-e^2)\\,v_{n,rel}^2' },
  ],
  assumptions: [
    'Rigid bodies; contact lasts an instant (impulsive forces), no friction between the bodies or with the ground.',
    'Constant restitution coefficient $e$, independent of impact speed.',
    'Discs do not rotate (frictionless contact cannot change their spin).',
    'Exact event-driven solution; no time-step errors.',
  ],
  experiments: [
    { title: "Newton's cradle", steps: 'Three equal carts, the first moving, the others at rest, $e = 1$.', observe: 'The velocity is passed along the chain: the last cart leaves with the full speed, the others stop.', preset: { mode: '1d', count: '3', m1: 1, m2: 1, m3: 1, v1: 2, v2: 0, v3: 0, e: 1 } },
    { title: 'Sticky collision', steps: 'Two carts with $e = 0$.', observe: 'They move together at $v_{cm}$; check the lost kinetic energy against $\\tfrac12\\mu v_{rel}^2$.', preset: { mode: '1d', count: '2', e: 0 } },
    { title: 'Heavy hits light', steps: '$m_1 = 10$ kg at 2 m/s hits $m_2 = 0.5$ kg at rest, elastic.', observe: 'The light cart leaves at almost $2u_1$; the heavy one barely slows down.', preset: { mode: '1d', count: '2', m1: 10, m2: 0.5, v1: 2, v2: 0, e: 1 } },
    { title: 'Billiards', steps: 'Equal discs, one at rest, elastic, $b = 0.3$ m.', observe: 'After impact the discs move at right angles to each other.', preset: { mode: '2d', m1: 1, m2: 1, v1: 2, v2: 0, offset: 0.3, e: 1 } },
  ],
  insights: [
    { title: 'Momentum vs energy', body: 'Momentum is always conserved in a collision; kinetic energy only if it is elastic. Momentum is a vector — opposite velocities can cancel — energy is a scalar and cannot.' },
    { title: 'Centre-of-mass frame', body: 'Seen from the centre of mass, the total momentum is zero: in an elastic collision each body simply reverses its velocity component along the line of impact.' },
    { title: 'Why crumple zones help', body: 'Cars are designed for low restitution: the kinetic energy is absorbed by deformation over a longer time, which lowers the peak force on the occupants.' },
  ],
};
