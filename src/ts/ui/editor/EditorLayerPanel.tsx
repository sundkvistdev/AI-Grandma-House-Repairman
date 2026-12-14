import React, { useState } from "react";
import { EditorCoreTypes } from "../../editor/EditorCoreTypes";
import { CheckSquare, Eye, EyeOff, Layers, Lock, Pencil, Plus, Target, Trash2, Unlock } from "lucide-react";

export interface EditorLayerPanelProps {
	layers: EditorCoreTypes.EditorLayerDef[];
	activeLayerId: string;
	limitSelectionToActiveLayer: boolean;
	itemCountsByLayer: Record<string, number>;
	selectedCount: number;
	onSelectActiveLayer: (layerId: string) => void;
	onToggleLimitToActiveLayer: (limit: boolean) => void;
	onToggleLayerVisible: (layerId: string) => void;
	onToggleLayerLocked: (layerId: string) => void;
	onCreateLayer: (idInput: string, labelInput: string) => void;
	onEditLayer: (
		layerId: string,
		patch: Partial<Pick<EditorCoreTypes.EditorLayerDef, "id" | "label" | "color">>,
	) => { error?: string };
	onDeleteLayer: (layerId: string) => void;
	onAssignSelectedToLayer: (layerId: string) => void;
	onSelectAllInLayer: (layerId: string) => void;
}

export const EditorLayerPanel: React.FC<EditorLayerPanelProps> = ({
	layers,
	activeLayerId,
	limitSelectionToActiveLayer,
	itemCountsByLayer,
	selectedCount,
	onSelectActiveLayer,
	onToggleLimitToActiveLayer,
	onToggleLayerVisible,
	onToggleLayerLocked,
	onCreateLayer,
	onEditLayer,
	onDeleteLayer,
	onAssignSelectedToLayer,
	onSelectAllInLayer,
}) => {
	const [newId, setNewId] = useState<string>("");
	const [newLabel, setNewLabel] = useState<string>("");
	const [editingId, setEditingId] = useState<string | null>(null);
	const [draftId, setDraftId] = useState<string>("");
	const [draftLabel, setDraftLabel] = useState<string>("");
	const [draftColor, setDraftColor] = useState<string>("#f59e0b");
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const beginEdit = (layer: EditorCoreTypes.EditorLayerDef) => {
		setEditingId(layer.id);
		setDraftId(layer.id);
		setDraftLabel(layer.label);
		setDraftColor(layer.color);
		setErrorMsg(null);
	};

	const commitEdit = (origId: string) => {
		const res = onEditLayer(origId, {
			id: draftId,
			label: draftLabel.trim() || draftId,
			color: draftColor,
		});
		if (res.error) {
			setErrorMsg(res.error);
			return;
		}
		setEditingId(null);
		setErrorMsg(null);
	};

	return (
		<div className="flex flex-col gap-1 text-xs">
			{/* Layer Selection Constraint & Quick Actions */}
			<div className="flex flex-wrap items-center justify-between gap-1.5 rounded border border-stone-700/80 bg-[#0b0e14] p-1.5">
				<label className="flex items-center gap-1.5 font-medium text-stone-200 cursor-pointer text-[11px]">
					<input
						type="checkbox"
						data-testid="toggle-limit-active-layer"
						checked={limitSelectionToActiveLayer}
						onChange={(e) => onToggleLimitToActiveLayer(e.target.checked)}
						className="h-3 w-3 accent-amber-500"
					/>
					<Layers className="h-3 w-3 text-amber-400" />
					<span>Limit Selection to Active Layer [L]</span>
				</label>

				{selectedCount > 0 && (
					<button
						type="button"
						data-testid="btn-assign-selected-layer"
						onClick={() => onAssignSelectedToLayer(activeLayerId)}
						className="rounded border border-sky-500/50 bg-sky-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-900"
					>
						Move {selectedCount} Sel → {activeLayerId}
					</button>
				)}
			</div>

			{errorMsg && (
				<div className="rounded border border-rose-500/60 bg-rose-950/70 px-2 py-0.5 text-[11px] text-rose-200">
					{errorMsg}
				</div>
			)}

			{/* Layer Rows */}
			<div className="max-h-48 space-y-1 overflow-y-auto pr-0.5">
				{layers.map((layer) => {
					const isActive = layer.id === activeLayerId;
					const isEditing = editingId === layer.id;
					const count = itemCountsByLayer[layer.id] ?? 0;

					return (
						<div
							key={layer.id}
							data-layer-row={layer.id}
							className={`rounded border p-1.5 transition-colors ${
								isActive
									? "border-amber-500/80 bg-amber-500/12"
									: "border-stone-800 bg-[#0b0e14] hover:border-stone-600"
							}`}
						>
							<div className="flex items-center gap-1">
								<button
									type="button"
									data-testid={`layer-vis-${layer.id}`}
									onClick={() => onToggleLayerVisible(layer.id)}
									className={`rounded p-0.5 ${
										layer.visible
											? "text-stone-200 hover:bg-stone-800"
											: "text-stone-500 bg-stone-900/70"
									}`}
									title={layer.visible ? "Hide layer in 3D" : "Show layer in 3D"}
								>
									{layer.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
								</button>

								<button
									type="button"
									data-testid={`layer-lock-${layer.id}`}
									onClick={() => onToggleLayerLocked(layer.id)}
									className={`rounded p-0.5 ${
										layer.locked
											? "text-rose-400 bg-rose-950/50"
											: "text-stone-400 hover:bg-stone-800"
									}`}
									title={layer.locked ? "Unlock layer picking" : "Lock layer against picking"}
								>
									{layer.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
								</button>

								<span
									className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/25"
									style={{ backgroundColor: layer.color }}
								/>

								<button
									type="button"
									data-testid={`layer-select-${layer.id}`}
									onClick={() => onSelectActiveLayer(layer.id)}
									className="min-w-0 flex-1 text-left"
									title="Set as Active Layer"
								>
									<div className="flex items-center gap-1">
										<span className="truncate text-[11px] font-semibold text-stone-100">{layer.label}</span>
										<span className="rounded bg-stone-800 px-1 font-mono text-[10px] text-stone-400">
											{count}
										</span>
									</div>
									<div className="truncate font-mono text-[10px] text-stone-400">
										id: {layer.id}
										{isActive ? " · ACTIVE" : ""}
									</div>
								</button>

								<button
									type="button"
									data-testid={`layer-selall-${layer.id}`}
									onClick={() => onSelectAllInLayer(layer.id)}
									className="rounded p-0.5 text-sky-300 hover:bg-stone-800"
									title="Select all items in this layer"
								>
									<Target className="h-3 w-3" />
								</button>

								<button
									type="button"
									data-testid={`layer-edit-${layer.id}`}
									onClick={() => (isEditing ? setEditingId(null) : beginEdit(layer))}
									className="rounded p-0.5 text-amber-300 hover:bg-stone-800"
									title="Edit layer ID, label, and color"
								>
									<Pencil className="h-3 w-3" />
								</button>

								<button
									type="button"
									data-testid={`layer-del-${layer.id}`}
									disabled={layers.length <= 1}
									onClick={() => onDeleteLayer(layer.id)}
									className="rounded p-0.5 text-rose-400 hover:bg-stone-800 disabled:opacity-30"
									title="Delete layer (moves items to fallback layer)"
								>
									<Trash2 className="h-3 w-3" />
								</button>
							</div>

							{isEditing && (
								<div className="mt-1.5 space-y-1 border-t border-stone-800 pt-1.5">
									<div className="grid grid-cols-12 gap-1">
										<label className="col-span-5 text-[10px] text-stone-400">
											Layer ID
											<input
												type="text"
												data-testid={`layer-edit-id-${layer.id}`}
												value={draftId}
												onChange={(e) => setDraftId(e.target.value)}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
											/>
										</label>
										<label className="col-span-5 text-[10px] text-stone-400">
											Label
											<input
												type="text"
												data-testid={`layer-edit-label-${layer.id}`}
												value={draftLabel}
												onChange={(e) => setDraftLabel(e.target.value)}
												className="mt-0.5 w-full rounded border border-stone-600 bg-stone-900 px-1 py-0.5 text-[10px] text-stone-100"
											/>
										</label>
										<label className="col-span-2 text-[10px] text-stone-400">
											Color
											<input
												type="color"
												value={draftColor}
												onChange={(e) => setDraftColor(e.target.value)}
												className="mt-0.5 h-5 w-full rounded border border-stone-600 bg-stone-900"
											/>
										</label>
									</div>
									<div className="flex justify-end gap-1">
										<button
											type="button"
											onClick={() => setEditingId(null)}
											className="rounded border border-stone-700 bg-stone-800 px-1.5 py-0.5 text-[10px] text-stone-300"
										>
											Cancel
										</button>
										<button
											type="button"
											data-testid={`layer-save-${layer.id}`}
											onClick={() => commitEdit(layer.id)}
											className="inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-stone-950 hover:bg-amber-400"
										>
											<CheckSquare className="h-3 w-3" />
											<span>Apply</span>
										</button>
									</div>
								</div>
							)}
						</div>
					);
				})}
			</div>

			{/* Create New Layer Form */}
			<div className="flex items-center gap-1 rounded border border-stone-700/80 bg-[#0b0e14] p-1.5">
				<input
					type="text"
					data-testid="new-layer-id-input"
					value={newId}
					onChange={(e) => setNewId(e.target.value)}
					placeholder="new_layer_id"
					className="w-24 rounded border border-stone-600 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
				/>
				<input
					type="text"
					data-testid="new-layer-label-input"
					value={newLabel}
					onChange={(e) => setNewLabel(e.target.value)}
					placeholder="Layer label..."
					className="min-w-0 flex-1 rounded border border-stone-600 bg-stone-900 px-1 py-0.5 text-[10px] text-stone-100"
				/>
				<button
					type="button"
					data-testid="btn-create-layer"
					onClick={() => {
						onCreateLayer(newId, newLabel);
						setNewId("");
						setNewLabel("");
						setErrorMsg(null);
					}}
					className="inline-flex items-center gap-0.5 rounded bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-sky-500"
				>
					<Plus className="h-3 w-3" />
					<span>Layer</span>
				</button>
			</div>
		</div>
	);
};
