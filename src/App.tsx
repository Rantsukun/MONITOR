import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  CalendarRange,
  CheckCircle2,
  FolderKanban,
  Layers,
  LogOut,
  Plus,
  X,
} from 'lucide-react';
import { auth, formatReadableError } from './lib/firebase';
import {
  addProjectLine,
  assignMachineToLine,
  createMachine,
  createProject,
  deleteMachineWithHistory,
  deleteProjectAndUnassign,
  importAvnFleet,
  importProjectsPreset,
  removeProjectLine,
  subscribeMachines,
  subscribeProjects,
  transferMachine,
  unassignMachineLine,
  updateMachine,
  updateProject,
  type TransferMachinePayload,
} from './lib/db';
import { AVN_FLEET_PRESET } from './lib/avnFleetPreset';
import { PROJECTS_PRESET } from './lib/projectsPreset';
import type {
  MachineInput,
  MachineRecord,
  ProjectInput,
  ProjectRecord,
  WorkspaceTab,
} from './types';
import { AuthGate } from './components/AuthGate';
import { FleetTable } from './components/FleetTable';
import { TimelineView } from './components/TimelineView';
import { ProjectsView } from './components/ProjectsView';
import { MachineModal } from './components/MachineModal';
import { TransferModal } from './components/TransferModal';
import { ProjectModal } from './components/ProjectModal';
import { MachineDetailDrawer } from './components/MachineDetailDrawer';
import { ConfirmDialog } from './components/ConfirmDialog';

interface ToastState {
  message: string;
  kind: 'success' | 'error';
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('fleet');

  // Modals & drawer
  const [machineModalOpen, setMachineModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<MachineRecord | null>(null);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState<MachineRecord | null>(null);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);

  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const [deleteMachineTarget, setDeleteMachineTarget] = useState<MachineRecord | null>(null);
  const [deleteProjectTarget, setDeleteProjectTarget] = useState<ProjectRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [importingAvn, setImportingAvn] = useState(false);
  const [importingProjects, setImportingProjects] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setProjects([]);
      setMachines([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    setDataError(null);
    let projectsLoaded = false;
    let machinesLoaded = false;

    const markLoaded = () => {
      if (projectsLoaded && machinesLoaded) {
        setDataLoading(false);
      }
    };

    const unsubProjects = subscribeProjects(
      uid,
      (list) => {
        setProjects(list);
        projectsLoaded = true;
        markLoaded();
      },
      (err) => {
        setDataError(formatReadableError(err));
        setDataLoading(false);
      },
    );

    const unsubMachines = subscribeMachines(
      uid,
      (list) => {
        setMachines(list);
        machinesLoaded = true;
        markLoaded();
      },
      (err) => {
        setDataError(formatReadableError(err));
        setDataLoading(false);
      },
    );

    return () => {
      unsubProjects();
      unsubMachines();
    };
  }, [authReady, uid]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, kind: 'success' | 'error' = 'success') => {
    setToast({ message, kind });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] flex items-center justify-center">
        <div className="text-sm text-[#6E7B88]">Loading TBM Fleet Ledger…</div>
      </div>
    );
  }

  if (!user || !uid) {
    return <AuthGate />;
  }

  const selectedMachine = selectedMachineId
    ? machines.find((m) => m.id === selectedMachineId) ?? null
    : null;

  const handleSaveMachine = async (input: MachineInput, machineId?: string) => {
    if (machineId) {
      const previousMachine = machines.find((m) => m.id === machineId) ?? editingMachine;
      await updateMachine(uid, machineId, input, previousMachine);
      setHistoryRefreshKey((k) => k + 1);
      showToast(`Updated ${input.serialNumber}.`);
    } else {
      await createMachine(uid, input);
      showToast(`Added ${input.serialNumber} to the fleet ledger.`);
    }
  };

  const handleSaveProject = async (input: ProjectInput, projectId?: string) => {
    if (projectId) {
      await updateProject(projectId, input, machines);
      showToast(`Updated project ${input.code}.`);
    } else {
      await createProject(uid, input);
      showToast(`Created project ${input.code}.`);
    }
  };

  const handleConfirmTransfer = async (payload: TransferMachinePayload) => {
    await transferMachine(uid, payload);
    setHistoryRefreshKey((k) => k + 1);
    showToast(`Transferred ${payload.machine.serialNumber} to ${payload.toProjectName}.`);
  };

  const handleConfirmDeleteMachine = async () => {
    if (!deleteMachineTarget) return;
    setDeleting(true);
    try {
      await deleteMachineWithHistory(uid, deleteMachineTarget.id);
      if (selectedMachineId === deleteMachineTarget.id) setSelectedMachineId(null);
      showToast(`Deleted ${deleteMachineTarget.serialNumber}.`);
      setDeleteMachineTarget(null);
    } catch (err) {
      showToast(formatReadableError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!deleteProjectTarget) return;
    setDeleting(true);
    try {
      await deleteProjectAndUnassign(uid, deleteProjectTarget.id, machines);
      setHistoryRefreshKey((k) => k + 1);
      showToast(`Deleted project ${deleteProjectTarget.code}.`);
      setDeleteProjectTarget(null);
    } catch (err) {
      showToast(formatReadableError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const existingSerials = new Set(machines.map((m) => m.serialNumber.trim().toUpperCase()));
  const missingAvnCount = AVN_FLEET_PRESET.filter(
    (item) => !existingSerials.has(item.serialNumber.trim().toUpperCase()),
  ).length;

  const existingProjectCodes = new Set(projects.map((p) => p.code.trim().toUpperCase()));
  const missingProjectsCount = PROJECTS_PRESET.filter(
    (item) => !existingProjectCodes.has(item.code.trim().toUpperCase()),
  ).length;

  const handleImportAvn = async () => {
    setImportingAvn(true);
    try {
      const added = await importAvnFleet(uid, machines);
      if (added > 0) {
        showToast(`Added ${added} AVN ${added === 1 ? 'machine' : 'machines'} to your fleet.`);
      } else {
        showToast('All 32 AVN machines are already in your fleet.');
      }
    } catch (err) {
      showToast(formatReadableError(err), 'error');
    } finally {
      setImportingAvn(false);
    }
  };

  const handleImportProjects = async () => {
    setImportingProjects(true);
    try {
      const added = await importProjectsPreset(uid, projects);
      if (added > 0) {
        showToast(`Added ${added} ${added === 1 ? 'project' : 'projects'} to your directory.`);
      } else {
        showToast('All 11 projects are already in your directory.');
      }
    } catch (err) {
      showToast(formatReadableError(err), 'error');
    } finally {
      setImportingProjects(false);
    }
  };

  const handleAddLine = async (project: ProjectRecord, lineName: string) => {
    await addProjectLine(project, lineName);
    showToast(`Added "${lineName.trim()}" to ${project.code}.`);
  };

  const handleRemoveLine = async (project: ProjectRecord, lineName: string) => {
    await removeProjectLine(project, lineName, machines);
    showToast(`Removed "${lineName}" from ${project.code}.`);
  };

  const handleAssignMachineToLine = async (
    machine: MachineRecord,
    project: ProjectRecord,
    lineName: string,
  ) => {
    await assignMachineToLine(uid, machine, project, lineName);
    setHistoryRefreshKey((k) => k + 1);
    showToast(`Assigned ${machine.serialNumber} to ${project.code} · ${lineName}.`);
  };

  const handleUnassignMachineLine = async (machine: MachineRecord) => {
    await unassignMachineLine(uid, machine);
    setHistoryRefreshKey((k) => k + 1);
    showToast(`Removed ${machine.serialNumber} from line.`);
  };

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: typeof Layers }> = [
    { id: 'fleet', label: 'Machine Fleet', icon: Layers },
    { id: 'timeline', label: 'Transfer Timeline', icon: CalendarRange },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
  ];

  const pageHeading =
    activeTab === 'fleet'
      ? 'Machine Fleet'
      : activeTab === 'timeline'
        ? 'Transfer Timeline'
        : 'Projects';

  const assignedToDeleteProject = deleteProjectTarget
    ? machines.filter((m) => m.currentProjectId === deleteProjectTarget.id).length
    : 0;

  return (
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] shrink-0 bg-white border-r border-[#E2E6EB] flex-col justify-between sticky top-0 h-screen">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-[#E2E6EB]">
            <span className="font-display text-[17px] font-bold tracking-tight text-[#14191F] whitespace-nowrap">
              TBM Fleet Ledger
            </span>
          </div>

          <nav aria-label="Workspace sections" className="p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#F1F4F7] text-[#14191F]'
                      : 'text-[#4F5A66] hover:bg-[#F6F7F8] hover:text-[#14191F]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D95D24]' : 'text-[#6E7B88]'}`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Account footer */}
        <div className="p-4 border-t border-[#E2E6EB]">
          <div className="px-2 mb-3">
            <div className="text-xs font-medium text-[#14191F] truncate">
              {user.displayName || 'Fleet Engineer'}
            </div>
            <div className="text-[11px] text-[#6E7B88] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center gap-2.5 px-2 py-2 text-xs font-medium text-[#4F5A66] hover:text-[#14191F] hover:bg-[#F6F7F8] rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb/Title on left, concise primary action on right */}
        <header className="h-16 bg-white border-b border-[#E2E6EB] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold text-[#14191F] whitespace-nowrap">
              TBM Fleet Ledger
            </span>
            <span className="lg:hidden text-[#C1C9D2]" aria-hidden="true">
              /
            </span>
            <div className="hidden lg:flex items-center gap-2 text-sm text-[#6E7B88] whitespace-nowrap">
              <span>Fleet</span>
              <span aria-hidden="true">/</span>
              <h1 className="font-display font-semibold text-[#14191F]">{pageHeading}</h1>
            </div>
            <span className="lg:hidden text-sm font-medium text-[#4F5A66] truncate">
              {pageHeading}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeTab === 'projects' ? (
              <button
                type="button"
                onClick={() => {
                  setEditingProject(null);
                  setProjectModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1B2A38] text-white rounded-md hover:bg-[#243749] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Project
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingMachine(null);
                  setMachineModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1B2A38] text-white rounded-md hover:bg-[#243749] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Machine
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              aria-label="Sign out"
              className="lg:hidden p-2 text-[#4F5A66] hover:text-[#14191F] rounded-md cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Mobile Nav Switcher */}
        <div className="lg:hidden bg-white border-b border-[#E2E6EB] px-4 py-2 flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#F1F4F7] text-[#14191F]'
                  : 'text-[#4F5A66] hover:text-[#14191F]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {dataError && (
            <div className="mb-6 p-4 rounded-md bg-red-50 border border-red-200 text-sm text-red-800 flex items-start justify-between gap-4">
              <span>{dataError}</span>
              <button
                type="button"
                onClick={() => setDataError(null)}
                aria-label="Dismiss error"
                className="text-red-700 hover:text-red-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div key={activeTab} className="anim-fade-up">
            {activeTab === 'fleet' && (
              <FleetTable
                machines={machines}
                projects={projects}
                loading={dataLoading}
                missingAvnCount={missingAvnCount}
                importingAvn={importingAvn}
                missingProjectsCount={missingProjectsCount}
                importingProjects={importingProjects}
                onAddMachine={() => {
                  setEditingMachine(null);
                  setMachineModalOpen(true);
                }}
                onEditMachine={(m) => {
                  setEditingMachine(m);
                  setMachineModalOpen(true);
                }}
                onTransferMachine={(m) => {
                  setTransferTarget(m);
                  setTransferModalOpen(true);
                }}
                onDeleteMachine={(m) => setDeleteMachineTarget(m)}
                onSelectMachine={(m) => setSelectedMachineId(m.id)}
                onImportAvn={handleImportAvn}
                onImportProjects={handleImportProjects}
              />
            )}

            {activeTab === 'timeline' && (
              <TimelineView
                machines={machines}
                projects={projects}
                onSelectMachine={(m) => setSelectedMachineId(m.id)}
                onAddMachine={() => {
                  setEditingMachine(null);
                  setMachineModalOpen(true);
                }}
              />
            )}

            {activeTab === 'projects' && (
              <ProjectsView
                projects={projects}
                machines={machines}
                missingProjectsCount={missingProjectsCount}
                importingProjects={importingProjects}
                onAddProject={() => {
                  setEditingProject(null);
                  setProjectModalOpen(true);
                }}
                onEditProject={(p) => {
                  setEditingProject(p);
                  setProjectModalOpen(true);
                }}
                onDeleteProject={(p) => setDeleteProjectTarget(p)}
                onSelectMachine={(m) => setSelectedMachineId(m.id)}
                onImportProjects={handleImportProjects}
                onAddLine={handleAddLine}
                onRemoveLine={handleRemoveLine}
                onAssignMachineToLine={handleAssignMachineToLine}
                onUnassignMachineLine={handleUnassignMachineLine}
              />
            )}
          </div>
        </main>
      </div>

      {/* Drawers & Modals */}
      <MachineDetailDrawer
        uid={uid}
        machine={selectedMachine}
        projects={projects}
        historyRefreshKey={historyRefreshKey}
        onClose={() => setSelectedMachineId(null)}
        onEdit={(m) => {
          setEditingMachine(m);
          setMachineModalOpen(true);
        }}
        onTransfer={(m) => {
          setTransferTarget(m);
          setTransferModalOpen(true);
        }}
        onDelete={(m) => setDeleteMachineTarget(m)}
      />

      <MachineModal
        open={machineModalOpen}
        machine={editingMachine}
        projects={projects}
        onClose={() => setMachineModalOpen(false)}
        onSave={handleSaveMachine}
        onOpenNewProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
      />

      <TransferModal
        open={transferModalOpen}
        machine={transferTarget}
        projects={projects}
        onClose={() => setTransferModalOpen(false)}
        onConfirmTransfer={handleConfirmTransfer}
      />

      <ProjectModal
        open={projectModalOpen}
        project={editingProject}
        onClose={() => setProjectModalOpen(false)}
        onSave={handleSaveProject}
      />

      <ConfirmDialog
        open={deleteMachineTarget !== null}
        title={`Delete ${deleteMachineTarget?.serialNumber ?? 'machine'}?`}
        description="This permanently removes the TBM machine record and its transfer history."
        confirmLabel="Delete Machine"
        busy={deleting}
        onCancel={() => setDeleteMachineTarget(null)}
        onConfirm={handleConfirmDeleteMachine}
      />

      <ConfirmDialog
        open={deleteProjectTarget !== null}
        title={`Delete project ${deleteProjectTarget?.code ?? ''}?`}
        description={
          assignedToDeleteProject > 0
            ? `This deletes "${deleteProjectTarget?.name}" and moves ${assignedToDeleteProject} assigned ${
                assignedToDeleteProject === 1 ? 'machine' : 'machines'
              } to Workshop.`
            : `This permanently removes "${deleteProjectTarget?.name}".`
        }
        confirmLabel="Delete Project"
        busy={deleting}
        onCancel={() => setDeleteProjectTarget(null)}
        onConfirm={handleConfirmDeleteProject}
      />

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className={`anim-toast-in fixed bottom-5 right-5 z-[80] max-w-sm flex items-center gap-2.5 px-4 py-3 rounded-md border shadow-lg text-sm ${
            toast.kind === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-[#1B2A38] border-[#1B2A38] text-white'
          }`}
        >
          {toast.kind === 'success' && <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-2 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
