/**
 * The CKEditor plugin behind Easy Editor.
 *
 * Every paste is cleaned up first (see normalize.js). If the pasted document holds more
 * than text and the editor is the project's text element, the paste is taken apart: the
 * text element is cut at the block the cursor is in, pictures are stored in the media
 * library, and the server creates the elements in between (see
 * Classes/Domain/Model/Changes/InsertBlocks).
 */

import {normalize} from './normalize.js';
import {toBlocks, youtubeId} from './blocks.js';
import {matchEmbeddedPictures, decodeDataUrl, extensionFor} from './pictures.js';
import {aroundSelection} from './editor-parts.js';

export const CHANGE_TYPE = 'Calmfox.EasyEditor:InsertBlocks';
const READ_ONLY_LOCK = 'calmfox-easy-editor';

/**
 * Locks the editor while a paste is stored. The CKEditor of Neos 8 has a property for
 * this; the one of Neos 9 counts locks, each with a name.
 */
function setReadOnly(editor, readOnly) {
    if (typeof editor.enableReadOnlyMode === 'function') {
        if (readOnly) {
            editor.enableReadOnlyMode(READ_ONLY_LOCK);
        } else {
            editor.disableReadOnlyMode(READ_ONLY_LOCK);
        }
        return;
    }
    editor.isReadOnly = readOnly;
}
const PICTURE_TYPES = /^image\/(png|jpeg|gif|webp)$/;

/**
 * @param {object} host
 * @param {Function} host.Plugin CKEditor's Plugin class, as exported by the Neos UI
 * @param {object} host.store the Neos UI's Redux store
 * @param {object} host.globalRegistry
 * @param {object} host.configuration the package's frontend configuration ({blocks: …})
 * @param {object} host.actions
 * @param {object} host.selectors
 * @param {Function} host.endpoints () => the backend endpoints of the Neos UI
 */
export function createEasyPaste(host) {
    const {Plugin, store, globalRegistry, configuration, actions, selectors, endpoints} = host;
    const kindsConfiguration = (configuration && configuration.blocks) || {};

    const translate = (id, fallback, parameters = {}) =>
        globalRegistry.get('i18n').translate('Calmfox.EasyEditor:Main:' + id, fallback, parameters);

    const notify = (message, severity = 'info', timeout = 6000) =>
        store.dispatch(actions.UI.FlashMessages.add('calmfox-easy-editor', message, severity, timeout));

    return class EasyPaste extends Plugin {
        static get pluginName() {
            return 'CalmfoxEasyPaste';
        }

        afterInit() {
            const editor = this.editor;
            if (!editor.plugins.has('Clipboard')) {
                return;
            }
            const viewDocument = editor.editing.view.document;

            // A drop names the place it landed on; this CKEditor inserts at the selection.
            this.listenTo(viewDocument, 'clipboardInput', (event, data) => {
                this._targetRanges = data.targetRanges || [];
            }, {priority: 'high'});

            // The CKEditor of Neos 9 moved the pipeline of a paste to a plugin of its own.
            const pipeline = editor.plugins.has('ClipboardPipeline') ? 'ClipboardPipeline' : 'Clipboard';
            this.listenTo(editor.plugins.get(pipeline), 'inputTransformation', (event, data) => {
                try {
                    this._onInput(event, data);
                } catch (error) {
                    // Whatever goes wrong here, pasting itself has to keep working.
                    console.error('Calmfox.EasyEditor: could not prepare the pasted content', error);
                }
            }, {priority: 'high'});
        }

        _onInput(event, data) {
            const editor = this.editor;
            const transfer = data.dataTransfer;
            const html = transfer.getData('text/html');
            const files = Array.from(transfer.files || []).filter(file => PICTURE_TYPES.test(file.type));
            const kinds = this._kinds();

            let body = null;
            let blocks = null;

            if (html) {
                body = normalize(html, {headings: this._allowedHeadings()});
                if (kinds) {
                    blocks = toBlocks(body, kinds);
                    // "Copy image" in a browser offers the picture twice, as a link and as a file.
                    if (files.length === 1 && blocks.length === 1 && blocks[0].type === 'image') {
                        blocks[0].file = files[0];
                    }
                }
            } else if (kinds && kinds.image && files.length > 0) {
                // A screenshot, a file copied in the file manager, or files dragged in.
                blocks = files.map(file => ({type: 'image', src: '', alt: '', file}));
            } else if (kinds && kinds.video) {
                const link = (transfer.getData('text/plain') || '').trim();
                if (/^https?:\/\/\S+$/i.test(link) && youtubeId(link) && this._onEmptyLine()) {
                    blocks = [{type: 'video', id: youtubeId(link), url: 'https://www.youtube.com/watch?v=' + youtubeId(link)}];
                }
            }

            if (!blocks || !blocks.some(block => block.type !== 'text')) {
                if (body) {
                    data.content = editor.data.processor.toView(body.innerHTML);
                }
                return;
            }

            event.stop();
            this._moveSelectionToDrop();
            const around = aroundSelection(editor);
            this._insert(blocks, around, transfer.getData('text/rtf'));
        }

        /**
         * Which kinds of content may become elements of their own here: null if this
         * editor is not the project's text element, or sits where nothing may be added.
         */
        _kinds() {
            const neos = this.editor.neos;
            const text = kindsConfiguration.text;
            if (!neos || !neos.nodeType || !text || neos.nodeType.name !== text.nodeType || neos.propertyName !== text.property) {
                return null;
            }
            const nodeTypesRegistry = globalRegistry.get('@neos-project/neos-ui-contentrepository');
            const allowed = selectors.CR.Nodes.makeGetAllowedSiblingNodeTypesSelector(nodeTypesRegistry)(
                store.getState(),
                {reference: neos.contextPath, role: 'content'}
            );
            const usable = kind => Boolean(
                kindsConfiguration[kind]
                && kindsConfiguration[kind].nodeType
                && kindsConfiguration[kind].property
                && allowed.includes(kindsConfiguration[kind].nodeType)
            );
            if (!usable('text')) {
                return null;
            }
            const formatting = (neos.editorOptions && neos.editorOptions.formatting) || {};
            const kinds = {
                image: usable('image'),
                table: usable('table') && !formatting.table,
                video: usable('video'),
                heading: usable('heading')
            };
            return kinds.image || kinds.table || kinds.video || kinds.heading ? kinds : null;
        }

        _allowedHeadings() {
            const neos = this.editor.neos;
            const formatting = (neos && neos.editorOptions && neos.editorOptions.formatting) || {};
            return [1, 2, 3, 4, 5, 6].filter(level => formatting['h' + level]);
        }

        _onEmptyLine() {
            const selection = this.editor.model.document.selection;
            const block = selection.getFirstPosition().parent;
            return selection.isCollapsed && block.is('element') && block.isEmpty;
        }

        _moveSelectionToDrop() {
            const editor = this.editor;
            const target = (this._targetRanges || [])[0];
            if (!target) {
                return;
            }
            try {
                const range = editor.editing.mapper.toModelRange(target);
                if (!range.isEqual(editor.model.document.selection.getFirstRange())) {
                    editor.model.change(writer => writer.setSelection(range));
                }
            } catch (error) {
                // The drop landed outside the text; the selection stays where it was.
            }
        }

        /** HTML as this editor would store it: only what its own formatting options allow. */
        _sanitize(html) {
            const data = this.editor.data;
            const cleaned = data.stringify(data.toModel(data.processor.toView(html)));
            return /^<([a-z][a-z0-9]*)\b[^>]*>(&nbsp;|\s)*<\/\1>$/.test(cleaned) ? '' : cleaned;
        }

        async _insert(pasted, around, rtf) {
            const editor = this.editor;
            const {contextPath, propertyName} = editor.neos;

            let blocks = pasted
                .map(block => (block.type === 'text' ? {type: 'text', html: this._sanitize(block.html)} : block))
                .filter(block => block.type !== 'text' || block.html !== '');

            this._busy(true);
            try {
                const lost = await this._storePictures(blocks, rtf, contextPath);
                blocks = blocks.filter(block => block.type !== 'image' || block.asset || block.url);

                if (!blocks.some(block => block.type !== 'text')) {
                    // Every picture was lost: paste the text as an ordinary paste would.
                    this._busy(false);
                    const text = blocks.map(block => block.html).join('');
                    if (text !== '') {
                        editor.model.insertContent(editor.data.toModel(editor.data.processor.toView(text)));
                    }
                    notify(translate('picturesLost', 'The pictures could not be read from the clipboard ({count}). Add them by hand.', {count: lost}), 'error', 0);
                    return;
                }

                const plan = arrange(around.before, blocks, around.after);

                // The editor autosaves on its own; from here on it has to save what the server stores.
                editor.setData(plan.text);

                editor.neos.persistChange({
                    type: CHANGE_TYPE,
                    subject: contextPath,
                    payload: {
                        propertyName,
                        text: plan.text,
                        before: plan.before.map(forServer),
                        after: plan.after.map(forServer)
                    }
                });

                if (lost > 0) {
                    notify(translate('picturesLost', 'The pictures could not be read from the clipboard ({count}). Add them by hand.', {count: lost}), 'error', 0);
                } else {
                    notify(translate('pasted', 'The document was pasted and taken apart into elements.'), 'success');
                }
            } catch (error) {
                console.error('Calmfox.EasyEditor: could not paste the document', error);
                notify(translate('failed', 'The document could not be pasted.'), 'error', 0);
            } finally {
                this._busy(false);
            }
        }

        /**
         * Gives every picture a place in the media library (block.asset) or leaves its
         * web address for the server to fetch (block.url).
         *
         * @returns {Promise<number>} how many pictures could not be had
         */
        async _storePictures(blocks, rtf, contextPath) {
            const images = blocks.filter(block => block.type === 'image');
            if (images.length === 0) {
                return 0;
            }

            // The RTF holds the pictures as they were put into the document. Word for Mac's
            // data: URLs hold them scaled down, so the RTF wins, unless the document shows
            // only a part of the picture: then the data: URL is what the author sees.
            const embedded = images.filter(block => !block.file && /^(file|data):/i.test(block.src));
            matchEmbeddedPictures(embedded.length, rtf).forEach((picture, index) => {
                const block = embedded[index];
                const shown = /^data:/i.test(block.src) ? decodeDataUrl(block.src) : null;
                block.picture = picture && !(picture.cropped && shown) ? picture : shown;
            });

            const image = kindsConfiguration.image;
            const siteNode = selectors.CR.Nodes.siteNodeSelector(store.getState());
            const baseName = translate('pictureName', 'pasted-picture') + '-' + Date.now().toString(36);
            let lost = 0;
            let number = 0;

            for (const block of images) {
                number++;
                if (!block.file && !block.picture && /^blob:/i.test(block.src)) {
                    block.file = await fetchBlob(block.src);
                }
                if (!block.file && block.picture && extensionFor(block.picture.type)) {
                    block.file = new File(
                        [block.picture.bytes],
                        baseName + '-' + number + '.' + extensionFor(block.picture.type),
                        {type: block.picture.type}
                    );
                }
                if (block.file) {
                    notify(translate('uploading', 'Storing pictures ({current} of {total})…', {current: number, total: images.length}), 'info', 0);
                    try {
                        const stored = await endpoints().uploadAsset(block.file, image.property, contextPath, siteNode ? siteNode.name : '', 'Image');
                        block.asset = stored && stored.object ? stored.object.__identity : null;
                    } catch (error) {
                        block.asset = null; // too large for the server, or refused; the Neos UI has said why
                    }
                } else if (/^https?:\/\//i.test(block.src)) {
                    block.url = block.src;
                }
                if (!block.asset && !block.url) {
                    lost++;
                }
            }
            return lost;
        }

        _busy(busy) {
            const editor = this.editor;
            const element = editor.ui.getEditableElement();
            setReadOnly(editor, busy);
            if (element) {
                element.style.opacity = busy ? '0.5' : '';
                element.style.cursor = busy ? 'progress' : '';
            }
        }
    };
}

/**
 * Puts the pasted blocks between the text before and after the cursor and decides what
 * the edited element keeps: the first stretch of text. Whatever comes before it is
 * created in front of the element, the rest behind it.
 */
export function arrange(beforeHtml, blocks, afterHtml) {
    const sequence = [];
    const push = block => {
        const previous = sequence[sequence.length - 1];
        if (block.type === 'text' && previous && previous.type === 'text') {
            previous.html += block.html;
        } else {
            sequence.push(block.type === 'text' ? {type: 'text', html: block.html} : block);
        }
    };
    if (beforeHtml !== '') {
        push({type: 'text', html: beforeHtml});
    }
    blocks.forEach(push);
    if (afterHtml !== '') {
        push({type: 'text', html: afterHtml});
    }

    let own = sequence.findIndex(block => block.type === 'text');
    if (own === -1) {
        // Only pictures or the like, pasted into an empty element: it stays, empty, below them.
        sequence.push({type: 'text', html: ''});
        own = sequence.length - 1;
    }
    return {
        text: sequence[own].html,
        before: sequence.slice(0, own),
        after: sequence.slice(own + 1)
    };
}

function forServer(block) {
    switch (block.type) {
        case 'text':
            return {type: 'text', html: block.html};
        case 'image':
            return block.asset
                ? {type: 'image', asset: block.asset, alt: block.alt || ''}
                : {type: 'image', url: block.url, alt: block.alt || ''};
        case 'table':
            return {type: 'table', html: block.html};
        case 'video':
            return {type: 'video', id: block.id, url: block.url};
        case 'heading':
            return {type: 'heading', level: block.level, html: block.html};
        default:
            return {type: block.type};
    }
}

async function fetchBlob(url) {
    try {
        const blob = await (await fetch(url)).blob();
        const extension = extensionFor(blob.type);
        return extension ? new File([blob], 'picture.' + extension, {type: blob.type}) : null;
    } catch (error) {
        return null;
    }
}
