'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { sortSubjectColumns } from '../utils/students';

export default function AddStudentModal({
  isOpen,
  subjectColumns = [],
  onClose,
  onSubmit,
}) {
  const [studentId, setStudentId] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const idInputRef = useRef(null);
  const lastClickedIndexRef = useRef(null);
  const shiftKeyRef = useRef(false);

  const orderedSubjects = useMemo(
    () => sortSubjectColumns(subjectColumns),
    [subjectColumns],
  );

  useEffect(() => {
    if (!isOpen) return;
    setStudentId('');
    setNameEn('');
    setNameAr('');
    setSelectedKeys(new Set());
    setError('');
    setIsSaving(false);
    lastClickedIndexRef.current = null;

    const timer = requestAnimationFrame(() => idInputRef.current?.focus());
    return () => cancelAnimationFrame(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleToggleCourse = (index, courseKey, isCurrentlySelected) => {
    const isShift = shiftKeyRef.current;
    shiftKeyRef.current = false;

    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (isShift && lastClickedIndexRef.current !== null && lastClickedIndexRef.current !== index) {
        const start = Math.min(lastClickedIndexRef.current, index);
        const end = Math.max(lastClickedIndexRef.current, index);
        const shouldSelect = !isCurrentlySelected;
        orderedSubjects.slice(start, end + 1).forEach((item) => {
          if (shouldSelect) next.add(item.key);
          else next.delete(item.key);
        });
      } else if (next.has(courseKey)) {
        next.delete(courseKey);
      } else {
        next.add(courseKey);
      }
      return next;
    });

    lastClickedIndexRef.current = index;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedId = studentId.trim();
    const trimmedEn = nameEn.trim();
    const trimmedAr = nameAr.trim();

    if (!trimmedId) {
      setError('Student ID is required.');
      return;
    }

    if (!trimmedEn && !trimmedAr) {
      setError('Please enter at least an English or Arabic student name.');
      return;
    }

    setError('');
    setIsSaving(true);
    try {
      await onSubmit({
        id: trimmedId,
        name_en: trimmedEn,
        name_ar: trimmedAr,
        selectedCourseKeys: Array.from(selectedKeys),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add student.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-student-title"
    >
      <div className="card flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 id="add-student-title" className="text-base font-bold text-ink">
              Add Paper-Only Student
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Add a student who registered on paper and is not on the system list (0 sys).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-[8px] px-2 py-1 text-xs font-semibold text-muted transition hover:bg-slate-100 hover:text-ink"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {error ? (
              <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="paper-student-id" className="mb-1 block text-xs font-semibold text-ink">
                  Student ID *
                </label>
                <input
                  ref={idInputRef}
                  id="paper-student-id"
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. 202600001234"
                  className="w-full rounded-[10px] border border-line bg-white px-3 py-2 font-mono text-sm text-ink outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label htmlFor="paper-student-name-en" className="mb-1 block text-xs font-semibold text-ink">
                  Name (English)
                </label>
                <input
                  id="paper-student-name-en"
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="Student English name"
                  className="w-full rounded-[10px] border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label htmlFor="paper-student-name-ar" className="mb-1 block text-xs font-semibold text-ink">
                  Name (Arabic)
                </label>
                <input
                  id="paper-student-name-ar"
                  type="text"
                  dir="rtl"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder="الاسم بالعربي"
                  className="w-full rounded-[10px] border border-line bg-white px-3 py-2 text-sm text-ink font-arabic outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <div className="rounded-[10px] border border-line bg-white">
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Paper Registration Courses
                </p>
                <div className="flex items-center gap-2">
                  <span className="rounded-[10px] bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700">
                    {selectedKeys.size} / {orderedSubjects.length} selected
                  </span>
                  {selectedKeys.size > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedKeys(new Set())}
                      className="text-xs font-semibold text-muted hover:text-ink"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="max-h-64 divide-y divide-line overflow-y-auto">
                {orderedSubjects.map((subject, index) => {
                  const isChecked = selectedKeys.has(subject.key);
                  return (
                    <label
                      key={subject.key}
                      onClick={(event) => {
                        shiftKeyRef.current = event.shiftKey;
                      }}
                      className={[
                        'flex cursor-pointer select-none items-center gap-3 px-3 py-2 transition duration-100',
                        isChecked ? 'bg-amber-50' : 'bg-white hover:bg-slate-50',
                      ].join(' ')}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onKeyDown={(event) => {
                          if (event.key === ' ') {
                            shiftKeyRef.current = event.shiftKey;
                          }
                        }}
                        onChange={() => handleToggleCourse(index, subject.key, isChecked)}
                        className="h-4 w-4 flex-shrink-0 rounded border-slate-300 text-teal-600 focus:ring-2 focus:ring-teal-500"
                      />
                      <span className="min-w-0 flex-1 text-sm font-medium text-ink">
                        {subject.displayName}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line bg-slate-50 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="btn-primary"
            >
              {isSaving ? 'Adding...' : 'Add Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
