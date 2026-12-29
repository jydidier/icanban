/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));

/* Libraries of the pages, copied in vendor/ as they are published on npm. */
const LIBRARIES = {
    bootstrap: {
        'dist/js/bootstrap.bundle.min.js': 'bootstrap.bundle.min.js',
        'dist/css/bootstrap.min.css': 'bootstrap.min.css'
    },
    'bootstrap-icons': {
        'font/bootstrap-icons.min.css': 'bootstrap-icons.min.css',
        'font/fonts': 'fonts'
    },
    dompurify: { 'dist/purify.min.js': 'purify.min.js' },
    marked: { 'lib/marked.esm.js': 'marked.esm.js' }
};

/* VENDOR.md tells the reviewers of the add-on where the files come from. */
const copyLibraries = async (destination, libraries) => {
    const { resolve } = createRequire(`${root}/packages/core/package.json`);
    // not every package lets its files be resolved
    const find = (name) => resolve.paths(name).map(folder => `${folder}/${name}`).find(existsSync);
    const sources = [];
    for (const [name, files] of Object.entries(libraries)) {
        const path = find(name);
        const { version } = await readJson(`${path}/package.json`);
        for (const [source, target] of Object.entries(files)) {
            await cp(`${path}/${source}`, `${destination}/vendor/${target}`, { recursive: true });
            sources.push(`vendor/${target}: https://cdn.jsdelivr.net/npm/${name}@${version}/${source}`);
        }
    }
    await writeFile(`${destination}/VENDOR.md`, sources.join('\n') + '\n');
};

/** Starts an application folder with the pages common to all of them; libraries: those it adds. */
export const assembleCore = async (destination, libraries = {}) => {
    await rm(destination, { recursive: true, force: true });
    await mkdir(destination, { recursive: true });
    for (const folder of ['_locales', 'images', 'scripts', 'ui']) {
        await cp(`${root}/packages/core/${folder}`, `${destination}/${folder}`, { recursive: true });
    }
    await copyLibraries(destination, { ...LIBRARIES, ...libraries });
    for (const file of ['LICENSE', 'THIRD-PARTY-LICENSES.md', 'NOTICE.md']) {
        await cp(`${root}/${file}`, `${destination}/${file}`);
    }
};

export const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
export const writeJson = (path, value) => writeFile(path, JSON.stringify(value, null, 4) + '\n');
