# RIWAQ | Your personal library on the web

[العربية](README.md) · [Open RIWAQ](https://riwaqelibrary.ae/)

RIWAQ helps you catalog print books, magazines, reference works, ebooks and audiobooks. Check whether you own a title before buying it, find a specific copy on a shelf, or pick up where you stopped reading. The interface works in English and Arabic.

Keep separate libraries for home and work. Search both at once, link translations and editions, and track each copy’s location, reading status and purchase history. You can start with a single book or import an existing catalog.

## Personalize and search

- Open **Settings → Interface mode**, choose **Young reader**, **Simple**, **Full** (default) or **Researcher**, then **Apply mode**. This browser-only choice never syncs with the collection. Young reader simplifies browsing and hides editing. It does not filter titles or enforce parental controls. Researcher adds field search, edition details and catalog shortcuts.
- Select **UAE libraries** to browse by emirate or branch in Arabic or English. The six Sharjah public branches link to their shared catalog. The directory includes [ELIA public entries](https://www.elia.ae/library-directory) and additional national and specialist resources. Check access and opening status with each provider, especially historical listings.
- Open a TXT, EPUB or text-based PDF in the reader and select **Find in book**. Use **Return** to revisit your starting page. Search is local, limited to the first 1,000 matches, and works within individual reader pages. PDF matches highlight the excerpt and open the page. Image-only pages require separate OCR.

## Illustrated user guide

[Read the PDF](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf) · [Download Word](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.docx) · [Browse Markdown](public/guide/en/Riwaq-User-Guide.md)

![Library selector and reading progress in English](public/guide/en/images/2.png)

## Try it with one book

1. Open the site in a regular browser window. Select **English** if the interface opens in Arabic. Explore the sample collection or choose **Start empty**.
2. Choose **Edit** to name your library. Select **Add item**, enter a title, author and shelf location, then choose **Save to library**.
3. Search for a word in the title, open the card and update its reading status. Select **All libraries** to include other collections.
4. In **Import & export**, download a dated JSON backup for each library. Keep original ebook and audio files separately.

## What you can do

| Task | How RIWAQ helps |
| --- | --- |
| Describe an edition | Scan a barcode, look up an ISBN or search by title and author. Check suggested covers, publisher and year against the copy you own. |
| Organize a collection | Use Dewey or Library of Congress classes, local call numbers, subjects and shelf photos. Track missing volumes and loans between libraries. |
| Shop and audit | Check your holdings at a book fair, keep a wish list, print copy labels, take inventory and report purchase costs across currencies. |
| Read and listen | Open PDF, EPUB and TXT files. Play supported MP3, M4A, M4B, WAV and OGG recordings. Save selected files offline and resume in the built-in reader. |
| Catalog online purchases | Import links and lists for Apple Books, Kindle and Neelwafurat. Search Shamela and Hindawi or authorize a Google Books shelf. Store profiles organize purchases by account and country. Protected titles open with their original providers. |
| Move an existing catalog | Preview field mappings and duplicates in Excel, Word tables, CSV or RIWAQ JSON. Review changes and recover previous versions where available. |

## Storage and privacy

RIWAQ stores local data in the current browser profile and site origin. Clearing site data can remove the local library. A new device, a private window or a different domain starts with separate storage.

- **Catalog sync** is optional. Use the same Google Drive, Microsoft OneDrive or Apple iCloud account and matching categories on each device. Sync merges changes, including deletions. Back up before the first merge.
- **Reading files** require a separate opt-in. Select only files you have permission to copy. A synced cover alone does not mean the book file has uploaded. RIWAQ adds no separate encryption layer over the provider’s protection.
- **Metadata lookup** can send identifiers, titles and author names to enabled sources. Review source preferences before running maintenance. Optional cloud maintenance requires a separate personal worker.

## Run locally

Use Node.js 22.12 or later. From the repository root run the following commands.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. For a production build and browser tests, run the following commands.

```sh
npm run build
npx playwright install chromium
npm test
```

Serve the contents of `dist/` over HTTPS. A self-hosted deployment needs its own registered OAuth origins and redirects for cloud sign-in. Keep private credentials out of browser code.

## Technical references in Arabic

[Cloud account setup](CLOUD.ar.md) · [Reading files and positions](DIGITAL-CLOUD.ar.md) · [Optional maintenance worker](service/README.md) · [Implementation notes](README.md)

[License](LICENSE)
