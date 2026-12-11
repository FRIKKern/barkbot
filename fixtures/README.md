# Fixtures

Captured oracle states, numbers only ([0001](../docs/decisions/0001-black-box-oracle.md)). Written by `node scripts/oracle/capture.mjs <id>` or `node scripts/oracle/sweep.mjs` (the baseline's states came from `sweep.mjs --pin`, [0011](../docs/decisions/0011-baseline-grok-1.3.0.md)); one file per state: `states/<id>.json`. Each names the oracle `version` it came from (check rule 6b).

```json
{ "id": "oracle-library", "what": "details panel, Library tab", "captured": "2026-11-27", "engine": "electron",
  "version": "GrokBot 1.3.0", "bot": "Oracle", "viewport": [1040, 760, 2], "page": "rgb(18, 18, 18)",
  "elements": [{ "i": 129, "parent": 128, "tag": "div", "box": [104, 700, 600, 44],
  "style": { "background-color": "rgb(31, 31, 31)", "border-radius": "22px" } }] }
```

UI labels are kept as text; conversation text only as `textLength`. `text-metrics.json` holds the widths and line breaks of the oracle hero's own words (`docs/images/oracle-hero.svg`) in the oracle's font (`scripts/oracle/measure-text.mjs`, which refuses if its font clone measures a live bubble differently).

No Grok Bot code, art or fonts. Screenshots stay out of git. Recapture anything older than 30 days before trusting it.
