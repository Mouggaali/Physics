import type { EduContent, ParamGroup } from '@/components/sim/types';
import type { GasParams } from '@/physics/gas';

export const GAS_GROUPS: ParamGroup<GasParams>[] = [
  {
    title: 'Gas',
    params: [
      {
        kind: 'select',
        key: 'species',
        label: 'Species',
        description: 'Atomic mass of the (noble-gas) atoms. Heavier atoms move more slowly at the same temperature.',
        options: [
          { value: 'He', label: 'Helium' },
          { value: 'Ne', label: 'Neon' },
          { value: 'Ar', label: 'Argon' },
          { value: 'Xe', label: 'Xenon' },
        ],
      },
      { kind: 'number', key: 'N', label: 'Number of atoms', symbol: 'N', unit: '', min: 10, max: 400, step: 1, description: 'Number of hard discs in the box.' },
      { kind: 'number', key: 'temperature', label: 'Temperature', symbol: 'T', unit: 'K', min: 20, max: 2000, step: 10, description: 'Sets the mean kinetic energy: $\\langle\\tfrac12mv^2\\rangle = kT$ in two dimensions.' },
      {
        kind: 'select',
        key: 'initial',
        label: 'Initial speeds',
        description: 'Equal speeds (far from equilibrium) or already Maxwell–Boltzmann distributed.',
        options: [
          { value: 'equal', label: 'All equal' },
          { value: 'maxwell', label: 'Maxwellian' },
        ],
      },
    ],
  },
  {
    title: 'Container',
    params: [
      { kind: 'number', key: 'box', label: 'Box side', symbol: 'L', unit: 'nm', min: 10, max: 150, step: 1, description: 'Side of the square container (area $A = L^2$).' },
      { kind: 'number', key: 'radius', label: 'Atom radius', symbol: 'r', unit: 'nm', min: 0.05, max: 1.5, step: 0.01, description: 'Hard-disc radius. Real noble-gas atoms have $r$ ≈ 0.13–0.22 nm.' },
    ],
  },
  {
    title: 'Simulation',
    params: [
      { kind: 'number', key: 'seed', label: 'Random seed', symbol: 's', unit: '', min: 1, max: 100, step: 1, description: 'Seed of the random initial positions and directions — the same seed always gives the same run.' },
      { kind: 'number', key: 'duration', label: 'Simulated time', symbol: 't_{end}', unit: 'ps', min: 100, max: 4000, step: 50, description: 'Length of the simulation in picoseconds.' },
    ],
  },
];

export const GAS_EDU: EduContent<GasParams> = {
  theory: [
    {
      title: 'Pressure from collisions',
      paragraphs: [
        'Kinetic theory explains gas pressure as the momentum that atoms deliver to the walls. Each bounce reverses the normal velocity component and transfers $2mv_n$. Averaged over many hits this gives a steady force per unit length (in 2-D) — the pressure. The simulation counts every wall impact.',
        'For point particles this gives the ideal-gas law $PA = NkT$ (2-D). Real atoms take up space: the excluded area and more frequent collisions raise the pressure. For hard discs the Henderson equation of state describes this accurately.',
      ],
    },
    {
      title: 'Temperature is kinetic energy',
      paragraphs: [
        'Temperature measures the average kinetic energy per atom: in 2-D, $\\langle\\tfrac12mv^2\\rangle = kT$ (½kT per degree of freedom — the equipartition theorem). Elastic collisions conserve the total energy, so the temperature stays exactly constant.',
      ],
    },
    {
      title: 'The Maxwell–Boltzmann distribution',
      paragraphs: [
        'Even when all atoms start with the same speed, collisions quickly redistribute energy: some atoms speed up, others slow down. The distribution relaxes to the **Maxwell–Boltzmann** distribution — the most probable distribution given the total energy (maximum entropy). This one-way approach to equilibrium is the second law of thermodynamics at work.',
        'The kurtosis $\\langle v^4\\rangle/\\langle v^2\\rangle^2$ tracks this: 1 for equal speeds, 2 for the 2-D Maxwell–Boltzmann distribution.',
      ],
    },
  ],
  equations: [
    { label: 'Ideal gas (2-D)', tex: 'P\\,A = N k T' },
    { label: 'Equipartition (2-D)', tex: '\\left\\langle \\tfrac12 m v^2 \\right\\rangle = kT' },
    { label: 'Maxwell–Boltzmann speed distribution (2-D)', tex: 'f(v) = \\frac{m v}{kT}\\,\\exp\\!\\left(-\\frac{m v^2}{2kT}\\right)' },
    { label: 'Characteristic speeds (2-D)', tex: 'v_p = \\sqrt{\\frac{kT}{m}}, \\quad \\bar v = \\sqrt{\\frac{\\pi kT}{2m}}, \\quad v_{rms} = \\sqrt{\\frac{2kT}{m}}' },
    { label: 'Hard-disc equation of state (Henderson)', tex: 'Z = \\frac{PA}{NkT} = \\frac{1 + \\eta^2/8}{(1-\\eta)^2}, \\qquad \\eta = \\frac{N\\pi r^2}{A}' },
    { label: 'Mean free path (2-D)', tex: '\\lambda = \\frac{1}{2\\sqrt2\\,n\\,r}, \\qquad n = N/A' },
  ],
  assumptions: [
    'Two-dimensional gas of identical hard discs; perfectly elastic collisions; no attraction between atoms.',
    'Classical mechanics (no quantum effects), smooth rigid walls.',
    'Time-stepped molecular dynamics with a cell list; collisions are resolved when discs overlap (time step ≤ 7 % of a radius per atom).',
    'Pressure is a running average of measured wall impulses, so it fluctuates and converges over time.',
  ],
  experiments: [
    { title: 'Approach to equilibrium', steps: 'Start with equal speeds and watch the histogram.', observe: 'Within a few collision times the histogram takes the Maxwell–Boltzmann shape and the kurtosis rises from 1 to ≈ 2.', preset: { initial: 'equal' } },
    { title: 'Pressure ∝ temperature', steps: 'Double the temperature at fixed N and L.', observe: 'The measured pressure doubles — Gay-Lussac’s law — because each impact is harder and more frequent.', preset: { temperature: 600 } },
    { title: 'Boyle’s law', steps: 'Double the box side (4× the area).', observe: 'The pressure drops to about a quarter: $PA$ stays constant at fixed $T$.', preset: { box: 80 } },
    { title: 'Light vs heavy atoms', steps: 'Compare helium and xenon at the same temperature.', observe: 'Helium atoms are ≈ 5.7× faster, but the pressure is the same: it depends on $NkT$, not on the mass.', preset: { species: 'He' } },
    { title: 'Non-ideal gas', steps: 'Increase the atom radius to 1 nm.', observe: 'The packing fraction grows and the pressure exceeds $NkT/A$, in agreement with the hard-disc equation of state.', preset: { radius: 1, N: 200 } },
  ],
  insights: [
    { title: 'Order from chaos', body: 'No atom "knows" the Maxwell–Boltzmann distribution, yet it emerges from blind, deterministic collisions — a statistical law built from mechanics.' },
    { title: 'Why the pressure fluctuates', body: 'With only a few hundred atoms individual impacts are visible as noise. Fluctuations shrink as $1/\\sqrt N$; for a mole of gas they are utterly negligible.' },
    { title: 'Speed of sound', body: 'Sound travels at a speed comparable to the thermal speeds shown here (≈ 300 m/s in argon at room temperature) because it is carried by the same molecular motion.' },
  ],
};
