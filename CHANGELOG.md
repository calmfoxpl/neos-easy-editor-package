# Changelog

All notable changes to this project are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-10

### Added

- Pasting a whole document into a text element of Neos 8.3 and 8.4: the text is cleaned up, and
  its pictures, tables and YouTube links become content elements of their own, in the order they
  had in the document. The text element is cut at the paragraph the cursor is in, never inside it.
- Clean-up of text pasted from Word and Google Docs in every inline editor: office markup and
  empty paragraphs go, Word's list paragraphs become real lists (nested ones included), styled
  spans become bold, italics and underline, headings move to the levels the editor allows.
- Pictures from Word in the quality they were inserted in: read from the clipboard's RTF, with the
  scaled-down copy in the HTML as a fallback. Embedded (`data:`) pictures are stored through Neos'
  own upload; pictures a document only links to are fetched by the server.
- Pasting or dropping a screenshot or picture file into a text element creates an image element.
- A picture's alternative text is carried over, without the labels Word adds to it.
- Headings as elements: with `blocks.heading` set, a pasted document is also cut at its headings. Each
  heading becomes the project's heading element and the text under it a text element of its own.
- The `Calmfox.EasyEditor.blocks` setting, which maps text, pictures, tables and videos to the
  project's node types. A kind without a mapping stays in the text.
- A guard for fetching remote pictures: http(s) on the standard ports to public IPv4 addresses
  only, redirects checked hop by hop, a size limit, and only PNG, JPEG, GIF and WebP by content.
- A quick menu for adding the next element from the keyboard: `Ctrl+Enter` in any inline editor,
  or `/` on an empty line of the text element, lists the elements allowed at that place; typing
  searches the list, Enter adds the element through the Neos UI's own creation. In the text
  element it lands where the cursor is: the text below the cursor moves to a text element of its
  own, without a reload of the page. Configured with `Calmfox.EasyEditor.quickMenu` (keystroke,
  `/`, favourites, recently used).
- English and Polish translations.

[Unreleased]: https://github.com/calmfoxpl/neos-easy-editor-package/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/calmfoxpl/neos-easy-editor-package/releases/tag/v0.1.0
