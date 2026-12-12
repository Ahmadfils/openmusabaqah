# OpenMusabaqa

<p align="center">
  <img src="public/icons/openMusabaqa-logo.svg" alt="OpenMusabaqa" width="150" height="150" />
</p>

<p align="center">
  <strong>A calm, fair, and beautiful home for Quran competitions.</strong>
</p>

<p align="center">
  <a href="#what-it-is">What it is</a> •
  <a href="#who-it-is-for">Who it is for</a> •
  <a href="#how-a-competition-flows">How it flows</a> •
  <a href="#one-platform-four-views">The views</a> •
  <a href="#getting-started">Getting started</a> •
  <a href="CONFIGURATION.md">Configuration</a>
</p>

---

<a id="what-it-is"></a>
## What it is

OpenMusabaqa brings everyone in a Quran competition into one shared space. Organizers set up the event, judges receive the right passage and record their marks, the stage knows whose turn is next, and the audience follows the results as they happen — without juggling spreadsheets, group chats, and paper score sheets.

It is free, open source, and designed to feel warm rather than corporate: turquoise and gold, quiet typography, and generous space, inspired by Islamic calligraphy and geometric art. It works on phones, tablets, and computers, and can be added to a home screen like an app.

<a id="who-it-is-for"></a>
## Who it is for

| You are | You can |
| --- | --- |
| **An organizer** | Create a competition, add groups and participants, invite judges, choose the passages, and decide what the public is allowed to see. |
| **A judge** | Open your screen, read the passage, and record a score with notes — calmly, one turn at a time. |
| **A stage host** | See the next number and reveal each participant's passage to the judges. |
| **An audience member** | Discover competitions, follow the live stage, and watch the rankings grow. |
| **A sponsor or partner** | Show your support on the public site and follow the impact of the event. |

<a id="how-a-competition-flows"></a>
## How a competition flows

```mermaid
flowchart TD
    A["An organization registers"] --> B["The contact email is confirmed"]
    B --> C["An organizer sets up the competition"]
    C --> D["Groups and participants are added"]
    D --> E["Judges are invited with ready-to-use sign-ins"]
    E --> F["The competition goes live"]
    F --> G["The stage reveals the next passage"]
    G --> H["Judges read and score"]
    H --> I["Rankings update for the audience"]
    I --> J{"More turns?"}
    J -->|Yes| G
    J -->|No| K["Results are finalized and shared"]
```

A single organizer can run the whole event from one console, while judges and the audience only ever see what they need.

<a id="one-platform-four-views"></a>
## One platform, four views

```mermaid
flowchart LR
    subgraph People
        Organizer["Organizer"]
        Judge["Judge"]
        Stage["Stage host"]
        Audience["Audience"]
    end

    subgraph Views
        Console["Organizer console<br/>setup · people · live control"]
        JudgeView["Judge screen<br/>passage · scoring"]
        StageView["Stage screen<br/>next turn"]
        Public["Public site<br/>competitions · live results"]
    end

    Organizer --> Console
    Judge --> JudgeView
    Stage --> StageView
    Audience --> Public

    Console --> JudgeView
    Console --> StageView
    StageView --> JudgeView
    JudgeView --> Public
```

- **Organizer console** — the control room: competitions, groups, participants, judges, what the public can see, and a live view of the room.
- **Mushaf reader** — judges can open the assigned passage in the authentic 604-page Madinah Mushaf, score beside the page, jump by page, surah, juz, or hizb, and keep reading offline once pages are cached.
- **Judge screen** — the passage in Arabic with clear navigation, a place for the score, and room for observations.
- **Stage screen** — one job done well: pick the next number so the right passage appears for the judges.
- **Public site** — competitions to discover, live standings, the story of the event, and a way to stay in touch.

## What makes it feel different

- **Fair by design.** Every judge scores independently, and rankings are calculated inside each group.
- **Private when it needs to be.** Organizers decide whether a competition is public, private, or shows results without points. Only organizers can make that choice.
- **Live without the noise.** Scores and standings refresh on their own, so nobody has to shout the latest number across the hall.
- **At home on any screen.** The same competition looks right on a phone in the audience and on a large display at the venue.
- **Bilingual by nature.** Arabic passages sit alongside clear, readable controls.
- **Kind to slow connections.** If the room's internet stumbles, the screens keep working and catch up on their own.

<a id="getting-started"></a>
## Getting started

Everything needed to install, configure, and run the platform lives in **[CONFIGURATION.md](CONFIGURATION.md)**. In plain terms, the path is:

1. Prepare the tools listed there.
2. Copy the example settings and fill in your details.
3. Create the starter organizer accounts.
4. Start the app and open it in your browser.

> The setup guide also covers email delivery, optional live updates, deployment, and troubleshooting.

## Learn more

- [Configuration and installation](CONFIGURATION.md)
- [Setup and starter accounts](docs/setup-and-seed.md)
- [Live stage guide](docs/live-stage-upgrade.md)
- [Email setup](docs/BREVO_CONFIGURATION.md)
- [How the platform is built](docs/architecture.md)
- [Security and sign-in](docs/auth-and-security.md)

## Contributing

Contributions of every size are welcome — from a clearer sentence to a new feature. Please read [CONFIGURATION.md](CONFIGURATION.md) to get the project running locally, then open an issue or a pull request to share your idea.

## License

OpenMusabaqa is released under the [MIT License](LICENSE). You are free to use, modify, and share it, with attribution.
