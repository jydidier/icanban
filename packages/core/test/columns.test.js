/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildColumns, categoriesFor, findColumn } from '../scripts/columns.js';

const labels = { 'NEEDS-ACTION': 'Needs action', 'IN-PROCESS': 'In process', 'COMPLETED': 'Completed' };
const development = {
    needsAction: 'Backlog',
    inProcess: [{ name: 'Doing', category: 'Doing' }, { name: 'To review', category: 'Review' }],
    completed: 'Done'
};
const columns = buildColumns(development, labels);
const nameFor = (status, categories) => findColumn(columns, { status, categories }).name;

test('without configuration, there is one column per status', () => {
    for (const config of [undefined, {}, { inProcess: 'nonsense' }, { inProcess: [null] }]) {
        assert.deepEqual(buildColumns(config, labels).map(({ name }) => name), Object.values(labels));
    }
});

test('columns follow the configuration', () => {
    assert.deepEqual(columns.map(({ status, name }) => [status, name]), [
        ['NEEDS-ACTION', 'Backlog'], ['IN-PROCESS', 'Doing'], ['IN-PROCESS', 'To review'], ['COMPLETED', 'Done']
    ]);
});

test('columns which cannot be told apart are ignored', () => {
    const inProcess = [{ name: 'A' }, { name: 'B' }, { name: 'C', category: 'c' }, { name: 'D', category: 'C' }];
    assert.deepEqual(buildColumns({ inProcess }, labels).map(({ name }) => name),
        ['Needs action', 'A', 'C', 'Completed']);
});

test('a task is shown according to its status, then its categories', () => {
    assert.equal(nameFor('NEEDS-ACTION', 'Review'), 'Backlog');
    assert.equal(nameFor(null, null), 'Backlog');
    assert.equal(nameFor('IN-PROCESS', ['home', 'review']), 'To review');
    assert.equal(nameFor('IN-PROCESS', ['Review', 'Doing']), 'Doing');
    assert.equal(nameFor('COMPLETED', 'Doing'), 'Done');
    assert.equal(nameFor('CANCELLED', null), 'Done');
});

test('a task in process without any known category goes to the first column', () => {
    assert.equal(nameFor('IN-PROCESS', null), 'Doing');
    assert.equal(nameFor('IN-PROCESS', 'home'), 'Doing');
});

test('moving a task only changes the categories of the columns', () => {
    const [backlog, doing, review, done] = columns;
    assert.deepEqual(categoriesFor(columns, doing, null), ['Doing']);
    assert.deepEqual(categoriesFor(columns, review, ['home', 'doing']), ['home', 'Review']);
    assert.deepEqual(categoriesFor(columns, done, ['Review', 'home']), ['home']);
    assert.deepEqual(categoriesFor(columns, backlog, 'Review'), []);
});
