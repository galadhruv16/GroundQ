import { fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ProjectResourcesPage } from '../src/app/pages/ProjectResourcesPage';
import { PyqBlueprintModal } from '../src/features/resources/PyqBlueprintModal';
import { mockDemoResources } from './fixtures/resources';

function renderResourcesPage(
  projectId = '123e4567-e89b-12d3-a456-426614174000',
) {
  window.history.pushState({}, '', `/app/projects/${projectId}/resources`);
  return render(
    <BrowserRouter>
      <Routes>
        <Route
          element={
            <ProjectResourcesPage initialResources={mockDemoResources} />
          }
          path="/app/projects/:projectId/resources"
        />
      </Routes>
    </BrowserRouter>,
  );
}

describe('ProjectResourcesPage', () => {
  it('renders the project resources workspace header, breadcrumbs, and pipeline tabs', () => {
    renderResourcesPage();

    expect(screen.getByText('Study resources')).toBeInTheDocument();
    expect(screen.getByText('All projects')).toBeInTheDocument();
    expect(screen.getByText('Active Corpus:')).toBeInTheDocument();
    expect(
      screen.getByText(/Project Resources · Local-First Ingestion/i),
    ).toBeInTheDocument();

    // Check pipeline tabs
    expect(screen.getAllByText('Resources').length).toBeGreaterThan(0);
    expect(screen.getByText('Topics')).toBeInTheDocument();
    expect(screen.getByText('Generation')).toBeInTheDocument();
    expect(screen.getByText('Question Bank')).toBeInTheDocument();
  });

  it('renders the operational table with all lifecycle states', () => {
    renderResourcesPage();

    // Ready row
    expect(
      screen.getByText('Silberschatz_OS_Deadlocks_Ch8.pdf'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('READY').length).toBeGreaterThan(0);

    // Processing row
    expect(
      screen.getByText('Tanenbaum_Distributed_RPC_Ch4.pdf'),
    ).toBeInTheDocument();
    expect(screen.getByText('PROCESSING')).toBeInTheDocument();
    expect(screen.getByText('Running...')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Cancel$/i }),
    ).not.toBeInTheDocument();

    // Ready to process row
    expect(
      screen.getByText('Midterm_Exam_2023_Solutions.pdf'),
    ).toBeInTheDocument();
    expect(screen.getByText('READY TO PROCESS')).toBeInTheDocument();
    expect(screen.getByText('Start processing')).toBeInTheDocument();

    // Failed row
    expect(
      screen.getAllByText('Historical_Scanned_Notes_1998.pdf').length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('FAILED')).toBeInTheDocument();
    expect(screen.getByText('Retry')).toBeInTheDocument();
  });

  it('opens and closes the upload dialog', () => {
    renderResourcesPage();

    const uploadButton = screen.getByRole('button', {
      name: /\+ Upload Resource/i,
    });
    fireEvent.click(uploadButton);

    expect(screen.getByText('Upload study resource')).toBeInTheDocument();
    expect(
      screen.getByText(/Selectable PDF, PPTX Presentations, DOCX Documents/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Study Material').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Presentation (Slides)').length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText('PYQ (Exams)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Syllabus').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Reference').length).toBeGreaterThan(0);

    // Close modal
    const closeButton = screen.getByRole('button', {
      name: /Close upload modal/i,
    });
    fireEvent.click(closeButton);
    expect(screen.queryByText('Upload study resource')).not.toBeInTheDocument();
  });

  it('opens the details drawer inspector when a row is clicked', () => {
    renderResourcesPage();

    const row = screen.getByText('Silberschatz_OS_Deadlocks_Ch8.pdf');
    fireEvent.click(row);

    expect(screen.getByText('Resource Inspector')).toBeInTheDocument();
    expect(screen.getByText('Parsing & Chunking Engine')).toBeInTheDocument();
    expect(screen.getByText('Ingestion Run History')).toBeInTheDocument();
    expect(screen.getByText('Reprocess Chunks')).toBeInTheDocument();
    expect(screen.getByText('Export Manifest')).toBeInTheDocument();

    const closeDrawer = screen.getByRole('button', {
      name: /Close inspector/i,
    });
    fireEvent.click(closeDrawer);
    expect(screen.queryByText('Resource Inspector')).not.toBeInTheDocument();
  });

  it('displays the OCR alert banner when an unparseable scanned document is present', () => {
    renderResourcesPage();

    expect(
      screen.getByText(
        /Corpus Ingestion Blocked: Unreadable Document Detected/i,
      ),
    ).toBeInTheDocument();
  });

  it('renders supported digital formats (PDF, DOCX, PPTX) without dead image or OCR badges', () => {
    const supportedFormatResources = [
      {
        checksum_sha256: 'a1b2c3d4e5',
        created_at: '2026-10-15T10:00:00Z',
        evidence_summary: '24 slides indexed',
        file_size_bytes: 4_200_000,
        id: 'res_pptx_1',
        original_filename: 'Lecture_05_Distributed_Consensus.pptx',
        page_count: 24,
        resource_kind: 'PRESENTATION' as const,
        status: 'READY' as const,
        storage_path:
          'resources/projects/cs842/Lecture_05_Distributed_Consensus.pptx',
      },
      {
        checksum_sha256: 'f6e5d4c3b2',
        created_at: '2026-10-15T11:00:00Z',
        evidence_summary: '12 pp indexed',
        file_size_bytes: 1_800_000,
        id: 'res_docx_1',
        original_filename: 'Week_02_Notes.docx',
        page_count: 12,
        resource_kind: 'STUDY_MATERIAL' as const,
        status: 'READY' as const,
        storage_path: 'resources/projects/cs842/Week_02_Notes.docx',
      },
    ];

    window.history.pushState(
      {},
      '',
      '/app/projects/123e4567-e89b-12d3-a456-426614174000/resources',
    );
    render(
      <BrowserRouter>
        <Routes>
          <Route
            element={
              <ProjectResourcesPage
                initialResources={supportedFormatResources}
              />
            }
            path="/app/projects/:projectId/resources"
          />
        </Routes>
      </BrowserRouter>,
    );

    // Verify PPTX presentation
    expect(
      screen.getByText('Lecture_05_Distributed_Consensus.pptx'),
    ).toBeInTheDocument();
    expect(screen.getByText('PPTX')).toBeInTheDocument();
    expect(screen.getByText('24 slides')).toBeInTheDocument();

    // Verify DOCX document
    expect(screen.getByText('Week_02_Notes.docx')).toBeInTheDocument();
    expect(screen.getByText('DOCX')).toBeInTheDocument();
    expect(screen.getByText('12 pp')).toBeInTheDocument();

    // Dead IMAGE / VISION OCR badges removed
    expect(screen.queryByText('IMAGE')).not.toBeInTheDocument();
    expect(screen.queryByText(/VISION OCR/i)).not.toBeInTheDocument();
  });

  it('defaults inference engine selector to local Ollama (mistral:latest)', () => {
    renderResourcesPage();
    fireEvent.click(screen.getByRole('button', { name: /Infer Topics/i }));
    expect(
      screen.getByText(/Local Ollama \(Mistral 7B\)/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Qwen 2\.5/i)).not.toBeInTheDocument();
  });

  it('renders PYQ Exam Paper badge and allows analyzing exam blueprint', async () => {
    const pyqReadyResource = {
      checksum_sha256: 'd490ef7711a8c9',
      created_at: '2026-10-11T13:30:00Z',
      evidence_summary: '28 pp indexed · 42 text anchors locked',
      evidence_tokens: 42,
      file_size_bytes: 5_347_737,
      id: 'res_pyq_test',
      original_filename: 'Midterm_Exam_2024_Paper.pdf',
      page_count: 28,
      resource_kind: 'PYQ' as const,
      status: 'READY' as const,
      storage_path: 'resources/projects/cs842/Midterm_Exam_2024_Paper.pdf',
    };

    window.history.pushState(
      {},
      '',
      '/app/projects/123e4567-e89b-12d3-a456-426614174000/resources',
    );
    render(
      <BrowserRouter>
        <Routes>
          <Route
            element={
              <ProjectResourcesPage initialResources={[pyqReadyResource]} />
            }
            path="/app/projects/:projectId/resources"
          />
        </Routes>
      </BrowserRouter>,
    );

    expect(screen.getByText('PYQ Exam Paper')).toBeInTheDocument();
    const analyzeBtn = screen.getByRole('button', {
      name: /Analyze Blueprint/i,
    });
    expect(analyzeBtn).toBeInTheDocument();

    fireEvent.click(analyzeBtn);

    // Without an authenticated session / API response, an explicit error alert is surfaced instead of fake mock data
    expect(
      await screen.findByText(
        /Could not analyze "Midterm_Exam_2024_Paper\.pdf"/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Exam Blueprint Analysis'),
    ).not.toBeInTheDocument();
  });

  it('displays heuristic fallback banner and model_used badge in PyqBlueprintModal', () => {
    render(
      <BrowserRouter>
        <PyqBlueprintModal
          isOpen={true}
          onClose={() => {}}
          pattern={{
            bloom_distribution: {
              analyze: 30,
              apply: 25,
              create: 5,
              evaluate: 15,
              remember: 10,
              understand: 15,
            },
            detected_marks_total: 100,
            difficulty_distribution: { easy: 20, hard: 30, medium: 50 },
            fallback_reason: 'Ollama offline',
            format_distribution: { long_answer: 20, mcq: 50, short_answer: 30 },
            is_fallback: true,
            model_used: 'mistral:latest-heuristic-fallback',
            recurring_themes: ['Deadlocks'],
            resource_id: '00000000-0000-0000-0000-000000000001',
            resource_name: 'Midterm_2024.pdf',
            sections: [],
            topic_distribution: { Deadlocks: 100 },
            total_detected_questions: 12,
          }}
          projectId="123e4567-e89b-12d3-a456-426614174000"
        />
      </BrowserRouter>,
    );

    expect(screen.getByText('HEURISTIC FALLBACK')).toBeInTheDocument();
    expect(
      screen.getByText('mistral:latest-heuristic-fallback'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /Heuristic Fallback Active:.*Ollama offline/i,
    );
  });
});
