Scout, the jdanalytics mascot, in one of 15 fixed states, drawn inline and coloured by tokens so it follows the theme.

`<JDA.Scout state="analyzing" height={64} />`. Pick the state by what the product is doing, not by mood:

| State | Use for |
|---|---|
| `default` | Neutral presence, onboarding, about pages |
| `alert` | Something new arrived (new games synced, new insight) |
| `happy` | Success, save complete, positive result |
| `resting` | Idle, off-season, no activity |
| `discovering` | An insight or opportunity was found |
| `informing` | A tip, explanation or context callout ("Scout's eye") |
| `analyzing` | Running a query or model |
| `tracking` | Following a player, puck or shuttle; live views |
| `thinking` | Choosing next steps, comparing options |
| `surprised` | Unexpected result, outlier, anomaly |
| `celebrating` | Milestone hit, upload complete, analysis ready |
| `highlighting` | Pointing at a key metric or chart |
| `processing` | Long jobs: video processing, training |
| `waiting` | Standby, waiting for the user's input |
| `confused` | Errors, missing data, something needs attention |

**Sport scenes** (`hockey-stick`, `hockey-referee`, `hockey-goal`, `badminton-racket`, `badminton-smash`, `badminton-net`, `badminton-umpire`, `badminton-birdie`) are for sport-specific pages: use them where a core state would do but the page belongs to one sport.

Sizes: 48–96px tall in empty states, 24–32px inline. Pair every state with a line in Scout's voice (see the Scout section). Decorative next to text that already says the same thing? Pass `title=""` to hide it from screen readers. Never in data tables or chart plot areas.
