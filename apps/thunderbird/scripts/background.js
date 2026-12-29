/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Thunderbird stops this script when it is idle and starts it again for each event:
 * the listeners have to be registered at once, without waiting for anything before.
 */

const MENU_ITEM = 'kanbanMenuItem';
const boardUrl = browser.runtime.getURL('ui/board.html');

const showBoard = async () => {
    const [tab] = await browser.tabs.query({ url: boardUrl });
    if (tab) {
        await browser.tabs.update(tab.id, { active: true });
        await browser.windows.update(tab.windowId, { focused: true });
    } else {
        await browser.tabs.create({ url: boardUrl });
    }
};

browser.action.onClicked.addListener(showBoard);

browser.menus.onClicked.addListener(({ menuItemId }) => {
    if (menuItemId === MENU_ITEM) showBoard();
});

/* Up to 1.3.0, a container was added each time this script started. */
browser.runtime.onInstalled.addListener(async () => {
    const containers = await browser.contextualIdentities.query({ name: 'icanban' });
    for (const { cookieStoreId, color, icon } of containers) {
        if (color === 'blue' && icon === 'tree') await browser.contextualIdentities.remove(cookieStoreId);
    }
});

browser.menus.create({
    id: MENU_ITEM,
    title: browser.i18n.getMessage('menuItem'),
    contexts: ['tools_menu'],
    icons: {
        16: 'images/icanban_16x16.png',
        32: 'images/icanban_32x32.png'
    }
}, () => {
    // Thunderbird keeps the entry while the script is stopped: it may already exist
    const error = browser.runtime.lastError;
    if (error && !error.message.includes('already exists')) console.error(error);
});
