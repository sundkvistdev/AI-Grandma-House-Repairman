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
		case "contains":
			return String(lhs).toLowerCase().includes(String(operand).toLowerCase());
		default:
			return false;
	}
}

function formatMessageTemplate(
	raw: string,
	localSignals: Map<string, RoutineSystemTypes.RoutineSignalValue> | undefined,
	globalSignals: Map<string, RoutineSystemTypes.RoutineSignalValue>,
	context?: RoutineSystemTypes.RoutineExecutionContext,
): string {
	return raw.replace(/\{\{([@a-zA-Z0-9_.-]+)\}\}/g, (_match, key: string) => {
		if (key === "@part" || key === "@self") {
			return context?.partInstanceId ?? context?.fixtureId ?? "global";
		}
		if (key === "@fixture") {
			return context?.fixtureId ?? context?.partInstanceId ?? "";
		}
		if (key === "@asset") {
			return context?.partAssetId ?? "";
		}
		if (key === "@subpart") {
			return context?.subpartId ?? context?.subpartPath ?? "";
		}
		if (key === "@room") {
			return context?.room ?? "";
		}
		let v: RoutineSystemTypes.RoutineSignalValue | undefined;
		if (key.startsWith("local.")) {
			v = localSignals?.get(key.slice(6));
		} else if (key.startsWith("global.")) {
			v = globalSignals.get(key.slice(7));
		} else if (localSignals && localSignals.has(key)) {
			v = localSignals.get(key);
		} else {
			v = globalSignals.get(key);
		}
		if (v === undefined) return "--";
		if (typeof v === "boolean") return v ? "ON" : "OFF";
		return String(v);
	});
}

export class RoutineSystem {
	private readonly signals = new Map<string, RoutineSystemTypes.RoutineSignalValue>();
	private readonly scopedSignals = new Map<string, Map<string, RoutineSystemTypes.RoutineSignalValue>>();
	private readonly loadedRoutines = new Map<string, RoutineSystemTypes.SubroutineDefinition>();
	private readonly pendingWaitTimers = new Set<ReturnType<typeof setTimeout>>();
	private handlers: RoutineSystemTypes.RoutineExecutionHandlers;

	constructor(handlers: RoutineSystemTypes.RoutineExecutionHandlers = {}) {
		this.handlers = handlers;
		this.reloadRoutines();
	}

	public static resolveScopeKey(
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): string | undefined {
		if (!context) return undefined;
		if (context.scopeId) return context.scopeId;
		if (context.partInstanceId) return `part:${context.partInstanceId}`;
		if (context.fixtureId) return `fixture:${context.fixtureId}`;
		if (context.subpartId) return `sub:${context.subpartId}`;
		return undefined;
	}

	public static resolveTargetToken(
		rawTargetId: string,
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): { targetId: string; subpartId?: string; isSelfPart: boolean } {
		const trimmed = (rawTargetId ?? "").trim();
		if (trimmed === "@self" || trimmed === "@part") {
			const owner = context?.partInstanceId ?? context?.fixtureId ?? context?.subpartId ?? trimmed;
			return { targetId: owner, isSelfPart: true };
		}
		if (trimmed === "@fixture") {
			const fx = context?.fixtureId ?? context?.partInstanceId ?? trimmed;
			return { targetId: fx, isSelfPart: true };
		}
		if (trimmed === "@subpart") {
			const sub = context?.subpartId ?? context?.partInstanceId ?? trimmed;
			return { targetId: sub, subpartId: context?.subpartId, isSelfPart: false };
		}
		if (trimmed.startsWith("@subpart:")) {
			const childId = trimmed.slice(9).trim();
			return {
				targetId: childId || context?.subpartId || context?.partInstanceId || trimmed,
				subpartId: childId || context?.subpartId,
				isSelfPart: false,
			};
		}
		return { targetId: trimmed, isSelfPart: false };
	}

	public setHandlers(handlers: RoutineSystemTypes.RoutineExecutionHandlers): void {
		this.handlers = handlers;
	}

	public disposePendingWaits(): void {
		for (const t of this.pendingWaitTimers) {
			clearTimeout(t);
		}
		this.pendingWaitTimers.clear();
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
		this.handlers.onSignalChange?.(signal, value, undefined, undefined);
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

	private getOrCreateScopeMap(scopeId: string): Map<string, RoutineSystemTypes.RoutineSignalValue> {
		let map = this.scopedSignals.get(scopeId);
		if (!map) {
			map = new Map<string, RoutineSystemTypes.RoutineSignalValue>();
			this.scopedSignals.set(scopeId, map);
		}
		return map;
	}

	public setScopedSignal(
		scopeId: string,
		signal: string,
		value: RoutineSystemTypes.RoutineSignalValue,
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): void {
		this.getOrCreateScopeMap(scopeId).set(signal, value);
		this.handlers.onSignalChange?.(signal, value, scopeId, context);
	}

	public getScopedSignal(
		scopeId: string,
		signal: string,
	): RoutineSystemTypes.RoutineSignalValue | undefined {
		return this.scopedSignals.get(scopeId)?.get(signal);
	}

	public getAllScopedSignals(
		scopeId: string,
	): Record<string, RoutineSystemTypes.RoutineSignalValue> {
		const out: Record<string, RoutineSystemTypes.RoutineSignalValue> = {};
		const map = this.scopedSignals.get(scopeId);
		if (!map) return out;
		for (const [k, v] of map) {
			out[k] = v;
		}
		return out;
	}

	public listActiveScopes(): string[] {
		return Array.from(this.scopedSignals.keys());
	}

	private resolveSignalAddress(
		rawSignal: string,
		stepScope: RoutineSystemTypes.RoutineSignalScope | undefined,
		defaultContextMode: RoutineSystemTypes.RoutineContextMode,
		scopeId: string | undefined,
	): { key: string; targetScopeId: string | undefined } {
		if (rawSignal.startsWith("local:")) {
			return { key: rawSignal.slice(6), targetScopeId: scopeId ?? "local:__default__" };
		}
		if (rawSignal.startsWith("self.")) {
			return { key: rawSignal.slice(5), targetScopeId: scopeId ?? "local:__default__" };
		}
		if (rawSignal.startsWith("global:")) {
			return { key: rawSignal.slice(7), targetScopeId: undefined };
		}
		if (stepScope === "local") {
			return { key: rawSignal, targetScopeId: scopeId ?? "local:__default__" };
		}
		if (stepScope === "global") {
			return { key: rawSignal, targetScopeId: undefined };
		}
		// "auto" inherits the routine's contextMode when a context scope exists
		if (defaultContextMode === "part_local" && scopeId) {
			return { key: rawSignal, targetScopeId: scopeId };
		}
		return { key: rawSignal, targetScopeId: undefined };
	}

	private readScopedOrGlobalSignal(
		rawSignal: string,
		stepScope: RoutineSystemTypes.RoutineSignalScope | undefined,
		defaultContextMode: RoutineSystemTypes.RoutineContextMode,
		scopeId: string | undefined,
	): RoutineSystemTypes.RoutineSignalValue | undefined {
		const { key, targetScopeId } = this.resolveSignalAddress(
			rawSignal,
			stepScope,
			defaultContextMode,
			scopeId,
		);
		if (targetScopeId) {
			return this.scopedSignals.get(targetScopeId)?.get(key);
		}
		return this.signals.get(key);
	}

	private writeScopedOrGlobalSignal(
		rawSignal: string,
		value: RoutineSystemTypes.RoutineSignalValue,
		stepScope: RoutineSystemTypes.RoutineSignalScope | undefined,
		defaultContextMode: RoutineSystemTypes.RoutineContextMode,
		scopeId: string | undefined,
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): void {
		const { key, targetScopeId } = this.resolveSignalAddress(
			rawSignal,
			stepScope,
			defaultContextMode,
			scopeId,
		);
		if (targetScopeId) {
			this.setScopedSignal(targetScopeId, key, value, context);
		} else {
			this.setSignal(key, value);
		}
	}

	public executeRoutine(
		routineId: string,
		overrideSignals?: Record<string, RoutineSystemTypes.RoutineSignalValue>,
		depth = 0,
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): { ok: boolean; stepsExecuted: number; error?: string } {
		if (depth > 16) {
			return { ok: false, stepsExecuted: 0, error: "Subroutine recursion limit exceeded (16)." };
		}
		const def = this.loadedRoutines.get(routineId);
		if (!def) {
			return { ok: false, stepsExecuted: 0, error: `Routine "${routineId}" not found.` };
		}
		const contextMode: RoutineSystemTypes.RoutineContextMode = def.contextMode ?? "global";
		const scopeId = RoutineSystem.resolveScopeKey(context);

		if (def.defaultSignals) {
			if (contextMode === "part_local" && scopeId) {
				const scopeMap = this.getOrCreateScopeMap(scopeId);
				for (const [k, v] of Object.entries(def.defaultSignals)) {
					if (!scopeMap.has(k)) {
						scopeMap.set(k, v);
					}
				}
			} else {
				for (const [k, v] of Object.entries(def.defaultSignals)) {
					if (!this.signals.has(k)) {
						this.signals.set(k, v);
					}
				}
			}
		}

		if (overrideSignals) {
			if (contextMode === "part_local" && scopeId) {
				const scopeMap = this.getOrCreateScopeMap(scopeId);
				for (const [k, v] of Object.entries(overrideSignals)) {
					scopeMap.set(k, v);
				}
			} else {
				for (const [k, v] of Object.entries(overrideSignals)) {
					this.signals.set(k, v);
				}
			}
		}

		const count = this.executeSteps(def.steps, depth, context, contextMode);
		return { ok: true, stepsExecuted: count };
	}

	public executeSteps(
		steps: RoutineSystemTypes.RoutineStep[],
		depth = 0,
		context?: RoutineSystemTypes.RoutineExecutionContext,
		defaultContextMode: RoutineSystemTypes.RoutineContextMode = "global",
	): number {
		if (depth > 16) return 0;
		let executed = 0;
		const scopeId = RoutineSystem.resolveScopeKey(context);

		for (const step of steps) {
			executed++;
			switch (step.type) {
				case "set_signal": {
					this.writeScopedOrGlobalSignal(
						step.signal,
						step.value,
						step.scope,
						defaultContextMode,
						scopeId,
						context,
					);
					break;
				}
				case "toggle_signal": {
					const cur = Boolean(
						this.readScopedOrGlobalSignal(step.signal, step.scope, defaultContextMode, scopeId),
					);
					this.writeScopedOrGlobalSignal(
						step.signal,
						!cur,
						step.scope,
						defaultContextMode,
						scopeId,
						context,
					);
					break;
				}
				case "math_op": {
					const cur = Number(
						this.readScopedOrGlobalSignal(step.signal, step.scope, defaultContextMode, scopeId) ??
							0,
					);
					const arg = Number(step.value ?? 0);
					let next = cur;
					if (step.op === "add") next = cur + arg;
					else if (step.op === "sub") next = cur - arg;
					else if (step.op === "mul") next = cur * arg;
					else if (step.op === "div") next = Math.abs(arg) > 1e-9 ? cur / arg : cur;
					else if (step.op === "mod") next = Math.abs(arg) > 1e-9 ? cur % arg : cur;
					else if (step.op === "round") next = Math.round(cur);
					else if (step.op === "abs") next = Math.abs(cur);
					else if (step.op === "clamp") {
						const lo = step.min ?? 0;
						const hi = step.max ?? 100;
						next = Math.max(lo, Math.min(hi, cur));
					}
					this.writeScopedOrGlobalSignal(
						step.signal,
						Number(next.toFixed(4)),
						step.scope,
						defaultContextMode,
						scopeId,
						context,
					);
					break;
				}
				case "random": {
					const lo = Number(step.min ?? 0);
					const hi = Number(step.max ?? 1);
					const raw = lo + Math.random() * (hi - lo);
					const val = step.integer ? Math.floor(raw + (raw < hi ? 0 : 0)) : Number(raw.toFixed(3));
					this.writeScopedOrGlobalSignal(
						step.signal,
						val,
						step.scope,
						defaultContextMode,
						scopeId,
						context,
					);
					break;
				}
				case "read_solver": {
					const resolved = step.targetId
						? RoutineSystem.resolveTargetToken(step.targetId, context)
						: undefined;
					const queried = this.handlers.querySolver
						? this.handlers.querySolver(step.query, resolved?.targetId, context)
						: 0;
					this.writeScopedOrGlobalSignal(
						step.storeSignal,
						queried,
						step.scope,
						defaultContextMode,
						scopeId,
						context,
					);
					break;
				}
				case "rotate_object": {
					const rotDeg: [number, number, number] = [
						Number(step.rotDeg?.[0] ?? 0),
						Number(step.rotDeg?.[1] ?? 0),
						Number(step.rotDeg?.[2] ?? 0),
					];
					const resolved = RoutineSystem.resolveTargetToken(step.targetId, context);
					const stepCtx =
						resolved.subpartId && context
							? { ...context, subpartId: resolved.subpartId }
							: context;
					this.handlers.rotateObject?.(resolved.targetId, rotDeg, step.mode ?? "set", stepCtx);
					break;
				}
				case "move_object": {
					const pos: [number, number, number] = [
						Number(step.pos?.[0] ?? 0),
						Number(step.pos?.[1] ?? 0),
						Number(step.pos?.[2] ?? 0),
					];
					const resolved = RoutineSystem.resolveTargetToken(step.targetId, context);
					const stepCtx =
						resolved.subpartId && context
							? { ...context, subpartId: resolved.subpartId }
							: context;
					this.handlers.moveObject?.(resolved.targetId, pos, step.mode ?? "set", stepCtx);
					break;
				}
				case "set_object_visible": {
					const resolved = RoutineSystem.resolveTargetToken(step.targetId, context);
					const stepCtx =
						resolved.subpartId && context
							? { ...context, subpartId: resolved.subpartId }
							: context;
					this.handlers.setObjectVisible?.(resolved.targetId, Boolean(step.visible), stepCtx);
					break;
				}
				case "toggle_fixture_switch": {
					const resolved = RoutineSystem.resolveTargetToken(step.fixtureId, context);
					this.handlers.toggleFixtureSwitch?.(
						resolved.targetId,
						step.rocker ?? "left",
						step.state,
						context,
					);
					break;
				}
				case "set_breaker": {
					this.handlers.setBreaker?.(Boolean(step.on));
					break;
				}
				case "set_subpart_signal": {
					const resolved = RoutineSystem.resolveTargetToken(step.targetId, context);
					this.writeScopedOrGlobalSignal(
						step.signal,
						step.value,
						step.scope,
						defaultContextMode,
						scopeId,
						context,
					);
					this.handlers.setSubpartSignal?.(
						resolved.targetId,
						this.resolveSignalAddress(step.signal, step.scope, defaultContextMode, scopeId).key,
						step.value,
						context,
					);
					break;
				}
				case "play_sound": {
					this.handlers.playSound?.(step.soundId);
					break;
				}
				case "spawn_fx": {
					const resolved = step.targetId
						? RoutineSystem.resolveTargetToken(step.targetId, context)
						: undefined;
					this.handlers.spawnFx?.(step.fxKind, resolved?.targetId, step.pos, context);
					break;
				}
				case "set_time_of_day": {
					this.handlers.setTimeOfDay?.(step.mode);
					break;
				}
				case "give_cash": {
					this.handlers.giveCash?.(Number(step.amount ?? 0), step.reason);
					break;
				}
				case "give_item": {
					this.handlers.giveItem?.(
						step.kind,
						step.itemId,
						Math.max(1, Math.round(step.quantity ?? 1)),
					);
					break;
				}
				case "open_ui": {
					this.handlers.openUi?.(step.screen);
					break;
				}
				case "start_grandma_inspection": {
					this.handlers.startGrandmaInspection?.();
					break;
				}
				case "teleport_player": {
					this.handlers.teleportPlayer?.([
						Number(step.pos?.[0] ?? 0),
						Number(step.pos?.[1] ?? 0),
						Number(step.pos?.[2] ?? 0),
					]);
					break;
				}
				case "repeat": {
					const reps = Math.max(0, Math.min(32, Math.round(step.count ?? 0)));
					for (let i = 0; i < reps; i++) {
						this.writeScopedOrGlobalSignal(
							"loop_index",
							i,
							"auto",
							defaultContextMode,
							scopeId,
							context,
						);
						if (step.steps && step.steps.length > 0) {
							executed += this.executeSteps(step.steps, depth + 1, context, defaultContextMode);
						}
						if (step.routineId) {
							executed += this.executeRoutine(step.routineId, undefined, depth + 1, context)
								.stepsExecuted;
						}
					}
					break;
				}
				case "wait": {
					const ms = Math.max(10, Math.min(30_000, Math.round((step.durationSec ?? 0.5) * 1000)));
					const timer = setTimeout(() => {
						this.pendingWaitTimers.delete(timer);
						if (step.thenSteps && step.thenSteps.length > 0) {
							this.executeSteps(step.thenSteps, depth + 1, context, defaultContextMode);
						}
						if (step.thenRoutine) {
							this.executeRoutine(step.thenRoutine, undefined, depth + 1, context);
						}
					}, ms);
					this.pendingWaitTimers.add(timer);
					break;
				}
				case "call_subroutine": {
					const res = this.executeRoutine(step.routineId, undefined, depth + 1, context);
					executed += res.stepsExecuted;
					break;
				}
				case "if": {
					const currentVal = this.readScopedOrGlobalSignal(
						step.signal,
						step.scope,
						defaultContextMode,
						scopeId,
					);
					const branchTrue = evaluateComparison(currentVal, step.operator, step.operand);
					if (branchTrue) {
						if (step.thenSteps && step.thenSteps.length > 0) {
							executed += this.executeSteps(step.thenSteps, depth + 1, context, defaultContextMode);
						}
						if (step.thenRoutine) {
							executed += this.executeRoutine(step.thenRoutine, undefined, depth + 1, context)
								.stepsExecuted;
						}
					} else {
						if (step.elseSteps && step.elseSteps.length > 0) {
							executed += this.executeSteps(step.elseSteps, depth + 1, context, defaultContextMode);
						}
						if (step.elseRoutine) {
							executed += this.executeRoutine(step.elseRoutine, undefined, depth + 1, context)
								.stepsExecuted;
						}
					}
					break;
				}
				case "context_message": {
					const localMap = scopeId ? this.scopedSignals.get(scopeId) : undefined;
					this.handlers.onContextMessage?.({
						id: `ctx_msg_${++routineSeq}`,
						title: formatMessageTemplate(step.title ?? "Information", localMap, this.signals, context),
						message: formatMessageTemplate(step.message, localMap, this.signals, context),
						buttonLabel: step.buttonLabel ?? "Continue",
					});
					break;
				}
				case "hint": {
					const localMap = scopeId ? this.scopedSignals.get(scopeId) : undefined;
					const timeoutSec =
						typeof step.timeoutSec === "number" && step.timeoutSec > 0 ? step.timeoutSec : 4.0;
					const now = Date.now();
					this.handlers.onHint?.({
						id: `hint_${++routineSeq}`,
						message: formatMessageTemplate(step.message, localMap, this.signals, context),
						timeoutSec,
						expiresAtMs: now + timeoutSec * 1000,
					});
					break;
				}
			}
		}
		return executed;
	}
}
