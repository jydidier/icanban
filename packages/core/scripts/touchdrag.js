/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Drag and drop of cards with a finger: a long press picks the card up. HTML
 * drag and drop remains in charge of mice.
 */

const LONG_PRESS = 350;     // ms
const TOLERANCE = 10;       // px, finger movement allowed during the long press
const EDGE = 48;            // px, zone in which the board scrolls by itself
const SCROLL_STEP = 8;      // px per frame

/** onDrop receives { id, calendarId } and the .kanban-list element */
export const enableTouchDrag = (board, onDrop) => {
    let press = null;   // { card, x, y, timer }, finger down but not dragging yet
    let drag = null;    // { card, ghost, dx, dy, x, y, column, frame }

    const columnAt = (x, y) => {
        const column = document.elementFromPoint(x, y)?.closest('.kanban-board > *');
        return column && board.contains(column) ? column : null;
    };

    const update = () => {
        drag.ghost.style.transform = `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px)`;
        const column = columnAt(drag.x, drag.y);
        if (column !== drag.column) {
            drag.column?.classList.remove('kanban-drop-target');
            column?.classList.add('kanban-drop-target');
            drag.column = column;
        }
    };

    const autoScroll = () => {
        const { left, right, top, bottom } = board.getBoundingClientRect();
        if (drag.x < left + EDGE) board.scrollLeft -= SCROLL_STEP;
        else if (drag.x > Math.min(right, innerWidth) - EDGE) board.scrollLeft += SCROLL_STEP;

        if (drag.y < top + EDGE) board.scrollTop -= SCROLL_STEP;
        else if (drag.y > Math.min(bottom, innerHeight) - EDGE) board.scrollTop += SCROLL_STEP;

        update();
        drag.frame = requestAnimationFrame(autoScroll);
    };

    const start = () => {
        const { card, x, y } = press;
        press = null;
        if (!card.isConnected) return; // replaced by a refresh
        const box = card.getBoundingClientRect();
        const ghost = card.cloneNode(true);
        ghost.removeAttribute('id');
        ghost.classList.add('kanban-ghost');
        ghost.style.width = `${box.width}px`;
        document.body.appendChild(ghost);
        card.classList.add('kanban-dragged');
        board.classList.add('kanban-dragging');
        navigator.vibrate?.(20);
        drag = { card, ghost, dx: x - box.left, dy: y - box.top, x, y, column: null, frame: 0 };
        autoScroll();
    };

    const cancel = () => {
        clearTimeout(press?.timer);
        press = null;
        if (!drag) return;
        cancelAnimationFrame(drag.frame);
        drag.ghost.remove();
        drag.card.classList.remove('kanban-dragged');
        drag.column?.classList.remove('kanban-drop-target');
        board.classList.remove('kanban-dragging');
        drag = null;
    };

    board.addEventListener('pointerdown', (event) => {
        const card = event.target.closest('.kanban-item');
        // otherwise a long press may also start the native drag and drop
        if (card) card.draggable = event.pointerType !== 'touch';
    });

    const move = (event) => {
        const { clientX: x, clientY: y } = event.touches[0];
        if (press && Math.hypot(x - press.x, y - press.y) > TOLERANCE) cancel();
        if (!drag) return;
        event.preventDefault(); // no scrolling while a card is held
        drag.x = x;
        drag.y = y;
    };

    const end = (event) => {
        if (!drag) return cancel();
        event.preventDefault(); // no click on the card
        update();
        const { card, column } = drag;
        const list = column?.querySelector('.kanban-list');
        cancel();
        // the card may have been replaced by a refresh, or its task deleted
        const from = document.getElementById(card.id)?.closest('.kanban-list');
        if (list && from && list !== from) {
            onDrop({ id: card.dataset.id, calendarId: card.dataset.calendarId }, list);
        }
    };

    board.addEventListener('touchstart', (event) => {
        cancel();
        const card = event.target.closest('.kanban-item');
        if (!card || event.touches.length > 1) return;
        const { clientX: x, clientY: y } = event.touches[0];
        press = { card, x, y, timer: setTimeout(start, LONG_PRESS) };

        // Events go to the element first touched, even once a refresh has
        // removed it from the board: the board would not get them any more.
        const { target } = event;
        const controller = new AbortController();
        const { signal } = controller;
        target.addEventListener('touchmove', move, { signal, passive: false });
        target.addEventListener('touchend', (event) => { controller.abort(); end(event); }, { signal, passive: false });
        target.addEventListener('touchcancel', () => { controller.abort(); cancel(); }, { signal });
    }, { passive: true });

    board.addEventListener('contextmenu', (event) => { if (press || drag) event.preventDefault(); });
};
