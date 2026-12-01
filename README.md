# Spoilt for Choice: scenarios

Scenarios for the *Spoilt for Choice* workshop on AI and career decision-making. Workshop participants open it on their own phones or laptops, pick a scenario, discuss it with their group, write notes against the three prompts, and download their notes as a PDF at the end. The exercise runs for about 10 minutes.

**Live link:** https://barnandbee.github.io/scenarios/

It's plain HTML, CSS and JavaScript with no build step. The scenarios live in `scenarios.json`. Edit that file, push, and the live app updates.

## How participants use it

1. **Choose a scenario** in one of three ways:
   - **Draw a scenario** picks one at random. There are no repeats on that device until every scenario has been drawn.
   - **Browse all** lists every scenario, so people can choose their own.
   - **Add your own** lets a group work on an anonymised example from their own practice (see below).
2. **Discuss and make notes.** Under the scenario are the three prompts, each with its own notes box:
   - How might you instinctively act in/approach that scenario?
   - How might you be a ‘critical mediator’ and engage with and/or plan for student AI use in this scenario?
   - What is easy and what is difficult in the scenario?

   Notes save on the device as people type, so a reload or a locked phone doesn't lose them.
3. **Download notes as PDF.** This gives an A4 PDF with the scenario, the three prompts and their notes, plus an optional name or group. Prompts left blank get lines to write on. If someone worked on more than one scenario, each gets its own page, with the one on screen first.

Everyone in a group can do this on their own device at the same time. Nothing is sent anywhere: scenarios, notes and names stay in that browser until the person clears them.

### Dark mode

The page follows the device's light or dark setting. The **Dark mode** button in the top bar (a moon, or a sun while dark) switches between them, and the device remembers the choice. Printed slips and the notes PDF always use the light colours. On small phones the full screen button is left out of the top bar to make room.

### Add your own scenario

**Add your own** opens a short form (title, setting, scenario text) that reminds people to remove or change anything identifying. The scenario then works like any other, with notes and a PDF. Own scenarios:

- stay on the device where they were added, listed under **Your own** in Browse all
- never come up in random draws
- can be edited or deleted
- can be passed around with **Share with group**, which copies a link containing the scenario. Anyone who opens the link gets their own copy to make notes on. The text travels in the part of the link after `#`, which browsers don't send to the website.

### Group mode (optional)

The **Groups** tab deals one different scenario to each numbered group, for when you've allocated group numbers. A note at the top tells participants that otherwise they choose their own. Click a group card to enlarge it, then **Work on this scenario** to make notes. **Copy deal link** shares the whole deal.

### Keys

| Key | Does |
| --- | --- |
| <kbd>Space</kbd> | Draw a scenario (Draw view; never while typing) |
| <kbd>T</kbd> | Start/pause the 10-minute timer |
| <kbd>F</kbd> | Full screen on/off |
| <kbd>Esc</kbd> | Close an enlarged group card or the form |

The **timer** sits in the top bar and turns yellow with 1 minute left. There's no sound. To change the length, edit `TIMER_SECONDS` near the top of `app.js`.

### If the venue Wi-Fi drops

Once the page has loaded it doesn't need the network, including for the PDF. Fonts and the PDF library are stored in this repo, and a service worker (`sw.js`) keeps a copy of the site, so reloading offline works on any device that has opened the page once before.

### How AI was used to make this tool

The robot icon in the footer opens a statement on how AI was used to build the tool, at `#how-ai-was-used` (https://barnandbee.github.io/scenarios/#how-ai-was-used). It covers the human-led "bookend" approach, what Claude Code did, review, fictional scenarios, privacy, and how the approach lines up with the FACE framework and the CICA Professional Standards (2026). Printing from that page prints the statement. To change the wording, edit the `view-ai` section in `index.html`.

## Editing the scenarios

`scenarios.json` is a list of scenarios. Each one looks like this:

```json
{
  "id": 7,
  "title": "Give me the answer",
  "setting": "One-to-one guidance",
  "learning": "Decision learning",
  "text": "Mateus, in his final year, says ..."
}
```

| Field | Notes |
| --- | --- |
| `id` | A whole number, different for every scenario. It's used in links (`#scenario-7`) and to keep people's notes, so don't change ids once the session has started. |
| `title` | Shown large on screen, on the slips and in the PDF. |
| `setting` | Builds the **Setting** filter and tag. (`context` also works.) |
| `learning` | Optional. Type of career learning, e.g. a DOTS stage. As soon as two or more different values appear, a **Career learning** filter and tag show up automatically. |
| `text` | The scenario. Shown exactly as written. |

Things that break JSON: a missing comma between scenarios, a trailing comma after the last one, and unescaped double quotes inside text (write `\"` or use single quotes). If the file can't be read, the page says so.

### Change and publish

**On github.com (no software needed):** open `scenarios.json` in the repo, click the pencil icon, make your changes and press **Commit changes** (on the `main` branch).

**From your computer:**

```bash
git add scenarios.json
```

```bash
git commit -m "Update scenarios"
```

```bash
git push
```

GitHub Pages usually takes a minute or two to go live after each push. If the old version still shows after that, do a hard refresh (Ctrl+Shift+R, or Cmd+Shift+R on a Mac). GitHub can cache files for up to 10 minutes.

## Slides

The **Slides** link in the footer opens `#slides` (https://barnandbee.github.io/scenarios/#slides). That page links to the slides from the session at the 2026 NAGCAS National Conference on 30 November 2026, with a copyright note (© 2026 Barnaby Mollett) and ways to get in touch about using them. The PDF is `slides/spoilt-for-choice-nagcas-2026.pdf`. To update it, replace that file and keep the same name. The slides aren't kept for offline use, so they don't take up 4 MB on every device that opens the site.

A short note at the top of **Draw**, **Browse all** and **Groups** says the scenarios come from the conference session. It links to the Slides page for context and related research, and to the statement on how AI was used to make the tool. **Hide** minimises it to a single row, and the device remembers that until someone presses **Show**. To change the wording, edit the `context-note` section near the top of `<main>` in `index.html`.

## QR code for the session (for the facilitator)

Open https://barnandbee.github.io/scenarios/#qr to show a QR code that fills the screen under the top bar, with the web address underneath for anyone who can't scan. It isn't in the nav, and the timer and full screen (<kbd>F</kbd>) still work. Printing from that page gives a single A4 sheet with the code. The image is `qr-code.png`; to change it, replace that file with a square PNG that has a white border.

## Printing slips (for the facilitator)

1. Go to **Browse all**. Choose filters first if you only want some scenarios.
2. Press **Print slips** (shown on laptops and larger screens).
3. In the print dialog, choose A4 and set scale to 100% (or "Default"). Leave headers and footers off.
4. You get four slips per A4 page, each with the title, tags and text (no prompts). Cut along the two dashed lines.

If someone uses the browser's Print command while a scenario is on screen, they get their notes instead. This is also the fallback if a browser can't make the PDF.

## Running it locally

Browsers block `scenarios.json` when `index.html` is opened straight from a file, so serve the folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Turning on GitHub Pages (one time)

1. Make sure these files are on the `main` branch.
2. In the repo on GitHub, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, then choose **main** and **/ (root)**, and press **Save**.
4. After a minute or two the site is live at https://barnandbee.github.io/scenarios/.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page |
| `styles.css` | Layout, colours, print slips |
| `app.js` | Drawing, notes, PDF, your own scenarios, filters, groups, timer |
| `scenarios.json` | The scenarios |
| `sw.js` | Offline copy of the site |
| `qr-code.png` | The QR code shown at `#qr` (links to the live site) |
| `slides/spoilt-for-choice-nagcas-2026.pdf` | Slides from the NAGCAS 2026 session, linked from `#slides` (© 2026 Barnaby Mollett) |
| `favicon.svg`, `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `site.webmanifest` | Icons for browser tabs, bookmarks and phone home screens |
| `fonts/` | Raleway (title, headings, buttons) and Josefin Sans (text) from Google Fonts, under the SIL Open Font License (licence files included). `fonts/pdf/` holds copies prepared for the PDF. |
| `vendor/jspdf.umd.min.js` | jsPDF 4.2.1, used to make the PDF (MIT licence, in `vendor/jspdf-LICENSE.txt`) |
| `.nojekyll` | Tells GitHub Pages not to process the site |

---

Barnaby Mollett · [futurereferenced.com](https://futurereferenced.com) · [LinkedIn](https://www.linkedin.com/in/bmollett/)
