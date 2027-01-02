# Cardex · 0.18.1

<p align="center">
  <img src="docs/images/mobile-browse.gif" alt="Browsing Cardex on a phone: scrolling the results, opening a card's preview, then going back to the cards" width="280">
  &nbsp;&nbsp;
  <img src="docs/images/desktop.png" alt="Cardex search results in Sigma's Online view on desktop" width="520">
</p>

Browse [cardex.zip](https://cardex.zip), a public archive of character cards from 18 sites, in Project Σ's Online view. Import a card through its original site while it is still up, or from the Cardex archive once it is gone.

Client-only: no core edits, no extra packages, no account. Needs extension API 2.13 (tested on Project Σ 1.8.0).

## Screenshots
| | Desktop | Mobile |
|---|---|---|
| **Browse** | <img src="docs/images/desktop.png" alt="Desktop search results" width="460"> | <img src="docs/images/mobile.png" alt="Mobile search results" width="200"> |
| **Preview open** | <img src="docs/images/desktop-preview.png" alt="Desktop card preview with tags and creator's notes" width="460"> | <img src="docs/images/mobile-preview.png" alt="Mobile card preview with tags and creator's notes" width="200"> |
| **Search by picture** | <img src="docs/images/desktop-picture-search.png" alt="Desktop picture search showing three cards that use the same picture" width="460"> | <img src="docs/images/mobile-picture-search.png" alt="Mobile picture search showing three cards that use the same picture" width="200"> |
| **Find a live copy** | <img src="docs/images/desktop-live-copies.png" alt="Desktop dialog listing the sites where a library character is still up" width="460"> | <img src="docs/images/mobile-live-copies.png" alt="Mobile dialog listing the sites where a library character is still up" width="200"> |
| **Lorebooks** | <img src="docs/0.17.0/desktop-lorebooks.png" alt="Desktop Lorebooks list for a Genshin Impact search" width="460"> | <img src="docs/0.17.0/mobile-lorebooks.png" alt="Mobile Lorebooks list for a Genshin Impact search" width="200"> |
| **A character's lorebook** | <img src="docs/0.17.0/desktop-character-lorebook.png" alt="Desktop card preview showing its lorebook entries" width="460"> | <img src="docs/0.17.0/mobile-character-lorebook-show-all.png" alt="Mobile card preview with the Show all entries button" width="200"> |
| **Variants and related cards** | <img src="docs/0.18.0/desktop-variants.png" alt="Desktop card preview listing a variant and two related cards with what each changes" width="460"> | <img src="docs/0.18.0/mobile-variants.png" alt="Mobile card preview listing a variant and two related cards" width="200"> |
| **Who else listed it** | <img src="docs/0.18.0/desktop-listed-by.png" alt="Origin rows naming the other accounts that posted the same card" width="460"> | <img src="docs/0.18.0/mobile-listed-by.png" alt="Mobile Origin rows naming the other accounts that posted the same card" width="200"> |

<sub>Captured with SFW Only on. Card art and descriptions belong to their creators. A higher-quality clip of the GIF is in [`docs/images/mobile-browse.mp4`](docs/images/mobile-browse.mp4).</sub>

## Install

1. Settings → Extensions → install from this repository's address, or from the ZIP with Install from a File.
2. Switch Cardex on.
3. Restart the Sigma server once if the first import asks for it (a new site's links register at startup).
4. Open Online and pick Cardex.

Later updates only need Reload on the extension's row.

## Browse

- **Search** by words. Sort by any of Cardex's ten orders: relevance, popular, newest or oldest added, newest or oldest created, name either way, most or fewest tokens. Cardex itself leaves out cards with no picture or under 300 tokens.
- **Semantic search** (Features → Search mode): describe the character you want ("a lighthouse keeper who hates visitors") and Cardex finds cards by meaning, closest first, up to 240. The sort shows *Closest match* while it's on, since order is by closeness. Sources, Tags, Advanced Options and the other Features still apply.
- **Search in** (Features): match your words only in the name, the tagline and description, the character definition, or the lorebook, creator and tags. Tick none to search everywhere. Text search only.
- **Sources**: each of the 18 sites cycles include, exclude, off. Cardex takes one list, so excluded sites are ignored while any site is included. Chub verified and Chub recommended work when Chub is the only included site.
- **Tags**: Cardex's own tag list with card counts. The star pins a tag to the top. Advanced Options hold token limits, the dates Cardex added a card, and the dates its source created it.
- **Features**: hide forks, removed listings, characters you own and possible matches; or show only characters with a lorebook. **Archive** finds cards deleted from every source (kept only by Cardex; it and Hide removed listings switch each other off) or from at least one. Lists from your other extensions, such as Local Backups, appear here too.
- **SFW / NSFW** follows Cardex's labels and starts on SFW. NSFW shows both, like every Online site.
- **Creators**: click a creator's name on a card or in a preview to see their cards. Sources don't apply there.
- **A character's lorebook**: a card's preview lists its lorebook entries (keys and text) before you import, the same way JanitorAI's previews do. Cardex sends the first 50; **Show all** loads the rest. RisuAI folder headers, which hold no text, are left out and counted.
- **Variants and related cards**: a preview lists Cardex's **Variants** (other cards with the same or nearly the same description) and **Related cards** (cards that were a variant once and have changed since). Each row says what it changes compared with the card you're looking at, in Cardex's words: "different description · 81% same", "+34 greetings", "lorebook: 98 vs 107 entries", "−5,255 tokens". Click a row to open that copy. **Came first** marks a related card posted before this one. Explicit copies stay hidden on SFW. The sections only appear when Cardex knows other copies of the card, and most cards have none. To see them, try "Alternate Hunters".
- **Who else listed it**: when other accounts posted the same card, its Origin rows name them ("Origin: RisuAI · by omverma"). Click a name to see that account's cards. "Anonymous" is only named, since it isn't one account.

Sources, pinned tags, Advanced Options, the search mode and the NSFW switch are saved per account. On phones, Sources and Search by picture are inside Features.

## Lorebooks

Cardex's standalone lorebooks are in Sigma's Lorebooks listing: the book button beside the site picker, or **Listing → Lorebooks** in the phone's filter sheet. It is Sigma's own lorebook view, the one Chub, Botbooru and Wyvern use. Search by words, sort by the same ten orders, preview the entries, and **Import** puts the book on your lorebook shelf (the original file when Cardex has it, so every setting comes along). The SFW / NSFW switch is shared with Cardex's characters.

Some of Cardex's search results carry no name. They show as *Untitled* until you open one, which names it from the book's own page.

## Search by picture

Use the picture button in the search bar, or drop or paste a picture onto it. Cardex finds cards using the same picture, even resized or re-encoded. PNG, JPEG, GIF or WebP, up to 20 MB. Sources, Tags and Advanced Options don't apply to these results.

**Find on Cardex** is a button on every Online site's cards and previews. It searches Cardex by that card's picture. **Find on Cardex by picture**, in the library's right-click menu (long-press on phones), does the same for a character you own.

## Import

1. Cardex lists where a card is still live. Import tries those sites first, through the matching site you have switched on in Sigma, and the card is linked there.
2. If the original is gone, it imports the Cardex archive.
3. If the original can't be reached (a sign-in or an outage), it asks before using the archive.

## Find a live copy

Right-click a character in your library (long-press on phones). Cardex looks it up by its site link, or by its picture, and lists the other live copies and the archive. Link this checks that copy is still up and links the character to it in one click, in place of the old link. If the site can't be reached, nothing changes. Undo puts the old link back. The card's text never changes.

## What it sends

- Searches, filters, card ids and the pictures you search with go to cardex.zip, directly or through Sigma's proxy. Cardex says it compares pictures in memory and doesn't keep them. Opening a lorebook, or Show all on a character's, asks cardex.zip for that book only. Variants, related cards and the other listings come with the card's preview, so they cost no extra request.
- Import and Link this also ask the original site, through Sigma's own support for it.
- Find a live copy sends the character's site link, or its picture if that finds nothing. Your chats are never sent.
- A card's notes can load pictures from other sites, as with every Online site.

Cardex's web addresses aren't a guaranteed public API and may change. Origin and Via links are what Cardex reports, not proof of who made a card. Treat downloaded cards as untrusted, and import only what you have permission to use.

## To-do

- [ ] Look into live lists from the sites themselves, such as JanitorAI's Trending and DataCat's scores, with Cardex filling in cards that are gone. Cardex has no trending of its own, and JanitorAI's lists sit behind its login and Cloudflare
- [x] Card versions: see what changed between copies of the same card (0.18.0)

Cardex works beside Sigma's own site providers, not instead of them. If cardex.zip goes down, every other site keeps working.

## Changes

- **0.18.2**: Publishes `cardex.preview` (`{ id, name?, avatar? }`): another extension opens a card in Cardex's own preview over the view the reader is on, and Back or Escape closes it there.
- **0.18.1**: a long name in a preview pans to show the rest when you click it, as on Sigma's own sites (phones already did).
- **0.18.0**: Variants and related cards in a preview, each saying what it changes; Origin rows name the other accounts that listed the same card.
- **0.17.0**: Lorebooks: Cardex's standalone lorebooks in Sigma's Lorebooks listing (search, sort, preview, import to the shelf), and a character preview's lorebook entries with Show all.
- **0.16.0**: Semantic search (by meaning) and Search in, both in Features.
- **0.15.1**: Only NSFW removed. Sigma's switch is SFW only or everything, the same on every Online site.
- **0.15.0**: All ten Cardex sorts. Features: characters with a lorebook, and an Archive section (deleted from all sources, deleted from a source). Advanced Options: created after / before.
- **0.14.0**: Publishes `cardex.nsfw` and `ext:cardex:nsfw` so other extensions can follow Cardex's SFW / NSFW switch.
- **0.13.0**: Other extensions can ask for the original first (`character.import` with `options: { original: true }`).
- **0.12.0**: Find on Cardex by picture, from the library.
- **0.11.0**: Link this links in one click, with Undo.
- **0.10.0**: creator pages, opened from creator names or by other extensions.
- **0.9.2**: empty and failed searches use Sigma's own screens. A failed next page keeps the cards already loaded.
- **0.9.1**: other extensions' card buttons and Features lists work here.
- **0.9.0**: Find a live copy.
- **0.8.0**: Find on Cardex.
- **0.7.0**: import through the original site first.

## Development

`node --test test/*.test.mjs` runs the unit tests. `node test/host.mjs <Sigma folder>` switches the extension on and off in a temporary Sigma; add `--serve` to keep it open.
