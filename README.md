# Physics Playground

An interactive digital physics laboratory. You can adjust parameters, run simulations and analyse the results, and every model shows its assumptions and how it was checked.

**Live:** https://mouggaali.github.io/Physics/

[![CI and deploy](https://github.com/Mouggaali/Physics/actions/workflows/ci.yml/badge.svg)](https://github.com/Mouggaali/Physics/actions/workflows/ci.yml)

See [PLAN.md](PLAN.md) for the technical implementation plan and roadmap.

Every push to `main` is type-checked, tested and built by GitHub Actions and then published to GitHub Pages.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # physics validation tests (Vitest)
npm run build    # type-check + production build
```

## Simulations (phases 2, 3 and 5)

| Simulation | Model | Method | Validated against |
|---|---|---|---|
| Projectile Motion | point mass, optional quadratic drag | exact in vacuum, RK4 with drag | range/height/time formulas; drag → 0 limit; terminal speed; optimum angle |
| Simple Pendulum | full non-linear equation, viscous damping | RK4 | small-angle period; elliptic-integral period; energy balance |
| Collision Simulator | rigid carts (1-D) and discs (2-D), restitution e | exact, event-driven | closed-form 1-D velocities; Newton's cradle; 90° rule; momentum and energy |
| SDOF System | `m·ẍ + c·ẋ + k·x = F(t)`: free, harmonic, impulse and step loads | RK4, compared with the exact solution at every step | all damping regimes; step overshoot; impulse; steady state; energy balance |
| Resonance Explorer | harmonically driven SDOF | analytical frequency response, RK4 transient | DAF peak; convergence to steady state |
| MDOF System | shear building / chain, 1–6 DOF, ground motion | Jacobi eigen-solver and exact modal superposition, checked against RK4 | 2-DOF eigenvalues; M-orthonormality; Σ effective mass = total mass |
| Euler–Bernoulli Beam | simply supported, clamped–clamped, cantilever, clamped–pinned | exact mode shapes and modal responses, truncated to N modes | tabulated βL roots; boundary conditions; PL³/48EI and PL³/3EI |
| Wave Propagation | transverse and longitudinal harmonic waves, v = f·λ | analytical | translation at speed v; dispersion relation |
| Wave Interference | 2–3 waves in 1-D, two-source pattern in 2-D | analytical | resultant amplitude; cancellation; standing wave from counter-propagating waves |
| Standing Waves | string with fixed or free ends | analytical | fₙ formulas; node positions; sum of travelling waves |
| Bernoulli Flow | venturi tube, continuity + Bernoulli, optional elevation | analytical | v₂ = v₁(D₁/D₂)²; Δp; constant total head; venturi-meter inversion |
| RC, RL & RLC Circuits | series circuits with DC switch-on, discharge or AC source | closed form (RC, RL); RK4 checked against the exact solution (RLC, via the mass–spring analogy) | time constants; v_L(0) = V; f₀ = 1/2π√LC; resonance current V₀/R and V_C = Q·V₀; energy balance |
| Charged Particle in Fields | Lorentz force in uniform E and B | exact gyration + E×B drift, checked against the Boris pusher | Larmor radius; cyclotron period; drift E/B; m·dv/dt = q(E + v×B) |
| Ideal Gas | 2-D hard-disc gas in a box | molecular dynamics with a cell list | energy conservation; pressure vs hard-disc equation of state; relaxation to Maxwell–Boltzmann |
| Heat Conduction | 1-D rod, fixed / insulated / convective ends, seven materials | finite differences with explicit, Crank–Nicolson or implicit time stepping, checked against the exact eigenfunction series | series solution; steady profile and flux kΔT/L; explicit stability limit r ≤ ½; second-order convergence; discrete heat balance to round-off |
| Refraction & Lenses | Snell, Fresnel, dispersion; thin lens | analytical | critical and Brewster angles; R + T = 1; lens equation and magnification |
| Diffraction & Gratings | single slit, double slit, N-slit grating, circular aperture | Fraunhofer closed forms (sinc², array factor, Airy) and a numerical Huygens–Fresnel wavelet sum valid in the near field | zeros at a·sinθ = mλ; orders at d·sinθ = mλ; missing orders; Airy ring at 1.22λ/D; far-field agreement; on-axis Fresnel-zone intensity |
| Orbital Mechanics | two-body problem around Earth, Moon, Mars or Jupiter | exact Kepler propagation (elliptic, parabolic, hyperbolic), checked against RK4 | circular and escape speed; Kepler's third law; conservation of ε and h; surface impact |

## Features (phase 4)

- **Share:** every parameter set is mirrored in the URL. *Share* copies a link that reproduces the exact set-up.
- **Save experiments:** name a set-up and add notes or a hypothesis. Saved experiments appear in the simulation's *Experiments* tab and on the dashboard.
- **Compare:** pin up to four parameter sets or saved experiments (or use *Compare saved*). Each run gets its own colour: time charts overlay them as dashed lines, and a comparison table shows every result side by side with the difference in % relative to the current run.
- **Export:** download charts as PNG or SVG, the stage as a PNG snapshot, and the simulated time series as CSV (with the parameters in the header).
- **Robustness:** each simulation runs inside an error boundary, so a crash shows a recovery panel (*Try again*, *Reset parameters*) instead of breaking the app. Canvas animations keep running if one frame fails to draw.
- **Responsive heavy computations:** Diffraction, Heat Conduction and Ideal Gas compute in a Web Worker. The previous result stays visible with a *computing…* indicator until the new one arrives.

## Architecture

```
src/physics/        pure TypeScript models + numerical core (no React), unit-tested
src/simulations/    registry, categories, one folder per simulation (UI + educational content)
src/components/sim/ the shared 3-panel simulation interface, charts, canvas helpers
src/workers/        Web Worker and the registry of heavy kernels (`kernels.ts`)
```

To add a simulation:

1. Add a model in `src/physics/` and its tests.
2. Create a folder in `src/simulations/` with a component and its `content.ts`.
3. Register it in `src/simulations/registry.ts`.
4. If one computation takes longer than ~50 ms, add it to `src/workers/kernels.ts` and use `useWorkerCompute` instead of `useMemo`.
