/**
 * Registers Easy Editor with the Neos UI.
 *
 * The Neos UI exposes its plugin API on the window, so this bundle needs no build-time
 * dependency on the UI's packages and keeps working across its minor versions.
 */

import {createEasyPaste} from './plugin.js';
import {createEasyQuickMenu} from './quickmenu.js';

const api = window['@Neos:HostPluginAPI'];

if (api) {
    const manifest = api['@manifest'];
    const {CkEditor5, React, ReactDOM} = api['@vendor']();
    const {NeosUiReduxStore, NeosUiBackendConnectorDefault, ReactUiComponents} = api['@NeosProjectPackages']();

    manifest('Calmfox.EasyEditor', {}, (globalRegistry, {store, frontendConfiguration}) => {
        const host = {
            Plugin: CkEditor5.Plugin,
            store,
            globalRegistry,
            configuration: (frontendConfiguration || {})['Calmfox.EasyEditor'] || {},
            actions: NeosUiReduxStore.actions,
            selectors: NeosUiReduxStore.selectors,
            endpoints: () => NeosUiBackendConnectorDefault.get().endpoints
        };
        const EasyPaste = createEasyPaste(host);
        const EasyQuickMenu = createEasyQuickMenu({
            ...host,
            icon: iconDrawer(React, ReactDOM, ReactUiComponents && ReactUiComponents.Icon),
            storage: browserStorage()
        });

        globalRegistry.get('ckEditor5').get('config').set('calmfoxEasyEditor', configuration => ({
            ...configuration,
            plugins: (configuration.plugins || []).concat([EasyPaste, EasyQuickMenu])
        }));
    });
}

/**
 * The pictures of node types, drawn once by the Neos UI's own icon component and copied
 * from then on. Without that component the menu simply shows no pictures.
 *
 * @returns {(icon: string) => Element|null}
 */
function iconDrawer(React, ReactDOM, Icon) {
    const drawn = new Map();

    return name => {
        if (!React || !ReactDOM || !Icon || !name) {
            return null;
        }
        if (!drawn.has(name)) {
            let drawing = null;
            try {
                const holder = document.createElement('span');
                ReactDOM.render(React.createElement(Icon, {icon: name}), holder);
                const svg = holder.querySelector('svg');
                drawing = svg ? svg.cloneNode(true) : null;
                ReactDOM.unmountComponentAtNode(holder);
            } catch (error) {
                drawing = null;
            }
            drawn.set(name, drawing);
        }
        return drawn.get(name);
    };
}

function browserStorage() {
    try {
        return window.localStorage;
    } catch (error) {
        return null; // storage turned off in the browser
    }
}
