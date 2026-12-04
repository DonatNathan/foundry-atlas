import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alignment,
  Button,
  Navbar,
  NavbarGroup,
  NavbarHeading,
  SegmentedControl,
  Spinner,
  Tooltip,
} from '@blueprintjs/core';
import GraphView from './components/GraphView';
import ApplicationPanel from './components/ApplicationPanel';
import Sidebar from './components/Sidebar';
import TableView from './components/TableView';
import ProjectsView from './components/ProjectsView';
import AdminView from './components/AdminView';
import AdminControls from './components/AdminControls';
import ShareButton from './components/ShareButton';
import EmbedButton from './components/EmbedButton';
import EmbedFrame from './components/EmbedFrame';
import EmbedCard from './components/EmbedCard';
import SuggestDialog from './components/SuggestDialog';
import PathFinderDialog from './components/PathFinderDialog';
import { DataProvider } from './DataProvider';
import { NARROW_QUERY, useCollapsed } from './useCollapsed';
import {
  buildStyleUrl,
  NO_STYLE_FILTERS,
  parseStyleState,
  type StyleState,
} from './styleState';
import { buildShareQuery, parseEmbedMode, parseShareState } from './urlState';
import {
  applications,
  categories as seedCategories,
  links as seedLinks,
  resources as seedResources,
  projects as seedProjects,
} from './data';
import {
  approveSuggestion,
  createApplication,
  createCategory,
  createLink,
  createProject,
  createResource,
  deleteApplication,
  deleteCategory,
  deleteLink,
  deleteProject,
  deleteResource,
  fetchGraph,
  fetchSuggestions,
  rejectSuggestion,
  updateApplication,
  updateCategory,
  updateLink,
  updateProject,
  updateResource,
} from './api';
import type {
  Application,
  AppLink,
  AppProject,
  AppResource,
  Category,
  Filters,
  Suggestion,
} from './types';

// Loaded on demand: the guides' content is only needed in that tab.
const CodingStyleView = lazy(() => import('./components/CodingStyleView'));

type View = 'map' | 'table' | 'projects' | 'coding-style' | 'admin';

const TOKEN_KEY = 'foundry-admin-token';

export default function App() {
  // Restore view, selected app, and filters from the URL so permalinks reopen
  // the exact same view. Parsed once on mount against the bundled categories.
  const initialState = useMemo(
    () => parseShareState(window.location.search, seedCategories.map((c) => c.id)),
    []
  );
  // Embed mode is fixed for the life of the iframe (read once from the URL).
  const embedMode = useMemo(() => parseEmbedMode(window.location.search), []);
  const initialStyle = useMemo(
    () => parseStyleState(window.location.pathname, window.location.search),
    []
  );
  const [view, setView] = useState<View>(initialStyle ? 'coding-style' : initialState.view);
  const [styleState, setStyleState] = useState<StyleState>(
    initialStyle ?? { guideId: null, rule: null, filters: NO_STYLE_FILTERS }
  );
  const [selectedId, setSelectedId] = useState<string | null>(initialState.selectedId);
  // A permalink to an app starts with its details open, even on small screens.
  const [panelCollapsed, setPanelCollapsed] = useCollapsed(
    NARROW_QUERY,
    initialState.selectedId !== null
  );
  // Seed from the bundled snapshot for instant render, then refresh from the API.
  const [apps, setApps] = useState<Application[]>(applications);
  const [categories, setCategories] = useState<Category[]>(seedCategories);
  const [links, setLinks] = useState<AppLink[]>(seedLinks);
  const [resources, setResources] = useState<AppResource[]>(seedResources);
  const [projects, setProjects] = useState<AppProject[]>(seedProjects);
  const [adminToken, setAdminToken] = useState<string | null>(
    () => localStorage.getItem(TOKEN_KEY)
  );
  const [filters, setFilters] = useState<Filters>(initialState.filters);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestApp, setSuggestApp] = useState<Application | null>(null);
  const [pathOpen, setPathOpen] = useState(false);

  const refreshGraph = () =>
    fetchGraph()
      .then((g) => {
        setApps(g.applications);
        setCategories(g.categories);
        setLinks(g.links);
        setResources(g.resources ?? []);
        setProjects(g.projects ?? []);
      })
      .catch((e) => console.warn('Falling back to bundled data:', e));

  // Load the live data from the backend on mount (source of truth).
  useEffect(() => {
    refreshGraph();
  }, []);

  // Load the moderation queue whenever an admin token is present. (The list is
  // cleared on lock in handleLock, not here, to avoid a synchronous setState.)
  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;
    fetchSuggestions(adminToken)
      .then((s) => !cancelled && setSuggestions(s))
      .catch(() => !cancelled && setSuggestions([]));
    return () => {
      cancelled = true;
    };
  }, [adminToken]);

  // Keep the category filter coherent as categories are added/removed: new
  // categories show by default, deleted ones drop out of the filter set.
  const knownCategoryIds = useRef(new Set(seedCategories.map((c) => c.id)));
  useEffect(() => {
    const current = new Set(categories.map((c) => c.id));
    const added = [...current].filter((id) => !knownCategoryIds.current.has(id));
    const removed = [...knownCategoryIds.current].filter((id) => !current.has(id));
    if (added.length || removed.length) {
      setFilters((f) => {
        const next = new Set(f.categories);
        added.forEach((id) => next.add(id));
        removed.forEach((id) => next.delete(id));
        return { ...f, categories: next };
      });
    }
    knownCategoryIds.current = current;
  }, [categories]);

  // Mirror the shareable state into the URL so the current view can be copied as
  // a permalink (handled by the Share button). Admin is local-only and excluded.
  useEffect(() => {
    if (view === 'admin') return;
    if (view === 'coding-style' && !embedMode) {
      // Debounced: browsers limit how often the URL can change, and this one
      // follows the search box.
      const t = window.setTimeout(
        () => window.history.replaceState(null, '', buildStyleUrl(styleState)),
        200
      );
      return () => window.clearTimeout(t);
    }
    const shareView = view === 'coding-style' ? 'map' : view;
    const params = new URLSearchParams(
      buildShareQuery({ view: shareView, selectedId, filters }, categories.map((c) => c.id))
    );
    // Keep the iframe pointed at its embed view across state changes.
    if (embedMode) params.set('embed', embedMode);
    const qs = params.toString();
    const url = `/${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', url);
  }, [view, selectedId, filters, styleState, categories, embedMode]);

  const appById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);

  const visibleApps = useMemo(
    () =>
      apps.filter(
        (a) =>
          filters.categories.has(a.category_id) &&
          filters.tiers.has(a.tier) &&
          filters.statuses.has(a.status) &&
          (!filters.coreOnly || a.is_core) &&
          (!filters.devOnly || a.available_in_dev)
      ),
    [apps, filters]
  );

  const canEdit = adminToken !== null;
  const activeView: View = view === 'admin' && !canEdit ? 'map' : view;

  const selectedApp = selectedId ? (appById.get(selectedId) ?? null) : null;

  // Link an embed back to the full app (same selection/filters, no embed param).
  const backHref = useMemo(() => {
    const qs = buildShareQuery(
      { view: 'map', selectedId, filters },
      categories.map((c) => c.id)
    );
    return `${window.location.origin}/${qs ? `?${qs}` : ''}`;
  }, [selectedId, filters, categories]);

  const requireToken = () => {
    if (!adminToken) throw new Error('Not authorized.');
    return adminToken;
  };

  const handleUpdate = async (updated: Application) => {
    const saved = await updateApplication(updated, requireToken());
    setApps((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
  };

  const handleCreate = async (created: Application) => {
    const saved = await createApplication(created, requireToken());
    setApps((prev) => [...prev, saved]);
  };

  const handleDelete = async (app: Application) => {
    await deleteApplication(app.id, requireToken());
    setApps((prev) => prev.filter((a) => a.id !== app.id));
    // The backend cascades link deletion, so drop them locally too.
    setLinks((prev) => prev.filter((l) => l.source_id !== app.id && l.target_id !== app.id));
    if (selectedId === app.id) setSelectedId(null);
  };

  const handleCreateCategory = async (c: Category) => {
    const saved = await createCategory(c, requireToken());
    setCategories((prev) => [...prev, saved]);
  };

  const handleUpdateCategory = async (c: Category) => {
    const saved = await updateCategory(c, requireToken());
    setCategories((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
  };

  const handleDeleteCategory = async (c: Category) => {
    await deleteCategory(c.id, requireToken());
    setCategories((prev) => prev.filter((x) => x.id !== c.id));
  };

  const handleCreateLink = async (l: AppLink) => {
    const saved = await createLink(l, requireToken());
    setLinks((prev) => [...prev, saved]);
  };

  const handleUpdateLink = async (l: AppLink) => {
    const saved = await updateLink(l, requireToken());
    setLinks((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
  };

  const handleDeleteLink = async (l: AppLink) => {
    if (l.id == null) throw new Error('This link has no id and cannot be deleted.');
    await deleteLink(l.id, requireToken());
    setLinks((prev) => prev.filter((x) => x.id !== l.id));
  };

  const handleCreateResource = async (r: AppResource) => {
    const saved = await createResource(r, requireToken());
    setResources((prev) => [...prev, saved]);
  };

  const handleUpdateResource = async (r: AppResource) => {
    const saved = await updateResource(r, requireToken());
    setResources((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
  };

  const handleDeleteResource = async (r: AppResource) => {
    if (r.id == null) throw new Error('This resource has no id and cannot be deleted.');
    await deleteResource(r.id, requireToken());
    setResources((prev) => prev.filter((x) => x.id !== r.id));
  };

  const handleCreateProject = async (p: AppProject) => {
    const saved = await createProject(p, requireToken());
    setProjects((prev) => [...prev, saved]);
  };

  const handleUpdateProject = async (p: AppProject) => {
    const saved = await updateProject(p, requireToken());
    setProjects((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
  };

  const handleDeleteProject = async (p: AppProject) => {
    if (p.id == null) throw new Error('This project has no id and cannot be deleted.');
    await deleteProject(p.id, requireToken());
    setProjects((prev) => prev.filter((x) => x.id !== p.id));
  };

  const handleApproveSuggestion = async (s: Suggestion) => {
    await approveSuggestion(s.id, requireToken());
    setSuggestions((prev) => prev.filter((x) => x.id !== s.id));
    // Approval changed the graph (a new link or a field correction) — re-pull it.
    await refreshGraph();
  };

  const handleRejectSuggestion = async (s: Suggestion) => {
    await rejectSuggestion(s.id, requireToken());
    setSuggestions((prev) => prev.filter((x) => x.id !== s.id));
  };

  // With nothing to show, get the panel out of the way where it covers the content.
  const closeApp = () => {
    setSelectedId(null);
    if (window.matchMedia(NARROW_QUERY).matches) setPanelCollapsed(true);
  };

  const openStyle = (state: StyleState) => {
    setStyleState(state);
    setView('coding-style');
  };

  const openApp = (id: string) => {
    setSelectedId(id);
    setView('map');
  };

  const openSuggest = (app: Application | null) => {
    setSuggestApp(app);
    setSuggestOpen(true);
  };

  const handleUnlock = (token: string) => {
    localStorage.setItem(TOKEN_KEY, token);
    setAdminToken(token);
  };

  const handleLock = () => {
    localStorage.removeItem(TOKEN_KEY);
    setAdminToken(null);
    setSuggestions([]);
    if (view === 'admin') setView('map');
  };

  if (embedMode) {
    return (
      <DataProvider
      apps={apps}
      categories={categories}
      links={links}
      resources={resources}
      projects={projects}
    >
        {embedMode === 'card' ? (
          <EmbedCard app={selectedApp} filters={filters} backHref={backHref} />
        ) : (
          <EmbedFrame
            apps={visibleApps}
            selectedId={selectedId}
            selectedApp={selectedApp}
            filters={filters}
            backHref={backHref}
            onSelect={setSelectedId}
          />
        )}
      </DataProvider>
    );
  }

  return (
    <DataProvider
      apps={apps}
      categories={categories}
      links={links}
      resources={resources}
      projects={projects}
    >
      <div className="app bp6-dark">
        <Navbar className="app-header">
          <NavbarGroup className="app-header-brand">
            <img className="app-logo" src="/logo.svg" alt="" width={28} height={28} />
            <NavbarHeading className="app-title">Foundry Atlas</NavbarHeading>
          </NavbarGroup>
          <NavbarGroup className="app-header-nav">
            <SegmentedControl
              className="view-tabs"
              role="group"
              aria-label="Views"
              intent="primary"
              options={[
                { value: 'map', label: 'Map', icon: 'graph' },
                { value: 'table', label: 'Table', icon: 'th' },
                { value: 'projects', label: 'Projects', icon: 'learning' },
                { value: 'coding-style', label: 'Coding Style', icon: 'manual' },
                ...(canEdit ? [{ value: 'admin', label: 'Admin', icon: 'cog' as const }] : []),
              ]}
              value={activeView}
              onValueChange={(v) => setView(v as View)}
            />
          </NavbarGroup>
          <NavbarGroup align={Alignment.END} className="app-header-tools">
            <Tooltip content="Find the shortest path between two apps" placement="bottom">
              <Button
                variant="minimal"
                icon="flows"
                aria-label="Find a path"
                text="Path"
                onClick={() => setPathOpen(true)}
              />
            </Tooltip>
            <Tooltip content="Suggest a correction or new link" placement="bottom">
              <Button
                variant="minimal"
                icon="lightbulb"
                aria-label="Suggest a change"
                text="Suggest"
                onClick={() => openSuggest(selectedApp)}
              />
            </Tooltip>
            <ShareButton />
            <EmbedButton
              selectedId={selectedId}
              selectedAppName={selectedApp?.name ?? null}
              filters={filters}
              allCategoryIds={categories.map((c) => c.id)}
            />
            <AdminControls unlocked={canEdit} onUnlock={handleUnlock} onLock={handleLock} />
          </NavbarGroup>
        </Navbar>

        <main className="app-body">
          {activeView === 'map' && (
            <GraphView
              apps={visibleApps}
              selectedId={selectedId}
              learningPathMode={filters.learningPath}
              onSelect={setSelectedId}
            />
          )}
          {activeView === 'table' && (
            <TableView apps={apps} selectedId={selectedId} onSelect={setSelectedId} />
          )}
          {activeView === 'projects' && <ProjectsView />}
          {activeView === 'coding-style' && (
            <Suspense fallback={<Spinner className="view-loading" />}>
              <CodingStyleView
                state={styleState}
                onChange={setStyleState}
                onOpenApp={openApp}
              />
            </Suspense>
          )}
          {activeView === 'admin' && (
            <AdminView
              apps={apps}
              onCreate={handleCreate}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
              onCreateCategory={handleCreateCategory}
              onUpdateCategory={handleUpdateCategory}
              onDeleteCategory={handleDeleteCategory}
              onCreateLink={handleCreateLink}
              onUpdateLink={handleUpdateLink}
              onDeleteLink={handleDeleteLink}
              onCreateResource={handleCreateResource}
              onUpdateResource={handleUpdateResource}
              onDeleteResource={handleDeleteResource}
              onCreateProject={handleCreateProject}
              onUpdateProject={handleUpdateProject}
              onDeleteProject={handleDeleteProject}
              suggestions={suggestions}
              onApproveSuggestion={handleApproveSuggestion}
              onRejectSuggestion={handleRejectSuggestion}
              onFetchSuggestions={(status) => fetchSuggestions(requireToken(), status)}
            />
          )}

          {activeView === 'map' && (
            <Sidebar
              filters={filters}
              onFiltersChange={setFilters}
              onSelect={setSelectedId}
              visibleCount={visibleApps.length}
            />
          )}
          {(activeView === 'map' || activeView === 'table') && (
            <ApplicationPanel
              app={selectedApp}
              filters={filters}
              collapsed={panelCollapsed}
              onCollapsedChange={setPanelCollapsed}
              onSelect={setSelectedId}
              onClose={closeApp}
              onSuggest={() => openSuggest(selectedApp)}
              onOpenStyle={openStyle}
            />
          )}
        </main>

        <SuggestDialog
          isOpen={suggestOpen}
          apps={apps}
          initialApp={suggestApp}
          onClose={() => setSuggestOpen(false)}
        />

        <PathFinderDialog
          isOpen={pathOpen}
          initialFrom={selectedId}
          onClose={() => setPathOpen(false)}
          onSelect={(id) => {
            setSelectedId(id);
            setView('map');
            setPathOpen(false);
          }}
        />
      </div>
    </DataProvider>
  );
}
