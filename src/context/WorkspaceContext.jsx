'use client';

import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useAuth } from './AuthContext';

const WorkspaceContext = createContext(null);

const initialState = {
  activeWorkspaceId: null,
  workspaces: [],
};

function sortWorkspaces(workspaces) {
  return [...workspaces].sort(
    (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  );
}

function createWorkspaceId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getUniqueWorkspaceName(baseName, workspaces) {
  const trimmedName = String(baseName || 'Semester Workspace').trim() || 'Semester Workspace';
  let nextName = trimmedName;
  let suffix = 2;

  while (workspaces.some((workspace) => workspace.name === nextName)) {
    nextName = `${trimmedName} (${suffix})`;
    suffix += 1;
  }

  return nextName;
}

function normalizeManualSelections(manualSelections) {
  if (!manualSelections || typeof manualSelections !== 'object') {
    return {};
  }

  return Object.fromEntries(
    Object.entries(manualSelections).map(([rowId, value]) => [
      rowId,
      {
        selectedCourseKeys: Array.isArray(value?.selectedCourseKeys) ? value.selectedCourseKeys : [],
        reviewedAt: value?.reviewedAt ?? null,
        lastEditedAt: value?.lastEditedAt ?? null,
      },
    ]),
  );
}

function coerceWorkspace(workspace) {
  const students = Array.isArray(workspace?.students) ? workspace.students : [];
  const createdAt = workspace?.createdAt ?? new Date().toISOString();

  return {
    id: String(workspace?.id ?? createWorkspaceId()),
    name: String(workspace?.name || 'Saved Workspace').trim() || 'Saved Workspace',
    fileName: String(workspace?.fileName || ''),
    isShallow: workspace?.isShallow ?? false,
    summary: workspace?.summary ?? null,
    students,
    exportColumns: Array.isArray(workspace?.exportColumns) ? workspace.exportColumns : [],
    headerRows: Array.isArray(workspace?.headerRows) ? workspace.headerRows : [],
    subjectColumns: Array.isArray(workspace?.subjectColumns) ? workspace.subjectColumns : [],
    manualSelections: normalizeManualSelections(workspace?.manualSelections),
    searchQuery: String(workspace?.searchQuery || ''),
    selectedStudentRowId:
      typeof workspace?.selectedStudentRowId === 'string'
        ? workspace.selectedStudentRowId
        : students[0]?.rowId ?? null,
    createdAt,
    updatedAt: workspace?.updatedAt ?? createdAt,
  };
}

function touchWorkspace(workspace, updates) {
  return {
    ...workspace,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
}

function updateWorkspace(state, workspaceId, updater, shouldSort = true) {
  let hasChanged = false;

  const nextWorkspaces = state.workspaces.map((workspace) => {
    if (workspace.id !== workspaceId) {
      return workspace;
    }
    hasChanged = true;
    return updater(workspace);
  });

  if (!hasChanged) {
    return state;
  }

  return {
    ...state,
    workspaces: shouldSort ? sortWorkspaces(nextWorkspaces) : nextWorkspaces,
  };
}

function createWorkspaceFromUpload(payload, workspaces) {
  const timestamp = new Date().toISOString();

  return coerceWorkspace({
    id: createWorkspaceId(),
    name: getUniqueWorkspaceName(payload?.name, workspaces),
    fileName: payload?.fileName ?? '',
    students: payload?.students ?? [],
    exportColumns: payload?.exportColumns ?? [],
    headerRows: payload?.headerRows ?? [],
    subjectColumns: payload?.subjectColumns ?? [],
    manualSelections: {},
    searchQuery: '',
    selectedStudentRowId: payload?.students?.[0]?.rowId ?? null,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

function workspaceReducer(state, action) {
  switch (action.type) {
    case 'HYDRATE':
      return action.payload;

    case 'CREATE_WORKSPACE': {
      // payload is a pre-built workspace object so the same ID is shared
      // between the optimistic update and the API request.
      const workspace = coerceWorkspace(action.payload);

      return {
        activeWorkspaceId: workspace.id,
        workspaces: sortWorkspaces([workspace, ...state.workspaces]),
      };
    }

    case 'SET_ACTIVE_WORKSPACE':
      return {
        ...state,
        activeWorkspaceId: action.payload.workspaceId,
      };

    case 'REMOVE_WORKSPACE': {
      const nextWorkspaces = state.workspaces.filter(
        (workspace) => workspace.id !== action.payload.workspaceId,
      );

      return {
        activeWorkspaceId:
          state.activeWorkspaceId === action.payload.workspaceId
            ? nextWorkspaces[0]?.id ?? null
            : state.activeWorkspaceId,
        workspaces: nextWorkspaces,
      };
    }

    case 'RENAME_WORKSPACE':
      return updateWorkspace(state, action.payload.workspaceId, (workspace) => ({
        ...workspace,
        name: action.payload.name,
        updatedAt: action.payload.updatedAt ?? new Date().toISOString(),
      }));

    case 'SET_SEARCH_QUERY':
      return updateWorkspace(
        state,
        action.payload.workspaceId,
        (workspace) => ({ ...workspace, searchQuery: action.payload.query }),
        false,
      );

    case 'SET_SELECTED_STUDENT':
      return updateWorkspace(
        state,
        action.payload.workspaceId,
        (workspace) => ({ ...workspace, selectedStudentRowId: action.payload.rowId }),
        false,
      );

    case 'TOGGLE_MANUAL_COURSE':
      return updateWorkspace(state, action.payload.workspaceId, (workspace) => {
        const currentSelection = workspace.manualSelections[action.payload.rowId] ?? {
          selectedCourseKeys: [],
          reviewedAt: null,
          lastEditedAt: null,
        };
        const selectedCourseKeys = currentSelection.selectedCourseKeys.includes(action.payload.courseKey)
          ? currentSelection.selectedCourseKeys.filter((k) => k !== action.payload.courseKey)
          : [...currentSelection.selectedCourseKeys, action.payload.courseKey];

        return touchWorkspace(workspace, {
          selectedStudentRowId: action.payload.rowId,
          manualSelections: {
            ...workspace.manualSelections,
            [action.payload.rowId]: {
              ...currentSelection,
              selectedCourseKeys,
              lastEditedAt: new Date().toISOString(),
            },
          },
        });
      });

    case 'SET_MANUAL_COURSES':
      return updateWorkspace(state, action.payload.workspaceId, (workspace) => {
        const currentSelection = workspace.manualSelections[action.payload.rowId] ?? {
          selectedCourseKeys: [],
          reviewedAt: null,
          lastEditedAt: null,
        };

        return touchWorkspace(workspace, {
          selectedStudentRowId: action.payload.rowId,
          manualSelections: {
            ...workspace.manualSelections,
            [action.payload.rowId]: {
              ...currentSelection,
              selectedCourseKeys: action.payload.selectedCourseKeys,
              lastEditedAt: action.payload.lastEditedAt ?? new Date().toISOString(),
            },
          },
        });
      });

    case 'SAVE_STUDENT_REVIEW':
      return updateWorkspace(state, action.payload.workspaceId, (workspace) => {
        const currentSelection = workspace.manualSelections[action.payload.rowId] ?? {
          selectedCourseKeys: [],
          reviewedAt: null,
          lastEditedAt: null,
        };

        return touchWorkspace(workspace, {
          selectedStudentRowId: action.payload.rowId,
          manualSelections: {
            ...workspace.manualSelections,
            [action.payload.rowId]: {
              ...currentSelection,
              reviewedAt: new Date().toISOString(),
              lastEditedAt: new Date().toISOString(),
            },
          },
        });
      });

    case 'RESET_STUDENT_REVIEW':
      return updateWorkspace(state, action.payload.workspaceId, (workspace) => {
        const nextManualSelections = { ...workspace.manualSelections };
        delete nextManualSelections[action.payload.rowId];

        return touchWorkspace(workspace, { manualSelections: nextManualSelections });
      });

    case 'ADD_PAPER_STUDENT':
      return updateWorkspace(state, action.payload.workspaceId, (workspace) => {
        const { student, manualSelection } = action.payload;
        return touchWorkspace(workspace, {
          students: [...workspace.students, student],
          selectedStudentRowId: student.rowId,
          manualSelections: {
            ...workspace.manualSelections,
            [student.rowId]: manualSelection,
          },
        });
      });

    case 'MERGE_WORKSPACE':
      // Replace shallow workspace data with fully-loaded data while
      // preserving transient UI state (search query, selected student).
      return updateWorkspace(
        state,
        action.payload.id,
        (ws) => ({
          ...action.payload,
          isShallow: false,
          searchQuery: ws.searchQuery,
          selectedStudentRowId: ws.selectedStudentRowId,
        }),
        false,
      );

    default:
      return state;
  }
}

export function WorkspaceProvider({ children }) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [state, dispatch] = useReducer(workspaceReducer, initialState);
  const [isHydrated, setIsHydrated] = useState(false);
  const [persistenceError, setPersistenceError] = useState('');

  // Stable ref so memoized actions can always read the latest state.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Re-fetch workspaces whenever the authenticated user changes.
  // This fixes the case where the context mounts on /login (no cookie → empty
  // list), then the user logs in via client-side navigation and the provider
  // never re-mounts. Keying on user.id ensures we also clear state on logout.
  useEffect(() => {
    // Wait for auth to resolve so we don't issue a speculative fetch.
    if (isAuthLoading) return;

    if (!user) {
      // Logged out – clear workspace state.
      dispatch({ type: 'HYDRATE', payload: { workspaces: [], activeWorkspaceId: null } });
      setIsHydrated(true);
      return;
    }

    setIsHydrated(false);
    fetch('/api/workspaces')
      .then(async (res) => {
        if (res.status === 401) return { workspaces: [] };
        if (!res.ok) throw new Error('Failed to fetch workspaces');
        return res.json();
      })
      .then(({ workspaces }) => {
        const sorted = sortWorkspaces((workspaces ?? []).map(coerceWorkspace));
        dispatch({
          type: 'HYDRATE',
          payload: { workspaces: sorted, activeWorkspaceId: sorted[0]?.id ?? null },
        });
      })
      .catch(() => {
        // Non-fatal: start with an empty workspace list
      })
      .finally(() => setIsHydrated(true));
  }, [user?.id, isAuthLoading]);

  const actions = useMemo(
    () => ({
      createWorkspace(payload) {
        // Build once so the same ID is used in both the reducer and the API.
        const newWorkspace = createWorkspaceFromUpload(payload, stateRef.current.workspaces);

        dispatch({ type: 'CREATE_WORKSPACE', payload: newWorkspace });

        fetch('/api/workspaces', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id:             newWorkspace.id,
            name:           newWorkspace.name,
            fileName:       newWorkspace.fileName,
            students:       newWorkspace.students,
            subjectColumns: newWorkspace.subjectColumns,
            exportColumns:  newWorkspace.exportColumns,
            headerRows:     newWorkspace.headerRows,
          }),
        }).catch(() =>
          setPersistenceError('Workspace created locally but could not be saved to the database.'),
        );
      },

      setActiveWorkspace(workspaceId) {
        dispatch({ type: 'SET_ACTIVE_WORKSPACE', payload: { workspaceId } });
      },

      removeWorkspace(workspaceId) {
        dispatch({ type: 'REMOVE_WORKSPACE', payload: { workspaceId } });
        fetch(`/api/workspaces/${workspaceId}`, { method: 'DELETE' }).catch(() =>
          setPersistenceError('Failed to delete workspace from the database.'),
        );
      },

      async renameWorkspace(workspaceId, name) {
        const trimmedName = String(name ?? '').trim().slice(0, 255);
        if (!trimmedName) {
          return { ok: false, error: 'Workspace name is required.' };
        }

        try {
          const res = await fetch(`/api/workspaces/${workspaceId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: trimmedName }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            return { ok: false, error: data.error ?? 'Failed to rename workspace.' };
          }
          setPersistenceError('');
          dispatch({
            type: 'RENAME_WORKSPACE',
            payload: {
              workspaceId,
              name: data.name ?? trimmedName,
              updatedAt: data.updatedAt,
            },
          });
          return { ok: true, name: data.name ?? trimmedName };
        } catch {
          const message = 'Failed to rename workspace in the database.';
          setPersistenceError(message);
          return { ok: false, error: message };
        }
      },

      setSearchQuery(workspaceId, query) {
        dispatch({ type: 'SET_SEARCH_QUERY', payload: { workspaceId, query } });
      },

      setSelectedStudent(workspaceId, rowId) {
        dispatch({ type: 'SET_SELECTED_STUDENT', payload: { workspaceId, rowId } });
      },

      toggleManualCourse(workspaceId, rowId, courseKey) {
        const workspace = stateRef.current.workspaces.find((w) => w.id === workspaceId);
        const currentSel = workspace?.manualSelections?.[rowId] ?? {
          selectedCourseKeys: [],
          reviewedAt: null,
          lastEditedAt: null,
        };
        const newKeys = currentSel.selectedCourseKeys.includes(courseKey)
          ? currentSel.selectedCourseKeys.filter((k) => k !== courseKey)
          : [...currentSel.selectedCourseKeys, courseKey];
        const now = new Date().toISOString();

        dispatch({ type: 'TOGGLE_MANUAL_COURSE', payload: { workspaceId, rowId, courseKey } });

        fetch(`/api/workspaces/${workspaceId}/manual-selections`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rowId,
            selectedCourseKeys: newKeys,
            reviewedAt:         currentSel.reviewedAt,
            lastEditedAt:       now,
          }),
        }).catch(() => setPersistenceError('Failed to save course selection.'));
      },

      setManualCourses(workspaceId, rowId, courseKeys, shouldSelect) {
        const workspace = stateRef.current.workspaces.find((w) => w.id === workspaceId);
        const currentSel = workspace?.manualSelections?.[rowId] ?? {
          selectedCourseKeys: [],
          reviewedAt: null,
          lastEditedAt: null,
        };
        const targetSet = new Set(courseKeys);
        const newKeys = shouldSelect
          ? Array.from(new Set([...currentSel.selectedCourseKeys, ...courseKeys]))
          : currentSel.selectedCourseKeys.filter((k) => !targetSet.has(k));
        const now = new Date().toISOString();

        dispatch({
          type: 'SET_MANUAL_COURSES',
          payload: { workspaceId, rowId, selectedCourseKeys: newKeys, lastEditedAt: now },
        });

        fetch(`/api/workspaces/${workspaceId}/manual-selections`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rowId,
            selectedCourseKeys: newKeys,
            reviewedAt:         currentSel.reviewedAt,
            lastEditedAt:       now,
          }),
        }).catch(() => setPersistenceError('Failed to save course selection.'));
      },

      saveStudentReview(workspaceId, rowId) {
        const workspace = stateRef.current.workspaces.find((w) => w.id === workspaceId);
        const currentSel = workspace?.manualSelections?.[rowId] ?? {
          selectedCourseKeys: [],
          reviewedAt: null,
          lastEditedAt: null,
        };
        const now = new Date().toISOString();

        dispatch({ type: 'SAVE_STUDENT_REVIEW', payload: { workspaceId, rowId } });

        fetch(`/api/workspaces/${workspaceId}/manual-selections`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rowId,
            selectedCourseKeys: currentSel.selectedCourseKeys,
            reviewedAt:         now,
            lastEditedAt:       now,
          }),
        }).catch(() => setPersistenceError('Failed to save student review.'));
      },

      resetStudentReview(workspaceId, rowId) {
        dispatch({ type: 'RESET_STUDENT_REVIEW', payload: { workspaceId, rowId } });

        fetch(
          `/api/workspaces/${workspaceId}/manual-selections?rowId=${encodeURIComponent(rowId)}`,
          { method: 'DELETE' },
        ).catch(() => setPersistenceError('Failed to reset student review.'));
      },

      async loadWorkspace(workspaceId) {
        const ws = stateRef.current.workspaces.find((w) => w.id === workspaceId);
        // Skip if already fully loaded (not shallow) or doesn't exist.
        if (!ws?.isShallow) return;

        try {
          const res = await fetch(`/api/workspaces/${workspaceId}`);
          if (!res.ok) return;
          const data = await res.json();
          if (data.workspace) {
            dispatch({ type: 'MERGE_WORKSPACE', payload: coerceWorkspace(data.workspace) });
          }
        } catch {
          // Silent fail — workspace page handles the empty state
        }
      },

      async addPaperStudent(workspaceId, { id, name_en, name_ar, selectedCourseKeys }) {
        const res = await fetch(`/api/workspaces/${workspaceId}/students`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, name_en, name_ar, selectedCourseKeys }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.error || 'Failed to add student.');
        }

        dispatch({
          type: 'ADD_PAPER_STUDENT',
          payload: {
            workspaceId,
            student: data.student,
            manualSelection: data.manualSelection,
          },
        });

        return data.student;
      },
    }),
    [],
  );

  const activeWorkspace = useMemo(
    () => state.workspaces.find((workspace) => workspace.id === state.activeWorkspaceId) ?? null,
    [state.activeWorkspaceId, state.workspaces],
  );

  const value = useMemo(
    () => ({
      ...state,
      activeWorkspace,
      actions,
      isHydrated,
      persistenceError,
    }),
    [activeWorkspace, actions, isHydrated, persistenceError, state],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceContext() {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error('useWorkspaceContext must be used within a WorkspaceProvider.');
  }

  return context;
}
