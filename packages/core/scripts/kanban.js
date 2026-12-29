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
import { CARD_TYPE, cardId, createCard, placeCards } from './cards.js';
import { getCategories, matchesCategories, matchesPriority } from './filter.js';
import { setupFilterDialog } from './filterdialog.js';
import { asTodo } from './items.js';
import { setupLicenses } from './licenses.js';
import { sortStrategies } from './sort.js';
import { setupSortDialog } from './sortdialog.js';
import { acceptCompletion, setupTaskDialog } from './taskdialog.js';
import { setStatus } from './taskedit.js';
import { enableTouchDrag } from './touchdrag.js';
/* provided by each application, see docs/ARCHITECTURE.md */
import { calendars, items, i18n, storage, notifyError, setupPage } from '../platform/platform.js';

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

/* columns are only replaced when their configuration changes */
const showColumns = () => {
    if (shownConfig === state.columnConfig) return;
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
};

/* TASKS */

const showDescriptions = () => {
    const [from, to] = state.isCompact ? ['collapse.show', 'collapse'] : ['collapse', 'collapse.show'];
    board.querySelectorAll('.card-text').forEach(node => node.classList.replace(from, to));
};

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

const showTasks = async () => {
    const lists = Array.from(board.querySelectorAll('.kanban-list'));
    const clear = () => lists.forEach(list => list.replaceChildren());
    clear();

    const counts = state.columns.map(() => 0);
    const indexOf = (todo) => state.columns.indexOf(findColumn(state.columns, todo));
    const entries = new Map();
    for (const { item, todo } of await queryTasks()) {
        const key = cardId(item.calendarId, item.id);
        if (entries.has(key)) continue;
        const card = createCard(item, todo, await calendars.get(item.calendarId), () => removeTask(item));
        entries.set(key, { item, todo, card });
        counts[indexOf(todo)] += 1;
    }
    clear(); // a card may have been dropped in the meantime
    placeCards(entries, (card, todo) => lists[indexOf(todo)].append(card));

    board.querySelectorAll('.column-count').forEach((badge, index) => { badge.textContent = counts[index]; });
    showDescriptions();
};

let inRefresh = false;
let refreshAgain = false;

const refreshBoard = async () => {
    // a change occurring during a refresh may not be part of it
    refreshAgain = true;
    if (inRefresh) return;
    inRefresh = true;
    try {
        while (refreshAgain) {
            refreshAgain = false;
            showColumns();
            await showTasks();
        }
    } catch (error) {
        notifyError(error);
    } finally {
        inRefresh = false;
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
    showDescriptions();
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
