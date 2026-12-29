/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Todo } from '../scripts/jcal.js';
import { arrangeTasks } from '../scripts/subtasks.js';

const task = (id, parent, calendarId = 'a') => ({
    item: { id, calendarId },
    todo: new Todo(['vtodo', parent ? [['related-to', {}, 'text', parent]] : [], []])
});

/* tree as nested arrays: [id, ...subtasks] */
const arrange = (...entries) => {
    const { roots, childrenOf } = arrangeTasks(entries);
    const show = (entry) => [`${entry.item.calendarId}:${entry.item.id}`, ...childrenOf.get(entry).map(show)];
    return roots.map(show);
};

test('subtasks go under their parent, whatever the order', () => {
    assert.deepEqual(arrange(task('3', '2'), task('2', '1'), task('1'), task('4', '1')),
        [['a:1', ['a:2', ['a:3']], ['a:4']]]);
});

test('a task whose parent is not shown is at the top', () => {
    assert.deepEqual(arrange(task('1', 'elsewhere')), [['a:1']]);
});

test('the parent is first searched in the same calendar', () => {
    assert.deepEqual(arrange(task('1', '', 'a'), task('1', '', 'b'), task('2', '1', 'b'), task('3', '1', 'c')),
        [['a:1', ['c:3']], ['b:1', ['b:2']]]);
});

test('tasks which are their own ancestors remain shown', () => {
    assert.deepEqual(arrange(task('1', '2'), task('2', '1'), task('3', '3'), task('4', '1')),
        [['a:1', ['a:2'], ['a:4']], ['a:3']]);
});
