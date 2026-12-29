/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Columns of the board. NEEDS-ACTION and COMPLETED have one column each,
 * IN-PROCESS has one or several, told apart by a category of the tasks.
 *
 * Stored configuration, where an empty name stands for the translated status:
 *   { needsAction: 'Backlog', completed: 'Done', inProcess: [{ name, category }] }
 *
 * Only the first IN-PROCESS column may do without a category. It also gets the
 * tasks which have the category of none of these columns.
 */

export const NEEDS_ACTION = 'NEEDS-ACTION';
export const IN_PROCESS = 'IN-PROCESS';
export const COMPLETED = 'COMPLETED';

const toText = (value) => typeof value === 'string' ? value.trim() : '';
const toArray = (value) => Array.isArray(value) ? value : (value ? [value] : []);

export const sameCategory = (a, b) => a.toLowerCase() === b.toLowerCase();

/** Usable configuration out of what was stored, if anything. */
export const normalizeConfig = (config) => {
    const inProcess = [];
    for (const entry of toArray(config?.inProcess)) {
        const column = { name: toText(entry?.name), category: toText(entry?.category) };
        const usable = column.category
            ? !inProcess.some(({ category }) => sameCategory(category, column.category))
            : inProcess.length === 0;
        if (usable) inProcess.push(column);
    }
    if (inProcess.length === 0) inProcess.push({ name: '', category: '' });
    return { needsAction: toText(config?.needsAction), completed: toText(config?.completed), inProcess };
};

/** Columns in the order of the board; labels gives the default name of each status. */
export const buildColumns = (config, labels) => {
    const { needsAction, inProcess, completed } = normalizeConfig(config);
    return [
        { status: NEEDS_ACTION, category: '', name: needsAction || labels[NEEDS_ACTION] },
        ...inProcess.map(({ name, category }) =>
            ({ status: IN_PROCESS, category, name: name || category || labels[IN_PROCESS] })),
        { status: COMPLETED, category: '', name: completed || labels[COMPLETED] }
    ];
};

/** Column showing a task, given its status and categories. */
export const findColumn = (columns, { status, categories }) => {
    if (status === IN_PROCESS) {
        const candidates = columns.filter(column => column.status === IN_PROCESS);
        const own = toArray(categories);
        return candidates.find(({ category }) => category && own.some(c => sameCategory(c, category)))
            ?? candidates[0];
    }
    // a cancelled task does not need any action either
    const shown = status === COMPLETED || status === 'CANCELLED' ? COMPLETED : NEEDS_ACTION;
    return columns.find(column => column.status === shown);
};

/** Categories of a task once put in a column: only those of the columns change. */
export const categoriesFor = (columns, target, categories) => {
    const kept = toArray(categories).filter(own =>
        !columns.some(({ category }) => category && sameCategory(category, own)));
    return target.category ? [...kept, target.category] : kept;
};
