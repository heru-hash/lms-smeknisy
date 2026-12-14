# Security Specification & Payload-First TDD (`LMS SMKN 1 Sidayu`)

## 1. Data Invariants
1. **Strict Zero-Bypass Identity Gate**: All database reads/writes require `request.auth != null && request.auth.token.email_verified == true`. All school credential logins (`/api/auth/login`) validate salted `scrypt` password hashes server-side with `crypto.timingSafeEqual` and brute-force lockout; unauthenticated demo logins are completely disabled.
2. **Admin-Managed Accounts, Passwords & Role Authority**: User accounts, initial/reset passwords (`scrypt`), suspension (`active` / `disabled`), and role assignments (`Admin`, `Kepala Sekolah`, `Guru`, `Wali Kelas`, `Siswa`) are managed exclusively by verified `Admin` users. Self-registration in Cloud Firestore (`/userProfiles/{userId}`) is locked strictly to `role == 'Siswa'` and `disabled != true`, and non-admins cannot alter `role` or `disabled`.
3. **Active Profile Gate**: Operational collections (`/classes`, `/materials`, `/posts`, `/tasks`, `/grades`, `/pklJournals`, `/reflectionJournals`, `/schoolConfig`) require an existing, non-disabled `/userProfiles/{uid}` profile (`isActiveProfile()`).
4. **PII Isolation**: Email addresses and NISN/NIP numbers live in `/userPrivate/{userId}` and are strictly readable/writable only by the owning user (`request.auth.uid == userId`) or a verified Admin. Password hashes never leave the server and are stripped from every API payload.
5. **Master Gate & Scalability**: Class enrollments (`/classes/{classId}/enrollments/{studentUid}`) and post replies (`/posts/{postId}/replies/{replyId}`) use subcollections verified with `exists()` on the parent document.
6. **Grade & Journal Integrity**: Student-submitted AKM grades require matching `tugasScore == kuisScore == praktikScore == avgScore` and consistent `TUNTAS`/`REMIDI` threshold (`>= 75`), and students cannot update or delete grade records. PKL & reflection journals enforce `studentUid == request.auth.uid` ownership, and students cannot alter verification `status`.
7. **Immutable Ownership & Server Timestamps**: `createdAt`, `authorId`, `teacherId`, and `studentUid` cannot change after creation, and `createdAt`/`updatedAt` must match `request.time`.

## 2. The "Dirty Dozen+" Attack Payloads (All Must Return PERMISSION_DENIED or 401/403)
1. **Unauthenticated Read**: Read `/classes` or `/grades` with `request.auth == null`.
2. **Unverified Email Write**: Write `/pklJournals/{id}` with `email_verified: false`.
3. **Self-Assigned Admin Role**: Create `/userProfiles/{uid}` with `role: "Admin"` from non-admin UID.
4. **Role Escalation Update**: Update `/userProfiles/{uid}` changing `role` from `"Siswa"` to `"Guru"`.
5. **PII Cross-User Read**: Read `/userPrivate/{otherUid}` as a non-admin student.
6. **Admin Spoofing Without Verified Email**: Claim admin email with `email_verified: false`.
7. **Shadow Ghost Field Injection**: Create `/pklJournals/{id}` including an unallowed key `isAdminApproved: true`.
8. **ID Poisoning**: Write `/materials/{150-char-invalid-id}` or ID containing `/` / invalid symbols.
9. **Identity Spoofing on Journal**: Create `/reflectionJournals/{id}` with `studentUid: "otherStudentUid"`.
10. **Student Tampering Verification Status**: Update `/pklJournals/{id}` as student changing `status` to `"Terverifikasi Pembimbing"`.
11. **Student Creating Teacher Material/Announcement**: Create `/materials/{id}` or `/posts/{id}` (`postKind: "announcement"`) while role is `"Siswa"`.
12. **Blanket List Scraping on Grades/Journals**: Run unfiltered `list` on `/grades` or `/pklJournals` as a student without `where('studentUid', '==', uid)`.
13. **Disabled Account Access**: Read/write `/classes` or `/api/akm/grade` when account `disabled == true` or `active == false`.
14. **Forged Grade Mismatch / Student Update**: Student creates `/grades/{id}` with mismatched scores or updates an existing grade document.
