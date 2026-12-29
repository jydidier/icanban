/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Dialog choosing the tasks shown by the board, see filter.js. */

import { NO_CATEGORY } from './filter.js';
import { calendars, i18n } from '../platform/platform.js';

const element = (id) => document.getElementById(id);

/* a switch accepting everything disables the choices next to it */
const groups = [
    { all: element('allCalendars'), list: element('calendarList') },
    { all: element('allPriorities'), list: element('priorityList') },
    { all: element('allCategories'), list: element('categoriesPlaceholder') }
];
const [calendarGroup, priorityGroup, categoryGroup] = groups;

const updateGroup = ({ all, list }) => {
    list.querySelectorAll('input').forEach(input => { input.disabled = all.checked; });
};

/* undefined when everything is accepted */
const readGroup = ({ all, list }) =>
    all.checked ? undefined : Array.from(list.querySelectorAll('input:checked'), input => input.value);

const createChoice = ({ id, value, checked, content, inline = false }) => {
    const choice = document.createElement('div');
    choice.className = inline ? 'form-check form-check-inline' : 'form-check';
    const input = document.createElement('input');
    input.className = 'form-check-input';
    input.type = 'checkbox';
    input.id = id;
    input.value = value;
    input.checked = checked;
    const label = document.createElement('label');
    label.className = 'form-check-label';
    label.htmlFor = id;
    label.append(...content);
    choice.append(input, label);
    return choice;
};

const showCalendars = async (capability, chosen = []) => {
    const found = await calendars.query(capability);
    calendarGroup.list.replaceChildren(...found.sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name, color }) => {
        const icon = document.createElement('i');
        icon.className = 'bi bi-circle-fill';
        icon.style.color = color;
        return createChoice({ id: `filter-${id}`, value: id, checked: chosen.includes(id), content: [icon, ' ', name] });
    }));
    updateGroup(calendarGroup);
};

const showCategories = (names, chosen = []) => {
    const choices = [[NO_CATEGORY, i18n.getMessage('withoutAny')], ...Array.from(names, name => [name, name])];
    categoryGroup.list.replaceChildren(...choices.map(([value, label], index) => createChoice({
        id: `categorie-${index}`, value, checked: chosen.includes(value), content: [label], inline: true
    })));
};

const readCapability = () => element('calendarCapability').checked ? { tasksSupported: true } : {};

/**
 * getState returns { filter, capability, categories }; onApply receives the
 * chosen { filter, capability }.
 */
export const setupFilterDialog = ({ getState, onApply }) => {
    let shown = {};

    element('filterModal').addEventListener('show.bs.modal', async () => {
        const { filter, capability, categories } = getState();
        shown = filter;
        element('calendarCapability').checked = Boolean(capability.tasksSupported);
        calendarGroup.all.checked = !filter.calendarId?.length;
        priorityGroup.all.checked = filter.priority === undefined;
        categoryGroup.all.checked = filter.categories === undefined;

        priorityGroup.list.querySelectorAll('input').forEach(input => {
            input.checked = Number(input.value) === filter.priority;
        });
        showCategories(categories, filter.categories);
        groups.forEach(updateGroup);
        await showCalendars(capability, filter.calendarId);
    });

    groups.forEach(group => group.all.addEventListener('change', () => updateGroup(group)));
    element('calendarCapability').addEventListener('change', () => showCalendars(readCapability(), shown.calendarId));

    element('applyFilter').addEventListener('click', () => {
        const filter = {};
        const calendarIds = readGroup(calendarGroup);
        const [priority] = readGroup(priorityGroup) ?? [];
        const categories = readGroup(categoryGroup);
        if (calendarIds?.length) filter.calendarId = calendarIds;
        if (priority !== undefined) filter.priority = Number(priority);
        if (categories) filter.categories = categories;
        onApply({ filter, capability: readCapability() });
    });
};
