/**
 * Sortable list (chunk 014; CUR-01, CUR-02): native HTML5 drag and drop with a drag handle, plus
 * Move up / Move down buttons (`MoveButtons`) as the keyboard path. No new dependency.
 *
 * WDS check (installed @wix/design-system 1.363.0): `SortableListBase` exists
 * (`node_modules/@wix/design-system/dist/docs/components/SortableListBaseProps.md`), but its docs have
 * no examples ("No examples available") and it gives no keyboard path, so the chunk's HTML5 fallback is used.
 *
 * Lists that share a `group` accept each other's rows (items move between topics); lists with another
 * group ignore the drag, so a topic list can hold item lists inside its rows. A row only drags from its
 * handle (the row is made draggable while the handle is pressed), so inputs and buttons inside a row work.
 * `onMove(id, toListId, toIndex)`: `toIndex` is the position in the final order of the target list,
 * the same meaning as `moveTopic` / `moveItem` in `src/lib/curriculum.ts`.
 */
import { useEffect, useState, type DragEvent, type FC, type ReactNode } from 'react';

interface DragState {
  group: string;
  id: string;
  listId: string;
  index: number;
}

// `dataTransfer` cannot be read during dragover, so the dragged row is kept here.
let dragging: DragState | null = null;

const icon = (path: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {path}
  </svg>
);
const IconGrip = () => icon(<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" strokeWidth="3" />);
const IconUp = () => icon(<path d="M12 19V5M5 12l7-7 7 7" />);
const IconDown = () => icon(<path d="M12 5v14M19 12l-7 7-7-7" />);

function disarm(row: Element | null) {
  row?.removeAttribute('draggable');
}

export interface SortableListProps<T> {
  /** Lists with the same group exchange rows. */
  group: string;
  /** Id of this list (e.g. the topic id), passed back in `onMove`. */
  listId: string;
  items: T[];
  getId: (item: T) => string;
  /** Accessible name of the list. */
  label: string;
  /** No drag start or drop while true (a save is running). */
  disabled?: boolean;
  onMove: (id: string, toListId: string, toIndex: number) => void;
  /** `handle` is the drag grip to place in the row. */
  renderItem: (item: T, index: number, handle: ReactNode) => ReactNode;
  /** Shown (and accepts drops) when the list has no rows. */
  empty?: ReactNode;
  className?: string;
  rowClassName?: string;
}

export function SortableList<T>({
  group,
  listId,
  items,
  getId,
  label,
  disabled,
  onMove,
  renderItem,
  empty,
  className,
  rowClassName,
}: SortableListProps<T>) {
  /** Insert position (0..items.length) shown while a matching row is dragged over this list. */
  const [over, setOver] = useState<number | null>(null);

  useEffect(() => {
    if (over === null) return;
    const clear = () => setOver(null);
    document.addEventListener('dragend', clear);
    document.addEventListener('drop', clear);
    return () => {
      document.removeEventListener('dragend', clear);
      document.removeEventListener('drop', clear);
    };
  }, [over]);

  const accepts = () => !disabled && dragging !== null && dragging.group === group;

  const onRowDragStart = (event: DragEvent<HTMLLIElement>, id: string, index: number) => {
    event.stopPropagation(); // an item row inside a topic row: only the item drags
    if (disabled || event.currentTarget.getAttribute('draggable') !== 'true') {
      event.preventDefault();
      return;
    }
    dragging = { group, id, listId, index };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id); // Firefox starts a drag only with data
  };

  const onRowDragEnd = (event: DragEvent<HTMLLIElement>) => {
    event.stopPropagation();
    disarm(event.currentTarget);
    dragging = null;
    setOver(null);
  };

  const onRowDragOver = (event: DragEvent<HTMLLIElement>, index: number) => {
    if (!accepts()) return; // another group: let the parent list handle it
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    const position = event.clientY < rect.top + rect.height / 2 ? index : index + 1;
    if (position !== over) setOver(position);
  };

  const onListDragOver = (event: DragEvent<HTMLUListElement>) => {
    if (!accepts()) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    if (over === null) setOver(items.length);
  };

  const onListDragLeave = (event: DragEvent<HTMLUListElement>) => {
    const next = event.relatedTarget as Node | null;
    if (!next || !event.currentTarget.contains(next)) setOver(null);
  };

  const onListDrop = (event: DragEvent<HTMLUListElement>) => {
    if (!accepts() || !dragging) return;
    event.preventDefault();
    event.stopPropagation();
    const from = dragging;
    const position = over ?? items.length;
    dragging = null;
    setOver(null);
    const toIndex = from.listId === listId && from.index < position ? position - 1 : position;
    if (from.listId === listId && toIndex === from.index) return;
    onMove(from.id, listId, toIndex);
  };

  const handle = (
    <span
      className={'lms-drag-handle' + (disabled ? ' is-disabled' : '')}
      title="Drag to move"
      aria-hidden="true"
      onPointerDown={(event) => {
        if (!disabled) event.currentTarget.closest('[data-sortable-row]')?.setAttribute('draggable', 'true');
      }}
      onPointerUp={(event) => disarm(event.currentTarget.closest('[data-sortable-row]'))}
    >
      <IconGrip />
    </span>
  );

  return (
    <ul
      className={'lms-sortable' + (className ? ' ' + className : '')}
      aria-label={label}
      onDragOver={onListDragOver}
      onDragLeave={onListDragLeave}
      onDrop={onListDrop}
    >
      {items.map((item, index) => {
        const id = getId(item);
        const mark =
          over === index ? ' is-drop-before' : over === items.length && index === items.length - 1 ? ' is-drop-after' : '';
        return (
          <li
            key={id}
            data-sortable-row=""
            className={'lms-sortable__row' + (rowClassName ? ' ' + rowClassName : '') + mark}
            onDragStart={(event) => onRowDragStart(event, id, index)}
            onDragEnd={onRowDragEnd}
            onDragOver={(event) => onRowDragOver(event, index)}
          >
            {renderItem(item, index, handle)}
          </li>
        );
      })}
      {items.length === 0 && empty && (
        <li className={'lms-sortable__empty' + (over !== null ? ' is-drop-target' : '')}>{empty}</li>
      )}
    </ul>
  );
}

/**
 * Move up / Move down buttons, the keyboard path for reordering. A missing handler = that direction is
 * not possible. `id` lets focus come back to the same button after the row moves (or to the other button
 * when this one can no longer be used).
 */
export const MoveButtons: FC<{
  id: string;
  /** e.g. "lesson Intro", used in the accessible names. */
  label: string;
  onUp?: () => void;
  onDown?: () => void;
  /** Ignore clicks while another write runs (the buttons stay focusable). */
  busy?: boolean;
}> = ({ id, label, onUp, onDown, busy }) => {
  const move = (dir: 'up' | 'down') => {
    const action = dir === 'up' ? onUp : onDown;
    if (!action || busy) return;
    action();
    requestAnimationFrame(() => {
      const find = (d: string) =>
        document.querySelector<HTMLButtonElement>(`[data-move-id="${CSS.escape(id)}"][data-move-dir="${d}"]`);
      const same = find(dir);
      const target = same && !same.disabled ? same : find(dir === 'up' ? 'down' : 'up');
      if (target && !target.disabled) target.focus();
    });
  };
  const button = (dir: 'up' | 'down', handler: (() => void) | undefined) => (
    <button
      type="button"
      className="wx-icon-btn"
      data-tip={dir === 'up' ? 'Move up' : 'Move down'}
      data-move-id={id}
      data-move-dir={dir}
      aria-label={`Move ${label} ${dir}`}
      aria-disabled={busy || undefined}
      disabled={!handler}
      onClick={() => move(dir)}
    >
      {dir === 'up' ? <IconUp /> : <IconDown />}
    </button>
  );
  return (
    <span className="lms-move">
      {button('up', onUp)}
      {button('down', onDown)}
    </span>
  );
};
