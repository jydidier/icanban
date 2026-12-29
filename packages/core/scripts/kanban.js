/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Main script of the board: state, columns, drag and drop, display of the tasks. */

import './i18n.js';

import {
    COMPLETED, IN_PROCESS, NEEDS_ACTION, buildColumns, categoriesFor, findColumn, normalizeConfig
} from './columns.js';
import { setupColumnSettings } from './columnsettings.js';
import {
    CARD_TYPE, cardId, copyFolding, createCard, setCards, setSubtasks, unfoldDescription
} from './cards.js';
import { isOverdue } from './dates.js';
import { getCategories, matchesCategories, matchesPriority } from './filter.js';
import { setupFilterDialog } from './filterdialog.js';
import { asTodo } from './items.js';
import { setupLicenses } from './licenses.js';
import { sortStrategies } from './sort.js';
import { setupSortDialog } from './sortdialog.js';
import { arrangeTasks } from './subtasks.js';
import { acceptCompletion, setupTaskDialog } from './taskdialog.js';
import { setStatus } from './taskedit.js';
import { enableTouchDrag } from './touchdrag.js';
/* provided by each application, see docs/ARCHITECTURE.md */
import { calendars, items, i18n, storage, notifyError, setupPage } from '../platform/platform.js';

document.documentElement.lang = i18n.getMessage('languageCode');

/* default names of the columns */
const statusLabels = {
    [NEEDS_ACTION]: i18n.getMessage('needsActionStatus').trim(),
    [IN_PROCESS]: i18n.getMessage('inProcessStatus').trim(),
    [COMPLETED]: i18n.getMessage('completedStatus').trim()
};

const statusIcons = {
    [NEEDS_ACTION]: 'bi-hourglass-top',
    [IN_PROCESS]: 'bi-hourglass-split',
    [COMPLETED]: 'bi-hourglass-bottom'
};

/* The dialogs read this state through functions, and never change it. */
const state = {
    filter: {},              // see filter.js
    order: 'none',           // see sort.js
    capability: {},          // of the calendars offered by the dialogs
    isCompact: false,
    columnConfig: normalizeConfig(),
    columns: [],             // those on the board
    categories: new Set()    // of the tasks, for the dialogs
};
const getState = () => state;

const board = document.querySelector('.kanban-board');

/* COLUMNS */

let shownConfig = null; // configuration of the columns on the board

/* columns are only replaced when their configuration changes: returns whether they were */
const showColumns = () => {
    if (shownConfig === state.columnConfig) return false;
    shownConfig = state.columnConfig;
    state.columns = buildColumns(state.columnConfig, statusLabels);
    const template = document.getElementById('columnTemplate');
    board.replaceChildren(...state.columns.map(({ status, name }, index) => {
        const column = template.content.cloneNode(true).children[0];
        column.querySelector('.column-icon').classList.add(statusIcons[status]);
        column.querySelector('.column-name').textContent = name;
        column.querySelector('.kanban-list').dataset.column = index;
        return column;
    }));
    return true;
};

/* TASKS */

/* on the board: card id -> { item, todo, card, signature } */
let entries = new Map();

const queryTasks = async () => {
    const found = await items.query({ type: 'task', returnFormat: 'jcal', ...state.filter });
    const tasks = found.map(item => ({ item, todo: asTodo(item) }))
        .filter(({ todo }) => matchesPriority(todo, state.filter));
    // before filtering them: each one has to remain available in the dialogs
    state.categories = new Set(tasks.flatMap(({ todo }) => getCategories(todo)));

    const shown = tasks.filter(({ todo }) => matchesCategories(todo, state.filter));
    const compare = sortStrategies[state.order];
    return compare ? shown.sort((a, b) => compare(a.todo, b.todo)) : shown;
};

const removeTask = async ({ calendarId, id }) => {
    if (confirm(i18n.getMessage('confirmDeletionMessage'))) await items.remove(calendarId, id);
};

/* The card of a task which has not changed is used again, as the user left it. */
const loadTasks = async () => {
    const tasks = await queryTasks();
    const ids = [...new Set(tasks.map(({ item }) => item.calendarId))];
    const found = new Map(await Promise.all(ids.map(async id => [id, await calendars.get(id)])));

    const loaded = new Map();
    for (const { item, todo } of tasks) {
        const key = cardId(item.calendarId, item.id);
        if (loaded.has(key)) continue;
        const calendar = found.get(item.calendarId);
        const known = entries.get(key);
        // everything the look of a card depends on
        const signature = JSON.stringify([item, calendar.color, Boolean(todo.due) && isOverdue(todo.due)]);
        let card = known?.card;
        if (known?.signature !== signature) {
            card = createCard(item, todo, calendar, () => removeTask(item));
            unfoldDescription(card, !state.isCompact);
            if (known) copyFolding(known.card, card);
        }
        loaded.set(key, { item, todo, card, signature });
    }
    return loaded;
};

const placeTasks = () => {
    const { roots, childrenOf } = arrangeTasks([...entries.values()]);
    const cardsOf = (tasks) => tasks.map(({ card }) => card);
    const indexOf = ({ todo }) => state.columns.indexOf(findColumn(state.columns, todo));

    const contents = state.columns.map(() => ({ roots: [], count: 0 }));
    roots.forEach(entry => contents[indexOf(entry)].roots.push(entry));
    entries.forEach(entry => { contents[indexOf(entry)].count += 1; });
    Array.from(board.children).forEach((column, index) => {
        setCards(column.querySelector('.kanban-list'), cardsOf(contents[index].roots));
        column.querySelector('.column-count').textContent = contents[index].count;
    });

    // from the top, so that a card is never put in one of its own subtasks
    const waiting = [...roots];
    for (const entry of waiting) {
        const children = childrenOf.get(entry);
        setSubtasks(entry.card, cardsOf(children));
        waiting.push(...children);
    }
};

let inRefresh = false;
let refreshAgain = false;

const refreshBoard = async () => {
    // a change occurring during a refresh may not be part of it
    refreshAgain = true;
    if (inRefresh) return;
    inRefresh = true;
    board.ariaBusy = 'true';
    try {
        while (refreshAgain) {
            refreshAgain = false;
            if (showColumns()) placeTasks();
            try {
                entries = await loadTasks();
            } finally {
                // even after a failure: a card may have been dropped elsewhere
                placeTasks();
            }
        }
    } catch (error) {
        notifyError(error);
    } finally {
        inRefresh = false;
        board.ariaBusy = 'false';
    }
};

/* DRAG AND DROP */

/* puts a card in a column, then saves the matching status and categories */
const moveTask = async ({ id, calendarId }, list) => {
    const { columns } = state;
    const column = columns[list.dataset.column];
    const card = document.getElementById(cardId(calendarId, id));
    if (!card) return;
    // at once, before the answer of the calendar
    list.append(card);
    try {
        const todo = asTodo(await items.get(calendarId, id, { returnFormat: 'jcal' }));
        if (findColumn(columns, todo) === column || !acceptCompletion(todo, column)) {
            // nothing to save, but the card has to go back to its place
            await refreshBoard();
            return;
        }
        // moving between two columns in process keeps the progress
        setStatus(todo, column.status);
        todo.categories = categoriesFor(columns, column, todo.categories);
        await items.update(calendarId, id, { format: 'jcal', item: todo.data });
    } catch (error) {
        notifyError(error);
        await refreshBoard();
    }
};

/* handled by the board, since its columns may be replaced */
board.addEventListener('dragover', (event) => {
    if (!event.dataTransfer.types.includes(CARD_TYPE) || !event.target.closest('.kanban-board > *')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
});

board.addEventListener('drop', async (event) => {
    event.preventDefault();
    const list = event.target.closest('.kanban-board > *')?.querySelector('.kanban-list');
    const data = event.dataTransfer.getData(CARD_TYPE);
    if (list && data) await moveTask(JSON.parse(data), list);
});

enableTouchDrag(board, moveTask);

/* TOOLBAR AND DIALOGS */

const compactModeSwitch = document.getElementById('compactModeSwitch');
compactModeSwitch.addEventListener('change', async () => {
    state.isCompact = compactModeSwitch.checked;
    entries.forEach(({ card }) => unfoldDescription(card, !state.isCompact));
    await storage.set('icanban-compact-mode', { mode: state.isCompact });
});

document.getElementById('refreshButton').addEventListener('click', refreshBoard);

setupTaskDialog({ getState });

setupFilterDialog({
    getState,
    onApply: async ({ filter, capability }) => {
        Object.assign(state, { filter, capability });
        refreshBoard();
        await storage.set('icanban-capability', capability);
        await storage.set('icanban-filter', filter);
    }
});

setupSortDialog({
    getOrder: () => state.order,
    onApply: async (order) => {
        state.order = order;
        refreshBoard();
        await storage.set('icanban-sort', order);
    }
});

setupColumnSettings({
    labels: statusLabels,
    getConfig: () => state.columnConfig,
    onSave: async (config) => {
        state.columnConfig = config;
        await storage.set('icanban-columns', config);
        await refreshBoard();
    }
});

setupLicenses();

/* START */

const order = await storage.get('icanban-sort');
Object.assign(state, {
    filter: await storage.get('icanban-filter') ?? {},
    order: Object.hasOwn(sortStrategies, order ?? '') ? order : 'none',
    capability: await storage.get('icanban-capability') ?? {},
    isCompact: (await storage.get('icanban-compact-mode'))?.mode ?? false,
    columnConfig: normalizeConfig(await storage.get('icanban-columns'))
});
compactModeSwitch.checked = state.isCompact;

await setupPage?.();

for (const source of [items, calendars]) {
    source.onCreated.addListener(refreshBoard);
    source.onUpdated.addListener(refreshBoard);
    source.onRemoved.addListener(refreshBoard);
}

await refreshBoard();
