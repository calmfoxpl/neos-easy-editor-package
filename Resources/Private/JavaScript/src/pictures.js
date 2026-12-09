/**
 * Getting at the pictures of a pasted document.
 *
 * A browser hands over a document's HTML. In it Word for Windows only names files on the
 * author's disk (file:///…/clip_image001.png), which a page may not read, and Word for Mac
 * embeds data: URLs that hold the pictures scaled down to the size they have on the page.
 * The pictures as they were put into the document travel in the clipboard's RTF flavour,
 * hex-encoded, in the same order. Other sources embed data: URLs or link to the web.
 *
 * Nothing here knows about Neos or CKEditor; see normalize.js.
 */

const EXTENSIONS = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp'};

/**
 * The pictures of an RTF document, in document order.
 *
 * @param {string} rtf
 * @returns {Array<{type: string|null, bytes: Uint8Array|null, cropped: boolean}>} `type` is
 *          null for formats a browser cannot show (EMF, WMF); the entry is kept so positions
 *          still match. `cropped` says the document shows only a part of the picture.
 */
export function extractRtfPictures(rtf) {
    const pictures = [];
    const source = String(rtf || '');
    let from = 0;

    for (;;) {
        const start = source.indexOf('{\\pict', from);
        if (start === -1) {
            break;
        }
        const end = groupEnd(source, start);
        from = end + 1;

        // Word writes every picture twice: {\*\shppict{\pict …}}{\nonshppict{\pict …}}.
        // The second is a metafile copy for readers that cannot do the first.
        if (/\{\\nonshppict\s*$/.test(source.slice(Math.max(0, start - 24), start))) {
            continue;
        }

        const own = ownContent(source.slice(start + 1, end));
        const cropped = /\\piccrop[ltrb]-?[1-9]/.test(own);
        if (!/\\(pngblip|jpegblip)\b/.test(own)) {
            pictures.push({type: null, bytes: null, cropped});
            continue;
        }
        const bytes = hexToBytes(own.replace(/\\[a-zA-Z]+-?\d* ?/g, '').replace(/[^0-9a-fA-F]/g, ''));
        const type = sniffType(bytes);
        pictures.push(type === null ? {type: null, bytes: null, cropped} : {type, bytes, cropped});
    }

    return pictures;
}

/** The index of the brace closing the group that opens at `start`. */
function groupEnd(source, start) {
    let depth = 0;
    for (let index = start; index < source.length; index++) {
        const char = source[index];
        if (char === '\\') {
            index++; // an escaped brace or backslash, or the start of a control word
        } else if (char === '{') {
            depth++;
        } else if (char === '}') {
            depth--;
            if (depth === 0) {
                return index;
            }
        }
    }
    return source.length - 1;
}

/** A group's content without its nested groups ({\*\blipuid …}, {\*\picprop …}). */
function ownContent(content) {
    let result = '';
    let depth = 0;
    for (let index = 0; index < content.length; index++) {
        const char = content[index];
        if (char === '\\' && depth === 0) {
            result += char + (content[index + 1] || '');
            index++;
        } else if (char === '\\') {
            index++;
        } else if (char === '{') {
            depth++;
        } else if (char === '}') {
            depth--;
            if (depth === 0) {
                result += ' '; // keeps a control word before the group apart from the data after it
            }
        } else if (depth === 0) {
            result += char;
        }
    }
    return result;
}

function hexToBytes(hex) {
    const bytes = new Uint8Array(Math.floor(hex.length / 2));
    for (let index = 0; index < bytes.length; index++) {
        bytes[index] = parseInt(hex.substr(index * 2, 2), 16);
    }
    return bytes;
}

/**
 * What kind of picture these bytes are, going by how they begin. What a source calls a
 * picture is not to be trusted: Word for Mac labels JPEG data image/png.
 *
 * @param {Uint8Array} bytes
 * @returns {string|null} null for anything a page should not store as a picture
 */
export function sniffType(bytes) {
    const starts = (...signature) => signature.every((byte, index) => bytes[index] === byte);
    if (!bytes || bytes.length < 12) {
        return null;
    }
    if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
        return 'image/png';
    }
    if (starts(0xff, 0xd8, 0xff)) {
        return 'image/jpeg';
    }
    if (starts(0x47, 0x49, 0x46, 0x38)) {
        return 'image/gif';
    }
    if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
        return 'image/webp';
    }
    return null;
}

/**
 * Pairs the pictures a document carries with it (file: and data: sources, in order) with
 * the pictures found in the RTF. Returns one entry per picture, null where none could be
 * matched.
 *
 * @param {number} count how many file: and data: pictures the HTML has
 * @param {string} rtf
 * @returns {Array<{type: string, bytes: Uint8Array, cropped: boolean}|null>}
 */
export function matchEmbeddedPictures(count, rtf) {
    if (count === 0) {
        return [];
    }
    const all = extractRtfPictures(rtf);
    const usable = all.filter(picture => picture.type !== null);

    let matched = null;
    if (all.length === count) {
        matched = all;
    } else if (usable.length === count) {
        matched = usable;
    }
    if (matched === null) {
        return new Array(count).fill(null);
    }
    return matched.map(picture => (picture.type === null ? null : picture));
}

/**
 * @param {string} url a data: URL
 * @returns {{type: string, bytes: Uint8Array}|null}
 */
export function decodeDataUrl(url) {
    const match = String(url || '').match(/^data:(image\/[a-z0-9.+-]+)((?:;[^;,]*)*),([\s\S]*)$/i);
    if (!match) {
        return null;
    }
    let bytes;
    try {
        if (/;base64/i.test(match[2])) {
            const binary = atob(match[3].replace(/\s/g, ''));
            bytes = new Uint8Array(binary.length);
            for (let index = 0; index < binary.length; index++) {
                bytes[index] = binary.charCodeAt(index);
            }
        } else {
            bytes = new TextEncoder().encode(decodeURIComponent(match[3]));
        }
    } catch (error) {
        return null;
    }
    const type = sniffType(bytes);
    return type === null ? null : {type, bytes};
}

export function extensionFor(type) {
    return EXTENSIONS[type] || null;
}
