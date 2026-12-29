/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Todo } from '../scripts/jcal.js';
import { buildColumns } from '../scripts/columns.js';
import { applyFields, changedFields, conflictingFields, getParent, priorityLevel, toFields } from '../scripts/taskedit.js';

const columns = buildColumns({ inProcess: [{ category: 'Doing' }, { category: 'Review' }] },
    { 'NEEDS-ACTION': 'Todo', 'IN-PROCESS': 'Doing', 'COMPLETED': 'Done' });
const [backlog, doing, review, done] = columns;
const task = (...properties) => new Todo(['vtodo', properties.map(p => p.length === 2 ? [p[0], {}, 'text', p[1]] : p), []]);
const edit = (todo, changes) => {
    const before = toFields(todo, columns);
    const after = { ...before, ...changes };
    applyFields(todo, after, changedFields(before, after), columns);
    return todo;
};

test('only the changed fields are written', () => {
    const todo = task(['summary', 'a'], ['priority', 3], ['related-to', 'gone'],
        ['due', { tzid: 'Europe/Paris' }, 'date-time', '2027-01-15T10:00:00']);
    const expected = structuredClone(todo.data[1]);
    expected[0][3] = 'b';
    assert.deepEqual(edit(todo, { title: 'b' }).data[1], expected);
});

test('missing values have a default in the dialog, and are not written', () => {
    const todo = task(['summary', 'a']);
    const { percent, priority, description, column } = toFields(todo, columns);
    assert.deepEqual([percent, priority, description, column], ['0', '0', '', backlog]);
    assert.equal(edit(todo, { title: 'b' }).data[1].length, 1);
});

test('priorities are grouped in the levels of the dialog', () => {
    assert.deepEqual([null, 0, 1, 4, 5, 6, 9].map(priorityLevel), [0, 0, 1, 1, 5, 9, 9]);
    assert.equal(edit(task(['priority', 3]), { priority: '9' }).priority, 9);
});

test('changing the parent keeps the other relations', () => {
    const sibling = ['related-to', { reltype: 'SIBLING' }, 'text', 's'];
    const todo = task(sibling, ['related-to', 'p']);
    assert.equal(getParent(todo), 'p');
    assert.equal(getParent(edit(todo, { parent: 'q' })), 'q');
    assert.equal(getParent(edit(todo, { parent: '' })), '');
    assert.deepEqual(todo.data[1], [sibling]);
});

test('dates are changed or removed, without their former time zone', () => {
    const due = ['due', { tzid: 'Europe/Paris' }, 'date-time', '2027-01-15T10:00:00'];
    const [property] = edit(task(due), { due: '2027-02-01T08:30' }).data[1];
    assert.deepEqual(property, ['due', {}, 'date-time', new Date('2027-02-01T08:30').toISOString().replace('.000', '')]);
    assert.deepEqual(edit(task(due), { due: '' }).data[1], []);
});

test('the column gives the status and the category', () => {
    const todo = task(['status', 'IN-PROCESS'], ['categories', 'home'], ['categories', 'Doing']);
    edit(todo, { column: review });
    assert.deepEqual([todo.status, todo.categories], ['IN-PROCESS', ['home', 'Review']]);
    edit(todo, { column: done, categories: 'home, work' });
    assert.deepEqual([todo.status, todo.categories], ['COMPLETED', ['home', 'work']]);
});

test('saving gives its category to a task in process, and leaves the others', () => {
    assert.equal(edit(task(['status', 'IN-PROCESS']), { title: 'b' }).categories, 'Doing');
    const both = task(['status', 'IN-PROCESS'], ['categories', 'Doing'], ['categories', 'Review']);
    assert.deepEqual(edit(both, { title: 'b' }).categories, ['Doing', 'Review']);
    const cancelled = task(['status', 'CANCELLED']);
    assert.equal(edit(cancelled, { title: 'b' }).status, 'CANCELLED');
});

test('there is a conflict when both sides changed the same field differently', () => {
    const loaded = { title: 'a', description: 'x', column: doing };
    const fields = { title: 'mine', description: 'x', column: doing };
    const changed = changedFields(loaded, fields);
    const check = (stored) => conflictingFields(changed, loaded, { ...loaded, ...stored }, fields);
    assert.deepEqual(check({ description: 'theirs', column: review }), []);
    assert.deepEqual(check({ title: 'mine' }), []);
    assert.deepEqual(check({ title: 'theirs' }), ['title']);
});
