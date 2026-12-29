/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Platform of the core pages, see docs/ARCHITECTURE.md */
import { createCalendarApi } from '@icanban/adapter/client';
import { call, describeError, i18n, loadAccounts } from './backend.js';

const showMessage = (text) => {
    let container = document.getElementById('platformToasts');
    if (!container) {
        container = document.createElement('div');
        container.id = 'platformToasts';
        container.className = 'toast-container position-fixed bottom-0 start-50 translate-middle-x p-3';
        document.body.append(container);
    }
    // the same error is often met by several requests in a row
    if (Array.from(container.children).some(toast => toast.textContent === text)) return;

    const toast = document.createElement('div');
    toast.className = 'toast text-bg-danger';
    toast.role = 'alert';
    const body = document.createElement('div');
    body.className = 'toast-body';
    body.textContent = text;
    toast.append(body);
    container.append(toast);
    toast.addEventListener('hidden.bs.toast', () => toast.remove());
    bootstrap.Toast.getOrCreateInstance(toast, { delay: 6000 }).show();
};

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
