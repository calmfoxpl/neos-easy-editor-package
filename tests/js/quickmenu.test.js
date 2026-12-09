import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

import {
    SHORT_LIST,
    filterTypes,
    fold,
    matchesKeystroke,
    parseKeystroke,
    parseKeystrokes,
    placeMenu,
    rememberRecent,
    sectionsFor
} from '../../Resources/Private/JavaScript/src/quickmenu-core.js';
import {openQuickMenu} from '../../Resources/Private/JavaScript/src/quickmenu-view.js';
import {cutIndex, trimEmptyEdges} from '../../Resources/Private/JavaScript/src/editor-parts.js';

const type = (name, label, icon = 'square') => ({name: 'Acme.Site:Content.' + name, label, icon});
const TEXT = type('Text', 'Tekst');
const IMAGE = type('Image', 'Zdjęcie');
const PHOTOS = type('Photos', 'Zdjęcia (siatka z powiększeniem)');
const VIDEO = type('Video', 'Wideo (YouTube)');
const TABLE = type('Table', 'Tabela');
const SPLIT = type('Split', 'Zdjęcie + tekst');
const LEAGUE = type('Standings', 'Tabela ligowa');
const ALL = [TEXT, IMAGE, PHOTOS, VIDEO, TABLE, SPLIT, LEAGUE];
const labels = {favourites: 'Często używane', recent: 'Ostatnio używane'};
const names = sections => sections.map(section => [section.label, section.items.map(item => item.label)]);

// More elements than a short list, so favourites and recent ones are listed on top.
const many = () => {
    const filler = Array.from({length: SHORT_LIST}, (_, index) => type('Filler' + index, 'Element ' + index));
    return [{label: 'Treść', types: [TEXT, IMAGE, PHOTOS, VIDEO, TABLE]}, {label: 'Sekcje', types: [SPLIT, LEAGUE].concat(filler)}];
};

test('keystrokes: Ctrl stands for Cmd too, and a keystroke needs a modifier', () => {
    assert.deepEqual(parseKeystroke('Ctrl+Enter'), {key: 'enter', ctrl: true, shift: false, alt: false});
    assert.deepEqual(parseKeystroke(' cmd + Return '), {key: 'enter', ctrl: true, shift: false, alt: false});
    assert.deepEqual(parseKeystroke('Shift+Enter'), {key: 'enter', ctrl: false, shift: true, alt: false});
    assert.deepEqual(parseKeystroke('Alt+Shift+N'), {key: 'n', ctrl: false, shift: true, alt: true});

    assert.equal(parseKeystroke('Enter'), null, 'a bare key would take the key away from typing');
    assert.equal(parseKeystroke('Shift+A'), null, 'Shift with a letter is that letter in upper case');
    assert.equal(parseKeystroke('Ctrl+Shift'), null);
    assert.equal(parseKeystroke('Hyper+Enter'), null);
    assert.equal(parseKeystroke(''), null);
    assert.equal(parseKeystroke(null), null);

    assert.equal(parseKeystrokes(['Ctrl+Enter', 'nonsense', 'Shift+Enter']).length, 2);
    assert.equal(parseKeystrokes('Ctrl+Enter').length, 1);
    assert.deepEqual(parseKeystrokes(null), []);
});

test('keystrokes: only the exact combination matches', () => {
    const stroke = parseKeystroke('Ctrl+Enter');
    assert.equal(matchesKeystroke(stroke, {key: 'Enter', ctrlKey: true}), true);
    assert.equal(matchesKeystroke(stroke, {key: 'Enter', metaKey: true}), true, 'Cmd on a Mac');
    assert.equal(matchesKeystroke(stroke, {key: 'Enter'}), false);
    assert.equal(matchesKeystroke(stroke, {key: 'Enter', ctrlKey: true, shiftKey: true}), false);
    assert.equal(matchesKeystroke(stroke, {key: 'a', ctrlKey: true}), false);
    assert.equal(matchesKeystroke(parseKeystroke('Shift+Enter'), {key: 'Enter', shiftKey: true}), true);
    assert.equal(matchesKeystroke(parseKeystroke('Ctrl+Space'), {key: ' ', ctrlKey: true}), true);
    assert.equal(matchesKeystroke(parseKeystroke('Alt+N'), {key: 'N', altKey: true}), true);
});

test('search: accents and case do not matter', () => {
    assert.equal(fold('  Zdjęcie  Główne '), 'zdjecie glowne');
    assert.equal(fold('ŻÓŁĆ Straße'), 'zolc strasse');
    assert.deepEqual(filterTypes(ALL, 'zdjecia').map(item => item.label), ['Zdjęcia (siatka z powiększeniem)']);
    assert.deepEqual(filterTypes(ALL, 'ZDJĘ').map(item => item.label), ['Zdjęcie', 'Zdjęcia (siatka z powiększeniem)', 'Zdjęcie + tekst']);
});

test('search: a label that starts with the words comes before one that only holds them', () => {
    assert.deepEqual(filterTypes(ALL, 'te').map(item => item.label), ['Tekst', 'Zdjęcie + tekst']);
    assert.deepEqual(filterTypes(ALL, 'tab').map(item => item.label), ['Tabela', 'Tabela ligowa']);
    assert.deepEqual(filterTypes(ALL, 'lig').map(item => item.label), ['Tabela ligowa']);
    assert.deepEqual(filterTypes(ALL, 'zdj tek').map(item => item.label), ['Zdjęcie + tekst'], 'every word typed starts a word of the label');
    assert.deepEqual(filterTypes(ALL, 'ube').map(item => item.label), ['Wideo (YouTube)'], 'a part of a word is found too');
    assert.deepEqual(filterTypes(ALL, 'standings').map(item => item.label), ['Tabela ligowa'], 'the name of the node type is a last resort');
    assert.deepEqual(filterTypes(ALL, 'content'), [], 'what every node type name shares finds nothing');
    assert.deepEqual(filterTypes(ALL, 'xyz'), []);
    assert.deepEqual(filterTypes(ALL, '   '), ALL);
});

test('list: favourites, then recent ones, then every group in full', () => {
    const sections = sectionsFor({
        groups: many(),
        favourites: [IMAGE.name, VIDEO.name, 'Acme.Site:Content.NotAllowedHere'],
        recent: [LEAGUE.name, IMAGE.name],
        labels
    });

    assert.deepEqual(names(sections).slice(0, 3), [
        ['Często używane', ['Zdjęcie', 'Wideo (YouTube)']],
        ['Ostatnio używane', ['Tabela ligowa']],
        ['Treść', ['Tekst', 'Zdjęcie', 'Zdjęcia (siatka z powiększeniem)', 'Wideo (YouTube)', 'Tabela']]
    ]);
    assert.equal(sections[3].label, 'Sekcje');
    assert.equal(sections[3].items.length, 2 + SHORT_LIST);
});

test('list: a short list is shown as it is', () => {
    const sections = sectionsFor({
        groups: [{label: 'Treść', types: [TEXT, IMAGE, VIDEO]}, {label: 'Puste', types: []}],
        favourites: [IMAGE.name],
        recent: [VIDEO.name],
        labels
    });

    assert.deepEqual(names(sections), [['Treść', ['Tekst', 'Zdjęcie', 'Wideo (YouTube)']]]);
});

test('list: a search gives one list, favourites first among equals', () => {
    const groups = many();
    const found = sectionsFor({groups, favourites: [LEAGUE.name], recent: [], query: 'tab', labels});
    assert.deepEqual(names(found), [[null, ['Tabela ligowa', 'Tabela']]]);

    assert.deepEqual(sectionsFor({groups, query: 'nothing like this', labels}), []);
});

test('recent: the latest first, each once, no more than the limit', () => {
    assert.deepEqual(rememberRecent(['a', 'b', 'c'], 'b', 3), ['b', 'a', 'c']);
    assert.deepEqual(rememberRecent(['a', 'b', 'c'], 'd', 3), ['d', 'a', 'b']);
    assert.deepEqual(rememberRecent(null, 'a', 4), ['a']);
    assert.deepEqual(rememberRecent(['a'], 'b', 0), []);
});

test('place: below the cursor, above only when there is no comfortable room below', () => {
    const viewport = {width: 1000, height: 800};
    const menu = {width: 320, height: 372};

    const below = placeMenu({left: 100, top: 200, bottom: 220}, menu, viewport);
    assert.deepEqual(below, {left: 100, top: 226, side: 'below', maxHeight: 566});

    // 300px left below: the menu stays there, shorter, and does not cover the line typed.
    const tight = placeMenu({left: 100, top: 470, bottom: 490}, menu, viewport);
    assert.equal(tight.side, 'below');
    assert.equal(tight.top, 496);
    assert.equal(tight.maxHeight, 296);

    const above = placeMenu({left: 100, top: 700, bottom: 720}, menu, viewport);
    assert.equal(above.side, 'above');
    assert.equal(above.top, 700 - 6 - 372);

    // A search made the list shorter: it stays on its side, next to the cursor.
    const shorter = placeMenu({left: 100, top: 700, bottom: 720}, {width: 320, height: 90}, viewport, 'above');
    assert.equal(shorter.top, 700 - 6 - 90);

    assert.equal(placeMenu({left: 900, top: 200, bottom: 220}, menu, viewport).left, 1000 - 320 - 8);
    assert.equal(placeMenu({left: -20, top: 200, bottom: 220}, menu, viewport).left, 8);
});

test('cut: the block boundary a cursor cuts at', () => {
    assert.equal(cutIndex([2, 0]), 2, 'at the very start of a block: above it');
    assert.equal(cutIndex([2, 17]), 3, 'anywhere else: below it');
    assert.equal(cutIndex([0, 0]), 0);
    assert.equal(cutIndex([3]), 3, 'between two blocks');
    assert.equal(cutIndex([1, 0, 0]), 1, 'at the start of a block inside a block');
    assert.equal(cutIndex([1, 0, 4]), 2);
});

test('cut: empty blocks at the edges of a half are dropped', () => {
    const doc = new JSDOM('').window.document;
    assert.equal(trimEmptyEdges('<p>&nbsp;</p><p>One</p><p><br></p>', doc), '<p>One</p>');
    assert.equal(trimEmptyEdges('<ul><li></li><li>One</li></ul><p></p>', doc), '<ul><li>One</li></ul>');
    assert.equal(trimEmptyEdges('<p></p>', doc), '');
    assert.equal(trimEmptyEdges('<p>One</p><p></p><p>Two</p>', doc), '<p>One</p><p></p><p>Two</p>', 'only the edges');
});

// --- the menu on screen ---------------------------------------------------------------

function mount(overrides = {}) {
    const dom = new JSDOM('<!doctype html><body><p id="text" contenteditable="true">Text</p></body>', {pretendToBeVisual: true});
    const doc = dom.window.document;
    const events = [];
    const groups = [{label: 'Treść', types: [TEXT, IMAGE, PHOTOS, VIDEO, TABLE]}];
    const menu = openQuickMenu({
        document: doc,
        anchor: {left: 40, top: 100, bottom: 120},
        sections: query => sectionsFor({groups, query, labels}),
        labels: {title: 'Dodaj element', search: 'Szukaj elementu…', empty: 'Żaden element nie pasuje.', hint: 'Enter dodaj'},
        icon: () => null,
        onPick: picked => events.push(['pick', picked.name]),
        onClose: reason => events.push(['close', reason]),
        ...overrides
    });
    const root = menu.element.shadowRoot;
    const input = root.querySelector('input');
    const key = (name, target = input) => {
        const event = new dom.window.KeyboardEvent('keydown', {key: name, bubbles: true, composed: true, cancelable: true});
        target.dispatchEvent(event);
        return event;
    };
    const search = text => {
        input.value = text;
        input.dispatchEvent(new dom.window.Event('input', {bubbles: true}));
    };
    const rows = () => Array.from(root.querySelectorAll('.item'));
    const selected = () => rows().filter(row => row.getAttribute('aria-selected') === 'true').map(row => row.textContent);

    return {dom, doc, menu, root, input, key, search, rows, selected, events};
}

test('menu: opens with the keyboard in its search field and the first element chosen', () => {
    const {doc, menu, root, input, rows, selected} = mount();

    assert.equal(doc.body.lastElementChild, menu.element);
    assert.equal(menu.element.getAttribute('data-__neos__inline-ui'), 'TRUE', 'the Neos UI leaves clicks in it alone');
    assert.equal(root.activeElement, input);
    assert.equal(input.getAttribute('placeholder'), 'Szukaj elementu…');
    assert.deepEqual(rows().map(row => row.textContent), ['Tekst', 'Zdjęcie', 'Zdjęcia (siatka z powiększeniem)', 'Wideo (YouTube)', 'Tabela']);
    assert.equal(root.querySelector('.group').textContent, 'Treść');
    assert.deepEqual(selected(), ['Tekst']);
    assert.equal(input.getAttribute('aria-activedescendant'), rows()[0].id);
});

test('menu: arrows move the choice and wrap around, Enter adds it', () => {
    const {menu, key, selected, events, doc} = mount();

    key('ArrowDown');
    key('ArrowDown');
    assert.deepEqual(selected(), ['Zdjęcia (siatka z powiększeniem)']);
    key('ArrowUp');
    key('ArrowUp');
    key('ArrowUp');
    assert.deepEqual(selected(), ['Tabela'], 'up from the first is the last');
    key('ArrowDown');
    assert.deepEqual(selected(), ['Tekst']);

    key('ArrowDown');
    assert.equal(key('Enter').defaultPrevented, true);
    assert.deepEqual(events, [['pick', IMAGE.name]], 'picking is not a close');
    assert.equal(doc.body.contains(menu.element), false);
});

test('menu: typing searches, and Enter adds the best match', () => {
    const {search, rows, selected, key, events, root} = mount();

    search('zdj');
    assert.deepEqual(rows().map(row => row.textContent), ['Zdjęcie', 'Zdjęcia (siatka z powiększeniem)']);
    assert.equal(root.querySelector('.group'), null);
    assert.deepEqual(selected(), ['Zdjęcie']);

    search('wid');
    key('Enter');
    assert.deepEqual(events, [['pick', VIDEO.name]]);
});

test('menu: nothing found says so, and Enter then does nothing', () => {
    const {search, rows, root, key, events, doc, menu} = mount();

    search('qqq');
    assert.equal(rows().length, 0);
    assert.equal(root.querySelector('.empty').textContent, 'Żaden element nie pasuje.');
    key('Enter');
    assert.deepEqual(events, []);
    assert.equal(doc.body.contains(menu.element), true);
});

test('menu: Esc closes it; a click on an element adds it', () => {
    const first = mount();
    first.key('Escape');
    assert.deepEqual(first.events, [['close', 'escape']]);
    assert.equal(first.doc.body.contains(first.menu.element), false);

    const second = mount();
    second.rows()[4].dispatchEvent(new second.dom.window.MouseEvent('click', {bubbles: true}));
    assert.deepEqual(second.events, [['pick', TABLE.name]]);
});

test('menu: a click elsewhere on the page closes it, a click inside does not', () => {
    const {dom, doc, menu, rows, events} = mount();

    rows()[1].dispatchEvent(new dom.window.MouseEvent('mousedown', {bubbles: true, composed: true, cancelable: true}));
    assert.deepEqual(events, []);

    doc.getElementById('text').dispatchEvent(new dom.window.MouseEvent('mousedown', {bubbles: true}));
    assert.deepEqual(events, [['close', 'outside']]);
    assert.equal(doc.body.contains(menu.element), false);

    menu.close('away');
    assert.equal(events.length, 1, 'closing twice reports once');
});

test('menu: opened by "/", a second "/" closes it to be typed; otherwise "/" is searched for', () => {
    const slash = mount({slash: true});
    assert.equal(slash.key('/').defaultPrevented, true);
    assert.deepEqual(slash.events, [['close', 'slash']]);

    const typed = mount({slash: true});
    typed.search('a');
    assert.equal(typed.key('/').defaultPrevented, false, 'after something was typed, "/" is part of the search');
    assert.deepEqual(typed.events, []);

    const keystroke = mount();
    assert.equal(keystroke.key('/').defaultPrevented, false);
    assert.deepEqual(keystroke.events, []);
});

test('menu: its keys stay inside, away from the editor and the hotkeys of the Neos UI', () => {
    const {dom, doc, input, key} = mount();
    const seen = [];
    doc.addEventListener('keydown', event => seen.push(event.key));

    key('ArrowDown');
    key('x');
    input.dispatchEvent(new dom.window.KeyboardEvent('keyup', {key: 'Escape', bubbles: true, composed: true}));
    assert.deepEqual(seen, []);
});

test('menu: labels of elements are text, never markup', () => {
    const evil = type('Evil', '<img src=x onerror=alert(1)>');
    const {root, rows} = mount({sections: () => [{label: '<b>Group</b>', items: [evil]}]});

    assert.equal(root.querySelector('img'), null);
    assert.equal(root.querySelector('.group b'), null);
    assert.equal(rows()[0].textContent, '<img src=x onerror=alert(1)>');
});

test('menu: the picture of an element is copied into the page being edited', () => {
    const outside = new JSDOM('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M0 0h16v16H0z"/></svg>').window.document;
    const drawn = [];
    const {root, doc} = mount({
        icon: name => {
            drawn.push(name);
            return outside.querySelector('svg');
        }
    });

    const pictures = root.querySelectorAll('.icon svg');
    assert.equal(pictures.length, 5);
    assert.equal(pictures[0].ownerDocument, doc);
    assert.equal(outside.querySelectorAll('svg').length, 1, 'the original stays where it was');
    assert.deepEqual(drawn, ['square', 'square', 'square', 'square', 'square']);
});
