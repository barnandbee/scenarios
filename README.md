# Spoilt for Choice: scenarios

A scenario randomiser for the *Spoilt for Choice* workshop on AI and career decision-making (NAGCAS 2026).

**Live link:** https://barnandbee.github.io/scenarios/

It's plain HTML, CSS and JavaScript with no build step. The scenarios live in `scenarios.json`. Edit that file, push, and the live app updates.

## Running the session

| Key | Does |
| --- | --- |
| <kbd>Space</kbd> | Draw a scenario (Draw view) |
| <kbd>F</kbd> | Full screen on/off |
| <kbd>T</kbd> | Start/pause the 6-minute timer |
| <kbd>Esc</kbd> | Close an enlarged group card |
| <kbd>←</kbd> <kbd>→</kbd> | Previous/next group in an enlarged card |

- **Draw**: picks a random scenario. There are no repeats until every scenario in the current filter has been drawn, and the next draw after that starts a new round. **Reset** starts again. Your place is remembered in the browser if the page is reloaded.
- **Filters**: narrow the pool by setting (and by career learning type, if the data has one). Filters apply to Draw, Groups, Browse and printing.
- **Groups**: enter the number of groups and press **Deal scenarios**. Each group gets a different scenario. Click a card to enlarge it.
- **Browse all**: every scenario, grouped by setting. **Show on screen** puts one up in the Draw view.
- **Timer**: 6 minutes, in the top bar. It turns yellow at 1 minute left. There's no sound. To change the length, edit `TIMER_SECONDS` near the top of `app.js`.

### Sharing links

- Each scenario has its own address, e.g. `https://barnandbee.github.io/scenarios/#scenario-7`. Use **Copy link** on any scenario.
- A group deal is shareable too: after dealing, press **Copy deal link**. Anyone who opens it sees the same groups in the same order.

### If the venue Wi-Fi drops

Once the page has loaded it doesn't need the network again. Fonts are stored in this repo rather than loaded from Google, and a small service worker (`sw.js`) keeps a copy of the site, so reloading the page offline still works on any device that has opened it once before.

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
| `id` | A whole number, different for every scenario. It's used in links (`#scenario-7`), so avoid changing ids you've already shared. |
| `title` | Shown large on screen and on the slips. |
| `setting` | Builds the **Setting** filter and tag. (`context` also works, for older copies of the file.) |
| `learning` | Optional. Type of career learning, e.g. a DOTS stage. As soon as two or more different values appear, a **Career learning** filter and tag show up automatically. |
| `text` | The scenario. Shown exactly as written. |

Things that break JSON: a missing comma between scenarios, a trailing comma after the last one, and unescaped double quotes inside text (write `\"` or use single quotes). If the file can't be read, the page says so instead of drawing.

### Change and publish

**On github.com (no software needed):** open `scenarios.json` in the repo, click the pencil icon, make your changes and press **Commit changes**.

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

## Printing slips

1. Choose filters first if you only want some scenarios (the default is all of them).
2. Press **Print slips** in the top bar, or use the browser's Print command (Ctrl+P / Cmd+P) from any view.
3. In the print dialog, choose A4 and set scale to 100% (or "Default"). Leave headers and footers off.
4. You get four slips per A4 page, each with the title, tags and text (no discussion questions). Cut along the two dashed lines.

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

The empty `.nojekyll` file tells GitHub Pages to serve the files as they are.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page |
| `styles.css` | Layout, colours, print slips |
| `app.js` | Drawing, filters, groups, links, timer |
| `scenarios.json` | The scenarios |
| `sw.js` | Offline copy of the site |
| `fonts/` | Josefin Sans and Source Sans 3 from Google Fonts, under the SIL Open Font License (licence files included) |
| `.nojekyll` | Tells GitHub Pages not to process the site |

---

NAGCAS 2026 · Barnaby Mollett · [futurereferenced.com](https://futurereferenced.com)
