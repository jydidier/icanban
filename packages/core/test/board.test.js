/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Todo } from '../scripts/jcal.js';
import { buildColumns } from '../scripts/columns.js';
import { isOverdue, toDate } from '../scripts/dates.js';
import { sortStrategies } from '../scripts/sort.js';
import { applyFields, changedFields, isRecurring, setStatus, toFields } from '../scripts/taskedit.js';

const task = (...properties) => new Todo(['vtodo', properties.map(([name, value, type = 'text']) => [name, {}, type, value]), []]);

test('an all-day date is the same day everywhere, and lasts until its end', () => {
    assert.deepEqual(toDate('2026-12-30'), new Date(2026, 11, 30));
    assert.equal(isOverdue('2026-12-30', new Date(2026, 11, 30, 23, 59).getTime()), false);
    assert.equal(isOverdue('2026-12-30', new Date(2026, 11, 31, 0, 0).getTime()), true);
    assert.equal(isOverdue('2026-12-30T10:00:00Z', Date.parse('2026-12-30T10:00:01Z')), true);
});

test('sorting orders the tasks without modifying them', () => {
    const tasks = [task(['uid', 'low'], ['priority', 9]), task(['uid', 'none']), task(['uid', 'high'], ['priority', 1])];
    const before = JSON.stringify(tasks.map(({ data }) => data));
    const order = (name) => tasks.toSorted(sortStrategies[name]).map(({ uid }) => uid);
    assert.deepEqual(order('priorityDSort'), ['high', 'none', 'low']);
    assert.deepEqual(order('priorityASort'), ['low', 'none', 'high']);
    assert.equal(JSON.stringify(tasks.map(({ data }) => data)), before);

    const dated = [task(['uid', 'b'], ['due', '2026-12-31']), task(['uid', 'a'], ['due', '2026-12-30T10:00:00Z']), task(['uid', 'none'])];
    assert.deepEqual(dated.toSorted(sortStrategies.dueDateASort).map(({ uid }) => uid), ['none', 'a', 'b']);
});

test('the progress and the completion date follow the status', () => {
    const todo = task(['status', 'IN-PROCESS'], ['percent-complete', 40]);
    setStatus(todo, 'IN-PROCESS');
    assert.equal(todo.percentComplete, 40);
    setStatus(todo, 'COMPLETED');
    assert.equal(todo.percentComplete, 100);
    assert.match(todo.completed, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    setStatus(todo, 'NEEDS-ACTION');
    assert.deepEqual([todo.percentComplete, todo.completed], [0, null]);
});

test('the dialog completes a task whatever its percentage', () => {
    const columns = buildColumns({}, {});
    const todo = task(['status', 'NEEDS-ACTION']);
    const before = toFields(todo, columns);
    const after = { ...before, column: columns.at(-1), percent: '30' };
    applyFields(todo, after, changedFields(before, after), columns);
    assert.deepEqual([todo.status, todo.percentComplete], ['COMPLETED', 100]);
});

test('the dialog keeps the progress it shows when the column changes', () => {
    const columns = buildColumns({}, {});
    const todo = task(['status', 'NEEDS-ACTION'], ['percent-complete', 40]);
    const before = toFields(todo, columns);
    const after = { ...before, column: columns[1] };
    applyFields(todo, after, changedFields(before, after), columns);
    assert.deepEqual([todo.status, todo.percentComplete], ['IN-PROCESS', 40]);
});

test('an all-day date remains so with another day', () => {
    const columns = buildColumns({}, {});
    const move = (due) => {
        const todo = task(['due', '2026-12-30', 'date']);
        const before = toFields(todo, columns);
        applyFields(todo, { ...before, due }, ['due'], columns);
        return todo.data[1].at(-1).slice(2);
    };
    assert.deepEqual(move('2026-12-31T00:00'), ['date', '2026-12-31']);
    assert.equal(move('2026-12-31T09:00')[0], 'date-time');
});

test('recurring tasks are recognised', () => {
    assert.equal(isRecurring(task(['rrule', { freq: 'WEEKLY' }, 'recur'])), true);
    assert.equal(isRecurring(task(['summary', 'once'])), false);
});
