/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Same event interface as the one of WebExtensions. */
class ExtensionEvent {
    #listeners = new Set();
    addListener(listener) { this.#listeners.add(listener); }
    removeListener(listener) { this.#listeners.delete(listener); }
    hasListener(listener) { return this.#listeners.has(listener); }
    emit(...args) { this.#listeners.forEach(listener => listener(...args)); }
}

const events = () => ({
    onCreated: new ExtensionEvent(),
    onUpdated: new ExtensionEvent(),
    onRemoved: new ExtensionEvent()
});

/**
 * Equivalent of messenger.calendar in icanban-thunderbird.
 * onAccountError receives { account, code, message } for each account which
 * could not be read while the tasks were queried.
 */
export const createCalendarApi = (call, { onAccountError = () => {} } = {}) => {
    const calendars = {
        ...events(),
        // every calendar provided by the service supports tasks: nothing to filter
        async query() { return (await call('queryCalendars')).values; },
        get: (id) => call('getCalendar', id)
    };

    const items = {
        ...events(),
        async query({ calendarId } = {}) {
            const { values, errors } = await call('queryItems', { calendarId });
            errors.forEach(onAccountError);
            return values;
        },
        get: (calendarId, id) => call('getItem', calendarId, id),
        async create(calendarId, properties) {
            await call('createItem', calendarId, properties);
            items.onCreated.emit();
        },
        async update(calendarId, id, properties) {
            await call('updateItem', calendarId, id, properties);
            items.onUpdated.emit();
        },
        async move(fromCalendarId, id, toCalendarId) {
            await call('moveItem', fromCalendarId, id, toCalendarId);
            items.onUpdated.emit();
        },
        async remove(calendarId, id) {
            await call('removeItem', calendarId, id);
            items.onRemoved.emit(calendarId, id);
        }
    };

    return { calendars, items };
};
