# RIWAQ | Your personal library on the web

[العربية](README.md) · [Open RIWAQ](https://riwaqelibrary.ae/)

RIWAQ helps you catalog print books, magazines, reference works, ebooks and audiobooks. Check whether you own a title before buying it, find a specific copy on a shelf, or pick up where you stopped reading. The interface works in English and Arabic.

Keep separate libraries for home and work. Search both at once, link translations and editions, and track each copy’s location, reading status and purchase history. You can start with a single book or import an existing catalog.

## RIWAQ 2.0 beta · Version and build

Settings and About show the app version, build ID and UTC build date. The suffix in `2.0.0-beta.52` identifies the fifty-second beta. Each build gets an independent ID, including deployments of the same version to different hosts. Report the URL and both identifiers when troubleshooting. Compare them with [the published build](https://riwaqelibrary.ae/release.json) to spot a cached copy.

- Young reader shows up to four covers per page. Pick **My books**, **Read** or **Listen**, then tap a cover. The gear lets you return to the full interface. This layout does not enforce parental controls.

### Accessibility

- Choose **Settings → Interface mode → Older readers → Apply mode** for larger text and buttons and a book list. Returning to Full restores the previous view.
- Open **Settings → Accessibility · This device**. Combine high contrast, extra spacing and reduced motion as needed. Hide or show individual home screen tools. **Reset accessibility** resets only these options.
- Press Tab to move between controls. Activate **Skip to books** with Enter to reach the results. Escape closes the open dialog.
- Under **Young reader settings lock**, enter the same 4 to 8 digits twice and enable the PIN. In Young reader mode, opening settings now requires that PIN. To turn it off, unlock settings and select **Remove PIN**. Keep the PIN safe. It cannot be recovered. Clearing site data can erase the local library.
- Accessibility options and the PIN stay in this browser on this device. The PIN does not encrypt the library or restrict access to books.

### Language and regional formats

Interface counts and dates use Western digits `0–9` across all languages. Date order, calendar and number separators follow the chosen locale. Titles and imported text keep their original digits.

1. Open **Settings → Interface language**. Choose from 29 options covering Arabic, English, French, Spanish, Hindi, Urdu, Persian, Bengali, Portuguese (Brazil or Portugal), German, Italian, Russian, Turkish, Chinese (Simplified or Traditional), Japanese, Korean, Hebrew, Indonesian, Malay, Vietnamese, Thai, Filipino, Malayalam, Tamil, Swahili, Dutch and Polish. Except for Arabic and English, these are machine-translated previews with selected corrections. Some instructions and warnings remain in English. Check the wording before confirming irreversible actions.
2. Choose number and date formats independently. For example, select `ar-EG` for Egyptian number formatting and `en-GB` for British dates. You can type a browser-supported BCP 47 locale. Try `ar-SA-u-ca-islamic-umalqura` for the Umm al-Qura calendar where supported.
3. Review the examples and choose **Apply language**. Clear either format to follow the interface. Regional settings and preview languages are browser-local. Arabic and English retain their existing sync behavior.
4. These preferences affect display, including library counts, valuation, loan dates and recovery timestamps. Identifiers, stored values, date inputs and calendar exports stay canonical. Native controls may use device settings. Tabular exports in preview languages retain English field names and choice labels for reliable reimport.

Catalog and flexible page search match variants such as کتاب ۱۲۳ and كتاب 123, or Łódź and lodz. The assistant links selected concepts such as history across languages. Original strings and record keys are preserved. No text goes to a translation service. OCR languages are unchanged.



- Developers can add a trusted UTF-8 JSON pack under `locales/<BCP-47 tag>.json` following `fr.json`. Provide the native name, direction (`rtl` or `ltr`) a review stage (start with `preview`) and messages keyed by English text. Run `npm run --silent i18n:report` for coverage. Set `reviewed` only after language and library terminology review. Review interpolated strings as application code. The build discovers packs automatically. The Hindi and Urdu drafts were generated locally with IndicTrans2 and edited for key workflows. Runtime translation uses bundled strings without uploading user text.

## Backups and recovery

### Protect a library on this device

1. Open **Settings → Backups & restore → Local recovery points for this library → Periodic backups and retention on this device**. Select 15 minutes, one hour, six hours or one day and 10, 20 or 30 points per library. Choose **Save policy**. Defaults are one hour and ten points.
2. The app still saves after edits, rolls automatic points forward within the interval and checks on return. Periodic checks run while the app is visible and skip unchanged data. This policy covers all libraries in this browser. It does not schedule uploads or encrypted downloads.
3. Select **Save now** before a large import. Open a point and select **Pin point** to keep it outside the limit. Pinned points consume storage. Reducing the limit expires the oldest excess unpinned points on the next save.
4. In a preview, open **Restore selected items**. Search by title, author or ISBN. Selections persist across searches. Check the count and confirm **Restore selected**. This recovers entire records and may sync changes. Other records, the library card and shelves stay unchanged. Items moved to another library stay there. A safety point is created first.
5. Use **Restore this version** only for full rollback, including the card, shelves and moving newer additions to trash. Pinning cannot protect against device loss or cleared browser storage.

### Encrypted external file

1. Open **Settings → Backups & restore** in Full mode. Local recovery points apply to the selected library and can disappear when browser storage is cleared.
2. To back up all libraries on this device together, enter a strong password of at least ten characters. Expand **Create external backup**, repeat the password and download the encrypted `.riwaq` file. Store your password separately. Lost passwords cannot be recovered.
3. To test the file, enter its password and choose **Verify or restore a file → Verify and preview**. Check the date, names and counts. Close the preview to finish without writing.
4. To recover, select **Restore as new libraries** and confirm once. Use the library picker to review the copies. Each restore adds separate libraries that may sync to other devices. Allow room for the extra copies.

The encrypted file includes catalog records, saved covers, library cards, shelf photos and pins. Keep book and audio files separately and reconnect them as needed. Accounts, preferences, history and previous snapshots are excluded. The app authenticates the archive before preview and inserts records under fresh IDs in one IndexedDB transaction.

## Personalize and search

- Open **Settings → Interface mode**, choose **Young reader**, **Simple**, **Older readers**, **Full** (default) or **Researcher**, then **Apply mode**. This browser-only choice never syncs with the collection. Young reader simplifies browsing and hides editing. It does not filter titles or enforce parental controls. Researcher adds field search, edition details and catalog shortcuts.
- Select **UAE libraries** to browse by emirate or branch in Arabic or English. The six Sharjah public branches link to their shared catalog. The directory includes [ELIA public entries](https://www.elia.ae/library-directory) and additional national and specialist resources. Check access and opening status with each provider, especially historical listings.
### Search inside books and references

1. Choose a library or **All libraries**. Filter the collection or clear any previous title search. **Search inside books and references** appears below the search bar when the current results include supported files, contents or notes. Sample collections and Young reader mode omit this control.
2. Enter a word or phrase and choose files, contents, notes or all three. **Flexible** handles Arabic vocalization, Latin accents, case and Arabic, Persian and Western digit variants. Try “cafe” to find “CAFÉ”. **Whole words** excludes partial words.
3. Select **Find**. Review highlighted excerpts and choose **Preview page** to inspect a file without saving or syncing your reading position. TXT and EPUB show a highlight in the reader. PDF opens the page with the match highlighted in the results excerpt. Stopping retains visible matches until you change the search or close the dialog.
4. Indexed copies or available local files are scanned sequentially on demand. RIWAQ does not upload text or store the query in search history. Large collections may take time. Results are capped at 25 per item and 300 overall. For up to 1,000 matches in one file, open it and select **Find in book**. Use **Return** to revisit your starting page.
5. Check the counts of unreadable files or pages and pages without text. Relink original files as needed. Search does not download store books or run automatic OCR. Save OCR text in contents or notes to make it searchable. PDF pages are matched individually. TXT and EPUB phrases can span two adjacent reader pages.

### Linked folders

In the digital library, choose **Linked folders → Link folder** once per trusted folder. Use a desktop browser with persistent directory handles and Web Locks (such as Chrome or Edge). Grant read access only. The active library scans on opening, return and every 5 minutes while visible. It includes subfolders and adds supported PDF, EPUB and TXT files up to 300 MiB each by content hash. Unchanged size and modification time skip repeat reads. Changed originals are flagged and missing originals never remove records. Scanned pages may require manual OCR. Use Scan now, Pause, Resume, Renew permission or Unlink folder per source. Unlinking removes folder access in the app and retains cards and indexes. Folder handles, names of source paths and unencrypted text indexes stay local. Cards including fallback titles and covers follow existing sync and maintenance settings. Clearing site data removes local links. On unsupported browsers, use Add digital to import manually.

### Batch text indexing

Use **Check file readiness** to verify the selected format locally before indexing. File details list inaccessible originals first and show whether a local index remains. Choose **Index available files only**, or **Relink and save local copies** on a trusted device. Unencrypted copies stay in this browser until removed or site storage is cleared or evicted. You can save session files directly. Supported browsers also offer links without copying, subject to permissions and file availability. Session-only links expire on reload. Use **Forget local file** on the record to remove local access for all libraries on this device. Matching uses content and size, even after renaming. Store links and records without a file fingerprint need a supported original first. **Retry failed files only** targets failures in the open dialog within the current format and batch limit.

1. In a single library, open the digital tab and choose **Index current library**. This includes the entire current library regardless of display filters. For a filtered subset open **Search inside books and references** instead. Choose PDF, EPUB, TXT or all three.
2. Check unique files and how many lack a local index. Identical files share one index. Link a supported local file for URL-only items. No store downloads are attempted. Records remain searchable even when their files are unavailable.
3. Start with 10, 25, 50, 100 or all remaining files. The limit counts new attempts including failures. Reused indexes do not consume it. Files are processed sequentially, prioritizing text files and grouping PDFs by OCR languages when enabled.
4. Enable OCR only if needed. Optionally use recognized catalog language tags, falling back to the one or two languages selected in the controls. Language is not inferred from page images. First use may download language packs.
5. Keep the page open. Select **Stop after current page** and wait for progress to stop. Run again with the same settings after reloading. PDF checkpoints are saved every 16 pages, after successful page recognition and on a normal stop. Abrupt closure can require some reprocessing. An interrupted EPUB or TXT file restarts from the beginning. A previous complete index remains available until its replacement succeeds.
6. Review failed files and pages without text. Relink originals as needed and retry. The batch stops on low storage. Each file is limited to 10,000 pages or sections and 6,000,000 extracted characters. Indexes and checkpoints are local, unencrypted and excluded from sync. **Clear device index** clears text indexes and checkpoints across libraries for this site and browser, preserving books and quotations.

### Local indexing and advanced search

1. In **Search inside books and references**, choose files and optionally filter by part of an author’s name under **Author and advanced search**. Library filters, scope and author determine the files to index. The query applies when you select Find.
2. Open **Local index and OCR**. For scans, enable OCR on PDF pages without text. Select one or two languages and **Index selected files**. Keep the dialog open and start with a small batch. Completed files are saved individually and reused by content hash. Select different languages to repeat OCR. Existing PDF text takes priority even when its quality is poor.
3. PDF OCR supports Arabic, English, French, Spanish, German, Italian, Portuguese, Russian, Hindi, Urdu, Persian, Turkish, Simplified Chinese, Japanese, Korean, Hebrew, Bengali and Indonesian. Additional models download on first use. Page images stay on the device.
4. Enable Boolean search and try `"New York" AND art NOT museum OR Tokyo`. Operators are uppercase. Quote phrases. AND and NOT bind before OR within a single page or field. Parentheses are unsupported. Each positive match is highlighted separately.
5. Select **Save quotation and reference**. Edit the excerpt and draft reference and check them against the source. PDF page numbers use file order. EPUB and TXT use reader pagination. Select **Save to notebook** and export TXT or RIS. RIS fields use catalog data at save time with the edited reference and quotation in N1 and N2.

**Storage privacy** Text indexes stay local. Quotes are stored locally without additional encryption and have separate backup and sync options. Copies can persist after unlinking or removing a title. Use **Settings → Index and quotation notebook** to clear the index independently or delete individual quotes. Export quotes before clearing site data. Preview requires the original file. Files exceeding 6 million UTF-16 units or 10,000 pages, or available storage, are skipped during indexing. Ordinary search remains available for accessible files.

## Home search

Type in the home field and press **Search** or Enter. Riwaq chooses the search method automatically. **Add item** is above the field. The young reader view keeps its simplified controls.

- Catalog results filter as you type. Exact names, titles and identifiers take precedence, even when a title is a question.
- Questions, comparisons and summary requests show matching items below the home search field. Select a title to open its record. Try “Why are sea levels rising?” This searches the current library or all libraries when cross-library search is active, independently of display filters. You can continue with embeddings in the assistant.
- Routing uses language cues, punctuation and catalog matches. Short phrases can be ambiguous and longer unmatched phrases may open the assistant. Riwaq does not save unfinished typing or routed questions to recent searches. Submitted catalog lookups follow your history preference.

### Follow up and check sources

- Try “List books discussing national strategic planning”. Each result shows where the match occurred and how many concepts matched. A title match alone cannot establish what a book says. Cross-language matches use available concept families or optional local embeddings.
- Choose **Ask a follow-up** and enter “Compare the first two”, “Summarize them”, or “What about Sharjah?”. You can select items and ask “Compare the selected books”. The previous subject and result IDs stay in page memory. **End search** clears context. Follow-ups use language patterns and may miss ambiguous references.
- Open **Analyze results and sources**. Check the counts of indexed excerpts and distinct records. A warning flags different numbers with the same unit or differences in negation in passages sharing terms. Check dates and context before concluding the sources disagree.
- Export matching or selected references, available excerpts and the optional draft as Word, Markdown or TXT. **Print or save PDF** uses the system print dialog where available. Reports can contain personal notes.

### Retrieval-augmented generation (RAG)

1. Review the research brief. Riwaq gathers up to five distinct excerpts from indexed text, contents or personal notes, labeled by source. Titles alone cannot support a draft. Selecting records narrows the evidence. Comparisons require excerpts from at least two distinct records.
2. For part of an indexed book, choose **Summarize a book range** and set the pages or reader sections. Use short ranges of up to five overlapping chunks of approximately 330 characters each. Divide longer chapters into smaller ranges. Oversized selections are rejected to avoid silent omissions.
3. Expand **Optional local generation**. Choose an answer, summary or comparison and select **Generate draft on device**. The browser downloads about 519 MB of [Qwen2.5-0.5B-Instruct](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct) files on demand plus a local runtime. This requires additional RAM and may be slow on phones. Hosting services see normal connection information. Questions and excerpts stay on the device. Downloads may repeat if caching fails. **Clear generation model** removes its cached files for this origin.
4. Check the short draft against the numbered passages. Riwaq infers a report type, prioritizes concepts found together and links citations to excerpts. It checks reference numbers, numerical values and shared terms and can attach the sole reference automatically. These checks cannot establish that a claim follows from the source. Missing evidence or citations can suppress a draft. Verify originals, especially OCR. Review the TXT report before sharing as it includes the question, excerpts, references and any available draft.

**Optional persistent vector index**. Enable **Reuse and save vectors on this device without encryption** for a vector search. A separate browser database stores vectors, content hashes and timestamps, without passage text or questions. It is excluded from backups and sync. Vectors can reveal information about content. Changed text gets a different key. Stale entries can persist until eviction or **Clear vector index**. Clear it before handing over a shared device. The index, model cache and text index are independent.

## Ask Riwaq

Open **Discover → Ask Riwaq**. Try “Which books do I have about the history of Andalusia?” to find titles such as *تاريخ الأندلس*. Local semantic search uses a limited multilingual concept vocabulary and normalized word matching. Inspect the related words or switch off semantic expansion. Check excerpts for ambiguous terms.

- Use **Query options** to select a library or unread records. For specialized terminology try a single search word and add comma-separated alternative words. Alternatives count toward the first concept. Riwaq does not save questions.
- Search covers catalog fields including contents and notes, plus texts already indexed on this device. Prepare files under **Search inside books and references → Local index and OCR**. The local index is unencrypted. Select **Indexed text only** to exclude catalog fields.
- Ranking prioritizes concept coverage, then field weights and direct matches. **Evidence by concept** shows matches that may span several fields or pages. Check OCR against the original. PDF locators refer to file pages and TXT or EPUB locators to reader sections.
- Start a separate search from recurring terms in matching titles and series. Select records to compare excerpts above the results or download a plain text bibliography. Check edition metadata and citation style before academic use.
- The missing classes shortcut opens Library insights. Check the scope there and consider incomplete classification before drawing conclusions.

### Advanced semantic search with embeddings

In **Ask Riwaq**, enter your question, expand **Advanced semantic search** and choose **Search with embeddings**. **Find** continues to use basic search. Try “How can I sleep better?” to retrieve texts about insomnia in other languages. Separate up to three topics with a semicolon, such as “melting glaciers; rising sea levels”. **Evidence by concept** shows the nearest passage per topic in each record. These may be on different pages.

- On demand, the browser downloads about 135 MB of [multilingual E5 model files](https://huggingface.co/Xenova/multilingual-e5-small) from Hugging Face and a runtime of about 11 MB from the site. The host receives normal connection information. Questions, texts and vectors stay on the device. Riwaq verifies the model file hashes and tries to cache these files in the browser. **Clear local model** deletes the dedicated model cache for the current origin. Browser eviction can require another download.
- By default vectors are computed in memory. Up to 10,000 distinct passages are reused while the assistant remains open. Closing it releases them. No changes are made to backups, sync or the local text index. If loading or inference fails, Riwaq falls back to basic search.
- Narrow the scope by library, unread status or indexed text under **Query options**. You can stop early and see partial results or cancel. Alternative words apply to basic search. Index files locally first to include their contents.
- Scores measure similarity. For each record Riwaq takes the best cosine similarity per topic and averages the mean and minimum of these scores. The first group shows up to 10 records within 0.02 of the leading score. **More** reveals lower ranks. Even the closest match may be irrelevant. Quality varies by language.
- **Similar passages in other books** uses the first 220 characters of a passage and excludes the original record. The reading path suggests up to five unfinished titles among close results. Verify sources before citing them.

## Library insights

Open **Discover → Library insights** and choose one library or all libraries. Select a bar or a country, then switch tabs to explore that selection. For example, select Japan on the map and open Subjects to see which classes are most common among those publications. Use **View records** to inspect titles or **Clear filters** to reset the selected scope. Counts refer to records, each of which may include several volumes.

- **Subjects** shows Dewey and Library of Congress classes. Check unclassified records before treating an empty class as a collection gap.
- **World and languages** shows publication countries, languages and publication years. Enter a name or ISO code such as AE or JPN in Publication country. Unrecognized names remain in the list. This illustrative map uses simplified public domain [Natural Earth](https://www.naturalearthdata.com/) Admin 0 countries at 1:110m and 1:50m. Small territories have approximate markers.
- **Reading** counts completion years for read records. Enter a year or a date such as 2024-03-15 in Date read. Authors earn one point per record and two extra points per rating of 4 or 5.
- **Growth and cost** groups current holdings by acquisition year. Undated records are excluded from the cumulative series. Recorded purchase prices per record are summed separately in original currencies. Invalid prices and currencies are excluded. These totals describe historical spending and do not estimate current market value.

Both new fields are optional. Analysis reads matching extra columns from earlier imports locally without rewriting records. **Export Excel** saves aggregate tables for the selection. Use **Print or PDF** to save a PDF via the print dialog. Review library and author names before sharing.

## Grow my library and plan a book fair visit

Open **Discover → Grow my library**. You can also start in **Book fair** after typing a title or scanning a barcode. The term transfers to the search form and stays local until you choose **Search**.

1. Expand **Possible missing parts and issues**. Records are grouped by series or work, edition and publisher. Gaps run from 1 through the highest recorded part or declared total, up to 2,000. Check the numbering before buying. Select a number to search or add it to your fair list.
2. **Suggestions from my libraries** shows up to five authors and five publishers. Each item contributes one point plus two more for a rating of 4 or 5. Select a name or enter a topic. Choose **Follow** to save the search on this device.
3. **Search** sends the term to Open Library and Google Books. Author and publisher searches request newest results first. Unmatched items appear first within each source. Each source returns up to 12 results, subject to quotas. After the first successful check, repeat a saved search to see newly encountered results. The device remembers up to 200 links per follow per source. Older books may appear as newly indexed results. No background alerts are sent.
4. Open **Editions and translations** on an Open Library work and load editions in batches of 12. Compare language, publisher, date and ISBN. Matching checks all libraries using titles, uniform titles, author aliases and equivalent valid ISBN-10 and ISBN-13 numbers. Shared titles may cause false matches. Catalogs may omit translations.
5. **Compare availability** shows links to external catalogs and stores. Where supplied, the source’s reading or sale status appears on the result. Record a provider, availability, price and currency or a note. These dated observations are local and may differ from current stock. Remove outdated checks as needed.
6. Choose **Add to fair list**. Review matches before accepting an extra copy. Open the wish in the fair to check again before acquisition. Acquisition opens an editable draft. Saving remains your choice.

The fair list uses existing wishes and their sync settings. A wish may include the work title, author and related ISBNs for comparison. Other editions’ identifiers are excluded from the new copy’s ISBN field. Follows and manual checks stay on this device outside sync and backups. Clearing site data removes them.

## Knowledge directory and bibliographic links

Open **Discover → Knowledge directory → My libraries**. Choose authors, translators, editors and contributors, publishers, or works and editions. Search a name or an author alias and select a result to see records across your libraries. Separate multiple people with a semicolon, Arabic semicolon or line break. Editors appear through the contributors field.

Matching credits are grouped for display. Different people can share a name. To see translations together under Works, use the same uniform title and author credit. The record title is used when the uniform title is empty. Review edition, language, part and confirmed links before deciding how copies relate. Browsing never merges or edits records.

In **Global search**, select sources, enter a query and submit. Only the query is sent to the chosen providers. Open Library, Google Books and Crossref return results subject to availability and quotas. ISBN matching happens locally. Public and university catalogs and bookstores open on their own sites. The initial publisher directory offers searches for 17 publishers, including 3 from the UAE, with direct links for some.

### Bibliographic identity

1. Open **Discover → Knowledge directory → My libraries**. Choose authors, translators or editors and contributors, open a name, expand **Bibliographic identity** and select the item. Check the library and edition when titles coincide.
2. Search by name or Wikidata ID such as `Q9294`. Search sends the query to Wikidata and opening a result sends its ID. Review descriptions, multilingual names and Gregorian birth and death years where available.
3. Select a proposed Wikidata, VIAF, ISNI or ORCID identifier from the Wikidata record. Alternatively, choose a source and enter an identifier or canonical record URL, then select **Preview link**. The app checks syntax and the ISNI and ORCID check digits. Open the source record and compare the details before choosing **Confirm this link**. A valid format does not establish existence or identity.
4. Confirm each item and role separately. Items with the same confirmed source and identifier appear together across scripts. Use **Unlink** before replacing a link from that source.

### Author profile and relationship map

After confirming an identity link, expand **Author profile and relationship map** under the saved link. The map works offline. Choose a work to see authors, translators, contributors and publishers from its record. Select a credit to find records with the same name and role, then select a title to open the record. Namesakes may appear together in this exploratory list.

After confirming a Wikidata ID, choose **Load biography and works**. External requests use public IDs and page titles. Comparison with your collection happens on your device. Looking up a profile does not edit the catalog.

- Where available, a Wikipedia excerpt and Wikimedia Commons image link to the original article and the image credits and license. Another language can appear if the interface language is unavailable.
- Wikidata supplies citizenship, occupation, fields, movement, period, genre, influences and notable works, up to six values per property. Reference labels indicate whether the statement lists sources. Check those references before relying on the information.
- When Wikidata supplies an Open Library author ID, browse works in batches of 20. Matching compares titles with the selected item and linked items, including uniform titles. An unmatched title might be present in another translation or on an unlinked record.

### Saving and transferring identities

Identities stay local by default. Enable **Confirmed identities** in sync options on each device to share them. Select all includes this scope. Cloud and sync files carry the item ID, name, role, source and confirmed identifier. Photos and biographies are excluded. Items must have matching original IDs, so sync books as well if needed. Sync fills gaps, skips conflicts and respects local unlinking. Unlinking affects only the current device. Changing the name or role can hide an association until the original credit is restored.

At the bottom of **Knowledge directory**, open **Encrypted identity backup**. Store the `.riwaq` file and a password of at least 12 characters separately. Restore books first. Choose the identity file, enter the password and preview the count and sample before confirming. Explicit recovery can restore locally removed links. Limits are 100,000 links and 64 MiB. This backup is separate from book archives. Its encryption does not extend to sync files. Clearing site data removes local links.

### Protecting your quotation notebook

- Go to **Settings → Index and quotation notebook → Encrypted notebook backup**, enter a password of at least 12 characters and download the `.riwaq` file. Keep the password separately. To restore, select the file, enter the password, preview and confirm. Restore adds missing entries and can explicitly recover locally deleted quotes. Limits are 64 MiB and 50,000 quotes.
- Notebook sync starts off. Select **Quotation notebook** in the sync scope on each participating device. Select all includes it too. Cloud and sync files transfer additions. Deletions stay local and a local fingerprint prevents replay from older sync files. Direct pairing excludes the notebook. Sync does not add the standalone backup’s password encryption.

## Illustrated user guide

[Read the PDF](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf) · [Download Word](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.docx) · [Browse Markdown](public/guide/en/Riwaq-User-Guide.md)

![Library selector and reading progress in English](public/guide/en/images/2.png)

## Try it with one book

The item form shows **Number of volumes** beside **Copies**, below Pages. For two complete sets of a three-volume work, enter 3 volumes and 2 copies. Existing Volumes values remain in the same field.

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

### Import books from a shelf photo

Open the destination library. Tap the camera beside search or choose **Import & export → Import from shelf photo**. Choose one or two text languages, then use the camera or select one or more shelf photos. Photograph one shelf straight on in even light. Recognition runs locally in three orientations. First use may download language data. More photos append to the draft.

The count reflects candidate lines. Join split titles, remove author or publisher lines, add missed books and keep one title per line. Set the optional shelf location. Review possible duplicates within the draft and current library. Matching titles are skipped by default. Confirm **Add to library** to save. The image is discarded. Existing sync and metadata lookup settings apply to saved books. Close before saving to cancel. Shelf inventory remains available for verifying existing books.

### Cross-language retrieval

Ask which books discuss national strategic planning. Related terms appear alongside the original evidence. Page numbers require indexed passages. The local dictionary is limited. Optional vectors can extend retrieval. Local generation requests the interface language and quality varies. Check original quotations before citing.

### RIWAQ Vision in Beta 26

Photograph one upright row head-on with **Automatically separate book spines** enabled. Long colour transitions suggest boundaries. The app corrects modest tilt and reads each crop locally in three orientations. Tap a number to edit its title. Green indicates a new candidate, blue a potential duplicate and amber an unchecked or uncertain reading. Check alternate lines and correct mistakes. Colours do not verify bibliographic identity.

Select only the titles you intend to add. Use the text area for missed books. The full-image reader remains the fallback when boundaries are unclear. If the split is wrong, discard the draft and retry closer or disable separation before choosing the photo.

### RIWAQ Vision live scanning in Beta 27

Open the camera beside search, choose **Import from shelf photo**, select one or two text languages, then **Scan with camera**. Allow camera access. Frame several upright spines on a single evenly lit shelf. Hold still until the outlines show results, then pan slowly with some overlap. A check mark means a new suggestion, ≡ a possible repeat and ? a reading to review. Stop before moving to another shelf.

**Stop camera** keeps completed suggestions for review. Correct titles, select the books and save. Closing discards the unsaved draft. Hiding the page stops capture. The browser samples frames locally without recording video or requesting audio. Language data may download on first use. Thumbnails stay in the draft and saved records follow normal sync and lookup settings. OCR variation can produce repeats, and a matching title in a later frame may be treated as the same book. Verify editions and copy counts manually. Still images remain available when access is denied or separation fails.

### RIWAQ Vision edition matching in Beta 28

1. Stop the live scan or choose a photo. Open **Review matches** under a book. If OCR leaves plain text, put one title per line and convert the lines to review rows.
2. Check suggestions from the current library and, if enabled, the bundled Shamela catalog. Correct the query or enter an ISBN and use **Search library**. Equivalent valid ISBN-10 and ISBN-13 numbers match across digit styles. Title ranking considers character similarity and author names observed on the spine.
3. Optionally select Open Library or Google Books (if enabled) and choose **Search online**. The source receives the displayed query or ISBN. Cover previews may contact the cover host. Shelf images and library lists stay local.
4. Compare author, publisher, date and identifier against your copy before choosing **Apply**. Title similarity alone cannot establish an edition. Undo the selection or edit the title to clear suggested fields. Review duplicates before adding books.

Equivalent ISBNs flag possible duplicates even across different titles. Different valid ISBNs allow same-title editions. Missing identifiers fall back to normalized title comparison. Import only adds records and leaves notes, loans and reading progress behind. Normal maintenance and sync settings apply after saving.

### RIWAQ Vision shelf inventory in Beta 29

Scan one row or horizontal stack at a time, or select a photo. Choose the text language and an optional second language. Hold still until marks appear, then pan with some overlap. Stop before moving to another shelf. When upright separation fails, Vision tries horizontal separation and may rotate the review thumbnail. For unclear boundaries, try a closer photo or edit the text manually.

- **✓ Green** appears new based on available data.
- **● Blue** matches the current library by ISBN or, without a reliable identifier, title. Verify the edition.
- **≡ Purple** possible duplicate within this batch. Compare copies before changing the skip option.
- **? Amber** requires review. Correct the title and check the items to add.

Live scanning combines compatible observations by title and spine appearance, keeping alternative readings. ×2 counts observations, not copies. Similar copies in different frames may merge, and changing light can create duplicates. Adjacent copies in a single frame remain separate. Unclear spines receive an enlarged contrast pass with extra attention to Arabic dots.

After stopping, review the entries and choose **Shelf inventory · TXT** to download a local snapshot of categories and included or excluded titles before saving. It reports observed items only and cannot establish which books are missing. Keep the file private as it can contain library and shelf names and titles. Downloading adds nothing and sends neither report nor images to external services. Existing records stay intact. Online lookup and final import require separate actions.

### RIWAQ Vision spatial inventory in Beta 30

1. Open shelf import from the camera. Enter a shelf name or number under **Location and shelf**. Open **Shelf map** to enter a room and cabinet. Use consistent names and scan one shelf per batch.
2. Stop scanning, correct titles and check all observed books, including catalogued ones. Each non-empty line in the text box counts as observed. Convert lines to review rows to exclude individual books.
3. Choose **Save draft** in the map to pause. Select a session in **History** and choose **Resume**. This restores selections and approved bibliographic text without images. Duplicate skipping is re-enabled. Save before switching sessions or closing.
4. After checking the whole shelf choose **Finish inventory** and confirm its location and count. Confirming zero records an empty shelf. Use **＋ Shelf** to clear the batch while retaining the room and cabinet. To create new catalog records with this location, use **Add to library** separately before switching batches.
5. The map shows the latest completed inventory per shelf. Expand a shelf or search by title. Changes compare the last two completed inventories of the same shelf. Copies match by ISBN first, then by title where an identifier is absent. Review **Not observed** and **Possible move** manually. OCR errors or different copies can explain changes. Inventory never deletes or relocates catalog records.

Opt-in sessions are stored unencrypted per library in this browser on this site. They are excluded from library sync and backup files. Delete individual sessions in History to recalculate comparisons. Clearing site data removes sessions. Normal sync settings apply separately to newly added catalog records.

### RIWAQ Vision digital twin in Beta 31

Open Import from shelf photo, Shelf map, then Digital twin. Each shelf reflects its latest completed session in inventory order. Enter a room and cabinet, open Cabinet settings, and specify usable shelf width, height and depth in centimetres, shelf count and mean book thickness in millimetres. Capacity uses shelf width, count of observed books and mean thickness. Unobserved shelves have unknown capacity. Reducing the shelf count keeps observed shelves visible.

Search locally by title, author or ISBN where available. Gold outlines highlight matches. Select a spine to see details. Covers use uniquely matched local images only.

Use Backups & restore inside Digital twin. Enter a strong password of at least 10 characters twice for each operation. The separate encrypted file contains inventory history, drafts and cabinet measurements without photos or catalog cards. Restore into the same library ID. Check the account and library carefully, particularly for the default library which shares an ID across devices.

Sync now requires explicit confirmation and a linked account or folder with item sync enabled. Use the same password and sync one device at a time. Sessions and cabinet settings merge additively. Device timestamps determine the latest versions. Locally deleted sessions can return. Inventory is separate from the general archive. Local storage remains unencrypted. Maximum encrypted file size is 32 MiB, subject to lower provider limits. Keep an independent backup before syncing.

[New illustrated chapter](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf#page=45)

### RIWAQ Vision shelf photos in Beta 32

Open Shelf map, Digital twin, then Shelf photo. Check spine boundaries before saving. Search to highlight positions or use Previous to compare two views. Colour changes cannot establish that a book is missing. Thickness and free space estimates require a full-width image, a known shelf width and non-overlapping marks for every book.

Photos are optional. The browser keeps the latest two per shelf without additional encryption. Sync and backups exclude them. Deleting a session removes its photos. [Illustrated guide, page 51](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf#page=51).

### Visual navigation in Beta 33

Search Digital twin and select a spine marked in the current inventory photo. Choose Scan with camera and align the shelf with the reference. RIWAQ compares spine colours and patterns on the device. It flags a possible move if the spine shifts against a similar background. Verify the title yourself. Live frames are discarded and records stay unchanged.

Use Shelf map to navigate rooms, cabinets and shelves. Enter the book thickness in millimetres to highlight contiguous gaps in calibrated images. Verify width, height and depth in person. [Illustrated guide, page 55](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf#page=55).

### Title verification in Beta 34

Select the spine language in Import from shelf photo. Find a mapped book in Digital twin, choose Scan with camera and select Verify title to freeze a local frame. The camera stays on until stopped. RIWAQ examines one row or horizontal stack, scoring title similarity, OCR confidence and spine appearance. Close candidates remain unresolved. Treat the score as a review aid, not a probability. The separate live inventory OCR value measures recognition confidence alone. [Guide, page 59](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf#page=59).

### Continuous inventory in Beta 35

In Import from shelf photo, enter a shelf and cabinet in Shelf map and choose Continuous inventory ＋. Scan one row at a time. After a batch, select Next shelf, enter its number, aim at the new row and choose Resume. The camera stays on during the transition until you stop it.

Each library has one local text draft without photos, extra encryption or sync. Review selections on every shelf before finishing. Download the TXT report to compare observations with the last completed inventory at that location. Finishing appends all shelf records together and leaves catalog cards unchanged. An unobserved title may still be present. [Illustrated guide, page 63](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf#page=63).

### Reading roadmaps and writing projects in Beta 36

Open More → Reading roadmaps → New in the active library. Choose Reading, Article, Research paper or Book. Use topic keywords to find candidates across title, author, series, contents, publisher and ISBN. A match is a lead to review, not evidence. Choose sources yourself, or attach a saved copy from its card. Move steps with the arrows, mark them done and open the next available copy. Create a copy preserves order and saved notes but starts progress over.

Save a chapter, page range and research note for each step before moving on. TXT includes notes. RIS exports the available references and page notes in order. Check editions and missing fields before citing. Plans are local by default. See Beta 37 for encrypted backup and optional sync. Clearing site data removes them. Exports are unencrypted reading copies, not restorable plan backups. Removing a step or deleting a plan never deletes a holding.

### Smart planning in Beta 37

Open a reading roadmap and choose Smart planning. Review the topic and run the local search. Concept families, catalog fields, title cues and available indexed passages inform a three-stage outline. Levels and gaps are estimates. Check OCR against the source. Select books, refine the chapter headings and assignments, and create a separate plan or download draft APA, Chicago or MLA book references. Only the optional Open Library search sends the edited query to that service. Its suggestions exclude obvious title and ISBN duplicates.

Encrypted roadmap backup covers plans and notes across all libraries. Keep the password. Restore adds distinct plans without replacing existing ones. Optional roadmap sync shares snapshots including notes through the chosen provider or sync file without additional file encryption. Changes appear as separate copies, deletions stay local and matching copy and library IDs are required. Books, local indexes and generated excerpts are not included in this scope. Keep a separate library backup.

### Personal research assistant in Beta 38

From More → Reading roadmaps, open a plan and select Personal research assistant. Start from the plan’s chapter labels and holdings or an editable three-chapter template. Write claims and drafts, search the current library and link passages. Catalog matches never create quotations. Check the original before classifying each source. The evidence matrix summarizes your labels. Counts use distinct author names or work titles and cannot assess credibility.

Save explicitly. Reopen or delete local drafts from Reading roadmaps even after deleting a plan. Roadmap sync and encrypted plan backups exclude drafts. Clearing site data removes them. Word exports include private notes in an unencrypted document and cannot restore projects. Local citations use citeproc-js and the styles in [csl](csl/README.md). Separate authors with semicolons and use Family, Given for structured names. Verify metadata and publication formatting.

### Critical review in Beta 39

Open Critical review in Personal research assistant. Follow concept links to reviewed quotations and compare recorded positions within each claim. Gaps describe project coverage. Publication country does not establish author nationality. Check suggested indexed passages against originals. Save edits and regenerate the review after changes to evidence or citation style, keeping a copy of your edits first.

Word exports the review with references. RIS transfers linked holdings metadata to [Zotero](https://www.zotero.org/support/getting_stuff_into_your_library#importing_from_other_tools) without project notes or attachments. No Zotero account connection is made.

Download an encrypted backup from a project. Restore via Draft in the same library. For optional sync enable Encrypted projects on both devices, create a sealed snapshot, sync, then preview its code on the other device. Each snapshot uses your chosen password and excludes book files and indexes. File limit 64 MiB. Sync limit 64 packets and 12 MiB encoded in total. Local deletion does not remove remote copies and packets may return from peers. Local working drafts and Word and RIS exports have no additional encryption.

### Reading map and references in Beta 40

Open a populated reading roadmap and choose Reading map. Arrange branches groups titles into a common start, named paths and an advanced stage. Each path follows list order. Both views share roadmap progress and leave catalog reading status intact. The map does not fetch remote covers.

The item editor offers 12 optional reference types. Type-specific fields feed citations and RIS or CSL JSON exports of available roadmap items. Review source URLs before sharing. RIS includes reading locators. Use a version supporting branches on both devices when transferring maps.

### Smart maps and reference management in Beta 41

Under More → Reading roadmaps, Smart reading map searches the current catalog and local text indexes. Suggested levels use title clues and reference types. Repeated series and terms suggest branches. Review choices before saving a new plan. Optional Open Library searches send the displayed query. Suggested additions stay separate from holdings. PDF and PNG posters omit notes and reading locators.

Reference manager runs locally without an external account. Select across searches, preview APA, Chicago or MLA citations and bibliographies, and download a static Word bibliography. The preview covers the first 40 selections. Downloads include the full selection. Import and export RIS, BibTeX and CSL JSON. Review metadata and duplicates before adding. Exchange covers supported bibliographic fields only. Keep a separate backup for complete records and attachments.

### Sources and academic writing in Beta 42

Open More → Reading roadmaps → Reference manager. Save selected sources as a collection. Optional online lookup sends the entered identifier to Crossref, Open Library or Europe PMC. Saved HTML files are parsed locally for metadata. Review before saving. Merge creates a new record from selected fields while keeping the originals and their attachments.

Open a collection and enter Personal research assistant. Select text from a PDF page and add a comment to the card. Insert citations as you write. Academic writing previews written sections and the cited bibliography. IEEE and Nature join the three existing CSL styles. The Word button in this preview exports static text without private card notes. The evidence report includes notes. Save the project and keep an encrypted backup. Use Beta 42 or later when transferring new projects.

### Research workspace in Beta 43

Open a roadmap or reference collection and choose Research workspace. Read PDFs alongside your notes and draft. Separate folder levels with /, colour the evidence and save your project. The concept map links sections to evidence. Local citation checks flag missing details and possible unsupported claims. Verify each claim against its source.

The [optional browser extension](https://riwaqelibrary.ae/riwaq-clipper.zip) previews page metadata and saves CSL JSON or opens an import preview for confirmation. See the [illustrated guide](public/guide/en/Riwaq-User-Guide.md#ch34) for manual installation.

### Comparative reading in Beta 44

In Research workspace, use Parallel reading to view two PDFs in one section. Compare evidence brings quotations and notes into a matrix, timeline and interactive claim map. Possible agreement and disagreement reflect researcher-assigned positions on verified passages. Gaps only cover project evidence. Select two cards and insert a synthesis with citations. Saving the project keeps uninserted synthesis text in its section. [Illustrated guide](public/guide/en/Riwaq-User-Guide.md#ch35)

### Research analysis and interface modes in Beta 45

Choose Research analysis in a workspace to search project quotations and locally indexed sources. Cross-language matches depend on the available concept dictionary. Check passages and positions before citing. Each brief uses one checked excerpt per work, up to 12 works. Student and Library manager join the existing five interface modes. Choose a task layout in Settings on this device. Modes do not confer permissions. [Illustrated guide](public/guide/en/Riwaq-User-Guide.md#ch36).

### Seven home layouts in Beta 46

Open the mode badge on your library banner or go to Settings and choose Interface mode. Preview a layout, open Arrange and hide shortcuts and select Apply mode. Each layout keeps its own order in this browser. Students see reading progress, researchers see the digital share and managers see location coverage. The star picks a book from the young reader’s current selection.

[Illustrated walkthrough](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf?v=46#page=107)

### Daily reading and shelves in Beta 47

Open What should I read today? below search. Enter an interest to see up to 12 suggestions from the current library. Record today's cumulative page count to track daily and annual goals. The interest, counters and young reader star date stay in this browser per library, outside collection sync. Clear the interest and save to remove it. Clearing site data removes these preferences and local data.

Use buttons, hover or arrow keys to preview titles in Shelves. [Illustrated walkthrough](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf?v=47#page=117)

### Reader and reading calendar in Beta 48

Open PDF, EPUB or TXT from a book card. Zoom, select extracted text under Highlights and bookmarks to annotate it, or bookmark a page. In Research workspace, add a highlight to the active section and verify its source. Marks stay in the browser by library and file fingerprint. Imported copies follow project settings.

The daily panel includes a 28-day calendar. The reader stores dates, duration, session IDs and file fingerprints locally. The timer stops when hidden or after two idle minutes. Pause it or clear history as needed. History-based ranking is opt-in. Search previews and Young reader are excluded. With reading file sync enabled, use Upload goals and then Restore goals on the other device. This transfer includes only the two targets and excludes session logs, interests and local annotations.

[Illustrated walkthrough](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf?v=48#page=122)

### Knowledge notebook and personal memory in Beta 49

Open What should I read today? → Knowledge notebook. Attach an idea to a book, search across libraries and follow shared concepts and authors on the map. A limited local dictionary expands searches. The digest extracts a sentence per result and links to the item when available. Create local review cards with intervals up to 60 days.

Manual sync uses the enabled Reading files destination. Choose the same library and destination on both devices. Check the preview and sync one device at a time. A separate passphrase encrypts the transfer file. Local data remains readable in the browser. Transfers include notebook notes with titles and authors, reader annotations, bookmarks and 28 days of sessions. Cards, catalog notes, research quotations and book files are excluded. Merging may restore deleted items. The app cannot recover a lost passphrase.

[Illustrated walkthrough from page 129](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf?v=49#page=129)

### Home library holdings in Beta 50

Open a record to track copies, parts and individual volumes. With a total of 12, entering `1-3, 5-7, 7, 9-12` flags missing volumes 4 and 8 and an extra volume 7. Completeness counts distinct numbers. Leave Volumes held blank for an unchecked set. Import and export this column independently of older descriptive volume counts.

Check local matches before saving and starting a separate draft for another copy or edition. In bulk editing, select Fill empty fields only to protect existing values.

[Illustrated guide from page 134](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf?v=50#page=134)

### Home shelves in Beta 51

Open More → Home shelves. Current locations appear without rewriting records. Add a shelf by room and cabinet, find a book or select a group and check projected occupancy before confirming a move. Capacity counts records. Open inventory or RIWAQ Eye directly for the selected shelf.

Record locations follow existing library sync settings. Capacity, empty shelves and QR mappings stay in this browser per library. A label displays the shelf location and encodes a random identifier. Use Barcode photo in Shelf inventory in the same browser to select the shelf.

[Illustrated walkthrough from page 138](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf?v=51#page=138)

### Inventory and review in Beta 52

Open More → Shelf inventory. Check the current library or one shelf by title, barcode or shelf photo. Local OCR supports up to two languages selected from 18. Save a draft before closing. Sessions shows drafts, approved reports and in-app due dates. Progress counts checked records in scope, independently of the number of physical volumes.

Unchecked items remain distinct from confirmed losses. Approving a report never moves records. Review the observed locations, select copies and confirm moves separately. CSV files are unencrypted. Sessions stay local. Manual shelf layout sync encrypts paths, capacities and QR identifiers for the enabled Reading files destination. Use the same passphrase and sync one device at a time. Merging can restore deleted shelves. Check conflicts before replacing a printed code.

[Illustrated walkthrough from page 142](https://riwaqelibrary.ae/guide/en/Riwaq-User-Guide.pdf?v=52#page=142)
