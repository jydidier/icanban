/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Orders of the tasks offered by the board. They must not modify the tasks. */

import { toDate } from './dates.js';

const byDueDate = (a, b) => (a.due ? toDate(a.due).getTime() : 0) - (b.due ? toDate(b.due).getTime() : 0);
const byPercent = (a, b) => a.percentComplete - b.percentComplete;
// from the lowest one: 1 is the highest priority, and none given is the normal one
const byPriority = (a, b) => (b.priority || 5) - (a.priority || 5);

const reverse = (compare) => (a, b) => compare(b, a);

/** Comparisons of two tasks, by the value of the choice in the dialog. */
export const sortStrategies = {
    dueDateASort: byDueDate,
    dueDateDSort: reverse(byDueDate),
    priorityASort: byPriority,
    priorityDSort: reverse(byPriority),
    percentCompleteASort: byPercent,
    percentCompleteDSort: reverse(byPercent)
};
