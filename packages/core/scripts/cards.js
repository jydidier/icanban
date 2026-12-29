/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Card of a task on the board. */

import { COMPLETED, IN_PROCESS } from './columns.js';
import { formatDate, isOverdue } from './dates.js';
import { renderDescription } from './description.js';
import { getCategories } from './filter.js';
import { getParent, isRecurring, priorityLevel } from './taskedit.js';
import { i18n } from '../platform/platform.js';

/** Type of the data of a dragged card: anything else dropped on the board is ignored. */
export const CARD_TYPE = 'application/x-icanban-task';

/**
 * Identifier of the element showing a task. The prefix avoids those of the page,
 * and the encoding any character with a meaning in a selector.
 */
export const cardId = (calendarId, id) =>
    `task-${encodeURIComponent(`${calendarId}/${id}`).replaceAll("'", '%27')}`;

const createIcon = (name) => {
    const icon = document.createElement('span');
    icon.className = name;
    return icon;
};

const PRIORITIES = {
    1: ['bi-caret-up-fill', 'red'],
    5: ['bi-caret-right-fill', 'black'],
    9: ['bi-caret-down-fill', 'green']
};

const showDescription = (card, todo, color) => {
    const icon = card.querySelector('.card-icon');
    if (!todo.description) {
        icon.classList.add('bi-circle-fill');
        icon.style.color = color;
        return;
    }
    const text = card.querySelector('.card-text');
    text.append(renderDescription(todo.description));
    text.id = `collapse-${card.id}`;
    card.querySelector('.card-title').dataset.bsTarget = `#${text.id}`;
    icon.classList.add('bi-caret-down-square-fill');
    icon.style.color = `color-mix(in srgb, black 10%, ${color} 90%)`;
};

const showDue = (footer, todo) => {
    if (!todo.due) {
        footer.classList.add('text-muted');
        return;
    }
    footer.append(createIcon('bi-calendar-week-fill'), ` ${formatDate(todo.due)} `);
    if (todo.status !== COMPLETED && isOverdue(todo.due)) {
        footer.classList.add('text-danger');
        footer.style.fontWeight = 'bold';
    }
};

const showProgress = (card, footer, todo, color) => {
    if (!todo.percentComplete || todo.status !== IN_PROCESS) return;
    footer.append(createIcon('bi-graph-up'), ` ${todo.percentComplete}% `);
    card.querySelector('.progress').hidden = false;
    const bar = card.querySelector('.progress-bar');
    bar.style.width = `${todo.percentComplete}%`;
    bar.style.background = color;
};

const showPriority = (footer, todo) => {
    if (!todo.priority) return;
    const [name, color] = PRIORITIES[priorityLevel(todo.priority)];
    const icon = createIcon(name);
    icon.style.color = color;
    icon.style.float = 'right';
    footer.append(icon);
};

/** item: { id, calendarId }; onRemove is called when the user asks to delete the task. */
export const createCard = ({ id, calendarId }, todo, { color }, onRemove) => {
    const card = document.getElementById('cardTemplate').content.cloneNode(true).children[0];
    card.id = cardId(calendarId, id);
    Object.assign(card.dataset, { id, calendarId });
    card.addEventListener('dragstart', ({ dataTransfer }) => {
        dataTransfer.setData(CARD_TYPE, JSON.stringify({ id, calendarId }));
        dataTransfer.dropEffect = 'move';
    });

    card.querySelector('.card').style.borderColor = color;
    card.querySelector('.card-title').append(` ${todo.summary} `);
    showDescription(card, todo, color);

    const footer = card.querySelector('.card-footer');
    showDue(footer, todo);
    if (isRecurring(todo)) {
        const icon = createIcon('bi-arrow-repeat');
        icon.title = i18n.getMessage('recurringTask');
        footer.append(icon, ' ');
    }
    showProgress(card, footer, todo, color);
    const categories = getCategories(todo);
    if (categories.length > 0) footer.append(createIcon('bi-tags-fill'), ` ${categories.join(', ')}`);
    showPriority(footer, todo);

    // read by the dialog of the task
    Object.assign(card.querySelector('.bi-pencil-fill').dataset, { id, calendarId });
    card.querySelector('.bi-trash3-fill').addEventListener('click', onRemove);
    return card;
};

const addChild = (parent, card) => {
    const unfold = parent.querySelector('.bi-plus-square-fill');
    parent.querySelector('.card-children').append(card);
    unfold.hidden = false;
    unfold.dataset.bsTarget = `#${parent.id} .card-children`;
};

/**
 * Puts the subtasks in the card of their parent, and the other tasks where
 * addToColumn(card, todo) does. entries: Map of card id -> { item, todo, card }.
 */
export const placeCards = (entries, addToColumn) => {
    // normally in the same calendar
    const findParent = ({ item, todo }) => {
        const id = getParent(todo);
        if (!id) return null;
        return entries.get(cardId(item.calendarId, id))
            ?? Array.from(entries.values()).find(entry => entry.item.id === id) ?? null;
    };

    const placed = new Set();
    const place = (entry) => {
        placed.add(entry);
        addToColumn(entry.card, entry.todo);
    };

    let waiting = [];
    for (const entry of entries.values()) {
        const parent = findParent(entry);
        if (parent) waiting.push({ entry, parent });
        else place(entry);
    }
    while (waiting.length > 0) {
        const { length } = waiting;
        waiting = waiting.filter(({ entry, parent }) => {
            if (!placed.has(parent)) return true; // its parent may come later
            placed.add(entry);
            addChild(parent.card, entry.card);
            return false;
        });
        // only tasks which are their own ancestors are left: start with any of them
        if (waiting.length === length) place(waiting.shift().entry);
    }
};
