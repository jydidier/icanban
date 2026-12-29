/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/* Items of the calendar API, as given to the pages. */

import * as JCAL from './jcal.js';

/** Task of an item, or null. */
export const asTodo = (item) => {
    if (item.formats) return new JCAL.Component(item.formats.jcal).first('vtodo');
    if (item.format === 'jcal') return new JCAL.Component(item.item).first('vtodo');
    return null;
};
