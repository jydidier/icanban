/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Edition of a task: what the dialog shows, and what it writes. Only the fields
 * changed by the user are written. The others keep their stored value, even when
 * the dialog cannot represent it or when it was changed elsewhere meanwhile.
 */

import { isAllDay } from './dates.js';
import { COMPLETED, IN_PROCESS, categoriesFor, findColumn, sameCategory } from './columns.js';

const toArray = (value) => Array.isArray(value) ? value : (value ? [value] : []);

/** Value of an iCalendar date for a datetime-local field, in device time. */
export const toLocalInput = (value) => {
    if (!value) return '';
    if (!value.includes('T')) return `${value}T00:00`;
    if (!value.endsWith('Z')) return value.slice(0, 16);
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** Priority among those offered by the pages: 0 (none), 1 (high), 5 or 9 (low). */
export const priorityLevel = (priority) => {
    if (!priority) return 0;
    if (priority < 5) return 1;
    return priority === 5 ? 5 : 9;
};

/* a relation without type leads to the parent */
const isParent = ([name, parameters]) =>
    name === 'related-to' && (parameters.reltype ?? 'PARENT').toUpperCase() === 'PARENT';

/** Identifier of the parent of a task, or an empty string. */
export const getParent = (todo) =>
    todo.data[1].find(property => isParent(property) && property[3])?.[3] || todo.xIcanbanParent || '';

/* the other relations of the task are kept */
const setParent = (todo, parent) => {
    todo.data[1] = todo.data[1].filter(property => !isParent(property));
    todo.xIcanbanParent = undefined;
    if (parent) {
        todo.data[1].push(['related-to', {}, 'text', parent]);
        todo.xIcanbanParent = parent;
    }
};

/* without the parameters of the former date, such as its time zone */
const setDate = (todo, name, local) => {
    const wasAllDay = todo[name] && isAllDay(todo[name]);
    todo[name] = undefined;
    // the dialog shows an all-day date at midnight: it stays so with another day
    if (wasAllDay && local.endsWith('T00:00')) {
        todo.data[1].push([name, {}, 'date', local.slice(0, 10)]);
    } else if (local) todo[name] = new Date(local).toISOString().replace(/\.\d+Z$/, 'Z');
};

/** Gives a task another status, with the progress and the date which go with it. */
export const setStatus = (todo, status) => {
    if (todo.status === status) return;
    todo.status = status;
    todo.percentComplete = status === COMPLETED ? 100 : 0;
    todo.completed = undefined;
    if (status === COMPLETED) todo.completed = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
};

/** Whether the task stands for a series: any change concerns all of it. */
export const isRecurring = (todo) => todo.data[1].some(([name]) => name === 'rrule' || name === 'rdate');

/** Content of the dialog for a task: text only, except the column. */
export const toFields = (todo, columns) => ({
    title: todo.summary ?? '',
    description: todo.description ?? '',
    start: toLocalInput(todo.dtstart),
    due: toLocalInput(todo.due),
    percent: String(todo.percentComplete ?? 0),
    priority: String(priorityLevel(todo.priority)),
    parent: getParent(todo),
    categories: toArray(todo.categories).join(', '),
    column: findColumn(columns, todo)
});

export const listCategories = (text) => text.split(',').map(category => category.trim()).filter(Boolean);

/** Names of the fields which differ. */
export const changedFields = (before, after) => Object.keys(after).filter(name => before[name] !== after[name]);

/** Among the changed fields, those to which someone else gave another value. */
export const conflictingFields = (changed, loaded, stored, fields) =>
    changed.filter(name => stored[name] !== loaded[name] && stored[name] !== fields[name]);

/** Writes the changed fields in a task. */
export const applyFields = (todo, fields, changed, columns) => {
    const isChanged = (name) => changed.includes(name);

    if (isChanged('title')) todo.summary = fields.title;
    if (isChanged('description')) todo.description = fields.description;
    if (isChanged('start')) setDate(todo, 'dtstart', fields.start);
    if (isChanged('due')) setDate(todo, 'due', fields.due);
    if (isChanged('priority')) todo.priority = parseInt(fields.priority);
    if (isChanged('parent')) setParent(todo, fields.parent);

    const column = isChanged('column') ? fields.column : findColumn(columns, todo);
    if (isChanged('categories')) todo.categories = listCategories(fields.categories);
    if (isChanged('column')) setStatus(todo, column.status);
    // a task put in the last column is complete, whatever the field says;
    // in the others, the progress shown by the dialog is the one to save
    if (isChanged('column') ? column.status !== COMPLETED : isChanged('percent')) {
        todo.percentComplete = parseInt(fields.percent);
    }

    const own = toArray(todo.categories);
    const isMissing = column.status === IN_PROCESS && column.category
        && !own.some(category => sameCategory(category, column.category));
    const isMoved = isChanged('column') || (isChanged('categories') && column.status === IN_PROCESS);
    if (isMoved || isMissing) todo.categories = categoriesFor(columns, column, own);
};
