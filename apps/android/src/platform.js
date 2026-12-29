/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Platform of the core pages, see docs/ARCHITECTURE.md */
import { createCalendarApi } from '@icanban/adapter/client';
import { showMessage } from '@icanban/core/toast.js';
import { call, describeError, i18n, loadAccounts } from './backend.js';

export const notifyError = (error) => {
    console.error(error?.message ?? error);
    showMessage(describeError(error));
};

window.addEventListener('unhandledrejection', ({ reason }) => notifyError(reason));

export const { calendars, items } = createCalendarApi(call, {
    onAccountError: (error) => showMessage(`${error.account}: ${describeError(error)}`)
});

export const storage = {
    get: async (key) => JSON.parse(localStorage.getItem(key)) ?? undefined,
    set: async (key, value) => localStorage.setItem(key, JSON.stringify(value))
};

export { i18n };

export const setupPage = async () => {
    const link = document.createElement('a');
    link.className = 'btn btn-outline-secondary';
    link.href = '../accounts/accounts.html';
    const icon = document.createElement('i');
    icon.className = 'bi-person-fill-gear';
    link.append(icon, ' ', i18n.getMessage('accountsButton'));
    document.getElementById('platformActions').append(link);

    try {
        const accounts = await loadAccounts();
        if (accounts.length === 0) {
            location.assign(link.href);
            return;
        }
        await call('setAccounts', accounts);
    } catch (error) {
        notifyError(error);
    }
};
