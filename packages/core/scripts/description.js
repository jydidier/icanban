/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Descriptions of the tasks, written in Markdown and possibly by someone else:
 * they come from calendars which may be shared. Only text and links are kept.
 */

import { Marked } from '../vendor/marked.esm.js';

/* The rest is removed, in particular what loads a file, changes the look of the
   page, or could be taken for a part of it. */
const RULES = {
    ALLOWED_TAGS: [
        'a', 'abbr', 'b', 'blockquote', 'br', 'code', 'dd', 'del', 'div', 'dl', 'dt', 'em',
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'ins', 'kbd', 'li', 'mark', 'ol', 'p',
        'pre', 's', 'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot',
        'th', 'thead', 'tr', 'u', 'ul'
    ],
    ALLOWED_ATTR: ['align', 'colspan', 'href', 'rowspan', 'start', 'title'],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true
};

const escape = (text) => text.replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);

const markdown = new Marked({
    renderer: {
        // displaying an image would tell its server who reads the task, and when
        image: ({ href, text }) => `<a href="${escape(href)}">${escape(text || href)}</a>`,
        checkbox: ({ checked }) => checked ? '\u2611 ' : '\u2610 '
    }
});

/** Content to append to the page. */
export const renderDescription = (text) => DOMPurify.sanitize(markdown.parse(text), RULES);
