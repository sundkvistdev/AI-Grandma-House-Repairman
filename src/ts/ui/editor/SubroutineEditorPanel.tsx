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
			return {
				type: "rotate_object",
				targetId: "front_door",
				rotDeg: [0, 90, 0],
				mode: "set",
			};
		case "set_signal":
			return {
				type: "set_signal",
				signal: "door_open",
				value: true,
			};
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
			return {
				type: "call_subroutine",
				routineId: "safety_notice",
			};
		case "context_message":
			return {
				type: "context_message",
				title: "Inspector Note",
				message: "Pause gameplay and display this dialog until dismissed.",
				buttonLabel: "Understood",
			};
		case "hint":
			return {
				type: "hint",
				message: "Check voltage before touching terminals.",
				timeoutSec: 4,
			};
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
	const [statusMsg, setStatusMsg] = useState("Create JSON routines using rotate_object (degrees), if, signals, hints, and context messages.");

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
			description: "Triggered by an interactable component or if-branch.",
			steps: [
				createDefaultStep("rotate_object"),
				createDefaultStep("hint"),
			],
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
			toSave.id.trim().replace(/\s+/g, "_") ||
			`routine_${Date.now().toString(36).slice(-4)}`;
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
			rotateObject: (targetId, rotDeg, mode) => {
				logs.push(
					`rotate_object -> "${targetId}" [${rotDeg[0]}°, ${rotDeg[1]}°, ${rotDeg[2]}°] (${mode})`,
				);
			},
			onSignalChange: (signal, value) => {
				logs.push(`set_signal -> ${signal} = ${JSON.stringify(value)}`);
			},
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
	};

	return (
		<div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12">
			{/* Left Column: Routine Catalog */}
			<div className="flex min-h-0 flex-col rounded-xl border border-stone-700 bg-[#121720] p-3 lg:col-span-3">
				<div className="mb-2 flex items-center justify-between gap-2">
					<h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
						<Workflow className="h-3.5 w-3.5" />
						<span>Subroutines</span>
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
						<div className="mb-2 flex flex-wrap items-center gap-1.5">
							<span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
								+ Add Step:
							</span>
							{(
								[
									"rotate_object",
									"if",
									"set_signal",
									"call_subroutine",
									"context_message",
									"hint",
								] as RoutineSystemTypes.RoutineStep["type"][]
							).map((kind) => (
								<button
									key={kind}
									type="button"
									data-testid={`routine-add-${kind}`}
									onClick={() => handleAddStep(kind)}
									className="rounded border border-stone-700 bg-stone-800/90 px-2 py-1 font-mono text-[10px] font-semibold text-stone-200 hover:border-amber-400/60 hover:bg-stone-700"
								>
									+ {kind}
								</button>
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

									{step.type === "rotate_object" && (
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
											<div>
												<span className="block text-[10px] text-stone-400">Rot X°</span>
												<input
													type="number"
													step={5}
													value={step.rotDeg[0]}
													onChange={(e) =>
														updateStep(idx, {
															rotDeg: [Number(e.target.value) || 0, step.rotDeg[1], step.rotDeg[2]],
														})
													}
													className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
												/>
											</div>
											<div>
												<span className="block text-[10px] text-stone-400">Rot Y°</span>
												<input
													type="number"
													step={5}
													value={step.rotDeg[1]}
													onChange={(e) =>
														updateStep(idx, {
															rotDeg: [step.rotDeg[0], Number(e.target.value) || 0, step.rotDeg[2]],
														})
													}
													className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
												/>
											</div>
											<div className="flex gap-1">
												<label className="flex-1">
													<span className="block text-[10px] text-stone-400">Rot Z°</span>
													<input
														type="number"
														step={5}
														value={step.rotDeg[2]}
														onChange={(e) =>
															updateStep(idx, {
																rotDeg: [step.rotDeg[0], step.rotDeg[1], Number(e.target.value) || 0],
															})
														}
														className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
													/>
												</label>
												<label className="w-16">
													<span className="block text-[10px] text-stone-400">Mode</span>
													<select
														value={step.mode ?? "set"}
														onChange={(e) =>
															updateStep(idx, { mode: e.target.value as "set" | "add" })
														}
														className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-1 py-1 font-mono text-[11px] text-stone-100"
													>
														<option value="set">set</option>
														<option value="add">add</option>
													</select>
												</label>
											</div>
										</div>
									)}

									{step.type === "set_signal" && (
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
									)}

									{step.type === "if" && (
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
													placeholder="routine_id"
													className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
												/>
											</label>
											<label>
												<span className="block text-[10px] text-stone-400">Else Routine</span>
												<input
													type="text"
													value={step.elseRoutine ?? ""}
													onChange={(e) => updateStep(idx, { elseRoutine: e.target.value || undefined })}
													placeholder="routine_id"
													className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
												/>
											</label>
										</div>
									)}

									{step.type === "call_subroutine" && (
										<label className="block">
											<span className="block text-[10px] text-stone-400">Subroutine ID</span>
											<input
												type="text"
												value={step.routineId}
												onChange={(e) => updateStep(idx, { routineId: e.target.value })}
												className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-100"
											/>
										</label>
									)}

									{step.type === "context_message" && (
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
												<span className="block text-[10px] text-stone-400">Message (Pauses Gameplay Until Dismissed)</span>
												<input
													type="text"
													value={step.message}
													onChange={(e) => updateStep(idx, { message: e.target.value })}
													className="mt-0.5 w-full rounded border border-stone-700 bg-stone-950 px-2 py-1 text-[11px] text-stone-100"
												/>
											</label>
										</div>
									)}

									{step.type === "hint" && (
										<div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
											<label className="sm:col-span-3">
												<span className="block text-[10px] text-stone-400">Hint Text</span>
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
									)}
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
					<div className="mt-2 space-y-1">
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
