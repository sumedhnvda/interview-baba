import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type SelectOption<T extends string = string> = {
  value: T
  label: string
  hint?: string
}

type Props<T extends string> = {
  id?: string
  ariaLabel?: string
  value: T
  options: readonly SelectOption<T>[]
  onChange: (value: T) => void
  disabled?: boolean
  variant?: 'field' | 'compact'
  renderValue?: (option: SelectOption<T>) => ReactNode
  renderOption?: (option: SelectOption<T>) => ReactNode
}

export function Select<T extends string>({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  disabled,
  variant = 'field',
  renderValue,
  renderOption,
}: Props<T>) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  )
  const selected = options[selectedIndex] ?? options[0]

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  function toggle() {
    if (disabled) return
    setOpen((prev) => {
      if (!prev) setActive(selectedIndex)
      return !prev
    })
  }

  function pick(next: T) {
    if (next !== value) onChange(next)
    setOpen(false)
    trigger.current?.focus()
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) {
        setActive(selectedIndex)
        setOpen(true)
      } else {
        setActive((i) => (i + 1) % options.length)
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) {
        setActive(selectedIndex)
        setOpen(true)
      } else {
        setActive((i) => (i - 1 + options.length) % options.length)
      }
    } else if (e.key === 'Home' && open) {
      e.preventDefault()
      setActive(0)
    } else if (e.key === 'End' && open) {
      e.preventDefault()
      setActive(options.length - 1)
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault()
      const opt = options[active]
      if (opt) pick(opt.value)
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      setOpen(false)
    } else if (e.key === 'Tab' && open) {
      setOpen(false)
    }
  }

  return (
    <div
      ref={wrap}
      className={'select-wrap select-' + variant}
      data-open={open ? 'true' : 'false'}
    >
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-opt-${active}` : undefined}
        className="select-trigger"
        disabled={disabled}
        onClick={toggle}
        onKeyDown={onKeyDown}
      >
        <span className="select-value">
          {renderValue ? renderValue(selected) : selected.label}
        </span>
        <ChevronDown className="select-caret" aria-hidden="true" />
      </button>
      {open && (
        <div id={listId} role="listbox" aria-label={ariaLabel} className="select-menu">
          {options.map((opt, idx) => {
            const isSelected = opt.value === value
            const isActive = idx === active
            return (
              <button
                key={opt.value}
                id={`${listId}-opt-${idx}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={isSelected}
                data-active={isActive ? 'true' : 'false'}
                className="select-option"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(idx)}
                onClick={() => pick(opt.value)}
              >
                <span className="select-option-label">
                  {renderOption ? (
                    renderOption(opt)
                  ) : opt.hint ? (
                    <span className="select-option-stack">
                      <span>{opt.label}</span>
                      <small>{opt.hint}</small>
                    </span>
                  ) : (
                    opt.label
                  )}
                </span>
                {isSelected && <Check className="select-check" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
