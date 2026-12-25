import type { AIDifficulty, EngineInfo, EngineScore, PieceColor } from '../types/chess';
import { normalizeScoreToWhite } from '../utils/analysis';

interface UciOptionBounds {
  name: string;
  type: string;
  min?: number;
  max?: number;
  defaultVal?: string;
}

export interface SearchResult {
  bestMove: string;
  ponder?: string;
  score: EngineScore; // Normalized to White perspective
  depth: number;
  pv: string[];
  candidates: Array<{ move: string; score: EngineScore; pv: string[]; multiPv: number }>;
  engineName: string;
}

export class StockfishWorkerEngine {
  private worker: Worker | null = null;
  private ready = false;
  private readyPromise: Promise<void> | null = null;
  private options = new Map<string, UciOptionBounds>();
  private engineName = 'Stockfish 19';
  private engineFlavor: 'wasm' | 'asm' = 'wasm';
  private listeners = new Set<(line: string) => void>();
  private activeSearchCancel: (() => void) | null = null;

  public getEngineName(): string {
    return `${this.engineName} (${this.engineFlavor === 'wasm' ? 'WASM' : 'ASM.js'})`;
  }

  public isReady(): boolean {
    return this.ready;
  }

  public async init(): Promise<void> {
    if (this.ready) return;
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = (async () => {
      const base = import.meta.env.BASE_URL || '/';
      const supportsWasm = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
      const url = supportsWasm
        ? `${base}engine/stockfish-19-lite-single.js`
        : `${base}engine/stockfish-19-asm.js`;
      this.engineFlavor = supportsWasm ? 'wasm' : 'asm';

      await this.spawnWorker(url).catch(async () => {
        // Fallback to asm.js if WASM fails in constrained browser
        this.engineFlavor = 'asm';
        await this.spawnWorker(`${base}engine/stockfish-19-asm.js`);
      });

      this.ready = true;
    })();

    return this.readyPromise;
  }

  private spawnWorker(scriptUrl: string): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.worker?.terminate();
        const worker = new Worker(scriptUrl);
        this.worker = worker;

        const timeout = setTimeout(() => {
          reject(new Error('Không thể khởi tạo Stockfish engine (quá thời gian chờ).'));
        }, 18000);

        let uciOk = false;

        worker.onerror = (err) => {
          clearTimeout(timeout);
          reject(new Error(err.message || 'Lỗi tải Web Worker cờ vua.'));
        };

        worker.onmessage = (event: MessageEvent<string>) => {
          const line = typeof event.data === 'string' ? event.data.trim() : '';
          if (!line) return;

          if (!uciOk) {
            if (line.startsWith('id name ')) {
              this.engineName = line.slice(8).trim();
            } else if (line.startsWith('option name ')) {
              this.parseOptionLine(line);
            } else if (line === 'uciok') {
              uciOk = true;
              this.applyDeviceSafeHash();
              worker.postMessage('isready');
            }
          } else if (line === 'readyok') {
            clearTimeout(timeout);
            resolve();
          }

          for (const listener of this.listeners) {
            listener(line);
          }
        };

        worker.postMessage('uci');
      } catch (err) {
        reject(err);
      }
    });
  }

  private parseOptionLine(line: string): void {
    const nameMatch = line.match(/^option name (.+?) type (\w+)/);
    if (!nameMatch) return;
    const name = nameMatch[1];
    const type = nameMatch[2];
    const minMatch = line.match(/min (-?\d+)/);
    const maxMatch = line.match(/max (-?\d+)/);
    const defMatch = line.match(/default (\S+)/);
    this.options.set(name.toLowerCase(), {
      name,
      type,
      min: minMatch ? Number(minMatch[1]) : undefined,
      max: maxMatch ? Number(maxMatch[1]) : undefined,
      defaultVal: defMatch ? defMatch[1] : undefined,
    });
  }

  private applyDeviceSafeHash(): void {
    const hashOpt = this.options.get('hash');
    if (hashOpt && this.worker) {
      const memGb = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
      const desired = memGb >= 8 ? 64 : memGb >= 4 ? 32 : 16;
      const clamped = Math.max(hashOpt.min ?? 1, Math.min(hashOpt.max ?? 128, desired));
      this.worker.postMessage(`setoption name Hash value ${clamped}`);
    }
    if (this.options.has('use nnue') && this.worker) {
      this.worker.postMessage('setoption name Use NNUE value true');
    }
  }

  private setOption(name: string, value: string | number | boolean): void {
    if (!this.worker) return;
    const opt = this.options.get(name.toLowerCase());
    if (!opt) return;
    let finalVal = value;
    if (typeof value === 'number') {
      if (opt.min !== undefined) finalVal = Math.max(opt.min, finalVal as number);
      if (opt.max !== undefined) finalVal = Math.min(opt.max, finalVal as number);
    }
    this.worker.postMessage(`setoption name ${opt.name} value ${finalVal}`);
  }

  public stop(): void {
    if (this.activeSearchCancel) {
      this.activeSearchCancel();
      this.activeSearchCancel = null;
    }
    this.worker?.postMessage('stop');
  }

  public newGame(): void {
    this.stop();
    this.worker?.postMessage('ucinewgame');
  }

  public terminate(): void {
    this.stop();
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.readyPromise = null;
  }

  public async searchPosition(params: {
    fen: string;
    sideToMove: PieceColor;
    depth?: number;
    moveTimeMs?: number;
    multiPv?: number;
    skillLevel?: number;
    limitStrength?: boolean;
    uciElo?: number;
    onInfo?: (info: EngineInfo) => void;
  }): Promise<SearchResult> {
    await this.init();
    if (!this.worker) throw new Error('Bộ máy cờ vua chưa sẵn sàng.');

    this.stop();

    const multiPv = Math.max(1, Math.min(5, params.multiPv ?? 1));
    this.setOption('MultiPV', multiPv);
    if (params.limitStrength === true && params.uciElo !== undefined) {
      this.setOption('UCI_LimitStrength', true);
      this.setOption('UCI_Elo', params.uciElo);
    } else {
      this.setOption('UCI_LimitStrength', false);
    }
    if (params.skillLevel !== undefined) {
      this.setOption('Skill Level', params.skillLevel);
    }

    return new Promise((resolve, reject) => {
      const candidatesMap = new Map<number, { move: string; score: EngineScore; pv: string[]; depth: number }>();
      let bestScore: EngineScore = { type: 'cp', value: 0 };
      let lastDepth = 0;
      let finished = false;

      const cleanup = () => {
        this.listeners.delete(onLine);
        if (this.activeSearchCancel === cancel) this.activeSearchCancel = null;
      };

      const cancel = () => {
        if (finished) return;
        finished = true;
        cleanup();
        this.worker?.postMessage('stop');
        reject(new Error('SEARCH_CANCELLED'));
      };
      this.activeSearchCancel = cancel;

      const onLine = (line: string) => {
        if (line.startsWith('info ')) {
          const depthMatch = line.match(/\bdepth (\d+)/);
          const mpvMatch = line.match(/\bmultipv (\d+)/);
          const cpMatch = line.match(/\bscore cp (-?\d+)/);
          const mateMatch = line.match(/\bscore mate (-?\d+)/);
          const pvMatch = line.match(/\bpv (.+)$/);
          const nodesMatch = line.match(/\bnodes (\d+)/);
          const npsMatch = line.match(/\bnps (\d+)/);

          if (!cpMatch && !mateMatch) return;
          const depth = depthMatch ? Number(depthMatch[1]) : lastDepth;
          const mpv = mpvMatch ? Number(mpvMatch[1]) : 1;
          const rawScore: EngineScore = mateMatch
            ? { type: 'mate', value: Number(mateMatch[1]) }
            : { type: 'cp', value: Number(cpMatch![1]) };
          const normScore = normalizeScoreToWhite(rawScore, params.sideToMove);
          const pv = pvMatch ? pvMatch[1].trim().split(/\s+/) : [];

          if (pv.length > 0) {
            candidatesMap.set(mpv, { move: pv[0], score: normScore, pv, depth });
          }

          if (mpv === 1) {
            lastDepth = Math.max(lastDepth, depth);
            bestScore = normScore;
            params.onInfo?.({
              depth,
              nodes: nodesMatch ? Number(nodesMatch[1]) : undefined,
              nps: npsMatch ? Number(npsMatch[1]) : undefined,
              score: normScore,
              pv,
              multiPv: mpv,
              bestMove: pv[0],
            });
          }
        } else if (line.startsWith('bestmove ')) {
          if (finished) return;
          finished = true;
          cleanup();
          const parts = line.split(/\s+/);
          const bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : '';
          const ponder = parts[3];
          const candidates = Array.from(candidatesMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([multiPvIdx, c]) => ({
              move: c.move,
              score: c.score,
              pv: c.pv,
              multiPv: multiPvIdx,
            }));

          resolve({
            bestMove,
            ponder,
            score: candidates[0]?.score ?? bestScore,
            depth: lastDepth,
            pv: candidates[0]?.pv ?? (bestMove ? [bestMove] : []),
            candidates,
            engineName: this.getEngineName(),
          });
        }
      };

      this.listeners.add(onLine);
      this.worker!.postMessage(`position fen ${params.fen}`);

      const goParts: string[] = ['go'];
      if (params.depth && params.depth > 0) goParts.push('depth', String(params.depth));
      if (params.moveTimeMs && params.moveTimeMs > 0) goParts.push('movetime', String(params.moveTimeMs));
      if (goParts.length === 1) goParts.push('movetime', '800');
      this.worker!.postMessage(goParts.join(' '));
    });
  }

  /**
   * Plays a move at the chosen ChessHard difficulty level (1..16).
   * Levels below Stockfish's minimum UCI_Elo use real MultiPV engine candidates with calibrated error rate.
   * Level 16 (CHESSHARD EXTREME 4000+) removes artificial limits and allocates maximum safe search time.
   */
  public async pickAiMove(params: {
    fen: string;
    sideToMove: PieceColor;
    difficulty: AIDifficulty;
    onInfo?: (info: EngineInfo) => void;
  }): Promise<SearchResult> {
    const { difficulty } = params;
    const res = await this.searchPosition({
      fen: params.fen,
      sideToMove: params.sideToMove,
      depth: difficulty.isExtreme ? 22 : difficulty.depth,
      moveTimeMs: difficulty.moveTimeMs,
      multiPv: difficulty.multiPv,
      skillLevel: difficulty.skillLevel,
      limitStrength: difficulty.uciLimitStrength,
      uciElo: difficulty.uciElo,
      onInfo: params.onInfo,
    });

    // Calibrated human-like weakening strictly from evaluated Stockfish candidates for beginner levels
    if (difficulty.errorRate > 0 && res.candidates.length > 1 && Math.random() < difficulty.errorRate) {
      const topScoreWhite = res.candidates[0].score;
      const toMoverCp = (s: EngineScore) => {
        const raw = s.type === 'mate' ? (s.value > 0 ? 1000 : -1000) : s.value;
        return params.sideToMove === 'w' ? raw : -raw;
      };
      const bestMoverCp = toMoverCp(topScoreWhite);
      const plausible = res.candidates.slice(1).filter((c) => bestMoverCp - toMoverCp(c.score) <= difficulty.maxBlunderCp);
      if (plausible.length > 0) {
        const chosen = plausible[Math.floor(Math.random() * plausible.length)];
        return {
          ...res,
          bestMove: chosen.move,
          score: chosen.score,
          pv: chosen.pv,
        };
      }
    }

    return res;
  }
}

export const sharedStockfish = new StockfishWorkerEngine();
