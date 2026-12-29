/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Dialog choosing the order of the tasks, see sort.js. */

/** The order is the name of a strategy, or "none". */
export const setupSortDialog = ({ getOrder, onApply }) => {
    const choices = Array.from(document.querySelectorAll('#sortList input'));

    document.getElementById('sortModal').addEventListener('show.bs.modal', () => {
        choices.forEach(input => { input.checked = input.value === getOrder(); });
    });

    document.getElementById('applySort').addEventListener('click', () => {
        onApply(choices.find(input => input.checked).value);
    });
};
