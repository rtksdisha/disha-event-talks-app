# BigQuery Release Notes Explorer & Tweet Composer

A modern, responsive web application built with Python Flask, vanilla HTML5, CSS3, and JavaScript. The app retrieves Google Cloud's official BigQuery release notes XML feed, parses it into structured date-grouped items, and enables users to browse, search, filter, and draft customized tweets about any update.

## Features

- **Real-Time Parser**: Connects to the BigQuery XML feed, splits multiple release items published on the same day (e.g. separates Features, Announcements, and Issues), and presents them in clean interactive cards.
- **Smart Offline Caching**: Implements automatic local caching of feed data. If Google's servers are unreachable or the user loses internet connection, the system gracefully falls back to cached data and alerts the user with status notifications.
- **Interactive Search & Category Filters**: Allows users to filter the release feed instantly by type (Features, Announcements, Issues, Deprecations) and search by text in real-time.
- **Twitter/X Tweet Composer**:
  - Automatically drafts a tweet containing the update type, summary, and official documentation URL.
  - Dynamically truncates description text to ensure the tweet stays within the 280-character limit.
  - Displays a pixel-perfect mock Tweet Preview showing how the post will look on Twitter/X in dark mode, including syntax highlighting for hashtags, handles, and URLs in real-time.
  - Implements a circular visual progress bar indicating character count.
  - Provides a single-click "Post on X" button which utilizes X Web Intents to launch the browser with the precomposed post, alongside a "Copy Text" action.

---

## File Structure

```text
/Users/disha/Documents/kaggle/agy-cli-projects
├── app.py                      # Flask backend (Feed fetching, XML parsing, caching API)
├── bigquery-release-notes.xml  # Seed file (Local feed fallback)
├── README.md                   # Setup and user guide
├── static/
│   ├── css/
│   │   └── style.css           # Vanilla CSS styles (Glassmorphism dark theme, layouts, animations)
│   └── js/
│       └── app.js              # Vanilla JS frontend (State management, search/filter, composer logic)
└── templates/
    └── index.html              # Main HTML UI structure
```

---

## Getting Started

### Prerequisites
Make sure you have Python 3 (3.9+) installed on your machine.

### Running the App
The application is preconfigured with a Python virtual environment and ready to run.

1. **Open your terminal** and navigate to the project directory:
   ```bash
   cd /Users/disha/Documents/kaggle/agy-cli-projects
   ```

2. **Activate the virtual environment**:
   ```bash
   source .venv/bin/activate
   ```

3. **Start the Flask development server**:
   ```bash
   python app.py
   ```
   You should see output indicating that the server is active:
   `* Running on http://127.0.0.1:5000`

4. **Open in Browser**:
   Open [http://127.0.0.1:5000/](http://127.0.0.1:5000/) in your web browser.

---

## Technical Details

- **XML Parsing**: Uses python's native `xml.etree.ElementTree` to parse the Atom XML feed.
- **Content Splitting**: Google groups release notes by day inside `<entry>` elements, placing separate updates in standard HTML structure (`<h3>Category</h3> <p>Details...</p>`). The parser uses regex partitioning to cleanly divide these into individual, select-and-tweet-compatible items.
- **HTML Cleanup**: Sub-items are stripped of HTML tags for text drafting using a regex-based plain-text converter while keeping raw HTML rendering for the web view.
- **X/Twitter Web Intent**: Uses the official endpoint `https://x.com/intent/tweet?text={content}` to hand off the finalized text to X safely without requiring private API credentials or OAuth.
