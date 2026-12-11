import React, { useEffect, useState } from "react";
import { HouseLoaderTypes } from "../simulation/HouseLoaderTypes";
import { DeveloperContentStore } from "../simulation/DeveloperContentStore";
import { KeybindManager } from "../input/KeybindManager";
import { HouseGeometryEditor } from "./editor/HouseGeometryEditor";
import { PartAssetEditor } from "./editor/PartAssetEditor";
import { MissionEditorPanel } from "./editor/MissionEditorPanel";
import { SubroutineEditorPanel } from "./editor/SubroutineEditorPanel";
import { Building2, ClipboardList, Cpu, Keyboard, Navigation, Trash2, Workflow, X } from "lucide-react";

export interface DeveloperEditorModalProps {
	activeHouseId: string;
	onHouseSaved: (bundle: HouseLoaderTypes.LoadedHouseBundle) => void;
	onPartSaved: (partId: string) => void;
	onMissionSaved: (missionId: string) => void;
	onRoutineSaved?: (routineId: string) => void;
	onPlaytestMission: (missionId: string) => void;
	onClearCustomContent: () => void;
	onClose: () => void;
}

export const DeveloperEditorModal: React.FC<DeveloperEditorModalProps> = ({
	activeHouseId,
	onHouseSaved,
	onPartSaved,
	onMissionSaved,
	onRoutineSaved,
	onPlaytestMission,
	onClearCustomContent,
	onClose,
}) => {
	const [workspace, setWorkspace] = useState<"house" | "navmesh" | "parts" | "missions" | "routines">("house");
	const [activeKeybindGroup, setActiveKeybindGroup] = useState(() => KeybindManager.getActiveGroupId());
	const summary = DeveloperContentStore.getSummary();

	useEffect(() => {
		if (workspace === "missions" || workspace === "routines") {
			KeybindManager.setActiveGroup("mission_editor");
		} else if (workspace === "parts") {
			KeybindManager.setActiveGroup("part_editor");
		} else {
			KeybindManager.setActiveGroup("house_editor");
		}
		setActiveKeybindGroup(KeybindManager.getActiveGroupId());
		return KeybindManager.subscribe(() => {
			setActiveKeybindGroup(KeybindManager.getActiveGroupId());
		});
	}, [workspace]);

	return (
		<div
			data-testid="developer-editor-modal"
			className="fixed inset-0 z-50 flex flex-col bg-[#0b0e13] text-stone-100"
			role="dialog"
			aria-modal="true"
			aria-label="Developer Editor"
		>
			{/* Header Bar */}
			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-700 bg-[#121720] px-5 py-3">
				<div className="flex flex-wrap items-center gap-3">
					<div>
						<h2 className="text-base font-extrabold tracking-tight text-stone-100">
							Developer Studio &amp; World Editor
						</h2>
						<p className="text-[11px] text-stone-400">
							Custom Saved: {summary.houseCount} Houses · {summary.partCount} Parts · {summary.missionCount} Missions · {summary.routineCount} Routines
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-1.5 border-l border-stone-700 pl-3">
						<button
							type="button"
							data-testid="dev-tab-house"
							onClick={() => setWorkspace("house")}
							className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
								workspace === "house"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<Building2 className="h-3.5 w-3.5" />
							<span>House &amp; Colliders</span>
						</button>
						<button
							type="button"
							data-testid="dev-tab-navmesh"
							onClick={() => setWorkspace("navmesh")}
							className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
								workspace === "navmesh"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<Navigation className="h-3.5 w-3.5" />
							<span>NavMesh</span>
						</button>
						<button
							type="button"
							data-testid="dev-tab-parts"
							onClick={() => setWorkspace("parts")}
							className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
								workspace === "parts"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<Cpu className="h-3.5 w-3.5" />
							<span>Asset / Part &amp; Subparts</span>
						</button>
						<button
							type="button"
							data-testid="dev-tab-missions"
							onClick={() => setWorkspace("missions")}
							className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
								workspace === "missions"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<ClipboardList className="h-3.5 w-3.5" />
							<span>Mission Editor</span>
						</button>
						<button
							type="button"
							data-testid="dev-tab-routines"
							onClick={() => setWorkspace("routines")}
							className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
								workspace === "routines"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<Workflow className="h-3.5 w-3.5" />
							<span>Subroutines</span>
						</button>
					</div>
				</div>

				<div className="flex items-center gap-2">
					<div
						className="hidden sm:inline-flex items-center gap-1.5 rounded border border-sky-500/40 bg-sky-950/50 px-2.5 py-1 font-mono text-[10px] text-sky-200"
						title="Single active keybind group; open Settings [O] -> Keybinds to inspect layers & rebind"
					>
						<Keyboard className="h-3 w-3 text-sky-400" />
						<span>Keybind Group: {activeKeybindGroup}</span>
					</div>
					{(summary.houseCount > 0 ||
						summary.partCount > 0 ||
						summary.missionCount > 0 ||
						summary.routineCount > 0) && (
						<button
							type="button"
							onClick={onClearCustomContent}
							className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-950/70 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900"
							title="Reset custom local edits"
						>
							<Trash2 className="h-3.5 w-3.5" />
							<span>Reset Custom</span>
						</button>
					)}
					<button
						type="button"
						data-testid="dev-editor-close"
						onClick={onClose}
						className="inline-flex items-center gap-1.5 rounded-lg border border-stone-600 bg-stone-800 px-3.5 py-1.5 text-xs font-semibold text-stone-100 hover:bg-stone-700"
					>
						<X className="h-4 w-4" />
						<span>Close [Esc]</span>
					</button>
				</div>
			</div>

			{/* Active Workspace */}
			<div className="min-h-0 flex-1 p-4">
				{(workspace === "house" || workspace === "navmesh") && (
					<HouseGeometryEditor
						mode={workspace}
						initialHouseId={activeHouseId}
						onHouseSaved={onHouseSaved}
					/>
				)}
				{workspace === "parts" && (
					<PartAssetEditor onPartSaved={onPartSaved} />
				)}
				{workspace === "missions" && (
					<MissionEditorPanel
						onMissionSaved={onMissionSaved}
						onPlaytestMission={onPlaytestMission}
					/>
				)}
				{workspace === "routines" && (
					<SubroutineEditorPanel onRoutineSaved={onRoutineSaved} />
				)}
			</div>
		</div>
	);
};
