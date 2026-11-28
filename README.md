# Triage Queue Lab

An interactive operations research project based on [*Critical Chest Pain Triage Optimization Using Pentagonal Fuzzy Multi-Server Queueing Analysis*](https://www.researchgate.net/publication/404814467_Critical_Chest_Pain_Triage_Optimization_Using_Pentagonal_Fuzzy_Multi-Server_Queueing_Analysis) by Naveen Kumar and Supriya Nagpal (IJARSCT, 6(14), 64–72, April 2026).

## Problem

An annual arrival rate compresses shifts in demand and assessment duration into two averages. In a queueing model, mean wait can rise sharply when workload approaches capacity. This project asks how much modeled performance changes across plausible input ranges and how that sensitivity varies as the number of parallel servers changes.

## Run locally

Open `index.html` in a modern browser. The page works offline without an API, dependencies or configuration. Publish the same file at the root of a static site to share the demo.

Edit the files in `src/` and rebuild with Node.js 18 or later.

```sh
node build.cjs
node --test tests/model.test.cjs
```

## Push to GitHub

Extract the ZIP and open a terminal in `TriageQueueLab`. Create an empty GitHub repository named `triage-queue-lab`, or substitute your own repository name. Run these commands from the folder containing `index.html` and `vercel.json`. Replace `YOUR-USERNAME` with your GitHub username.

```sh
git init -b main
git add src/model.js tests/
git commit -m "Add fuzzy queueing model and numerical tests"
git add src/app.js src/style.css src/index.template.html assets/ build.cjs index.html
git commit -m "Build interactive triage dashboard and paper figure gallery"
git add .gitignore README.md vercel.json
git commit -m "Document the project and configure Vercel deployment"
git remote add origin https://github.com/YOUR-USERNAME/triage-queue-lab.git
git push -u origin main
```

## Deploy on Vercel

1. In Vercel, select **Add New → Project** and import the GitHub repository.
2. Keep **Root Directory** at the repository root if you followed the commands above. If you committed the entire `TriageQueueLab` folder inside another repository, select that folder as the root.
3. Use the **Other** framework preset. The included `vercel.json` builds the static site into `dist/`. The project has no environment variables or package dependencies.
4. Select **Deploy**. Open the deployment and try **Play α sweep** in the **Fuzzy input membership** chart.

To reproduce the deployment build locally, run `node build.cjs dist/index.html`. The generated HTML includes the JavaScript, CSS, and figure images. See [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build).

## Explore

- Replay the illustrative patient flow to see the shared queue feeding the three parallel nurses in the annual model.
- Start with **Study inputs** and change α from 0 to 1 to see the fuzzy bounds narrow to a point.
- Select **Demand surge** to explore a hypothetical load increase. Compare one to six nurses using the same input range.
- Select **Near capacity** to inspect the stability warning and the gap in the upper wait curve. Adjust staffing to see which modeled configurations restore a finite upper bound.
- Switch between utilization, wait probability, queue length, system occupancy, queue wait and total time. Export the selected α-cut results for all six staffing levels as CSV.
- Explore the staffing and demand heatmap. Each cell shows upper utilization for the current α and assessment duration. Click a cell to load its staffing level and arrival multiplier. The colors mark workload bands for visualization, with 100% as the queue stability boundary.
- Switch the fuzzy membership chart between arrival and service rates to see the five knots and the selected α-cut. Play the α sweep to watch the cut narrow in the chart and scenario outputs, or pause at any level. Both animations honor the reduced-motion preference.
- Compare monthly case counts and assessment times from Table 1 and check the six Table 2 wait bounds against the recomputed model. The audit chart compares the upper bounds on a logarithmic scale.
- Chart bars and lines animate when first brought into view or when their measure changes. With reduced motion enabled, charts render immediately.
- On phones, select an arrival multiplier in the heatmap to compare all six staffing levels and tap a tile to apply it.

## Inputs and reconciliation

| Input | Value and provenance |
|---|---|
| Annual arrival rate | 1,366 reported encounters ÷ 8,760 hours |
| Annual service rate | 60 ÷ 10.9 minutes per assessment, per nurse |
| Fuzzy arrival rates (patients/hour) | 0.09, 0.12, 0.16, 0.21, 0.28, from the methods section |
| Fuzzy service rates (patients/hour/nurse) | 3.59, 4.38, 5.50, 6.67, 7.79, from the methods section, ordered low to high |
| Monthly series | Table 1 monthly case counts and mean assessment times, transcribed into `src/model.js` |
| Published comparison | Table 2 Wq endpoints, in minutes, transcribed into `src/model.js` |
| Original paper figures | Figures 1–4, extracted from the supplied paper PDF. The dashboard corrects the numbering of the final figure. |

In the paper figure gallery, select **Enlarge figure** and then **Full size** to inspect labels at the original image resolution. The viewer also offers the original JPEG for download.

The project uses the published Table 1 rows for monthly charts, the reported total of 1,366 encounters for the annual baseline, and the methods-section rate knots for the fuzzy model. Figure 1 displays a different monthly series and Figure 2 illustrates different duration knots. The project uses published aggregates.

The displayed α-cut convention assigns membership heights [0, 0.5, 1, 0.5, 0] to the five ordered knots. This project uses both line segments on each side of the mode. The paper's displayed one-segment expressions would terminate at the shoulders at α = 1 if applied throughout [0,1]. Membership represents the selected fuzzy set, with no probabilistic coverage interpretation.

At α = 1 the Fuzzy M/M/3 result equals the crisp M/M/3 calculation at λ = 0.16 and μ = 5.50. The annual model uses λ ≈ 0.15594 and μ ≈ 5.50459, giving ~0.944% utilization and ~0.00001364 minutes of mean queue wait. The paper prints ~0.000043 minutes for the annual wait. The recalculated modal mean wait is ~0.00001478 minutes, compared with 0.025 minutes in Table 2. The dashboard labels the published values and the recalculations explicitly.

## Calculations and scope

Let a = λ/μ and ρ = a/c. The engine obtains Erlang C from the Erlang B recurrence, then computes Wq = C/(cμ − λ) in hours, Lq = λWq, Ls = Lq + a, and Ws = Wq + 1/μ. The app and CSV report times in minutes. CSV utilization and wait probability use fractions. See the [Erlang C formulas](https://irh.inf.unideb.hu/~jsztrik/education/16/Queueing_Problems_Solutions_2021_Sztrik.pdf) in section 12.4.

The adverse endpoint combines the highest arrival rate with the lowest service rate. The favorable endpoint pairs the lowest arrival rate with the highest service rate. The bounds use the monotonicity of the reported metrics over the Cartesian product of the marginal cuts. Demand factors multiply every arrival-rate knot. Duration factors scale mean durations and therefore divide every service-rate knot. At λ ≥ cμ, no stationary queue estimates exist and the CSV leaves those performance fields blank.

The demo examines hypothetical steady-state scenarios for one modeled condition. Its assumptions include Poisson arrivals, exponential independent service times, identical servers and first-come, first-served processing. Clinical priorities, other demand streams, shift schedules and intra-day transitions are outside this model. The dashboard is a research portfolio demonstration.

## Source layout

- `index.html` — standalone app ready to open or host
- `src/model.js` — queueing engine, source aggregates and fuzzy cuts
- `src/app.js`, `src/style.css`, `src/index.template.html` — interface and charts
- `assets/paper/` — original figure JPEGs, embedded in the standalone app by the build
- `tests/model.test.cjs` — numerical benchmarks and boundary cases
- `build.cjs` — builds the standalone HTML from source
- `vercel.json` — builds and serves the deployable HTML
