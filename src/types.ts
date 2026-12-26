import type { Timestamp } from 'firebase/firestore';

export type ProjectStatus = 'active' | 'planned' | 'completed';

export type MachineType =
  | 'EPB Shield'
  | 'Slurry Shield'
  | 'Hard Rock Gripper'
  | 'Double Shield'
  | 'Micro-TBM';

export type MachineStatus =
  | 'active'
  | 'scheduled_transfer'
  | 'transferred'
  | 'maintenance'
  | 'yard';

export interface ProjectRecord {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  location: string;
  status: ProjectStatus;
  notes: string;
  lines?: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface MachineRecord {
  id: string;
  ownerId: string;
  serialNumber: string;
  name: string;
  manufacturer: string;
  machineType: MachineType;
  diameterMeters: number;
  currentProjectId: string;
  currentProjectName: string;
  currentLine?: string;
  previousProjectId?: string;
  previousProjectName?: string;
  previousLine?: string;
  previousMoveDate?: string; // YYYY-MM-DD or ''
  receivedDate: string; // YYYY-MM-DD
  transferDate: string; // YYYY-MM-DD or ''
  status: MachineStatus;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface TransferRecord {
  id: string;
  ownerId: string;
  machineId: string;
  fromProjectId: string;
  fromProjectName: string;
  toProjectId: string;
  toProjectName: string;
  fromLine?: string;
  toLine?: string;
  receivedDate: string; // YYYY-MM-DD
  transferDate: string; // YYYY-MM-DD
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ProjectInput = Pick<
  ProjectRecord,
  'name' | 'code' | 'location' | 'status' | 'notes' | 'lines'
>;

export type MachineInput = Pick<
  MachineRecord,
  | 'serialNumber'
  | 'name'
  | 'manufacturer'
  | 'machineType'
  | 'diameterMeters'
  | 'currentProjectId'
  | 'currentProjectName'
  | 'currentLine'
  | 'receivedDate'
  | 'transferDate'
  | 'status'
  | 'notes'
>;

export const MACHINE_TYPES: MachineType[] = [
  'EPB Shield',
  'Slurry Shield',
  'Hard Rock Gripper',
  'Double Shield',
  'Micro-TBM',
];

export const MACHINE_STATUS_LABELS: Record<MachineStatus, string> = {
  active: 'On Site',
  scheduled_transfer: 'Transfer Scheduled',
  transferred: 'Transferred',
  maintenance: 'Maintenance',
  yard: 'In Workshop',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Active',
  planned: 'Planned',
  completed: 'Completed',
};

export const CENTRAL_YARD_LABEL = 'Workshop';
export const WORKSHOP_LABEL = 'Workshop';

export function displayLocationLabel(projectId: string, projectName?: string): string {
  if (!projectId) {
    if (!projectName || projectName === 'Central Equipment Yard' || projectName === 'Workshop / Maintenance') {
      return WORKSHOP_LABEL;
    }
    return projectName;
  }
  return projectName || WORKSHOP_LABEL;
}

export type WorkspaceTab = 'fleet' | 'timeline' | 'projects';
