import pool from '@/lib/db';
import { createLog } from '@/lib/logger';
import { buildPaperOnlyStudentRecord, coerceDisplayValue, normalizeValue } from '@/src/utils/students';
import { NextResponse } from 'next/server';

function parseJsonSafe(value, fallback) {
  if (typeof value === 'object' && value !== null) return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

async function hasWorkspaceAccess(workspaceId, userId, role) {
  if (role === 'admin') return true;
  const [rows] = await pool.query(
    'SELECT id FROM workspace_assignments WHERE workspace_id = ? AND user_id = ?',
    [workspaceId, userId],
  );
  return rows.length > 0;
}

// -------------------------------------------------------
// POST /api/workspaces/[id]/students
// Add a new paper-only student (not on system) to a workspace.
// Allowed for any user with access to the workspace.
//
// Body: {
//   id:                 string,
//   name_en?:           string,
//   name_ar?:           string,
//   selectedCourseKeys: string[],
// }
// -------------------------------------------------------
export async function POST(request, { params }) {
  const userId   = Number(request.headers.get('x-user-id'));
  const username = request.headers.get('x-username') ?? '';
  const role     = request.headers.get('x-user-role') ?? 'user';
  const { id: workspaceId } = await params;

  if (!(await hasWorkspaceAccess(workspaceId, userId, role))) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const studentId = coerceDisplayValue(body?.id);
  const nameEn    = coerceDisplayValue(body?.name_en);
  const nameAr    = coerceDisplayValue(body?.name_ar);

  if (!studentId) {
    return NextResponse.json({ error: 'Student ID is required.' }, { status: 400 });
  }

  if (!nameEn && !nameAr) {
    return NextResponse.json(
      { error: 'Please provide at least an English or Arabic student name.' },
      { status: 400 },
    );
  }

  const [rows] = await pool.query(
    'SELECT id, name, students, subject_columns FROM workspaces WHERE id = ?',
    [workspaceId],
  );
  const workspace = rows[0];
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  const students = parseJsonSafe(workspace.students, []);
  const subjectColumns = parseJsonSafe(workspace.subject_columns, []);

  const normalizedNewId = normalizeValue(studentId);
  if (students.some((student) => normalizeValue(student.id) === normalizedNewId)) {
    return NextResponse.json(
      { error: 'A student with this ID already exists in this workspace.' },
      { status: 409 },
    );
  }

  const validKeySet = new Set(subjectColumns.map((subject) => subject.key));
  const selectedCourseKeys = Array.isArray(body?.selectedCourseKeys)
    ? Array.from(new Set(body.selectedCourseKeys.filter((key) => validKeySet.has(key))))
    : [];

  const rowId = `paper-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const newStudent = buildPaperOnlyStudentRecord(
    { rowId, id: studentId, name_en: nameEn, name_ar: nameAr },
    subjectColumns,
  );

  const nextStudents = [...students, newStudent];
  const now = new Date();
  const nowIso = now.toISOString();

  await pool.query(
    'UPDATE workspaces SET students = ?, updated_at = NOW() WHERE id = ?',
    [JSON.stringify(nextStudents), workspaceId],
  );

  await pool.query(
    `INSERT INTO manual_selections
       (workspace_id, row_id, selected_course_keys, reviewed_at, last_edited_at, reviewed_by)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       selected_course_keys = VALUES(selected_course_keys),
       reviewed_at          = VALUES(reviewed_at),
       last_edited_at       = VALUES(last_edited_at),
       reviewed_by          = VALUES(reviewed_by)`,
    [
      workspaceId,
      rowId,
      JSON.stringify(selectedCourseKeys),
      now,
      now,
      userId || null,
    ],
  );

  await createLog(userId, username, 'add_paper_student', {
    workspaceId,
    studentRowId: rowId,
    details: {
      workspaceName: workspace.name,
      studentId,
      nameEn,
      nameAr,
      courseCount: selectedCourseKeys.length,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      student: newStudent,
      manualSelection: {
        selectedCourseKeys,
        reviewedAt: nowIso,
        lastEditedAt: nowIso,
      },
    },
    { status: 201 },
  );
}
