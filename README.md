# AniKit

AniKit is a lightweight desktop toolkit for anime and manga bloggers who want to keep reusable post building blocks in one place and export them in ready-to-use formats. It runs locally as an Electron app and does not publish posts or call the AniList API.

It is aimed at people who write AniList-flavoured markdown, reuse quotes, “bangers,” reviews, dividers, and GIFs, and want a simple library instead of hunting through old posts.

## Features

### Home

- **Home** is the first sidebar item and the default view when AniKit opens. The sidebar contains Home, Library, Categories, Dividers, GIF Maker, and Profile Layouts; Settings is reached from the profile menu described below.
- A large plain-text greeting rotates on every Home mount and reload from six templates: time-of-day “Good morning/afternoon/evening”, “Welcome back”, “Ready to draft some posts?”, “What are we creating today?”, “Let’s shape your next post.”, and “A fresh start for your next idea.” The display name is appended when set; an empty display name produces the name-less form. The last greeting ID is remembered in localStorage (`anikit.lastHomeGreeting`), so the next mount cannot repeat it.
- The **Display name** preference in Settings defaults to **Photon** and is stored in localStorage (`anikit.homeDisplayName`). Leaving it empty produces name-less greetings.
- Quick-navigation cards for Library, Categories, Dividers, GIF Maker, Profile Layouts, and Settings include a one-line description, an inline SVG icon, and shared Button keyboard behavior. Library, Categories, and Settings also show live counts from the existing stores (blocks, categories, links); Dividers, GIF Maker, and Profile Layouts show no stat.

### Profile menu

- A circular profile avatar sits at the top-right of the application chrome, outside the sidebar and available on every view. The default is the bundled `assets/profile-icon.png`, rendered as a circle with `object-fit: cover`. If the bundled or uploaded image cannot be loaded, a neutral monogram circle is shown using the first character of the display name (uppercase), or `?` when the name is empty.
- Hovering or keyboard-focusing the avatar opens a bounded dropdown anchored below it with a 170ms opacity-only fade and no scale or jump. The menu stays open while the pointer moves between the avatar and the panel, closing 180ms after the pointer leaves both; Escape or an outside click also closes it, and Escape returns focus to the avatar. The header line reuses the Settings → Home **Display name**. The only items are **Upload profile picture**, **Remove profile picture** (disabled while the default is showing), and **Settings**.
- Clicking the avatar or **Upload profile picture** opens a native image-only file dialog through the main process. Selected files over 5 MB or unreadable images are rejected with a visible error. A valid image is resized so its longest edge is at most 256px, encoded as a PNG data URL, and stored in localStorage under `anikit.profileAvatar` only; the stored data URL is capped at 512 KiB and oversized values are rejected with a visible error. **Remove profile picture** clears that key and restores the bundled default. The avatar is cosmetic: there is no login or account system, no username/email account field, and no AniList API call. It is not part of the JSON store or backups and does not change the CSP.
- Settings does not appear in the sidebar. It is reached from the profile dropdown, and the Home quick-nav Settings tile remains and opens the same view. When Settings is active, no sidebar item is marked current; the avatar receives an accent active ring with `aria-current="page"`, and the Settings menu item is marked active with `aria-current="page"`.

### Library

- Save content blocks with a title, optional brief description, category, tags, and raw body.
- The Library grid is grouped under month/year headers based on each block's local `createdAt` date, newest month first (for example, **December 2026**). Within each month, cards are ordered newest `createdAt` first. Category and search filters show only months that still have matching blocks. Cards show the localized short creation date (for example, **Dec 17**) instead of an update status.
- Filter by category and search titles, bodies, and tags (case-insensitive).
- Each Library card shows colorful beveled tag pills above the title. Configured tags use their selected pastel background/text colors; unknown legacy tags render neutral and remain in `tags`. The card uses **Brief description** for its summary when set and falls back to the existing plain-text body preview when absent. Tags are stored as bare lowercase names in the existing `tags: string[]` field and displayed with a `#` prefix.
- Add, edit, duplicate, and delete blocks; Copy resolves `{{link:name}}` placeholders from the local link registry. A standalone placeholder becomes `[display](url)` when the link has display text, or the bare URL otherwise; placeholders inside `<a href="…">` and Markdown destinations become the URL only. Unknown placeholders stay unchanged.
- **Compose post** in the Library header opens a full-width Compose view for assembling selected blocks. The selected order can be changed with Up/Down or Remove buttons. Non-empty raw bodies are joined with one blank line; empty bodies are skipped. `{{link:name}}` placeholders are resolved across the combined text with the same resolver as editor Copy (unknown placeholders stay raw), and the result is shown as read-only plain text with block and character counts. **Copy post** uses the same clipboard helper as the editor; **Export post** writes `anikit-post-YYYY-MM-DD.md` through a Markdown save dialog. Selection and order are local React state and are not persisted.
- Blocks can have an optional **Header image**. In the block editor, **Choose image** reuses the Catbox upload panel and sets the returned HTTPS URL; alternatively, paste a direct `http://` or `https://` URL and confirm it with **Use URL**. Invalid direct URLs show a visible error. **Remove** clears the image. Library cards render a set header edge-to-edge above the category/date/title/preview at a fixed 16:9 cover crop; cards without one keep their existing layout, and images that fail to load are omitted. The optional `headerImage` string is carried in backups, including `data:image/` values.
- Each header image can have a customizable bottom fade. In the block editor, **Header fade** toggles the overlay (on by default when a header image is set). **From** defaults to **Transparent** and **To** defaults to **Card surface** (`var(--surface-raised)`); each also has a custom hex (`#rrggbb`) color input. **Start** and **End** sliders set the gradient stops from 0–100 (defaults 40 and 100). The fade renders only over the header image with `pointer-events: none`; turning it off or removing the header image removes the overlay. This is stored per block as the optional `headerFade` object `{ enabled?, from?, to?, start?, end? }`; blocks without it keep the default fade, and values are ignored when there is no header image.
- The block editor can be closed with the top-right **Close editor** (X) button or the Escape key; both discard unsaved changes just like **Cancel**. Escape closes an open Catbox or Emoji popover first. The Header image control includes a live, editor-only cover preview that is larger than the earlier 160px thumbnail column, keeps the same 16:9 aspect and fade overlay, and shows a muted **No header image** placeholder when no image is set or it cannot load.
- Categories come from the local JSON data. Six defaults ship with the app (QOTD, Banger, Anime Review, Manga Review, Divider, Other); custom categories are supported by the data layer and can come in through a backup import.

### Categories

- Manage Library categories from the Categories section: add a category with a label, optional description, and accent color; the generated key is shown after creation and stays stable.
- Rename a category label inline (its key does not change), change its accent with the seven shared palette swatches or the full ColorPicker for any custom color, or delete it after confirming how many blocks will move to the other category. Fresh default categories use the shared palette (QOTD blue, Banger orange, Anime Review purple, Manga Review red, Divider green, Other grey); new categories start on the palette grey. Existing stored accents, including legacy `var(--category-…)` token strings and `#rrggbb` values, remain valid and render as before.
- The built-in Other category is read-only and cannot be renamed or deleted.

### Appearance and theme

- Settings → **Appearance** selects one of 11 root-level themes, grouped **Dark** and **Light**: VS Code Dark+ 2026 (the default), VS Code Light+ 2026, Solarized Dark, Solarized Light, Monokai, Monokai Dimmed, Tomorrow Night Blue, Abyss, Red, Quiet Light, and Kimbie Dark. Each option is a shared Button with a small token-based theme preview. Selecting a theme updates the `data-theme` attribute on `<html>` and rethemes the whole app live without per-component theme overrides.
- Each theme defines the same 24 color properties: `--surface-canvas`, `--surface-raised`, `--surface-muted`, `--surface-pressed`; `--border-subtle`, `--border-default`, `--border-hover`, `--border-pressed`; `--text-strong`, `--text-default`, `--text-muted`, `--text-disabled`, `--text-on-accent`; `--overlay-backdrop`, `--feedback-error`; `--accent`, `--accent-hover`, `--accent-active`, `--accent-foreground`, `--accent-soft`, `--accent-soft-hover`, `--accent-soft-active`; and `--spoiler-preview-background`, `--spoiler-preview-text-color`. Structural tokens, the dark brand-badge tokens, and the legacy category accent tokens remain global.
- The theme choice is stored in localStorage under `anikit.theme`. The default theme is present as the static `data-theme` in the HTML, and the stored theme and accent-hover color are applied synchronously before React mounts; the existing window is hidden until `ready-to-show`, so there is no inline startup script and no visible theme flash. CSP is unchanged.
- **Accent hover color** is a fixed seven-color palette using the shared ColorPicker in a presets-only mode (no hex input, native color input, theme-token section, transparent action, or custom footer). The exact values are Blue `rgb(61, 180, 242)`, Purple `rgb(192, 99, 255)`, Green `rgb(76, 202, 81)`, Orange `rgb(239, 136, 26)`, Red `rgb(225, 51, 51)`, Pink `rgb(252, 157, 214)`, and Grey `rgb(103, 123, 148)`; Blue is the default. The selection is stored in localStorage under `anikit.hoverAccent` and applied as the root `--hover-accent` property.
- Secondary and ghost buttons, interactive quick-nav labels, and preview links are neutral at rest and switch text/icon color to `--hover-accent` on hover or keyboard focus-visible. Active/highlighted navigation and selected control labels use the same central color. Filled primary buttons keep the theme accent and `--text-on-accent`; semantic/status text and other accent details use the theme's `--accent-foreground`, so dark themes retain readable contrast. The sidebar brand badge uses its fixed dark brand backing and bevel colors across all themes.
- The editor toolbar's **Hover color** setting shares the Appearance accent-hover color by default. Saving a custom value under `anikit.editorToolbarHoverColor` overrides the central color for the editor toolbar only and keeps its solid custom-color hover fill; **Reset to accent** clears that override and returns the toolbar to the central color.

### Settings and links

- Settings contains the link registry. Add a link with a name, URL, and optional display text; the store normalizes names to slugs (for example, “My Discord” becomes “my-discord”) and rejects duplicate names.
- Each row shows the slug, URL, display text (or **none**), the detected usage forms (**Image link**, **Text link**, **Bare placeholder**), and how many blocks reference the link through any of those forms. References include bare `{{link:name}}`, Markdown links using the registered URL or a placeholder destination, and `<a href>` elements using the registered URL or an href placeholder. Edit a link’s name, URL, or display text inline, or delete it after a confirmation that reports the total referencing blocks and how many still contain registry-dependent placeholders; literal Markdown/HTML links stay unchanged. Deleting a link leaves block bodies unchanged.
- URLs must be absolute http(s) URLs. Link changes take effect immediately for editor Copy and Compose post resolution.
- The **Home** section contains the **Display name** input described above. The **Editor toolbar** section lets you choose the hover and keyboard-focus color with the shared ColorPicker, see its value, or reset it to the currently selected central accent-hover color. The preference is saved locally in this app profile (`anikit.editorToolbarHoverColor` in localStorage) and does not modify the JSON library, backup data, or CSP. The **Editor preview** section controls the spoiler box background (`anikit.spoilerPreviewBackground`) and spoiler text color (`anikit.spoilerPreviewTextColor`), with a reset control; those values are also local UI preferences only and update an open preview without a reload. The **Tags** section manages tag names, background colors, and text colors, with per-default-tag reset, delete, and **Reset all tags** controls. Tag definitions are stored as a JSON array under `anikit.tags` in localStorage and are not included in backups. Deleting or renaming a tag never rewrites block tags.
- Color controls use the shared `ColorPicker`: Appearance's Accent hover color is its seven-preset, no-custom mode; Settings → Editor toolbar hover color, Settings → Editor preview spoiler background/text, Settings → Tags new/edit background/text, category accent custom colors, divider line/decoration custom colors, and the editor Header fade From/To controls use the full picker. It provides a swatch trigger, a validated `#rrggbb` hex input with live preview, curated preset swatches, a native custom-color fallback, reset (including the fade controls), and bounded fixed popover placement with Escape/outside-click close and focus return. Theme-token references and `transparent` are selectable where the caller allows them; the header fade allows both.

### AniList markdown editor

- The Body field has one bordered rectangular toolbar with 15 inline-SVG icon buttons: Bold, Italic, Underline, Strikethrough, Spoiler, Header, Link, Image, YouTube, WebM, Ordered List, Unordered List, Center, Quote, and Code. **Emoji**, **Upload to Catbox**, and **Copy All** follow. Icon buttons use the shared Button primitive with accessible labels and titles; with no saved override, hovering or keyboard-focusing uses the neutral surface highlight and the central Accent hover color. A saved **Hover color** preference replaces that with the existing solid custom-color fill.
- When editing an existing block, the editor header shows muted creation and update timestamps, such as **Created Dec 17 · Updated 13 hours ago**. The relative status uses `updatedAt`; the created display date uses the optional `createdDate` override when present, otherwise `createdAt`. The **Created date** control near Title/Category is a styled input-like Button with a calendar icon that opens a bounded popover calendar with previous/next month navigation, a Sunday-first 42-day grid, Today, and Clear; it is prefilled from the effective date. Saving a changed date stores `createdDate` as `YYYY-MM-DD`; clearing it removes the override so the Library card, month grouping, and editor header fall back to the original `createdAt` date. New blocks default to today and do not store an override unless the date is changed. The stored `createdAt` is never replaced.
- Underline wraps the selection (or `text`) in raw `<u>…</u>` HTML and is rendered underlined in the live preview. Ordered List prefixes each covered line with `1. `, Unordered List with `- `, and Code inserts a triple-backtick fenced block with the selection or `text` on its own lines. The raw Body keeps the inserted syntax.
- The toolbar **Link** button opens an **Add Link** dialog with **Link URL** and optional **Link Text** (prefilled from selected text). OK inserts `[text](url)`; empty Link Text wraps a text selection as `[selected](url)`, wraps an image selection as `<a href="url">…</a>` with its width preserved, or inserts `[text](url)` at a collapsed caret. URLs must be absolute http(s); validation errors appear inline as alerts.
- **Image** opens an **Add image** dialog with a single **Please input an image URL** field and inserts `img%(url)` for absolute http(s) or `data:image/` URLs. The separate Image % toolbar button has been removed; existing `imgNN%(url)` syntax still renders when typed manually. Each dialog focuses its first input; OK or Enter submits, while Cancel, X, or Escape closes it without changing the draft.
- **YouTube** opens **Add YouTube Video** with the single field **Please input a YouTube video URL**, and **WebM** opens **Add WebM Video** with **Please input a WebM video URL**. Both use the shared modal pattern with role=alert validation for non-empty absolute http(s) URLs; OK or Enter inserts `youtube(url)` / `webm(url)` at the current selection or caret with the caret after the markup, Escape/X/Cancel closes the dialog, and the textarea refocuses after insertion.
- The editor has a **Brief description** text input near Title. Saving a non-empty value writes optional `description`; clearing it removes the field. The Library card displays that summary in place of the derived body preview, while the stored body is unchanged. The old comma-separated Tags input is replaced by clickable configured tag pills; unknown legacy tags remain in the block and appear as neutral removable pills under **Other tags**.
- The Body formatting toolbar also has **Copy All**, which copies the entire raw Body text, including its whitespace and line breaks, without resolving `{{link:name}}` placeholders. It uses `navigator.clipboard.writeText` with a temporary-textarea fallback, shows a checkmarked **Copied!** state for 1.5 seconds, and displays a toast if clipboard access is blocked and the fallback also fails. The existing editor **Copy** action still resolves known link placeholders.
- The **Emoji** picker opens a fixed popover bounded by the visible editor rather than the toolbar. Its search and category row stay fixed while the emoji grid scrolls inside the box, and opening or scrolling it does not move the editor horizontally. Recently used emojis are remembered in renderer localStorage (`anikit.recentEmojis`, up to 24 newest-first entries); they are not part of the JSON library store.
- Font controls above the Body field: a **Font** dropdown populated from installed system families (via `queryLocalFonts()`, with a curated fallback), plus **Size** (12–48 px), **Weight** (Normal/Bold), **Style** (Normal/Italic), **Letter spacing** (Normal/Wide/Narrow), and **Alignment** (Left/Center/Right). The selected typography applies live to the Body textarea and the preview container, and is stored as optional per-block `style` metadata. Raw markdown/HTML in `body` is never rewritten by font styling; unavailable font families fall back to the default font stack. The optional style field is included in backups, while backups without it remain valid.
- Toggleable live preview (on by default) that renders `__bold__`, `_italic_`, `~~strikethrough~~`, `~!spoiler!~`, `~~~centered~~~`, headers, quotes, links, `imgNN%(url)`, `youtube(url)`, `webm(url)`, and safe raw HTML such as `<u>`, `<a>`, and `<img>`.
- Centered text supports both inline `~~~text~~~` inside a sentence and block forms. A block starts with a line whose first non-space characters are `~~~`; its content ends at the next standalone `~~~` or a `~~~` attached to the end of the final content line. The content is parsed as normal blocks inside a centered container, with every direct child separated by the same 8px gap and no doubled blank-line spacing; paragraph images at 40%, 50%, or other widths remain horizontally centered. Single-line and own-line `~~~ … ~~~` forms still center. An unclosed `~~~` line stays literal and does not turn the rest of the preview into a code fence.
- Markdown ATX headers render bold: `# ` is an h1 at `2em`, `## ` an h2 at `1.5em`, and `### ` an h3 at `1.25em` relative to the preview text size. `#word` without a space and escaped `\#` stay literal text, and headings can contain highlights, links, and other inline markup.
- Bare AniList markup `<a>text</a>` (without an `href`) renders as a pastel, rounded highlight span with inherited text color, while `<a href="…">` remains a clickable link. Multi-line anchors and unmatched opening/closing tags are handled gracefully; an unclosed highlight does not leak into later paragraphs.
- Image anchors such as `<a href="https://example.com"><img src="https://example.com/pic.png" width="50%"></a>` render as clickable image links (`target="_blank"`, `rel="noopener noreferrer"`). Image `src`, `width`, `height`, and `alt` are preserved, percentage `width` attributes are mirrored as inline width styles, and linked images show hover/focus feedback. The sanitizer strips unsafe `javascript:` links and image sources.
- The preview is sanitized: scripts, styles, event-handler attributes, arbitrary iframe sources, and `javascript:` URLs are removed from the preview only; the stored draft stays verbatim. DOMPurify allows only the sanitized `iframe`/`video` elements needed by the YouTube/WebM embeds, with their inert `data-anikit-src` source validated against the allowed YouTube embed hosts or http(s) WebM URLs.
- YouTube `youtube(url)` syntax accepts only `watch?v=` and `youtu.be/` URLs with an 11-character video ID and renders a click-to-play 16:9 iframe placeholder using the privacy-enhanced `https://www.youtube-nocookie.com/embed/<id>` URL. The YouTube iframe uses `referrerpolicy="strict-origin-when-cross-origin"`. Because packaged renderer pages load from `file://` and send no useful Referer, the Electron main process supplies `Referer: https://com.anikit.app/` only for requests to the two YouTube embed endpoints; this fixes YouTube Error 153 without moving the renderer origin or changing CSP. WebM `webm(url)` accepts http(s) URLs and renders a click-to-play `<video controls preload="none">` placeholder. Neither has a `src` or autoplay attribute until its poster is clicked (or activated with Enter/Space); clicking loads the iframe or sets/loads/plays the video. Other URLs stay literal. The raw Body keeps the original syntax.
- A spoiler renders as a focusable rounded box showing only `Spoiler (click to view)` with a lighter translucent token-based surface and brighter blue label; the Settings → Editor preview → Spoilers controls can override both colors or reset them. Its inner markup is not present in the preview DOM until clicked or opened with Enter/Space; it then appears in a rectangular panel with a top-right **Close spoiler** X button. Escape or the X returns to the hidden state, and images inside a spoiler are not requested until reveal. The raw Body keeps `~!…!~`.
- Saving writes the raw AniList markdown body; rendered preview HTML is never written back to the block.
- The Content-Security-Policy allows remote HTTPS images, YouTube embeds from `www.youtube.com`/`www.youtube-nocookie.com` via `frame-src`, and HTTPS media via `media-src`; `script-src` remains `'self'` with no unsafe-inline or remote scripts.

### Catbox uploads

- The **Upload to Catbox** button in the Body formatting toolbar opens a single upload panel. Drag and drop an image or GIF, or use **Choose file** to open the native image picker.
- The upload panel is a fixed popover bounded by the visible editor, not clipped by the formatting toolbar's horizontal scroll container. When the available height is constrained, the panel scrolls vertically inside its own box while the toolbar and editor keep their scroll positions.
- Uploads run in the main process and post anonymously to `https://catbox.moe/user/api.php` with `reqtype=fileupload` and `fileToUpload`; no account or userhash is required. Files over 200 MB and non-image files are rejected before any upload starts.
- A successful response must be an `https://` URL. The panel shows it in a read-only field with **Copy URL**, **Insert as Markdown**, and **Insert as HTML** actions. Markdown insertion uses the existing AniList `img%(url)` syntax; HTML insertion uses `<img src="url" width="50%">`. Both insert at the Body cursor or replace the current selection and leave the caret after the inserted markup.

### Dividers

- Line divider designer with width and height in pixels (default 1200 × 120; 64–4096 × 24–1024).
- Line color starts on the shared palette blue; the line-color swatches are the seven shared palette colors (Blue, Purple, Green, Orange, Red, Pink, Grey). Custom line and decoration colors use the shared ColorPicker. The drawing and transparent PNG export behavior are unchanged.
- Styles: Solid, Dashed, Dotted, Double, Gradient.
- Decorations: centered text label, end caps (circle, diamond, star), and an optional SVG center icon (heart, sparkle, star). Decoration colour can follow the line colour or use a separate colour.
- Live preview on a transparency checkerboard; exports a transparent PNG at the exact chosen dimensions through a native save dialog.

### GIF Maker

- Upload one PNG, JPG/JPEG, WebP, or GIF image (animated GIF sources are snapshotted to a single frame).
- Animations: Float, Bounce, Spin, Pulse, Shake.
- Speed 0.25×–2× and intensity Small/Medium/Large.
- Output size: Match source (long side up to 2048 px) or Max 256 / 512 / 1024 (shrinks only, never upscales).
- Live animation preview on a checkerboard.
- Export a looping (infinite) transparent GIF at the chosen canvas size. Each GIF uses 24 frames.
- **Shiny effect** section (local to the GIF Maker view): Off, Sheen, Rainbow, or Both (default). Both layers a moving white gloss band over a pink-leaning rainbow tint; Sheen and Rainbow can be used separately. Controls cover sheen speed (0.25×–2×), effect intensity (0–1), rainbow hue cycle (1–10 s), Diagonal/Horizontal direction, and a row of token swatches plus a custom base color (Full rainbow widens the hue spread). The effect is applied identically in the live preview and exported frames, is loop-aligned for seamless playback, and is composited with blending so transparent margins and source detail survive. Shiny settings are not saved.

### Profile Layouts

- **Profile Layouts** is the sixth sidebar item, after GIF Maker and before the profile-menu-only Settings entry. It contains three horizontal carousels: **Banners**, **Profile Icons**, and **Bio Descriptions**. Each has a heading, arrow controls, a fixed-width card row, and an empty state with an inline Add button: “No banners yet — Add banner”, “No profile icons yet — Add icon”, or “No bio descriptions yet — Add bio”.
- Carousels scroll horizontally only. Cards have fixed widths (20rem for banners and bios, 13rem for icons), so the flex track overflows and scrolls natively; the left/right arrow buttons scroll by one card width plus the gap and disable at the matching edge or when there is no overflow. The track is focusable and Left/Right Arrow keys scroll it when the track itself has focus. Banners use a 16:9 `object-fit: cover` preview; profile icons use an 8rem circular `object-fit: cover` thumbnail. Uploaded originals are never cropped or rewritten.
- **Add banner** and **Add icon** open a native image-only `openFile` dialog through the main process (PNG, JPEG, GIF, WebP, or BMP, 10 MB maximum). The main process validates the file, copies the original unchanged to `%APPDATA%\anikit\profile-layouts\banners` or `%APPDATA%\anikit\profile-layouts\icons` under a generated UUID filename, and returns a data URL to the renderer for display only. The folder is `path.join(app.getPath('userData'), 'profile-layouts', 'banners' | 'icons')`. Oversized, unreadable, unsupported, or invalid images are rejected with a visible alert and do not add a card or leave a file behind; the dialog can also be canceled. Saved images are listed newest-first on each visit and survive app restarts.
- **Add bio** creates an editable multiline textarea card with `white-space: pre-wrap`. Bio text is stored only in localStorage as a JSON array of `{ id, text }` under `anikit.profileLayouts.bios`; there is no fixed bio count or character limit beyond the browser's localStorage quota, and quota errors are shown as an alert. Each bio card has a **Copy** button (disabled while the text is empty) that uses the shared clipboard helper, including its temporary-textarea fallback, and shows a brief **Copied!** status for 1.5 seconds.
- Images and bios are added newest-first. Every card has a **Remove** action with inline confirmation: **Keep** cancels, while **Remove** deletes the image file or bio entry and removes its card. Removing a bio also clears its copied status. No image bytes or identifiers are placed in localStorage; the image files, bios, and any profile-layout state are not part of the JSON store (`anikit-blocks.json`), backup files, or the CSP. Profile Layouts is fully local: there is no AniList API or auth call, no new dependency, no drag-to-reorder, and no image editing or cropping.

### Backup and restore

- Export all blocks, categories, and links to a JSON backup file.
- Import a backup file after validation: AniKit shows the current and imported block/category/link counts and replaces the whole library only after you confirm.
- The live data file keeps the shape `{ blocks, categories, links }` in the app's Electron user-data folder (`anikit-blocks.json`). It is plain, local JSON.
- Blocks may optionally carry `style`, `headerImage`, `headerFade`, `createdDate`, and `description` fields; backups without them remain valid, and they are preserved when present. `headerFade` is a top-level per-block object with optional `enabled`, `from`, `to`, `start`, and `end` properties. `createdDate` is an optional calendar-date string in `YYYY-MM-DD` form. `description` is an optional display string used on Library cards. Link entries may optionally carry `displayText`; backups without it remain valid, and it is preserved when present. Tag definitions live only in renderer localStorage (`anikit.tags`) and are not exported or imported. Profile Layout images live in `profile-layouts/` under Electron's user-data folder, and bio descriptions live only in renderer localStorage (`anikit.profileLayouts.bios`); neither is exported or imported by backups.

## Requirements

- Node.js and npm. The project was developed with Node 26.15.1 and npm 12.2.3; Electron and the other tooling are installed through npm.
- Windows is the only platform exercised so far. macOS and Linux packaging is untested.

## Getting started

```bash
npm install
npm run dev
```

`npm run dev` starts the Vite dev server and the Electron app. The window title is **AniKit**.

### Build

```bash
npm run build
```

This type-checks the project and builds the main, preload, and renderer bundles into `out/`. `npm run start` previews the built app. Packaging scripts (`npm run build:win`, `build:mac`, `build:linux`) exist, but installers have not been validated across platforms.

### Optional checks

```bash
npm run typecheck
npm run lint
npx prettier --check src package.json electron-builder.yml
```

There is no automated test runner or CI configuration committed yet.

## Project layout

- `src/main/` — Electron main process: window creation, JSON store and backup/divider/GIF file IPC, native dialogs.
- `src/preload/` — typed bridge exposed to the renderer as `window.api`.
- `src/renderer/src/` — React UI: `App.tsx`, the Library and editor components, the `markdown/` editor/preview modules, `dividers/`, `gif/`, and plain async stores for blocks, categories, and links.
- `src/renderer/index.html` — strict Content-Security-Policy (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; frame-src https://www.youtube.com https://www.youtube-nocookie.com; media-src https:`).
- `electron-builder.yml` — packaging metadata (appId `com.anikit.app`, product name AniKit, icons).

## Known limitations

- **No AniList API integration yet.** AniKit does not sign in to AniList, fetch lists, or publish posts. Remote HTTPS images referenced in content are loaded by the Electron renderer for previews, but the app makes no AniList API calls.
- **No routing, full post assembly, or bulk export yet.** Library cards show a plain-text, three-line preview rather than rendered markdown.
- **Dividers are not saved.** Divider settings are local to the view and reset when you leave it; there are no saved presets. The label uses the system font (no font picker), the gradient is a single-colour fade, and decoration colour uses either the line colour or one custom colour.
- **GIF Maker limits.** GIFs are always 24 frames (no FPS or duration control); transparency is 1-bit, so semi-transparent source pixels become fully transparent or opaque at the 50% alpha threshold; frame delays are rounded to 10 ms; “Match source” is capped at 2048 px on the long side; exports over 1,600,000 output pixels are refused; only one source image is used at a time; animated GIF uploads are frozen to a single frame; and GIF Maker settings are not saved. Encoding runs in the renderer and large outputs can take a moment.
- **Editor polish.** There is no focus trap, blank titles can be saved, and concurrent edits are not reconciled.
- **Backup scope.** Backups are manual, plain JSON, not encrypted, and there is no cloud sync or scheduled export. Import validates array shapes and item field types but not uniqueness or cross-reference integrity. Backup and divider/GIF save dialogs have only been exercised with stubbed native dialogs in automated checks.
- **Output scope.** Exports are AniList-flavoured markdown text, divider PNGs, and GIFs intended to be pasted into your own posts; AniKit does not render or publish a finished blog post.
- **Dependency audit.** `npm audit` currently reports 10 advisories (6 moderate, 4 high) in the dev-only `electron-builder` toolchain (transitive `tar`, `minimatch`, and `semver`); production dependencies report 0 with `npm audit --omit=dev`. They have no safe in-range fix and would require breaking upgrades of the build tooling.
- **Unverified platforms.** macOS and Linux builds, installers, and hardware/OS combinations beyond the Windows development machine have not been validated. Auto-update is not configured (no publish server yet).

## License

MIT — see [LICENSE](LICENSE).
