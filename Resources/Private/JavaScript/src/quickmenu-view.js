/**
 * The quick menu on screen: a search field and the list of elements, next to the cursor.
 *
 * It lives in the page being edited, inside a shadow root, so the styles of the website
 * do not reach it and its own do not leak out. The keyboard stays in its search field
 * while it is open.
 */

import {placeMenu} from './quickmenu-core.js';

const STYLE = `
:host { all: initial; }
.menu {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: 320px;
    max-width: calc(100vw - 16px);
    max-height: 372px;
    background: #222;
    color: #fff;
    border: 1px solid #3f3f3f;
    box-shadow: 0 8px 24px rgba(0, 0, 0, .45);
    font: 14px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    text-align: left;
}
.search {
    all: unset;
    box-sizing: border-box;
    flex: none;
    width: 100%;
    padding: 10px 12px;
    background: #141414;
    color: #fff;
    border-bottom: 1px solid #3f3f3f;
    font: inherit;
}
.search::placeholder { color: #999; opacity: 1; }
.search:focus { box-shadow: inset 0 -2px 0 #00adee; }
.list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px 0;
}
.group {
    padding: 8px 12px 4px;
    font-size: 11px;
    letter-spacing: .06em;
    text-transform: uppercase;
    color: #adadad;
}
.item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 12px;
    cursor: pointer;
}
.item[aria-selected="true"] {
    background: #3f3f3f;
    box-shadow: inset 3px 0 0 #00adee;
}
.icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    color: #adadad;
}
.icon svg { width: 16px; height: 16px; }
.item[aria-selected="true"] .icon { color: #00adee; }
.label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.empty { padding: 12px; color: #adadad; }
.hint {
    flex: none;
    padding: 6px 12px;
    border-top: 1px solid #3f3f3f;
    font-size: 11px;
    color: #999;
}
`;

const LIST_ID = 'calmfox-quick-menu-list';

/**
 * @param {object} options
 * @param {Document} options.document the document of the page being edited
 * @param {{left: number, top: number, bottom: number}} options.anchor the cursor, in the window
 * @param {(query: string) => Array<{label: string|null, items: Array<{name: string, label: string, icon?: string}>}>} options.sections
 * @param {{title: string, search: string, empty: string, hint: string}} options.labels
 * @param {(icon: string) => Element|null} [options.icon] the picture of an element, if there is one
 * @param {boolean} [options.slash] opened by typing "/": a second "/" closes it and types the first
 * @param {(type: {name: string}) => void} options.onPick
 * @param {(reason: 'escape'|'slash'|'blur'|'outside'|'away') => void} options.onClose
 * @returns {{close: (reason?: string) => void, element: Element}}
 */
export function openQuickMenu(options) {
    const {document: doc, anchor, sections, labels, icon, slash = false, onPick, onClose} = options;
    const win = doc.defaultView;
    const create = (tag, className) => {
        const element = doc.createElement(tag);
        if (className) {
            element.className = className;
        }
        return element;
    };

    const host = create('div');
    // The Neos UI leaves clicks inside its own inline elements alone; this is one of them.
    host.setAttribute('data-__neos__inline-ui', 'TRUE');
    host.setAttribute('data-calmfox-easy-editor', 'quick-menu');
    host.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483000;';
    const root = host.attachShadow ? host.attachShadow({mode: 'open'}) : host;

    const style = create('style');
    style.textContent = STYLE;

    const menu = create('div', 'menu');
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', labels.title);

    const input = create('input', 'search');
    input.type = 'text';
    input.placeholder = labels.search;
    input.setAttribute('aria-label', labels.search);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', LIST_ID);
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('spellcheck', 'false');

    const list = create('div', 'list');
    list.id = LIST_ID;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', labels.title);

    const hint = create('div', 'hint');
    hint.textContent = labels.hint;

    menu.append(input, list, hint);
    root.append(style, menu);

    let rows = [];
    let active = -1;
    let side = null;
    let open = true;

    const activate = (index, reveal) => {
        if (rows[active]) {
            rows[active].element.setAttribute('aria-selected', 'false');
        }
        active = rows.length === 0 ? -1 : (index + rows.length) % rows.length;
        const row = rows[active];
        if (!row) {
            input.removeAttribute('aria-activedescendant');
            return;
        }
        row.element.setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', row.element.id);
        if (reveal) {
            if (active === 0) {
                list.scrollTop = 0; // with the heading of its group
            } else if (row.element.scrollIntoView) {
                row.element.scrollIntoView({block: 'nearest'});
            }
        }
    };

    const place = () => {
        menu.style.maxHeight = '';
        const placed = placeMenu(
            anchor,
            {width: menu.offsetWidth || 320, height: menu.offsetHeight || 0},
            {width: win.innerWidth, height: win.innerHeight},
            side
        );
        side = placed.side;
        menu.style.maxHeight = Math.min(372, placed.maxHeight) + 'px';
        host.style.left = placed.left + 'px';
        host.style.top = placed.top + 'px';
    };

    const close = (reason = 'away') => {
        if (!open) {
            return;
        }
        open = false;
        doc.removeEventListener('mousedown', onMouseDownOutside, true);
        win.removeEventListener('scroll', onAway);
        win.removeEventListener('resize', onAway);
        host.remove();
        if (reason !== 'pick') {
            onClose(reason);
        }
    };

    const pick = index => {
        const row = rows[index];
        if (!row) {
            return;
        }
        close('pick');
        onPick(row.type);
    };

    const render = () => {
        list.textContent = '';
        rows = [];
        active = -1;

        sections(input.value).forEach(section => {
            if (section.label) {
                const heading = create('div', 'group');
                heading.setAttribute('role', 'presentation');
                heading.textContent = section.label;
                list.appendChild(heading);
            }
            section.items.forEach(type => {
                const index = rows.length;
                const row = create('div', 'item');
                row.id = 'calmfox-quick-menu-item-' + index;
                row.setAttribute('role', 'option');
                row.setAttribute('aria-selected', 'false');

                const picture = create('span', 'icon');
                picture.setAttribute('aria-hidden', 'true');
                const drawing = icon && type.icon ? icon(type.icon) : null;
                if (drawing) {
                    picture.appendChild(doc.importNode(drawing, true));
                }
                const label = create('span', 'label');
                label.textContent = type.label;
                row.append(picture, label);

                // Not mouseenter: a list that changes under a resting mouse must not move the choice.
                row.addEventListener('mousemove', () => {
                    if (active !== index) {
                        activate(index, false);
                    }
                });
                row.addEventListener('click', () => pick(index));
                list.appendChild(row);
                rows.push({element: row, type});
            });
        });

        if (rows.length === 0) {
            const empty = create('div', 'empty');
            empty.textContent = labels.empty;
            list.appendChild(empty);
        }
        activate(0, true);
        place();
    };

    function onMouseDownOutside(event) {
        if (event.target !== host && !host.contains(event.target)) {
            close('outside');
        }
    }

    function onAway() {
        close('away');
    }

    input.addEventListener('input', render);
    input.addEventListener('keydown', event => {
        if (event.isComposing) {
            return;
        }
        switch (event.key) {
            case 'ArrowDown':
                activate(active + 1, true);
                break;
            case 'ArrowUp':
                activate(active - 1, true);
                break;
            case 'Enter':
                pick(active);
                break;
            case 'Escape':
            case 'Tab':
                close('escape');
                break;
            case '/':
                if (!slash || input.value !== '') {
                    return;
                }
                close('slash');
                break;
            default:
                return;
        }
        event.preventDefault();
    });
    input.addEventListener('blur', () => {
        win.setTimeout(() => {
            const focused = root.activeElement !== undefined ? root.activeElement : doc.activeElement;
            if (open && focused !== input) {
                close('blur');
            }
        }, 0);
    });

    // A click in the menu must not take the keyboard away from the search field.
    menu.addEventListener('mousedown', event => {
        if (event.target !== input) {
            event.preventDefault();
        }
    });
    // Keys typed here are for the menu alone: neither the editor nor the hotkeys of the
    // Neos UI, which listen on the document, get to see them.
    ['keydown', 'keypress', 'keyup'].forEach(type => host.addEventListener(type, event => event.stopPropagation()));

    doc.addEventListener('mousedown', onMouseDownOutside, true);
    win.addEventListener('scroll', onAway, {passive: true});
    win.addEventListener('resize', onAway);

    doc.body.appendChild(host);
    render();
    input.focus({preventScroll: true});

    return {close, element: host};
}
