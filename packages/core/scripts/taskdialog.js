/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Dialog creating and editing a task, see taskedit.js for the rules. */

import * as JCAL from './jcal.js';
import { COMPLETED, IN_PROCESS, NEEDS_ACTION, categoriesFor, findColumn, sameCategory } from './columns.js';
import { asTodo } from './items.js';
import {
    applyFields, changedFields, conflictingFields, isRecurring, listCategories, toFields
} from './taskedit.js';
import { calendars, items, i18n, notifyError } from '../platform/platform.js';

/* state of the board: { columns, categories, capability } */
let getState = null;

/** Completing a recurring task ends the whole series: the user has to agree. */
export const acceptCompletion = (todo, column) =>
    column.status !== COMPLETED || todo.status === COMPLETED || !isRecurring(todo)
    || confirm(i18n.getMessage('confirmSeries'));

const taskModal = document.getElementById('taskModal');
const saveTaskButton = document.getElementById('saveTask');
const taskColumn = document.getElementById('taskStatus');
const taskCategoriesField = document.getElementById('taskCategories');
let taskColumns = [];   // columns offered by the dialog

const readCategories = () => listCategories(taskCategoriesField.value);

/* The chosen column and the categories always agree in the dialog. */
let knownCategories = [];
let shownStatus = null;

const putInColumn = (column, taskCategories) => {
    taskColumn.value = taskColumns.indexOf(column);
    knownCategories = categoriesFor(taskColumns, column, taskCategories);
    taskCategoriesField.value = knownCategories.join(', ');
};

const syncTaskColumn = () => {
    if (taskColumns[taskColumn.value]?.status !== IN_PROCESS) return;
    const typed = readCategories();
    // the category which has just been added wins over the one of the current column
    const added = typed.filter(category => !knownCategories.includes(category));
    const isAdded = ({ category }) => category && added.some(own => sameCategory(own, category));
    putInColumn(taskColumns.find(isAdded)
        ?? findColumn(taskColumns, { status: IN_PROCESS, categories: typed }), typed);
};

const taskForm = document.getElementById('taskForm');

/* task in the dialog: { id, calendarId, loaded, shown }, without id for a new
   one; null until it is loaded, so that nothing can be saved before */
let editedTask = null;

const setEditedTask = (task) => {
    editedTask = task;
    taskForm.inert = !task;
    saveTaskButton.disabled = !task;
};

const readFields = () => ({
    title: document.getElementById('taskTitle').value,
    description: document.getElementById('taskDescription').value,
    start: document.getElementById('taskStartDate').value,
    due: document.getElementById('taskDueDate').value,
    percent: document.getElementById('taskPercentComplete').value,
    priority: document.getElementById('taskPriority').value,
    parent: document.getElementById('taskParent').value,
    categories: taskCategoriesField.value,
    column: taskColumns[taskColumn.value]
});

const showFields = (fields) => {
    document.getElementById('taskTitle').value = fields.title;
    document.getElementById('taskDescription').value = fields.description;
    document.getElementById('taskStartDate').value = fields.start;
    document.getElementById('taskDueDate').value = fields.due;
    document.getElementById('taskPercentComplete').value = fields.percent;
    document.getElementById('taskPriority').value = fields.priority;
    document.getElementById('taskParent').value = fields.parent;
    taskCategoriesField.value = fields.categories;
    taskColumn.value = taskColumns.indexOf(fields.column);
    knownCategories = readCategories();
    shownStatus = fields.column.status;
};

const hideTaskModal = () => {
    const modal = bootstrap.Modal.getInstance(taskModal);
    // Bootstrap ignores the request while the dialog is still appearing
    taskModal.addEventListener('shown.bs.modal', () => modal.hide(), { once: true, signal: taskModalOpening.signal });
    modal.hide();
};

/* returns false when the user prefers not to replace the change of someone else */
const storeTask = async ({ id, calendarId, loaded, shown }) => {
    const fields = readFields();
    const newCalendarId = taskCalendar.value;

    if (!id) {
        const item = new JCAL.Todo();
        item.status = NEEDS_ACTION;
        item.percentComplete = 0;
        applyFields(item, fields, changedFields(toFields(item, taskColumns), fields), taskColumns);
        await items.create(newCalendarId, {type: 'task', format: 'jcal', item: item.data});
        return true;
    }

    const item = asTodo(await items.get(calendarId, id, { returnFormat: "jcal" }));
    const changed = changedFields(shown, fields);
    if (conflictingFields(changed, loaded, toFields(item, taskColumns), fields).length > 0
        && !confirm(i18n.getMessage('confirmOverwrite'))) return false;
    if (changed.includes('column') && !acceptCompletion(item, fields.column)) return false;

    applyFields(item, fields, changed, taskColumns);
    await items.update(calendarId, id, {format: 'jcal', item: item.data});
    if (calendarId !== newCalendarId) {
        await items.move(calendarId, id, newCalendarId);
    }
    return true;
};

const saveTask = async () => {
    const task = editedTask;
    if (!task) return;
    if (!taskForm.checkValidity()) {
        alert(i18n.getMessage('alertTask'));
        return;
    }

    // a second click must not save the task twice
    setEditedTask(null);
    // the dialog may be closed, or used for another task, before the answer
    const { signal } = taskModalOpening;
    let saved = false;
    try {
        saved = await storeTask(task);
    } catch (error) {
        notifyError(error);
    }
    if (signal.aborted) return;
    if (saved) {
        hideTaskModal();
    } else {
        setEditedTask(task);
    }
};

/* aborted as soon as the dialog is closed or used for another task */
let taskModalOpening = new AbortController();

const fillCategories = () => {
    document.getElementById('taskCategoriesDropdown').replaceChildren(...Array.from(getState().categories, name => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.textContent = name;
        a.target = '#';
        a.addEventListener('click', () => {
            const chosen = readCategories();
            if (!chosen.includes(name)) {
                taskCategoriesField.value = [...chosen, name].join(', ');
                syncTaskColumn();
            }
        });
        li.appendChild(a);
        return li;
    }));
};

const taskCalendar = document.getElementById('taskCalendar');

const queryTasks = (calendarId) => items.query({ type: 'task', returnFormat: 'jcal', calendarId });

const showParents = (tasks, parent) => {
    const parents = tasks.map(item => new Option(asTodo(item).summary, item.id));
    // deleted, or in another calendar: still shown, as it is kept
    if (parent && !parents.some(({ value }) => value === parent)) parents.push(new Option(parent, parent));
    document.getElementById('taskParent').replaceChildren(new Option(i18n.getMessage('noParentTask'), ''), ...parents);
};

/* the parent of a new task is one of the calendar it is created in */
const loadParents = async () => {
    if (!editedTask || editedTask.id) return;
    const { signal } = taskModalOpening;
    const calendarId = taskCalendar.value;
    showParents([], null);
    try {
        const tasks = await queryTasks(calendarId);
        if (!signal.aborted && taskCalendar.value === calendarId) showParents(tasks, null);
    } catch (error) {
        notifyError(error);
    }
};

const loadTask = async (id, calendarId, signal) => {
    const [todo, calendar, allCalendars, siblings] = await Promise.all([
        id ? items.get(calendarId, id, { returnFormat: "jcal" }).then(asTodo) : null,
        id ? calendars.get(calendarId) : null,
        calendars.query(getState().capability),
        id ? queryTasks(calendarId) : []
    ]);
    // closed, or opened again for another task, in the meantime
    if (signal.aborted) return;

    taskColumns = getState().columns;
    taskColumn.replaceChildren(...taskColumns.map(({ name }, index) => new Option(name, index)));
    const loaded = todo ? toFields(todo, taskColumns) : {
        title: '', description: '', start: '', due: '', percent: '0', priority: '0',
        parent: '', categories: '', column: taskColumns[0]
    };

    document.getElementById('taskModalColor').style.color = calendar?.color ?? 'currentColor';
    document.getElementById('taskModalLabel').textContent = todo ? todo.summary : i18n.getMessage("newTaskButton");

    taskCalendar.replaceChildren(...allCalendars.sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => {
        const option = new Option(name, id);
        option.style.color = 'red';
        return option;
    }));
    taskCalendar.value = calendarId;

    showParents(siblings.filter(item => item.id !== id), loaded.parent);
    fillCategories();
    showFields(loaded);
    // read again: fields may adapt their content, such as the ends of lines
    setEditedTask({ id, calendarId, loaded, shown: readFields() });
};

export const setupTaskDialog = (options) => {
    getState = options.getState;

    taskColumn.addEventListener('change', () => {
        const { status } = taskColumns[taskColumn.value];
        putInColumn(taskColumns[taskColumn.value], readCategories());
        // the last column stands for 100 %; otherwise the progress typed is kept
        if (status !== shownStatus && [status, shownStatus].includes(COMPLETED)) {
            document.getElementById('taskPercentComplete').value = status === COMPLETED ? 100 : 0;
        }
        shownStatus = status;
    });

    taskCalendar.addEventListener('change', loadParents);

    taskCategoriesField.addEventListener('change', syncTaskColumn);

    saveTaskButton.addEventListener('click', saveTask);

    taskModal.addEventListener('show.bs.modal', async (event) => {
        const { id = null, calendarId = null } = event.relatedTarget.dataset;
        taskModalOpening.abort();
        taskModalOpening = new AbortController();
        const { signal } = taskModalOpening;

        // nothing must remain from the previous task
        setEditedTask(null);
        taskForm.reset();
        document.getElementById('taskModalLabel').textContent = '';
        try {
            await loadTask(id, calendarId, signal);
        } catch (error) {
            if (signal.aborted) return;
            notifyError(error);
            hideTaskModal();
        }
    });

    taskModal.addEventListener('hidden.bs.modal', () => {
        taskModalOpening.abort();
        setEditedTask(null);
    });
};
