/**
 * What the quick menu decides without a browser: which keys open it, what a search finds
 * and in which order the elements are listed.
 */

const MODIFIERS = {
    ctrl: 'ctrl', control: 'ctrl', cmd: 'ctrl', command: 'ctrl', meta: 'ctrl', mod: 'ctrl',
    shift: 'shift',
    alt: 'alt', option: 'alt'
};

/**
 * Reads a keystroke as the settings write it ('Ctrl+Enter', 'Shift+Enter', 'Alt+N').
 * 'Ctrl' also stands for Cmd on a Mac.
 *
 * @returns {{key: string, ctrl: boolean, shift: boolean, alt: boolean}|null} null for
 *          anything that is no keystroke, or one that would take a key people type with
 */
export function parseKeystroke(text) {
    const parts = String(text || '').split('+').map(part => part.trim().toLowerCase());
    if (parts.length < 2 || parts.some(part => part === '')) {
        return null;
    }
    const key = parts.pop();
    const stroke = {key: key === 'return' ? 'enter' : key, ctrl: false, shift: false, alt: false};
    if (MODIFIERS[stroke.key]) {
        return null;
    }
    for (const part of parts) {
        if (!MODIFIERS[part]) {
            return null;
        }
        stroke[MODIFIERS[part]] = true;
    }
    // Shift with a letter is that letter in upper case, not a command.
    if (!stroke.ctrl && !stroke.alt && stroke.key.length === 1) {
        return null;
    }
    return stroke;
}

/** The keystrokes of the setting, which may be one or a list. */
export function parseKeystrokes(setting) {
    const list = Array.isArray(setting) ? setting : [setting];
    return list.map(parseKeystroke).filter(Boolean);
}

/**
 * @param {{key: string, ctrl: boolean, shift: boolean, alt: boolean}} stroke
 * @param {{key?: string, ctrlKey?: boolean, metaKey?: boolean, shiftKey?: boolean, altKey?: boolean}} event
 */
export function matchesKeystroke(stroke, event) {
    const key = event.key === ' ' ? 'space' : String(event.key || '').toLowerCase();
    return key === stroke.key
        && Boolean(event.ctrlKey || event.metaKey) === stroke.ctrl
        && Boolean(event.shiftKey) === stroke.shift
        && Boolean(event.altKey) === stroke.alt;
}

/** Text as a search compares it: lower case, without accents ("zdjecie" finds "Zdjęcie"). */
export function fold(text) {
    return String(text || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/ł/g, 'l')
        .replace(/ø/g, 'o')
        .replace(/đ/g, 'd')
        .replace(/ß/g, 'ss')
        .replace(/æ/g, 'ae')
        .replace(/\s+/g, ' ')
        .trim();
}

/** A list of this many elements or fewer is shown as it is, without shortcuts on top. */
export const SHORT_LIST = 10;

const words = text => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * The elements a search finds, best first: a label that starts with the words typed, a
 * label with words that start with them, a label that holds them, and last the name of
 * the node type: its final part only ("Image" of "Acme.Site:Content.Image"), because the
 * parts before it are the same for every element. Elements that match equally keep
 * their order.
 *
 * @param {Array<{name: string, label: string}>} types
 * @param {string} query
 */
export function filterTypes(types, query) {
    const needle = fold(query);
    if (needle === '') {
        return types.slice();
    }
    const needles = words(needle);
    const found = [];

    types.forEach((type, index) => {
        const label = fold(type.label);
        const labelWords = words(label);
        let rank = -1;
        if (label.startsWith(needle)) {
            rank = 0;
        } else if (needles.length > 0 && needles.every(part => labelWords.some(word => word.startsWith(part)))) {
            rank = 1;
        } else if (label.includes(needle)) {
            rank = 2;
        } else if (fold(String(type.name || '').split(/[:.]/).pop()).includes(needle)) {
            rank = 3;
        }
        if (rank !== -1) {
            found.push({type, rank, index});
        }
    });

    return found.sort((a, b) => a.rank - b.rank || a.index - b.index).map(entry => entry.type);
}

/**
 * What the menu lists.
 *
 * Without a search: the favourites, the elements used lately, then every group of the
 * project in full, so each element is always found in its own place too. Where only a
 * few elements may be added, the groups alone are the whole list: shortcuts into a list
 * that fits on screen would only repeat it. With a search: one list of what was found.
 *
 * @param {object} options
 * @param {Array<{label: string, types: Array<{name: string, label: string, icon?: string}>}>} options.groups
 * @param {string[]} [options.favourites] names of node types, in the order to list them
 * @param {string[]} [options.recent] names of node types, the latest first
 * @param {string} [options.query]
 * @param {{favourites: string, recent: string}} options.labels
 * @returns {Array<{label: string|null, items: Array<{name: string, label: string, icon?: string}>}>}
 */
export function sectionsFor({groups, favourites = [], recent = [], query = '', labels}) {
    const byName = new Map();
    groups.forEach(group => group.types.forEach(type => {
        if (!byName.has(type.name)) {
            byName.set(type.name, type);
        }
    }));
    const pick = names => Array.from(new Set(names)).map(name => byName.get(name)).filter(Boolean);

    const favouriteTypes = pick(favourites);
    const recentTypes = pick(recent).filter(type => !favouriteTypes.includes(type));

    if (fold(query) !== '') {
        const first = favouriteTypes.concat(recentTypes);
        const ordered = first.concat(Array.from(byName.values()).filter(type => !first.includes(type)));
        const items = filterTypes(ordered, query);
        return items.length > 0 ? [{label: null, items}] : [];
    }

    const sections = [];
    if (byName.size > SHORT_LIST) {
        if (favouriteTypes.length > 0) {
            sections.push({label: labels.favourites, items: favouriteTypes});
        }
        if (recentTypes.length > 0) {
            sections.push({label: labels.recent, items: recentTypes});
        }
    }
    groups.forEach(group => {
        if (group.types.length > 0) {
            sections.push({label: group.label, items: group.types.slice()});
        }
    });
    return sections;
}

/** The list of elements used lately after one more was used. */
export function rememberRecent(recent, name, limit) {
    if (!(limit > 0)) {
        return [];
    }
    return [name].concat((recent || []).filter(other => other !== name)).slice(0, limit);
}

/**
 * Where the menu goes: below the cursor, above it if only there is room for it, never
 * over the line being typed and always inside the window.
 *
 * @param {{left: number, top: number, bottom: number}} anchor the cursor, in the window
 * @param {{width: number, height: number}} menu the size the menu would like to have
 * @param {{width: number, height: number}} viewport
 * @param {'below'|'above'|null} [side] the side chosen when the menu opened, kept while
 *        a search makes it shorter and longer
 * @returns {{left: number, top: number, side: 'below'|'above', maxHeight: number}}
 */
export function placeMenu(anchor, menu, viewport, side = null) {
    const margin = 8;
    const gap = 6;
    const least = 120;
    // Enough for the search field and half a dozen elements: with that much room the menu
    // stays below, where it does not cover what was just typed.
    const comfortable = 240;
    const roomBelow = viewport.height - margin - (anchor.bottom + gap);
    const roomAbove = anchor.top - gap - margin;

    let chosen = side;
    if (!chosen) {
        chosen = menu.height <= roomBelow || roomBelow >= comfortable || roomBelow >= roomAbove ? 'below' : 'above';
    }
    const maxHeight = Math.max(least, chosen === 'below' ? roomBelow : roomAbove);
    const height = Math.min(menu.height, maxHeight);
    const wanted = chosen === 'below' ? anchor.bottom + gap : anchor.top - gap - height;

    return {
        left: Math.max(margin, Math.min(anchor.left, viewport.width - menu.width - margin)),
        top: Math.max(margin, Math.min(wanted, viewport.height - margin - height)),
        side: chosen,
        maxHeight
    };
}
