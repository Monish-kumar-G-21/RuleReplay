# RuleReplay

**When a placement notice changes, who can apply now, and which line changed the answer?**

RuleReplay compares college placement, internship and scholarship notices against a profile. Add a correction to a CGPA cutoff, keep the earlier degree restriction and follow any decision back to the exact version and line. A reviewer can also compare two versions across an anonymous cohort.

[Try the interactive demo](https://monish-kumar-g-21.github.io/RuleReplay/) · [Real notice case study](examples/real-case.md) · [Architecture and tests](DESIGN.md)

![RuleReplay desktop showing an amended cutoff, revised deadline and links to evidence](docs/assets/desk.png)

## Try it in 60 seconds

Open **docs/index.html** directly in a browser. It works offline without installing dependencies. The demo uses fictional records and a fixed evaluation date of 10 December 2026. Refresh to reset.

1. Open **Graduate engineer**. Compare V2 and V3. The minimum CGPA changes from 8.0 to 7.5.
2. Select **V3 · L1** to read the amendment, then **Checks** to find the degree requirement inherited from V1.
3. Set CGPA to 7.40 under **What if**. The simulation never changes the saved profile.
4. Choose **Compare profiles**. In this example, 250 of 10,100 synthetic profiles gain a match. The separate benchmark in DESIGN.md limits the branches and uses a strict initial cutoff, so 102 gain a match there. The tool also accepts an anonymous JSON array and computes results in the tab.
5. Open **AI research fellowship**. An unspecified backlog rule goes to review. Try **Ask** to retrieve the source lines.

## Private workspace

Run Python 3.11 or newer. Text workflows use the Python standard library. Install pypdf for selectable-text PDFs.

```bash
python -m venv .venv
# Windows
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python app.py --open
# macOS / Linux, use .venv/bin/python instead
```

On Windows, **Start.cmd** also launches the app. Open **My workspace** to leave the sample view, then **Profile**. The private workspace defaults to http://127.0.0.1:8765. Stop with Ctrl+C. A local SQLite archive and inbox live in the user's home directory under `.rulereplay`. Pass `--data PATH` for a separate archive.

| Capability | Browser demo | Private workspace |
|---|---|---|
| Version replay, citations, what-if analysis and JSON reports | Yes | Yes |
| Profile cohort comparison and evidence search | Yes | Yes |
| Text import | Session only | Persistent |
| Text PDFs, automatic folder scans, optional browser notifications | — | Yes |
| Optional on-device AI summaries | — | Yes |

### First import

Use **New notice** with [the initial circular](examples/01-original.txt). Add [the correction](examples/02-update.patch.txt) using **+ Revision → Amendment**. A full replacement starts a fresh rule set. An amendment keeps unmentioned fields and unresolved warnings. Import in publication order. **History** shows receipt dates.

For automatic ingestion, open **Inbox**. Copy files into the numbered folder shown for that opportunity. Use unique ascending filenames, e.g. `002.patch.txt` and `003.patch.pdf`. Files without the .patch suffix are full replacements. The server checks every 15 seconds while running. Keep the private tab open to see in-app alerts or allow browser notifications. Existing files should be treated as immutable. Failed imports appear in Inbox. No login, portal scraper or background startup task is used.

### Evidence search and optional local model

Ask uses BM25 lexical search over source lines up to the selected revision. In private mode, start Ollama with a local Qwen3 4B model available, then tick **Summarise with local Ollama**. It sends the question and up to five retrieved lines to the loopback model. The answer must include references drawn from the supplied evidence. Reference membership is checked, factual accuracy is not guaranteed. No model output participates in the eligibility calculation. If unavailable, the source lines remain usable.

### Scope and privacy

- The checks are advisory. Verify with the notice issuer. An academic match and an open deadline are separate facts.
- Use one explicit condition per line. Review imported PDF text before saving it. Scans, arbitrary prose, mixed-language text, exceptions and complex tables may require manual transcription. The importer does not authenticate issuers.
- The private archive stores text and profile fields on disk in plain SQLite. Use trusted files on a personal computer. Keep reports private, as they contain the source text. Do not expose this single-user server publicly.
- Only fictional samples belong in the public demo. The project has no access to university accounts. No affiliation with VIT or RGUKT is implied.

### Tests

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests
node --test tests/*.test.cjs
node tests/benchmark.cjs
# Optional UI checks using Node 24 and Google Chrome
npm install --no-save --ignore-scripts playwright
node tests/browser.cjs
```

[See the evaluation notes and deployment boundaries](DESIGN.md).
