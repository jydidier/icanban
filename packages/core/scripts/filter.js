/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Rules of the filter: { calendarId, priority, categories }, where a missing
 * field accepts everything. The calendars are filtered by the calendar API.
 */

import { priorityLevel } from './taskedit.js';

/** Stands for the tasks without any category among the chosen ones. */
export const NO_CATEGORY = '';

const toArray = (value) => Array.isArray(value) ? value : (value ? [value] : []);

export const getCategories = (todo) => toArray(todo.categories);

export const matchesPriority = (todo, { priority }) =>
    priority === undefined || priorityLevel(todo.priority) === priority;

export const matchesCategories = (todo, { categories }) => {
    if (categories === undefined) return true;
    const own = getCategories(todo);
    return own.length === 0 ? categories.includes(NO_CATEGORY) : own.some(name => categories.includes(name));
};
