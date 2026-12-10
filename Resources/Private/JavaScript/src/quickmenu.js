/**
 * The quick menu: add the next element without leaving the keyboard.
 *
 * A keystroke (Ctrl+Enter unless the settings say otherwise), or "/" on an empty line of
 * the text element, opens a list of the elements that may follow the one being edited.
 * Typing searches it, Enter adds the element. In the text element it lands where the
 * cursor is: the text below the cursor moves to a text element of its own behind the new
 * one (see Classes/Domain/Model/Changes/SplitText). Creating the element itself is left
 * to the Neos UI, so creation dialogs and everything else a project hooks into creating
 * an element keep working.
 */

import {aroundCursor} from './editor-parts.js';
import {matchesKeystroke, parseKeystrokes, rememberRecent, sectionsFor} from './quickmenu-core.js';
import {openQuickMenu} from './quickmenu-view.js';

export const SPLIT_TYPE = 'Calmfox.EasyEditor:SplitText';
const RECENT_KEY = 'Calmfox.EasyEditor.quickMenu.recent';
const DEFAULT_KEYSTROKE = 'Ctrl+Enter';

/**
 * @param {object} host
 * @param {Function} host.Plugin CKEditor's Plugin class, as exported by the Neos UI
 * @param {object} host.store the Neos UI's Redux store
 * @param {object} host.globalRegistry
 * @param {object} host.configuration the package's frontend configuration ({blocks: …, quickMenu: …})
 * @param {object} host.actions
 * @param {object} host.selectors
 * @param {(icon: string) => Element|null} [host.icon] the picture of a node type
 * @param {Storage} [host.storage] where the elements used lately are remembered
 */
export function createEasyQuickMenu(host) {
    const {Plugin, store, globalRegistry, configuration, actions, selectors, icon, storage} = host;
    const blocks = (configuration && configuration.blocks) || {};
    const settings = (configuration && configuration.quickMenu) || {};
    const enabled = settings.enabled !== false;
    const keystrokes = parseKeystrokes(settings.keystroke === undefined ? DEFAULT_KEYSTROKE : settings.keystroke);
    const slash = settings.slash !== false;
    const recentLimit = Number.isFinite(Number(settings.recent)) ? Number(settings.recent) : 4;

    const i18n = () => globalRegistry.get('i18n');
    const translate = (id, fallback) => i18n().translate('Calmfox.EasyEditor:Main:' + id, fallback);

    const recent = () => {
        try {
            const stored = JSON.parse((storage && storage.getItem(RECENT_KEY)) || '[]');
            return Array.isArray(stored) ? stored.filter(name => typeof name === 'string') : [];
        } catch (error) {
            return [];
        }
    };
    const remember = name => {
        try {
            if (storage) {
                storage.setItem(RECENT_KEY, JSON.stringify(rememberRecent(recent(), name, recentLimit)));
            }
        } catch (error) {
            // A browser that keeps nothing: the list of elements used lately stays empty.
        }
    };

    return class EasyQuickMenu extends Plugin {
        static get pluginName() {
            return 'CalmfoxEasyQuickMenu';
        }

        init() {
            const editor = this.editor;
            if (!enabled || (keystrokes.length === 0 && !slash)) {
                return;
            }
            this.listenTo(editor.editing.view.document, 'keydown', (event, data) => {
                const key = data.domEvent || {};
                if (this._menu || key.isComposing || editor.isReadOnly) {
                    return;
                }
                let how = null;
                if (keystrokes.some(stroke => matchesKeystroke(stroke, key))) {
                    how = 'keystroke';
                } else if (slash && key.key === '/' && !key.ctrlKey && !key.metaKey && !key.altKey && this._onEmptyLineOfText()) {
                    how = 'slash';
                }
                if (!how) {
                    return;
                }
                let groups = null;
                try {
                    groups = this._groups();
                } catch (error) {
                    console.error('Calmfox.EasyEditor: could not list the elements for the quick menu', error);
                }
                if (!groups) {
                    return; // nothing may be added here: the key keeps its usual meaning
                }
                data.preventDefault();
                data.stopPropagation();
                event.stop();
                this._open(how, groups);
            }, {priority: 'highest'});

            // A keyboard that reports no keys (a phone, a tablet, an input method) still
            // types the "/": taken back here, it opens the menu all the same.
            if (slash) {
                this.listenTo(editor.model.document, 'change:data', (event, batch) => {
                    if (this._menu || this._ownSlash || editor.isReadOnly || !batch || !typedByHand(batch)) {
                        return;
                    }
                    const typed = this._lonelySlash();
                    if (!typed) {
                        return;
                    }
                    let groups = null;
                    try {
                        groups = this._groups();
                    } catch (error) {
                        groups = null;
                    }
                    if (!groups) {
                        return;
                    }
                    editor.model.enqueueChange(batch, writer => writer.remove(typed));
                    this._open('slash', groups);
                });
            }
        }

        destroy() {
            if (this._menu) {
                this._menu.close('away');
            }
            super.destroy();
        }

        /** The elements that may follow the edited one, in the groups of the project; null if none. */
        _groups() {
            const neos = this.editor.neos;
            if (!neos || !neos.contextPath) {
                return null;
            }
            const nodeTypesRegistry = globalRegistry.get('@neos-project/neos-ui-contentrepository');
            const allowed = selectors.CR.Nodes.makeGetAllowedSiblingNodeTypesSelector(nodeTypesRegistry)(
                store.getState(),
                {reference: neos.contextPath, role: 'content'}
            );
            if (!allowed || allowed.length === 0) {
                return null;
            }
            const groups = nodeTypesRegistry.getGroupedNodeTypeList(allowed)
                .map(group => ({
                    label: i18n().translate(group.label),
                    types: group.nodeTypes.map(nodeType => ({
                        name: nodeType.name,
                        label: i18n().translate(nodeType.label || (nodeType.ui && nodeType.ui.label) || nodeType.name),
                        icon: nodeType.ui && nodeType.ui.icon
                    }))
                }))
                .filter(group => group.types.length > 0);
            this._allowed = allowed;
            return groups.length > 0 ? groups : null;
        }

        /** Is this the project's text element, where the text can be cut at the cursor? */
        _isTextElement() {
            const neos = this.editor.neos;
            const text = blocks.text;
            return Boolean(neos && neos.nodeType && text && neos.nodeType.name === text.nodeType && neos.propertyName === text.property);
        }

        _onEmptyLineOfText() {
            if (!this._isTextElement()) {
                return false;
            }
            const selection = this.editor.model.document.selection;
            const block = selection.getFirstPosition().parent;
            return selection.isCollapsed
                && block.is('element')
                && block.name === 'paragraph'
                && block.isEmpty
                && block.parent === this.editor.model.document.getRoot();
        }

        /** The "/" just typed as the only thing on a line of the text element, or null. */
        _lonelySlash() {
            if (!this._isTextElement()) {
                return null;
            }
            const document = this.editor.model.document;
            const selection = document.selection;
            const position = selection.getFirstPosition();
            const block = position.parent;
            if (!selection.isCollapsed
                || !block.is('element')
                || block.name !== 'paragraph'
                || block.parent !== document.getRoot()
                || block.childCount !== 1
                || position.offset !== 1
            ) {
                return null;
            }
            const text = block.getChild(0);
            if (!(text.is('$text') || text.is('text')) || text.data !== '/') {
                return null;
            }
            const changes = Array.from(document.differ.getChanges());
            const typedNow = changes.length === 1
                && changes[0].type === 'insert'
                && changes[0].name === '$text'
                && changes[0].length === 1;
            return typedNow ? text : null;
        }

        _favourites() {
            if (Array.isArray(settings.favourites) && settings.favourites.length > 0) {
                return settings.favourites;
            }
            // Nothing chosen by the project: what a pasted document is taken apart into.
            return ['heading', 'image', 'video', 'table'].map(kind => blocks[kind] && blocks[kind].nodeType).filter(Boolean);
        }

        _open(how, groups) {
            const editor = this.editor;
            const doc = editor.ui.getEditableElement().ownerDocument;
            const favourites = this._favourites();
            const used = recent();
            const labels = {
                favourites: translate('quickMenu.favourites', 'Frequently used'),
                recent: translate('quickMenu.recent', 'Recently used')
            };

            this._menu = openQuickMenu({
                document: doc,
                anchor: cursorBox(editor),
                slash: how === 'slash',
                icon,
                sections: query => sectionsFor({groups, favourites, recent: used, query, labels}),
                labels: {
                    title: translate('quickMenu.title', 'Add an element'),
                    search: translate('quickMenu.search', 'Search for an element…'),
                    empty: translate('quickMenu.empty', 'No element matches.'),
                    hint: translate('quickMenu.hint', '↑↓ choose · Enter add · Esc close')
                },
                onPick: type => {
                    this._menu = null;
                    remember(type.name);
                    try {
                        this._add(type.name);
                    } catch (error) {
                        console.error('Calmfox.EasyEditor: could not add the element', error);
                    }
                },
                onClose: reason => {
                    this._menu = null;
                    if (reason !== 'escape' && reason !== 'slash') {
                        return; // the editor was left for something else
                    }
                    editor.editing.view.focus();
                    if (reason === 'slash') {
                        // A second "/" means the first one was meant as text. It is written
                        // here, so it must not be taken for a "/" typed to open the menu.
                        this._ownSlash = true;
                        try {
                            editor.model.change(writer => editor.model.insertContent(
                                writer.createText('/', editor.model.document.selection.getAttributes())
                            ));
                        } finally {
                            this._ownSlash = false;
                        }
                    }
                }
            });
        }

        /** Adds an element of the given node type at the cursor. */
        _add(nodeTypeName) {
            const editor = this.editor;
            const {contextPath, propertyName} = editor.neos;
            const address = domAddresses(editor.ui.getEditableElement(), contextPath);
            let mode = 'after';
            let ownCreations = 0;

            if (this._isTextElement()) {
                const around = aroundCursor(editor);
                const doc = editor.ui.getEditableElement().ownerDocument;
                const keep = html => {
                    // Only an empty line the cursor stood on goes; the text itself stays as it is.
                    if (sameHtml(editor.getData(), html, doc)) {
                        return;
                    }
                    editor.setData(html);
                };

                if (around.after === '') {
                    keep(around.before);
                } else if (around.before === '') {
                    mode = 'before';
                    keep(around.after);
                } else if ((this._allowed || []).includes(blocks.text.nodeType)) {
                    // The server cuts the text and answers with both halves; the editor is not
                    // touched here, so nothing is lost should the server refuse.
                    editor.neos.persistChange({
                        type: SPLIT_TYPE,
                        subject: contextPath,
                        payload: {
                            propertyName,
                            text: around.before,
                            rest: around.after,
                            siblingDomAddress: address.sibling,
                            parentDomAddress: address.parent
                        }
                    });
                    ownCreations = 1;
                }
            }

            focusWhenCreated(editor.ui.getEditableElement().ownerDocument, nodeTypeName, ownCreations, store);
            store.dispatch(actions.CR.Nodes.commenceCreation(contextPath, address.fusionPath, mode, nodeTypeName));
        }
    };
}

/** Where the cursor is on screen; an empty line has no cursor box of its own in every browser. */
function cursorBox(editor) {
    const editable = editor.ui.getEditableElement();
    const selection = editable.ownerDocument.defaultView.getSelection();
    let box = null;

    if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0).cloneRange();
        range.collapse(false);
        const boxes = range.getClientRects();
        box = boxes.length > 0 ? boxes[boxes.length - 1] : range.getBoundingClientRect();
        if (box.width === 0 && box.height === 0 && box.top === 0 && box.left === 0) {
            let node = selection.focusNode;
            if (node && node.nodeType !== 1) {
                node = node.parentElement;
            }
            box = (node && editable.contains(node) ? node : editable).getBoundingClientRect();
        }
    }
    box = box || editable.getBoundingClientRect();
    return {left: box.left, top: box.top, bottom: box.bottom};
}

/** How the Neos UI names an element of the page and the collection it is rendered in. */
/**
 * Whether a change of the text comes from the person typing, and not from the editor
 * setting its own content. The CKEditor of Neos 9 says so with two flags and warns when
 * asked for the `type` that the one of Neos 8 has.
 */
function typedByHand(batch) {
    if ('isUndoable' in batch) {
        return batch.isUndoable !== false && batch.isLocal !== false;
    }
    return batch.type !== 'transparent';
}

function domAddresses(editable, contextPath) {
    let element = editable;
    while (element && !(element.getAttribute && element.getAttribute('data-__neos-node-contextpath') === contextPath)) {
        element = element.parentElement;
    }
    const fusionPath = element ? element.getAttribute('data-__neos-fusion-path') : null;
    const parent = element && element.parentElement ? element.parentElement.closest('[data-__neos-node-contextpath]') : null;

    return {
        fusionPath,
        sibling: {contextPath, fusionPath},
        parent: parent ? {
            contextPath: parent.getAttribute('data-__neos-node-contextpath'),
            fusionPath: parent.getAttribute('data-__neos-fusion-path')
        } : null
    };
}

function sameHtml(one, other, doc) {
    const read = html => {
        const holder = doc.createElement('div');
        holder.innerHTML = html;
        return holder.innerHTML;
    };
    return read(one) === read(other);
}

/**
 * Puts the cursor into the element the Neos UI is about to create, if it has text to type
 * into, so writing goes on without the mouse.
 *
 * @param {Document} doc the page being edited
 * @param {string} nodeTypeName what is being created
 * @param {number} skip how many elements this package creates first (the second half of a cut text)
 */
function focusWhenCreated(doc, nodeTypeName, skip, store) {
    const win = doc.defaultView;
    let remaining = skip;
    let timer = null;

    const stop = () => {
        doc.removeEventListener('Neos.NodeCreated', onCreated);
        win.clearTimeout(timer);
    };
    function onCreated(event) {
        const element = event.detail && event.detail.element;
        if (!element || !element.getAttribute) {
            return;
        }
        if (remaining > 0) {
            remaining--;
            return;
        }
        stop();
        const contextPath = element.getAttribute('data-__neos-node-contextpath');
        const node = ((store.getState().cr || {}).nodes || {}).byContextPath;
        if (!node || !node[contextPath] || node[contextPath].nodeType !== nodeTypeName) {
            return; // something else was created meanwhile
        }
        const selector = '[data-__neos-property][data-__neos-editable-node-contextpath="' + contextPath.replace(/["\\]/g, '\\$&') + '"]';
        let tries = 40;
        const focus = () => {
            const field = element.matches(selector) ? element : element.querySelector(selector);
            if (!field || !doc.contains(field)) {
                return;
            }
            if (field.getAttribute('contenteditable') === 'true') {
                field.focus();
            } else if (--tries > 0) {
                win.setTimeout(focus, 50); // its editor is still starting
            }
        };
        focus();
    }

    doc.addEventListener('Neos.NodeCreated', onCreated);
    // A creation dialog may be cancelled; the wait ends on its own.
    timer = win.setTimeout(stop, 60000);
}
