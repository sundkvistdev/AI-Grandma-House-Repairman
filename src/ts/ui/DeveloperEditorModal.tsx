import React, { useEffect, useMemo, useRef, useState } from "react";
import { HouseLoaderTypes } from "../simulation/HouseLoaderTypes";
import { DeveloperContentStore } from "../simulation/DeveloperContentStore";
import { ElectricalCatalog } from "../simulation/ElectricalCatalog";
import { IndexedDbContentStore } from "../storage/IndexedDbContentStore";
import { ZipArchiveCodec } from "../storage/ZipArchiveCodec";
import { KeybindManager } from "../input/KeybindManager";
import { HouseGeometryEditor } from "./editor/HouseGeometryEditor";
import { PartAssetEditor } from "./editor/PartAssetEditor";
import { MissionEditorPanel } from "./editor/MissionEditorPanel";
import { SubroutineEditorPanel } from "./editor/SubroutineEditorPanel";
import {
	Archive,
	Building2,
	ClipboardList,
	Cpu,
	Database,
	Download,
	Keyboard,
	Navigation,
	Trash2,
	Upload,
	Workflow,
	X,
} from "lucide-react";

export interface DeveloperEditorModalProps {
	activeHouseId: string;
	onHouseSaved: (bundle: HouseLoaderTypes.LoadedHouseBundle) => void;
	onPartSaved: (partId: string) => void;
	onMissionSaved: (missionId: string) => void;
	onRoutineSaved?: (routineId: string) => void;
	onBundleImported?: () => void;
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
	onBundleImported,
	onPlaytestMission,
	onClearCustomContent,
	onClose,
}) => {
	const [workspace, setWorkspace] = useState<"house" | "navmesh" | "parts" | "missions" | "routines">("house");
	const [activeKeybindGroup, setActiveKeybindGroup] = useState(() => KeybindManager.getActiveGroupId());
	const [idbStatus, setIdbStatus] = useState(() => IndexedDbContentStore.getStatus());
	const [revision, setRevision] = useState(0);
	const [resetKey, setResetKey] = useState(0);
	const [zipStatus, setZipStatus] = useState<string | null>(null);
	const zipInputRef = useRef<HTMLInputElement | null>(null);

	const summary = useMemo(() => {
		void revision;
		return DeveloperContentStore.getSummary();
	}, [revision]);

	const bakeTotals = useMemo(() => {
		void revision;
		const stats = ElectricalCatalog.getStartupBakeStats();
		let bakedElements = 0;
		let totalTris = 0;
		for (const st of stats) {
			bakedElements += st.bakedElementCount;
			totalTris += st.triangleCount;
		}
		return {
			partCount: stats.length,
			bakedElements,
			totalTris,
		};
	}, [revision]);

	useEffect(() => {
		return IndexedDbContentStore.subscribe(() => {
			setIdbStatus(IndexedDbContentStore.getStatus());
			setRevision((r) => r + 1);
		});
	}, []);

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

	const handleExportZip = () => {
		try {
			const bundle = DeveloperContentStore.loadBundle();
			const bakedObjs = ElectricalCatalog.exportAllBakedObjs();
			const bytes = ZipArchiveCodec.exportBundleToZipBytes(bundle, bakedObjs);
			const copy = new Uint8Array(bytes.byteLength);
			copy.set(bytes);
			const blob = new Blob([copy], { type: "application/zip" });
			const url = URL.createObjectURL(blob);
			const link = document.createElement("a");
			link.href = url;
			link.download = `grandma-studio-bundle-${new Date().toISOString().slice(0, 10)}.zip`;
			document.body.appendChild(link);
			link.click();
			document.body.removeChild(link);
			window.setTimeout(() => URL.revokeObjectURL(url), 1000);
			setZipStatus(
				`Exported ZIP (${Object.keys(bakedObjs).length} baked OBJs, ${summary.partCount} custom parts, ${summary.houseCount} houses, ${summary.routineCount} routines).`,
			);
		} catch (err) {
			setZipStatus(`ZIP export failed: ${err instanceof Error ? err.message : "unknown error"}`);
		}
	};

	const handleImportZipFile = async (file: File | null) => {
		if (!file) return;
		try {
			const buffer = await file.arrayBuffer();
			const res = ZipArchiveCodec.importBundleFromZipBytes(
				new Uint8Array(buffer),
				DeveloperContentStore.loadBundle(),
			);
			if (!res.ok) {
				setZipStatus(`ZIP import failed: ${res.warnings.join("; ") || "invalid archive"}`);
				return;
			}
			DeveloperContentStore.saveBundle(res.bundle);
			ElectricalCatalog.reloadRegistry();
			setRevision((r) => r + 1);
			setResetKey((k) => k + 1);
			onBundleImported?.();
			setZipStatus(
				`Imported ZIP: ${res.importedParts} parts, ${res.importedHouses} houses, ${res.importedMissions} missions, ${res.importedRoutines} routines, ${res.importedBakedObjs} OBJs.`,
			);
		} catch (err) {
			setZipStatus(`ZIP import error: ${err instanceof Error ? err.message : "read error"}`);
		} finally {
			if (zipInputRef.current) {
				zipInputRef.current.value = "";
			}
		}
	};

	const kbStored = (idbStatus.storageBytesApprox / 1024).toFixed(1);

	return (
		<div
			data-testid="developer-editor-modal"
			className="fixed inset-0 z-50 flex flex-col bg-[#0b0e13] text-stone-100"
			role="dialog"
			aria-modal="true"
			aria-label="Developer Editor"
		>
			{/* Header Bar */}
			<div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-stone-700 bg-[#121720] px-2.5 py-1">
				<div className="flex flex-wrap items-center gap-2">
					<div className="flex items-baseline gap-2">
						<h2 className="text-xs font-extrabold tracking-tight text-stone-100">
							Developer Studio
						</h2>
						<span className="hidden 2xl:inline text-[10px] text-stone-400">
							{summary.houseCount}H · {summary.partCount}P · {summary.missionCount}M ·{" "}
							{summary.routineCount}R · {bakeTotals.bakedElements} OBJ ({bakeTotals.totalTris}t)
						</span>
					</div>

					<div className="flex flex-wrap items-center gap-1 border-l border-stone-700 pl-2">
						<button
							type="button"
							data-testid="dev-tab-house"
							onClick={() => setWorkspace("house")}
							className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
								workspace === "house"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<Building2 className="h-3 w-3" />
							<span>House &amp; Props</span>
						</button>
						<button
							type="button"
							data-testid="dev-tab-navmesh"
							onClick={() => setWorkspace("navmesh")}
							className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
								workspace === "navmesh"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<Navigation className="h-3 w-3" />
							<span>NavMesh</span>
						</button>
						<button
							type="button"
							data-testid="dev-tab-parts"
							onClick={() => setWorkspace("parts")}
							className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
								workspace === "parts"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<Cpu className="h-3 w-3" />
							<span>Parts &amp; CSG</span>
						</button>
						<button
							type="button"
							data-testid="dev-tab-missions"
							onClick={() => setWorkspace("missions")}
							className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
								workspace === "missions"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<ClipboardList className="h-3 w-3" />
							<span>Missions</span>
						</button>
						<button
							type="button"
							data-testid="dev-tab-routines"
							onClick={() => setWorkspace("routines")}
							className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
								workspace === "routines"
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							<Workflow className="h-3 w-3" />
							<span>Subroutines</span>
						</button>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-1.5">
					<div
						data-testid="dev-idb-status"
						className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 font-mono text-[10px] text-emerald-200"
						title={`IndexedDB storage (${summary.houseCount} Houses, ${summary.partCount} Parts, ${summary.missionCount} Missions, ${summary.routineCount} Routines, ${bakeTotals.bakedElements} Baked Meshes / ${bakeTotals.totalTris} tris)`}
					>
						<Database className="h-3 w-3 text-emerald-400" />
						<span>
							{idbStatus.supported
								? idbStatus.hydrated
									? `IDB · ${kbStored} KB`
									: "IDB..."
								: "Memory/LS"}
						</span>
					</div>

					<button
						type="button"
						data-testid="dev-export-zip-btn"
						onClick={handleExportZip}
						className="inline-flex items-center gap-1 rounded border border-indigo-500/50 bg-indigo-950/70 px-2 py-1 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-900"
						title="Export custom parts, houses, missions, routines, and baked .obj meshes to ZIP"
					>
						<Archive className="h-3 w-3" />
						<Download className="h-3 w-3" />
						<span>Export ZIP</span>
					</button>

					<input
						ref={zipInputRef}
						type="file"
						accept=".zip,application/zip"
						data-testid="dev-import-zip-input"
						className="hidden"
						onChange={(e) => {
							void handleImportZipFile(e.target.files?.[0] ?? null);
						}}
					/>
					<button
						type="button"
						data-testid="dev-import-zip-btn"
						onClick={() => zipInputRef.current?.click()}
						className="inline-flex items-center gap-1 rounded border border-teal-500/50 bg-teal-950/70 px-2 py-1 text-[11px] font-semibold text-teal-200 hover:bg-teal-900"
						title="Import studio bundle archive (.zip)"
					>
						<Upload className="h-3 w-3" />
						<span>Import ZIP</span>
					</button>

					<div
						className="hidden 2xl:inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-950/50 px-2 py-0.5 font-mono text-[10px] text-sky-200"
						title="Single active keybind group; open Settings [O] -> Keybinds to inspect layers & rebind"
					>
						<Keyboard className="h-3 w-3 text-sky-400" />
						<span>{activeKeybindGroup}</span>
					</div>

					{(summary.houseCount > 0 ||
						summary.partCount > 0 ||
						summary.missionCount > 0 ||
						summary.routineCount > 0 ||
						(summary.bakedObjCount ?? 0) > 0) && (
						<button
							type="button"
							onClick={() => {
								onClearCustomContent();
								setRevision((r) => r + 1);
								setResetKey((k) => k + 1);
								setZipStatus("Cleared custom IndexedDB/local content.");
							}}
							className="inline-flex items-center gap-1 rounded border border-rose-500/50 bg-rose-950/70 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900"
							title="Reset custom local edits"
						>
							<Trash2 className="h-3 w-3" />
							<span>Reset</span>
						</button>
					)}
					<button
						type="button"
						data-testid="dev-editor-close"
						onClick={onClose}
						className="inline-flex items-center gap-1 rounded border border-stone-600 bg-stone-800 px-2.5 py-1 text-[11px] font-semibold text-stone-100 hover:bg-stone-700"
					>
						<X className="h-3.5 w-3.5" />
						<span>Close [Esc]</span>
					</button>
				</div>
			</div>

			{zipStatus && (
				<div
					data-testid="dev-zip-status"
					className="flex items-center justify-between border-b border-indigo-500/40 bg-indigo-950/60 px-3 py-1 text-[11px] text-indigo-100"
				>
					<span>{zipStatus}</span>
					<button
						type="button"
						onClick={() => setZipStatus(null)}
						className="rounded px-1.5 py-0.5 text-[10px] text-indigo-300 hover:bg-indigo-900"
					>
						Dismiss
					</button>
				</div>
			)}

			{/* Active Workspace */}
			<div className="min-h-0 flex-1 p-1.5">
				{(workspace === "house" || workspace === "navmesh") && (
					<HouseGeometryEditor
						key={`house_${resetKey}`}
						mode={workspace}
						initialHouseId={activeHouseId}
						onHouseSaved={(b) => {
							setRevision((r) => r + 1);
							onHouseSaved(b);
						}}
					/>
				)}
				{workspace === "parts" && (
					<PartAssetEditor
						key={`parts_${resetKey}`}
						onPartSaved={(id) => {
							setRevision((r) => r + 1);
							onPartSaved(id);
						}}
					/>
				)}
				{workspace === "missions" && (
					<MissionEditorPanel
						key={`missions_${resetKey}`}
						onMissionSaved={(id) => {
							setRevision((r) => r + 1);
							onMissionSaved(id);
						}}
						onPlaytestMission={onPlaytestMission}
					/>
				)}
				{workspace === "routines" && (
					<SubroutineEditorPanel
						key={`routines_${resetKey}`}
						onRoutineSaved={(id) => {
							setRevision((r) => r + 1);
							onRoutineSaved?.(id);
						}}
					/>
				)}
			</div>
		</div>
	);
};
