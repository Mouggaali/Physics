import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { OpticsParams } from '@/physics/optics';

const iface = (p: OpticsParams) => p.mode === 'interface';
const lens = (p: OpticsParams) => p.mode === 'lens';

export const OPTICS_GROUPS: ParamGroup<OpticsParams>[] = [
  {
    title: 'Experiment',
    params: [
      {
        kind: 'select',
        key: 'mode',
        label: 'Set-up',
        description: 'Interface: a light ray crossing the boundary between two media. Thin lens: image formation by a converging or diverging lens.',
        options: [
          { value: 'interface', label: 'Interface' },
          { value: 'lens', label: 'Thin lens' },
        ],
      },
    ],
  },
  {
    title: 'Interface',
    params: [
      { kind: 'number', key: 'n1', label: 'Index, medium 1', symbol: 'n_1', unit: '', min: 1, max: 2.5, step: 0.001, visible: iface, description: 'Refractive index of the upper medium (air 1.000, water 1.333, glass ≈ 1.5, diamond 2.42).' },
      { kind: 'number', key: 'n2', label: 'Index, medium 2', symbol: 'n_2', unit: '', min: 1, max: 2.5, step: 0.001, visible: iface, description: 'Refractive index of the lower medium.' },
      { kind: 'number', key: 'incidence', label: 'Angle of incidence', symbol: '\\theta_1', unit: '°', min: 0, max: 89.5, step: 0.5, visible: iface, description: 'Angle between the incoming ray and the normal to the interface.' },
      { kind: 'toggle', key: 'dispersion', label: 'Dispersion (white light)', visible: iface, description: 'Use a wavelength-dependent index $n(\\lambda) = A + B/\\lambda^2$ (Cauchy) and show red, green and blue rays.' },
    ],
  },
  {
    title: 'Thin lens',
    params: [
      { kind: 'number', key: 'focal', label: 'Focal length', symbol: 'f', unit: 'cm', min: -40, max: 40, step: 0.5, visible: lens, description: 'Positive: converging lens. Negative: diverging lens. (|f| < 1 cm is clamped.)' },
      { kind: 'number', key: 'objectDist', label: 'Object distance', symbol: 'd_o', unit: 'cm', min: 1, max: 120, step: 0.5, visible: lens, description: 'Distance from the object to the lens.' },
      { kind: 'number', key: 'objectHeight', label: 'Object height', symbol: 'h_o', unit: 'cm', min: 0.5, max: 10, step: 0.1, visible: lens, description: 'Height of the object arrow.' },
    ],
  },
];

export const OPTICS_EDU: EduContent<OpticsParams> = {
  theory: [
    {
      title: 'Refraction',
      paragraphs: [
        'Light travels more slowly in matter: $v = c/n$. When a wavefront hits an interface at an angle, one side slows down first and the front turns — the ray **bends towards the normal** when it enters a slower (optically denser) medium. Snell’s law $n_1\\sin\\theta_1 = n_2\\sin\\theta_2$ follows directly (and also from Fermat’s principle of least time).',
        'Going from dense to less dense, the refracted ray bends away from the normal. Beyond the **critical angle** $\\sin\\theta_c = n_2/n_1$ no refracted ray exists: **total internal reflection**, used in optical fibres and prism binoculars.',
      ],
    },
    {
      title: 'How much is reflected?',
      paragraphs: [
        'The **Fresnel equations** give the reflected fraction for light polarised perpendicular (s) and parallel (p) to the plane of incidence. At normal incidence on glass about 4 % is reflected. At the **Brewster angle** $\\tan\\theta_B = n_2/n_1$ the p-component is not reflected at all — the reason polarising sunglasses cut glare.',
      ],
    },
    {
      title: 'Lenses',
      paragraphs: [
        'A thin lens bends every ray so that rays from one object point meet again in one image point. Three **principal rays** are enough to construct the image: parallel → through the focus; through the centre → undeviated; through the front focus → parallel.',
        'If the rays really meet, the image is **real** (it can be projected on a screen) and inverted. If they only seem to come from a point, the image is **virtual** and upright — as in a magnifying glass.',
      ],
    },
  ],
  equations: [
    { label: 'Snell’s law', tex: 'n_1\\sin\\theta_1 = n_2\\sin\\theta_2' },
    { label: 'Critical and Brewster angle', tex: '\\sin\\theta_c = \\frac{n_2}{n_1}\\;(n_1>n_2), \\qquad \\tan\\theta_B = \\frac{n_2}{n_1}' },
    { label: 'Fresnel reflectances', tex: 'R_s = \\left(\\frac{n_1\\cos\\theta_1 - n_2\\cos\\theta_2}{n_1\\cos\\theta_1 + n_2\\cos\\theta_2}\\right)^2, \\quad R_p = \\left(\\frac{n_2\\cos\\theta_1 - n_1\\cos\\theta_2}{n_2\\cos\\theta_1 + n_1\\cos\\theta_2}\\right)^2' },
    { label: 'Thin-lens equation', tex: '\\frac{1}{f} = \\frac{1}{d_o} + \\frac{1}{d_i}, \\qquad m = \\frac{h_i}{h_o} = -\\frac{d_i}{d_o}', note: 'Real-is-positive convention: $d_i > 0$ real image behind the lens, $d_i < 0$ virtual image on the object side.' },
    { label: 'Cauchy dispersion', tex: 'n(\\lambda) = A + \\frac{B}{\\lambda^2}' },
  ],
  assumptions: [
    'Geometrical (ray) optics: features much larger than the wavelength, no diffraction.',
    'Flat, smooth interface between homogeneous, isotropic, non-absorbing media.',
    'Thin lens in air, paraxial rays (small angles to the axis), no aberrations.',
    'All results are exact closed-form expressions.',
  ],
  experiments: [
    { title: 'Into water', steps: 'Air ($n_1$ = 1) to water ($n_2$ = 1.333), vary the angle.', observe: 'The ray always bends towards the normal; at 90° incidence the refracted ray reaches the maximum angle of 48.6°.', preset: { mode: 'interface', n1: 1, n2: 1.333, incidence: 45 } },
    { title: 'Total internal reflection', steps: 'Glass to air ($n_1$ = 1.5, $n_2$ = 1), increase the angle past 41.8°.', observe: 'The refracted ray grazes the surface and disappears; the reflected ray takes all the light.', preset: { mode: 'interface', n1: 1.5, n2: 1, incidence: 45 } },
    { title: 'Brewster angle', steps: 'Air to glass at 56.3°.', observe: '$R_p$ drops to zero: reflected light is fully s-polarised.', preset: { mode: 'interface', n1: 1, n2: 1.5, incidence: 56.3 } },
    { title: 'Rainbow colours', steps: 'Switch on dispersion with a high-index glass at 60°.', observe: 'Blue light is refracted more than red — how a prism splits white light.', preset: { mode: 'interface', n1: 1, n2: 1.7, incidence: 60, dispersion: true } },
    { title: 'Camera vs magnifier', steps: 'Converging lens $f$ = 10 cm: object at 30 cm, then at 6 cm.', observe: 'Beyond $f$: real, inverted image. Inside $f$: virtual, upright, magnified image.', preset: { mode: 'lens', focal: 10, objectDist: 30 } },
  ],
  insights: [
    { title: 'Why a straw looks bent', body: 'Rays from the submerged part bend away from the normal as they leave the water; your eye traces them back along straight lines to a raised, virtual position.' },
    { title: 'Diamonds sparkle', body: 'With $n$ = 2.42 the critical angle is only 24°: light entering a cut diamond is trapped by repeated total internal reflection and leaves through the top.' },
    { title: '2f-2f imaging', body: 'An object at $2f$ forms a real, inverted image of the same size at $2f$ on the other side — the symmetric point of the lens equation.' },
  ],
};
