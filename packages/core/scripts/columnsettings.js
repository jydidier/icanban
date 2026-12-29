/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Dialog in which the columns of the board are configured. */

import { COMPLETED, IN_PROCESS, NEEDS_ACTION, normalizeConfig, sameCategory } from './columns.js';
import { i18n } from '../platform/platform.js';

export const setupColumnSettings = ({ labels, getConfig, onSave }) => {
    const modal = document.getElementById('columnsModal');
    const form = document.getElementById('columnsForm');
    const rows = document.getElementById('inProcessColumns');
    const needsAction = document.getElementById('needsActionName');
    const completed = document.getElementById('completedName');
    const template = document.getElementById('columnRowTemplate');

    document.getElementById('needsActionNameLabel').textContent = labels[NEEDS_ACTION];
    document.getElementById('inProcessLabel').textContent = labels[IN_PROCESS];
    document.getElementById('completedNameLabel').textContent = labels[COMPLETED];
    needsAction.placeholder = labels[NEEDS_ACTION];
    completed.placeholder = labels[COMPLETED];

    const nameOf = (row) => row.querySelector('.column-name-input');
    const categoryOf = (row) => row.querySelector('.column-category-input');

    const updateRows = () => {
        Array.from(rows.children).forEach((row, index, { length }) => {
            row.querySelector('[data-action="up"]').disabled = index === 0;
            row.querySelector('[data-action="down"]').disabled = index === length - 1;
            row.querySelector('[data-action="remove"]').disabled = length === 1;
            nameOf(row).placeholder = index === 0 ? labels[IN_PROCESS] : '';
            categoryOf(row).setCustomValidity('');
        });
    };

    const addRow = ({ name, category }) => {
        const row = template.content.cloneNode(true).children[0];
        nameOf(row).value = name;
        categoryOf(row).value = category;
        rows.append(row);
        updateRows();
        return row;
    };

    document.getElementById('addColumn').addEventListener('click', () => {
        const row = addRow({ name: '', category: '' });
        // The category of a new column is its name, until told otherwise. This
        // is not done for existing ones: renaming them must not lose their tasks.
        let previous = '';
        nameOf(row).addEventListener('input', ({ target }) => {
            if (categoryOf(row).value === previous) categoryOf(row).value = target.value;
            previous = target.value;
        });
        nameOf(row).focus();
    });

    rows.addEventListener('click', (event) => {
        const row = event.target.closest('.column-row');
        switch (event.target.closest('[data-action]')?.dataset.action) {
            case 'up': row.previousElementSibling?.before(row); break;
            case 'down': row.nextElementSibling?.after(row); break;
            case 'remove': row.remove(); break;
            default: return;
        }
        updateRows();
    });

    // an error may be solved by changing any of the rows
    form.addEventListener('input', updateRows);

    const validate = () => {
        const inputs = Array.from(rows.children, categoryOf);
        inputs.forEach((input, index) => {
            const category = input.value.trim();
            let error = '';
            if (!category && index > 0) error = 'columnCategoryRequired';
            else if (category.includes(',')) error = 'columnCategoryComma';
            else if (category && inputs.slice(0, index).some(other => sameCategory(other.value.trim(), category))) {
                error = 'columnCategoryDuplicate';
            }
            input.setCustomValidity(error && i18n.getMessage(error));
        });
        return form.reportValidity();
    };

    modal.addEventListener('show.bs.modal', () => {
        const config = getConfig();
        needsAction.value = config.needsAction;
        completed.value = config.completed;
        rows.textContent = '';
        config.inProcess.forEach(addRow);
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!validate()) return;
        bootstrap.Modal.getInstance(modal).hide();
        await onSave(normalizeConfig({
            needsAction: needsAction.value,
            completed: completed.value,
            inProcess: Array.from(rows.children, row => ({ name: nameOf(row).value, category: categoryOf(row).value }))
        }));
    });
};
