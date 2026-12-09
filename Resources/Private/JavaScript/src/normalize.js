/**
 * Clipboard HTML from Word, Google Docs, LibreOffice or a web page, turned into plain
 * semantic HTML that a rich text editor can take: real lists, headings at levels the
 * editor allows, no empty paragraphs, no office markup.
 *
 * Nothing here knows about Neos or CKEditor. The functions work on a DOM, so they run in
 * a browser and, for the tests, under jsdom.
 */

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const NOISE = 'style, script, meta, link, title, xml, head, noscript, template';

/**
 * @param {string} html the clipboard's text/html
 * @param {{headings?: number[], DOMParser?: typeof DOMParser}} [options] `headings` lists
 *        the heading levels the target editor allows (default: all six)
 * @returns {HTMLElement} the document body, cleaned
 */
export function normalize(html, options = {}) {
    const Parser = options.DOMParser || DOMParser;
    const body = new Parser().parseFromString(String(html || ''), 'text/html').body;

    removeNoise(body);
    unwrapGoogleDocs(body);
    convertStyledSpans(body);
    convertWordLists(body, listDefinitions(html));
    flattenListItems(body);
    unwrapAnchorsWithoutTarget(body);
    shiftHeadings(body, options.headings || [1, 2, 3, 4, 5, 6]);
    removeEmptyBlocks(body);

    return body;
}

/**
 * Word describes its lists in the document's style sheet, not in the markup:
 * "@list l0:level1 { mso-level-number-format:bullet; … }".
 */
function listDefinitions(html) {
    const definitions = {};
    const pattern = /@list\s+(l\d+):level(\d+)\s*\{([^}]*)\}/g;
    let match;
    while ((match = pattern.exec(String(html || ''))) !== null) {
        definitions[match[1] + ':' + match[2]] = match[3];
    }
    return definitions;
}

function removeNoise(body) {
    const doc = body.ownerDocument;

    // Comments, which is also where Word keeps its VML duplicates of every picture.
    const comments = [];
    const walker = doc.createTreeWalker(body, 128 /* NodeFilter.SHOW_COMMENT */);
    while (walker.nextNode()) {
        comments.push(walker.currentNode);
    }
    comments.forEach(comment => comment.remove());

    body.querySelectorAll(NOISE).forEach(element => element.remove());

    // Office namespaces: <o:p> wraps paragraph ends, <v:…> and <w:…> are drawing and layout.
    Array.from(body.querySelectorAll('*'))
        .filter(element => element.localName.includes(':'))
        .forEach(element => {
            if (element.localName === 'o:p' && hasText(element)) {
                unwrap(element);
            } else {
                element.remove();
            }
        });
}

/** Google Docs wraps the whole copy in <b id="docs-internal-guid-…" style="font-weight:normal">. */
function unwrapGoogleDocs(body) {
    body.querySelectorAll('b[id^="docs-internal-guid"]').forEach(unwrap);
}

/**
 * Google Docs and LibreOffice format with <span style="…">. Editors only understand the
 * tags, so the styles that carry meaning become tags.
 */
function convertStyledSpans(body) {
    const doc = body.ownerDocument;

    Array.from(body.querySelectorAll('span[style]')).forEach(span => {
        const style = (span.getAttribute('style') || '').toLowerCase();
        const tags = [];

        const weight = (style.match(/font-weight\s*:\s*([a-z0-9]+)/) || [])[1];
        if (weight === 'bold' || weight === 'bolder' || parseInt(weight, 10) >= 600) {
            tags.push('strong');
        }
        if (/font-style\s*:\s*italic/.test(style)) {
            tags.push('em');
        }
        if (/text-decoration[a-z-]*\s*:[^;]*underline/.test(style) && !span.closest('a')) {
            tags.push('u');
        }
        if (/vertical-align\s*:\s*super/.test(style)) {
            tags.push('sup');
        }
        if (/vertical-align\s*:\s*sub/.test(style)) {
            tags.push('sub');
        }
        if (tags.length === 0 || !hasText(span)) {
            return;
        }

        let outer = null;
        let inner = null;
        tags.forEach(tag => {
            const element = doc.createElement(tag);
            if (inner) {
                inner.appendChild(element);
            } else {
                outer = element;
            }
            inner = element;
        });
        while (span.firstChild) {
            inner.appendChild(span.firstChild);
        }
        span.replaceWith(outer);
    });
}

/**
 * Word writes a list as ordinary paragraphs carrying "mso-list:l0 level1 lfo1" and a
 * typed bullet or number. They become <ul> and <ol>, nested by level.
 */
function convertWordLists(body, definitions) {
    const doc = body.ownerDocument;
    let stack = [];

    Array.from(body.querySelectorAll('p, h1, h2, h3, h4, h5, h6')).forEach(paragraph => {
        const match = (paragraph.getAttribute('style') || '').match(/mso-list:\s*(l\d+)\s+level(\d+)(?:\s+(lfo\d+))?/i);
        if (!match || /mso-list:\s*none/i.test(paragraph.getAttribute('style') || '')) {
            return;
        }
        const [, listId, levelText, instance] = match;
        const level = parseInt(levelText, 10);

        const marker = paragraph.querySelector('[style*="mso-list:Ignore"], [style*="mso-list: Ignore"]');
        const markerText = marker ? marker.textContent : '';
        if (marker) {
            // The marker sits in a span of its own (the bullet's font); that goes with it.
            let holder = marker.parentElement;
            marker.remove();
            while (holder && holder !== paragraph && !hasText(holder) && !holder.querySelector('img')) {
                const parent = holder.parentElement;
                holder.remove();
                holder = parent;
            }
        }
        const tag = isBullet(definitions[listId + ':' + level], markerText) ? 'ul' : 'ol';
        const key = listId + ':' + (instance || '');

        // A list goes on only while its paragraphs follow one another.
        if (stack.length > 0 && paragraph.previousElementSibling !== stack[0].list) {
            stack = [];
        }
        while (stack.length > 0 && stack[stack.length - 1].level > level) {
            stack.pop();
        }
        if (stack.length === 1 && stack[0].level === level && (stack[0].key !== key || stack[0].list.localName !== tag)) {
            stack = [];
        }
        if (stack.length === 0 || stack[stack.length - 1].level < level) {
            const list = doc.createElement(tag);
            if (stack.length === 0) {
                paragraph.before(list);
            } else {
                stack[stack.length - 1].lastItem.appendChild(list);
            }
            stack.push({list, level, key, lastItem: null});
        }

        const item = doc.createElement('li');
        while (paragraph.firstChild) {
            item.appendChild(paragraph.firstChild);
        }
        const current = stack[stack.length - 1];
        current.list.appendChild(item);
        current.lastItem = item;
        paragraph.remove();
    });
}

function isBullet(definition, markerText) {
    if (definition !== undefined) {
        return /mso-level-number-format\s*:\s*(bullet|image)/i.test(definition);
    }
    // No style sheet came along (a fragment): judge by what was typed as the marker.
    return !/^\s*\(?(\d+|[a-z]{1,3}|[ivxlcdm]+)[.)]/i.test(markerText);
}

/** Google Docs puts a paragraph inside every list item; editors want the text directly. */
function flattenListItems(body) {
    const doc = body.ownerDocument;
    body.querySelectorAll('li > p').forEach(paragraph => {
        if (paragraph.nextElementSibling && paragraph.nextElementSibling.localName === 'p') {
            paragraph.after(doc.createElement('br'));
        }
        unwrap(paragraph);
    });
}

/** Word's bookmarks (<a name="_Toc…">) look like links to an editor and are not. */
function unwrapAnchorsWithoutTarget(body) {
    body.querySelectorAll('a:not([href])').forEach(unwrap);
}

/**
 * A document written under "Heading 1" lands in a page whose own title already is the
 * h1. Levels the editor does not allow are moved down together, so the outline survives;
 * if the editor allows no headings at all, they become bold paragraphs.
 */
function shiftHeadings(body, allowedLevels) {
    const doc = body.ownerDocument;
    const headings = Array.from(body.querySelectorAll(HEADINGS.join(',')));
    if (headings.length === 0) {
        return;
    }
    const allowed = allowedLevels.slice().sort((a, b) => a - b);

    if (allowed.length === 0) {
        headings.forEach(heading => {
            const paragraph = doc.createElement('p');
            const strong = doc.createElement('strong');
            while (heading.firstChild) {
                strong.appendChild(heading.firstChild);
            }
            paragraph.appendChild(strong);
            heading.replaceWith(paragraph);
        });
        return;
    }

    const levelOf = heading => parseInt(heading.localName.charAt(1), 10);
    const lowestUsed = Math.min(...headings.map(levelOf));
    const shift = Math.max(0, allowed[0] - lowestUsed);

    headings.forEach(heading => {
        const wanted = levelOf(heading) + shift;
        const target = allowed.find(level => level >= wanted) || allowed[allowed.length - 1];
        if (target === levelOf(heading)) {
            return;
        }
        const replacement = doc.createElement('h' + target);
        while (heading.firstChild) {
            replacement.appendChild(heading.firstChild);
        }
        heading.replaceWith(replacement);
    });
}

/** The blank lines people press Enter for, and the paragraphs Word leaves around pictures. */
function removeEmptyBlocks(body) {
    body.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li').forEach(block => {
        if (!hasText(block) && !block.querySelector('img, table, iframe, hr, ul, ol')) {
            block.remove();
        }
    });
}

/** Whether a node shows any text at all (spaces, non-breaking and zero-width ones do not count). */
export function hasText(node) {
    return (node.textContent || '').replace(/[\s ​﻿]/g, '') !== '';
}

function unwrap(element) {
    while (element.firstChild) {
        element.before(element.firstChild);
    }
    element.remove();
}
