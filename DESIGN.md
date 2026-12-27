# Engineering notes

## One decision engine, two modes

```mermaid
flowchart LR
    A[Text or PDF] --> B[Private archive]
    B --> C[Version replay]
    D[Fictional demo] --> C
    C --> E[Profile checks]
    C --> F[Evidence search]
    F --> G[Optional Ollama]
```

The web client in **docs/** is also the static demo. The local Python server marks the HTML as private-capable and serves a small allowlist. No admin endpoints or archive files are part of the static site. The Python backend can run without a model. No client dependency or bundler is required.

**rr/storage.py** serialises SQLite writes. The editor includes the observed head ID so two conflicting updates cannot silently overwrite each other. The inbox scanner tracks paths and file fingerprints. The archive additionally uses a unique combination of track, origin and content digest to suppress a repeated scan. An intentional reversion can be saved as a new manual revision. Inputs become immutable source versions, ordered by receipt. The original PDF binary is not retained.

**docs/engine.js** parses a supported subset of English notices. Each condition keeps its operator, normalised value, original line and revision. A replacement drops all existing conditions. A patch overlays changed fields. Conflicts in a version, uncertain language and missing profile inputs send the decision to review. A patch that contradicts the intended meaning of a prior exception needs human review. Activity is recalculated with the selected profile, so it does not reconstruct the student's earlier personal data.

**docs/app.js** renders comparisons and simulations. The cohort tool compares two snapshots in a single pass over profiles. It does not upload cohort files. Complexity is O(P × R) for P profiles and R supported conditions. Search uses a scan over deduplicated lines with BM25 scoring, no embedding service. It can return older evidence as well as the latest amendment. Check the source versions before relying on a summary.

## Rule coverage

| Field | Supported examples | Interpretation |
|---|---|---|
| CGPA | CGPA above 8.0, minimum CGPA 7.5 | Strict greater-than or inclusive minimum, ten-point scale |
| Programme | Degree: B.Tech, Integrated M.Tech | Exact normalised names, no degree equivalence inferred |
| Branch | Eligible branches: ECE, EE | Use the same abbreviation in the profile |
| Batch | Graduation year: 2028 | One exact year |
| Backlogs | No active backlogs, no history of arrears | Current and historical counts are separate |
| School scores | Class X: 85%, Class XII: 80% | Percentage thresholds |
| Deadline | 18 January 2027, 17:00 IST | Explicit year and time, Indian Standard Time, date-first or ISO format |

Unsupported conditions must be checked manually. A simple pattern recogniser can still miss qualifiers or mistake descriptive text for a rule. Do not use it for automated hiring decisions.

## Reproducible evaluation

- 50 Node tests cover boundaries, ambiguous notices, amendments, exact evidence links, historical restrictions and cohort checks.
- 12 Python tests cover persistence, concurrent appends, PDF import, access checks, invalid files and model references.
- The Chrome test runs against a temporary archive and the standalone browser demo. It exercises both mobile and desktop widths, report downloads, input escaping, cohort import, simulation, changes, search and folder ingestion.
- In the **browser demo**, V2 to V3 changes an inclusive minimum of 8.0 to 7.5 across all five branches. There are 50 newly qualifying CGPA points × 5 branches × 1 eligible batch × 1 allowed backlog count = **250** new matches. Another 130 still match and 9,720 still fall below criteria.
- In a **separate synthetic benchmark**, 101 CGPA points × 5 branches × 5 graduation years × 4 backlog counts give 10,100 profiles. Lowering a strict above-8.0 requirement to 7.5 with two eligible branches gives 51 newly eligible scores × 2 branches × 1 batch × 1 active-backlog value = **102** new matches. The benchmark checks every outcome against an independent formula. The remaining 9,998 academic decisions are unchanged. This is a controlled logic check, not a real student cohort or a general accuracy estimate.
- An [adapted historical example](examples/real-case.md) exercises a cutoff correction while keeping the original branch and degree rules. The source archive does not provide ground truth on individual applications.

## Deployment boundaries

The static site can be served from the **docs/** folder with GitHub Pages or another static host. The private server listens on loopback by default. For an optional local container, run:

```bash
docker build -t rulereplay .
docker run --rm -p 127.0.0.1:8765:8765 -v rulereplay-data:/data rulereplay
```

The container is isolated from host Ollama by default. Use native Python for local model support. Do not deploy the archive as a public service. Multi-user deployment would need identity, authorisation, storage isolation and an explicit retention policy. Keeping the demo separate makes the employer-facing site independent of any private record.
