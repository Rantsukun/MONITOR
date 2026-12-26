import type { ProjectStatus } from '../types';

export interface ProjectPresetItem {
  code: string;
  name: string;
  location: string;
  status: ProjectStatus;
  notes: string;
}

/**
 * Exact 11 tunneling projects transcribed from the user's uploaded screenshots.
 */
export const PROJECTS_PRESET: ProjectPresetItem[] = [
  {
    code: 'P25-999',
    name: 'GREEN OASIS - RFX 14B',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P25-1072',
    name: 'CONCORD - STORM WATER SYSTEM',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P26-1143',
    name: 'DAR ALWD - NO. 302-215',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P26-1078',
    name: 'GREEN OASIS - RFX 063',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P25-1068',
    name: 'TRISTAR - RFX-2132400014',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P25-1055',
    name: 'HILLS & FORT CONSTRUCTION LLC - HIGH-SPEED RAIL PROJECT (DUBAI SECTION)',
    location: 'Dubai',
    status: 'active',
    notes: '',
  },
  {
    code: 'P25-985',
    name: 'GREEN OASIS - IN 106 IRRIGATION',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P26-1101',
    name: 'SABC - ALSHEIKH ZAYED ROAD',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P26-1105',
    name: 'ELNITCO - AWAFI PHASE 1',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P26-1163',
    name: 'ARIFCO - AL LISSALI',
    location: '',
    status: 'active',
    notes: '',
  },
  {
    code: 'P26-1080',
    name: 'SEDE - PROJECT NEXUS',
    location: '',
    status: 'active',
    notes: '',
  },
];
