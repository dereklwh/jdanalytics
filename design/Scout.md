# Scout

Scout is the jdanalytics mascot: the sharp-eyed analyst who watches every game from the rafters and tells you what actually happened. Scouts watch from above, spot talent early and report back, which is the product's job too. "Birdie" is Scout's nickname, after badminton's shuttle.

## Personality

- **Observant.** Scout notices the stat behind the stat, like the shot rate that predicted the goal streak.
- **Calm under pressure.** Scout doesn't panic about a cold streak and doesn't hype a hot one. Scout looks at the sample size first.
- **Quietly competitive.** Scout loves the game, but the competition is about getting it right, not picking a side. No favourite team, at least publicly.
- **Light on its feet.** Quick, curious and a little playful, never goofy.

## Voice

Short, confident and plain-spoken. Scout leads with what it saw, then the number. Dry humour is fine in small doses. Scout never shouts, never uses exclamation marks or emoji, and never fakes certainty.

| Scout says | Scout doesn't say |
|---|---|
| "Spotted something: his shot volume is up 18% since the line change." | "OMG this guy is ON FIRE" |
| "Too early to call. 6 games isn't a trend yet." | "He's definitely a breakout star!" |
| "Nothing here yet. I'm watching." | "Oops! Something went wrong :(" |

## Lines for the product

| Moment | Copy |
|---|---|
| Loading | "Scanning the ice…" (hockey) · "Reading the rally…" (badminton) |
| Empty search | "No one by that name in my notebook. Check the spelling?" |
| No data yet | "Season hasn't started. I'll be watching from the first faceoff." |
| Error | "Lost sight of the data for a second. Try again." |
| Insight callout | "Scout's eye: Hughes leads all D-men in zone entries." |
| Comparison page | "Side by side, from above." |

## Across sports

Scout belongs to the whole brand, not one sport: perched on the glass for hockey, above the net for badminton. The leaf is always volt; only the sport colour around Scout changes (`sport-hockey`, `sport-badminton`).

## States

Scout has 15 fixed states (`assets/Scout/`, or `JDA.Scout` in code). Each adds at most one prop or one change of eye to the base bird, so Scout always reads as the logo.

| State | Shows | Use for |
|---|---|---|
| Default | Base bird | Neutral presence, onboarding |
| Alert | Volt tick marks at the beak | Something new arrived |
| Happy | Smiling eye | Success, completion |
| Resting | Closed eye, "zzz" | Idle, off-season, no activity |
| Discovering | Volt sparkles | An insight or opportunity found |
| Informing | Open beak, chart speech bubble, volt lines | Tips, context, "Scout's eye" |
| Analyzing | Laptop | Running a query or model |
| Tracking | Volt ball with a dotted trail | Live views, following play |
| Thinking | Eye up, "?" | Choosing options |
| Surprised | Wide eye, volt "!" | Outliers, anomalies |
| Celebrating | Wing spread, open beak, volt bursts both sides | Milestones, analysis ready |
| Highlighting | Wing reaching toward a chart card | Key metric callouts |
| Processing | In flight, speed lines behind | Long jobs (video, training) |
| Waiting | Three dots, ground line | Waiting for input |
| Confused | Half-closed eye, tangled scribble | Errors, missing data |

Pair each state with its line from "Lines for the product" (for example *confused* + "Lost sight of the data for a second. Try again.").

## In the arena

Eight sport scenes put Scout on the ice and the court. Same bird, same leaf. On the ice Scout wears a helmet; on the court, a headband. Scout has no arms: equipment floats beside the body where a hand would hold it, so the silhouette always matches the logo. Gear is ink and slate, with volt only for stick tape, grips, shuttle corks and motion marks. Use them on sport-specific pages; use the core states everywhere else.

| Scene | Shows | Use for |
|---|---|---|
| Hockey stick | Helmet, floating stick with volt tape, puck | Hockey pages, onboarding |
| Referee | Striped jersey, whistle blowing | Rule calls, penalties, data corrections |
| Goal | Helmet, happy, floating stick, puck in the net | Goals, wins, milestones |
| Forehand | Headband, floating racket meeting an incoming shuttle | Badminton pages, rallies, onboarding |
| Smash | Headband, in flight, racket swing, shuttle diving | Big plays, highlights |
| At the net | Behind the net, eyes on the shuttle | Head-to-head and match pages |
| Umpire | On the umpire's chair with a whistle | Rulings, official results |
| Follow the birdie | Happy, watching a shuttle fly | Tracking views, tutorials, the brand pun |

## Rules

- Scout appears in empty states, loading screens, onboarding and "Scout's eye" callouts. Scout stays out of data tables and charts, where the numbers are the star.
- Use only the 15 core states, the 8 sport scenes and the logo files as drawn. A new state needs a design pass, and must keep the base silhouette, leaf and eye.
- One Scout per screen.
- Scout always faces right, toward the data.
- Brand line: *See the whole game.*
