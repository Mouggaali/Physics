import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { OrbitParams } from '@/physics/orbit';

export const ORBIT_GROUPS: ParamGroup<OrbitParams>[] = [
  {
    title: 'Central body',
    params: [
      {
        kind: 'select',
        key: 'body',
        label: 'Body',
        description: 'Mass and radius of the attracting body (treated as a perfect sphere).',
        options: [
          { value: 'earth', label: 'Earth' },
          { value: 'moon', label: 'Moon' },
          { value: 'mars', label: 'Mars' },
          { value: 'jupiter', label: 'Jupiter' },
        ],
      },
    ],
  },
  {
    title: 'Initial state',
    params: [
      { kind: 'number', key: 'altitude', label: 'Altitude', symbol: 'h_0', unit: 'km', min: 0, max: 40000, step: 10, description: 'Height above the surface at $t = 0$.' },
      { kind: 'number', key: 'speed', label: 'Speed', symbol: 'v_0', unit: 'km/s', min: 0.1, max: 70, step: 0.01, description: 'Speed relative to the (non-rotating) centre of the body.' },
      { kind: 'number', key: 'flightAngle', label: 'Flight-path angle', symbol: '\\gamma_0', unit: '°', min: -80, max: 80, step: 0.5, description: 'Angle of the velocity above the local horizontal (0° = tangential).' },
    ],
  },
  {
    title: 'Simulation',
    params: [{ kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 'h', min: 0.1, max: 200, step: 0.1, description: 'Length of the computed time window.' }],
  },
];

export const ORBIT_EDU: EduContent<OrbitParams> = {
  theory: [
    {
      title: 'Newton’s cannonball',
      paragraphs: [
        'An orbit is a free fall that keeps missing the ground. Gravity $F = GMm/r^2$ always points to the centre; if the satellite moves sideways fast enough, the surface curves away as fast as it falls. At the **circular speed** $v_c = \\sqrt{GM/r}$ the distance stays constant.',
        'The satellite mass cancels, so only $\\mu = GM$ of the central body matters. The resulting path is always a **conic section**: circle, ellipse, parabola or hyperbola, depending only on the specific energy $\\varepsilon = v^2/2 - \\mu/r$.',
      ],
    },
    {
      title: 'Kepler’s three laws',
      paragraphs: [
        '**1.** Bound orbits are ellipses with the centre of mass of the body in one focus. **2.** The radius vector sweeps equal areas in equal times — a consequence of conservation of angular momentum $h = r v_t$, so the satellite is fastest at periapsis. **3.** $T^2 = 4\\pi^2 a^3/\\mu$: the period depends only on the semi-major axis.',
      ],
    },
    {
      title: 'Exact solution',
      paragraphs: [
        'The position on the conic at any time follows from **Kepler’s equation** $M = E - e\\sin E$, solved here with Newton iterations (hyperbolic and parabolic analogues for escape orbits). A fixed-step RK4 integration of $\\ddot{\\vec r} = -\\mu\\vec r/r^3$ is run alongside as an independent check.',
      ],
    },
  ],
  equations: [
    { label: 'Equation of motion', tex: '\\ddot{\\vec r} = -\\frac{\\mu}{r^3}\\,\\vec r, \\qquad \\mu = GM' },
    { label: 'Conserved quantities', tex: '\\varepsilon = \\frac{v^2}{2} - \\frac{\\mu}{r}, \\qquad h = |\\vec r\\times\\vec v|' },
    { label: 'Orbit equation', tex: 'r(\\nu) = \\frac{p}{1 + e\\cos\\nu}, \\qquad p = \\frac{h^2}{\\mu}, \\qquad e = \\sqrt{1 + \\frac{2\\varepsilon h^2}{\\mu^2}}' },
    { label: 'Semi-major axis and period', tex: 'a = -\\frac{\\mu}{2\\varepsilon}, \\qquad T = 2\\pi\\sqrt{\\frac{a^3}{\\mu}}' },
    { label: 'Kepler’s equation', tex: 'M = n(t - t_p) = E - e\\sin E, \\qquad \\tan\\frac{\\nu}{2} = \\sqrt{\\frac{1+e}{1-e}}\\tan\\frac{E}{2}' },
    { label: 'Circular and escape speed', tex: 'v_c = \\sqrt{\\frac{\\mu}{r}}, \\qquad v_{esc} = \\sqrt{\\frac{2\\mu}{r}} = \\sqrt2\\,v_c' },
  ],
  assumptions: [
    'Two-body problem: point-mass (spherical) central body, satellite mass negligible.',
    'No atmosphere, no other bodies, no oblateness; the central body does not rotate.',
    'Newtonian gravity (relativistic corrections are negligible here).',
    'Exact Kepler propagation; RK4 is only used as an independent check.',
  ],
  experiments: [
    { title: 'Circular low Earth orbit', steps: 'Launch tangentially at 400 km with $v_0 = 7.67$ km/s.', observe: 'The orbit is (nearly) circular with a period of about 92 minutes — like the ISS.', preset: { altitude: 400, speed: 7.67, flightAngle: 0, duration: 3 } },
    { title: 'Equal areas', steps: 'Use a strongly elliptic orbit ($v_0 = 10$ km/s) and switch on the equal-area wedges.', observe: 'Wedges swept in equal times have equal area: long and thin near apoapsis, short and wide near periapsis.', preset: { speed: 10, duration: 12 } },
    { title: 'Escape', steps: 'Increase $v_0$ to 10.85 km/s and beyond.', observe: 'At $v_{esc} = \\sqrt2\\,v_c$ the ellipse opens into a parabola; above it the path is a hyperbola and the energy is positive.', preset: { speed: 11.5, duration: 10 } },
    { title: 'Suborbital flight', steps: 'Launch at 5 km/s, 30° above the horizon.', observe: 'The ellipse intersects the surface: a ballistic missile or sounding-rocket trajectory.', preset: { speed: 5, flightAngle: 30, altitude: 0, duration: 1 } },
    { title: 'Same speed, other world', steps: 'Keep the speed and switch to the Moon.', observe: 'With $\\mu$ 81× smaller, 1.7 km/s already suffices for a low lunar orbit.', preset: { body: 'moon', altitude: 100, speed: 1.63, duration: 4 } },
  ],
  insights: [
    { title: 'Slower is higher', body: 'A higher circular orbit has a lower speed ($v_c\\propto r^{-1/2}$) but more total energy. To reach it you must first speed up — the orbital paradox behind rendezvous manoeuvres.' },
    { title: 'Kinetic vs potential', body: 'For a circular orbit $E_k = -\\tfrac12E_p$ (virial theorem). On an ellipse they trade back and forth while their sum stays constant.' },
    { title: 'Why geostationary is 35 786 km up', body: 'Kepler’s third law fixes $a$ for $T$ = 23 h 56 min (one sidereal day): $a$ ≈ 42 164 km from Earth’s centre.' },
  ],
};
