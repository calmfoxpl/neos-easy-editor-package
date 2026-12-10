# Neos Easy Editor Package

[![Build](https://github.com/calmfoxpl/neos-easy-editor-package/actions/workflows/build.yml/badge.svg)](https://github.com/calmfoxpl/neos-easy-editor-package/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**English** | [Polski](README.pl.md)

Paste a whole document into Neos CMS and get a finished page. Text copied from Word or Google Docs arrives clean, and its pictures, tables and videos become content elements of their own, in the place they had in the document. Editors no longer build a long article element by element; they paste it, the way they are used to from WordPress, and Neos keeps its structured content.

Writing in Neos gets the same shortcut: a quick menu, opened from the keyboard, adds the next element where the cursor is. Type the text, press `Ctrl+Enter` (or `/` on an empty line), type a few letters of "image" and press Enter.

This is not another editor. The package extends the CKEditor that Neos already has and creates the same content elements an editor would create by hand.

## Features

- **Paste a document, get elements:** in the project's text element, a pasted document is taken apart. The text stays text, every picture becomes an image element, every table a table element, a YouTube link on a line of its own a video element, all in the order of the document.
- **Clean text from Word and Google Docs:** office markup and empty paragraphs are removed, Word's list paragraphs become real lists (nested ones too), styled spans become bold, italics and underline, and headings move to the levels the text element allows, so a document's *Heading 1* does not compete with the page title.
- **Pictures in the quality they were inserted in:** Word puts a scaled-down copy of each picture into the HTML it hands to the browser and the original into the clipboard's RTF. The package takes the original. Pictures are stored through Neos' own upload, so the media library, asset collections and your image rendering treat them like any other.
- **Alternative texts come along:** the description a picture has in the document becomes the image element's alternative text, without the labels Word wraps around it.
- **Screenshots and picture files:** paste a screenshot or drop a picture file into a text, and it becomes an image element below the paragraph.
- **A quick menu for the next element:** `Ctrl+Enter` (`Cmd+Enter` on a Mac) in any inline editor, or `/` on an empty line of the text element, opens a list of the elements that may follow. Typing searches it, without caring about accents or case, the arrow keys move, Enter adds the element. If the new element has text of its own, the cursor is already in it.
- **Elements land where the cursor is:** in the text element the text below the cursor moves to a text element of its own, so a picture can be put between two paragraphs of a finished text without cutting and pasting. The page is not reloaded.
- **The project's elements, the project's rules:** the menu lists what the content collection allows at that place, in the groups, with the labels and icons of the Neos UI. Creation dialogs and everything else a project hooks into creating an element work, because the element is created by the Neos UI itself. Favourites and the elements an editor used lately are listed first where the list is long.
- **Nothing is cut in half:** the pasted document goes below the paragraph the cursor is in, or above it if the cursor stands at its very start. Only a selection is replaced exactly.
- **Cleaner pasting everywhere else:** headlines, teasers and every other inline-editable property get the same clean-up. Elements are created only from the text element, and only where the page allows them.
- **Your node types:** one setting says which node type holds text, a picture, a table and a video. A kind you leave out stays in the text or is left to the editor.
- **Plays by the project's rules:** only formatting the text element allows is kept, because pasted text runs through the editor's own pipeline. New elements appear only where the content collection's constraints allow their node type. Everything lands in the editor's workspace like any other change and can be discarded.
- **Pictures from the web, fetched carefully:** a picture a document only links to (Google Docs, a web page) is fetched by the server: from the public internet only, with a size limit, and stored only if its content is a PNG, JPEG, GIF or WebP.
- **Translations:** English and Polish.

## Requirements

| | Version |
|---|---|
| Neos | 8.3, 8.4, 9.1 |
| PHP | 8.2, 8.3, 8.4, 8.5 |
| PHP extensions | `dom`, `json`; `curl` to fetch pictures a document only links to |

Tested on Neos 8.4.10 (Neos UI 8.4.4, CKEditor 16) and on Neos 9.1.12 (Neos UI 9.1.6, CKEditor 47), both on PHP 8.5, in a Chromium browser, with documents copied from Word for Mac 16.

## Installation

```bash
composer require calmfox/neos-easy-editor-package

./flow flow:cache:flush
```

There is no migration and no route. Then tell the package which node types your project uses, see below. Until you do, it works with the node types of `Neos.NodeTypes` if the project has them, and otherwise only cleans up pasted text.

## Configuration

```yaml
Calmfox:
  EasyEditor:
    blocks:
      # the text element people type into; documents are taken apart only when pasted here
      text:
        nodeType: 'Acme.Site:Content.Text'
        property: 'text'
      # a picture; alternativeTextProperty is optional
      image:
        nodeType: 'Acme.Site:Content.Image'
        property: 'image'
        alternativeTextProperty: 'alternativeText'
      # a table, stored as clean HTML (table, tr, th, td, colspan and rowspan)
      table:
        nodeType: 'Acme.Site:Content.Table'
        property: 'html'
      # a YouTube video; value is 'id', 'url' or 'embedUrl'
      video:
        nodeType: 'Acme.Site:Content.Video'
        property: 'youtubeId'
        value: 'id'
      # a heading: the document is also cut at its headings; levels lists the levels the element offers
      heading:
        nodeType: 'Acme.Site:Content.Heading'
        property: 'title'
        levelProperty: 'level'
        levels: ['h2', 'h3', 'h4']

    quickMenu:
      enabled: true
      keystroke: 'Ctrl+Enter'   # one keystroke or a list; 'Ctrl' also stands for Cmd; ~ for none
      slash: true               # "/" on an empty line of the text element opens it too
      favourites:               # listed first, in this order; default: the node types of blocks
        - 'Acme.Site:Content.Image'
        - 'Acme.Site:Content.Gallery'
      recent: 4                 # how many recently used elements are listed below them

    images:
      fetchRemote: true     # fetch pictures a document only links to
      maxBytes: 20971520    # the largest picture the server fetches
      timeout: 15           # seconds to wait for one picture
```

Set a kind to `~` to leave it out. Its content then stays with the editor: a table is kept as a table if the text element has `formatting.table`, and a picture the editor cannot hold is dropped, as it is without this package.

**Where to put the mapping.** Flow reads settings package by package, in the order of their dependencies. Put the mapping into a package that requires `calmfox/neos-easy-editor-package` in its `composer.json` (your site package, usually), or into the distribution's own `Configuration/Settings.yaml`. In a package that does not depend on this one the defaults may win.

**The keystroke of the quick menu.** `Shift+Enter` is left alone on purpose: it breaks a line inside a paragraph, in Neos as in Word, and people who paste from Word use it. A project that would rather have the menu there sets `keystroke: 'Shift+Enter'` and gives up the line break. A keystroke needs a modifier; `Shift` alone only counts with keys that type nothing, such as Enter.

**Upload limits.** Pictures from a document are uploaded the way the inspector uploads them, one request per picture, so PHP's `upload_max_filesize` and `post_max_size` apply. A picture the server refuses is reported and the rest of the document is pasted.

## How it works

1. **In the browser,** a CKEditor plugin listens to the editor's clipboard pipeline. It normalises the pasted HTML and, in the text element, takes it apart into blocks: text, picture, table, video.
2. **Text** runs through the editor's own conversion, so what comes out is exactly what typing could have produced with the formatting options of that element.
3. **Pictures** are taken from the clipboard's RTF (Word), from `data:` URLs or from pasted files, and uploaded with the Neos UI's own asset upload. Their type is read from their first bytes, not from what the source calls them. Pictures that are only linked are left to the server.
4. **One change** goes to the server, `Calmfox.EasyEditor:InsertBlocks`. It names the text element, the text it keeps, and the blocks that go before and after it. The server checks every block again (a table is reduced to its structure, a picture address has to be plain http(s) on the public internet), creates the elements and reloads the page.

Neos 8 and Neos 9 store content in different ways, so the server side talks to the content repository through one small interface, `Service\Content`, with an implementation for each: node objects in Neos 8, commands in Neos 9. The package picks the one that fits the installed Neos. The browser side is the same bundle for both; it works with the CKEditor of Neos 8 (16) and with the one of Neos 9 (47).

The text element that was pasted into keeps the first stretch of text, so no element is ever removed and the editor's autosave has nothing to argue about.

The quick menu takes a shorter road. The list of elements comes from the Neos UI (what may stand at that place, grouped and labelled as in its own dialog), and so does the creation: the menu starts the UI's "create element" with the node type already chosen. Only when the cursor stands in the middle of a text does the package send a change of its own first, `Calmfox.EasyEditor:SplitText`, which moves the text below the cursor into a new text element. The server renders both halves and sends them back, so the browser never shows a text the server does not have. The menu itself lives in the edited page inside a shadow root: the website's styles do not reach it, and its keys reach neither the editor nor the hotkeys of the Neos UI.

## What this does not cover

- **Video providers other than YouTube.** Other links stay links.
- **An empty text element is not replaced.** Adding an element from an empty text element puts it behind that element, which stays.
- **Cutting inside a paragraph.** The quick menu adds below the paragraph the cursor is in, or above it at its very start, as pasting does.
- **Pictures inside tables.** A table element holds text; pictures in its cells are dropped.
- **Drawings, charts and text boxes from Word.** They reach the clipboard as metafiles no browser shows. The text is pasted and a message says how many pictures have to be added by hand.
- **Pictures from Word for Windows without RTF.** There the HTML only names files on the author's disk, and the pictures are read from the clipboard's RTF. Where a browser does not hand that over, the text is pasted and a message says how many pictures are missing.
- **Cropping done in Word,** when the uncropped original is all the clipboard offers. Where the document also carries the picture as it is shown (a `data:` URL), that copy is used instead of the original.

## Development

The PHP tests cover the framework-free core (which blocks the server accepts, the table whitelist, picture types, the addresses pictures may be fetched from) and the wiring that only meets inside Neos: translation ids in both languages, the change type and its class, the script the settings point at. They need neither Neos nor a database:

```bash
phpunit -c phpunit.xml.dist
```

Any PHPUnit 10 or newer works; the package needs no `composer install` of its own.

The editor plugin lives in `Resources/Private/JavaScript/src` and has its own tests, which run clipboard fixtures from Word and Google Docs through the clean-up:

```bash
npm install
npm test
npm run build
```

`npm run build` writes `Resources/Public/JavaScript/Plugin.js`. The bundle is committed, because a Composer install runs no build. It has no build-time dependency on the Neos UI: CKEditor and the Redux store are taken from the running UI.

## Security

See [SECURITY.md](SECURITY.md) for how to report a vulnerability.

## License

MIT, see [LICENSE](LICENSE).
