# Physics Playground — Technisch implementatieplan

## 1. Uitgangssituatie

De projectmap was leeg (geen bestaande code, geen git-repository). Node 26 / npm 11 zijn beschikbaar.
Het project wordt daarom vanaf nul opgezet met de voorkeursstack uit de specificatie.

## 2. Stack

| Onderdeel            | Keuze                                   | Waarom |
|----------------------|-----------------------------------------|--------|
| UI                   | React 18 + TypeScript (strict)          | Typeveiligheid voor parameters en eenheden |
| Build/dev            | Vite 5                                  | Snelle HMR, eenvoudige config |
| Styling              | Tailwind CSS 3 + eigen design tokens    | Consistent design system |
| Animaties (UI)       | Framer Motion                           | Pagina- en paneelovergangen |
| Grafieken            | Recharts                                | Lichtgewicht, declaratief, goed te thematiseren |
| Formules             | KaTeX                                   | Snelle LaTeX-rendering |
| Simulatievisualisatie| HTML Canvas 2D (DPR-bewust)             | 60 fps zonder React re-renders |
| Tests                | Vitest                                  | Fysische modellen los van de UI testen |
| Routing              | React Router 6                          | Dashboard / Library / Category / Simulation |

## 3. Architectuur

```
src/
  physics/                 ← PURE TypeScript, geen React/DOM. Volledig unit-testbaar.
    core/
      integrators.ts       RK4 (vaste stap) voor ODE-stelsels
      series.ts            Uniform bemonsterde tijdreeksen, interpolatie, downsampling
      validation.ts        Waarschuwingstype (info / warning / error)
      math.ts              AGM, elliptische integraal K(k), hulpfuncties
    projectile.ts          Analytisch (vacuüm) + RK4 (kwadratische luchtweerstand)
    pendulum.ts            Niet-lineaire slinger, exacte periode via K(k)
    sdof.ts                m·ẍ + c·ẋ + k·x = F(t), analytische vrije trilling + RK4
    resonance.ts           Analytische frequentierespons (DAF, fase)
    __tests__/             Validatie tegen analytische oplossingen
  simulations/
    registry.ts            Metadata van alle simulaties (ook 'planned')
    categories.ts          De 8 disciplines
    <sim>/                 Per simulatie: component + educatieve content
  components/
    layout/                AppShell, Sidebar, Topbar
    sim/                   Herbruikbare simulatie-interface (3 panelen)
    ui/                    Card, Badge, Button, Tabs, Tex, …
  hooks/                   useSimClock (animatieklok), useParams, useCanvas
  store/                   Favorieten & recente experimenten (localStorage)
  pages/                   Dashboard, Library, Category, Simulation
```

### Kernprincipes

1. **Scheiding fysica ↔ visualisatie.** Elk model is een pure functie `simulate(params) → resultaat`
   (tijdreeks + afgeleide grootheden + waarschuwingen). De UI rendert dit alleen.
2. **Vooraf berekende oplossing + afspeelkop.** Bij elke parameterwijziging wordt de volledige
   oplossing opnieuw berekend (goedkoop, < 10 ms). De animatie interpoleert op tijdstip `t`.
   Dit maakt de simulatie deterministisch, reproduceerbaar en testbaar, en grafieken kunnen het
   volledige verloop tonen.
3. **Rendering zonder React-overhead.** De canvas leest de tijd uit een ref in een eigen
   `requestAnimationFrame`-lus; grafieken en uitlezingen worden ~12× per seconde bijgewerkt.
4. **Declaratieve parameters.** Elke parameter is een `ParamDef` (label, symbool, SI-eenheid,
   bereik, stap, standaardwaarde, uitleg). Het parameterpaneel en de educatieve
   "Parameters"-sectie worden hieruit gegenereerd.
5. **Uitbreidbaarheid.** Een nieuwe simulatie = één model in `physics/`, één map in
   `simulations/`, één entry in `registry.ts`. Een nieuwe discipline = één entry in `categories.ts`.

## 4. Numerieke methoden en nauwkeurigheid

| Simulatie        | Methode | Validatie |
|------------------|---------|-----------|
| Projectile (vacuüm) | Exact analytisch | — |
| Projectile (drag)   | RK4, Δt ≤ 1 ms, lineaire interpolatie van het landingspunt | Δ vs. analytisch bij drag→0; eindsnelheid √(2mg/ρC_dA) |
| Pendulum            | RK4 op niet-lineaire vergelijking, Δt ≤ T₀/1000 | Periode vs. T = 4√(L/g)·K(sin(θ₀/2)); energiebehoud |
| SDOF                | RK4, Δt ≤ Tₙ/400, belastingsdiscontinuïteiten op het rooster | Vrije trilling (onder/kritisch/overgedempt), stapbelasting, stationaire harmonische amplitude |
| Resonance           | Analytische stationaire respons + RK4 voor de transiënt | DAF-piek bij r = √(1−2ζ²) |

Elke simulatie toont expliciet de **aannames**, of een resultaat **analytisch of numeriek** is,
en **waarschuwingen** wanneer parameters buiten het geldige modelbereik vallen
(bijv. kleine-hoekbenadering, compressibiliteit bij hoge snelheid, aliasing in de animatie).

## 5. Fasering

- **Fase 1 — Foundation (opgeleverd):** app-structuur, design system, sidebar-navigatie,
  dashboard, Simulation Library met alle 8 categorieën, herbruikbare 3-paneel simulatie-interface.
- **Fase 2 — Eerste simulaties (opgeleverd):** Projectile Motion, Simple Pendulum,
  SDOF System, Resonance Explorer.
- **Fase 3 — Uitbreiding (opgeleverd):**
  - MDOF: eigenwaardeprobleem K·φ = ω²M·φ via Jacobi-rotaties, exacte modale superpositie,
    controle met directe RK4-integratie.
  - Euler-Bernoulli: exacte eigenvormen (βL-wortels via bisectie, numeriek stabiele vorm),
    modale superpositie met gekwantificeerde truncatiefout.
  - Wave Propagation, Wave Interference (1-D en 2-D) en Standing Waves: analytisch.
  - Collision Simulator: exact, event-driven (1-D en 2-D).
- **Fase 4 — Advanced features (opgeleverd):** parameters in de URL (delen),
  experimenten opslaan met notities (eigen experimenten), vergelijken met een referentieset
  (Δ% en overlay in grafieken), grafiekexport (PNG/SVG), snapshot van het canvas, CSV-download.
- **Fase 5 — Nieuwe disciplines (opgeleverd):** één gevalideerde simulatie per discipline:
  - Fluid Mechanics — Bernoulli Flow (venturi, continuïteit + Bernoulli, cavitatie- en Mach-controle).
  - Electromagnetism — Charged Particle in Fields (exacte gyratie + E×B-drift, Boris-pusher als controle).
  - Thermodynamics — Ideal Gas (2D hard-disc moleculaire dynamica, druk via wandimpulsen,
    relaxatie naar Maxwell–Boltzmann, vergelijking met de Henderson-toestandsvergelijking).
  - Optics — Refraction & Lenses (Snell, Fresnel, dispersie, dunne lens).
  - Astrophysics — Orbital Mechanics (exacte Kepler-propagatie, RK4-controle, inslagdetectie).
- **Uitbreiding na fase 5 (opgeleverd):**
  - Vergelijkingsweergave: tot 4 runs tegelijk, vergelijkingstabel en gekleurde overlays.
  - RC, RL & RLC Circuits (Electromagnetism): exacte eerste-orde-oplossingen, RLC via de
    massa-veer-analogie met RK4 en controle tegen de exacte oplossing; fasordiagram en
    frequentierespons voor AC.
  - Heat Conduction (Thermodynamics): staaf met vaste, geïsoleerde of convectieve uiteinden;
    eindige differenties met expliciet, Crank–Nicolson of impliciet tijdschema; controle tegen
    de exacte eigenfunctiereeks, stabiliteitsgrens van het expliciete schema en sluitende
    warmtebalans.
  - Diffraction & Gratings (Optics): enkele en dubbele spleet, tralie en ronde opening;
    Fraunhofer-formules naast een numerieke Huygens–Fresnel-som die ook in het nabije veld
    geldt; ontbrekende orden, Airy-schijf en Fresnelgetal-waarschuwingen.
- **Mogelijke vervolgstappen:** extra simulaties per discipline (bijv. drielichamenprobleem, buisstroming met wrijving, warmtegeleiding in 2D) en een PWA/offline-modus.
