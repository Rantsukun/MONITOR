# TBM Fleet Ledger — Security Specification

## 1. Data Invariants
1. Every document in `/projects/{projectId}`, `/machines/{machineId}`, and `/machines/{machineId}/transfers/{transferId}` belongs strictly to one authenticated, email-verified user identified by `ownerId == request.auth.uid`.
2. `ownerId` and `createdAt` are immutable after document creation.
3. All document IDs (`projectId`, `machineId`, `transferId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters long.
4. No shadow/ghost fields are allowed on create (`keys().hasAll(...) && keys().hasOnly(...)`) or update (`diff().affectedKeys().hasOnly(...)`).
5. When a `Machine` references a non-empty `currentProjectId`, that project document must exist and be owned by `request.auth.uid`.
6. Every `TransferRecord` under `/machines/{machineId}/transfers/{transferId}` must have `machineId == path machineId` and its parent machine document must exist and be owned by `request.auth.uid`.
7. `receivedDate` and required `transferDate` must strictly match `^\d{4}-\d{2}-\d{2}$`.
8. `diameterMeters` must be a valid number between `0.5` and `25`.
9. `createdAt` and `updatedAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on update.
10. All `list` queries enforce `resource.data.ownerId == request.auth.uid` server-side so unauthenticated or cross-tenant scraping is impossible.
11. No PII (`email`, `phone`, `address`) is stored in Firestore collections.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Machine Read**: User B attempts `get /machines/m1` where `m1.ownerId == userA`. Expected: `PERMISSION_DENIED`.
2. **Unscoped List Scraping**: User B attempts `list /machines` without `where('ownerId', '==', userB)`. Expected: `PERMISSION_DENIED`.
3. **Owner Spoofing on Create**: User A attempts `create /projects/p1` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
4. **Unverified Email Write**: User with `email_verified: false` attempts `create /machines/m1`. Expected: `PERMISSION_DENIED`.
5. **Shadow Ghost Field on Create**: User A sends `create /machines/m1` including extra field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
6. **Shadow Ghost Field on Update**: User A sends `update /machines/m1` changing `notes` plus ghost field `verified: true`. Expected: `PERMISSION_DENIED`.
7. **Orphaned Project Reference**: User A sends `create /machines/m1` with `currentProjectId: "nonexistent-project"`. Expected: `PERMISSION_DENIED`.
8. **Cross-Tenant Project Assignment**: User A sends `update /machines/m1` setting `currentProjectId` to User B's project ID. Expected: `PERMISSION_DENIED`.
9. **ID Poisoning**: User A attempts `create /machines/<150-char-invalid-id>` containing spaces or slashes. Expected: `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: User A attempts `create /projects/p1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`. Expected: `PERMISSION_DENIED`.
11. **Malformed Date & Out-of-Range Bore Diameter**: User A attempts `create /machines/m1` with `receivedDate: "24/12/2026"` or `diameterMeters: 999`. Expected: `PERMISSION_DENIED`.
12. **Transfer Master Gate Bypass**: User A attempts `create /machines/userB_machine/transfers/t1` with `machineId: "userB_machine"`. Expected: `PERMISSION_DENIED`.
