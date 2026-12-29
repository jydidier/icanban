/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_CATEGORY, matchesCategories, matchesPriority } from '../scripts/filter.js';
import { Todo } from '../scripts/jcal.js';

const task = (...properties) => new Todo(['vtodo', properties.map(([name, value]) => [name, {}, 'text', value]), []]);

test('an empty filter accepts every task', () => {
    for (const todo of [task(), task(['priority', 1], ['categories', 'home'])]) {
        assert.equal(matchesPriority(todo, {}) && matchesCategories(todo, {}), true);
    }
});

test('priorities are compared by level, a missing one being "none"', () => {
    assert.equal(matchesPriority(task(['priority', 3]), { priority: 1 }), true);
    assert.equal(matchesPriority(task(['priority', 5]), { priority: 1 }), false);
    assert.equal(matchesPriority(task(), { priority: 0 }), true);
});

test('one category in common is enough, and tasks without any can be chosen', () => {
    const todo = task(['categories', 'home'], ['categories', 'garden']);
    assert.equal(matchesCategories(todo, { categories: ['garden', 'work'] }), true);
    assert.equal(matchesCategories(todo, { categories: ['work', NO_CATEGORY] }), false);
    assert.equal(matchesCategories(task(), { categories: [NO_CATEGORY] }), true);
    assert.equal(matchesCategories(task(), { categories: ['work'] }), false);
    assert.equal(matchesCategories(task(), { categories: [] }), false);
});
