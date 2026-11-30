import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { DiffractionParams } from '@/physics/diffraction';

export const DIFFRACTION_GROUPS: ParamGroup<DiffractionParams>[] = [
  {
    title: 'Aperture',
    params: [
      {
        kind: 'select',
        key: 'aperture',
        label: 'Aperture',
        description: 'A single slit, Young’s double slit, a grating of N slits, or a circular hole.',
        options: [
          { value: 'single', label: 'Single slit' },
          { value: 'double', label: 'Double slit' },
          { value: 'grating', label: 'Grating' },
          { value: 'circular', label: 'Circular' },
        ],
      },
      { kind: 'number', key: 'width', label: 'Slit width / diameter', symbol: 'a', unit: 'µm', min: 0.5, max: 3000, step: 0.5, description: 'Width of each slit, or the diameter $D$ of the circular aperture.' },
      { kind: 'number', key: 'spacing', label: 'Slit spacing', symbol: 'd', unit: 'µm', min: 1, max: 5000, step: 1, visible: (p) => p.aperture === 'double' || p.aperture === 'grating', description: 'Centre-to-centre distance between neighbouring slits.' },
      { kind: 'number', key: 'slits', label: 'Number of slits', symbol: 'N', unit: '', min: 2, max: 100, step: 1, visible: (p) => p.aperture === 'grating', description: 'More slits make the principal maxima sharper and brighter.' },
    ],
  },
  {
    title: 'Light',
    params: [{ kind: 'number', key: 'wavelength', label: 'Wavelength', symbol: '\\lambda', unit: 'nm', min: 380, max: 750, step: 1, description: 'Visible light runs from violet (≈ 400 nm) to red (≈ 700 nm). The stage shows the matching colour.' }],
  },
  {
    title: 'Screen',
    params: [
      { kind: 'number', key: 'distance', label: 'Screen distance', symbol: 'z', unit: 'm', min: 0.001, max: 20, step: 0.001, description: 'Distance from the aperture to the screen. Close to the aperture the pattern is a Fresnel (near-field) pattern.' },
      { kind: 'number', key: 'screen', label: 'Screen half-width', symbol: 'X_{max}', unit: 'mm', min: 0.1, max: 500, step: 0.1, description: 'Half of the screen width shown (zoom).' },
      { kind: 'toggle', key: 'logScale', label: 'Logarithmic intensity', description: 'Reveals the faint side lobes, which are only a few percent of the central peak.' },
    ],
  },
];

export const DIFFRACTION_EDU: EduContent<DiffractionParams> = {
  theory: [
    {
      title: 'Huygens’ principle',
      paragraphs: [
        'Every point of a wavefront acts as a source of secondary wavelets; the wave further on is their superposition. Behind an aperture only the wavelets from the open part remain, and where they arrive with different path lengths they interfere. The light **bends around edges** and spreads by an angle of roughly $\\lambda/a$.',
        'The numerical model does exactly this: it samples the aperture densely and adds up $e^{ikr}$ from every sample point at every point of the screen, using the exact distance $r$.',
      ],
    },
    {
      title: 'Fraunhofer (far field)',
      paragraphs: [
        'Far from the aperture the rays to a screen point are practically parallel, and the path difference across the aperture is linear in $\\sin\\theta$. The integral then has a closed form: the pattern is the Fourier transform of the aperture.',
        'A slit of width $a$ gives the envelope $\\mathrm{sinc}^2\\beta$ with zeros at $a\\sin\\theta = m\\lambda$. $N$ slits at spacing $d$ multiply this envelope by the **array factor**, whose principal maxima sit at $d\\sin\\theta = m\\lambda$ and grow sharper as $N$ increases.',
      ],
    },
    {
      title: 'Fresnel (near field)',
      paragraphs: [
        'The far-field formula holds when the **Fresnel number** $N_F = (W/2)^2/\\lambda z$ is small. Closer to the aperture the curvature of the wavefronts matters: the shadow of a wide slit shows bright edges with fine fringes, and the centre of a circular hole alternates between bright and dark as $N_F$ passes through odd and even numbers of Fresnel zones.',
      ],
    },
    {
      title: 'Resolution',
      paragraphs: [
        'A circular aperture (a lens, a telescope mirror, your pupil) images a point as an **Airy disc** of angular radius $1.22\\,\\lambda/D$. Two stars closer than this blur together — the Rayleigh criterion. A grating separates two wavelengths in order $m$ when $\\lambda/\\Delta\\lambda < mN$.',
      ],
    },
  ],
  equations: [
    { label: 'Single slit', tex: 'I = I_0\\left(\\frac{\\sin\\beta}{\\beta}\\right)^2, \\qquad \\beta = \\frac{\\pi a\\sin\\theta}{\\lambda}' },
    { label: 'N slits', tex: 'I = I_0\\left(\\frac{\\sin\\beta}{\\beta}\\right)^2\\left(\\frac{\\sin N\\alpha}{N\\sin\\alpha}\\right)^2, \\qquad \\alpha = \\frac{\\pi d\\sin\\theta}{\\lambda}' },
    { label: 'Maxima and minima', tex: 'd\\sin\\theta = m\\lambda \\;\\text{(orders)}, \\qquad a\\sin\\theta = m\\lambda \\;\\text{(envelope zeros)}, \\qquad \\Delta X \\approx \\frac{\\lambda z}{d}' },
    { label: 'Circular aperture', tex: 'I = I_0\\left(\\frac{2J_1(x)}{x}\\right)^2, \\qquad x = \\frac{\\pi D\\sin\\theta}{\\lambda}, \\qquad \\theta_1 = 1.22\\,\\frac{\\lambda}{D}' },
    { label: 'Huygens–Fresnel', tex: 'U(X) \\propto \\int_{\\text{aperture}} \\frac{e^{ikr}}{\\sqrt r}\\,\\frac{z}{r}\\,d\\xi, \\qquad r = \\sqrt{z^2 + (X-\\xi)^2}' },
    { label: 'Fresnel number', tex: 'N_F = \\frac{(W/2)^2}{\\lambda z} \\ll 1 \\;\\Rightarrow\\; \\text{Fraunhofer}' },
  ],
  assumptions: [
    'Scalar diffraction: polarisation is ignored, which is accurate when the aperture is much wider than $\\lambda$.',
    'Monochromatic, coherent plane wave at normal incidence; infinitely thin, perfectly opaque screen.',
    'Slits are long compared with their width (2-D problem); the circular aperture uses the paraxial Fresnel integral.',
    'Intensities are normalised to the on-axis far-field intensity of the same aperture.',
  ],
  experiments: [
    { title: 'Young’s double slit', steps: 'Two narrow slits 0.2 mm apart, screen at 1 m.', observe: 'Evenly spaced fringes with $\\Delta X = \\lambda z/d \\approx 2.7$ mm, modulated by the broad single-slit envelope.', preset: { aperture: 'double', width: 20, spacing: 200, distance: 1, screen: 15, wavelength: 532 } },
    { title: 'Missing orders', steps: 'Double slit with $d = 4a$.', observe: 'The 4th, 8th, … interference maxima coincide with zeros of the single-slit envelope and disappear.', preset: { aperture: 'double', width: 40, spacing: 160, distance: 1, screen: 40 } },
    { title: 'From double slit to grating', steps: 'Grating with N = 2, then raise N to 10 and 30.', observe: 'The maxima stay in place but become narrower (width ∝ 1/N) with N − 2 weak secondary maxima between them.', preset: { aperture: 'grating', slits: 2, width: 10, spacing: 50, distance: 1, screen: 40 } },
    { title: 'Colour and dispersion', steps: 'Change the wavelength from 450 nm to 650 nm. Open the “Colour dependence” chart.', observe: 'Red light is diffracted more than blue: all angles scale with $\\lambda$ — the principle of the grating spectrometer.', preset: { aperture: 'grating', slits: 8, width: 5, spacing: 20, distance: 0.5, screen: 60 } },
    { title: 'Near field of a wide slit', steps: 'A 1 mm slit with the screen at 20 cm, then move the screen to 10 m.', observe: 'Close by you see the geometric shadow with Fresnel fringes at the edges; far away it turns into the sinc² pattern. Watch the Fresnel number and the deviation between both models.', preset: { aperture: 'single', width: 1000, distance: 0.2, screen: 1.2 } },
    { title: 'Airy disc', steps: 'Circular aperture of 100 µm, then halve the diameter.', observe: 'The central disc doubles in size: $\\theta_1 = 1.22\\,\\lambda/D$. This limits the sharpness of every lens and telescope.', preset: { aperture: 'circular', width: 100, distance: 1, screen: 25 } },
    { title: 'A dark centre', steps: 'Circular 1 mm hole with the screen at 23.5 cm ($N_F$ ≈ 2).', observe: 'The centre of the pattern is dark: two Fresnel zones fit in the hole and cancel on the axis. At 47 cm ($N_F$ ≈ 1) a single zone fills the hole and the centre is bright again — four times brighter than the incident light.', preset: { aperture: 'circular', width: 1000, distance: 0.235, wavelength: 532, screen: 1 } },
  ],
  insights: [
    { title: 'Why the sky is not pixel-sharp', body: 'Your pupil (≈ 3 mm) limits your eye to about one arc-minute — roughly the spacing of the cones in the fovea. Evolution matched the sensor to the optics.' },
    { title: 'Reading CDs and DNA', body: 'The rainbow on a CD is grating diffraction from its track spacing of 1.6 µm. X-ray diffraction from the regular atoms in a crystal revealed the double helix.' },
    { title: 'Small means spread out', body: 'The narrower the aperture, the wider the pattern: $\\theta \\sim \\lambda/a$. This is the optical face of the uncertainty principle $\\Delta x\\,\\Delta p \\gtrsim \\hbar$.' },
  ],
};
