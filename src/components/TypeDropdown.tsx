import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  EVENT_GROUP_LABELS,
  findCurrentOption,
  getOptionsForElement,
  type BpmnTypeOption
} from '../core/bpmnCatalog';

interface TypeDropdownProps {
  elementType: string;
  eventDefinitionType?: string;
  onSelect: (option: BpmnTypeOption) => void;
  compact?: boolean;
}

export default function TypeDropdown({
  elementType,
  eventDefinitionType,
  onSelect,
  compact = false
}: TypeDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const options = getOptionsForElement(elementType);
  const current = findCurrentOption(elementType, eventDefinitionType);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (options.length === 0) return null;

  const isEvent = elementType.includes('Event');
  const groups = isEvent
    ? ['event-start', 'event-intermediate', 'event-end'].map((g) => ({
        title: EVENT_GROUP_LABELS[g],
        items: options.filter((o) => o.group === g)
      }))
    : [{ title: '', items: options }];

  return (
    <div className={`type-dd ${compact ? 'compact' : ''}`} ref={rootRef}>
      <button
        type="button"
        className={`type-dd-trigger ${open ? 'open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="type-dd-label">
          <strong>{current?.label || elementType}</strong>
          {!compact && current?.description && (
            <small>{current.description}</small>
          )}
        </span>
        <ChevronDown size={15} className={`type-dd-chev ${open ? 'rot' : ''}`} />
      </button>

      {open && (
        <div className="type-dd-menu" role="listbox">
          {groups.map((group) => (
            <div key={group.title || 'default'} className="type-dd-group">
              {group.title && <div className="type-dd-group-title">{group.title}</div>}
              {group.items.map((opt) => {
                const isSelected = current?.key === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`type-dd-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      onSelect(opt);
                      setOpen(false);
                    }}
                  >
                    <div className="type-dd-item-top">
                      <span className="type-dd-item-name">{opt.label}</span>
                      {isSelected && <Check size={14} color="#0284c7" />}
                    </div>
                    <span className="type-dd-item-desc">{opt.description}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
