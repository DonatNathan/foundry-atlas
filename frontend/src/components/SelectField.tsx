import { type KeyboardEvent, useRef, useState } from 'react';
import { Button, MenuItem } from '@blueprintjs/core';
import { Select } from '@blueprintjs/select';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface SelectFieldProps<T extends string> {
  /** Field name, announced by screen readers along with the current value. */
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  /** Shown while no option matches `value`. */
  placeholder?: string;
  fill?: boolean;
}

// Long lists get a search box; short ones are faster to just read.
const FILTER_THRESHOLD = 10;

// Must be a stable reference: Blueprint resets the active item when it changes.
const matchesQuery = (query: string, option: SelectOption<string>) =>
  option.label.toLowerCase().includes(query.trim().toLowerCase());

// Select already opens on Enter/Space keydown; without this the button's native
// click that follows would toggle the list shut again.
const swallowNativeClick = (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
};

/** The app's dropdown: a Blueprint Select, used instead of the native <select>. */
export default function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  fill = true,
}: SelectFieldProps<T>) {
  const selected = options.find((o) => o.value === value) ?? null;
  // Kept by value, since callers rebuild `options` on render.
  const [active, setActive] = useState<T | null>(value);
  const [open, setOpen] = useState(false);
  const selectRef = useRef<Select<SelectOption<T>>>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const filterable = options.length > FILTER_THRESHOLD;
  const text = selected?.label ?? placeholder;

  return (
    <Select<SelectOption<T>>
      ref={selectRef}
      items={options}
      fill={fill}
      filterable={filterable}
      itemPredicate={matchesQuery}
      itemsEqual="value"
      itemDisabled="disabled"
      activeItem={options.find((o) => o.value === active) ?? null}
      onActiveItemChange={(o) => setActive(o?.value ?? null)}
      resetOnClose
      noResults={<MenuItem disabled text="No results." roleStructure="listoption" />}
      onItemSelect={(o) => onChange(o.value)}
      menuProps={{ 'aria-label': label, tabIndex: -1 }}
      popoverProps={{
        minimal: true,
        matchTargetWidth: fill,
        placement: 'bottom-start',
        // Small gap between the button and the list.
        modifiers: { offset: { enabled: true, options: { offset: [0, 6] } } },
        popoverClassName: 'select-field-popover',
        onOpening: (node) => {
          // Start keyboard navigation from the current value.
          setActive(value);
          setOpen(true);
          // Select would refocus whatever had focus before it opened, which can be
          // another dropdown. Forget it: onClosing below handles focus instead.
          const select = selectRef.current as unknown as {
            previousFocusedElement?: HTMLElement;
          } | null;
          if (select) select.previousFocusedElement = undefined;
          // Without a search box nothing in the popover takes focus, and the
          // Escape key would close the surrounding dialog instead.
          if (!filterable) node.querySelector<HTMLElement>('[role="listbox"]')?.focus();
        },
        // Runs before the browser moves focus on an outside click, so picking an
        // option returns focus here while clicking another field still goes there.
        onClosing: (node) => {
          setOpen(false);
          const focused = document.activeElement;
          if (focused === document.body || node.contains(focused)) buttonRef.current?.focus();
        },
      }}
      itemRenderer={(o, { handleClick, handleFocus, modifiers, ref }) =>
        modifiers.matchesPredicate ? (
          <MenuItem
            key={o.value}
            ref={ref}
            text={o.label}
            multiline
            roleStructure="listoption"
            selected={o.value === value}
            active={modifiers.active}
            disabled={modifiers.disabled}
            onClick={handleClick}
            onFocus={handleFocus}
          />
        ) : null
      }
    >
      <Button
        ref={buttonRef}
        className={`select-field-button${open ? ' is-open' : ''}`}
        fill={fill}
        alignText="start"
        ellipsizeText
        endIcon="caret-down"
        text={text}
        onKeyDown={swallowNativeClick}
        onKeyUp={swallowNativeClick}
        aria-label={`${label}: ${text}`}
      />
    </Select>
  );
}
