import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '@nanostores/react';
import { toast } from 'react-toastify';
import { classNames } from '~/utils/classNames';
import { cubicEasingFn } from '~/utils/easings';
import {
  workbenchStore,
  WORKBENCH_WIDTH_MIN,
  WORKBENCH_WIDTH_MAX,
  type WorkbenchViewType,
} from '~/lib/stores/workbench';
import styles from './Workbench.module.scss';

/*
 * Workbench — the right-hand coding panel.
 *
 * This is a visual prototype: the AI backend is stubbed, so no real files are
 * streamed. The panel shows a fixed set of sample project files (a minimal
 * React + Vite app) so the Code view looks realistic. The Preview view shows
 * a placeholder since there's no WebContainer running.
 *
 * The panel slides in from the right when `workbenchStore.showWorkbench`
 * becomes true (set by Chat.client.tsx when the user sends their first
 * message). It is positioned `fixed` on the right. Its width defaults to the
 * `--workbench-width` CSS variable but can be resized by dragging the
 * `WorkbenchResizer` handle on the panel's left edge — the chosen width is
 * stored in `workbenchStore.workbenchWidth` and persisted to localStorage.
 */
export function Workbench() {
  const show = useStore(workbenchStore.showWorkbench);
  const view = useStore(workbenchStore.currentView);
  const selectedPath = useStore(workbenchStore.selectedFile);
  const width = useStore(workbenchStore.workbenchWidth);

  return (
    <AnimatePresence>
      {show && (
        <>
          <WorkbenchResizer />
          <motion.div
            key="workbench"
            initial={{ x: '100%', opacity: 0.4 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.4 }}
            transition={{ duration: 0.32, ease: cubicEasingFn }}
            className={classNames(styles.Workbench, 'z-workbench')}
            data-workbench-view={view}
            style={width !== null ? { width: `${width}px` } : undefined}
          >
            <Header view={view} />
            <div className={styles.WorkbenchBody}>
              {view === 'code' ? (
                <CodeView selectedPath={selectedPath} />
              ) : (
                <PreviewView />
              )}
            </div>
            <ActionStepsBar />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/*
 * WorkbenchResizer — a thin vertical handle on the workbench's left edge.
 *
 * Drag it left/right to resize the workbench (and inversely the chat area).
 * While dragging, a `col-resize` cursor is forced over the whole document so
 * the pointer stays grabbed even when it strays off the thin handle. The new
 * width is clamped to [WORKBENCH_WIDTH_MIN, WORKBENCH_WIDTH_MAX] and committed
 * to `workbenchStore.workbenchWidth` (which persists to localStorage).
 */
function WorkbenchResizer() {
  const width = useStore(workbenchStore.workbenchWidth);
  const draggingRef = useRef(false);
  const startRef = useRef({ x: 0, width: 0 });

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    const current = workbenchStore.workbenchWidth.get();

    // Fall back to the rendered pixel width if no override is set yet.
    let baseWidth = current;

    if (baseWidth === null) {
      const el = document.querySelector(`.${styles.Workbench}`) as HTMLElement | null;
      baseWidth = el ? el.getBoundingClientRect().width : 0;
    }

    startRef.current = { x: e.clientX, width: baseWidth };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    workbenchStore.workbenchResizing.set(true);
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) {
      return;
    }

    /*
     * Dragging LEFT (negative dx) should make the workbench WIDER, because
     * the workbench is anchored to the right edge — moving the left edge
     * leftward expands it. Hence width = baseWidth - dx.
     */
    const dx = e.clientX - startRef.current.x;
    const next = startRef.current.width - dx;
    const clamped = Math.max(WORKBENCH_WIDTH_MIN, Math.min(WORKBENCH_WIDTH_MAX, next));
    workbenchStore.setWorkbenchWidth(clamped);
  }, []);

  const endDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    workbenchStore.workbenchResizing.set(false);

    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  const onDoubleClick = useCallback(() => {
    // Double-click resets to the default (CSS-variable) width.
    workbenchStore.setWorkbenchWidth(null);
    toast.info('Reset workbench width');
  }, []);

  return (
    <div
      className={styles.WorkbenchResizer}
      style={width !== null ? { right: `${width}px` } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onDoubleClick}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize chat and workbench"
      title="Drag to resize · Double-click to reset"
    />
  );
}

function Header({ view }: { view: WorkbenchViewType }) {
  const setView = (v: WorkbenchViewType) => workbenchStore.setCurrentView(v);
  const [isRunning, setIsRunning] = useState(false);

  const run = useCallback(() => {
    if (isRunning) {
      return;
    }

    setIsRunning(true);
    toast.info('Starting dev server…');

    // Simulate a short boot, then reveal the Preview view with a running app.
    const timer = window.setTimeout(() => {
      workbenchStore.setPreviewRunning(true);
      workbenchStore.setCurrentView('preview');
      setIsRunning(false);
      toast.success('Dev server is running');
    }, 900);

    return () => window.clearTimeout(timer);
  }, [isRunning]);

  return (
    <div className={styles.WorkbenchHeader}>
      <div className={styles.Tabs}>
        <button
          type="button"
          className={classNames(styles.Tab, view === 'code' && styles.active)}
          onClick={() => setView('code')}
        >
          <span className={classNames('i-ph:code', styles.TabIcon)} />
          Code
        </button>
        <button
          type="button"
          className={classNames(styles.Tab, view === 'preview' && styles.active)}
          onClick={() => setView('preview')}
        >
          <span className={classNames('i-ph:eye', styles.TabIcon)} />
          Preview
        </button>
      </div>
      <div className={styles.HeaderActions}>
        <button
          type="button"
          className={styles.HeaderIconButton}
          onClick={() => toast.info('More actions')}
          title="More actions"
          aria-label="More actions"
        >
          <span className="i-ph:dots-three text-base" />
        </button>
        <button
          type="button"
          className={styles.HeaderIconButton}
          onClick={() => toast.info('Search')}
          title="Search"
          aria-label="Search"
        >
          <span className="i-ph:magnifying-glass text-base" />
        </button>
        <button
          type="button"
          className={styles.HeaderIconButton}
          onClick={() => toast.info('Keyboard shortcuts')}
          title="Keyboard shortcuts"
          aria-label="Keyboard shortcuts"
        >
          <span className="i-ph:keyboard text-base" />
        </button>
        <button
          type="button"
          className={classNames(styles.RunButton, isRunning && styles.running)}
          onClick={run}
          disabled={isRunning}
          title={isRunning ? 'Running…' : 'Run the app'}
          aria-label={isRunning ? 'Running…' : 'Run the app'}
        >
          <span className={classNames(isRunning ? 'i-ph:spinner-gap' : 'i-ph:play-fill', styles.RunButtonIcon)} />
          {isRunning ? 'Running' : 'Run'}
        </button>
      </div>
    </div>
  );
}

/* ── Code view: movable canvas ───────────────────────────────────────────── */

function CodeView({ selectedPath: _selectedPath }: { selectedPath: string | undefined }) {
  return (
    <div className={styles.CodeView}>
      <div className={styles.EditorPane}>
        <MovableCanvas />
      </div>
    </div>
  );
}

/*
 * MovableCanvas — a pannable, draggable canvas surface.
 *
 * Drag on the canvas background → pans the whole canvas (the dot-grid
 * background moves with it). The canvas is intentionally empty.
 */
function MovableCanvas() {
  const [pan, setPan] = useState({ x: 0, y: 0 });

  // Pan interaction state.
  const panningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    panningRef.current = true;
    panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    e.currentTarget.classList.add(styles.Panning);
  };

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panningRef.current) {
      return;
    }

    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setPan({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy });
  };

  const endInteraction = (e: React.PointerEvent<HTMLDivElement>) => {
    panningRef.current = false;
    e.currentTarget.classList.remove(styles.Panning);
  };

  return (
    <div
      className={styles.MovableCanvas}
      style={{ backgroundPosition: `${pan.x}px ${pan.y}px` }}
      onPointerDown={onCanvasPointerDown}
      onPointerMove={onCanvasPointerMove}
      onPointerUp={endInteraction}
      onPointerCancel={endInteraction}
    />
  );
}

/* ── Preview view: toolbar + (running app | placeholder) ─────────────────── */

function PreviewView() {
  const running = useStore(workbenchStore.previewRunning);
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className={styles.PreviewView}>
      <div className={styles.PreviewToolbar}>
        <div className={styles.AddressBar}>
          <span className={classNames('i-ph:globe', styles.AddressIcon)} />
          <span>{running ? 'localhost:5173' : 'localhost:5173 — not running'}</span>
        </div>
        <button
          type="button"
          className={styles.PreviewRefreshButton}
          onClick={() => setRefreshKey((k) => k + 1)}
          title={running ? 'Refresh preview' : 'Preview not running'}
          aria-label="Refresh preview"
          disabled={!running}
        >
          <span className="i-ph:arrow-clockwise text-sm" />
        </button>
      </div>
      {running ? (
        <MockAppPreview key={refreshKey} />
      ) : (
        <div className={styles.PreviewBody}>
          <span className={classNames('i-ph:browser', styles.PreviewIcon)} />
          <div className={styles.PreviewTitle}>Preview</div>
          <div className={styles.PreviewText}>
            The live preview will appear here once the dev server is running. Click the
            <span className={styles.PreviewTextAccent}> Run </span>
            button in the header to start the app.
          </div>
        </div>
      )}
    </div>
  );
}

/*
 * MockAppPreview — a realistic-looking running app shown in the Preview view
 * after the user clicks Run. It mirrors the sample `src/App.tsx` from the
 * workbench's static file set (an emerald→teal gradient page with a heading,
 * subtitle, and a working counter button), so what the user sees in the
 * preview matches what they'd see in the "code" they're told is running.
 *
 * This is a pure visual prototype — there's no real WebContainer executing
 * the React app. The counter uses local React state so the button is
 * interactive, reinforcing the illusion that a live app is rendered.
 */
function MockAppPreview() {
  const [count, setCount] = useState(0);

  return (
    <div className={styles.MockAppFrame}>
      <div className={styles.MockAppRoot}>
        <h1 className={styles.MockAppTitle}>AlphaCode App</h1>
        <p className={styles.MockAppSubtitle}>Built with React + Vite + Tailwind</p>
        <button type="button" className={styles.MockAppButton} onClick={() => setCount((c) => c + 1)}>
          Count: {count}
        </button>
      </div>
    </div>
  );
}

/* ── Action steps bar (bottom horizontal scroll) ────────────────────────── */

/*
 * A long horizontal strip pinned to the bottom of the workbench, below the
 * files + code area. It contains a row of "build step" boxes (setup, install,
 * file writes, compile, deploy, …) that overflow horizontally and can be
 * scrolled to the right with the chevron buttons on either edge.
 *
 * The data is a static sample list — the stubbed AI backend never streams real
 * actions, so this is purely visual. The statuses (done / running / queued /
 * failed) are pre-set to make the row look like a real build in progress.
 */
export type ActionStepStatus = 'done' | 'running' | 'queued' | 'failed';

export interface ActionStep {
  id: string;
  title: string;
  status: ActionStepStatus;
  icon: string;
  detail?: string;
}

const SAMPLE_ACTION_STEPS: ActionStep[] = [
  { id: 's1', title: 'Setup project', status: 'done', icon: 'i-ph:package', detail: 'vite + react' },
  { id: 's2', title: 'npm install', status: 'done', icon: 'i-ph:download-simple', detail: '248 packages' },
  { id: 's3', title: 'Create package.json', status: 'done', icon: 'i-ph:brackets-curly' },
  { id: 's4', title: 'Create index.html', status: 'done', icon: 'i-ph:file-html' },
  { id: 's5', title: 'Create src/main.tsx', status: 'done', icon: 'i-ph:file-ts' },
  { id: 's6', title: 'Create src/App.tsx', status: 'done', icon: 'i-ph:file-ts' },
  { id: 's7', title: 'Create src/index.css', status: 'done', icon: 'i-ph:file-css' },
  { id: 's8', title: 'Install tailwindcss', status: 'running', icon: 'i-ph:spinner-gap', detail: 'installing…' },
  { id: 's9', title: 'Configure tailwind', status: 'queued', icon: 'i-ph:gear' },
  { id: 's10', title: 'Start dev server', status: 'queued', icon: 'i-ph:play' },
  { id: 's11', title: 'Compile TypeScript', status: 'queued', icon: 'i-ph:check-square' },
  { id: 's12', title: 'Build production', status: 'queued', icon: 'i-ph:hammer' },
  { id: 's13', title: 'Optimize bundle', status: 'queued', icon: 'i-ph:lightning' },
  { id: 's14', title: 'Deploy preview', status: 'queued', icon: 'i-ph:rocket' },
];

function ActionStepsBar() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;

    if (!el) {
      return;
    }

    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;

    if (!el) {
      return;
    }

    el.addEventListener('scroll', updateScrollState, { passive: true });

    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);

    return () => {
      el.removeEventListener('scroll', updateScrollState);
      ro.disconnect();
    };
  }, [updateScrollState]);

  const scrollBy = (dir: 'left' | 'right') => {
    const el = scrollRef.current;

    if (!el) {
      return;
    }

    el.scrollBy({ left: dir === 'right' ? 260 : -260, behavior: 'smooth' });
  };

  return (
    <div className={styles.ActionStepsBar}>
      <div className={styles.ActionStepsHeader}>
        <span className={styles.ActionStepsTitle}>
          <span className="i-ph:list-checks" />
          Build Steps
        </span>
        <span className={styles.ActionStepsCount}>{SAMPLE_ACTION_STEPS.length} steps</span>
      </div>
      <div className={styles.ActionStepsScrollWrap}>
        <button
          type="button"
          className={classNames(styles.ScrollBtn, styles.ScrollLeft)}
          onClick={() => scrollBy('left')}
          disabled={!canLeft}
          aria-label="Scroll steps left"
          title="Scroll left"
        >
          <span className="i-ph:caret-left text-base" />
        </button>
        <div
          ref={scrollRef}
          className={classNames(styles.ActionStepsScroll, 'modern-scrollbar')}
        >
          {SAMPLE_ACTION_STEPS.map((step) => (
            <ActionStepCard key={step.id} step={step} />
          ))}
        </div>
        <button
          type="button"
          className={classNames(styles.ScrollBtn, styles.ScrollRight)}
          onClick={() => scrollBy('right')}
          disabled={!canRight}
          aria-label="Scroll steps right"
          title="Scroll right"
        >
          <span className="i-ph:caret-right text-base" />
        </button>
      </div>
    </div>
  );
}

const STATUS_LABELS: Record<ActionStepStatus, string> = {
  done: 'Done',
  running: 'Running',
  queued: 'Queued',
  failed: 'Failed',
};

function ActionStepCard({ step }: { step: ActionStep }) {
  const statusClass = (styles as any)[`status_${step.status}`];

  return (
    <div className={classNames(styles.ActionStepCard, statusClass)}>
      <div className={styles.ActionStepIcon}>
        <span className={step.icon} />
      </div>
      <div className={styles.ActionStepBody}>
        <div className={styles.ActionStepTitle}>{step.title}</div>
        {step.detail && <div className={styles.ActionStepDetail}>{step.detail}</div>}
      </div>
      <div className={styles.ActionStepStatus}>
        <span className={classNames(styles.ActionStepStatusIcon)}>
          {step.status === 'done' && <span className="i-ph:check" />}
          {step.status === 'running' && (
            <span className={classNames('i-ph:spinner-gap', styles.spin)} />
          )}
          {step.status === 'queued' && <span className="i-ph:clock" />}
          {step.status === 'failed' && <span className="i-ph:x" />}
        </span>
        {STATUS_LABELS[step.status]}
      </div>
    </div>
  );
}
