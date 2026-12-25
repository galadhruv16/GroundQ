import { fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Preset } from '@groundq/contracts';
import { generationManager } from '../src/app/services/generation-manager';
import * as supabaseLib from '../src/lib/supabase';
import { ProjectGenerationPage } from '../src/app/pages/ProjectGenerationPage';
import { rebalancePercentages } from '../src/app/utils/distribution';
import { PresetArchetypeGrid } from '../src/features/generation/PresetArchetypeGrid';
import { TopicTargetsSection } from '../src/features/generation/TopicTargetsSection';
import {
  computeActiveTopicMap,
  matchPyqTopicDistribution,
} from '../src/features/generation/useGenerationStudio';
import type { TopicWithSubtopics } from '../src/types/domain';

function renderGenerationPage(
  projectId = '123e4567-e89b-12d3-a456-426614174000',
) {
  window.history.pushState({}, '', `/app/projects/${projectId}/generation`);
  return render(
    <BrowserRouter>
      <Routes>
        <Route
          element={<ProjectGenerationPage />}
          path="/app/projects/:projectId/generation"
        />
      </Routes>
    </BrowserRouter>,
  );
}

describe('ProjectGenerationPage', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    generationManager.clearAll();
  });
  it('renders the generation studio header, breadcrumbs, telemetry, and pipeline tabs', () => {
    renderGenerationPage();

    expect(screen.getByText('Generation Studio')).toBeInTheDocument();
    expect(screen.getAllByText('Projects').length).toBeGreaterThan(0);
    expect(screen.getByText(/Corpus:/i)).toBeInTheDocument();
    expect(
      screen.getByText('Grounding Index: 100% Locked'),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Chunks Mapped/i).length).toBeGreaterThan(0);

    // Check pipeline tabs
    expect(screen.getByText('3. Generation Studio')).toBeInTheDocument();
    expect(screen.getByText(/1. Resources/i)).toBeInTheDocument();
    expect(screen.getByText(/2. Topics/i)).toBeInTheDocument();
  });

  it('renders the 5 blueprint archetype cards including PYQ Blueprint Synthesis', () => {
    renderGenerationPage();

    expect(screen.getByText('Balanced Exam Prep')).toBeInTheDocument();
    expect(screen.getByText('High-Order Analytical')).toBeInTheDocument();
    expect(screen.getByText('Foundational Recall')).toBeInTheDocument();
    expect(screen.getByText('Custom Blueprint')).toBeInTheDocument();
    expect(screen.getByText('PYQ Blueprint Synthesis')).toBeInTheDocument();
    expect(screen.getByText('EXAM CALIBRATED')).toBeInTheDocument();
  });

  it('renders Vector Matrices for curriculum, bloom, difficulty, and quality safeguards', () => {
    renderGenerationPage();

    expect(
      screen.getByText('1. Curriculum Distribution & Topic Targets'),
    ).toBeInTheDocument();
    expect(
      screen.getByText("2. Pedagogical Depth (Bloom's Taxonomy)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText('3. Difficulty & Question Formats'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('4. Grounding Policy & Quality Invariants'),
    ).toBeInTheDocument();

    // Bloom tiers
    expect(screen.getByText('L1: Remember')).toBeInTheDocument();
    expect(screen.getByText('L2: Understand')).toBeInTheDocument();
    expect(screen.getByText('L3: Apply')).toBeInTheDocument();
    expect(screen.getByText('L4: Analyze (Core)')).toBeInTheDocument();
    expect(screen.getByText('L5: Evaluate')).toBeInTheDocument();
    expect(screen.getByText('L6: Synthesize')).toBeInTheDocument();

    // Invariants
    expect(screen.getByText('Duplicate Prevention Policy')).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Require grounding citation anchors/i),
    ).not.toBeInTheDocument();
  });

  it('renders the Cockpit Controller and generation launcher', () => {
    renderGenerationPage();

    expect(
      screen.getByText('Generation Blueprint Summary'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Synthesis Pipeline Execution'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /Generate \d+ Questions from Blueprint/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Save as Preset')).toBeInTheDocument();
    expect(screen.getByText('Export Spec (.JSON)')).toBeInTheDocument();
  });

  it('switches active archetype when clicking preset cards', () => {
    renderGenerationPage();

    const highOrderBtn = screen
      .getByText('High-Order Analytical')
      .closest('button');
    expect(highOrderBtn).not.toBeNull();
    if (highOrderBtn) {
      fireEvent.click(highOrderBtn);
    }

    // Question count updates to 10
    expect(
      screen.getByRole('button', {
        name: /Generate 10 Questions from Blueprint/i,
      }),
    ).toBeInTheDocument();

    const recallBtn = screen.getByText('Foundational Recall').closest('button');
    expect(recallBtn).not.toBeNull();
    if (recallBtn) {
      fireEvent.click(recallBtn);
    }

    // Question count updates to 20
    expect(
      screen.getByRole('button', {
        name: /Generate 20 Questions from Blueprint/i,
      }),
    ).toBeInTheDocument();
  });

  it('opens and closes the save preset modal', () => {
    renderGenerationPage();

    const savePresetBtn = screen.getByText('Save as Preset').closest('button');
    if (savePresetBtn) {
      fireEvent.click(savePresetBtn);
    }

    expect(screen.getByText('Save Blueprint as Preset')).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(/e\.g\., Midterm Advanced Analysis/i),
    ).toBeInTheDocument();

    const cancelBtn = screen.getByText('Cancel');
    fireEvent.click(cancelBtn);

    expect(
      screen.queryByText('Save Blueprint as Preset'),
    ).not.toBeInTheDocument();
  });

  it('prompts user to upload a PYQ when PYQ Blueprint Synthesis is selected without analyzed PYQs', () => {
    renderGenerationPage();

    const pyqCard = screen
      .getByText('PYQ Blueprint Synthesis')
      .closest('button');
    expect(pyqCard).toBeInTheDocument();

    if (pyqCard) {
      fireEvent.click(pyqCard);
    }

    expect(
      screen.getByText(
        /No analyzed PYQ paper found\. Upload a Past Year Question Paper \(PYQ\) in Resources first\./i,
      ),
    ).toBeInTheDocument();
  });

  it('rebalancePercentages auto-balances to strictly 100% across all slider changes', () => {
    // 1. Initial Bloom distribution sum = 100
    const initialBloom = {
      analyze: 30,
      apply: 25,
      create: 5,
      evaluate: 15,
      remember: 10,
      understand: 15,
    };
    expect(Object.values(initialBloom).reduce((a, b) => a + b, 0)).toBe(100);

    // 2. Sliding Analyze to 61% proportionally scales remaining 5 keys to 39%
    const balanced61 = rebalancePercentages(initialBloom, 'analyze', 61);
    expect(balanced61.analyze).toBe(61);
    expect(Object.values(balanced61).reduce((a, b) => a + b, 0)).toBe(100);
    // All other values must remain >= 0
    for (const val of Object.values(balanced61)) {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThanOrEqual(100);
    }

    // 3. Sliding to 100% zeroes all other keys
    const allHard = rebalancePercentages(
      { easy: 20, hard: 30, medium: 50 },
      'hard',
      100,
    );
    expect(allHard).toEqual({ easy: 0, hard: 100, medium: 0 });
    expect(Object.values(allHard).reduce((a, b) => a + b, 0)).toBe(100);

    // 4. Moving down from 100% distributes remaining evenly
    const from100 = rebalancePercentages(allHard, 'hard', 50);
    expect(from100.hard).toBe(50);
    expect(from100.easy + from100.medium).toBe(50);
    expect(Object.values(from100).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('provides fully interactive Difficulty Calibration with 100% Hard and direct controls', () => {
    renderGenerationPage();

    // Check All Hard (100%) preset button
    const allHardBtn = screen.getByRole('button', { name: 'All Hard (100%)' });
    expect(allHardBtn).toBeInTheDocument();
    fireEvent.click(allHardBtn);

    // Verify 100% Hard is active
    expect(screen.getByText('Hard (Advanced)')).toBeInTheDocument();

    // Check "Make 100% Hard" button
    const make100Hard = screen.getByRole('button', { name: 'Make 100% Hard' });
    expect(make100Hard).toBeInTheDocument();
  });

  it('provides interactive Format Distribution sliders and 100% presets', () => {
    renderGenerationPage();

    expect(
      screen.getByRole('button', { name: '100% MCQ' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '100% Short Answer' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '100% Long Scenario' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /50\/50 MCQ & Short/i }),
    ).toBeInTheDocument();

    // Click 100% MCQ
    fireEvent.click(screen.getByRole('button', { name: '100% MCQ' }));
    expect(screen.getAllByText('Multiple Choice (MCQ)').length).toBeGreaterThan(
      0,
    );
  });

  it('renders clickable style constraints with toggle behavior', () => {
    renderGenerationPage();

    // Scenario-Based button
    const scenarioBtn = screen.getByTitle(
      'Realistic application scenario or hypothetical state',
    );
    expect(scenarioBtn).toBeInTheDocument();
    expect(scenarioBtn.textContent).toContain('Scenario-Based');

    // Comparative Case toggle button
    const comparativeBtn = screen.getByTitle(
      'Explicit contrast and trade-off comparison between options',
    );
    expect(comparativeBtn).toBeInTheDocument();
    expect(comparativeBtn.textContent).toContain('Comparative Case');

    // Clicking Comparative Case activates it
    fireEvent.click(comparativeBtn);
    expect(comparativeBtn.textContent).toContain('✓');
  });

  it('computeActiveTopicMap splits parent weights evenly without phantom 25 subtopic weights', () => {
    const sampleTopics: TopicWithSubtopics[] = [
      {
        archived_at: null,
        chunk_count: 10,
        created_at: '2026-10-01T00:00:00Z',
        description: null,
        id: 'mod-a',
        is_active: true,
        name: 'Operating Systems',
        parent_id: null,
        project_id: 'p1',
        sort_order: 1,
        source: 'INFERRED',
        subtopics: [
          {
            archived_at: null,
            chunk_count: 5,
            created_at: '2026-10-01T00:00:00Z',
            description: null,
            id: 'sub-a1',
            is_active: true,
            name: 'CPU Scheduling',
            parent_id: 'mod-a',
            project_id: 'p1',
            sort_order: 1,
            source: 'INFERRED',
            updated_at: '2026-10-01T00:00:00Z',
          },
          {
            archived_at: null,
            chunk_count: 5,
            created_at: '2026-10-01T00:00:00Z',
            description: null,
            id: 'sub-a2',
            is_active: true,
            name: 'Virtual Memory',
            parent_id: 'mod-a',
            project_id: 'p1',
            sort_order: 2,
            source: 'INFERRED',
            updated_at: '2026-10-01T00:00:00Z',
          },
        ],
        updated_at: '2026-10-01T00:00:00Z',
      },
      {
        archived_at: null,
        chunk_count: 6,
        created_at: '2026-10-01T00:00:00Z',
        description: null,
        id: 'mod-b',
        is_active: true,
        name: 'Deadlocks',
        parent_id: null,
        project_id: 'p1',
        sort_order: 2,
        source: 'INFERRED',
        subtopics: [
          {
            archived_at: null,
            chunk_count: 6,
            created_at: '2026-10-01T00:00:00Z',
            description: null,
            id: 'sub-b1',
            is_active: true,
            name: "Banker's Algorithm",
            parent_id: 'mod-b',
            project_id: 'p1',
            sort_order: 1,
            source: 'INFERRED',
            updated_at: '2026-10-01T00:00:00Z',
          },
        ],
        updated_at: '2026-10-01T00:00:00Z',
      },
    ];

    const map = computeActiveTopicMap(
      sampleTopics,
      new Set(['mod-a', 'sub-a1', 'sub-a2', 'mod-b', 'sub-b1']),
      { 'mod-a': 70, 'mod-b': 30 },
    );

    expect(map).toEqual({
      'sub-a1': 35,
      'sub-a2': 35,
      'sub-b1': 30,
    });
    expect(Object.values(map).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('matchPyqTopicDistribution matches PYQ keys to project topics and normalizes to 100', () => {
    const sampleTopics: TopicWithSubtopics[] = [
      {
        archived_at: null,
        chunk_count: 10,
        created_at: '2026-10-01T00:00:00Z',
        description: null,
        id: 'mod-1',
        is_active: true,
        name: 'Memory Management',
        parent_id: null,
        project_id: 'p1',
        sort_order: 1,
        source: 'INFERRED',
        subtopics: [],
        updated_at: '2026-10-01T00:00:00Z',
      },
      {
        archived_at: null,
        chunk_count: 10,
        created_at: '2026-10-01T00:00:00Z',
        description: null,
        id: 'mod-2',
        is_active: true,
        name: 'Deadlock Avoidance',
        parent_id: null,
        project_id: 'p1',
        sort_order: 2,
        source: 'INFERRED',
        subtopics: [],
        updated_at: '2026-10-01T00:00:00Z',
      },
    ];

    const match = matchPyqTopicDistribution(
      {
        'Deadlock Avoidance & Recovery': 60,
        'Virtual Memory Management': 20,
        'Unrelated Quantum Optics': 20,
      },
      sampleTopics,
    );

    expect(match).not.toBeNull();
    expect(match?.matchedIds.sort()).toEqual(['mod-1', 'mod-2']);
    expect(match?.normalizedWeights).toEqual({ 'mod-1': 25, 'mod-2': 75 });

    // No match returns null so caller preserves existing selection
    expect(
      matchPyqTopicDistribution({ 'Quantum Optics': 100 }, sampleTopics),
    ).toBeNull();
  });

  it('displays 0 chunks locked (not fake 12) when module.chunk_count is undefined', () => {
    const topicWithoutCount: TopicWithSubtopics[] = [
      {
        archived_at: null,
        created_at: '2026-10-01T00:00:00Z',
        description: null,
        id: 'mod-zero',
        is_active: true,
        name: 'Empty Module',
        parent_id: null,
        project_id: 'p1',
        sort_order: 1,
        source: 'USER_DEFINED',
        subtopics: [],
        updated_at: '2026-10-01T00:00:00Z',
      },
    ];

    render(
      <BrowserRouter>
        <TopicTargetsSection
          collapsedModuleIds={{}}
          isLoading={false}
          onSelectTopicIdsChange={() => {}}
          onToggleCollapse={() => {}}
          onTopicWeightChange={() => {}}
          projectId="p1"
          selectedTopicIds={new Set(['mod-zero'])}
          topicWeights={{ 'mod-zero': 100 }}
          topics={topicWithoutCount}
          totalSubtopicsCount={0}
        />
      </BrowserRouter>,
    );

    expect(screen.getByText('0 chunks locked')).toBeInTheDocument();
    expect(screen.queryByText('12 chunks locked')).not.toBeInTheDocument();
  });

  it('renders archive button for custom presets and calls onArchivePreset without loading preset', () => {
    const onArchivePreset = vi.fn();
    const onLoadCustomPreset = vi.fn();
    const customPreset: Preset = {
      archived_at: null,
      configuration: {
        bloom: { analyze: 100 },
        difficulty: { hard: 100 },
        duplicate_policy: 'PREVENT',
        model_name: 'mistral:latest',
        model_provider: 'ollama',
        question_count: 5,
        styles: { scenario: 100 },
        temperature: 0.2,
        topics: {},
        types: { mcq: 100 },
      },
      created_at: '2026-10-01T00:00:00Z',
      description: 'My midterm preset',
      id: 'preset-custom-1',
      is_system: false,
      name: 'Midterm Custom',
      project_id: 'p1',
      updated_at: '2026-10-01T00:00:00Z',
    };

    render(
      <PresetArchetypeGrid
        activePresetName="PYQ Blueprint Synthesis"
        onApplyPyqPattern={() => {}}
        onArchivePreset={onArchivePreset}
        onLoadCustomPreset={onLoadCustomPreset}
        onSelectPreset={() => {}}
        presets={[customPreset]}
        pyqPatterns={[]}
        selectedPyqPattern={null}
      />,
    );

    // Stale PRD section citation removed
    expect(screen.queryByText(/PRD §11/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Grounding Subordination Rule:/i),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Archive preset Midterm Custom/i }),
    );
    expect(onArchivePreset).toHaveBeenCalledWith('preset-custom-1');
    expect(onLoadCustomPreset).not.toHaveBeenCalled();
  });

  it('generationManager.clearAll cancels in-flight polls without resurrecting state', async () => {
    vi.useFakeTimers();
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(supabaseLib, 'getSupabaseClient').mockReturnValue({
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'fake-token' } },
        }),
      },
    } as unknown as ReturnType<typeof supabaseLib.getSupabaseClient>);

    const events: string[] = [];
    const projectId = 'proj-poll-guard';
    generationManager.subscribe(projectId, (state) => {
      events.push(state.status);
    });
    generationManager.registerRun(projectId, 'run-1', 5);

    await vi.advanceTimersByTimeAsync(1500);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Sign-out clears manager while fetch is still in flight
    generationManager.clearAll();
    const eventsAfterClear = events.length;

    resolveFetch({
      json: async () => ({
        data: { accepted_count: 1, requested_count: 5, status: 'GENERATING' },
      }),
      ok: true,
    } as Response);

    await Promise.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(5000);

    expect(generationManager.getActiveRun(projectId)).toBeNull();
    expect(events.length).toBe(eventsAfterClear);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
