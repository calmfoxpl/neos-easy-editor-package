/**
 * A cleaned document, taken apart into the pieces a Neos page is made of: stretches of
 * text, and between them pictures, tables and videos, in the order they appeared.
 *
 * Nothing here knows about Neos or CKEditor; see normalize.js.
 */

import {hasText} from './normalize.js';

const CONTAINERS = ['div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'center', 'figure', 'body'];
const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, ul, ol, table, blockquote, pre, div, section, article, figure, hr';
const YOUTUBE = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/i;
const SMALLEST_PICTURE = 32;

/**
 * @param {HTMLElement} body a document cleaned by normalize()
 * @param {{image?: boolean, table?: boolean, video?: boolean, heading?: boolean}} kinds which kinds of
 *        content may leave the text; the rest stays in it
 * @returns {Array<{type: 'text', html: string}
 *     | {type: 'image', src: string, alt: string}
 *     | {type: 'table', html: string}
 *     | {type: 'video', id: string, url: string}
 *     | {type: 'heading', level: string, html: string}>}
 */
export function toBlocks(body, kinds = {}) {
    const blocks = [];
    let text = '';

    const out = {
        text(node) {
            text += node.nodeType === 1 ? node.outerHTML : escapeHtml(node.textContent);
        },
        block(block) {
            flush();
            blocks.push(block);
        }
    };

    function flush() {
        if (text.replace(/<[^>]*>/g, '').replace(/&nbsp;|[\s ]/g, '') !== '' || /<(img|table|hr)\b/i.test(text)) {
            blocks.push({type: 'text', html: text});
        }
        text = '';
    }

    // Taking the document apart moves its nodes around; the caller's copy stays whole.
    walk(body.cloneNode(true), out, kinds);
    flush();

    return blocks;
}

function walk(container, out, kinds) {
    const doc = container.ownerDocument;
    let loose = null; // text and inline elements lying directly in a container

    const closeLoose = () => {
        if (loose && hasText(loose)) {
            out.text(loose);
        }
        loose = null;
    };

    Array.from(container.childNodes).forEach(node => {
        if (node.nodeType === 3) {
            if (loose || hasText(node)) {
                loose = loose || doc.createElement('p');
                loose.appendChild(node);
            }
            return;
        }
        if (node.nodeType !== 1) {
            return;
        }
        const tag = node.localName;

        if (!isBlockLevel(node) && !(tag === 'img' && kinds.image) && !(tag === 'iframe' && kinds.video)) {
            if (kinds.image && node.querySelector('img') && !hasText(node)) {
                // <a href="big.jpg"><img></a> or <span><img></span>: the picture is what counts.
                closeLoose();
                Array.from(node.querySelectorAll('img')).forEach(image => emitImage(image, out));
                return;
            }
            loose = loose || doc.createElement('p');
            loose.appendChild(node);
            return;
        }
        closeLoose();

        if (tag === 'table') {
            if (kinds.table) {
                const html = cleanTable(node);
                if (html !== '') {
                    out.block({type: 'table', html});
                }
            } else {
                out.text(node);
            }
            return;
        }
        if (tag === 'img') {
            emitImage(node, out);
            return;
        }
        if (tag === 'iframe') {
            const id = youtubeId(node.getAttribute('src') || '');
            if (id) {
                out.block(video(id));
            }
            return;
        }
        if (tag === 'hr') {
            return;
        }
        if (CONTAINERS.includes(tag) && node.querySelector(BLOCKS)) {
            walk(node, out, kinds);
            return;
        }
        if (kinds.heading && /^h[1-6]$/.test(tag) && !node.querySelector('img, table')) {
            // A heading becomes an element of its own; the text under it starts a new text element.
            const title = escapeHtml((node.textContent || '').replace(/[\s\u00a0]+/g, ' ').trim());
            if (title !== '') {
                out.block({type: 'heading', level: tag, html: title});
            }
            return;
        }
        if (kinds.video) {
            const id = standaloneVideo(node);
            if (id) {
                out.block(video(id));
                return;
            }
        }
        if (kinds.image && node.querySelector('img')) {
            splitAtImages(node, out);
            return;
        }
        if (kinds.table && node.querySelector('table')) {
            // A table inside a list or a quote: lift it out, after the text around it.
            const tables = Array.from(node.querySelectorAll('table')).filter(table => !table.parentElement.closest('table'));
            tables.forEach(table => table.remove());
            if (hasText(node)) {
                out.text(node);
            }
            tables.forEach(table => {
                const html = cleanTable(table);
                if (html !== '') {
                    out.block({type: 'table', html});
                }
            });
            return;
        }
        out.text(node);
    });

    closeLoose();
}

function isBlockLevel(node) {
    return node.matches(BLOCKS) || CONTAINERS.includes(node.localName);
}

/**
 * A paragraph (or heading, or list) with pictures inside is cut at each of them: the
 * text before, the picture, the text after, each text part in the same kind of block.
 */
function splitAtImages(element, out) {
    const doc = element.ownerDocument;
    let image;

    while ((image = element.querySelector('img')) !== null) {
        if (image.closest('table')) {
            // Pictures in table cells stay with the table and are dropped with its markup.
            image.remove();
            continue;
        }
        const range = doc.createRange();
        range.setStart(element, 0);
        range.setEndBefore(image);
        const before = element.cloneNode(false);
        before.appendChild(range.extractContents());
        if (hasText(before)) {
            out.text(before);
        }
        image.remove();
        emitImage(image, out);
    }
    if (hasText(element)) {
        out.text(element);
    }
}

function emitImage(image, out) {
    const src = (image.getAttribute('src') || '').trim();
    const width = parseInt(image.getAttribute('width') || '0', 10);
    const height = parseInt(image.getAttribute('height') || '0', 10);
    // Bullets, emoji and tracking pixels are not pictures anybody meant to paste.
    if (src === '' || (width > 0 && width < SMALLEST_PICTURE) || (height > 0 && height < SMALLEST_PICTURE)) {
        return;
    }
    out.block({type: 'image', src, alt: cleanAlt(image.getAttribute('alt') || image.getAttribute('title') || '')});
}

/**
 * Word labels a picture's description ("Title: … - Description: …") and signs the
 * descriptions it wrote itself; neither belongs in an alternative text.
 */
export function cleanAlt(text) {
    let alt = String(text || '').replace(/\s+/g, ' ').trim();
    const labelled = alt.match(/^(?:Title|Tytuł): (.*?) - (?:Description|Opis):\s*(.*)$/);
    if (labelled) {
        alt = (labelled[2] || labelled[1]).trim();
    }
    return alt.replace(/\s*(Description automatically generated|Opis wygenerowany automatycznie).*$/i, '').trim();
}

/** A paragraph that is nothing but a link to a video, as people paste them on a line of their own. */
function standaloneVideo(node) {
    if (node.querySelector('img, table, ul, ol')) {
        return null;
    }
    const text = (node.textContent || '').replace(/ /g, ' ').trim();
    if (text === '' || /\s/.test(text) || !/^https?:\/\//i.test(text)) {
        return null;
    }
    return youtubeId(text);
}

export function youtubeId(url) {
    const match = String(url || '').match(YOUTUBE);
    return match ? match[1] : null;
}

function video(id) {
    return {type: 'video', id, url: 'https://www.youtube.com/watch?v=' + id};
}

/**
 * A table reduced to its structure: rows, header and data cells, colspan and rowspan.
 * Cell contents keep bold, italics, links and line breaks; everything else is unwrapped.
 */
export function cleanTable(table) {
    const sections = {thead: '', tbody: ''};

    Array.from(table.querySelectorAll('tr')).forEach(row => {
        if (row.closest('table') !== table) {
            return; // a nested table's row
        }
        let cells = '';
        Array.from(row.children).forEach(cell => {
            const tag = cell.localName;
            if (tag !== 'td' && tag !== 'th') {
                return;
            }
            let attributes = '';
            ['colspan', 'rowspan'].forEach(name => {
                const span = parseInt(cell.getAttribute(name) || '1', 10);
                if (span > 1) {
                    attributes += ' ' + name + '="' + span + '"';
                }
            });
            cells += '<' + tag + attributes + '>' + trimBreaks(inlineHtml(cell)) + '</' + tag + '>';
        });
        if (cells !== '') {
            const section = row.parentElement && row.parentElement.localName === 'thead' ? 'thead' : 'tbody';
            sections[section] += '<tr>' + cells + '</tr>';
        }
    });

    if (sections.thead === '' && sections.tbody === '') {
        return '';
    }
    return '<table>'
        + (sections.thead !== '' ? '<thead>' + sections.thead + '</thead>' : '')
        + (sections.tbody !== '' ? '<tbody>' + sections.tbody + '</tbody>' : '')
        + '</table>';
}

const INLINE = {strong: 'strong', b: 'strong', em: 'em', i: 'em', u: 'u', sub: 'sub', sup: 'sup'};
const BREAKING = ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'tr'];

function inlineHtml(node) {
    let html = '';
    Array.from(node.childNodes).forEach(child => {
        if (child.nodeType === 3) {
            html += escapeHtml(child.textContent.replace(/\s+/g, ' '));
            return;
        }
        if (child.nodeType !== 1) {
            return;
        }
        const tag = child.localName;
        if (tag === 'br') {
            html += '<br>';
            return;
        }
        if (tag === 'img' || tag === 'table') {
            return;
        }
        const inner = inlineHtml(child);
        if (INLINE[tag]) {
            html += inner.trim() === '' ? inner : '<' + INLINE[tag] + '>' + inner + '</' + INLINE[tag] + '>';
        } else if (tag === 'a' && /^(https?:|mailto:|tel:|\/|#|node:|asset:)/i.test(child.getAttribute('href') || '')) {
            html += '<a href="' + escapeHtml(child.getAttribute('href')) + '">' + inner + '</a>';
        } else if (BREAKING.includes(tag)) {
            html += inner + '<br>';
        } else {
            html += inner;
        }
    });
    return html;
}

function trimBreaks(html) {
    return html.replace(/^(\s|&nbsp;|<br>)+/, '').replace(/(\s|&nbsp;|<br>)+$/, '');
}

function escapeHtml(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
