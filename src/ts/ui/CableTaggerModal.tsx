import React, { useState } from "react";
import { ElectricalCatalog } from "../simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { Tag, X, Check } from "lucide-react";

export interface CableTaggerModalProps {
	cables: ElectricalCatalogTypes.PlacedCable[];
	fixtures: ElectricalCatalogTypes.PlacedFixture[];
	initialCableId: string | null;
	fixtureId: string | null;
	onSaveTag: (cableId: string, tag: string) => void;
	onClose: () => void;
}

const QUICK_TAG_PRESETS = [
	"Main Supply",
	"Switch Feed",
	"Switch Return",
	"Neutral Bus",
	"Traveler Pair",
	"Brass Dome Drop",
];

function getFixtureLabel(fx: ElectricalCatalogTypes.PlacedFixture | undefined): string {
	if (!fx) return "Fixture";
	if (fx.kind === "breaker") return "Main Breaker";
	if (fx.kind === "switch") {
		return ElectricalCatalog.SWITCHES[fx.subType as ElectricalCatalogTypes.SwitchTypeId]?.codeName ?? fx.subType;
	}
	return ElectricalCatalog.LAMP_BASES[fx.subType as ElectricalCatalogTypes.LampBaseTypeId]?.name ?? fx.subType;
}

export const CableTaggerModal: React.FC<CableTaggerModalProps> = ({
	cables,
	fixtures,
	initialCableId,
	fixtureId,
	onSaveTag,
	onClose,
}) => {
	const candidateCables = fixtureId
		? cables.filter((c) => c.start.fixtureId === fixtureId || c.end.fixtureId === fixtureId)
		: cables.filter((c) => c.id === initialCableId);

	const defaultSelected =
		candidateCables.find((c) => c.id === initialCableId)?.id ?? candidateCables[0]?.id ?? null;

	const [selectedCableId, setSelectedCableId] = useState<string | null>(defaultSelected);
	const activeCable = candidateCables.find((c) => c.id === selectedCableId) ?? candidateCables[0] ?? null;
	const [draftTag, setDraftTag] = useState<string>(activeCable?.tag ?? "");

	const handleSelectCable = (cab: ElectricalCatalogTypes.PlacedCable) => {
		setSelectedCableId(cab.id);
		setDraftTag(cab.tag ?? "");
	};

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (!activeCable) return;
		onSaveTag(activeCable.id, draftTag.trim());
		onClose();
	};

	return (
		<div
			className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
			role="dialog"
			aria-modal="true"
			aria-label="Cable Tagger"
		>
			<div className="w-full max-w-md rounded-xl border border-stone-700 bg-[#171b22] text-stone-100 shadow-2xl">
				<div className="flex items-center justify-between border-b border-stone-700 px-5 py-3.5">
					<div className="flex items-center gap-2">
						<Tag className="h-4 w-4 text-amber-400" />
						<h2 className="text-base font-bold">Label Cable Run</h2>
					</div>
					<button
						type="button"
						onClick={onClose}
						className="rounded-lg border border-stone-600 bg-stone-800 p-1.5 text-stone-300 hover:bg-stone-700"
						aria-label="Close Cable Tagger"
					>
						<X className="h-4 w-4" />
					</button>
				</div>

				<div className="p-5">
					{candidateCables.length === 0 ? (
						<p className="text-xs text-stone-400">No cables attached to this fixture yet.</p>
					) : (
						<form onSubmit={handleSubmit} className="space-y-4">
							{candidateCables.length > 1 && (
								<div>
									<div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
										Select Cable ({candidateCables.length} attached)
									</div>
									<div className="space-y-1.5 max-h-36 overflow-y-auto">
										{candidateCables.map((cab, idx) => {
											const startFx = fixtures.find((f) => f.id === cab.start.fixtureId);
											const endFx = fixtures.find((f) => f.id === cab.end.fixtureId);
											const isSel = cab.id === activeCable?.id;
											return (
												<button
													key={cab.id}
													type="button"
													onClick={() => handleSelectCable(cab)}
													className={`w-full rounded-lg border px-3 py-2 text-left text-xs ${
														isSel
															? "border-amber-400 bg-amber-500/15 text-amber-100"
															: "border-stone-700 bg-[#11151c] text-stone-300 hover:bg-stone-800"
													}`}
												>
													<div className="font-semibold">
														{cab.tag ? cab.tag : `Untagged Cable #${idx + 1}`}
													</div>
													<div className="text-[11px] text-stone-400">
														{getFixtureLabel(startFx)} ↔ {getFixtureLabel(endFx)} · {cab.lengthMeters.toFixed(1)}m
													</div>
												</button>
											);
										})}
									</div>
								</div>
							)}

							{activeCable && (
								<>
									<div>
										<label htmlFor="cable-tag-input" className="block text-xs font-semibold text-stone-300">
											Cable Label (shown as core group in Wiring Mode)
										</label>
										<input
											id="cable-tag-input"
											type="text"
											value={draftTag}
											onChange={(e) => setDraftTag(e.target.value)}
											placeholder="e.g. Vestibule Switch Feed"
											maxLength={32}
											autoFocus
											className="mt-1.5 w-full rounded-lg border border-stone-600 bg-[#0e1116] px-3 py-2 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-400 focus:outline-none"
										/>
									</div>

									<div>
										<div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
											Quick Labels
										</div>
										<div className="flex flex-wrap gap-1.5">
											{QUICK_TAG_PRESETS.map((preset) => (
												<button
													key={preset}
													type="button"
													onClick={() => setDraftTag(preset)}
													className="rounded border border-stone-700 bg-stone-800/80 px-2.5 py-1 text-[11px] font-medium text-stone-200 hover:border-amber-400/60 hover:bg-stone-700"
												>
													{preset}
												</button>
											))}
										</div>
									</div>

									<div className="flex justify-end gap-2 pt-1">
										<button
											type="button"
											onClick={onClose}
											className="rounded-lg border border-stone-600 bg-stone-800 px-3.5 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-700"
										>
											Cancel
										</button>
										<button
											type="submit"
											className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400"
										>
											<Check className="h-3.5 w-3.5" />
											<span>Save Label</span>
										</button>
									</div>
								</>
							)}
						</form>
					)}
				</div>
			</div>
		</div>
	);
};
