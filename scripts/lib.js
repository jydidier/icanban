/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));

/** Starts an application folder with the pages common to all of them. */
export const assembleCore = async (destination) => {
    await rm(destination, { recursive: true, force: true });
    await mkdir(destination, { recursive: true });
    for (const folder of ['_locales', 'images', 'scripts', 'ui', 'vendor']) {
        await cp(`${root}/packages/core/${folder}`, `${destination}/${folder}`, { recursive: true });
    }
    for (const file of ['LICENSE', 'THIRD-PARTY-LICENSES.md', 'NOTICE.md', 'VENDOR.md']) {
        await cp(`${root}/${file}`, `${destination}/${file}`);
    }
};

export const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
export const writeJson = (path, value) => writeFile(path, JSON.stringify(value, null, 4) + '\n');
