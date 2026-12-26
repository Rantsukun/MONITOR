import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CENTRAL_YARD_LABEL,
  WORKSHOP_LABEL,
  type MachineInput,
  type MachineRecord,
  type MachineStatus,
  type ProjectInput,
  type ProjectRecord,
  type TransferRecord,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  FIELD_LIMITS,
  generateDocId,
  sanitizeLines,
  sanitizeString,
  todayIso,
  validateMachineInput,
  validateProjectInput,
  validateTransferDates,
} from './validation';
import { AVN_FLEET_PRESET } from './avnFleetPreset';
import { PROJECTS_PRESET } from './projectsPreset';

const PROJECTS_PATH = 'projects';
const MACHINES_PATH = 'machines';

function resolveLocationName(
  projectId: string,
  projectName: string,
  status: MachineStatus,
): string {
  if (projectId) return sanitizeString(projectName, FIELD_LIMITS.machineName);
  if (status === 'maintenance') return WORKSHOP_LABEL;
  return CENTRAL_YARD_LABEL;
}

export function subscribeProjects(
  uid: string,
  onData: (projects: ProjectRecord[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(collection(db, PROJECTS_PATH), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ProjectRecord, 'id'>),
      }));
      items.sort((a, b) =>
        a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' }),
      );
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, PROJECTS_PATH);
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export function subscribeMachines(
  uid: string,
  onData: (machines: MachineRecord[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(collection(db, MACHINES_PATH), where('ownerId', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MachineRecord, 'id'>),
      }));
      items.sort((a, b) =>
        a.serialNumber.localeCompare(b.serialNumber, undefined, {
          numeric: true,
          sensitivity: 'base',
        }),
      );
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, MACHINES_PATH);
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function fetchMachineTransfers(
  uid: string,
  machineId: string,
): Promise<TransferRecord[]> {
  const path = `${MACHINES_PATH}/${machineId}/transfers`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snapshot = await getDocs(q);
    const records = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TransferRecord, 'id'>),
    }));
    records.sort((a, b) => {
      const dateCmp = b.transferDate.localeCompare(a.transferDate);
      if (dateCmp !== 0) return dateCmp;
      const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
      const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
      return bMs - aMs;
    });
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createProject(uid: string, input: ProjectInput): Promise<string> {
  const validationErr = validateProjectInput(input);
  if (validationErr) throw new Error(validationErr);

  const id = generateDocId('prj');
  const path = `${PROJECTS_PATH}/${id}`;
  try {
    await setDoc(doc(db, PROJECTS_PATH, id), {
      ownerId: uid,
      name: sanitizeString(input.name, FIELD_LIMITS.projectName),
      code: sanitizeString(input.code, FIELD_LIMITS.projectCode),
      location: sanitizeString(input.location, FIELD_LIMITS.projectLocation),
      status: input.status,
      notes: sanitizeString(input.notes, FIELD_LIMITS.projectNotes),
      lines: sanitizeLines(input.lines),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProject(
  projectId: string,
  input: ProjectInput,
  assignedMachines: MachineRecord[],
): Promise<void> {
  const validationErr = validateProjectInput(input);
  if (validationErr) throw new Error(validationErr);

  const cleanName = sanitizeString(input.name, FIELD_LIMITS.projectName);
  const path = `${PROJECTS_PATH}/${projectId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, PROJECTS_PATH, projectId), {
      name: cleanName,
      code: sanitizeString(input.code, FIELD_LIMITS.projectCode),
      location: sanitizeString(input.location, FIELD_LIMITS.projectLocation),
      status: input.status,
      notes: sanitizeString(input.notes, FIELD_LIMITS.projectNotes),
      lines: sanitizeLines(input.lines),
      updatedAt: serverTimestamp(),
    });

    // Keep denormalized project name synced on assigned machines
    for (const machine of assignedMachines) {
      if (machine.currentProjectId === projectId && machine.currentProjectName !== cleanName) {
        batch.update(doc(db, MACHINES_PATH, machine.id), {
          currentProjectName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectAndUnassign(
  uid: string,
  projectId: string,
  assignedMachines: MachineRecord[],
): Promise<void> {
  const path = `${PROJECTS_PATH}/${projectId}`;
  const moveDate = todayIso();
  try {
    const batch = writeBatch(db);
    for (const machine of assignedMachines) {
      if (machine.currentProjectId === projectId) {
        const fromName = resolveLocationName(
          machine.currentProjectId,
          machine.currentProjectName,
          machine.status,
        );
        const fromLine = sanitizeString(machine.currentLine ?? '', FIELD_LIMITS.lineName);
        const nextStatus: MachineStatus = machine.status === 'active' ? 'yard' : machine.status;
        const toName = resolveLocationName('', CENTRAL_YARD_LABEL, nextStatus);
        const transferId = generateDocId('trf');

        batch.set(doc(db, `${MACHINES_PATH}/${machine.id}/transfers`, transferId), {
          ownerId: uid,
          machineId: machine.id,
          fromProjectId: machine.currentProjectId,
          fromProjectName: fromName,
          toProjectId: '',
          toProjectName: toName,
          fromLine,
          toLine: '',
          receivedDate: machine.receivedDate,
          transferDate: moveDate,
          notes: 'Project deleted — machine returned to Workshop.',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.update(doc(db, MACHINES_PATH, machine.id), {
          currentProjectId: '',
          currentProjectName: CENTRAL_YARD_LABEL,
          currentLine: '',
          previousProjectId: machine.currentProjectId,
          previousProjectName: fromName,
          previousLine: fromLine,
          previousMoveDate: moveDate,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.delete(doc(db, PROJECTS_PATH, projectId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMachine(uid: string, input: MachineInput): Promise<string> {
  const validationErr = validateMachineInput(input);
  if (validationErr) throw new Error(validationErr);

  const id = generateDocId('tbm');
  const path = `${MACHINES_PATH}/${id}`;
  const projectName = input.currentProjectId
    ? sanitizeString(input.currentProjectName, FIELD_LIMITS.machineName)
    : CENTRAL_YARD_LABEL;

  try {
    await setDoc(doc(db, MACHINES_PATH, id), {
      ownerId: uid,
      serialNumber: sanitizeString(input.serialNumber, FIELD_LIMITS.serialNumber),
      name: sanitizeString(input.name, FIELD_LIMITS.machineName),
      manufacturer: sanitizeString(input.manufacturer, FIELD_LIMITS.manufacturer),
      machineType: input.machineType,
      diameterMeters: Number(input.diameterMeters),
      currentProjectId: input.currentProjectId,
      currentProjectName: projectName,
      currentLine: input.currentProjectId
        ? sanitizeString(input.currentLine ?? '', FIELD_LIMITS.lineName)
        : '',
      receivedDate: input.receivedDate,
      transferDate: input.transferDate,
      status: input.status,
      notes: sanitizeString(input.notes, FIELD_LIMITS.machineNotes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMachine(
  uid: string,
  machineId: string,
  input: MachineInput,
  previousMachine?: MachineRecord | null,
): Promise<void> {
  const validationErr = validateMachineInput(input);
  if (validationErr) throw new Error(validationErr);

  const path = `${MACHINES_PATH}/${machineId}`;
  const projectName = input.currentProjectId
    ? sanitizeString(input.currentProjectName, FIELD_LIMITS.machineName)
    : CENTRAL_YARD_LABEL;
  const cleanLine = input.currentProjectId
    ? sanitizeString(input.currentLine ?? '', FIELD_LIMITS.lineName)
    : '';

  const basePayload: Record<string, unknown> = {
    serialNumber: sanitizeString(input.serialNumber, FIELD_LIMITS.serialNumber),
    name: sanitizeString(input.name, FIELD_LIMITS.machineName),
    manufacturer: sanitizeString(input.manufacturer, FIELD_LIMITS.manufacturer),
    machineType: input.machineType,
    diameterMeters: Number(input.diameterMeters),
    currentProjectId: input.currentProjectId,
    currentProjectName: projectName,
    currentLine: cleanLine,
    receivedDate: input.receivedDate,
    transferDate: input.transferDate,
    status: input.status,
    notes: sanitizeString(input.notes, FIELD_LIMITS.machineNotes),
    updatedAt: serverTimestamp(),
  };

  try {
    if (previousMachine) {
      const prevLine = sanitizeString(previousMachine.currentLine ?? '', FIELD_LIMITS.lineName);
      const prevLoc = resolveLocationName(
        previousMachine.currentProjectId,
        previousMachine.currentProjectName,
        previousMachine.status,
      );
      const nextLoc = resolveLocationName(input.currentProjectId, projectName, input.status);
      const locationChanged =
        previousMachine.currentProjectId !== input.currentProjectId ||
        prevLine !== cleanLine ||
        (previousMachine.status === 'maintenance') !== (input.status === 'maintenance');

      if (locationChanged) {
        const moveDate = input.transferDate || todayIso();
        const transferId = generateDocId('trf');
        const note =
          input.status === 'maintenance' && previousMachine.status !== 'maintenance'
            ? 'Sent to workshop / maintenance.'
            : previousMachine.status === 'maintenance' && input.status !== 'maintenance'
              ? 'Returned from workshop / maintenance.'
              : 'Updated site or line assignment.';

        const batch = writeBatch(db);
        batch.set(doc(db, `${MACHINES_PATH}/${machineId}/transfers`, transferId), {
          ownerId: uid,
          machineId,
          fromProjectId: previousMachine.currentProjectId,
          fromProjectName: prevLoc,
          toProjectId: input.currentProjectId,
          toProjectName: nextLoc,
          fromLine: prevLine,
          toLine: cleanLine,
          receivedDate: previousMachine.receivedDate,
          transferDate: moveDate,
          notes: note,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, MACHINES_PATH, machineId), {
          ...basePayload,
          previousProjectId: previousMachine.currentProjectId,
          previousProjectName: prevLoc,
          previousLine: prevLine,
          previousMoveDate: moveDate,
        });
        await batch.commit();
        return;
      }
    }

    await updateDoc(doc(db, MACHINES_PATH, machineId), basePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMachineWithHistory(uid: string, machineId: string): Promise<void> {
  const path = `${MACHINES_PATH}/${machineId}`;
  try {
    const historyRef = collection(db, `${path}/transfers`);
    const snap = await getDocs(query(historyRef, where('ownerId', '==', uid), limit(100)));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, MACHINES_PATH, machineId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface TransferMachinePayload {
  machine: MachineRecord;
  toProjectId: string;
  toProjectName: string;
  toLine: string;
  transferDate: string; // closes previous assignment
  newReceivedDate: string; // starts new assignment
  newStatus: MachineStatus;
  notes: string;
}

export async function transferMachine(
  uid: string,
  payload: TransferMachinePayload,
): Promise<string> {
  const dateErr = validateTransferDates(
    payload.machine.receivedDate,
    payload.transferDate,
    payload.newReceivedDate,
  );
  if (dateErr) throw new Error(dateErr);

  const transferId = generateDocId('trf');
  const toName = resolveLocationName(
    payload.toProjectId,
    payload.toProjectName,
    payload.newStatus,
  );
  const storedProjectName = payload.toProjectId
    ? sanitizeString(payload.toProjectName, FIELD_LIMITS.machineName)
    : CENTRAL_YARD_LABEL;
  const fromName = resolveLocationName(
    payload.machine.currentProjectId,
    payload.machine.currentProjectName,
    payload.machine.status,
  );
  const fromLine = sanitizeString(payload.machine.currentLine ?? '', FIELD_LIMITS.lineName);
  const toLine = payload.toProjectId
    ? sanitizeString(payload.toLine ?? '', FIELD_LIMITS.lineName)
    : '';
  const cleanNotes = sanitizeString(payload.notes, FIELD_LIMITS.transferNotes);

  const machineRef = doc(db, MACHINES_PATH, payload.machine.id);
  const transferRef = doc(db, `${MACHINES_PATH}/${payload.machine.id}/transfers`, transferId);

  try {
    const batch = writeBatch(db);
    batch.set(transferRef, {
      ownerId: uid,
      machineId: payload.machine.id,
      fromProjectId: payload.machine.currentProjectId,
      fromProjectName: fromName,
      toProjectId: payload.toProjectId,
      toProjectName: toName,
      fromLine,
      toLine,
      receivedDate: payload.machine.receivedDate,
      transferDate: payload.transferDate,
      notes: cleanNotes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(machineRef, {
      currentProjectId: payload.toProjectId,
      currentProjectName: storedProjectName,
      currentLine: toLine,
      previousProjectId: payload.machine.currentProjectId,
      previousProjectName: fromName,
      previousLine: fromLine,
      previousMoveDate: payload.transferDate,
      receivedDate: payload.newReceivedDate,
      transferDate: '',
      status: payload.newStatus,
      notes: cleanNotes
        ? sanitizeString(cleanNotes, FIELD_LIMITS.machineNotes)
        : payload.machine.notes,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return transferId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${MACHINES_PATH}/${payload.machine.id}`);
  }
}

export async function deleteTransferRecord(machineId: string, transferId: string): Promise<void> {
  const path = `${MACHINES_PATH}/${machineId}/transfers/${transferId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicit user-triggered sample loader (<= 8 docs total, commits projects before machines
 * so strict exists()/get() rules pass cleanly). Never runs automatically on mount.
 */
export async function loadSampleFleet(uid: string): Promise<void> {
  const p1Id = generateDocId('prj');
  const p2Id = generateDocId('prj');
  const p3Id = generateDocId('prj');

  const sampleProjects = [
    {
      id: p1Id,
      name: 'Metro Line 4 — North Drive',
      code: 'ML4-N',
      location: 'Seattle, WA',
      status: 'active' as const,
      notes: 'Twin-bore transit tunnel running through glacial till and silt.',
    },
    {
      id: p2Id,
      name: 'Harbor Combined Sewer Interceptor',
      code: 'HCS-02',
      location: 'Portland, OR',
      status: 'active' as const,
      notes: 'Deep stormwater conveyance tunnel beneath river crossing.',
    },
    {
      id: p3Id,
      name: 'Alpine Rail Base Tunnel — Lot B',
      code: 'ARBT-B',
      location: 'Denver, CO',
      status: 'planned' as const,
      notes: 'Portal mobilization scheduled for Q2.',
    },
  ];

  const sampleMachines: Array<MachineInput & { id: string }> = [
    {
      id: generateDocId('tbm'),
      serialNumber: 'TBM-S-1042',
      name: 'Herrenknecht EPB S-1042',
      manufacturer: 'Herrenknecht',
      machineType: 'EPB Shield',
      diameterMeters: 9.8,
      currentProjectId: p1Id,
      currentProjectName: sampleProjects[0].name,
      receivedDate: '2025-11-12',
      transferDate: '2027-01-20',
      status: 'scheduled_transfer',
      notes: 'Scheduled to demobilize after North Shaft breakthrough.',
    },
    {
      id: generateDocId('tbm'),
      serialNumber: 'TBM-S-1088',
      name: 'Robbins Crossover XRE-1088',
      manufacturer: 'Robbins',
      machineType: 'Double Shield',
      diameterMeters: 11.4,
      currentProjectId: p1Id,
      currentProjectName: sampleProjects[0].name,
      receivedDate: '2026-02-04',
      transferDate: '',
      status: 'active',
      notes: 'Primary south-bound bore drive operating nominally.',
    },
    {
      id: generateDocId('tbm'),
      serialNumber: 'TBM-SL-412',
      name: 'Kawasaki Mixshield 412',
      manufacturer: 'Kawasaki',
      machineType: 'Slurry Shield',
      diameterMeters: 7.2,
      currentProjectId: p2Id,
      currentProjectName: sampleProjects[1].name,
      receivedDate: '2026-05-18',
      transferDate: '2027-04-30',
      status: 'active',
      notes: 'Under-river crossing segment installation phase.',
    },
    {
      id: generateDocId('tbm'),
      serialNumber: 'TBM-HR-209',
      name: 'Wirth Hard Rock Gripper 209',
      manufacturer: 'Wirth',
      machineType: 'Hard Rock Gripper',
      diameterMeters: 6.5,
      currentProjectId: p3Id,
      currentProjectName: sampleProjects[2].name,
      receivedDate: '2026-10-08',
      transferDate: '2026-12-19',
      status: 'maintenance',
      notes: 'Cutterhead disc refurbishment prior to collar launch.',
    },
    {
      id: generateDocId('tbm'),
      serialNumber: 'TBM-M-055',
      name: 'AVN 1800D Micro-TBM',
      manufacturer: 'Herrenknecht',
      machineType: 'Micro-TBM',
      diameterMeters: 2.2,
      currentProjectId: '',
      currentProjectName: CENTRAL_YARD_LABEL,
      receivedDate: '2026-09-02',
      transferDate: '',
      status: 'yard',
      notes: 'Awaiting utility contract assignment in Workshop.',
    },
  ];

  // Batch 1: commit projects first so exists()/get() rules pass for machines
  try {
    const projectBatch = writeBatch(db);
    for (const p of sampleProjects) {
      projectBatch.set(doc(db, PROJECTS_PATH, p.id), {
        ownerId: uid,
        name: p.name,
        code: p.code,
        location: p.location,
        status: p.status,
        notes: p.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await projectBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, PROJECTS_PATH);
  }

  // Batch 2: commit machines referencing verified projects
  try {
    const machineBatch = writeBatch(db);
    for (const m of sampleMachines) {
      machineBatch.set(doc(db, MACHINES_PATH, m.id), {
        ownerId: uid,
        serialNumber: m.serialNumber,
        name: m.name,
        manufacturer: m.manufacturer,
        machineType: m.machineType,
        diameterMeters: m.diameterMeters,
        currentProjectId: m.currentProjectId,
        currentProjectName: m.currentProjectName,
        receivedDate: m.receivedDate,
        transferDate: m.transferDate,
        status: m.status,
        notes: m.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await machineBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, MACHINES_PATH);
  }
}

/**
 * Idempotently imports the 32 AVN machines transcribed from the user's screenshots.
 * Skips any serial number that already exists in the user's fleet.
 */
export async function importAvnFleet(
  uid: string,
  existingMachines: MachineRecord[],
): Promise<number> {
  const existingSerials = new Set(
    existingMachines.map((m) => m.serialNumber.trim().toUpperCase()),
  );
  const toImport = AVN_FLEET_PRESET.filter(
    (item) => !existingSerials.has(item.serialNumber.trim().toUpperCase()),
  );

  if (toImport.length === 0) return 0;

  const received = todayIso();
  try {
    const batch = writeBatch(db);
    for (const item of toImport) {
      const id = generateDocId('tbm');
      batch.set(doc(db, MACHINES_PATH, id), {
        ownerId: uid,
        serialNumber: sanitizeString(item.serialNumber, FIELD_LIMITS.serialNumber),
        name: sanitizeString(item.name, FIELD_LIMITS.machineName),
        manufacturer: sanitizeString(item.manufacturer, FIELD_LIMITS.manufacturer),
        machineType: item.machineType,
        diameterMeters: item.diameterMeters,
        currentProjectId: '',
        currentProjectName: CENTRAL_YARD_LABEL,
        receivedDate: received,
        transferDate: '',
        status: 'yard',
        notes: sanitizeString(item.notes, FIELD_LIMITS.machineNotes),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return toImport.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, MACHINES_PATH);
  }
}

/**
 * Idempotently imports the 11 projects transcribed from the user's screenshots.
 * Skips any project code that already exists in the user's project list.
 */
export async function importProjectsPreset(
  uid: string,
  existingProjects: ProjectRecord[],
): Promise<number> {
  const existingCodes = new Set(
    existingProjects.map((p) => p.code.trim().toUpperCase()),
  );
  const toImport = PROJECTS_PRESET.filter(
    (item) => !existingCodes.has(item.code.trim().toUpperCase()),
  );

  if (toImport.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const item of toImport) {
      const id = generateDocId('prj');
      batch.set(doc(db, PROJECTS_PATH, id), {
        ownerId: uid,
        name: sanitizeString(item.name, FIELD_LIMITS.projectName),
        code: sanitizeString(item.code, FIELD_LIMITS.projectCode),
        location: sanitizeString(item.location, FIELD_LIMITS.projectLocation),
        status: item.status,
        notes: sanitizeString(item.notes, FIELD_LIMITS.projectNotes),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return toImport.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, PROJECTS_PATH);
  }
}

export async function addProjectLine(project: ProjectRecord, rawLine: string): Promise<string[]> {
  const cleanLine = sanitizeString(rawLine, FIELD_LIMITS.lineName);
  if (!cleanLine) throw new Error('Line name is required.');

  const existing = project.lines ?? [];
  if (existing.some((l) => l.toLowerCase() === cleanLine.toLowerCase())) {
    throw new Error(`Line "${cleanLine}" already exists on ${project.code}.`);
  }
  if (existing.length >= FIELD_LIMITS.maxLines) {
    throw new Error(`Maximum of ${FIELD_LIMITS.maxLines} lines per project.`);
  }

  const nextLines = sanitizeLines([...existing, cleanLine]);
  const path = `${PROJECTS_PATH}/${project.id}`;
  try {
    await updateDoc(doc(db, PROJECTS_PATH, project.id), {
      lines: nextLines,
      updatedAt: serverTimestamp(),
    });
    return nextLines;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeProjectLine(
  project: ProjectRecord,
  lineToRemove: string,
  machines: MachineRecord[],
): Promise<void> {
  const nextLines = (project.lines ?? []).filter((l) => l !== lineToRemove);
  const path = `${PROJECTS_PATH}/${project.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, PROJECTS_PATH, project.id), {
      lines: nextLines,
      updatedAt: serverTimestamp(),
    });
    for (const machine of machines) {
      if (machine.currentProjectId === project.id && machine.currentLine === lineToRemove) {
        batch.update(doc(db, MACHINES_PATH, machine.id), {
          currentLine: '',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function assignMachineToLine(
  uid: string,
  machine: MachineRecord,
  project: ProjectRecord,
  lineName: string,
): Promise<void> {
  const cleanLine = sanitizeString(lineName, FIELD_LIMITS.lineName);
  const cleanProjectName = sanitizeString(project.name, FIELD_LIMITS.projectName);
  const path = `${MACHINES_PATH}/${machine.id}`;
  const nextStatus: MachineStatus = machine.status === 'yard' ? 'active' : machine.status;

  const prevLine = sanitizeString(machine.currentLine ?? '', FIELD_LIMITS.lineName);
  const fromName = resolveLocationName(
    machine.currentProjectId,
    machine.currentProjectName,
    machine.status,
  );
  const moved = machine.currentProjectId !== project.id || prevLine !== cleanLine;
  const moveDate = todayIso();

  try {
    if (moved) {
      const transferId = generateDocId('trf');
      const batch = writeBatch(db);
      batch.set(doc(db, `${MACHINES_PATH}/${machine.id}/transfers`, transferId), {
        ownerId: uid,
        machineId: machine.id,
        fromProjectId: machine.currentProjectId,
        fromProjectName: fromName,
        toProjectId: project.id,
        toProjectName: cleanProjectName,
        fromLine: prevLine,
        toLine: cleanLine,
        receivedDate: machine.receivedDate,
        transferDate: moveDate,
        notes:
          machine.currentProjectId === project.id
            ? `Moved to ${cleanLine} on ${project.code}.`
            : `Assigned to ${project.code} · ${cleanLine}.`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, MACHINES_PATH, machine.id), {
        currentProjectId: project.id,
        currentProjectName: cleanProjectName,
        currentLine: cleanLine,
        previousProjectId: machine.currentProjectId,
        previousProjectName: fromName,
        previousLine: prevLine,
        previousMoveDate: moveDate,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    }

    await updateDoc(doc(db, MACHINES_PATH, machine.id), {
      currentProjectId: project.id,
      currentProjectName: cleanProjectName,
      currentLine: cleanLine,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function unassignMachineLine(uid: string, machine: MachineRecord): Promise<void> {
  const path = `${MACHINES_PATH}/${machine.id}`;
  const prevLine = sanitizeString(machine.currentLine ?? '', FIELD_LIMITS.lineName);
  const moveDate = todayIso();

  try {
    if (prevLine) {
      const fromName = resolveLocationName(
        machine.currentProjectId,
        machine.currentProjectName,
        machine.status,
      );
      const transferId = generateDocId('trf');
      const batch = writeBatch(db);
      batch.set(doc(db, `${MACHINES_PATH}/${machine.id}/transfers`, transferId), {
        ownerId: uid,
        machineId: machine.id,
        fromProjectId: machine.currentProjectId,
        fromProjectName: fromName,
        toProjectId: machine.currentProjectId,
        toProjectName: fromName,
        fromLine: prevLine,
        toLine: '',
        receivedDate: machine.receivedDate,
        transferDate: moveDate,
        notes: `Removed from line ${prevLine}.`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, MACHINES_PATH, machine.id), {
        currentLine: '',
        previousProjectId: machine.currentProjectId,
        previousProjectName: fromName,
        previousLine: prevLine,
        previousMoveDate: moveDate,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    }

    await updateDoc(doc(db, MACHINES_PATH, machine.id), {
      currentLine: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
