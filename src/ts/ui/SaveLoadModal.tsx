import React from "react";
import { SaveGameManagerTypes } from "../simulation/SaveGameManagerTypes";
import { MissionCatalog } from "../simulation/MissionCatalog";

export interface SaveLoadModalProps {
	canSave: boolean;
	slots: SaveGameManagerTypes.SaveSlotSummary[];
	statusNotice: string | null;
	onSaveSlot: (slotId: SaveGameManagerTypes.SaveSlotId) => void;
	onLoadSlot: (slotId: SaveGameManagerTypes.SaveSlotId) => void;
	onDeleteSlot: (slotId: SaveGameManagerTypes.SaveSlotId) => void;
	onClose: () => void;
}

export const SaveLoadModal: React.FC<SaveLoadModalProps> = ({
	canSave,
	slots,
	statusNotice,
	onSaveSlot,
	onLoadSlot,
	onDeleteSlot,
	onClose,
}) => {
	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
			<div className="w-full max-w-2xl rounded-2xl border border-stone-700 bg-[#10131a] p-6 text-stone-100 shadow-2xl">
				<div className="flex items-start justify-between gap-4 border-b border-stone-800 pb-4">
					<div>
						<div className="text-xs font-bold uppercase tracking-wider text-amber-400">
							Shift Ledger · Local Browser Storage
						</div>
						<h2 className="text-xl font-bold text-stone-100">Savegames &amp; Slot Manager</h2>
					</div>
					<button
						type="button"
						data-testid="saves-close-btn"
						onClick={onClose}
						className="rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-300 hover:bg-stone-800"
					>
						Close [Esc]
					</button>
				</div>

				{statusNotice && (
					<div
						data-testid="save-status-notice"
						className="mt-4 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-200"
					>
						{statusNotice}
					</div>
				)}

				<div className="mt-4 space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
					{slots.map((slot) => {
						const save = slot.save;
						const missionTitle = save ? MissionCatalog.getById(save.missionId).title : null;
						const savedDate = save ? new Date(save.savedAtIso).toLocaleString() : null;
						return (
							<div
								key={slot.slotId}
								data-save-slot={slot.slotId}
								className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-950/90 p-3.5"
							>
								<div className="min-w-0 flex-1">
									<div className="flex items-center gap-2">
										<span className="text-sm font-bold text-stone-100">{slot.defaultName}</span>
										{save && (
											<span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
												{missionTitle}
											</span>
										)}
									</div>
									{save ? (
										<div className="mt-1 text-xs text-stone-400">
											<span className="text-stone-200 font-medium">{save.label}</span> · ${save.cash.toFixed(0)} · Room: {save.playerPose.room} · {save.fixtures.length} fixtures · {save.cables.length} cables · {savedDate}
										</div>
									) : (
										<div className="mt-1 text-xs text-stone-500">Empty slot</div>
									)}
								</div>

								<div className="flex items-center gap-2">
									{canSave && slot.slotId !== "autosave" && (
										<button
											type="button"
											data-testid={`save-btn-${slot.slotId}`}
											onClick={() => onSaveSlot(slot.slotId)}
											className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
										>
											Save {slot.defaultName}
										</button>
									)}
									<button
										type="button"
										disabled={!save}
										data-testid={`load-btn-${slot.slotId}`}
										onClick={() => onLoadSlot(slot.slotId)}
										className="rounded-lg border border-sky-700 bg-sky-950/70 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900 disabled:opacity-35"
									>
										Load {slot.defaultName}
									</button>
									{save && (
										<button
											type="button"
											data-testid={`delete-btn-${slot.slotId}`}
											aria-label={`Delete ${slot.defaultName}`}
											onClick={() => onDeleteSlot(slot.slotId)}
											className="rounded-lg border border-rose-900 bg-rose-950/60 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-900"
										>
											Delete
										</button>
									)}
								</div>
							</div>
						);
					})}
				</div>

				<div className="mt-4 flex items-center justify-between border-t border-stone-800 pt-3 text-[11px] text-stone-400">
					<span>Shortcuts: F5 Quick Save (Slot 1) · F9 Quick Load (Slot 1)</span>
					<span>Autosaves automatically before 3 AM inspection</span>
				</div>
			</div>
		</div>
	);
};

