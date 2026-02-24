import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ChevronDown, ChevronUp, Search, SlidersHorizontal } from 'lucide-react';
import styles from './IPhoneLibrary.module.css';
import './iphone-library.tokens.css';
import { LiquidGlassLayers } from './LiquidGlass';
import { LiquidMorphMenuSheet } from './LiquidMorphMenuSheet';
import { IPhoneProjectDetail, buildProjectDetailLayoutId } from './IPhoneProjectDetail';
import { IPhoneContactComposer } from './IPhoneContactComposer';
import { IPhoneAboutNote } from './IPhoneAboutNote';
import { defaultAboutContent } from '../../about-data';
import {
  IPhoneLibraryProps,
  LibrarySection,
  MaterialTokenValues,
  MotionTokenValues,
  ProjectFilter,
  ProjectFilterKind
} from './iphone-library.types';
import {
  buildDefaultProjectHref,
  buildDefaultSectionHref,
  collectUniqueTags,
  createLiquidGlassDisplacementMap,
  DEFAULT_MATERIAL_TOKENS,
  DEFAULT_MOTION_TOKENS,
  matchesSearchQuery,
  readMaterialTokens,
  readMotionTokens,
  sortProjectsByYearDesc
} from './iphone-library.utils';

const SECTION_LABELS: Record<LibrarySection, string> = {
  portfolio: 'Portfolio',
  about: 'Über mich',
  contact: 'Kontakt'
};

const NAV_ITEMS: LibrarySection[] = ['portfolio', 'about', 'contact'];

const PROJECT_FILTER_KIND_LABELS: Record<ProjectFilterKind, string> = {
  tag: 'Tag',
  year: 'Jahr',
  client: 'Kunde',
  role: 'Rolle'
};

const PROJECT_FILTER_GROUP_LABELS: Record<ProjectFilterKind, string> = {
  tag: 'Tags',
  year: 'Jahre',
  client: 'Kunden',
  role: 'Rollen'
};

const PROJECT_FILTER_GROUP_ORDER: ProjectFilterKind[] = ['tag', 'year', 'client', 'role'];
type GlassRenderMode = 'auto' | 'classic' | 'mobile-preserve';
type ResolvedGlassRenderMode = Exclude<GlassRenderMode, 'auto'>;
type GlassDebugMode = 'off' | 'no-svg' | 'no-backdrop' | 'flat';

const joinClassNames = (...classNames: Array<string | false | null | undefined>): string => {
  return classNames.filter(Boolean).join(' ');
};

const isSameProjectFilter = (left: ProjectFilter | null, right: ProjectFilter | null): boolean => {
  if (!left || !right) {
    return left === right;
  }
  return left.kind === right.kind && left.value === right.value;
};

const buildProjectFilterTestValue = (value: string): string => encodeURIComponent(value);

const buildFilterTokenLabel = (filter: ProjectFilter): string => {
  return `${PROJECT_FILTER_KIND_LABELS[filter.kind]}: ${filter.value}`;
};

const getProjectYearNumber = (year: string): number => {
  const parsedYear = Number.parseInt(year, 10);
  return Number.isNaN(parsedYear) ? 0 : parsedYear;
};

const readGlassRenderModeFromSearch = (search: string): GlassRenderMode => {
  const mode = new URLSearchParams(search).get('glassMode');
  if (!mode) {
    return 'auto';
  }

  const normalizedMode = mode.trim().toLowerCase();
  if (normalizedMode === 'classic' || normalizedMode === 'mobile-preserve' || normalizedMode === 'auto') {
    return normalizedMode;
  }

  return 'auto';
};

const readGlassDebugModeFromSearch = (search: string): GlassDebugMode => {
  const mode = new URLSearchParams(search).get('glassDebug');
  if (!mode) {
    return 'off';
  }

  const normalizedMode = mode.trim().toLowerCase();
  if (normalizedMode === 'no-svg' || normalizedMode === 'no-backdrop' || normalizedMode === 'flat') {
    return normalizedMode;
  }

  return 'off';
};

const resolveGlassRenderMode = (requestedMode: GlassRenderMode): ResolvedGlassRenderMode => {
  if (requestedMode !== 'auto') {
    return requestedMode;
  }

  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'classic';
  }

  return window.matchMedia('(hover: none) and (pointer: coarse)').matches ? 'mobile-preserve' : 'classic';
};

export const IPhoneLibrary: React.FC<IPhoneLibraryProps> = ({
  projects,
  activeSection,
  activeProjectId,
  activeProjectFilter,
  activeTagFilter,
  onOpenProject,
  onCloseProject,
  onOpenProjectFilter,
  onOpenTagFilter,
  onNavigateSection,
  buildProjectHref,
  buildSectionHref,
  showDeviceFrame = false,
  className,
  style,
  tokenOverrides,
  contactComposerConfig,
  aboutContent
}) => {
  const lensFilterId = `lensFilter-${useId().replace(/:/g, '')}`;
  const rootRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const previousProjectIdRef = useRef<string | null>(activeProjectId ?? null);
  const isInitializedRef = useRef(false);

  const [internalSection, setInternalSection] = useState<LibrarySection>('portfolio');
  const [selectedProjectFilter, setSelectedProjectFilter] = useState<ProjectFilter | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [motionTokens, setMotionTokens] = useState<MotionTokenValues>(DEFAULT_MOTION_TOKENS);
  const [materialTokens, setMaterialTokens] = useState<MaterialTokenValues>(DEFAULT_MATERIAL_TOKENS);
  const [useSharedProjectMorph, setUseSharedProjectMorph] = useState(false);
  const [expandedFilterKinds, setExpandedFilterKinds] = useState<Record<ProjectFilterKind, boolean>>({
    tag: false,
    year: false,
    client: false,
    role: false
  });

  const currentSection = activeSection ?? internalSection;
  const projectHrefBuilder = buildProjectHref ?? buildDefaultProjectHref;
  const sectionHrefBuilder = buildSectionHref ?? buildDefaultSectionHref;
  const normalizedSearchQuery = searchQuery.trim();
  const hasActiveProjectFilter = selectedProjectFilter !== null;
  const resolvedActiveProjectId = activeProjectId ?? null;
  const isDetailMode = resolvedActiveProjectId !== null;
  const isFilteredResultsView = currentSection === 'portfolio' && !isDetailMode && (normalizedSearchQuery !== '' || hasActiveProjectFilter);
  const isAboutMode = currentSection === 'about' && !isDetailMode;
  const isLightForegroundMode = isDetailMode || currentSection !== 'portfolio' || isFilteredResultsView;
  const showEdgeBlurLayers = currentSection === 'portfolio' && !isDetailMode;
  const locationSearch = typeof window !== 'undefined' ? window.location.search : '';
  const requestedGlassRenderMode = readGlassRenderModeFromSearch(locationSearch);
  const glassRenderMode = resolveGlassRenderMode(requestedGlassRenderMode);
  const glassDebugMode = readGlassDebugModeFromSearch(locationSearch);
  const isMobilePreserveMode = glassRenderMode === 'mobile-preserve';
  const isGlassDebugNoSvg = glassDebugMode === 'no-svg' || glassDebugMode === 'flat';
  const isGlassDebugNoBackdrop = glassDebugMode === 'no-backdrop' || glassDebugMode === 'flat';

  const sortedProjects = useMemo(() => sortProjectsByYearDesc(projects), [projects]);
  const availableTags = useMemo(() => collectUniqueTags(sortedProjects), [sortedProjects]);
  const availableYears = useMemo(() => {
    return Array.from(new Set(sortedProjects.map((project) => project.year))).sort((left, right) => {
      const leftYear = Number.parseInt(left, 10);
      const rightYear = Number.parseInt(right, 10);
      if (Number.isNaN(leftYear) || Number.isNaN(rightYear)) {
        return right.localeCompare(left, 'de');
      }
      return rightYear - leftYear;
    });
  }, [sortedProjects]);
  const availableClients = useMemo(() => {
    return Array.from(new Set(sortedProjects.map((project) => project.client))).sort((left, right) => left.localeCompare(right, 'de'));
  }, [sortedProjects]);
  const availableRoles = useMemo(() => {
    return Array.from(new Set(sortedProjects.map((project) => project.role))).sort((left, right) => left.localeCompare(right, 'de'));
  }, [sortedProjects]);

  const availableProjectFilterValues = useMemo(
    () => ({
      tag: availableTags,
      year: availableYears,
      client: availableClients,
      role: availableRoles
    }),
    [availableClients, availableRoles, availableTags, availableYears]
  );

  const availableProjectFilters = useMemo(() => {
    const tagFilters = availableTags.map((value) => ({ kind: 'tag' as const, value }));
    const yearFilters = availableYears.map((value) => ({ kind: 'year' as const, value }));
    const clientFilters = availableClients.map((value) => ({ kind: 'client' as const, value }));
    const roleFilters = availableRoles.map((value) => ({ kind: 'role' as const, value }));
    return [...tagFilters, ...yearFilters, ...clientFilters, ...roleFilters];
  }, [availableClients, availableRoles, availableTags, availableYears]);
  const availableProjectFilterOptionCount = useMemo(() => availableProjectFilters.length, [availableProjectFilters]);

  const normalizeProjectFilter = (filter: ProjectFilter | null | undefined): ProjectFilter | null => {
    if (!filter) {
      return null;
    }

    const normalizedValue = filter.value.trim();
    if (normalizedValue === '') {
      return null;
    }

    const availableValues = availableProjectFilterValues[filter.kind];
    if (!availableValues.includes(normalizedValue)) {
      return null;
    }

    return {
      kind: filter.kind,
      value: normalizedValue
    };
  };

  const activeProject = useMemo(
    () => sortedProjects.find((project) => project.id === resolvedActiveProjectId) ?? null,
    [resolvedActiveProjectId, sortedProjects]
  );
  const suggestedProjects = useMemo(() => {
    if (!activeProject) {
      return [];
    }

    const scoredProjects = sortedProjects
      .filter((project) => project.id !== activeProject.id)
      .map((project, index) => {
        const sharedTagCount = project.tags.filter((tag) => activeProject.tags.includes(tag)).length;
        let score = sharedTagCount * 3;

        if (project.client === activeProject.client) {
          score += 2;
        }
        if (project.role === activeProject.role) {
          score += 2;
        }
        if (project.year === activeProject.year) {
          score += 1;
        }

        return { project, score, index };
      })
      .sort((left, right) => {
        if (right.score !== left.score) {
          return right.score - left.score;
        }

        const yearDelta = getProjectYearNumber(right.project.year) - getProjectYearNumber(left.project.year);
        if (yearDelta !== 0) {
          return yearDelta;
        }

        return left.index - right.index;
      });

    const prioritized = scoredProjects.filter((entry) => entry.score > 0);
    const fallback = scoredProjects.filter((entry) => entry.score <= 0);
    return [...prioritized, ...fallback].slice(0, 4).map((entry) => entry.project);
  }, [activeProject, sortedProjects]);

  const visibleProjects = useMemo(() => {
    return sortedProjects.filter((project) => {
      const filterMatches =
        selectedProjectFilter === null ||
        (selectedProjectFilter.kind === 'tag' && project.tags.includes(selectedProjectFilter.value)) ||
        (selectedProjectFilter.kind === 'year' && project.year === selectedProjectFilter.value) ||
        (selectedProjectFilter.kind === 'client' && project.client === selectedProjectFilter.value) ||
        (selectedProjectFilter.kind === 'role' && project.role === selectedProjectFilter.value);
      const searchMatches = matchesSearchQuery(project, normalizedSearchQuery);
      return filterMatches && searchMatches;
    });
  }, [normalizedSearchQuery, selectedProjectFilter, sortedProjects]);

  const shouldLoopScroll = currentSection === 'portfolio' && !isDetailMode && visibleProjects.length > 0 && !isFilteredResultsView;
  const displayProjects = useMemo(() => {
    if (!shouldLoopScroll) {
      return visibleProjects.map((project, index) => ({
        project,
        cycle: 1,
        key: `${project.id}-single-${index}`
      }));
    }

    return [0, 1, 2].flatMap((cycle) =>
      visibleProjects.map((project, index) => ({
        project,
        cycle,
        key: `${project.id}-${cycle}-${index}`
      }))
    );
  }, [shouldLoopScroll, visibleProjects]);

  useEffect(() => {
    setMotionTokens(readMotionTokens(rootRef.current));
    setMaterialTokens(readMaterialTokens(rootRef.current));
  }, [tokenOverrides]);

  useEffect(() => {
    const nextProjectId = activeProjectId ?? null;
    if (!isInitializedRef.current) {
      isInitializedRef.current = true;
      previousProjectIdRef.current = nextProjectId;
      setUseSharedProjectMorph(false);
      return;
    }

    const previousProjectId = previousProjectIdRef.current;
    if (previousProjectId === null && nextProjectId !== null) {
      setUseSharedProjectMorph(true);
    } else if (nextProjectId === null || previousProjectId !== nextProjectId) {
      setUseSharedProjectMorph(false);
    }

    previousProjectIdRef.current = nextProjectId;
  }, [activeProjectId]);

  const displacementMap = useMemo(() => createLiquidGlassDisplacementMap(materialTokens), [materialTokens]);

  useEffect(() => {
    if (isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isSearchOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) {
      return;
    }

    const viewport = window.visualViewport;
    const keyboardThreshold = 80;

    const updateKeyboardOffset = () => {
      const overlap = window.innerHeight - (viewport.height + viewport.offsetTop);
      const nextOffset = overlap > keyboardThreshold ? Math.round(overlap) : 0;
      setKeyboardOffset(nextOffset);
    };

    updateKeyboardOffset();

    viewport.addEventListener('resize', updateKeyboardOffset);
    viewport.addEventListener('scroll', updateKeyboardOffset);
    window.addEventListener('orientationchange', updateKeyboardOffset);

    return () => {
      viewport.removeEventListener('resize', updateKeyboardOffset);
      viewport.removeEventListener('scroll', updateKeyboardOffset);
      window.removeEventListener('orientationchange', updateKeyboardOffset);
    };
  }, []);

  useEffect(() => {
    if (currentSection !== 'portfolio' || isDetailMode) {
      setIsFilterOpen(false);
      setIsSearchOpen(false);
    }
  }, [currentSection, isDetailMode]);

  useEffect(() => {
    if (activeProjectFilter !== undefined) {
      setSelectedProjectFilter(normalizeProjectFilter(activeProjectFilter));
      return;
    }

    if (activeTagFilter !== undefined) {
      setSelectedProjectFilter(
        normalizeProjectFilter(
          activeTagFilter
            ? {
                kind: 'tag',
                value: activeTagFilter
              }
            : null
        )
      );
    }
  }, [activeProjectFilter, activeTagFilter, availableProjectFilterValues]);

  useEffect(() => {
    if (!selectedProjectFilter) {
      return;
    }

    setExpandedFilterKinds((previousState) => ({
      ...previousState,
      [selectedProjectFilter.kind]: true
    }));
  }, [selectedProjectFilter]);

  useEffect(() => {
    const contentElement = contentRef.current;
    if (!contentElement) {
      return;
    }

    if (!shouldLoopScroll) {
      contentElement.scrollTop = 0;
      return;
    }

    const animationFrame = window.requestAnimationFrame(() => {
      const oneSegmentHeight = contentElement.scrollHeight / 3;
      if (Number.isFinite(oneSegmentHeight) && oneSegmentHeight > 0) {
        contentElement.scrollTop = oneSegmentHeight;
      }
    });

    return () => {
      window.cancelAnimationFrame(animationFrame);
    };
  }, [shouldLoopScroll, visibleProjects]);

  const handleSectionNavigation = (section: LibrarySection) => {
    if (activeSection === undefined) {
      setInternalSection(section);
    }
    onNavigateSection?.(section);
  };

  const handleCloseProject = () => {
    if (onCloseProject) {
      onCloseProject();
      return;
    }
    handleSectionNavigation('portfolio');
  };

  const handleOpenProjectFilterFromDetail = (filter: ProjectFilter) => {
    if (onOpenProjectFilter) {
      onOpenProjectFilter(filter);
      return;
    }

    if (filter.kind === 'tag' && onOpenTagFilter) {
      onOpenTagFilter(filter.value);
      return;
    }

    setSelectedProjectFilter(filter);
    handleSectionNavigation('portfolio');
  };

  const closeSearch = () => {
    setIsSearchOpen(false);
    setSearchQuery('');
  };

  const clearProjectFilter = () => setSelectedProjectFilter(null);
  const clearSearchFilter = () => setSearchQuery('');
  const clearAllResultFilters = () => {
    setSelectedProjectFilter(null);
    setSearchQuery('');
  };

  const rootStyle = {
    '--iphone-lib-lens-filter': `url(#${lensFilterId})`,
    '--iphone-lib-keyboard-offset': `${keyboardOffset}px`,
    ...(tokenOverrides ?? {}),
    ...(style ?? {})
  } as React.CSSProperties;

  const searchCollapsedClipPath = 'inset(calc(100% - 2.88rem) 0 0 calc(100% - 2.88rem) round 999px)';
  const searchIntermediateClipPath = 'inset(calc(100% - 9.2rem) 0 0 calc(100% - 11.8rem) round 1.45rem)';
  const searchExpandedClipPath = 'inset(0 0 0 0 round 1.82rem)';

  const handleInfiniteScroll = () => {
    if (!shouldLoopScroll) {
      return;
    }

    const contentElement = contentRef.current;
    if (!contentElement) {
      return;
    }

    const oneSegmentHeight = contentElement.scrollHeight / 3;
    if (!Number.isFinite(oneSegmentHeight) || oneSegmentHeight <= 0) {
      return;
    }

    const lowerBoundary = oneSegmentHeight * 0.5;
    const upperBoundary = oneSegmentHeight * 1.5;

    if (contentElement.scrollTop <= lowerBoundary) {
      contentElement.scrollTop += oneSegmentHeight;
      return;
    }

    if (contentElement.scrollTop >= upperBoundary) {
      contentElement.scrollTop -= oneSegmentHeight;
    }
  };

  const renderPortfolioContent = () => {
    return (
      <>
        {isFilteredResultsView && (
          <div className={styles.resultsFilterBar} data-testid="results-filter-bar">
            <div className={styles.resultsFilterTokens}>
              {normalizedSearchQuery !== '' && (
                <button
                  type="button"
                  className={styles.resultsFilterToken}
                  onClick={clearSearchFilter}
                  data-testid="active-search-filter"
                  aria-label="Suchfilter entfernen"
                >
                  Suche: {normalizedSearchQuery}
                </button>
              )}
              {selectedProjectFilter !== null && (
                <button
                  type="button"
                  className={styles.resultsFilterToken}
                  onClick={clearProjectFilter}
                  data-testid={`active-${selectedProjectFilter.kind}-filter-${buildProjectFilterTestValue(selectedProjectFilter.value)}`}
                  aria-label={`${PROJECT_FILTER_KIND_LABELS[selectedProjectFilter.kind]}filter entfernen: ${selectedProjectFilter.value}`}
                >
                  {buildFilterTokenLabel(selectedProjectFilter)}
                </button>
              )}
            </div>
            <button
              type="button"
              className={styles.resultsFilterReset}
              onClick={clearAllResultFilters}
              data-testid="clear-all-filters"
            >
              Alle löschen
            </button>
          </div>
        )}

        <div className={styles.grid} data-testid="library-grid">
          {displayProjects.map(({ project, cycle, key }) => {
            const projectHref = projectHrefBuilder(project);
            const useSharedLayout = cycle === 1;
            const layoutId = buildProjectDetailLayoutId(project.id);

            return (
              <a
                key={key}
                data-testid={cycle === 1 ? `project-tile-${project.id}` : undefined}
                href={projectHref}
                className={styles.tile}
                aria-label={`Projekt öffnen: ${project.title}`}
                onClick={(event) => {
                  if (onOpenProject) {
                    event.preventDefault();
                    onOpenProject(project);
                  }
                }}
              >
                {useSharedLayout ? (
                  <motion.img
                    src={project.coverImage}
                    alt={project.title}
                    className={styles.tileImage}
                    loading="lazy"
                    draggable={false}
                    layoutId={layoutId}
                    data-layout-id={layoutId}
                  />
                ) : (
                  <img src={project.coverImage} alt={project.title} className={styles.tileImage} loading="lazy" draggable={false} />
                )}
              </a>
            );
          })}
        </div>
        {visibleProjects.length === 0 && <p className={styles.emptyState}>Keine Projekte gefunden.</p>}
      </>
    );
  };

  const renderAboutSection = () => {
    return (
      <IPhoneAboutNote
        content={aboutContent ?? defaultAboutContent}
        onNavigateSection={handleSectionNavigation}
        buildSectionHref={sectionHrefBuilder}
        currentSection={currentSection}
        overlayFadeDuration={motionTokens.overlayFadeDuration}
      />
    );
  };

  const renderContactSection = () => {
    return (
      <section className={styles.contactPane} data-testid="section-contact">
        <IPhoneContactComposer config={contactComposerConfig} />
      </section>
    );
  };

  const screenContent = (
    <div
      ref={rootRef}
      className={joinClassNames(
        styles.libraryRoot,
        !showDeviceFrame && styles.libraryRootNoFrame,
        isMobilePreserveMode && styles.libraryRootMobilePreserve,
        isGlassDebugNoSvg && styles.libraryRootDebugNoSvg,
        isGlassDebugNoBackdrop && styles.libraryRootDebugNoBackdrop,
        isLightForegroundMode && styles.libraryRootLightForeground
      )}
      data-testid="iphone-library"
      data-foreground-mode={isLightForegroundMode ? 'dark-on-light' : 'light-on-dark'}
      data-glass-render-mode={glassRenderMode}
      data-glass-debug-mode={glassDebugMode}
    >
      <svg className={styles.materialDefs} width="0" height="0" aria-hidden focusable="false">
        <defs>
          <filter id={lensFilterId} x="0%" y="0%" width="100%" height="100%" filterUnits="objectBoundingBox">
            {displacementMap ? (
              <>
                <feImage
                  href={displacementMap.href}
                  xlinkHref={displacementMap.href}
                  width={displacementMap.width}
                  height={displacementMap.height}
                  preserveAspectRatio="none"
                  result="displacementMap"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="displacementMap"
                  scale={materialTokens.displacementScale}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </>
            ) : (
              <>
                <feComponentTransfer in="SourceAlpha" result="alpha">
                  <feFuncA type="identity" />
                </feComponentTransfer>
                <feGaussianBlur in="alpha" stdDeviation="50" result="blur" />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="blur"
                  scale={materialTokens.displacementScale}
                  xChannelSelector="A"
                  yChannelSelector="A"
                />
              </>
            )}
          </filter>
        </defs>
      </svg>

      <main
        ref={contentRef}
        className={joinClassNames(
          styles.content,
          isFilteredResultsView && styles.contentSearchResults,
          isAboutMode && styles.contentAboutMode,
          isDetailMode && styles.contentDetailMode
        )}
        onScroll={handleInfiniteScroll}
      >
        <LayoutGroup id="iphone-lib-project-flow">
          <AnimatePresence initial={false} mode="popLayout">
            {isDetailMode ? (
              <IPhoneProjectDetail
                key={`detail-${resolvedActiveProjectId ?? 'missing'}`}
                project={activeProject}
                suggestedProjects={suggestedProjects}
                currentSection={currentSection}
                useSharedMorph={useSharedProjectMorph}
                overlayFadeDuration={motionTokens.overlayFadeDuration}
                buildSectionHref={sectionHrefBuilder}
                buildProjectFilterHref={(filter) =>
                  `${sectionHrefBuilder('portfolio')}?filterKind=${encodeURIComponent(filter.kind)}&filterValue=${encodeURIComponent(filter.value)}`
                }
                buildProjectHref={projectHrefBuilder}
                onBack={handleCloseProject}
                onOpenProject={onOpenProject}
                onNavigateSection={handleSectionNavigation}
                onSelectProjectFilter={handleOpenProjectFilterFromDetail}
              />
            ) : currentSection === 'portfolio' ? (
              <motion.div
                key="screen-portfolio"
                className={styles.screenPane}
                initial={{ opacity: 0.98 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0.98 }}
                transition={{ duration: 0.2 }}
              >
                {renderPortfolioContent()}
              </motion.div>
            ) : (
              <motion.div
                key={`screen-${currentSection}`}
                className={styles.screenPane}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.2 }}
              >
                {currentSection === 'contact' ? renderContactSection() : renderAboutSection()}
              </motion.div>
            )}
          </AnimatePresence>
        </LayoutGroup>
      </main>

      {showEdgeBlurLayers && <div className={styles.edgeBlurTop} aria-hidden />}
      {showEdgeBlurLayers && <div className={styles.edgeBlurBottom} aria-hidden />}

      {!isDetailMode && currentSection === 'portfolio' && (
        <header className={styles.header}>
          <div className={styles.headerTextWrap}>
            <h1 className={styles.title}>Lisa Rammensee</h1>
            <p className={styles.subtitle}>Illustrationen und Design</p>
          </div>

          <div className={styles.headerActions}>
            <button
              type="button"
              data-testid="filter-toggle"
              className={joinClassNames(styles.filterIconButton, styles.liquidGlass)}
              onClick={() => setIsFilterOpen((isOpen) => !isOpen)}
              aria-haspopup="dialog"
              aria-expanded={isFilterOpen}
              aria-label="Filter öffnen"
            >
              <LiquidGlassLayers />
              <SlidersHorizontal size={16} aria-hidden />
            </button>
          </div>
        </header>
      )}

      {!isDetailMode && (
        <footer className={joinClassNames(styles.bottomDock, currentSection !== 'portfolio' && styles.bottomDockNavOnly)}>
          <nav className={joinClassNames(styles.bottomNav, styles.liquidGlass)} aria-label="Bereichsnavigation">
            <LiquidGlassLayers />
            <LayoutGroup id="iphone-lib-bottom-nav">
              {NAV_ITEMS.map((section) => {
                const isActive = section === currentSection;
                return (
                  <a
                    key={section}
                    data-testid={`section-link-${section}`}
                    href={sectionHrefBuilder(section)}
                    className={joinClassNames(styles.navItem, isActive && styles.navItemActive)}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(event) => {
                      const shouldHandleInternally = activeSection === undefined || Boolean(onNavigateSection);
                      if (shouldHandleInternally) {
                        event.preventDefault();
                        handleSectionNavigation(section);
                      }
                    }}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="iphone-lib-nav-active-pill"
                        className={styles.navActivePill}
                        transition={{
                          type: 'spring',
                          stiffness: motionTokens.searchStiffness,
                          damping: motionTokens.searchDamping,
                          mass: motionTokens.searchMass
                        }}
                        data-testid="nav-active-pill"
                        aria-hidden
                      />
                    )}
                    <span className={styles.navLabel}>{SECTION_LABELS[section]}</span>
                  </a>
                );
              })}
            </LayoutGroup>
          </nav>

          {currentSection === 'portfolio' && (
            <button
              type="button"
              className={joinClassNames(styles.searchFab, styles.liquidGlass)}
              data-testid="search-fab"
              aria-label="Suche öffnen"
              onClick={() => {
                setIsSearchOpen(true);
              }}
            >
              <LiquidGlassLayers />
              <Search size={20} aria-hidden />
            </button>
          )}
        </footer>
      )}

      <LiquidMorphMenuSheet
        isOpen={isSearchOpen && currentSection === 'portfolio' && !isDetailMode}
        onClose={closeSearch}
        ariaLabel="Suche"
        panelClassName={joinClassNames(styles.sheet, styles.searchSheet)}
        panelTestId="search-overlay"
        backdropClassName={styles.backdrop}
        backdropTestId="search-backdrop"
        overlayFadeDuration={motionTokens.overlayFadeDuration}
        transformOrigin="100% 100%"
        collapsedClipPath={searchCollapsedClipPath}
        intermediateClipPath={searchIntermediateClipPath}
        expandedClipPath={searchExpandedClipPath}
        fluidDuration={Math.max(0.62, motionTokens.overlayFadeDuration * 3.5)}
      >
        <div className={styles.searchSheetContent}>
          <div className={joinClassNames(styles.searchInlineRow, styles.liquidGlass)}>
            <LiquidGlassLayers />
            <Search size={16} className={styles.searchInputIcon} aria-hidden />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              className={styles.searchSheetInput}
              placeholder="Suche in Portfolio"
              onChange={(event) => setSearchQuery(event.target.value)}
              data-testid="search-input"
            />
            <button
              type="button"
              className={styles.searchInlineClose}
              onClick={closeSearch}
              data-testid="search-close"
              aria-label="Suche schließen"
            >
              <ChevronDown size={18} aria-hidden />
            </button>
          </div>
        </div>
      </LiquidMorphMenuSheet>

      <LiquidMorphMenuSheet
        isOpen={isFilterOpen && currentSection === 'portfolio' && !isDetailMode}
        onClose={() => setIsFilterOpen(false)}
        ariaLabel="Tag Filter"
        panelClassName={joinClassNames(styles.sheet, styles.liquidGlass)}
        panelTestId="filter-sheet"
        backdropClassName={styles.backdrop}
        backdropTestId="filter-backdrop"
        overlayFadeDuration={motionTokens.overlayFadeDuration}
      >
        <LiquidGlassLayers />
        <div className={styles.sheetHeader}>
          <div className={styles.sheetHeaderText}>
            <h2 className={styles.sheetTitle}>Projekte filtern</h2>
            <p className={styles.sheetMeta}>{availableProjectFilterOptionCount} Optionen</p>
          </div>
          <button
            type="button"
            onClick={() => setIsFilterOpen(false)}
            className={styles.sheetClose}
            aria-label="Schließen"
          >
            <ChevronUp size={18} aria-hidden />
          </button>
        </div>

        <div className={styles.sheetContent} data-testid="filter-sheet-content">
          <div className={styles.sheetTags}>
            <button
              type="button"
              className={joinClassNames(styles.tagChip, selectedProjectFilter === null && styles.tagChipActive)}
              onClick={() => {
                setSelectedProjectFilter(null);
                setIsFilterOpen(false);
              }}
              data-testid="tag-Alle"
            >
              Alle
            </button>

            {PROJECT_FILTER_GROUP_ORDER.map((filterKind) => {
              const isExpanded = expandedFilterKinds[filterKind];
              const filterValues = availableProjectFilterValues[filterKind];

              return (
                <section key={filterKind} className={styles.filterGroup} data-testid={`filter-group-${filterKind}`}>
                  <button
                    type="button"
                    className={joinClassNames(styles.tagChip, styles.filterGroupToggle, isExpanded && styles.filterGroupToggleExpanded)}
                    onClick={() => {
                      setExpandedFilterKinds((previousState) => ({
                        ...previousState,
                        [filterKind]: !previousState[filterKind]
                      }));
                    }}
                    data-testid={`filter-group-${filterKind}-toggle`}
                    aria-expanded={isExpanded}
                  >
                    <span>{PROJECT_FILTER_GROUP_LABELS[filterKind]}</span>
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className={joinClassNames(styles.filterGroupChevron, isExpanded && styles.filterGroupChevronExpanded)}
                    />
                  </button>

                  {isExpanded && (
                    <div className={styles.filterGroupContent} data-testid={`filter-group-${filterKind}-content`}>
                      {filterValues.map((value) => {
                        const filterOption: ProjectFilter = {
                          kind: filterKind,
                          value
                        };
                        const isActiveFilter = isSameProjectFilter(selectedProjectFilter, filterOption);
                        const filterTestId =
                          filterOption.kind === 'tag'
                            ? `tag-${filterOption.value}`
                            : `filter-${filterOption.kind}-${buildProjectFilterTestValue(filterOption.value)}`;

                        return (
                          <button
                            key={`${filterOption.kind}-${filterOption.value}`}
                            type="button"
                            className={joinClassNames(styles.tagChip, styles.filterOption, isActiveFilter && styles.tagChipActive)}
                            onClick={() => {
                              setSelectedProjectFilter(filterOption);
                              setIsFilterOpen(false);
                            }}
                            data-testid={filterTestId}
                          >
                            {filterOption.value}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      </LiquidMorphMenuSheet>
    </div>
  );

  return (
    <div className={joinClassNames(styles.viewport, !showDeviceFrame && styles.viewportNoFrame, className)} style={rootStyle}>
      {showDeviceFrame ? (
        <div className={styles.deviceShell} data-testid="device-frame">
          <div className={styles.deviceBezel}>{screenContent}</div>
        </div>
      ) : (
        <div className={joinClassNames(styles.screenOnly, styles.screenOnlyFullBleed)}>{screenContent}</div>
      )}
    </div>
  );
};
