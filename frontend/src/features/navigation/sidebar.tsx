"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen, BookText, CalendarRange, Camera, ChevronDown, Home, LogOut,
  PanelLeftClose, PanelLeftOpen, Plus, Settings, X,
} from "lucide-react";
import { BrandLogoMark } from "@/features/navigation/brand-mark";
import { SidebarSocialLinks } from "@/components/ui/social-links";
import { PROJECT_STATUS_META } from "@/features/projects/status-badges";
import type { ProjectDetail, ProjectSummary } from "@/lib/types";

export type WorkspaceTab = "schedule" | "presets" | "audits";

const NAV_ITEMS: readonly { key: WorkspaceTab; label: string; icon: typeof CalendarRange }[] = [
  { key: "schedule", label: "Cronograma", icon: CalendarRange },
  { key: "presets", label: "Recetas (Presets)", icon: BookOpen },
  { key: "audits", label: "Auditoría Visual", icon: Camera },
];

export interface WorkspaceSidebarProps {
  activeTab: WorkspaceTab; onSelectTab: (tab: WorkspaceTab) => void;
  project: ProjectDetail; allProjects: ProjectSummary[];
  userName: string; userEmail: string; collapsed: boolean; mobileOpen: boolean;
  onToggleCollapse: () => void; onCloseMobile: () => void;
  onNewProject: () => void; onSignOut: () => Promise<void>;
}

export function WorkspaceSidebar(p: WorkspaceSidebarProps) {
  const widthClass = p.collapsed ? "lg:w-[76px]" : "lg:w-[264px]";
  return (
    <>
      {p.mobileOpen ? (
        <div aria-hidden="true" onClick={p.onCloseMobile}
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] lg:hidden" />
      ) : null}
      <aside
        aria-hidden={!p.mobileOpen ? undefined : false}
        className={`fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-stone-800 bg-[#1C1917] text-stone-100 transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:pointer-events-auto lg:visible ${widthClass} ${
        p.mobileOpen ? "translate-x-0 pointer-events-auto visible" : "-translate-x-full pointer-events-none invisible"
      }`}>
        <SidebarHeader collapsed={p.collapsed} onToggle={p.onToggleCollapse} onCloseMobile={p.onCloseMobile} />
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
          <ProjectSelector project={p.project} allProjects={p.allProjects} collapsed={p.collapsed} onNavigate={p.onCloseMobile} />
          <button type="button" onClick={() => { p.onCloseMobile(); p.onNewProject(); }} title="Nuevo Proyecto"
            className={`inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-stone-700 text-xs font-medium text-stone-200 transition hover:border-[#C2410C] hover:bg-[#292524] hover:text-white ${
              p.collapsed ? "mx-auto h-10 w-10 p-0" : "w-full px-3 py-2"
            }`}>
            <Plus className="h-4 w-4 text-orange-400" />
            {!p.collapsed ? <span>Nuevo Proyecto</span> : null}
          </button>
          <SidebarNav activeTab={p.activeTab} collapsed={p.collapsed} onSelect={(t) => { p.onSelectTab(t); p.onCloseMobile(); }} />
        </div>
        <SidebarFooter userName={p.userName} userEmail={p.userEmail} collapsed={p.collapsed} onSignOut={p.onSignOut} />
      </aside>
    </>
  );
}

function SidebarHeader({
  collapsed, onToggle, onCloseMobile,
}: { collapsed: boolean; onToggle: () => void; onCloseMobile: () => void }) {
  return (
    <div className="flex h-16 items-center justify-between border-b border-stone-800/90 px-3.5">
      <Link href="/projects" className="flex items-center gap-2.5 overflow-hidden">
        <BrandLogoMark surface="dark" size="sm" />
        {!collapsed ? <span className="truncate text-base font-semibold tracking-tight text-white">Constructorio</span> : null}
      </Link>
      <button type="button" onClick={onToggle} title={collapsed ? "Expandir barra" : "Colapsar barra"}
        className="hidden rounded-lg p-1.5 text-stone-400 transition hover:bg-[#292524] hover:text-white lg:inline-flex">
        {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
      </button>
      <button type="button" onClick={onCloseMobile} aria-label="Cerrar menú"
        className="inline-flex rounded-lg p-1.5 text-stone-400 hover:bg-[#292524] hover:text-white lg:hidden">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function ProjectSelector({
  project, allProjects, collapsed, onNavigate,
}: { project: ProjectDetail; allProjects: ProjectSummary[]; collapsed: boolean; onNavigate: () => void }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const statusLabel = PROJECT_STATUS_META[project.status].label;

  if (collapsed) {
    return (
      <Link href="/projects" title={`${project.name} (${project.total_m2} m²)`}
        className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-stone-700/80 bg-[#292524] text-[#F97316] transition hover:border-[#C2410C]">
        <Home className="h-4 w-4" />
      </Link>
    );
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 rounded-xl border border-stone-700/80 bg-[#292524] px-3 py-2.5 text-left transition hover:border-stone-600">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C2410C]/20 text-orange-400">
          <Home className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-white">{project.name}</span>
          <span className="block truncate text-[11px] text-stone-400">
            {project.total_m2} m² · {statusLabel}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-stone-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="mt-1.5 rounded-xl border border-stone-700 bg-[#292524] p-1.5 shadow-lg">
          {allProjects.map((item) => (
            <button key={item.id} type="button"
              onClick={() => { setOpen(false); onNavigate(); router.push(`/projects/${item.id}`); }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                item.id === project.id ? "bg-[#C2410C]/20 font-semibold text-orange-300" : "text-stone-300 hover:bg-stone-700/60"
              }`}>
              <span className="truncate">{item.name}</span>
              <span className="ml-2 shrink-0 text-[10px] text-stone-400">{item.total_m2} m²</span>
            </button>
          ))}
          <Link href="/projects" onClick={() => { setOpen(false); onNavigate(); }}
            className="mt-1 block border-t border-stone-700/80 px-2.5 pt-2 pb-1 text-[11px] font-medium text-orange-400 hover:text-orange-300">
            Ver todas mis obras →
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function SidebarNav({
  activeTab, collapsed, onSelect,
}: { activeTab: WorkspaceTab; collapsed: boolean; onSelect: (t: WorkspaceTab) => void }) {
  return (
    <nav aria-label="Secciones de la obra" className="mt-2 space-y-1">
      {!collapsed ? (
        <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
          Panel de Obra
        </p>
      ) : null}
      {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
        const active = activeTab === key;
        return (
          <button key={key} type="button" onClick={() => onSelect(key)} title={collapsed ? label : undefined}
            className={`flex w-full items-center gap-3 rounded-xl text-xs font-medium transition ${
              collapsed ? "justify-center p-2.5" : "px-3 py-2.5"
            } ${active ? "bg-[#C2410C] text-white shadow-xs" : "text-stone-300 hover:bg-[#292524] hover:text-white"}`}>
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed ? <span className="truncate">{label}</span> : null}
          </button>
        );
      })}
    </nav>
  );
}

function SidebarFooter({
  userName, userEmail, collapsed, onSignOut,
}: { userName: string; userEmail: string; collapsed: boolean; onSignOut: () => Promise<void> }) {
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "AR";
  return (
    <div className="border-t border-stone-800/90 p-3">
      <div className={`mb-2 flex items-center gap-2.5 ${collapsed ? "justify-center" : "px-1"}`}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#C2410C]/25 text-xs font-semibold text-orange-300">
          {initials}
        </span>
        {!collapsed ? (
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{userName}</p>
            <p className="truncate text-[10px] text-stone-400">{userEmail}</p>
          </div>
        ) : null}
      </div>
      <div className={`flex ${collapsed ? "flex-col items-center gap-1" : "items-center justify-between gap-1"}`}>
        <Link href="/projects" title="Ajustes"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-stone-400 transition hover:bg-[#292524] hover:text-white">
          <Settings className="h-3.5 w-3.5" />{!collapsed ? <span>Ajustes</span> : null}
        </Link>
        <Link href="/projects" title="Documentación"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-stone-400 transition hover:bg-[#292524] hover:text-white">
          <BookText className="h-3.5 w-3.5" />{!collapsed ? <span>Docs</span> : null}
        </Link>
        <button type="button" onClick={() => void onSignOut()} title="Cerrar sesión"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-stone-400 transition hover:bg-[#292524] hover:text-red-300">
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
      <SidebarSocialLinks collapsed={collapsed} />
    </div>
  );
}
