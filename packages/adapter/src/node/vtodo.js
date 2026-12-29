/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Conversions between the calendar objects stored on a CalDAV server and the
 * jCal items the core pages work with.
 */
import ICAL from 'ical.js';

const DATE_PROPERTIES = new Set(['dtstart', 'due', 'completed', 'created', 'last-modified', 'dtstamp']);
const DROPPED_WHEN_EMPTY = new Set(['categories', 'related-to', 'x-icanban-parent']);

const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

const getProperty = (todo, name) => todo[1].find(property => property[0] === name);

const removeProperty = (todo, name) => {
    todo[1] = todo[1].filter(property => property[0] !== name);
};

const setProperty = (todo, name, type, value) => {
    removeProperty(todo, name);
    todo[1].push([name, {}, type, value]);
};

/* The main task of an object, not one of the modified occurrences. */
export const findTodo = (calendar) => {
    const todos = calendar[2].filter(component => component[0] === 'vtodo');
    return todos.find(todo => !getProperty(todo, 'recurrence-id')) ?? todos[0] ?? null;
};

export const getUid = (todo) => getProperty(todo, 'uid')?.[3];

/* The pages only know UTC and device time: express zoned times in UTC. */
const zonedToUtc = (calendar, property) => {
    const [, parameters, type, value] = property;
    if (type !== 'date-time' || !parameters.tzid || value.endsWith('Z')) return value;
    const definition = calendar[2].find(component =>
        component[0] === 'vtimezone' && getProperty(component, 'tzid')?.[3] === parameters.tzid);
    if (!definition) return value;
    const zone = new ICAL.Timezone(new ICAL.Component(structuredClone(definition)));
    const time = ICAL.Time.fromDateTimeString(value);
    time.zone = zone;
    return new Date(time.toUnixTime() * 1000).toISOString().replace(/\.\d+Z$/, 'Z');
};

/** Calendar object (jCal) -> jCal given to the pages, holding a single task. */
export const toItem = (calendar) => {
    const todo = structuredClone(findTodo(calendar));
    todo[1] = todo[1].flatMap(property => {
        const [name, parameters, type, ...values] = property;
        if (name === 'categories') {
            return values.map(value => [name, parameters, type, value]);
        }
        if (DATE_PROPERTIES.has(name)) {
            const value = zonedToUtc(calendar, property);
            if (value !== property[3]) {
                const { tzid, ...others } = parameters;
                return [[name, others, type, value]];
            }
        }
        return [property];
    });
    return ['vcalendar', structuredClone(calendar[1]), [todo]];
};

const cleanDate = ([name, parameters, , value]) => {
    if (/^\d{4}-\d\d-\d\d$/.test(value)) return [name, parameters, 'date', value];
    const cleaned = value.replace(/\.\d+(?=Z$|$)/, '');
    const { tzid, ...others } = parameters;
    return [name, cleaned.endsWith('Z') ? others : parameters, 'date-time', cleaned];
};

/** Makes a task coming from the pages valid; `original` is the stored calendar, if any. */
export const fromPage = (todo, original = null) => {
    const result = structuredClone(todo);
    const storedTodo = original && findTodo(original);

    result[1] = result[1].filter(([name, , , value]) =>
        value !== null && value !== undefined && !(DROPPED_WHEN_EMPTY.has(name) && value === '')
    ).map(property => {
        const [name, parameters, type, value] = property;
        if (name === 'categories') return [name, parameters, 'text', value];
        if (name === 'x-icanban-parent') return [name, parameters, 'unknown', value];
        if (!DATE_PROPERTIES.has(name)) return property;

        // a date which was not edited keeps its time zone
        const stored = storedTodo && getProperty(storedTodo, name);
        if (stored && zonedToUtc(original, stored) === value) return structuredClone(stored);
        return cleanDate(property);
    });

    if (getProperty(result, 'due')) removeProperty(result, 'duration');

    if (getProperty(result, 'status')?.[3] === 'COMPLETED') {
        if (!getProperty(result, 'completed')) setProperty(result, 'completed', 'date-time', now());
    } else {
        removeProperty(result, 'completed');
    }

    if (!getUid(result)) setProperty(result, 'uid', 'text', crypto.randomUUID());
    if (!getProperty(result, 'created')) setProperty(result, 'created', 'date-time', now());
    setProperty(result, 'dtstamp', 'date-time', now());
    setProperty(result, 'last-modified', 'date-time', now());
    if (original) {
        setProperty(result, 'sequence', 'integer', (getProperty(result, 'sequence')?.[3] ?? 0) + 1);
    }
    return result;
};

/** Stored calendar in which the main task has been replaced. */
export const replaceTodo = (calendar, todo) => {
    const current = findTodo(calendar);
    return [
        calendar[0],
        calendar[1],
        calendar[2].map(component => component === current ? todo : component)
    ];
};

export const newCalendar = (todo) => ['vcalendar', [
    ['version', {}, 'text', '2.0'],
    ['prodid', {}, 'text', '-//icanban//icanban-android//EN']
], [todo]];

export const parse = (text) => {
    const parsed = ICAL.parse(text);
    return Array.isArray(parsed[0]) ? parsed[0] : parsed;
};
export const stringify = (calendar) => ICAL.stringify(calendar);
