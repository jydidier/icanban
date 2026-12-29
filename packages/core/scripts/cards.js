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
import { isRecurring, priorityLevel } from './taskedit.js';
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
    5: ['bi-caret-right-fill', 'currentColor'],
    9: ['bi-caret-down-fill', 'green']
};

const getDescription = (card) => card.querySelector('.card-text');

const showDescription = (card, todo, color) => {
    const icon = card.querySelector('.card-icon');
    if (!todo.description?.trim()) {
        icon.classList.add('bi-circle-fill');
        icon.style.color = color;
        return;
    }
    const text = getDescription(card);
    text.append(renderDescription(todo.description));
    text.id = `collapse-${card.id}`;
    // not a real button: in Firefox, a card could not be dragged by it
    const title = card.querySelector('.card-title');
    title.role = 'button';
    title.tabIndex = 0;
    title.setAttribute('aria-controls', text.id);
    Object.assign(title.dataset, { bsToggle: 'collapse', bsTarget: `#${text.id}` });
    title.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        title.click();
    });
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

    for (const button of card.querySelectorAll('.card-action')) {
        button.ariaLabel = `${button.title}: ${todo.summary}`;
    }
    // read by the dialog of the task
    Object.assign(card.querySelector('.bi-pencil-fill').dataset, { id, calendarId });
    card.querySelector('.bi-trash3-fill').addEventListener('click', onRemove);
    return card;
};

/* same state as the one Bootstrap gives when the user clicks */
const setUnfolded = (panel, button, isUnfolded) => {
    panel.classList.toggle('show', isUnfolded);
    button.ariaExpanded = String(isUnfolded);
};

export const unfoldDescription = (card, isUnfolded) => {
    const text = getDescription(card);
    // without identifier, there is no description to unfold
    if (text.id) setUnfolded(text, card.querySelector('.card-title'), isUnfolded);
};

const getSubtasks = (card) => [card.querySelector('.card-children'), card.querySelector('.bi-plus-square-fill')];

/** Gives a card what the user had unfolded in the one it replaces. */
export const copyFolding = (from, to) => {
    // a new description is shown like the other ones
    if (getDescription(from).id) unfoldDescription(to, getDescription(from).classList.contains('show'));
    setUnfolded(...getSubtasks(to), getSubtasks(from)[0].classList.contains('show'));
};

/** Changes the cards of an element. Those already in their place are not touched. */
export const setCards = (container, cards) => {
    const wanted = new Set(cards);
    Array.from(container.children).forEach(card => { if (!wanted.has(card)) card.remove(); });
    cards.forEach((card, index) => {
        const current = container.children[index] ?? null;
        if (current !== card) container.insertBefore(card, current);
    });
};

/** Puts subtasks in the card of their parent. */
export const setSubtasks = (card, cards) => {
    const [container, button] = getSubtasks(card);
    setCards(container, cards);
    button.hidden = cards.length === 0;
    button.dataset.bsTarget = `#${card.id} > .card-children`;
};
