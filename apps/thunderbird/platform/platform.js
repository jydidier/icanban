/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

export const { calendars, items } = messenger.calendar;

export const i18n = browser.i18n;

export const storage = {
    get: async (key) => (await browser.storage.local.get(key))[key],
    set: (key, value) => browser.storage.local.set({ [key]: value })
};

/* Thunderbird already tells the user about calendar errors. */
export const notifyError = (error) => console.error(error);

export const setupPage = undefined;
