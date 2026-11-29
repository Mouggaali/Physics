# Physics Playground

An interactive digital physics laboratory. You can adjust parameters, run simulations and analyse the results, and every model shows its assumptions and how it was checked.

See [PLAN.md](PLAN.md) for the technical implementation plan and roadmap.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # physics validation tests (Vitest)
npm run build    # type-check + production build
```

## What is implemented (phases 1 and 2)

- **App shell:** a sidebar with all 8 disciplines, a dashboard (search, featured simulations, recent runs, favourites, categories), the simulation library and category pages.
- **Reusable simulation interface:** a parameters panel, a canvas stage with play, pause, reset, a scrubber and speed control, and a results panel with stats, several selectable charts and a Learn section (Theory, Equations, Parameters, Experiments with one-click presets, Insights).
- **Simulations:**

| Simulation | Model | Method | Validated against |
|---|---|---|---|
| Projectile Motion | point mass, optional quadratic drag | exact solution in vacuum, RK4 with drag | range, height and time formulas; drag → 0 limit; terminal speed; optimum angle |
| Simple Pendulum | full non-linear equation, viscous damping | RK4 | small-angle period; elliptic-integral period (60°, 120°, 170°); energy balance |
| SDOF System | `m·ẍ + c·ẋ + k·x = F(t)`: free, harmonic, impulse and step loads | RK4, compared with the exact solution at every step | all damping regimes; step overshoot; impulse; harmonic steady state; energy balance |
| Resonance Explorer | harmonically driven SDOF | analytical frequency response, RK4 transient | DAF peak location and value; convergence of the time response to steady state |

## Architecture

```
src/physics/        pure TypeScript models + numerical core (no React), unit-tested
src/simulations/    registry, categories, one folder per simulation (UI + educational content)
src/components/sim/ the shared 3-panel simulation interface, charts, canvas helpers
```

To add a simulation:

1. Add a model in `src/physics/` and its tests.
2. Create a folder in `src/simulations/` with a component and its `content.ts`.
3. Register it in `src/simulations/registry.ts`.
