'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Inline form for editing a workspace name.
 */
export default function WorkspaceNameEditor({ name, onSave, onCancel }) {
  const [value, setValue] = useState(name ?? '');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Workspace name is required.');
      return;
    }
    if (trimmed === name) {
      onCancel();
      return;
    }

    setError('');
    setIsSaving(true);
    try {
      const result = await onSave(trimmed);
      if (result?.ok) {
        onCancel();
      } else {
        setError(result?.error ?? 'Failed to rename workspace.');
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={value}
          maxLength={255}
          disabled={isSaving}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onCancel();
            }
          }}
          aria-label="Workspace name"
          className="input-field min-w-[200px] flex-1 py-1.5 text-sm font-semibold"
        />
        <button
          type="submit"
          disabled={isSaving || !value.trim()}
          className="btn-primary px-3 py-1.5 text-xs"
        >
          {isSaving ? 'Saving...' : 'Save'}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={onCancel}
          className="btn-secondary px-3 py-1.5 text-xs"
        >
          Cancel
        </button>
      </div>
      {error ? <p className="text-xs text-rose-600">{error}</p> : null}
    </form>
  );
}
