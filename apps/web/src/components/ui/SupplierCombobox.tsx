import { ChevronDown, Plus, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { SupplierDetail, SupplierListItem, SupplierStatus } from '../../lib/doc-status';
import { useSuppliers } from '../../lib/hooks/useSuppliers';
import { SupplierFormModal } from '../suppliers/SupplierFormModal';
import { SupplierStatusBadge } from './SupplierStatusBadge';

export interface SelectedSupplierInfo {
  id: string;
  name: string;
  status: SupplierStatus;
  hasIdentity: boolean;
}

interface SupplierComboboxProps {
  value: string;
  selectedLabel?: string;
  error?: string;
  onSelect: (supplier: SelectedSupplierInfo) => void;
}

export function SupplierCombobox({
  value,
  selectedLabel,
  error,
  onSelect,
}: SupplierComboboxProps) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [cachedLabel, setCachedLabel] = useState(selectedLabel ?? '');

  useEffect(() => {
    if (selectedLabel) setCachedLabel(selectedLabel);
  }, [selectedLabel]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const { data, isLoading } = useSuppliers({ q: search, pageSize: 20 });
  const suppliers = data?.data ?? [];

  function choose(item: SupplierListItem | SupplierDetail) {
    setCachedLabel(item.name);
    setSearch('');
    setOpen(false);
    onSelect({
      id: item.id,
      name: item.name,
      status: item.status,
      hasIdentity: item.hasIdentity,
    });
  }

  return (
    <div ref={containerRef} className="relative space-y-1">
      <label htmlFor={inputId} className="block text-sm font-medium">
        Supplier
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-invalid={!!error}
          placeholder="Search supplier by name or phone…"
          value={open ? search : cachedLabel}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            if (!open) setOpen(true);
          }}
          className="h-10 w-full rounded-md border border-border bg-surface pr-9 pl-9 text-base text-text transition-colors placeholder:text-muted aria-invalid:border-danger"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle suppliers list"
          onClick={() => setOpen((o) => !o)}
          className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-sm text-muted hover:text-text"
        >
          <ChevronDown className="size-4" aria-hidden />
        </button>
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-md"
        >
          {isLoading ? (
            <li className="px-3 py-2 text-sm text-muted">Searching suppliers…</li>
          ) : suppliers.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted">No matching suppliers found.</li>
          ) : (
            suppliers.map((item) => {
              const selected = item.id === value;
              return (
                <li key={item.id} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => choose(item)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-surface-2 ${
                      selected ? 'bg-primary-soft/60 text-primary' : 'text-text'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-xs text-muted">{item.phone}</p>
                    </div>
                    <SupplierStatusBadge status={item.status} />
                  </button>
                </li>
              );
            })
          )}
          <li className="mt-1 border-t border-border pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setModalOpen(true);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-primary transition-colors hover:bg-primary-soft/50"
            >
              <Plus className="size-4" aria-hidden /> Add new supplier
            </button>
          </li>
        </ul>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}

      <SupplierFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={(created) => choose(created)}
      />
    </div>
  );
}
