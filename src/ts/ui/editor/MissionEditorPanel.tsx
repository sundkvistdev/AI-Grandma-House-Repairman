import React, { useMemo, useState } from "react";
import { MissionCatalog } from "../../simulation/MissionCatalog";
import { MissionCatalogTypes } from "../../simulation/MissionCatalogTypes";
import { HouseLoader } from "../../simulation/HouseLoader";
import { ElectricalCatalog } from "../../simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "../../simulation/ElectricalCatalogTypes";
import { DeveloperContentStore } from "../../simulation/DeveloperContentStore";
import { Download, Play, Plus, Save, Trash2 } from "lucide-react";

export interface MissionEditorPanelProps {
	onMissionSaved: (missionId: string) => void;
	onPlaytestMission: (missionId: string) => void;
}

export const MissionEditorPanel: React.FC<MissionEditorPanelProps> = ({
	onMissionSaved,
	onPlaytestMission,
}) => {
	const [missions, setMissions] = useState<MissionCatalogTypes.MissionDefinition[]>(() =>
		MissionCatalog.getAll(),
	);
	const houseIds = useMemo(() => HouseLoader.listHouseIds(), []);
	const [mission, setMission] = useState<MissionCatalogTypes.MissionDefinition>(() =>
		structuredClone(MissionCatalog.getAll()[0]),
	);
	const [statusMsg, setStatusMsg] = useState<string>("Edit or create missions and launch directly into playtest.");
	const [exportJson, setExportJson] = useState<string | null>(null);

	const houseRooms = useMemo(() => {
		try {
			return HouseLoader.loadHouse(mission.houseId ?? "house0").meta.rooms;
		} catch {
			return [];
		}
	}, [mission.houseId]);

	const handleNewMission = () => {
		const slug = `custom_mission_${Date.now().toString(36).slice(-4)}`;
		setMission({
			missionId: slug,
			title: "New Custom Work Order",
			subtitle: "Wire fixtures safely before Grandma arrives.",
			houseId: houseIds[0] ?? "house0",
			startingCash: 450,
			cableMeters: 25,
			cableCrossSectionMm2: 1.5,
			starterItems: [
				{ kind: "switch", itemId: "type1_spst", quantity: 1 },
				{ kind: "lamp_base", itemId: "fixed_brass", quantity: 1 },
				{ kind: "bulb", itemId: "led_warm", quantity: 1 },
			],
			tasks: [
				{
					id: "task_custom_1",
					room: houseRooms[0]?.id ?? "vestibule",
					title: "Light the Room",
					description: "Mount and wire the switch and lamp to 230V AC.",
					requiredSwitchTypes: ["type1_spst"],
					requiredLampTypes: ["fixed_brass"],
				},
				{
					id: "task_grandma",
					room: "bedroom",
					title: "Survive Grandma's 3 AM Inspection",
					description: "Ensure zero live-wire shocks or short circuits during walkthrough.",
					isGrandmaInspection: true,
				},
			],
			isCustom: true,
		});
		setStatusMsg(`Created draft "${slug}". Click Save Mission to persist.`);
	};

	const handleSave = (): string => {
		const cleanId =
			mission.missionId.trim().replace(/\s+/g, "_") ||
			`custom_mission_${Date.now().toString(36).slice(-4)}`;
		const toSave: MissionCatalogTypes.MissionDefinition = {
			...mission,
			missionId: cleanId,
			isCustom: true,
		};
		DeveloperContentStore.saveCustomMission(toSave);
		setMissions(MissionCatalog.getAll());
		setMission(toSave);
		onMissionSaved(cleanId);
		setStatusMsg(`Saved mission "${toSave.title}" (${cleanId}).`);
		return cleanId;
	};

	const handlePlaytest = () => {
		const savedId = handleSave();
		onPlaytestMission(savedId);
	};

	const handleAddStarterItem = () => {
		setMission((prev) => ({
			...prev,
			starterItems: [
				...(prev.starterItems ?? []),
				{ kind: "switch", itemId: "type1_spst", quantity: 1 },
			],
		}));
	};

	const handleAddTask = () => {
		const idx = mission.tasks.length + 1;
		setMission((prev) => ({
			...prev,
			tasks: [
				...prev.tasks,
				{
					id: `task_step_${idx}`,
					room: houseRooms[0]?.id ?? "vestibule",
					title: `Wire Circuit #${idx}`,
					description: "Mount and wire circuit safely.",
				},
			],
		}));
	};

	return (
		<div className="flex h-full min-h-0 flex-col gap-3">
			{/* Top Bar */}
			<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-700 bg-[#10141b] px-3 py-2">
				<div className="flex flex-wrap items-center gap-2">
					<select
						data-testid="mission-editor-select"
						value={mission.missionId}
						onChange={(e) => {
							const found = missions.find((m) => m.missionId === e.target.value);
							if (found) {
								setMission(structuredClone(found));
								setStatusMsg(`Loaded mission "${found.title}".`);
							}
						}}
						className="rounded border border-stone-600 bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-stone-100"
					>
						{missions.map((m) => (
							<option key={m.missionId} value={m.missionId}>
								{m.title} ({m.missionId})
							</option>
						))}
					</select>
					<button
						type="button"
						data-testid="btn-new-mission"
						onClick={handleNewMission}
						className="inline-flex items-center gap-1 rounded border border-sky-500/50 bg-sky-950/70 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900"
					>
						<Plus className="h-3.5 w-3.5" />
						<span>New Mission</span>
					</button>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						data-testid="btn-save-mission"
						onClick={handleSave}
						className="inline-flex items-center gap-1 rounded bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
					>
						<Save className="h-3.5 w-3.5" />
						<span>Save Mission</span>
					</button>
					<button
						type="button"
						data-testid="btn-playtest-mission"
						onClick={handlePlaytest}
						className="inline-flex items-center gap-1 rounded bg-emerald-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-emerald-400"
					>
						<Play className="h-3.5 w-3.5" />
						<span>Save &amp; Playtest</span>
					</button>
					<button
						type="button"
						onClick={() => setExportJson(JSON.stringify(mission, null, "\t"))}
						className="inline-flex items-center gap-1 rounded border border-stone-600 bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
					>
						<Download className="h-3.5 w-3.5" />
						<span>JSON</span>
					</button>
				</div>
			</div>

			<div className="text-xs text-stone-400 px-1">{statusMsg}</div>

			{/* Main Content */}
			<div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto lg:grid-cols-12">
				{/* Left Column: Mission Metadata & Starter Items */}
				<div className="space-y-3 rounded-lg border border-stone-700 bg-[#10141b] p-4 lg:col-span-5">
					<h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
						Mission Parameters
					</h3>

					<div className="grid grid-cols-2 gap-2 text-xs">
						<label className="text-[11px] text-stone-400">
							Mission ID
							<input
								type="text"
								data-testid="mission-id-input"
								value={mission.missionId}
								onChange={(e) => setMission({ ...mission, missionId: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Target House
							<select
								value={mission.houseId ?? "house0"}
								onChange={(e) => setMission({ ...mission, houseId: e.target.value })}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
							>
								{houseIds.map((hid) => (
									<option key={hid} value={hid}>
										{hid}
									</option>
								))}
							</select>
						</label>
					</div>

					<label className="block text-[11px] text-stone-400">
						Mission Title
						<input
							type="text"
							data-testid="mission-title-input"
							value={mission.title}
							onChange={(e) => setMission({ ...mission, title: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1.5 text-xs text-stone-100"
						/>
					</label>

					<label className="block text-[11px] text-stone-400">
						Subtitle / Briefing
						<input
							type="text"
							value={mission.subtitle}
							onChange={(e) => setMission({ ...mission, subtitle: e.target.value })}
							className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1.5 text-xs text-stone-100"
						/>
					</label>

					<div className="grid grid-cols-3 gap-2 text-xs">
						<label className="text-[11px] text-stone-400">
							Starting Cash ($)
							<input
								type="number"
								min={0}
								value={mission.startingCash}
								onChange={(e) =>
									setMission({ ...mission, startingCash: Number(e.target.value) || 0 })
								}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Cable Reel (m)
							<input
								type="number"
								min={0}
								value={mission.cableMeters ?? 25}
								onChange={(e) =>
									setMission({ ...mission, cableMeters: Number(e.target.value) || 0 })
								}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
							/>
						</label>
						<label className="text-[11px] text-stone-400">
							Reel Section (mm²)
							<select
								value={mission.cableCrossSectionMm2 ?? 1.5}
								onChange={(e) =>
									setMission({ ...mission, cableCrossSectionMm2: Number(e.target.value) })
								}
								className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
							>
								<option value={0.75}>0.75 mm²</option>
								<option value={1.5}>1.5 mm²</option>
								<option value={2.5}>2.5 mm²</option>
							</select>
						</label>
					</div>

					<div className="border-t border-stone-800 pt-3">
						<div className="flex items-center justify-between">
							<h4 className="text-xs font-bold uppercase tracking-wider text-stone-400">
								Starter Inventory
							</h4>
							<button
								type="button"
								onClick={handleAddStarterItem}
								className="inline-flex items-center gap-1 rounded bg-sky-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-sky-600"
							>
								<Plus className="h-3 w-3" />
								<span>Add Part</span>
							</button>
						</div>
						<div className="mt-2 space-y-1.5">
							{(mission.starterItems ?? []).map((item, idx) => {
								const partIds =
									item.kind === "switch"
										? Object.keys(ElectricalCatalog.SWITCHES)
										: item.kind === "lamp_base"
											? Object.keys(ElectricalCatalog.LAMP_BASES)
											: item.kind === "outlet"
												? Object.keys(ElectricalCatalog.OUTLETS)
												: item.kind === "appliance"
													? Object.keys(ElectricalCatalog.APPLIANCES)
													: Object.keys(ElectricalCatalog.BULBS);
								return (
									<div key={idx} className="flex items-center gap-1.5 text-xs">
										<select
											value={item.kind}
											onChange={(e) => {
												const k = e.target.value as MissionCatalogTypes.MissionStarterItemDef["kind"];
												const nextList = structuredClone(mission.starterItems ?? []);
												const defaultItem =
													k === "switch"
														? Object.keys(ElectricalCatalog.SWITCHES)[0]
														: k === "lamp_base"
															? Object.keys(ElectricalCatalog.LAMP_BASES)[0]
															: k === "outlet"
																? Object.keys(ElectricalCatalog.OUTLETS)[0]
																: k === "appliance"
																	? Object.keys(ElectricalCatalog.APPLIANCES)[0]
																	: Object.keys(ElectricalCatalog.BULBS)[0];
												nextList[idx] = { kind: k, itemId: defaultItem ?? "", quantity: item.quantity };
												setMission({ ...mission, starterItems: nextList });
											}}
											className="rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
										>
											<option value="switch">switch</option>
											<option value="lamp_base">lamp_base</option>
											<option value="outlet">outlet</option>
											<option value="appliance">appliance</option>
											<option value="bulb">bulb</option>
										</select>
										<select
											value={item.itemId}
											onChange={(e) => {
												const nextList = structuredClone(mission.starterItems ?? []);
												nextList[idx].itemId = e.target.value;
												setMission({ ...mission, starterItems: nextList });
											}}
											className="min-w-0 flex-1 rounded border border-stone-600 bg-stone-900 px-1.5 py-1 text-stone-100"
										>
											{partIds.map((pid) => (
												<option key={pid} value={pid}>
													{pid}
												</option>
											))}
										</select>
										<input
											type="number"
											min={1}
											max={20}
											value={item.quantity}
											onChange={(e) => {
												const nextList = structuredClone(mission.starterItems ?? []);
												nextList[idx].quantity = Math.max(1, Number(e.target.value) || 1);
												setMission({ ...mission, starterItems: nextList });
											}}
											className="w-12 rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
										/>
										<button
											type="button"
											onClick={() =>
												setMission({
													...mission,
													starterItems: (mission.starterItems ?? []).filter((_, i) => i !== idx),
												})
											}
											className="text-rose-400 hover:text-rose-300"
										>
											<Trash2 className="h-3.5 w-3.5" />
										</button>
									</div>
								);
							})}
						</div>
					</div>
				</div>

				{/* Right Column: Mission Tasks */}
				<div className="space-y-3 rounded-lg border border-stone-700 bg-[#10141b] p-4 lg:col-span-7">
					<div className="flex items-center justify-between">
						<h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
							Work Order Tasks ({mission.tasks.length})
						</h3>
						<button
							type="button"
							data-testid="btn-add-mission-task"
							onClick={handleAddTask}
							className="inline-flex items-center gap-1 rounded bg-sky-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-600"
						>
							<Plus className="h-3.5 w-3.5" />
							<span>Add Task</span>
						</button>
					</div>

					<div className="space-y-2.5">
						{mission.tasks.map((task, idx) => {
							const updateTask = (patch: Partial<ElectricalCatalogTypes.MissionTaskDefinition>) => {
								setMission((prev) => {
									const next = structuredClone(prev);
									Object.assign(next.tasks[idx], patch);
									return next;
								});
							};

							return (
								<div key={idx} className="space-y-2 rounded-lg border border-stone-700/80 bg-[#0b0e14] p-3 text-xs">
									<div className="flex items-center justify-between gap-2">
										<span className="font-mono text-[11px] font-bold text-amber-300">
											Task #{idx + 1} · {task.id}
										</span>
										<button
											type="button"
											onClick={() =>
												setMission({
													...mission,
													tasks: mission.tasks.filter((_, i) => i !== idx),
												})
											}
											className="text-rose-400 hover:text-rose-300"
										>
											<Trash2 className="h-3.5 w-3.5" />
										</button>
									</div>

									<div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
										<label className="text-[11px] text-stone-400">
											Task ID
											<input
												type="text"
												value={task.id}
												onChange={(e) => updateTask({ id: e.target.value })}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 font-mono text-stone-100"
											/>
										</label>
										<label className="text-[11px] text-stone-400">
											Room
											<input
												type="text"
												list="mission-room-hints"
												value={task.room}
												onChange={(e) => updateTask({ room: e.target.value })}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
											/>
										</label>
										<label className="text-[11px] text-stone-400">
											Title
											<input
												type="text"
												value={task.title}
												onChange={(e) => updateTask({ title: e.target.value })}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
											/>
										</label>
									</div>

									<label className="block text-[11px] text-stone-400">
										Description
										<input
											type="text"
											value={task.description}
											onChange={(e) => updateTask({ description: e.target.value })}
											className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
										/>
									</label>

									<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
										<label className="text-[11px] text-stone-400">
											Switch IDs (csv)
											<input
												type="text"
												value={(task.requiredSwitchTypes ?? []).join(",")}
												onChange={(e) => {
													const arr = e.target.value
														.split(",")
														.map((s) => s.trim())
														.filter(Boolean);
													updateTask({ requiredSwitchTypes: arr.length ? arr : undefined });
												}}
												placeholder="type1_spst"
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
											/>
										</label>
										<label className="text-[11px] text-stone-400">
											Lamp IDs (csv)
											<input
												type="text"
												value={(task.requiredLampTypes ?? []).join(",")}
												onChange={(e) => {
													const arr = e.target.value
														.split(",")
														.map((s) => s.trim())
														.filter(Boolean);
													updateTask({ requiredLampTypes: arr.length ? arr : undefined });
												}}
												placeholder="fixed_brass"
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
											/>
										</label>
										<label className="text-[11px] text-stone-400">
											Outlet IDs (csv)
											<input
												type="text"
												value={(task.requiredOutletTypes ?? []).join(",")}
												onChange={(e) => {
													const arr = e.target.value
														.split(",")
														.map((s) => s.trim())
														.filter(Boolean);
													updateTask({ requiredOutletTypes: arr.length ? arr : undefined });
												}}
												placeholder="outlet_double"
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
											/>
										</label>
										<label className="text-[11px] text-stone-400">
											Appliance IDs (csv)
											<input
												type="text"
												value={(task.requiredApplianceTypes ?? []).join(",")}
												onChange={(e) => {
													const arr = e.target.value
														.split(",")
														.map((s) => s.trim())
														.filter(Boolean);
													updateTask({ requiredApplianceTypes: arr.length ? arr : undefined });
												}}
												placeholder="radiator_electric"
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1.5 py-1 font-mono text-stone-100"
											/>
										</label>
									</div>

									<div className="flex flex-wrap gap-4 pt-1 text-[11px] text-stone-300">
										<label className="flex items-center gap-1.5">
											<input
												type="checkbox"
												checked={Boolean(task.requireTwoWayToggle)}
												onChange={(e) => updateTask({ requireTwoWayToggle: e.target.checked })}
												className="h-3.5 w-3.5 accent-amber-500"
											/>
											<span>Require 2-Way Toggle</span>
										</label>
										<label className="flex items-center gap-1.5">
											<input
												type="checkbox"
												checked={Boolean(task.requireGroundedOutlet)}
												onChange={(e) => updateTask({ requireGroundedOutlet: e.target.checked })}
												className="h-3.5 w-3.5 accent-amber-500"
											/>
											<span>Require Grounded PE</span>
										</label>
										<label className="flex items-center gap-1.5">
											<input
												type="checkbox"
												checked={Boolean(task.isGrandmaInspection)}
												onChange={(e) => updateTask({ isGrandmaInspection: e.target.checked })}
												className="h-3.5 w-3.5 accent-amber-500"
											/>
											<span>Grandma Inspection Gate</span>
										</label>
									</div>
								</div>
							);
						})}
					</div>

					<datalist id="mission-room-hints">
						{houseRooms.map((r) => (
							<option key={r.id} value={r.id} />
						))}
					</datalist>
				</div>
			</div>

			{exportJson !== null && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
					<div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-xl border border-stone-700 bg-[#151a22] p-4 text-stone-100 shadow-2xl">
						<div className="flex items-center justify-between pb-2">
							<h3 className="text-sm font-bold">Exported Mission JSON ({mission.missionId})</h3>
							<button
								type="button"
								onClick={() => setExportJson(null)}
								className="rounded bg-stone-800 px-2.5 py-1 text-xs hover:bg-stone-700"
							>
								Close
							</button>
						</div>
						<textarea
							readOnly
							value={exportJson}
							className="h-80 w-full rounded border border-stone-700 bg-[#0b0e13] p-2 font-mono text-[11px] text-emerald-300"
						/>
					</div>
				</div>
			)}
		</div>
	);
};
