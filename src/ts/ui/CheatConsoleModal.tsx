import React, { useEffect, useRef, useState } from "react";
import { CheatCodeEngine } from "../simulation/CheatCodeEngine";

export interface CheatConsoleModalProps {
	godMode: boolean;
	history: Array<{ id: string; command: string; message: string; ok: boolean }>;
	onExecuteCheat: (rawCode: string) => void;
	onClose: () => void;
}

export const CheatConsoleModal: React.FC<CheatConsoleModalProps> = ({
	godMode,
	history,
	onExecuteCheat,
	onClose,
}) => {
	const [input, setInput] = useState("");
	const inputRef = useRef<HTMLInputElement | null>(null);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	const submit = (code: string) => {
		if (!code.trim()) return;
		onExecuteCheat(code);
		setInput("");
	};

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
			<div className="w-full max-w-2xl rounded-2xl border border-stone-700 bg-[#0d1118] p-6 text-stone-100 shadow-2xl">
				<div className="flex items-start justify-between gap-4 border-b border-stone-800 pb-4">
					<div>
						<div className="flex items-center gap-2">
							<span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
								Apprentice Override Console
							</span>
							{godMode && (
								<span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
									GODMODE ACTIVE
								</span>
							)}
						</div>
						<h2 className="text-xl font-bold text-stone-100">Cheat Code Entry</h2>
					</div>
					<button
						type="button"
						data-testid="cheat-close-btn"
						onClick={onClose}
						className="rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-300 hover:bg-stone-800"
					>
						Close [Esc / ~]
					</button>
				</div>

				<form
					onSubmit={(e) => {
						e.preventDefault();
						submit(input);
					}}
					className="mt-4 flex gap-2"
				>
					<label htmlFor="cheat-code-input" className="sr-only">
						Cheat Code
					</label>
					<input
						id="cheat-code-input"
						ref={inputRef}
						type="text"
						value={input}
						onChange={(e) => setInput(e.target.value)}
						placeholder="Enter code (e.g. MOTHERLODE, GIVEALL, GODMODE, TP basement)"
						className="flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2.5 font-mono text-sm text-emerald-300 placeholder:text-stone-600 focus:border-emerald-500 focus:outline-none"
					/>
					<button
						type="submit"
						data-testid="cheat-run-btn"
						className="rounded-lg bg-emerald-500 px-5 py-2.5 text-xs font-bold text-stone-950 hover:bg-emerald-400"
					>
						Run Code
					</button>
				</form>

				<div className="mt-3 flex flex-wrap gap-1.5">
					{["MOTHERLODE", "GIVEALL", "GODMODE", "TP bedroom", "TP basement", "TP kitchen", "FIXCOVERS", "REPAIRALL"].map((preset) => (
						<button
							key={preset}
							type="button"
							onClick={() => submit(preset)}
							className="rounded border border-stone-700 bg-stone-900 px-2.5 py-1 font-mono text-[11px] font-semibold text-stone-200 hover:border-emerald-500 hover:text-emerald-300"
						>
							{preset}
						</button>
					))}
				</div>

				{history.length > 0 && (
					<div className="mt-4 max-h-32 overflow-y-auto rounded-lg border border-stone-800 bg-stone-950 p-3 font-mono text-xs space-y-1">
						{history.map((entry) => (
							<div
								key={entry.id}
								className={entry.ok ? "text-emerald-300" : "text-rose-400"}
							>
								<span className="text-stone-500">&gt; {entry.command}:</span> {entry.message}
							</div>
						))}
					</div>
				)}

				<div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
					{CheatCodeEngine.CHEAT_REFERENCE.map((item) => (
						<div key={item.code} className="rounded-lg border border-stone-800 bg-stone-950/70 px-3 py-2">
							<div className="font-mono font-bold text-amber-300">{item.code}</div>
							<div className="mt-0.5 text-[11px] text-stone-400">{item.desc}</div>
						</div>
					))}
				</div>
			</div>
		</div>
	);
};

