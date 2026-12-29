/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/** TODO Organize extension in a more modular way */

import './i18n.js';

import * as JCAL from './jcal.js';
import {
    COMPLETED, IN_PROCESS, NEEDS_ACTION, buildColumns, categoriesFor, findColumn, normalizeConfig, sameCategory
} from './columns.js';
import {
    applyFields, changedFields, conflictingFields, getParent, listCategories, priorityLevel, toFields
} from './taskedit.js';
import { setupColumnSettings } from './columnsettings.js';
import { renderDescription } from './description.js';
import { enableTouchDrag } from './touchdrag.js';
/* provided by each application, see docs/ARCHITECTURE.md */
import { calendars, items, i18n, storage, notifyError, setupPage } from '../platform/platform.js';

const mc = { calendars, items };

let filter = {};
let sort = null;
let capability = {};
let compact = {mode : false};
const categories = new Set();

/* default names of the columns */
const statusLabels = {
    [NEEDS_ACTION]: i18n.getMessage('needsActionStatus').trim(),
    [IN_PROCESS]: i18n.getMessage('inProcessStatus').trim(),
    [COMPLETED]: i18n.getMessage('completedStatus').trim()
};
let columnConfig = normalizeConfig();
let columns = [];       // those on the board
let shownConfig = null; // configuration they come from


/* HELPER FUNCTIONS */
const setStorage = storage.set;
const getStorage = storage.get;

const toArray = (value) => Array.isArray(value) ? value : (value ? [value] : []);

/* CONVERSION OF AN ITEM AS A TODO COMPONENT */

const asTodo = (item) => {
    if (item.formats){
        const cmp = new JCAL.Component(item.formats.jcal);
        return cmp.first('vtodo');
    }
    if (item.format === 'jcal') {
        const cmp = new JCAL.Component(item.item);
        return cmp.first('vtodo');
    }
    return null;
};

/* Identifier of the element showing a task. The prefix avoids those of the page,
   and the encoding any character with a meaning in a selector. */
const cardId = (calendarId, id) =>
    `task-${encodeURIComponent(`${calendarId}/${id}`).replaceAll("'", '%27')}`;

/* DRAG'N DROP SETUP */
let dragover = (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
}

const board = document.querySelector('.kanban-board');

/* puts a card in a column, then saves the matching status and categories */
let moveTask = async ({ id, calendarId }, list) => {
    const column = columns[list.dataset.column];
    /* necessary as an instant feedback for the user */
    list.appendChild(document.getElementById(cardId(calendarId, id)));
    try {
        let cmp = await mc.items.get(calendarId, id, { returnFormat: "jcal" });
        let jtodo = asTodo(cmp);
        if (findColumn(columns, jtodo) === column) {
            // nothing to save, but a subtask has to go back under its parent
            await refreshBoard();
            return;
        }
        // moving between two columns in process keeps the progress
        if (jtodo.status !== column.status) {
            jtodo.status = column.status;
            jtodo.percentComplete = column.status === COMPLETED ? 100 : 0;
            if (column.status !== COMPLETED) jtodo.completed = undefined;
        }
        jtodo.categories = categoriesFor(columns, column, jtodo.categories);
        await mc.items.update(calendarId, id, { format: "jcal", item: jtodo.data });
    } catch (error) {
        notifyError(error);
        await refreshBoard();
    }
};

/* handled by the board, since its columns may be replaced */
board.addEventListener('dragover', (event) => {
    if (event.target.closest('.kanban-board > *')) dragover(event);
});

board.addEventListener('drop', async (event) => {
    event.preventDefault();
    let list = event.target.closest('.kanban-board > *')?.querySelector('.kanban-list');
    let data = event.dataTransfer.getData("text/plain");
    if (list && data) {
        await moveTask(JSON.parse(data), list);
    }
});

enableTouchDrag(board, moveTask);


/* Compact mode setup */

const compactModeSwitch = document.getElementById('compactModeSwitch');

let toggleAllCollapse = function(status) {
    document.querySelectorAll('.card-text').forEach(node => {
        if (status) {
            node.classList.replace('collapse.show','collapse')
        } else {
            node.classList.replace('collapse','collapse.show');
        }
    });
}

if (compactModeSwitch) {
    compactModeSwitch.addEventListener('change', async (evt) => {
        let selfChecked = evt.target.checked;
        await setStorage("icanban-compact-mode", { mode: selfChecked });
        toggleAllCollapse(selfChecked);
    });
}


/* Modal setup for task edition */
const taskModal = document.getElementById('taskModal');
const saveTaskButton = document.getElementById('saveTask');
const taskColumn = document.getElementById('taskStatus');
const taskCategoriesField = document.getElementById('taskCategories');
let taskColumns = [];   // columns offered by the dialog

const readCategories = () => listCategories(taskCategoriesField.value);

/* The chosen column and the categories always agree in the dialog. */
let knownCategories = [];

const putInColumn = (column, taskCategories) => {
    taskColumn.value = taskColumns.indexOf(column);
    knownCategories = categoriesFor(taskColumns, column, taskCategories);
    taskCategoriesField.value = knownCategories.join(', ');
};

taskColumn.addEventListener('change', () => putInColumn(taskColumns[taskColumn.value], readCategories()));

const syncTaskColumn = () => {
    if (taskColumns[taskColumn.value]?.status !== IN_PROCESS) return;
    const typed = readCategories();
    // the category which has just been added wins over the one of the current column
    const added = typed.filter(category => !knownCategories.includes(category));
    const isAdded = ({ category }) => category && added.some(own => sameCategory(own, category));
    putInColumn(taskColumns.find(isAdded)
        ?? findColumn(taskColumns, { status: IN_PROCESS, categories: typed }), typed);
};
taskCategoriesField.addEventListener('change', syncTaskColumn);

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
    const newCalendarId = document.getElementById('taskCalendar').value;

    if (!id) {
        const item = new JCAL.Todo();
        item.status = fields.column.status;
        item.percentComplete = 0;
        applyFields(item, fields, changedFields(toFields(item, taskColumns), fields), taskColumns);
        await mc.items.create(newCalendarId, {type: 'task', format: 'jcal', item: item.data});
        return true;
    }

    const item = asTodo(await mc.items.get(calendarId, id, { returnFormat: "jcal" }));
    const changed = changedFields(shown, fields);
    if (conflictingFields(changed, loaded, toFields(item, taskColumns), fields).length > 0
        && !confirm(i18n.getMessage('confirmOverwrite'))) return false;

    applyFields(item, fields, changed, taskColumns);
    await mc.items.update(calendarId, id, {format: 'jcal', item: item.data});
    if (calendarId !== newCalendarId) {
        await mc.items.move(calendarId, id, newCalendarId);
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

saveTaskButton.addEventListener('click', saveTask);

/* aborted as soon as the dialog is closed or used for another task */
let taskModalOpening = new AbortController();

const fillCategories = () => {
    document.getElementById('taskCategoriesDropdown').replaceChildren(...Array.from(categories, name => {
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

const loadTask = async (id, calendarId, signal) => {
    const [todo, calendar, allCalendars, siblings] = await Promise.all([
        id ? mc.items.get(calendarId, id, { returnFormat: "jcal" }).then(asTodo) : null,
        id ? mc.calendars.get(calendarId) : null,
        mc.calendars.query(capability),
        id ? mc.items.query({ type: 'task', returnFormat: 'jcal', calendarId }) : []
    ]);
    // closed, or opened again for another task, in the meantime
    if (signal.aborted) return;

    taskColumns = columns;
    taskColumn.replaceChildren(...taskColumns.map(({ name }, index) => new Option(name, index)));
    const loaded = todo ? toFields(todo, taskColumns) : {
        title: '', description: '', start: '', due: '', percent: '0', priority: '0',
        parent: '', categories: '', column: taskColumns[0]
    };

    document.getElementById('taskModalColor').style.color = calendar?.color ?? 'black';
    document.getElementById('taskModalLabel').textContent = todo ? todo.summary : i18n.getMessage("newTaskButton");

    const calendarList = document.getElementById('taskCalendar');
    calendarList.replaceChildren(...allCalendars.sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => {
        const option = new Option(name, id);
        option.style.color = 'red';
        return option;
    }));
    calendarList.value = calendarId;

    const parents = siblings.filter(item => item.id !== id).map(item => new Option(asTodo(item).summary, item.id));
    // deleted, or in another calendar: still shown, as it is kept
    if (loaded.parent && !parents.some(({ value }) => value === loaded.parent)) {
        parents.push(new Option(loaded.parent, loaded.parent));
    }
    document.getElementById('taskParent').replaceChildren(new Option(i18n.getMessage("noParentTask"), ''), ...parents);

    fillCategories();
    showFields(loaded);
    // read again: fields may adapt their content, such as the ends of lines
    setEditedTask({ id, calendarId, loaded, shown: readFields() });
};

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

/* handling modal for filtering */
const filterModal = document.getElementById('filterModal');
const allCalendars = document.getElementById('allCalendars');
const applyFilterButton = document.getElementById('applyFilter');
const allPriorities = document.getElementById('allPriorities');
const allCategories = document.getElementById('allCategories');
const categoriesPlaceholder = document.getElementById('categoriesPlaceholder');

let populateCategories = () => {
    categoriesPlaceholder.textContent = "";
    let div = document.createElement('div');
    div.classList.add('form-check', 'form-check-inline');
    let input = document.createElement('input');
    input.classList.add('form-check-input');
    input.type = 'checkbox';
    input.id = 'categorie-_blank_';
    input.value = null;
    let label = document.createElement('label');
    label.classList.add('form-check-label');
    label.htmlFor = 'categorie-_blank_';
    label.textContent = i18n.getMessage('withoutAny');
    input.checked = filter.categories?.includes("");


    if (allCategories.checked) input.disabled = true;

    categoriesPlaceholder.appendChild(div);
    div.appendChild(input);
    div.appendChild(label);

    for(let c of categories) {
        div = document.createElement('div');
        div.classList.add('form-check', 'form-check-inline');

        input = document.createElement('input');
        input.classList.add('form-check-input');
        input.type = 'checkbox';
        input.id = `categorie-${c.toLowerCase()}`;
        input.value = c;
        if (filter.categories) {
            input.checked = filter.categories.includes(c);
        }

        label = document.createElement('label');
        label.classList.add('form-check-label');
        label.htmlFor = `categorie-${c.toLowerCase()}`;
        label.textContent = c;
    
        categoriesPlaceholder.appendChild(div);
        div.appendChild(input);
        div.appendChild(label);
    }
}


let populateCalendars = (calendars, filterList) => {
    filterList.replaceChildren(...calendars.sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name, color }) => {
        const filterItem = document.createElement('div');
        filterItem.className = 'form-check';
        const input = document.createElement('input');
        input.className = 'form-check-input';
        input.type = 'checkbox';
        input.id = `filter-${id}`;
        input.value = id;
        input.checked = filter.calendarId?.includes(id) ?? false;
        const label = document.createElement('label');
        label.className = 'form-check-label';
        label.htmlFor = input.id;
        const icon = document.createElement('i');
        icon.className = 'bi bi-circle-fill';
        icon.style.color = color;
        label.append(icon, ' ', name);
        filterItem.append(input, label);
        return filterItem;
    }));

    let checkboxesCal = document.querySelectorAll('#calendarList input');
    checkboxesCal.forEach(checkbox => {
        checkbox.disabled = allCalendars.checked;
    });
};

if (filterModal) {
    filterModal.addEventListener('show.bs.modal', async (event) => {
        let calendars = await mc.calendars.query(capability);
        let filterList = document.getElementById('calendarList');
        let allCalendars = document.getElementById('allCalendars');
        let calendarCapability = document.getElementById('calendarCapability');

        populateCalendars(calendars, filterList);   

        if (filter.calendarId && filter.calendarId.length > 0) {
            allCalendars.checked = false;
        }

        populateCategories();

        if (filter.categories !== undefined && filter.categories.length > 0) {
            allCategories.checked = false;
            for (let c of filter.categories) {
                let cat = document.querySelector(`#categoryPlaceholder input[value="${c}"]`);
                if (cat) cat.checked = true;
            }
        }

        if (filter.priority !== undefined) {
            allPriorities.checked = false;
            document.querySelector(`#priorityList input[value="${filter.priority}"]`).checked = true;
        }

        if (capability.tasksSupported) {
            calendarCapability.checked = true;
        } else {
            calendarCapability.checked = false;
        }

        calendarCapability.addEventListener('change', async (event) => {
            capability = event.target.checked ? {tasksSupported: true} : {};
            let calendars = await mc.calendars.query(capability);
            populateCalendars(calendars, filterList);
        });

        let checkboxesPrio = document.querySelectorAll('#priorityList input');
        checkboxesPrio.forEach(checkbox => {
            checkbox.disabled = allPriorities.checked;
        });

        let checkboxesCat = document.querySelectorAll('#categoriesPlaceholder input');
        checkboxesCat.forEach(checkbox => {
            checkbox.disabled = allCategories.checked;
        });

    });
}


if (applyFilterButton) {
    applyFilterButton.addEventListener('click', async (event) => {
        filter = {};
        let calendarList = document.getElementById('calendarList');
        let calendarIds = [];
        if (!allCalendars.checked) {
            calendarIds = Array.from(calendarList.querySelectorAll('input:checked')).map(input => input.value);
        }
        let priorityList = document.getElementById('priorityList');
        let priorities = [];
        if (!allPriorities.checked) {
            priorities = Array.from(priorityList.querySelectorAll('input:checked')).map(input => parseInt(input.value));
        }
        let categoryList = document.getElementById('categoryList');
        if (!allCategories.checked) {
            filter.categories = [];
            Array.from(categoriesPlaceholder.querySelectorAll('input:checked')).forEach(input => filter.categories.push(input.value));
        }

        if (calendarIds.length > 0) {
            filter.calendarId = calendarIds;
        }
        if (priorities.length > 0) {
            filter.priority = priorities[0];
        }

        let calendarCapability = document.getElementById('calendarCapability');
        capability = calendarCapability.checked ? {tasksSupported: true} : {};

        setStorage("icanban-capability", capability);
        setStorage("icanban-filter", filter);
        refreshBoard();
    });
}

if (allCalendars) {
    allCalendars.addEventListener('change', async (event) => {
        let checkboxes = document.querySelectorAll('#calendarList input');
        checkboxes.forEach(checkbox => {
            checkbox.disabled = event.target.checked;
        });
    });
}

if (allPriorities) {    
    allPriorities.addEventListener('change', async (event) => {
        let checkboxes = document.querySelectorAll('#priorityList input');
        checkboxes.forEach(checkbox => {
            checkbox.disabled = event.target.checked;
        });
    });
}

if (allCategories) {
    allCategories.addEventListener('change', async(event) => {
        let checkboxes = document.querySelectorAll("#categoriesPlaceholder input");
        checkboxes.forEach(checkbox => {
            checkbox.disabled = event.target.checked;
        });        
    })
}

/* handling modal for sorting */

const sortStrategies = {
    // priority values are inverted with 1 being the highest priority
    "priorityASort": (ai, bi) => {
        const a = asTodo(ai);
        const b = asTodo(bi); 
        a.priority = a.priority || 5; // none given is normal priority
        b.priority = b.priority || 5;
        return b.priority - a.priority;
    },
    "priorityDSort": (ai, bi) => {
        const a = asTodo(ai);
        const b = asTodo(bi);
        a.priority = a.priority || 5;
        b.priority = b.priority || 5;
        return a.priority - b.priority;
    },
    "percentCompleteASort": (ai, bi) => {
        const a = asTodo(ai);
        const b = asTodo(bi);
        return a.percentComplete - b.percentComplete;
    },
    "percentCompleteDSort": (ai, bi) => {
        const a = asTodo(ai);
        const b = asTodo(bi);
        return b.percentComplete - a.percentComplete;
    },
    "dueDateASort" : (ai, bi) => {
        const a = asTodo(ai);
        const b = asTodo(bi);
        return (new String(a.due || '')).localeCompare(b.due || '');
    },
    "dueDateDSort" : (ai, bi) => {
        const a = asTodo(ai);
        const b = asTodo(bi);
        return (new String(b.due || '')).localeCompare(a.due || '');
    }
}

const applySortButton = document.getElementById('applySort');

if (applySortButton) {
    applySortButton.addEventListener('click', async (event) => {
        let sortValue = Array.from(document.querySelectorAll('#sortList input')).find(input => input.checked).value;
        sort = (sortValue === "none") ? null : sortStrategies[sortValue];
        setStorage("icanban-sort", sortValue);
        refreshBoard();
    });
}

const sortModal = document.getElementById('sortModal');
if (sortModal) {
    sortModal.addEventListener('show.bs.modal', async (event) => {
        document.querySelectorAll('#sortList input').forEach(input => { input.checked = false; });
        if (sort) {
            let sortValue = Object.keys(sortStrategies).find(key => sortStrategies[key] === sort);
            document.getElementById(sortValue).checked = true;
        } else {
            document.getElementById('nonePriority').checked = true;
        }
    });
}

/* refresh button */
const refreshButton = document.getElementById('refreshButton');
if (refreshButton) {
    refreshButton.addEventListener('click', async (event) => {
        await refreshBoard();
    });
}

/* column settings */
setupColumnSettings({
    labels: statusLabels,
    getConfig: () => columnConfig,
    onSave: async (config) => {
        columnConfig = config;
        await setStorage("icanban-columns", config);
        await refreshBoard();
    }
});

/* Board setup */
const statusIcons = {
    [NEEDS_ACTION]: 'bi-hourglass-top',
    [IN_PROCESS]: 'bi-hourglass-split',
    [COMPLETED]: 'bi-hourglass-bottom'
};

const listOf = (todo) => board.children[columns.indexOf(findColumn(columns, todo))].querySelector('.kanban-list');

/* columns are only replaced when their configuration changes */
let setupColumns = () => {
    if (shownConfig === columnConfig) return;
    shownConfig = columnConfig;
    columns = buildColumns(columnConfig, statusLabels);
    const template = document.getElementById('columnTemplate');
    board.replaceChildren(...columns.map(({ status, name }, index) => {
        const column = template.content.cloneNode(true).children[0];
        column.querySelector('.column-icon').classList.add(statusIcons[status]);
        column.querySelector('.column-name').textContent = name;
        column.querySelector('.kanban-list').dataset.column = index;
        return column;
    }));
};

let clearBoard = () => {
    board.querySelectorAll('.kanban-list').forEach(list => { list.textContent = ""; });
};

let populateBoard = async () => {
    // filled again below, before filtering: every category has to remain available
    categories.clear();
    let items = (await mc.items.query(Object.assign({ type: "task", returnFormat: "jcal"}, filter))).filter(item => {
        if (filter.priority !== undefined && priorityLevel(asTodo(item).priority) !== filter.priority) {
            return false;
        }

        let todoCategories = asTodo(item).categories;
        if (todoCategories) {
            if (Array.isArray(todoCategories)) {
                todoCategories.forEach(cat => categories.add(cat));
            } else {
                categories.add(todoCategories);
            }
        }

        if (filter.categories !== undefined) {
            if (todoCategories === null && filter.categories.includes(""))
                return true; 
            
            if (!toArray(todoCategories).some(cat => filter.categories.includes(cat))) {
                return false;
            }
        }

        return true;
    });
    if (sort) {
        items.sort(sort);
    }
    
    let counts = columns.map(() => 0);

    let parentMap = new Map();    
    for(const element of items) {
        let todo = asTodo(element);

        // we need to filter out if element is already on the board
        const elementId = cardId(element.calendarId, element.id);
        if (document.getElementById(elementId) === null) {
            const template = document.getElementById('cardTemplate');
            const card = template.content.cloneNode(true).children[0];
            card.id = elementId;
            card.dataset.id = element.id;
            card.dataset.calendarId = element.calendarId;
            card.addEventListener("dragstart", (event) => {
                event.dataTransfer.setData("text/plain", JSON.stringify({id : element.id, calendarId: element.calendarId}));
                event.dataTransfer.dropEffect = "move";
            });
            let calendar = await mc.calendars.get(element.calendarId);

            card.querySelector('.card').style.borderColor = calendar.color;
            card.querySelector('.card-title').appendChild( 
                document.createTextNode(' ' + todo.summary + ' ')
            );

            if (todo.description) {
                card.querySelector('.card-text').append(renderDescription(todo.description));
                card.querySelector('.card-text').id = `collapse-${elementId}`;
                card.querySelector('.card-title').dataset.bsTarget = `#collapse-${elementId}`;
                card.querySelector('.card-icon').classList.add('bi-caret-down-square-fill');
                card.querySelector('.card-icon').style.color = `color-mix(in srgb, black 10%, ${calendar.color} 90%)`;
            } else {
                card.querySelector('.card-icon').classList.add('bi-circle-fill');
                card.querySelector('.card-icon').style.color = calendar.color;
            }



            let cardFooter = card.querySelector('.card-footer');
            if (todo.due) {
                let cardDueDate = document.createElement('span');
                cardDueDate.classList.add('bi-calendar-week-fill');
                cardFooter.appendChild(cardDueDate);
                cardFooter.appendChild(
                    document.createTextNode(
                        ` ${(new Date(todo.due)).toLocaleString()} `
                    )
                );
                /** TODO reevaluate how a task is indicated as completed (is 100% enough) */
                if (todo.status !== 'COMPLETED' && Date.now() > Date.parse(todo.due)) {
                    cardFooter.classList.add('text-danger');
                    cardFooter.style.fontWeight = 'bold';
                }
            } else {
                cardFooter.classList.add('text-muted');
            }
            /** TODO may not be need anymore -> filter out 0% and 100% instead of status*/
            if (todo.percentComplete && todo.status === "IN-PROCESS") {
                let cardPercent = document.createElement('span');
                cardPercent.classList.add('bi-graph-up');
                cardFooter.appendChild(cardPercent);
                cardFooter.appendChild(document.createTextNode(' '+todo.percentComplete + '% '));

                card.querySelector('.progress').hidden=false;
                let cardProgress = card.querySelector('.progress-bar');
                cardProgress.style.width=''+todo.percentComplete+'%';
                cardProgress.style.background=calendar.color;
            }
            if (todo.categories) {
                let cardCategories = document.createElement('span');
                cardCategories.classList.add('bi-tags-fill');
                cardFooter.appendChild(cardCategories);
                cardFooter.appendChild(
                    document.createTextNode(
                        ' '+
                        (Array.isArray(todo.categories)?
                            todo.categories.join(', '):
                            todo.categories)
                    )
                );
            }

            if (todo.priority) {
                let cardPriority = document.createElement('span');
                switch(priorityLevel(todo.priority)) {
                    case 1:
                        cardPriority.classList.add('bi-caret-up-fill');
                        cardPriority.style.color = 'red';
                        break;
                    case 9:
                        cardPriority.classList.add('bi-caret-down-fill');
                        cardPriority.style.color = 'green';
                        break;
                    default:
                        cardPriority.classList.add('bi-caret-right-fill');
                        cardPriority.style.color = 'black';
                }
                cardPriority.style.float = 'right';
                cardFooter.appendChild(cardPriority);
            }

            let cardActionEdit = card.querySelector('.bi-pencil-fill');
            cardActionEdit.dataset.id = element.id;
            cardActionEdit.dataset.calendarId = element.calendarId;

            let cardActionDelete = card.querySelector('.bi-trash3-fill');
            cardActionDelete.dataset.id = element.id;
            cardActionDelete.dataset.calendarId = element.calendarId;
            cardActionDelete.addEventListener('click', async (event) => {
                confirm(i18n.getMessage("confirmDeletionMessage")) &&
                    await mc.items.remove(event.target.dataset.calendarId, event.target.dataset.id);
            });

            counts[columns.indexOf(findColumn(columns, todo))] += 1;

            // elements may not be in the DOM yet
            const parent = getParent(todo);
            if (parent) {
                console.log("added to parent map", todo);
                // normally in the same calendar
                const parents = items.filter(({ id }) => id === parent);
                const { calendarId } = parents.find(item => item.calendarId === element.calendarId)
                    ?? parents[0] ?? element;
                parentMap.set(elementId, {parent: cardId(calendarId, parent), isKnown: parents.length > 0, card, todo});
            } else {
                listOf(todo).appendChild(card);
            }
        }
    }

    // not good yet
    let oldSize = parentMap.size + 1;
    while (parentMap.size > 0 && oldSize > parentMap.size) {
        oldSize = parentMap.size;
        parentMap.forEach((value,key) => {      
            console.log("trying to add", value);      
            let parent = document.getElementById(value.parent);
            if (parent) {
                parent.querySelector('.card-children').appendChild(value.card);
                parent.querySelector('.bi-plus-square-fill').hidden = false;
                parent.querySelector('.bi-plus-square-fill').dataset.bsTarget = `#${value.parent} .card-children`;
                parentMap.delete(key);
            } else {
                console.log("failed to add", value);    
                // we have to check if the requested element is in the item list
                if (!value.isKnown) {
                    listOf(value.todo).appendChild(value.card);
                    parentMap.delete(key);
                }
            }
        });
    }

    board.querySelectorAll('.column-count').forEach((badge, index) => { badge.textContent = counts[index]; });
    toggleAllCollapse(compact.mode);
};

let inRefresh = false;
let refreshAgain = false;

let refreshBoard = async () => {
    // a change occurring during a refresh may not be part of it
    refreshAgain = true;
    if (inRefresh) return;
    inRefresh = true;
    try {
        while (refreshAgain) {
            refreshAgain = false;
            setupColumns();
            clearBoard();
            await populateBoard();
        }
    } catch (error) {
        notifyError(error);
    } finally {
        inRefresh = false;
    }
};


let filterPrefs = {};
let sortPrefs = {};

filterPrefs = await getStorage("icanban-filter") ?? {};
sortPrefs = await getStorage("icanban-sort") ?? {};
columnConfig = normalizeConfig(await getStorage("icanban-columns"));
capability = await getStorage("icanban-capability") ?? {};
compact = await getStorage("icanban-compact-mode") ?? {mode: false};

if (filterPrefs) {
    filter = filterPrefs
} 
if (sortPrefs) {
    sort = (sortPrefs === "none") ? null : sortStrategies[sortPrefs];   
}

if (compactModeSwitch) {
    compactModeSwitch.checked = compact.mode;
}

await setupPage?.();

for (const source of [mc.items, mc.calendars]) {
    source.onCreated.addListener(refreshBoard);
    source.onUpdated.addListener(refreshBoard);
    source.onRemoved.addListener(refreshBoard);
}

await refreshBoard();
