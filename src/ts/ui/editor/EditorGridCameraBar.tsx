import React from "react";
import { EditorCoreTypes } from "../../editor/EditorCoreTypes";
import { BoxSelect, Compass, Crosshair, Grid, Keyboard, Magnet, MousePointer } from "lucide-react";

export interface EditorGridCameraBarProps {
	gridConfig: EditorCoreTypes.EditorGridConfig;
	gridPresets: EditorCoreTypes.EditorGridPreset[];
	cameraState: EditorCoreTypes.EditorCameraState;
	selectionMode: EditorCoreTypes.EditorSelectionMode;
	axisConstraint: EditorCoreTypes.EditorAxisConstraint;
	activeKeybindGroup: string;
	activeKeybindLayers: string[];
	onChangeGridConfig: (next: EditorCoreTypes.EditorGridConfig) => void;
	onChangeCameraState: (next: EditorCoreTypes.EditorCameraState) => void;
	onSnapCameraView: (preset: EditorCoreTypes.EditorCameraViewPreset) => void;
	onSetPivotToSelection: () => void;
	onResetPivot: () => void;
	onChangeSelectionMode: (mode: EditorCoreTypes.EditorSelectionMode) => void;
	onChangeAxisConstraint: (axis: EditorCoreTypes.EditorAxisConstraint) => void;
}

export const EditorGridCameraBar: React.FC<EditorGridCameraBarProps> = ({
	gridConfig,
	gridPresets,
	cameraState,
	selectionMode,
	axisConstraint,
	activeKeybindGroup,
	activeKeybindLayers,
	onChangeGridConfig,
	onChangeCameraState,
	onSnapCameraView,
	onSetPivotToSelection,
	onResetPivot,
	onChangeSelectionMode,
	onChangeAxisConstraint,
}) => {
	return (
		<div className="flex flex-wrap items-center gap-1 rounded border border-stone-700 bg-[#10141b] px-1.5 py-0.5 text-[10px]">
			{/* Selection Mode */}
			<div className="flex items-center gap-0.5 rounded border border-stone-700 bg-[#0b0e14] p-0.5">
					<button
						type="button"
						data-testid="btn-sel-click"
						onClick={() => onChangeSelectionMode("click")}
						className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold ${
							selectionMode === "click"
								? "bg-amber-500 text-stone-950"
								: "text-stone-300 hover:bg-stone-800"
						}`}
						title="Click select (Ctrl/Shift multi)"
					>
						<MousePointer className="h-3 w-3" />
						<span>Pick</span>
					</button>
					<button
						type="button"
						data-testid="btn-sel-marquee"
						onClick={() => onChangeSelectionMode("marquee")}
						className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold ${
							selectionMode === "marquee"
								? "bg-sky-500 text-stone-950"
								: "text-stone-300 hover:bg-stone-800"
						}`}
						title="Box Marquee drag selection [B]"
					>
						<BoxSelect className="h-3 w-3" />
						<span>Box [B]</span>
					</button>
				</div>

				{/* Axis Lock */}
				<div className="flex items-center gap-0.5 rounded border border-stone-700 bg-[#0b0e14] p-0.5">
					<span className="px-1 text-[9px] font-bold uppercase text-stone-400">Axis</span>
					{(["free", "X", "Y", "Z"] as const).map((ax) => (
						<button
							key={ax}
							type="button"
							data-testid={`btn-axis-${ax}`}
							onClick={() => onChangeAxisConstraint(ax)}
							className={`rounded px-1.5 py-0.5 font-mono font-bold ${
								axisConstraint === ax
									? ax === "X"
										? "bg-red-500 text-white"
										: ax === "Y"
											? "bg-emerald-500 text-stone-950"
											: ax === "Z"
												? "bg-blue-500 text-white"
												: "bg-amber-500 text-stone-950"
									: "text-stone-300 hover:bg-stone-800"
							}`}
						>
							{ax === "free" ? "Free" : ax}
						</button>
					))}
				</div>

				{/* Grid Controls */}
				<div className="flex items-center gap-1 border-l border-stone-700 pl-1">
					<button
						type="button"
						data-testid="btn-toggle-grid"
						onClick={() => onChangeGridConfig({ ...gridConfig, enabled: !gridConfig.enabled })}
						className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-semibold ${
							gridConfig.enabled
								? "border-sky-500/60 bg-sky-950/60 text-sky-200"
								: "border-stone-700 bg-stone-900 text-stone-400"
						}`}
						title="Toggle Grid [\]"
					>
						<Grid className="h-3 w-3" />
						<span>Grid</span>
					</button>

					<select
						data-testid="grid-preset-select"
						value={gridConfig.enabled ? gridConfig.presetId : "off"}
						onChange={(e) => {
							const id = e.target.value;
							if (id === "off") {
								onChangeGridConfig({ ...gridConfig, enabled: false, presetId: "off" });
								return;
							}
							const preset = gridPresets.find((p) => p.id === id);
							if (preset) {
								onChangeGridConfig({
									...gridConfig,
									enabled: true,
									presetId: preset.id,
									spacing: preset.spacing,
									size: preset.size,
								});
							}
						}}
						className="rounded border border-stone-700 bg-stone-900 px-1 py-0.5 text-stone-100"
					>
						{gridPresets.map((p) => (
							<option key={p.id} value={p.id}>
								{p.label}
							</option>
						))}
					</select>

					<select
						data-testid="grid-plane-select"
						value={gridConfig.plane}
						onChange={(e) =>
							onChangeGridConfig({
								...gridConfig,
								plane: e.target.value as EditorCoreTypes.EditorGridPlane,
							})
						}
						className="rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-stone-100"
						title="Grid orientation plane"
					>
						<option value="xz">XZ Floor</option>
						<option value="xy">XY Front</option>
						<option value="yz">YZ Side</option>
					</select>

					<button
						type="button"
						data-testid="btn-toggle-snap"
						onClick={() =>
							onChangeGridConfig({ ...gridConfig, snapEnabled: !gridConfig.snapEnabled })
						}
						className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-semibold ${
							gridConfig.snapEnabled
								? "border-emerald-500/70 bg-emerald-950/70 text-emerald-200"
								: "border-stone-700 bg-stone-900 text-stone-400"
						}`}
						title="Snap transforms to grid spacing [N]"
					>
						<Magnet className="h-3 w-3" />
						<span>Snap {gridConfig.snapEnabled ? `${gridConfig.spacing}m` : "Off"}</span>
					</button>
				</div>

				{/* Camera Navigation Mode */}
				<div className="flex items-center gap-1 border-l border-stone-700 pl-1">
					<Compass className="h-3 w-3 text-amber-400" />
					<select
						data-testid="camera-mode-select"
						value={cameraState.mode}
						onChange={(e) =>
							onChangeCameraState({
								...cameraState,
								mode: e.target.value as EditorCoreTypes.EditorCameraMode,
							})
						}
						className="rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-semibold text-stone-100"
					>
						<option value="orbit_fixed">Fixed Orbit</option>
						<option value="orbit_target">Target Orbit</option>
						<option value="fly_wasd">WASD Fly</option>
					</select>

					<div className="flex items-center gap-0.5 rounded border border-stone-700 bg-[#0b0e14] p-0.5">
						{(
							[
								["persp", "Persp"],
								["top", "Top"],
								["front", "Front"],
								["side", "Side"],
							] as const
						).map(([vp, lbl]) => (
							<button
								key={vp}
								type="button"
								data-testid={`btn-cam-view-${vp}`}
								onClick={() => onSnapCameraView(vp)}
								className="rounded px-1 py-0.5 text-[10px] font-semibold text-stone-300 hover:bg-stone-800 hover:text-amber-300"
							>
								{lbl}
							</button>
						))}
					</div>
				</div>

				{/* Fixed Orbit Origin Coordinates + Active Keybind Status */}
				<div className="flex flex-wrap items-center gap-1 border-l border-stone-700 pl-1">
					<span className="font-semibold text-stone-400">
						{cameraState.mode === "orbit_fixed" ? "Pivot:" : "Origin:"}
					</span>
					{(["X", "Y", "Z"] as const).map((lbl, idx) => (
						<label key={lbl} className="inline-flex items-center gap-0.5 font-mono text-[10px] text-stone-300">
							<span>{lbl}</span>
							<input
								type="number"
								step={0.25}
								value={cameraState.fixedOrigin[idx]}
								onChange={(e) => {
									const nextOrigin: [number, number, number] = [...cameraState.fixedOrigin] as [
										number,
										number,
										number,
									];
									nextOrigin[idx] = Number(e.target.value) || 0;
									onChangeCameraState({ ...cameraState, fixedOrigin: nextOrigin });
								}}
								className="w-10 rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
							/>
						</label>
					))}
					<button
						type="button"
						data-testid="btn-pivot-to-sel"
						onClick={onSetPivotToSelection}
						className="inline-flex items-center gap-0.5 rounded border border-stone-700 bg-stone-800 px-1 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-stone-700"
						title="Move orbit origin to current selection"
					>
						<Crosshair className="h-3 w-3" />
						<span>Sel</span>
					</button>
					<button
						type="button"
						onClick={onResetPivot}
						className="rounded border border-stone-700 bg-stone-800 px-1 py-0.5 text-[10px] text-stone-300 hover:bg-stone-700"
						title="Reset orbit pivot to default"
					>
						Reset
					</button>
					<label className="inline-flex items-center gap-1 text-[10px] text-stone-300 cursor-pointer">
						<input
							type="checkbox"
							checked={cameraState.showOriginGizmo}
							onChange={(e) =>
								onChangeCameraState({ ...cameraState, showOriginGizmo: e.target.checked })
							}
							className="h-3 w-3 accent-amber-500"
						/>
						<span>Gizmo</span>
					</label>
				</div>

				<div
					data-testid="editor-keybind-status"
					className="ml-auto hidden 2xl:flex items-center gap-1 font-mono text-[10px] text-stone-400"
					title={`${activeKeybindGroup} · ${activeKeybindLayers.join(" > ")}`}
				>
					<Keyboard className="h-3 w-3 text-amber-400" />
					<strong className="text-amber-300">{activeKeybindGroup}</strong>
					<span>·</span>
					<span className="max-w-[160px] truncate text-sky-300">
						{activeKeybindLayers.join(" > ")}
					</span>
				</div>
		</div>
	);
};
