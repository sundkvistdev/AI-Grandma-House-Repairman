import React from "react";
import { MissionCatalog } from "../simulation/MissionCatalog";
import { MissionCatalogTypes } from "../simulation/MissionCatalogTypes";

export interface TitleOverlayProps {
	selectedMissionId: MissionCatalogTypes.MissionId;
	hasAnySave: boolean;
	onSelectMission: (id: MissionCatalogTypes.MissionId) => void;
	onStart: () => void;
	onOpenSaveLoad: () => void;
	onOpenSettings: () => void;
	onOpenDevEditor: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
	selectedMissionId,
	hasAnySave,
	onSelectMission,
	onStart,
	onOpenSaveLoad,
	onOpenSettings,
	onOpenDevEditor,
}) => {
	const missions = MissionCatalog.getAll();

	return (
		<div className="fixed inset-0 z-30 flex flex-col justify-between p-8 md:p-14 pointer-events-none">
			{/* Top-left subtle dark scrim behind title lockup over 3D live camera tour */}
			<div className="max-w-xl rounded-2xl bg-[#0e1116]/90 p-7 shadow-2xl border border-stone-700/70 pointer-events-auto">
				{/* Custom inline SVG Electrician Crest Emblem */}
				<svg
					viewBox="0 0 280 54"
					className="mb-3 h-11 w-auto"
					aria-hidden="true"
				>
					<rect x="2" y="6" width="42" height="42" rx="8" fill="#1d222b" stroke="#e5a93c" strokeWidth="2.2" />
					<path d="M26 14 L15 29 H24 L21 41 L33 25 H24 Z" fill="#f5b841" />
					<text x="56" y="25" fill="#f5b841" fontSize="11" fontWeight="700" letterSpacing="2">
						APPRENTICE SHIFT SELECT
					</text>
					<text x="56" y="43" fill="#e7e5e4" fontSize="14" fontWeight="600">
						230V AC · 50Hz Residential
					</text>
				</svg>

				<h1 className="text-4xl font-extrabold tracking-tight text-stone-100 md:text-5xl text-balance">
					Grandma House Repairman
				</h1>
				<p className="mt-2.5 max-w-md text-sm leading-relaxed text-stone-300">
					Grandma gets home from the bar at 3:00 AM. Mount the fixtures, route rated copper cable, wire every terminal cleanly, and survive her midnight walkthrough.
				</p>

				{/* Mission Picker */}
				<div className="mt-4 grid max-h-[34vh] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
					{missions.map((m, idx) => {
						const active = selectedMissionId === m.missionId;
						return (
							<button
								key={m.missionId}
								type="button"
								data-mission-select={m.missionId}
								onClick={() => onSelectMission(m.missionId)}
								className={`rounded-lg border p-3 text-left transition-colors ${
									active
										? "border-amber-400 bg-amber-500/15"
										: "border-stone-700 bg-stone-900/80 hover:border-stone-500"
								}`}
							>
								<div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
									<span>
										Mission {idx + 1} · ${m.startingCash}
									</span>
									<span className="text-stone-400">
										{m.houseId ?? "house0"}
										{m.isCustom ? " · Custom" : ""}
									</span>
								</div>
								<div className="mt-0.5 text-xs font-bold text-stone-100">{m.title}</div>
								<div className="mt-0.5 text-[11px] text-stone-400">{m.subtitle}</div>
							</button>
						);
					})}
				</div>

				<div className="mt-5 flex flex-wrap items-center gap-2.5">
					<button
						type="button"
						data-start="true"
						onClick={onStart}
						className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-stone-950 shadow-lg transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
					>
						Start Shift
					</button>
					<button
						type="button"
						data-testid="title-load-btn"
						onClick={onOpenSaveLoad}
						className="rounded-lg border border-stone-600 bg-stone-900/90 px-3.5 py-2.5 text-sm font-semibold text-stone-200 hover:bg-stone-800"
					>
						{hasAnySave ? "Load Save" : "Save Slots"}
					</button>
					<button
						type="button"
						data-testid="title-settings-btn"
						onClick={onOpenSettings}
						className="rounded-lg border border-stone-600 bg-stone-900/90 px-3.5 py-2.5 text-sm font-semibold text-stone-200 hover:bg-stone-800"
					>
						Settings [O]
					</button>
					<button
						type="button"
						data-testid="title-dev-editor-btn"
						onClick={onOpenDevEditor}
						className="rounded-lg border border-sky-500/60 bg-sky-950/80 px-3.5 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-900/80"
					>
						Developer Editor [F10]
					</button>
				</div>
			</div>

			{/* Single clean flat control hint along bottom margin */}
			<div className="inline-block self-start rounded-lg bg-[#0e1116]/85 px-4 py-2 text-xs text-stone-300 border border-stone-800">
				WASD Move · Q/E Inventory · Scroll / 1-6 Tools · Hold Alt Cursor · B Shop · F Flashlight · F10 Dev Editor · F5 Save
			</div>
		</div>
	);
};

