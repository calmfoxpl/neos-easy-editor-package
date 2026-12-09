/**
 * Cutting the text of an editor in two, as pasting a document and the quick menu both do.
 *
 * A cursor never cuts a paragraph in two: the cut goes below the block the cursor is in,
 * or above it if the cursor stands at its very start. Only a selection, which a paste
 * replaces, is cut exactly where it begins and ends.
 */

/**
 * The text before and after the place a paste goes to, each as HTML of whole blocks.
 *
 * @returns {{before: string, after: string}}
 */
export function aroundSelection(editor) {
    const model = editor.model;
    const root = model.document.getRoot();
    const selection = model.document.selection;

    if (root.childCount === 0) {
        return {before: '', after: ''};
    }
    try {
        if (selection.isCollapsed) {
            return aroundBlockOf(editor, selection.getFirstPosition());
        }
        // Positions inside the first and last block: this CKEditor cannot cut from a
        // position in the root to one inside a block.
        const first = model.createPositionAt(root.getChild(0), 0);
        const last = model.createPositionAt(root.getChild(root.childCount - 1), 'end');
        return {
            before: partHtml(editor, first, selection.getFirstPosition()),
            after: partHtml(editor, selection.getLastPosition(), last)
        };
    } catch (error) {
        // A selection this version of CKEditor cannot cut at: the paste goes after the text.
        return {before: editor.getData(), after: ''};
    }
}

/**
 * The text before and after the block the cursor is in. A selection counts as a cursor
 * at its end: nothing is replaced.
 *
 * @returns {{before: string, after: string}}
 */
export function aroundCursor(editor) {
    const model = editor.model;
    if (model.document.getRoot().childCount === 0) {
        return {before: '', after: ''};
    }
    try {
        return aroundBlockOf(editor, model.document.selection.getLastPosition());
    } catch (error) {
        return {before: editor.getData(), after: ''};
    }
}

/**
 * Which block boundary a position cuts at: the index of the first block of the second half.
 *
 * @param {number[]} path the position's path from the root of the text
 */
export function cutIndex(path) {
    const atStart = path.length === 1 || path.slice(1).every(offset => offset === 0);
    return atStart ? path[0] : path[0] + 1;
}

function aroundBlockOf(editor, position) {
    const model = editor.model;
    const root = model.document.getRoot();
    const cut = model.createPositionAt(root, cutIndex(position.path));
    return {
        before: partHtml(editor, model.createPositionAt(root, 0), cut),
        after: partHtml(editor, cut, model.createPositionAt(root, 'end'))
    };
}

function partHtml(editor, start, end) {
    const model = editor.model;
    if (start.isEqual(end)) {
        return '';
    }
    const block = start.parent === end.parent && start.parent !== model.document.getRoot() ? start.parent : null;
    const fragment = model.change(writer => {
        const content = model.getSelectedContent(model.createSelection(model.createRange(start, end)));
        if (!block) {
            return content;
        }
        // A range within one block comes back as bare text; give it its block again.
        const wrapped = writer.createDocumentFragment();
        const wrapper = writer.createElement(block.name, Object.fromEntries(block.getAttributes()));
        writer.append(wrapper, wrapped);
        Array.from(content.getChildren()).forEach(child => writer.append(child, wrapper));
        return wrapped;
    });
    return trimEmptyEdges(editor.data.stringify(fragment), editor.ui.getEditableElement().ownerDocument);
}

/** Cutting a text at the cursor leaves empty blocks at the cut; they are dropped. */
export function trimEmptyEdges(html, doc) {
    const holder = doc.createElement('div');
    holder.innerHTML = html;
    const isEmpty = element => (element.textContent || '').replace(/[\s ​﻿]/g, '') === ''
        && !element.querySelector('img, table, iframe, hr');

    ['firstElementChild', 'lastElementChild'].forEach(edge => {
        for (;;) {
            const block = holder[edge];
            if (!block) {
                return;
            }
            if (isEmpty(block)) {
                block.remove();
                continue;
            }
            const item = (block.localName === 'ul' || block.localName === 'ol') ? block[edge] : null;
            if (item && isEmpty(item)) {
                item.remove();
                continue;
            }
            return;
        }
    });
    return holder.innerHTML;
}
