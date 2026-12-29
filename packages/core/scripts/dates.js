/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Dates of the tasks: "2027-01-15" lasts the whole day, wherever the device is. */

export const isAllDay = (value) => !value.includes('T');

const parseDay = (value, offset = 0) => {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day + offset);
};

export const toDate = (value) => isAllDay(value) ? parseDay(value) : new Date(value);

export const formatDate = (value) =>
    isAllDay(value) ? toDate(value).toLocaleDateString() : toDate(value).toLocaleString();

/** An all-day task may still be done during its last day. */
export const isOverdue = (due, now = Date.now()) =>
    now > (isAllDay(due) ? parseDay(due, 1).getTime() - 1 : toDate(due).getTime());
