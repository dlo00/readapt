# ReAdapt

ReAdapt is a Chrome extension that notices when you are skimming a web article and adapts the page to help using only your scrolling. It compares how long each paragraph stays on screen, and how fast you scroll, vs your reading speed. When you skim, key sentences are highlighted and then a key points panel is offered. A trail on the right hand side also records sections you might've skimmed. No eye tracker or camera is needed, and nothing leaves your browser.

Built as a research prototype for an HCI course at Stony Brook University, Fall 2026.

![ReAdapt on a Wikipedia article](docs/demo.gif)

## Install

1. Download or clone this repository.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension` folder.
4. Pin the yellow **R** icon from the puzzle-piece menu.

## Use

1. Open an article, for example a Wikipedia page, and click the **R** icon. Click it again (or the X in the toolbar) to turn ReAdapt off.
2. Read normally: the page stays as it is. Skim: key sentences light up and the rest of the text fades.
3. Keep skimming: ReAdapt offers the **Key points** panel. **Outline** shows each section and how much of it you read.
4. The bar on the right edge is your reading trail: blue = read, yellow = skimmed, grey = not seen. Click it to jump.
5. **Finish** shows a recap of skimmed sections and lets you copy an anonymous session log.

Toolbar settings:

| Setting | Options | What it does |
| --- | --- | --- |
| Adapt | Auto, Skim, Close | Auto follows the detector; Skim and Close override it (Close tracks with no highlighting) |
| Goal | Find something specific, Study it closely, Get the gist, Just browsing | Changes when ReAdapt offers key points; *Study* instead points out sections you skimmed |
| Speed | 180, 230 (default), 300, 400 words per minute | Your reading speed, which all detection is relative to |

## Repository structure

```
readapt/
├── extension/          The Chrome extension (Manifest V3)
│   ├── manifest.json   Extension metadata and permissions (activeTab, scripting)
│   ├── background.js   Service worker: injects content.js when the icon is clicked
│   ├── content.js      Everything else: detection, adaptation and the overlay UI
│   └── icon*.png       Toolbar icons
├── prototype/
│   └── index.html      Earlier standalone prototype on sample text (open in a browser)
└── docs/
    └── demo.gif        Demo recording
```

### How `content.js` is organized

`content.js` runs once per click. If ReAdapt is already on, it turns it off; otherwise it builds the overlay. Its sections, in order:

| Section | What it does |
| --- | --- |
| Find the article | Locates the article body (Wikipedia's content area, `article`, `main` or `body`) and keeps paragraphs of 25+ words, skipping infoboxes, tables, figures and references |
| Text analysis | Splits paragraphs into sentences, maps sentences to text ranges, scores sentences by word frequency and picks each paragraph's key sentence(s); computes word counts and a difficulty factor |
| Page styles | Registers the highlights with the CSS Custom Highlight API and a constructable stylesheet, so the page's layout and DOM are never changed |
| Overlay UI | Builds the toolbar, reading trail, side panel and pop-up inside a Shadow DOM, isolated from the page's CSS |
| State | Settings (speed, goal, mode), saved in `localStorage`, and the session log |
| Tracking | An IntersectionObserver marks which paragraphs are in the reading zone (middle of the screen) |
| Trail | Draws one trail segment per paragraph, positioned by its place in the article |
| Panel | Renders the Key points, Outline and Recap views, and handles jumping to a paragraph |
| Toast | The pop-up used for suggestions and nudges |
| Main loop | Runs every 250 ms: adds dwell time, computes live pace and skim intensity, updates highlights, the mode label, the trail, and suggestions |

## How detection works

ReAdapt uses two signals:

- **Paragraph labels (trail and recap).** Each paragraph's expected time = words ÷ reading speed × 60 × a difficulty factor (0.85–1.35, from word and sentence length). Time in the reading zone ÷ expected time: 0.75 or more = read, 0.40–0.75 = partly read, under 0.40 = skimmed. Time stops counting when the tab is hidden or after 15 s without input.
- **Live skimming (highlights and suggestions).** Scroll distance over the last 5 s × words per pixel gives your pace in words per minute. Skim intensity = (pace ÷ reading speed − 1.4) ÷ 2, clamped to 0–1, then smoothed over about 2 s. So skimming starts above 1.4× your reading speed and is at full strength at 3.4×.

Key sentences come from frequency-based extractive summarization: sentences that use the article's most frequent content words score highest, with a small bonus for a paragraph's first sentence. No AI model is used. This could be a next possible step, since frequency doesn't always mean key words.

The thresholds (1.4×, 0.40, 0.75) were chosen by hand and are being validated in a pilot study.

## Limitations

- Scrolling cannot tell reading from staring or thinking; an eye tracker can.
- Works best on pages with clear article paragraphs (Wikipedia, most news and blogs).
- Images inside an article count toward its height, so pace is underestimated on image-heavy pages.

## How it was built

I designed the research question, interaction design and evaluation. The code was developed with partial AI assistance (Claude), tested and iterated over by me.
