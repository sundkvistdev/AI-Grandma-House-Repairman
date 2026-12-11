import { DeveloperContentStore } from "./DeveloperContentStore";
import { JsonAssetDiscovery } from "./JsonAssetDiscovery";
import { RoutineSystemTypes } from "./RoutineSystemTypes";

let routineSeq = 0;

function evaluateComparison(
	actual: RoutineSystemTypes.RoutineSignalValue | undefined,
	operator: RoutineSystemTypes.RoutineCompareOperator,
	operand: RoutineSystemTypes.RoutineSignalValue,
): boolean {
	const lhs = actual ?? 0;
	switch (operator) {
		case "==":
			return lhs === operand;
		case "!=":
			return lhs !== operand;
		case ">":
			return Number(lhs) > Number(operand);
		case ">=":
			return Number(lhs) >= Number(operand);
		case "<":
			return Number(lhs) < Number(operand);
		case "<=":
			return Number(lhs) <= Number(operand);
		default:
			return false;
	}
}

export class RoutineSystem {
	private readonly signals = new Map<string, RoutineSystemTypes.RoutineSignalValue>();
	private readonly loadedRoutines = new Map<string, RoutineSystemTypes.SubroutineDefinition>();
	private handlers: RoutineSystemTypes.RoutineExecutionHandlers;

	constructor(handlers: RoutineSystemTypes.RoutineExecutionHandlers = {}) {
		this.handlers = handlers;
		this.reloadRoutines();
	}

	public setHandlers(handlers: RoutineSystemTypes.RoutineExecutionHandlers): void {
		this.handlers = handlers;
	}

	public reloadRoutines(): void {
		this.loadedRoutines.clear();
		const list = JsonAssetDiscovery.readJson<RoutineSystemTypes.SubroutineListFile>(
			"subroutines/subroutinelist.json",
		);
		for (const file of list?.subroutines ?? []) {
			const clean = file.replace(/^\/+/, "");
			const def = JsonAssetDiscovery.readJson<RoutineSystemTypes.SubroutineDefinition>(
				`subroutines/${clean}`,
			);
			if (def && def.id) {
				this.loadedRoutines.set(def.id, structuredClone(def));
			}
		}

		const customBundle = DeveloperContentStore.loadBundle();
		for (const custom of Object.values(customBundle.routines ?? {})) {
			if (custom && custom.id) {
				this.loadedRoutines.set(custom.id, structuredClone(custom));
			}
		}
	}

	public listRoutines(): RoutineSystemTypes.SubroutineDefinition[] {
		return Array.from(this.loadedRoutines.values()).map((r) => structuredClone(r));
	}

	public getRoutine(id: string): RoutineSystemTypes.SubroutineDefinition | null {
		const found = this.loadedRoutines.get(id);
		return found ? structuredClone(found) : null;
	}

	public registerInlineRoutine(def: RoutineSystemTypes.SubroutineDefinition): void {
		this.loadedRoutines.set(def.id, structuredClone(def));
	}

	public setSignal(signal: string, value: RoutineSystemTypes.RoutineSignalValue): void {
		this.signals.set(signal, value);
		this.handlers.onSignalChange?.(signal, value);
	}

	public getSignal(signal: string): RoutineSystemTypes.RoutineSignalValue | undefined {
		return this.signals.get(signal);
	}

	public getAllSignals(): Record<string, RoutineSystemTypes.RoutineSignalValue> {
		const out: Record<string, RoutineSystemTypes.RoutineSignalValue> = {};
		for (const [k, v] of this.signals) {
			out[k] = v;
		}
		return out;
	}

	public executeRoutine(
		routineId: string,
		overrideSignals?: Record<string, RoutineSystemTypes.RoutineSignalValue>,
		depth = 0,
	): { ok: boolean; stepsExecuted: number; error?: string } {
		if (depth > 16) {
			return { ok: false, stepsExecuted: 0, error: "Subroutine recursion limit exceeded (16)." };
		}
		const def = this.loadedRoutines.get(routineId);
		if (!def) {
			return { ok: false, stepsExecuted: 0, error: `Routine "${routineId}" not found.` };
		}
		if (overrideSignals) {
			for (const [k, v] of Object.entries(overrideSignals)) {
				this.signals.set(k, v);
			}
		}
		const count = this.executeSteps(def.steps, depth);
		return { ok: true, stepsExecuted: count };
	}

	public executeSteps(steps: RoutineSystemTypes.RoutineStep[], depth = 0): number {
		if (depth > 16) return 0;
		let executed = 0;

		for (const step of steps) {
			executed++;
			if (step.type === "set_signal") {
				this.setSignal(step.signal, step.value);
			} else if (step.type === "rotate_object") {
				const rotDeg: [number, number, number] = [
					Number(step.rotDeg?.[0] ?? 0),
					Number(step.rotDeg?.[1] ?? 0),
					Number(step.rotDeg?.[2] ?? 0),
				];
				this.handlers.rotateObject?.(step.targetId, rotDeg, step.mode ?? "set");
			} else if (step.type === "call_subroutine") {
				const res = this.executeRoutine(step.routineId, undefined, depth + 1);
				executed += res.stepsExecuted;
			} else if (step.type === "if") {
				const currentVal = this.signals.get(step.signal);
				const branchTrue = evaluateComparison(currentVal, step.operator, step.operand);
				if (branchTrue) {
					if (step.thenSteps && step.thenSteps.length > 0) {
						executed += this.executeSteps(step.thenSteps, depth + 1);
					}
					if (step.thenRoutine) {
						executed += this.executeRoutine(step.thenRoutine, undefined, depth + 1).stepsExecuted;
					}
				} else {
					if (step.elseSteps && step.elseSteps.length > 0) {
						executed += this.executeSteps(step.elseSteps, depth + 1);
					}
					if (step.elseRoutine) {
						executed += this.executeRoutine(step.elseRoutine, undefined, depth + 1).stepsExecuted;
					}
				}
			} else if (step.type === "context_message") {
				this.handlers.onContextMessage?.({
					id: `ctx_msg_${++routineSeq}`,
					title: step.title ?? "Information",
					message: step.message,
					buttonLabel: step.buttonLabel ?? "Continue",
				});
			} else if (step.type === "hint") {
				const timeoutSec = typeof step.timeoutSec === "number" && step.timeoutSec > 0 ? step.timeoutSec : 4.0;
				const now = Date.now();
				this.handlers.onHint?.({
					id: `hint_${++routineSeq}`,
					message: step.message,
					timeoutSec,
					expiresAtMs: now + timeoutSec * 1000,
				});
			}
		}
		return executed;
	}
}
