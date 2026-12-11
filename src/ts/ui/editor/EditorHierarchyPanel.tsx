import React, { useMemo, useState } from "react";
import { EditorCoreTypes } from "../../editor/EditorCoreTypes";
import { ChevronDown, ChevronRight, Copy, Crosshair, EyeOff, Lock, Search, Trash2 } from "lucide-react";

export interface EditorHierarchyItem {
	key: string;
	label: string;
	typeLabel: string;
	layerId: string;
	depth?: number;
	hasChildren?: boolean;
	isExpanded?: boolean;
}

export interface EditorHierarchyPanelProps {
	layers: EditorCoreTypes.EditorLayerDef[];
	activeLayerId: string;
	limitSelectionToActiveLayer: boolean;
	items: EditorHierarchyItem[];
	selectedKeys: string[];
	primaryKey: string | null;
	onSelectItem: (key: string, mods: { ctrl: boolean; shift: boolean }) => void;
	onToggleExpandItem?: (key: string) => void;
	onSelectAll: () => void;
	onInvertSelection: () => void;
	onDeselectAll: () => void;
	onDuplicateSelected: () => void;
	onDeleteSelected: () => void;
	onFocusSelected: () => void;
}

export const EditorHierarchyPanel: React.FC<EditorHierarchyPanelProps> = ({
	layers,
	activeLayerId,
	limitSelectionToActiveLayer,
	items,
	selectedKeys,
	primaryKey,
	onSelectItem,
	onToggleExpandItem,
	onSelectAll,
	onInvertSelection,
	onDeselectAll,
	onDuplicateSelected,
	onDeleteSelected,
	onFocusSelected,
}) => {
	const [query, setQuery] = useState<string>("");
	const [collapsedLayers, setCollapsedLayers] = useState<Record<string, boolean>>({});
	const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

	const filteredItems = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return items;
		return items.filter(
			(it) =>
				it.label.toLowerCase().includes(q) ||
				it.typeLabel.toLowerCase().includes(q) ||
				it.layerId.toLowerCase().includes(q),
		);
	}, [items, query]);

	const grouped = useMemo(() => {
		const map = new Map<string, EditorHierarchyItem[]>();
		for (const l of layers) {
			map.set(l.id, []);
		}
		for (const it of filteredItems) {
			const bucket = map.get(it.layerId) ?? map.get(layers[0]?.id ?? "");
			if (bucket) {
				bucket.push(it);
			}
		}
		return map;
	}, [layers, filteredItems]);

	return (
		<div className="flex flex-col gap-2 text-xs">
			{/* Search & Multi-Select Utility Strip */}
			<div className="flex flex-wrap items-center gap-1.5">
				<div className="relative min-w-[140px] flex-1">
					<Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-stone-400" />
					<input
						type="text"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Filter hierarchy..."
						className="w-full rounded border border-stone-700 bg-stone-900 py-1 pl-6 pr-2 text-[11px] text-stone-100"
					/>
				</div>

				<button
					type="button"
					onClick={onSelectAll}
					className="rounded border border-stone-700 bg-stone-800 px-1.5 py-1 text-[10px] font-semibold text-stone-200 hover:bg-stone-700"
					title="Select all unlocked items (respects layer filter)"
				>
					All
				</button>
				<button
					type="button"
					onClick={onInvertSelection}
					className="rounded border border-stone-700 bg-stone-800 px-1.5 py-1 text-[10px] font-semibold text-stone-200 hover:bg-stone-700"
					title="Invert selection"
				>
					Inv
				</button>
				<button
					type="button"
					onClick={onDeselectAll}
					className="rounded border border-stone-700 bg-stone-800 px-1.5 py-1 text-[10px] font-semibold text-stone-200 hover:bg-stone-700"
					title="Clear selection"
				>
					None
				</button>
				<button
					type="button"
					disabled={selectedKeys.length === 0}
					onClick={onFocusSelected}
					className="rounded border border-sky-600/50 bg-sky-950/60 p-1 text-sky-200 hover:bg-sky-900 disabled:opacity-35"
					title="Focus camera on selection [F]"
				>
					<Crosshair className="h-3.5 w-3.5" />
				</button>
				<button
					type="button"
					disabled={selectedKeys.length === 0}
					onClick={onDuplicateSelected}
					className="rounded border border-emerald-600/50 bg-emerald-950/60 p-1 text-emerald-200 hover:bg-emerald-900 disabled:opacity-35"
					title="Duplicate selected [Shift+D]"
				>
					<Copy className="h-3.5 w-3.5" />
				</button>
				<button
					type="button"
					disabled={selectedKeys.length === 0}
					onClick={onDeleteSelected}
					className="rounded border border-rose-600/50 bg-rose-950/60 p-1 text-rose-200 hover:bg-rose-900 disabled:opacity-35"
					title="Delete selected [Del]"
				>
					<Trash2 className="h-3.5 w-3.5" />
				</button>
			</div>

			{/* Layer-Grouped Tree */}
			<div className="max-h-60 space-y-1.5 overflow-y-auto rounded border border-stone-800 bg-[#0b0e14] p-1.5">
				{layers.map((layer) => {
					const layerItems = grouped.get(layer.id) ?? [];
					const isCollapsed = Boolean(collapsedLayers[layer.id]);
					const blockedByFilter = limitSelectionToActiveLayer && layer.id !== activeLayerId;

					return (
						<div key={layer.id} className="rounded border border-stone-800/80 bg-[#10141c]">
							<button
								type="button"
								onClick={() =>
									setCollapsedLayers((prev) => ({ ...prev, [layer.id]: !prev[layer.id] }))
								}
								className="flex w-full items-center gap-1.5 px-2 py-1 text-left text-[11px] font-bold text-stone-200 hover:bg-stone-800/70"
							>
								{isCollapsed ? (
									<ChevronRight className="h-3.5 w-3.5 text-stone-400" />
								) : (
									<ChevronDown className="h-3.5 w-3.5 text-stone-400" />
								)}
								<span
									className="h-2.5 w-2.5 shrink-0 rounded-full"
									style={{ backgroundColor: layer.color }}
								/>
								<span className="truncate">{layer.label}</span>
								<span className="ml-auto flex items-center gap-1 font-mono text-[10px] text-stone-400">
									{!layer.visible && <EyeOff className="h-3 w-3 text-stone-500" />}
									{layer.locked && <Lock className="h-3 w-3 text-rose-400" />}
									{blockedByFilter && <span className="text-stone-500">FILTERED</span>}
									<span>({layerItems.length})</span>
								</span>
							</button>

							{!isCollapsed && (
								<div className="space-y-0.5 px-1.5 pb-1.5">
									{layerItems.length === 0 ? (
										<div className="px-4 py-0.5 text-[10px] italic text-stone-500">Empty</div>
									) : (
										layerItems.map((it) => {
											const isSel = selectedSet.has(it.key);
											const isPrimary = it.key === primaryKey;
											const indentPx = (it.depth ?? 0) * 14;
											return (
												<div
													key={it.key}
													data-hierarchy-key={it.key}
													style={{ paddingLeft: `${6 + indentPx}px` }}
													onClick={(e) =>
														onSelectItem(it.key, {
															ctrl: e.ctrlKey || e.metaKey,
															shift: e.shiftKey,
														})
													}
													className={`flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-1 text-[11px] transition-colors ${
														isPrimary
															? "border border-amber-400/70 bg-amber-500/20 text-amber-100 font-semibold"
															: isSel
																? "border border-sky-400/50 bg-sky-500/15 text-sky-100"
																: "text-stone-300 hover:bg-stone-800/80"
													} ${layer.locked || !layer.visible || blockedByFilter ? "opacity-55" : ""}`}
												>
													<div className="flex min-w-0 items-center gap-1">
														{it.hasChildren && onToggleExpandItem && (
															<button
																type="button"
																onClick={(e) => {
																	e.stopPropagation();
																	onToggleExpandItem(it.key);
																}}
																className="text-stone-400 hover:text-stone-100"
															>
																{it.isExpanded ? (
																	<ChevronDown className="h-3 w-3" />
																) : (
																	<ChevronRight className="h-3 w-3" />
																)}
															</button>
														)}
														<span className="truncate">{it.label}</span>
													</div>
													<span className="shrink-0 rounded bg-stone-900/90 px-1.5 py-0.2 font-mono text-[9px] text-stone-400">
														{it.typeLabel}
													</span>
												</div>
											);
										})
									)}
								</div>
							)}
						</div>
					);
				})}
			</div>
		</div>
	);
};
