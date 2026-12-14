import React, { useMemo, useState } from "react";
import { DeveloperContentStore } from "../../simulation/DeveloperContentStore";
import { RoutineSystem } from "../../simulation/RoutineSystem";
import { RoutineSystemTypes } from "../../simulation/RoutineSystemTypes";
import {
	ArrowDown,
	ArrowUp,
	Code2,
	Copy,
	Play,
	Plus,
	Save,
	Trash2,
	Workflow,
} from "lucide-react";

export interface SubroutineEditorPanelProps {
	onRoutineSaved?: (routineId: string) => void;
}

const STEP_CATEGORIES: Array<{
	label: string;
	steps: RoutineSystemTypes.RoutineStep["type"][];
}> = [
	{
		label: "Transform & Scene",
		steps: ["rotate_object", "move_object", "set_object_visible", "set_subpart_signal", "set_time_of_day"],
	},
	{
		label: "Signals & Math",
		steps: ["set_signal", "toggle_signal", "math_op", "random", "read_solver"],
	},
	{
		label: "Electrical & FX",
		steps: ["set_breaker", "toggle_fixture_switch", "play_sound", "spawn_fx"],
	},
	{
		label: "Flow & UI",
		steps: ["if", "repeat", "wait", "call_subroutine", "context_message", "hint"],
	},
	{
		label: "Gameplay",
		steps: ["give_cash", "give_item", "open_ui", "start_grandma_inspection", "teleport_player"],
	},
];

function parseSignalInput(raw: string): RoutineSystemTypes.RoutineSignalValue {
	const trimmed = raw.trim();
	if (trimmed === "true") return true;
	if (trimmed === "false") return false;
	if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
		return Number(trimmed);
	}
	return raw;
}

function createDefaultStep(kind: RoutineSystemTypes.RoutineStep["type"]): RoutineSystemTypes.RoutineStep {
	switch (kind) {
		case "rotate_object":
			return { type: "rotate_object", targetId: "frontDoor", rotDeg: [0, 90, 0], mode: "set" };
		case "move_object":
			return { type: "move_object", targetId: "prop_garden_bench", pos: [0, 0.2, 0], mode: "add" };
		case "set_object_visible":
			return { type: "set_object_visible", targetId: "prop_mailbox", visible: true };
		case "set_signal":
			return { type: "set_signal", signal: "door_open", value: true };
		case "toggle_signal":
			return { type: "toggle_signal", signal: "street_light_on" };
		case "math_op":
			return { type: "math_op", signal: "counter", op: "add", value: 1 };
		case "random":
			return { type: "random", signal: "roll", min: 1, max: 10, integer: true };
		case "read_solver":
			return { type: "read_solver", query: "total_watts", storeSignal: "live_watts" };
		case "repeat":
			return { type: "repeat", count: 3, routineId: "" };
		case "wait":
			return { type: "wait", durationSec: 1.5, thenRoutine: "" };
		case "toggle_fixture_switch":
			return { type: "toggle_fixture_switch", fixtureId: "sw_vestibule", rocker: "left" };
		case "set_breaker":
			return { type: "set_breaker", on: true };
		case "set_subpart_signal":
			return { type: "set_subpart_signal", targetId: "prop_street_light", signal: "street_light_on", value: true };
		case "play_sound":
			return { type: "play_sound", soundId: "switch_click" };
		case "spawn_fx":
			return { type: "spawn_fx", fxKind: "sparks", targetId: "prop_utility_meter" };
		case "set_time_of_day":
			return { type: "set_time_of_day", mode: "toggle" };
		case "give_cash":
			return { type: "give_cash", amount: 25, reason: "Inspection bonus" };
		case "give_item":
			return { type: "give_item", kind: "bulb", itemId: "incandescent_60", quantity: 1 };
		case "open_ui":
			return { type: "open_ui", screen: "shop" };
		case "start_grandma_inspection":
			return { type: "start_grandma_inspection" };
		case "teleport_player":
			return { type: "teleport_player", pos: [0, 0, 8.5] };
		case "if":
			return {
				type: "if",
				signal: "door_open",
				operator: "==",
				operand: true,
				thenRoutine: "",
				elseRoutine: "",
			};
		case "call_subroutine":
			return { type: "call_subroutine", routineId: "safety_notice" };
		case "context_message":
			return {
				type: "context_message",
				title: "Inspector Note",
				message: "Power load is {{live_watts}}W.",
				buttonLabel: "Understood",
			};
		case "hint":
			return { type: "hint", message: "Check voltage before touching terminals.", timeoutSec: 4 };
	}
}

export const SubroutineEditorPanel: React.FC<SubroutineEditorPanelProps> = ({
	onRoutineSaved,
}) => {
	const [routines, setRoutines] = useState<RoutineSystemTypes.SubroutineDefinition[]>(() =>
		new RoutineSystem().listRoutines(),
	);
	const [draft, setDraft] = useState<RoutineSystemTypes.SubroutineDefinition>(() => {
		const initial = new RoutineSystem().listRoutines()[0];
		return (
			initial ?? {
				id: "custom_routine_1",
				name: "Custom Routine",
				description: "Interactable JSON subroutine",
				steps: [createDefaultStep("hint")],
				isCustom: true,
			}
		);
	});
	const [jsonMode, setJsonMode] = useState(false);
	const [jsonText, setJsonText] = useState("");
	const [statusMsg, setStatusMsg] = useState(
		"Build gameplay & prop routines using solver queries, signals, math, transforms, sound, FX, UI & flow control.",
	);

	// Sandbox tester state
	const [sandboxSignals, setSandboxSignals] = useState<Record<string, RoutineSystemTypes.RoutineSignalValue>>({});
	const [sandboxLog, setSandboxLog] = useState<string[]>([]);
	const [previewHint, setPreviewHint] = useState<RoutineSystemTypes.ActiveHintMessage | null>(null);
	const [previewContextMsg, setPreviewContextMsg] = useState<RoutineSystemTypes.ActiveContextMessage | null>(null);
	const [newSigName, setNewSigName] = useState("door_open");
	const [newSigVal, setNewSigVal] = useState("true");

	const customIds = useMemo(() => {
		const b = DeveloperContentStore.loadBundle();
		return new Set(Object.keys(b.routines ?? {}));
	}, [routines]);

	const refreshRoutines = (selectId?: string) => {
		const next = new RoutineSystem().listRoutines();
		setRoutines(next);
		if (selectId) {
			const match = next.find((r) => r.id === selectId);
			if (match) {
				setDraft(structuredClone(match));
			}
		}
	};

	const handleSelectRoutine = (r: RoutineSystemTypes.SubroutineDefinition) => {
		setDraft(structuredClone(r));
		setJsonText(JSON.stringify(r, null, "\t"));
		setStatusMsg(`Loaded routine "${r.id}".`);
	};

	const handleNewRoutine = () => {
		const slug = `routine_${Date.now().toString(36).slice(-4)}`;
		const next: RoutineSystemTypes.SubroutineDefinition = {
			id: slug,
			name: "New Subroutine",
			description: "Triggered by an interactable component, prop, or solver event.",
			steps: [createDefaultStep("read_solver"), createDefaultStep("hint")],
			isCustom: true,
		};
		setDraft(next);
		setJsonText(JSON.stringify(next, null, "\t"));
		setStatusMsg(`Created draft "${slug}". Click Save Routine to store it.`);
	};

	const handleCloneRoutine = () => {
		const slug = `${draft.id}_copy`;
		const cloned: RoutineSystemTypes.SubroutineDefinition = {
			...structuredClone(draft),
			id: slug,
			name: `${draft.name} (Copy)`,
			isCustom: true,
		};
		setDraft(cloned);
		setJsonText(JSON.stringify(cloned, null, "\t"));
		setStatusMsg(`Cloned "${draft.id}" into draft "${slug}".`);
	};

	const handleSave = () => {
		let toSave = draft;
		if (jsonMode) {
			try {
				const parsed = JSON.parse(jsonText) as RoutineSystemTypes.SubroutineDefinition;
				if (!parsed || typeof parsed.id !== "string" || !Array.isArray(parsed.steps)) {
					setStatusMsg("Invalid JSON: must include string id and steps array.");
					return;
				}
				toSave = parsed;
			} catch (err) {
				setStatusMsg(`JSON parse error: ${(err as Error).message}`);
				return;
			}
		}

		const cleanId =
			toSave.id.trim().replace(/\s+/g, "_") || `routine_${Date.now().toString(36).slice(-4)}`;
		const finalized: RoutineSystemTypes.SubroutineDefinition = {
			...structuredClone(toSave),
			id: cleanId,
			name: toSave.name.trim() || cleanId,
			isCustom: true,
		};
		DeveloperContentStore.saveCustomRoutine(finalized);
		refreshRoutines(cleanId);
		onRoutineSaved?.(cleanId);
		setStatusMsg(`Saved custom routine "${finalized.id}" (${finalized.steps.length} steps).`);
	};

	const handleDelete = (id: string) => {
		DeveloperContentStore.deleteCustomRoutine(id);
		const updated = new RoutineSystem().listRoutines();
		setRoutines(updated);
		if (draft.id === id && updated[0]) {
			setDraft(structuredClone(updated[0]));
		}
		onRoutineSaved?.(id);
		setStatusMsg(`Deleted custom routine "${id}".`);
	};

	const updateStep = (idx: number, patch: Partial<RoutineSystemTypes.RoutineStep>) => {
		setDraft((prev) => ({
			...prev,
			steps: prev.steps.map((st, i) =>
				i === idx ? ({ ...st, ...patch } as RoutineSystemTypes.RoutineStep) : st,
			),
		}));
	};

	const moveStep = (idx: number, dir: -1 | 1) => {
		setDraft((prev) => {
			const target = idx + dir;
			if (target < 0 || target >= prev.steps.length) return prev;
			const next = [...prev.steps];
			const tmp = next[idx];
			next[idx] = next[target];
			next[target] = tmp;
			return { ...prev, steps: next };
		});
	};

	const removeStep = (idx: number) => {
		setDraft((prev) => ({
			...prev,
			steps: prev.steps.filter((_, i) => i !== idx),
		}));
	};

	const handleAddStep = (kind: RoutineSystemTypes.RoutineStep["type"]) => {
		setDraft((prev) => ({
			...prev,
			steps: [...prev.steps, createDefaultStep(kind)],
		}));
	};

	const handleRunSandbox = () => {
		const logs: string[] = [];
		setPreviewHint(null);
		setPreviewContextMsg(null);
		const sys = new RoutineSystem({
			rotateObject: (targetId, rotDeg, mode) =>
				logs.push(`rotate_object -> "${targetId}" [${rotDeg[0]}°, ${rotDeg[1]}°, ${rotDeg[2]}°] (${mode})`),
			moveObject: (targetId, pos, mode) =>
				logs.push(`move_object -> "${targetId}" [${pos.join(", ")}] (${mode})`),
			setObjectVisible: (targetId, visible) =>
				logs.push(`set_object_visible -> "${targetId}" = ${visible}`),
			querySolver: (query, targetId) => {
				const mockMap: Record<RoutineSystemTypes.SolverQueryKind, RoutineSystemTypes.RoutineSignalValue> = {
					mains_on: true,
					total_watts: 185,
					total_amps: 0.8,
					short_circuit: false,
					hazard_count: 0,
					fixture_voltage: 230,
					fixture_current: 0.26,
					fixture_lit: true,
					fixture_switch_on: true,
					fixture_cover_removed: false,
					room_name: "Vestibule",
					player_cash: 250,
					tasks_completed: 2,
					time_of_day: "night",
				};
				const val = mockMap[query];
				logs.push(`read_solver -> ${query}${targetId ? `(${targetId})` : ""} = ${JSON.stringify(val)}`);
				return val;
			},
			toggleFixtureSwitch: (fixtureId, rocker, state) =>
				logs.push(`toggle_fixture_switch -> "${fixtureId}" (${rocker}, state=${state ?? "toggle"})`),
			setBreaker: (on) => logs.push(`set_breaker -> ${on}`),
			setSubpartSignal: (targetId, signal, value) =>
				logs.push(`set_subpart_signal -> ${targetId}.${signal} = ${JSON.stringify(value)}`),
			playSound: (soundId) => logs.push(`play_sound -> ${soundId}`),
			spawnFx: (fxKind, targetId, pos) =>
				logs.push(`spawn_fx -> ${fxKind} target=${targetId ?? "pos:" + JSON.stringify(pos)}`),
			setTimeOfDay: (mode) => logs.push(`set_time_of_day -> ${mode}`),
			giveCash: (amount, reason) => logs.push(`give_cash -> +$${amount} (${reason ?? ""})`),
			giveItem: (kind, itemId, quantity) => logs.push(`give_item -> ${quantity}x ${kind}:${itemId}`),
			openUi: (screen) => logs.push(`open_ui -> ${screen}`),
			startGrandmaInspection: () => logs.push("start_grandma_inspection"),
			teleportPlayer: (pos) => logs.push(`teleport_player -> [${pos.join(", ")}]`),
			onSignalChange: (signal, value) => logs.push(`signal -> ${signal} = ${JSON.stringify(value)}`),
			onHint: (hint) => {
				logs.push(`hint (${hint.timeoutSec}s) -> "${hint.message}"`);
				setPreviewHint(hint);
			},
			onContextMessage: (msg) => {
				logs.push(`context_message -> [${msg.title}] "${msg.message}"`);
				setPreviewContextMsg(msg);
			},
		});
		for (const [k, v] of Object.entries(sandboxSignals)) {
			sys.setSignal(k, v);
		}
		sys.registerInlineRoutine(draft);
		const result = sys.executeRoutine(draft.id);
		setSandboxSignals(sys.getAllSignals());
		logs.push(
			result.ok
				? `Completed "${draft.id}" (${result.stepsExecuted} step(s)).`
				: `Error: ${result.error ?? "Failed"}`,
		);
		setSandboxLog(logs);
		sys.disposePendingWaits();
	};

	const renderStepBody = (step: RoutineSystemTypes.RoutineStep, idx: number) => {
		switch (step.type) {
			case "rotate_object":
				return (
					<div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
						<label className="sm:col-span-2">
							<span className="block text-[10px] text-stone-400">Target ID</span>
							<input
								type="text"
								value={step.targetId}
								onChange={(e) => updateStep(idx, { targetId: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						{(["X°", "Y°", "Z°"] as const).map((lbl, i) => (
							<label key={lbl}>
								<span className="block text-[10px] text-stone-400">Rot {lbl}</span>
								<input
									type="number"
									step={5}
									value={step.rotDeg[i]}
									onChange={(e) => {
										const nextRot: [number, number, number] = [...step.rotDeg] as [number, number, number];
										nextRot[i] = Number(e.target.value) || 0;
										updateStep(idx, { rotDeg: nextRot });
									}}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
								/>
							</label>
						))}
						<label>
							<span className="block text-[10px] text-stone-400">Mode</span>
							<select
								value={step.mode ?? "set"}
								onChange={(e) => updateStep(idx, { mode: e.target.value as "set" | "add" })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1 py-1 font-mono text-[11px] text-stone-100"
							>
								<option value="set">set</option>
								<option value="add">add</option>
							</select>
						</label>
					</div>
				);

			case "move_object":
				return (
					<div className="grid grid-cols-1 gap-2 sm:grid-cols-6">
						<label className="sm:col-span-2">
							<span className="block text-[10px] text-stone-400">Target ID</span>
							<input
								type="text"
								value={step.targetId}
								onChange={(e) => updateStep(idx, { targetId: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						{(["X", "Y", "Z"] as const).map((lbl, i) => (
							<label key={lbl}>
								<span className="block text-[10px] text-stone-400">Pos {lbl}</span>
								<input
									type="number"
									step={0.1}
									value={step.pos[i]}
									onChange={(e) => {
										const nextPos: [number, number, number] = [...step.pos] as [number, number, number];
										nextPos[i] = Number(e.target.value) || 0;
										updateStep(idx, { pos: nextPos });
									}}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
								/>
							</label>
						))}
						<label>
							<span className="block text-[10px] text-stone-400">Mode</span>
							<select
								value={step.mode ?? "set"}
								onChange={(e) => updateStep(idx, { mode: e.target.value as "set" | "add" })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1 py-1 font-mono text-[11px] text-stone-100"
							>
								<option value="set">set</option>
								<option value="add">add</option>
							</select>
						</label>
					</div>
				);

			case "set_object_visible":
				return (
					<div className="grid grid-cols-2 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Target ID</span>
							<input
								type="text"
								value={step.targetId}
								onChange={(e) => updateStep(idx, { targetId: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label className="flex items-end gap-2 pb-1 text-stone-200">
							<input
								type="checkbox"
								checked={step.visible}
								onChange={(e) => updateStep(idx, { visible: e.target.checked })}
								className="h-3.5 w-3.5 accent-amber-500"
							/>
							<span>Visible</span>
						</label>
					</div>
				);

			case "set_signal":
				return (
					<div className="grid grid-cols-2 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Signal Name</span>
							<input
								type="text"
								value={step.signal}
								onChange={(e) => updateStep(idx, { signal: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Value (bool/num/str)</span>
							<input
								type="text"
								value={String(step.value)}
								onChange={(e) => updateStep(idx, { value: parseSignalInput(e.target.value) })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "toggle_signal":
				return (
					<label className="block">
						<span className="block text-[10px] text-stone-400">Boolean Signal Name</span>
						<input
							type="text"
							value={step.signal}
							onChange={(e) => updateStep(idx, { signal: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
						/>
					</label>
				);

			case "math_op":
				return (
					<div className="grid grid-cols-3 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Signal</span>
							<input
								type="text"
								value={step.signal}
								onChange={(e) => updateStep(idx, { signal: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Op</span>
							<select
								value={step.op}
								onChange={(e) =>
									updateStep(idx, { op: e.target.value as RoutineSystemTypes.MathOperationKind })
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							>
								{(["add", "sub", "mul", "div", "mod", "round", "abs", "clamp"] as const).map((op) => (
									<option key={op} value={op}>
										{op}
									</option>
								))}
							</select>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Value</span>
							<input
								type="number"
								step={0.1}
								value={step.value ?? 0}
								onChange={(e) => updateStep(idx, { value: Number(e.target.value) || 0 })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "random":
				return (
					<div className="grid grid-cols-4 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Signal</span>
							<input
								type="text"
								value={step.signal}
								onChange={(e) => updateStep(idx, { signal: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Min</span>
							<input
								type="number"
								value={step.min}
								onChange={(e) => updateStep(idx, { min: Number(e.target.value) || 0 })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Max</span>
							<input
								type="number"
								value={step.max}
								onChange={(e) => updateStep(idx, { max: Number(e.target.value) || 1 })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label className="flex items-end gap-1.5 pb-1 text-stone-200">
							<input
								type="checkbox"
								checked={step.integer !== false}
								onChange={(e) => updateStep(idx, { integer: e.target.checked })}
								className="h-3.5 w-3.5 accent-amber-500"
							/>
							<span>Int</span>
						</label>
					</div>
				);

			case "read_solver":
				return (
					<div className="grid grid-cols-3 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Solver Metric</span>
							<select
								value={step.query}
								onChange={(e) =>
									updateStep(idx, { query: e.target.value as RoutineSystemTypes.SolverQueryKind })
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							>
								{(
									[
										"mains_on",
										"total_watts",
										"total_amps",
										"short_circuit",
										"hazard_count",
										"fixture_voltage",
										"fixture_current",
										"fixture_lit",
										"fixture_switch_on",
										"fixture_cover_removed",
										"room_name",
										"player_cash",
										"tasks_completed",
										"time_of_day",
									] as const
								).map((q) => (
									<option key={q} value={q}>
										{q}
									</option>
								))}
							</select>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Target Fixture (optional)</span>
							<input
								type="text"
								value={step.targetId ?? ""}
								onChange={(e) => updateStep(idx, { targetId: e.target.value || undefined })}
								placeholder="lamp_vestibule"
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Store Signal</span>
							<input
								type="text"
								value={step.storeSignal}
								onChange={(e) => updateStep(idx, { storeSignal: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "repeat":
				return (
					<div className="grid grid-cols-2 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Count</span>
							<input
								type="number"
								min={1}
								max={50}
								value={step.count}
								onChange={(e) => updateStep(idx, { count: Math.max(1, Number(e.target.value) || 1) })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Routine ID to Repeat</span>
							<input
								type="text"
								value={step.routineId ?? ""}
								onChange={(e) => updateStep(idx, { routineId: e.target.value || undefined })}
								placeholder="routine_id"
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "wait":
				return (
					<div className="grid grid-cols-2 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Delay (sec)</span>
							<input
								type="number"
								min={0.1}
								step={0.25}
								value={step.durationSec}
								onChange={(e) =>
									updateStep(idx, { durationSec: Math.max(0.1, Number(e.target.value) || 0.5) })
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Then Routine ID</span>
							<input
								type="text"
								value={step.thenRoutine ?? ""}
								onChange={(e) => updateStep(idx, { thenRoutine: e.target.value || undefined })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "toggle_fixture_switch":
				return (
					<div className="grid grid-cols-3 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Fixture ID</span>
							<input
								type="text"
								value={step.fixtureId}
								onChange={(e) => updateStep(idx, { fixtureId: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Rocker</span>
							<select
								value={step.rocker ?? "left"}
								onChange={(e) =>
									updateStep(idx, { rocker: e.target.value as "left" | "right" | "both" })
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							>
								<option value="left">left</option>
								<option value="right">right</option>
								<option value="both">both</option>
							</select>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Force State</span>
							<select
								value={step.state === undefined ? "toggle" : step.state ? "on" : "off"}
								onChange={(e) =>
									updateStep(idx, {
										state: e.target.value === "toggle" ? undefined : e.target.value === "on",
									})
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							>
								<option value="toggle">toggle</option>
								<option value="on">force ON</option>
								<option value="off">force OFF</option>
							</select>
						</label>
					</div>
				);

			case "set_breaker":
				return (
					<label className="flex items-center gap-2 text-stone-200">
						<input
							type="checkbox"
							checked={step.on}
							onChange={(e) => updateStep(idx, { on: e.target.checked })}
							className="h-3.5 w-3.5 accent-amber-500"
						/>
						<span>Main Breaker ON</span>
					</label>
				);

			case "set_subpart_signal":
				return (
					<div className="grid grid-cols-3 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Target Prop/Fixture ID</span>
							<input
								type="text"
								value={step.targetId}
								onChange={(e) => updateStep(idx, { targetId: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Subpart Signal</span>
							<input
								type="text"
								value={step.signal}
								onChange={(e) => updateStep(idx, { signal: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Value</span>
							<input
								type="text"
								value={String(step.value)}
								onChange={(e) => updateStep(idx, { value: parseSignalInput(e.target.value) })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "play_sound":
				return (
					<label className="block">
						<span className="block text-[10px] text-stone-400">Sound ID</span>
						<select
							value={step.soundId}
							onChange={(e) => updateStep(idx, { soundId: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
						>
							{(
								[
									"switch_click",
									"switch_off",
									"screw_turn",
									"wire_snap",
									"multimeter_beep",
									"spark",
									"short_zap",
									"cash_register",
									"success_chime",
									"grandma_gasp",
									"footstep",
								] as const
							).map((s) => (
								<option key={s} value={s}>
									{s}
								</option>
							))}
						</select>
					</label>
				);

			case "spawn_fx":
				return (
					<div className="grid grid-cols-2 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">FX Kind</span>
							<select
								value={step.fxKind}
								onChange={(e) =>
									updateStep(idx, { fxKind: e.target.value as "sparks" | "smoke" | "flash" })
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							>
								<option value="sparks">sparks</option>
								<option value="smoke">smoke</option>
								<option value="flash">flash</option>
							</select>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Target ID (optional)</span>
							<input
								type="text"
								value={step.targetId ?? ""}
								onChange={(e) => updateStep(idx, { targetId: e.target.value || undefined })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "set_time_of_day":
				return (
					<label className="block">
						<span className="block text-[10px] text-stone-400">Time Mode</span>
						<select
							value={step.mode}
							onChange={(e) =>
								updateStep(idx, { mode: e.target.value as "day" | "night" | "toggle" })
							}
							className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
						>
							<option value="day">day</option>
							<option value="night">night</option>
							<option value="toggle">toggle</option>
						</select>
					</label>
				);

			case "give_cash":
				return (
					<div className="grid grid-cols-2 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Amount ($)</span>
							<input
								type="number"
								value={step.amount}
								onChange={(e) => updateStep(idx, { amount: Number(e.target.value) || 0 })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Reason</span>
							<input
								type="text"
								value={step.reason ?? ""}
								onChange={(e) => updateStep(idx, { reason: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "give_item":
				return (
					<div className="grid grid-cols-3 gap-2">
						<label>
							<span className="block text-[10px] text-stone-400">Kind</span>
							<select
								value={step.kind}
								onChange={(e) =>
									updateStep(idx, {
										kind: e.target.value as "bulb" | "switch" | "lamp_base" | "outlet" | "appliance",
									})
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							>
								<option value="bulb">bulb</option>
								<option value="switch">switch</option>
								<option value="lamp_base">lamp_base</option>
								<option value="outlet">outlet</option>
								<option value="appliance">appliance</option>
							</select>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Item ID</span>
							<input
								type="text"
								value={step.itemId}
								onChange={(e) => updateStep(idx, { itemId: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Qty</span>
							<input
								type="number"
								min={1}
								value={step.quantity ?? 1}
								onChange={(e) =>
									updateStep(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "open_ui":
				return (
					<label className="block">
						<span className="block text-[10px] text-stone-400">Screen</span>
						<select
							value={step.screen}
							onChange={(e) =>
								updateStep(idx, {
									screen: e.target.value as "shop" | "settings" | "missions" | "developer" | "none",
								})
							}
							className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
						>
							<option value="shop">shop</option>
							<option value="settings">settings</option>
							<option value="missions">missions</option>
							<option value="developer">developer</option>
							<option value="none">none (close modals)</option>
						</select>
					</label>
				);

			case "start_grandma_inspection":
				return (
					<div className="text-[11px] text-stone-400">
						Triggers Grandma's inspection cutscene &amp; automated house walkthrough.
					</div>
				);

			case "teleport_player":
				return (
					<div className="grid grid-cols-3 gap-2">
						{(["X", "Y", "Z"] as const).map((lbl, i) => (
							<label key={lbl}>
								<span className="block text-[10px] text-stone-400">Target {lbl}</span>
								<input
									type="number"
									step={0.25}
									value={step.pos[i]}
									onChange={(e) => {
										const nextPos: [number, number, number] = [...step.pos] as [number, number, number];
										nextPos[i] = Number(e.target.value) || 0;
										updateStep(idx, { pos: nextPos });
									}}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
								/>
							</label>
						))}
					</div>
				);

			case "if":
				return (
					<div className="space-y-2">
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
							<label>
								<span className="block text-[10px] text-stone-400">Signal</span>
								<input
									type="text"
									value={step.signal}
									onChange={(e) => updateStep(idx, { signal: e.target.value })}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
								/>
							</label>
							<label>
								<span className="block text-[10px] text-stone-400">Op</span>
								<select
									value={step.operator}
									onChange={(e) =>
										updateStep(idx, {
											operator: e.target.value as RoutineSystemTypes.RoutineCompareOperator,
										})
									}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
								>
									<option value="==">==</option>
									<option value="!=">!=</option>
									<option value=">">&gt;</option>
									<option value=">=">&gt;=</option>
									<option value="<">&lt;</option>
									<option value="<=">&lt;=</option>
									<option value="contains">contains</option>
								</select>
							</label>
							<label>
								<span className="block text-[10px] text-stone-400">Operand</span>
								<input
									type="text"
									value={String(step.operand)}
									onChange={(e) => updateStep(idx, { operand: parseSignalInput(e.target.value) })}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
								/>
							</label>
							<label>
								<span className="block text-[10px] text-stone-400">Then Routine</span>
								<input
									type="text"
									value={step.thenRoutine ?? ""}
									onChange={(e) => updateStep(idx, { thenRoutine: e.target.value || undefined })}
									placeholder={step.thenSteps?.length ? `(${step.thenSteps.length} inline)` : "routine_id"}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
								/>
							</label>
							<label>
								<span className="block text-[10px] text-stone-400">Else Routine</span>
								<input
									type="text"
									value={step.elseRoutine ?? ""}
									onChange={(e) => updateStep(idx, { elseRoutine: e.target.value || undefined })}
									placeholder={step.elseSteps?.length ? `(${step.elseSteps.length} inline)` : "routine_id"}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
								/>
							</label>
						</div>
						{(Boolean(step.thenSteps?.length) || Boolean(step.elseSteps?.length)) && (
							<div className="grid grid-cols-1 gap-2 rounded border border-stone-800 bg-stone-950/70 p-2 font-mono text-[10px] sm:grid-cols-2">
								<div>
									<div className="mb-1 font-bold text-emerald-300">
										THEN ({step.thenSteps?.length ?? 0} inline steps)
									</div>
									{(step.thenSteps ?? []).map((sub, sIdx) => (
										<div key={sIdx} className="truncate text-stone-300">
											{sIdx + 1}. {sub.type}
										</div>
									))}
								</div>
								<div>
									<div className="mb-1 font-bold text-sky-300">
										ELSE ({step.elseSteps?.length ?? 0} inline steps)
									</div>
									{(step.elseSteps ?? []).map((sub, sIdx) => (
										<div key={sIdx} className="truncate text-stone-300">
											{sIdx + 1}. {sub.type}
										</div>
									))}
								</div>
							</div>
						)}
					</div>
				);

			case "call_subroutine":
				return (
					<label className="block">
						<span className="block text-[10px] text-stone-400">Subroutine ID</span>
						<input
							type="text"
							value={step.routineId}
							onChange={(e) => updateStep(idx, { routineId: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
						/>
					</label>
				);

			case "context_message":
				return (
					<div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
						<label>
							<span className="block text-[10px] text-stone-400">Dialog Title</span>
							<input
								type="text"
								value={step.title ?? ""}
								onChange={(e) => updateStep(idx, { title: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Button Label</span>
							<input
								type="text"
								value={step.buttonLabel ?? ""}
								onChange={(e) => updateStep(idx, { buttonLabel: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 text-[11px] text-stone-100"
							/>
						</label>
						<label className="sm:col-span-3">
							<span className="block text-[10px] text-stone-400">
								Message (Supports {"{{signal}}"} interpolation)
							</span>
							<input
								type="text"
								value={step.message}
								onChange={(e) => updateStep(idx, { message: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);

			case "hint":
				return (
					<div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
						<label className="sm:col-span-3">
							<span className="block text-[10px] text-stone-400">
								Hint Text (Supports {"{{signal}}"})
							</span>
							<input
								type="text"
								value={step.message}
								onChange={(e) => updateStep(idx, { message: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 text-[11px] text-stone-100"
							/>
						</label>
						<label>
							<span className="block text-[10px] text-stone-400">Timeout (sec)</span>
							<input
								type="number"
								min={0.5}
								step={0.5}
								value={step.timeoutSec ?? 4}
								onChange={(e) =>
									updateStep(idx, { timeoutSec: Math.max(0.5, Number(e.target.value) || 4) })
								}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
							/>
						</label>
					</div>
				);
		}
	};

	return (
		<div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12">
			{/* Left Column: Routine Catalog */}
			<div className="flex min-h-0 flex-col rounded-xl border border-stone-700 bg-[#121720] p-3 lg:col-span-3">
				<div className="mb-2 flex items-center justify-between gap-2">
					<h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
						<Workflow className="h-3.5 w-3.5" />
						<span>Subroutines ({routines.length})</span>
					</h3>
					<div className="flex items-center gap-1">
						<button
							type="button"
							data-testid="routine-new-btn"
							onClick={handleNewRoutine}
							className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/60 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900"
						>
							<Plus className="h-3 w-3" />
							<span>New</span>
						</button>
						<button
							type="button"
							onClick={handleCloneRoutine}
							className="inline-flex items-center gap-1 rounded border border-stone-600 bg-stone-800 px-2 py-1 text-[11px] font-semibold text-stone-200 hover:bg-stone-700"
							title="Clone selected routine"
						>
							<Copy className="h-3 w-3" />
						</button>
					</div>
				</div>

				<div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
					{routines.map((r) => {
						const active = draft.id === r.id;
						const isCustom = customIds.has(r.id);
						return (
							<div
								key={r.id}
								className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
									active
										? "border-amber-400 bg-amber-950/35 text-amber-100"
										: "border-stone-700 bg-stone-900/70 text-stone-300 hover:bg-stone-800/80"
								}`}
							>
								<button
									type="button"
									onClick={() => handleSelectRoutine(r)}
									className="min-w-0 flex-1 text-left"
								>
									<div className="flex items-center gap-1.5 truncate font-semibold">
										<span className="truncate">{r.name}</span>
										{isCustom && (
											<span className="rounded bg-amber-500/20 px-1 py-0.5 font-mono text-[9px] text-amber-300">
												CUSTOM
											</span>
										)}
									</div>
									<div className="truncate font-mono text-[10px] text-stone-400">
										{r.id} · {r.steps.length} step{r.steps.length === 1 ? "" : "s"}
									</div>
								</button>
								{isCustom && (
									<button
										type="button"
										onClick={() => handleDelete(r.id)}
										className="rounded p-1 text-rose-400 hover:bg-rose-950/60 hover:text-rose-200"
										title="Delete custom routine"
									>
										<Trash2 className="h-3.5 w-3.5" />
									</button>
								)}
							</div>
						);
					})}
				</div>
			</div>

			{/* Center Column: Step Pipeline / JSON Editor */}
			<div className="flex min-h-0 flex-col rounded-xl border border-stone-700 bg-[#121720] p-3 lg:col-span-6">
				<div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
					<div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
						<label className="block">
							<span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400">
								Routine ID
							</span>
							<input
								type="text"
								data-testid="routine-id-input"
								value={draft.id}
								onChange={(e) => setDraft((prev) => ({ ...prev, id: e.target.value }))}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-2 py-1 font-mono text-xs text-stone-100"
							/>
						</label>
						<label className="block">
							<span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400">
								Name
							</span>
							<input
								type="text"
								value={draft.name}
								onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-2 py-1 text-xs text-stone-100"
							/>
						</label>
						<label className="block">
							<span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400">
								Description
							</span>
							<input
								type="text"
								value={draft.description ?? ""}
								onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-2 py-1 text-xs text-stone-100"
							/>
						</label>
					</div>

					<div className="flex items-center gap-1.5">
						<button
							type="button"
							onClick={() => {
								if (!jsonMode) {
									setJsonText(JSON.stringify(draft, null, "\t"));
								} else {
									try {
										const parsed = JSON.parse(jsonText) as RoutineSystemTypes.SubroutineDefinition;
										setDraft(parsed);
									} catch {
										// Keep existing draft if JSON is invalid
									}
								}
								setJsonMode((m) => !m);
							}}
							className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-semibold ${
								jsonMode
									? "border-sky-400 bg-sky-950/60 text-sky-200"
									: "border-stone-600 bg-stone-800 text-stone-200 hover:bg-stone-700"
							}`}
						>
							<Code2 className="h-3.5 w-3.5" />
							<span>{jsonMode ? "Visual Steps" : "JSON"}</span>
						</button>
						<button
							type="button"
							data-testid="routine-save-btn"
							onClick={handleSave}
							className="inline-flex items-center gap-1 rounded bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
						>
							<Save className="h-3.5 w-3.5" />
							<span>Save Routine</span>
						</button>
					</div>
				</div>

				<div className="mb-2 text-[11px] text-amber-200/90">{statusMsg}</div>

				{jsonMode ? (
					<textarea
						value={jsonText}
						onChange={(e) => setJsonText(e.target.value)}
						className="min-h-0 flex-1 rounded-lg border border-stone-700 bg-stone-950 p-3 font-mono text-xs text-stone-200"
						spellCheck={false}
					/>
				) : (
					<>
						<div className="mb-2 space-y-1 rounded-lg border border-stone-800 bg-stone-950/70 p-2">
							{STEP_CATEGORIES.map((grp) => (
								<div key={grp.label} className="flex flex-wrap items-center gap-1">
									<span className="w-28 shrink-0 text-[9px] font-bold uppercase tracking-wider text-stone-400">
										{grp.label}:
									</span>
									{grp.steps.map((kind) => (
										<button
											key={kind}
											type="button"
											data-testid={`routine-add-${kind}`}
											onClick={() => handleAddStep(kind)}
											className="rounded border border-stone-700 bg-stone-800/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-200 hover:border-amber-400/60 hover:bg-stone-700"
										>
											+ {kind}
										</button>
									))}
								</div>
							))}
						</div>

						<div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
							{draft.steps.map((step, idx) => (
								<div
									key={idx}
									className="rounded-lg border border-stone-700 bg-stone-900/75 p-2.5 text-xs"
								>
									<div className="mb-2 flex items-center justify-between gap-2">
										<div className="flex items-center gap-2">
											<span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
												#{idx + 1}
											</span>
											<span className="font-mono text-xs font-bold text-amber-300">
												{step.type}
											</span>
										</div>
										<div className="flex items-center gap-1">
											<button
												type="button"
												onClick={() => moveStep(idx, -1)}
												disabled={idx === 0}
												className="rounded border border-stone-700 bg-stone-800 p-1 text-stone-300 disabled:opacity-40"
											>
												<ArrowUp className="h-3 w-3" />
											</button>
											<button
												type="button"
												onClick={() => moveStep(idx, 1)}
												disabled={idx === draft.steps.length - 1}
												className="rounded border border-stone-700 bg-stone-800 p-1 text-stone-300 disabled:opacity-40"
											>
												<ArrowDown className="h-3 w-3" />
											</button>
											<button
												type="button"
												onClick={() => removeStep(idx)}
												className="rounded border border-rose-500/40 bg-rose-950/60 p-1 text-rose-300 hover:bg-rose-900"
											>
												<Trash2 className="h-3 w-3" />
											</button>
										</div>
									</div>

									{renderStepBody(step, idx)}
								</div>
							))}
							{draft.steps.length === 0 && (
								<div className="rounded-lg border border-dashed border-stone-700 p-6 text-center text-xs text-stone-500">
									No steps yet. Add a step above.
								</div>
							)}
						</div>
					</>
				)}
			</div>

			{/* Right Column: Sandbox Tester */}
			<div className="flex min-h-0 flex-col rounded-xl border border-stone-700 bg-[#121720] p-3 lg:col-span-3">
				<div className="mb-2 flex items-center justify-between gap-2">
					<h3 className="text-xs font-bold uppercase tracking-wider text-sky-400">
						Sandbox Runner
					</h3>
					<button
						type="button"
						data-testid="routine-test-run-btn"
						onClick={handleRunSandbox}
						className="inline-flex items-center gap-1 rounded bg-sky-500 px-2.5 py-1 text-xs font-bold text-stone-950 hover:bg-sky-400"
					>
						<Play className="h-3 w-3" />
						<span>Run Test</span>
					</button>
				</div>

				<div className="mb-3 rounded-lg border border-stone-700 bg-stone-900/70 p-2">
					<div className="mb-1 text-[10px] font-bold uppercase text-stone-400">
						Initial Signals
					</div>
					<div className="flex gap-1">
						<input
							type="text"
							value={newSigName}
							onChange={(e) => setNewSigName(e.target.value)}
							placeholder="signal"
							className="min-w-0 flex-1 rounded border border-stone-700 bg-stone-950 px-1.5 py-1 font-mono text-[10px] text-stone-100"
						/>
						<input
							type="text"
							value={newSigVal}
							onChange={(e) => setNewSigVal(e.target.value)}
							placeholder="val"
							className="w-16 rounded border border-stone-700 bg-stone-950 px-1.5 py-1 font-mono text-[10px] text-stone-100"
						/>
						<button
							type="button"
							onClick={() => {
								if (!newSigName.trim()) return;
								setSandboxSignals((prev) => ({
									...prev,
									[newSigName.trim()]: parseSignalInput(newSigVal),
								}));
							}}
							className="rounded bg-stone-800 px-2 py-1 text-[10px] font-semibold text-stone-200 hover:bg-stone-700"
						>
							Set
						</button>
					</div>
					<div className="mt-2 max-h-28 space-y-1 overflow-y-auto">
						{Object.entries(sandboxSignals).map(([k, v]) => (
							<div
								key={k}
								className="flex items-center justify-between rounded bg-stone-950 px-2 py-1 font-mono text-[10px] text-stone-300"
							>
								<span>
									{k} = {JSON.stringify(v)}
								</span>
								<button
									type="button"
									onClick={() =>
										setSandboxSignals((prev) => {
											const copy = { ...prev };
											delete copy[k];
											return copy;
										})
									}
									className="text-rose-400 hover:text-rose-200"
								>
									x
								</button>
							</div>
						))}
					</div>
				</div>

				{previewHint && (
					<div className="mb-2 rounded-lg border border-sky-500/40 bg-sky-950/60 px-2.5 py-2 text-xs text-sky-100">
						<div className="font-mono text-[9px] uppercase text-sky-300">
							Hint Preview ({previewHint.timeoutSec}s)
						</div>
						<div>{previewHint.message}</div>
					</div>
				)}

				{previewContextMsg && (
					<div className="mb-2 rounded-lg border border-amber-500/50 bg-amber-950/50 px-2.5 py-2 text-xs text-amber-100">
						<div className="font-bold text-amber-300">{previewContextMsg.title}</div>
						<div className="mt-0.5 text-[11px]">{previewContextMsg.message}</div>
					</div>
				)}

				<div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-stone-700 bg-stone-950 p-2 font-mono text-[10px] text-stone-300">
					{sandboxLog.length === 0 ? (
						<span className="text-stone-500">Click Run Test to simulate execution.</span>
					) : (
						<div className="space-y-1">
							{sandboxLog.map((line, i) => (
								<div key={i}>{line}</div>
							))}
						</div>
					)}
				</div>
			</div>
		</div>
	);
};
