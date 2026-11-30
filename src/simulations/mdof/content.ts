import type { EduContent, ParamDef, ParamGroup } from '@/components/sim/types';
import type { MDOFParams } from '@/physics/mdof';

const floorParams = (kind: 'm' | 'k'): ParamDef<MDOFParams>[] =>
  [1, 2, 3, 4, 5, 6].map((i) => ({
    kind: 'number' as const,
    key: `${kind}${i}` as keyof MDOFParams & string,
    label: kind === 'm' ? `Mass, floor ${i}` : `Stiffness, storey ${i}`,
    symbol: `${kind}_${i}`,
    unit: kind === 'm' ? 'kg' : 'N/m',
    min: kind === 'm' ? 100 : 1e4,
    max: kind === 'm' ? 5000 : 2e6,
    step: kind === 'm' ? 10 : 1000,
    visible: (p: MDOFParams) => p.n >= i,
    description:
      kind === 'm'
        ? `Lumped mass of floor ${i} (counted from the ground).`
        : `Lateral stiffness of storey ${i}: the force that shifts floor ${i} by 1 m relative to ${i === 1 ? 'the ground' : `floor ${i - 1}`}.`,
  }));

export const MDOF_GROUPS: ParamGroup<MDOFParams>[] = [
  {
    title: 'Structure',
    params: [
      { kind: 'number', key: 'n', label: 'Degrees of freedom', symbol: 'n', unit: '', min: 1, max: 6, step: 1, description: 'Number of floors (masses) in the chain.' },
      { kind: 'number', key: 'zeta', label: 'Modal damping ratio', symbol: '\\zeta', unit: '', min: 0, max: 0.2, step: 0.005, description: 'Damping ratio applied to every mode (classical damping).' },
    ],
  },
  { title: 'Masses', params: floorParams('m') },
  { title: 'Stiffnesses', params: floorParams('k') },
  {
    title: 'Excitation',
    params: [
      {
        kind: 'select',
        key: 'excitation',
        label: 'Excitation',
        description: 'Mode shape: start exactly in one mode. Pull & release: top floor pulled statically and released. Ground motion: harmonic ground acceleration (earthquake-like).',
        options: [
          { value: 'mode', label: 'Mode shape' },
          { value: 'release', label: 'Pull & release' },
          { value: 'ground', label: 'Ground motion' },
        ],
      },
      { kind: 'number', key: 'modeNo', label: 'Initial mode', symbol: 'j', unit: '', min: 1, max: 6, step: 1, visible: (p) => p.excitation === 'mode', description: 'Mode shape used as initial displacement.' },
      { kind: 'number', key: 'x0', label: 'Initial top displacement', symbol: 'u_{n,0}', unit: 'm', min: 0.005, max: 0.2, step: 0.005, visible: (p) => p.excitation !== 'ground', description: 'Displacement of the top floor at $t = 0$.' },
      { kind: 'number', key: 'groundAcc', label: 'Ground acceleration', symbol: 'a_g', unit: 'm/s²', min: 0.1, max: 5, step: 0.05, visible: (p) => p.excitation === 'ground', description: 'Amplitude of the harmonic ground acceleration $a_g(t) = a_g\\sin\\Omega t$.' },
      { kind: 'number', key: 'groundFreq', label: 'Ground frequency', symbol: 'f_g', unit: 'Hz', min: 0.1, max: 10, step: 0.01, visible: (p) => p.excitation === 'ground', description: 'Frequency of the ground motion.' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 's', min: 2, max: 60, step: 1, description: 'Length of the computed time window.' },
    ],
  },
];

export const MDOF_EDU: EduContent<MDOFParams> = {
  theory: [
    {
      title: 'From one to many degrees of freedom',
      paragraphs: [
        'A multi-storey building can be idealised as a **shear building**: rigid floors carrying the mass, connected by flexible columns that provide the storey stiffness. Each floor moves horizontally, giving one degree of freedom per floor. The equations of motion are coupled through the stiffness matrix $\\mathbf K$.',
        'Free vibration in a single pattern requires $\\mathbf K\\boldsymbol\\varphi = \\omega^2\\mathbf M\\boldsymbol\\varphi$ — a generalised **eigenvalue problem**. Its $n$ solutions are the natural frequencies $\\omega_j$ and the **mode shapes** $\\boldsymbol\\varphi_j$.',
      ],
    },
    {
      title: 'Modal superposition',
      paragraphs: [
        'The mode shapes are orthogonal with respect to $\\mathbf M$ and $\\mathbf K$. Writing $\\mathbf u = \\sum_j \\boldsymbol\\varphi_j q_j(t)$ uncouples the equations into $n$ independent SDOF oscillators — one per mode. Each is solved exactly here and the results are added.',
        'Under ground motion, mode $j$ is driven in proportion to its **participation factor** $\\Gamma_j = \\boldsymbol\\varphi_j^T\\mathbf M\\boldsymbol\\iota$. The effective modal masses $\\Gamma_j^2$ add up to the total mass; in regular buildings the first mode usually carries 80 % or more.',
      ],
    },
    {
      title: 'Verification',
      paragraphs: [
        'The coupled equations are also integrated directly with RK4. The largest difference between both solutions is reported — a check of the eigen-solver (Jacobi rotations) and of the modal superposition.',
      ],
    },
  ],
  equations: [
    { label: 'Equations of motion', tex: '\\mathbf M\\ddot{\\mathbf u} + \\mathbf C\\dot{\\mathbf u} + \\mathbf K\\mathbf u = -\\mathbf M\\boldsymbol\\iota\\,a_g(t)' },
    { label: 'Stiffness matrix (shear building)', tex: '\\mathbf K = \\begin{bmatrix} k_1+k_2 & -k_2 & \\\\ -k_2 & k_2+k_3 & \\ddots \\\\ & \\ddots & k_n \\end{bmatrix}' },
    { label: 'Eigenvalue problem', tex: '\\left(\\mathbf K - \\omega_j^2\\mathbf M\\right)\\boldsymbol\\varphi_j = \\mathbf 0, \\qquad \\boldsymbol\\varphi_i^T\\mathbf M\\boldsymbol\\varphi_j = \\delta_{ij}' },
    { label: 'Modal equations', tex: '\\ddot q_j + 2\\zeta\\omega_j\\dot q_j + \\omega_j^2 q_j = -\\Gamma_j\\,a_g(t), \\qquad \\Gamma_j = \\boldsymbol\\varphi_j^T\\mathbf M\\boldsymbol\\iota' },
    { label: 'Superposition', tex: '\\mathbf u(t) = \\sum_{j=1}^{n} \\boldsymbol\\varphi_j\\,q_j(t)' },
  ],
  assumptions: [
    'Rigid floors, massless columns, only horizontal motion (shear building / spring–mass chain).',
    'Linear-elastic storey stiffness, classical damping with the same $\\zeta$ in every mode.',
    'Base fixed to the ground; displacements are relative to the ground.',
    'Modal superposition is exact for this linear model; RK4 is used as an independent check.',
  ],
  experiments: [
    { title: 'Pure modes', steps: 'Start in mode 1, then in modes 2 and 3 (without damping).', observe: 'In a pure mode all floors move in step with a fixed shape — mode $j$ has $j-1$ points where the deflected shape crosses zero.', preset: { excitation: 'mode', modeNo: 1, zeta: 0 } },
    { title: 'Mixed response', steps: 'Pull the top floor and release.', observe: 'The motion is no longer a single shape: several modes are excited and the floor histories are not simply sinusoidal.', preset: { excitation: 'release' } },
    { title: 'Earthquake resonance', steps: 'Apply ground motion at the first natural frequency.', observe: 'The building responds almost purely in mode 1 with large amplitudes. Then excite at $f_2$: now mode 2 dominates.', preset: { excitation: 'ground', groundFreq: 1.42 } },
    { title: 'Soft storey', steps: 'Reduce the stiffness of storey 1 to 25 %.', observe: 'The first frequency drops and the deformation concentrates in the weak storey — a common cause of earthquake collapse.', preset: { k1: 1e5, excitation: 'mode', modeNo: 1 } },
  ],
  insights: [
    { title: 'Number of modes = number of DOF', body: 'A 3-storey model has exactly three natural frequencies. A continuous structure (see the Euler–Bernoulli beam) has infinitely many.' },
    { title: 'Higher modes, more zero crossings', body: 'Like the harmonics of a string, mode $j$ changes sign $j-1$ times along the height and has a higher frequency.' },
    { title: 'Why the first mode matters most', body: 'Its large participation factor and low frequency make it dominant for ground motion — the basis of the simplified "equivalent lateral force" method in building codes.' },
  ],
};
