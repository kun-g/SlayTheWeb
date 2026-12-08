import {
  createNewRun,
  executeCommand,
  type CharacterId,
  type CommandResult,
  type ContentCatalog,
  type DomainEvent,
  type GameCommand,
  type RunState,
} from '@slaytheweb/domain';
import { projectViewModel, type GameViewModel } from './view-model.js';

export interface EngineSnapshot {
  step: number;
  commandLabel: string;
  state: RunState;
}

export type EngineListener = (state: RunState, events: DomainEvent[]) => void;

export class GameEngine {
  private state: RunState;
  private catalog: ContentCatalog;
  private actTitles?: Record<1 | 2 | 3 | 4, string>;
  private history: EngineSnapshot[] = [];
  private readonly listeners = new Set<EngineListener>();
  private readonly maxHistory: number;

  constructor(
    catalog: ContentCatalog,
    initialSeed = 'SLAY-2026',
    initialCharacter: CharacterId = 'ironclad',
    initialAscension = 0,
    maxHistory = 600
  ) {
    this.catalog = catalog;
    this.maxHistory = maxHistory;
    this.state = createNewRun(catalog, initialSeed, initialCharacter, initialAscension);
    this.recordSnapshot('INIT_RUN');
  }

  public getCatalog(): ContentCatalog {
    return this.catalog;
  }

  public setThemeCatalog(
    themedCatalog: ContentCatalog,
    actTitles?: Record<1 | 2 | 3 | 4, string>
  ): void {
    this.catalog = themedCatalog;
    this.actTitles = actTitles;
    for (const fn of this.listeners) {
      fn(this.state, []);
    }
  }

  public getState(): RunState {
    return this.state;
  }

  public getViewModel(selectedTargetEnemyUid?: string): GameViewModel {
    return projectViewModel(this.state, this.catalog, selectedTargetEnemyUid, this.actTitles);
  }

  public getHistory(): readonly EngineSnapshot[] {
    return this.history;
  }

  public getCurrentStep(): number {
    return this.history.length - 1;
  }

  public dispatch(command: GameCommand, customLabel?: string): CommandResult {
    const res = executeCommand(this.state, this.catalog, command);
    if (!res.ok) return res;

    this.state = res.state;
    if (command.type === 'START_NEW_RUN') {
      this.history = [];
    }
    this.recordSnapshot(customLabel ?? command.type);
    for (const fn of this.listeners) {
      fn(this.state, res.events);
    }
    return res;
  }

  public exportSnapshot(): RunState {
    return structuredClone(this.state);
  }

  public restoreSnapshot(snapshot: RunState, label = 'RESTORE_SNAPSHOT'): void {
    this.state = structuredClone(snapshot);
    this.recordSnapshot(label);
    for (const fn of this.listeners) {
      fn(this.state, []);
    }
  }

  public forkToStep(stepIndex: number): boolean {
    if (stepIndex < 0 || stepIndex >= this.history.length) return false;
    const snap = this.history[stepIndex]!;
    this.state = structuredClone(snap.state);
    this.history = this.history.slice(0, stepIndex + 1).map((item, idx) => ({
      ...item,
      step: idx,
    }));
    for (const fn of this.listeners) {
      fn(this.state, []);
    }
    return true;
  }

  public subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private recordSnapshot(commandLabel: string): void {
    this.history.push({
      step: this.history.length,
      commandLabel,
      state: structuredClone(this.state),
    });
    if (this.history.length > this.maxHistory) {
      this.history.shift();
      this.history.forEach((h, i) => {
        h.step = i;
      });
    }
  }
}
