/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Tree of the tasks shown by the board. */

import { getParent } from './taskedit.js';

const keyOf = (calendarId, id) => JSON.stringify([calendarId, id]);

/**
 * entries: array of { item, todo }. Returns { roots, childrenOf }: the entries
 * without any parent on the board, and a Map from an entry to its subtasks.
 */
export const arrangeTasks = (entries) => {
    const byKey = new Map(entries.map(entry => [keyOf(entry.item.calendarId, entry.item.id), entry]));
    const byId = new Map(entries.map(entry => [entry.item.id, entry]).reverse());
    const findParent = ({ item, todo }) => {
        const id = getParent(todo);
        // normally in the same calendar
        return id ? byKey.get(keyOf(item.calendarId, id)) ?? byId.get(id) : undefined;
    };

    const roots = [];
    const childrenOf = new Map(entries.map(entry => [entry, []]));
    for (const entry of entries) {
        const parent = findParent(entry);
        (parent ? childrenOf.get(parent) : roots).push(entry);
    }

    const reached = new Set();
    const reach = (entry) => {
        const waiting = [entry];
        while (waiting.length > 0) {
            const next = waiting.pop();
            if (reached.has(next)) continue;
            reached.add(next);
            waiting.push(...childrenOf.get(next));
        }
    };
    roots.forEach(reach);
    // tasks which are their own ancestors are left: start with any of them
    for (const entry of entries) {
        if (reached.has(entry)) continue;
        const siblings = childrenOf.get(findParent(entry));
        siblings.splice(siblings.indexOf(entry), 1);
        roots.push(entry);
        reach(entry);
    }
    return { roots, childrenOf };
};
