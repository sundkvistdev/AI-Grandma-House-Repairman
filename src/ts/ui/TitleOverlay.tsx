import React from "react";

export interface TitleOverlayProps {
	onStart: () => void;
	onOpenSettings: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ onStart, onOpenSettings }) => {
	return (
		<div className="fixed inset-0 z-30 flex flex-col justify-between p-8 md:p-14 pointer-events-none">
			{/* Top-left subtle dark scrim behind title lockup over 3D live camera tour */}
			<div className="max-w-xl rounded-2xl bg-[#0e1116]/88 p-8 shadow-2xl border border-stone-700/70 pointer-events-auto">
				{/* Custom inline SVG Electrician Crest Emblem */}
				<svg
					viewBox="0 0 280 54"
					className="mb-4 h-12 w-auto"
					aria-hidden="true"
				>
					<rect x="2" y="6" width="42" height="42" rx="8" fill="#1d222b" stroke="#e5a93c" strokeWidth="2.2" />
					<path d="M26 14 L15 29 H24 L21 41 L33 25 H24 Z" fill="#f5b841" />
					<text x="56" y="25" fill="#f5b841" fontSize="11" fontWeight="700" letterSpacing="2">
						APPRENTICE SHIFT 01
					</text>
					<text x="56" y="43" fill="#e7e5e4" fontSize="14" fontWeight="600">
						230V AC · 50Hz Residential
					</text>
				</svg>

				<h1 className="text-4xl font-extrabold tracking-tight text-stone-100 md:text-5xl text-balance">
					Grandma House Repairman
				</h1>
				<p className="mt-3 max-w-md text-sm leading-relaxed text-stone-300">
					Grandma gets home from the bar at 3:00 AM. Mount the fixtures, route rated copper cable, wire every terminal cleanly, and survive her midnight walkthrough.
				</p>

				<div className="mt-6 flex flex-wrap items-center gap-3">
					<button
						type="button"
						data-start="true"
						onClick={onStart}
						className="rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-stone-950 shadow-lg transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
					>
						Start Shift
					</button>
					<button
						type="button"
						data-testid="title-settings-btn"
						onClick={onOpenSettings}
						className="rounded-lg border border-stone-600 bg-stone-900/90 px-4 py-3 text-sm font-semibold text-stone-200 hover:bg-stone-800"
					>
						Settings [O]
					</button>
				</div>
			</div>

			{/* Single clean flat control hint along bottom margin */}
			<div className="inline-block self-start rounded-lg bg-[#0e1116]/85 px-4 py-2 text-xs text-stone-300 border border-stone-800">
				WASD Move · Q/E Inventory · Scroll / 1-6 Tools · Hold Alt Cursor · B Shop · F Flashlight · O Settings
			</div>
		</div>
	);
};
