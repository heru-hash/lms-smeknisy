/**
 * Payload-First Security Test Specification for firestore.rules
 * Covers the Dirty Dozen attack vectors against LMS SMKN 1 Sidayu rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on classes',
    collectionPath: '/classes/cls_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email write on PKL journal',
    collectionPath: '/pklJournals/pkl_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { studentUid: 'student_1', status: 'Tercatat' },
  },
  {
    id: 3,
    name: 'Self-assigned Admin role during registration',
    collectionPath: '/userProfiles/student_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'student_1', displayName: 'Attacker', role: 'Admin', className: 'X TKJ 1', major: 'TKJ' },
  },
  {
    id: 4,
    name: 'Privilege escalation updating own role to Guru',
    collectionPath: '/userProfiles/student_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'Guru' },
  },
  {
    id: 5,
    name: 'Cross-user PII read on userPrivate',
    collectionPath: '/userPrivate/student_2',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Spoofed admin email with email_verified=false',
    collectionPath: '/admins/attacker_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow ghost field injection on PKL journal',
    collectionPath: '/pklJournals/pkl_ghost',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { studentUid: 'student_1', isAdminApproved: true },
  },
  {
    id: 8,
    name: 'ID poisoning exceeding 128 chars',
    collectionPath: `/materials/${'a'.repeat(150)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Identity spoofing on reflection journal',
    collectionPath: '/reflectionJournals/ref_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { studentUid: 'victim_uid', methodId: 'segitiga' },
  },
  {
    id: 10,
    name: 'Student self-verifying PKL journal status',
    collectionPath: '/pklJournals/pkl_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'Terverifikasi Pembimbing' },
  },
  {
    id: 11,
    name: 'Student creating course material',
    collectionPath: '/materials/mat_fake',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { authorId: 'student_1', courseId: 'cls_1' },
  },
  {
    id: 12,
    name: 'Unscoped blanket list query on grades by student',
    collectionPath: '/grades',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Suspended account attempting read on classes',
    collectionPath: '/classes/cls_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Student forging mismatched grade or updating grade record',
    collectionPath: '/grades/grd_fake',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { tugasScore: 100, avgScore: 100 },
  },
];
