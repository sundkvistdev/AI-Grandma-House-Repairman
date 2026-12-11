import React from "react";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { CircuitSolverTypes } from "../simulation/CircuitSolverTypes";
import { RoutineSystemTypes } from "../simulation/RoutineSystemTypes";
import { CrosshairTargetInfo } from "../world/HouseViewport";
import {
	Hand,
	Wrench,
	Hammer,
	Cable,
	Gauge,
	Tag,
	ShoppingBag,
	ClipboardList,
	Flashlight,
	Sun,
	Moon,
	Volume2,
	VolumeX,
	Pause,
	Settings,
	CheckCircle2,
	Circle,
	AlertTriangle,
	FastForward,
	Save,
	Terminal,
	SlidersHorizontal,
} from "lucide-react";

export interface GameHudProps {
	gameState: "playing" | "paused" | "gameover";
	missionTitle: string;
	room: ElectricalCatalogTypes.RoomId;
	cash: number;
	tool: ElectricalCatalogTypes.ToolMode;
	timeOfDay: ElectricalCatalogTypes.TimeOfDayMode;
	inventory: ElectricalCatalogTypes.InventoryItem[];
	selectedInventoryUid: string | null;
	tasks: ElectricalCatalogTypes.MissionTaskDefinition[];
	taskStatuses: CircuitSolverTypes.TaskCompletionStatus[];
	simResult: CircuitSolverTypes.CircuitSimulationResult;
	crosshair: CrosshairTargetInfo;
	headlampOn: boolean;
	muted: boolean;
	godMode: boolean;
	showMissionLog: boolean;
	cutsceneActive: boolean;
	grandmaDialogue: string;
	altPointerUnlocked: boolean;
	outcomeResult: {
		victory: boolean;
		reason: string;
		completedCount: number;
		totalCount: number;
		elapsedSec: number;
		cashRemaining: number;
	} | null;
	onSelectTool: (tool: ElectricalCatalogTypes.ToolMode) => void;
	onSelectInventory: (uid: string) => void;
	onOpenShop: () => void;
	onOpenSaveLoad: () => void;
	onOpenCheats: () => void;
	onOpenSettings: () => void;
	onOpenDevEditor: () => void;
	onToggleMissionLog: () => void;
	onToggleHeadlamp: () => void;
	onToggleTimeOfDay: () => void;
	onToggleMute: () => void;
	onTogglePause: () => void;
	onTriggerGrandmaWalk: () => void;
	onSkipCutscene: () => void;
	onRestart: () => void;
	activeContextMessage?: RoutineSystemTypes.ActiveContextMessage | null;
	activeHint?: RoutineSystemTypes.ActiveHintMessage | null;
	onDismissContextMessage?: () => void;
}

const TOOL_BUTTONS: Array<{
	id: ElectricalCatalogTypes.ToolMode;
	keyNum: string;
	label: string;
	role: string;
	Icon: React.FC<{ className?: string }>;
}> = [
	{ id: "hand", keyNum: "1", label: "Hand", role: "Wire / Flip", Icon: Hand },
	{ id: "screwdriver", keyNum: "2", label: "Driver", role: "Lids", Icon: Wrench },
	{ id: "hammer", keyNum: "3", label: "Hammer", role: "Mount", Icon: Hammer },
	{ id: "wire", keyNum: "4", label: "Cable", role: "Route", Icon: Cable },
	{ id: "multimeter", keyNum: "5", label: "Meter", role: "Probe V/A", Icon: Gauge },
	{ id: "tagger", keyNum: "6", label: "Tagger", role: "Label", Icon: Tag },
];

export const GameHud: React.FC<GameHudProps> = ({
	gameState,
	missionTitle,
	room,
	cash,
	tool,
	timeOfDay,
	inventory,
	selectedInventoryUid,
	tasks,
	taskStatuses,
	simResult,
	crosshair,
	headlampOn,
	muted,
	godMode,
	showMissionLog,
	cutsceneActive,
	grandmaDialogue,
	altPointerUnlocked,
	outcomeResult,
	onSelectTool,
	onSelectInventory,
	onOpenShop,
	onOpenSaveLoad,
	onOpenCheats,
	onOpenSettings,
	onOpenDevEditor,
	onToggleMissionLog,
	onToggleHeadlamp,
	onToggleTimeOfDay,
	onToggleMute,
	onTogglePause,
	onTriggerGrandmaWalk,
	onSkipCutscene,
	onRestart,
	activeContextMessage,
	activeHint,
	onDismissContextMessage,
}) => {
	const completedCount = taskStatuses.filter((t) => t.completed).length;
	const nextTask = tasks.find((t) => !taskStatuses.find((s) => s.taskId === t.id)?.completed);

	return (
		<div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
			{/* Top Perimeter Bar */}
			<div className="flex items-start justify-between gap-4">
				{/* Top-left compact room & power telemetry cluster */}
				<div className="pointer-events-auto rounded-lg border border-stone-700/80 bg-[#12161d]/92 px-4 py-2 shadow-lg">
					<div className="flex items-center gap-3 text-xs text-stone-400">
						<span className="font-semibold capitalize text-stone-100">{room}</span>
						<span aria-hidden="true">·</span>
						<span className="font-mono tabular-nums text-amber-300">${cash.toFixed(0)}</span>
						<span aria-hidden="true">·</span>
						<span className="font-mono tabular-nums text-stone-300">
							{simResult.totalLoadWatts.toFixed(0)} W ({simResult.totalCurrentA.toFixed(2)} A)
						</span>
						<span aria-hidden="true">·</span>
						<span className={simResult.breakerTripped ? "font-semibold text-rose-400" : "font-semibold text-emerald-400"}>
							{simResult.breakerTripped ? "MCB OFF" : "230V ON"}
						</span>
						{godMode && (
							<>
								<span aria-hidden="true">·</span>
								<span className="font-mono font-bold text-emerald-300">GODMODE</span>
							</>
						)}
					</div>
					{nextTask && (
						<div className="mt-0.5 text-[11px] text-stone-400">
							Next: <span className="text-stone-200">{nextTask.title}</span>
						</div>
					)}
				</div>

				{/* Top-right compact utility icons & mission/shop toggles */}
				<div className="pointer-events-auto flex items-center gap-1.5">
					<button
						type="button"
						onClick={onTriggerGrandmaWalk}
						className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap shrink-0"
						title="Start Grandma's 3:00 AM Inspection"
					>
						<span>3 AM Inspection</span>
					</button>
					<button
						type="button"
						onClick={onOpenShop}
						className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-[#12161d]/92 px-3 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-800 whitespace-nowrap shrink-0"
					>
						<ShoppingBag className="h-3.5 w-3.5 text-amber-400" />
						<span>Shop [B]</span>
					</button>
					<button
						type="button"
						data-testid="hud-saves-btn"
						onClick={onOpenSaveLoad}
						className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-[#12161d]/92 px-2.5 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-800 whitespace-nowrap shrink-0"
						title="Save / Load Slots"
					>
						<Save className="h-3.5 w-3.5 text-emerald-400" />
						<span>Saves</span>
					</button>
					<button
						type="button"
						data-testid="hud-cheats-btn"
						onClick={onOpenCheats}
						className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-[#12161d]/92 px-2.5 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-800 whitespace-nowrap shrink-0"
						title="Cheat Console [~]"
					>
						<Terminal className="h-3.5 w-3.5 text-amber-300" />
						<span>Cheats</span>
					</button>
					<button
						type="button"
						data-testid="hud-dev-editor-btn"
						onClick={onOpenDevEditor}
						className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-950/85 px-2.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-900/90 whitespace-nowrap shrink-0"
						title="Developer Editor [F10]"
					>
						<SlidersHorizontal className="h-3.5 w-3.5 text-sky-300" />
						<span>Dev [F10]</span>
					</button>
					<button
						type="button"
						onClick={onToggleMissionLog}
						className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-[#12161d]/92 px-3 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-800 whitespace-nowrap shrink-0"
					>
						<ClipboardList className="h-3.5 w-3.5 text-sky-400" />
						<span>
							Tasks {completedCount}/{tasks.length} [Tab]
						</span>
					</button>
					<button
						type="button"
						tabIndex={-1}
						onClick={(e) => {
							e.currentTarget.blur();
							onToggleTimeOfDay();
						}}
						className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
							timeOfDay === "day"
								? "border-sky-500/50 bg-sky-500/15 text-sky-200"
								: "border-stone-700 bg-[#12161d]/92 text-indigo-200"
						}`}
						aria-label="Toggle Day / Night Lighting"
						title="Toggle Dim Day / 3 AM Night [T]"
					>
						{timeOfDay === "day" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
						<span>{timeOfDay === "day" ? "Dim Day [T]" : "3 AM [T]"}</span>
					</button>
					<button
						type="button"
						tabIndex={-1}
						onClick={(e) => {
							e.currentTarget.blur();
							onToggleHeadlamp();
						}}
						className={`rounded-lg border p-2 ${
							headlampOn
								? "border-amber-500/60 bg-amber-500/20 text-amber-300"
								: "border-stone-700 bg-[#12161d]/92 text-stone-400"
						}`}
						aria-label="Toggle Headlamp"
						title="Headlamp [F]"
					>
						<Flashlight className="h-4 w-4" />
					</button>
					<button
						type="button"
						tabIndex={-1}
						onClick={(e) => {
							e.currentTarget.blur();
							onToggleMute();
						}}
						className="rounded-lg border border-stone-700 bg-[#12161d]/92 p-2 text-stone-200 hover:bg-stone-800"
						aria-label={muted ? "Unmute Audio" : "Mute Audio"}
						title="Mute [M]"
					>
						{muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
					</button>
					<button
						type="button"
						tabIndex={-1}
						data-testid="hud-settings-btn"
						onClick={(e) => {
							e.currentTarget.blur();
							onOpenSettings();
						}}
						className="rounded-lg border border-stone-700 bg-[#12161d]/92 p-2 text-stone-200 hover:bg-stone-800"
						aria-label="Settings"
						title="Settings [O]"
					>
						<Settings className="h-4 w-4" />
					</button>
					<button
						type="button"
						tabIndex={-1}
						onClick={(e) => {
							e.currentTarget.blur();
							onTogglePause();
						}}
						className="rounded-lg border border-stone-700 bg-[#12161d]/92 p-2 text-stone-200 hover:bg-stone-800"
						aria-label="Pause Game"
						title="Pause [P / Esc]"
					>
						<Pause className="h-4 w-4" />
					</button>
				</div>
			</div>

			{/* Collapsible Mission Task Drawer (Top-right below bar) */}
			{showMissionLog && !cutsceneActive && gameState === "playing" && (
				<div className="pointer-events-auto self-end mt-2 w-80 rounded-lg border border-stone-700 bg-[#12161d]/95 p-3.5 shadow-xl">
					<h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
						{missionTitle} · Checklist
					</h3>
					<div className="mt-2.5 space-y-2">
						{tasks.map((task) => {
							const st = taskStatuses.find((s) => s.taskId === task.id);
							const done = Boolean(st?.completed);
							return (
								<div key={task.id} className="flex items-start gap-2 text-xs">
									{done ? (
										<CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
									) : (
										<Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-500" />
									)}
									<div>
										<div className={done ? "font-semibold text-emerald-300 line-through" : "font-semibold text-stone-100"}>
											{task.title}
										</div>
										<div className="text-[11px] text-stone-400">{st?.reason ?? task.description}</div>
									</div>
								</div>
							);
						})}
					</div>
				</div>
			)}

			{/* Strictly Locked Exact Center Crosshair (never shifted by tooltips!) */}
			{gameState === "playing" && !cutsceneActive && (
				<>
					<div
						data-testid="crosshair-reticle"
						className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
					>
						<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
							<circle cx="10" cy="10" r="2.2" fill="#f5b841" stroke="#0e1116" strokeWidth="1" />
							<line x1="10" y1="2" x2="10" y2="5.5" stroke="#f5f5f4" strokeWidth="1.2" opacity="0.85" />
							<line x1="10" y1="14.5" x2="10" y2="18" stroke="#f5f5f4" strokeWidth="1.2" opacity="0.85" />
							<line x1="2" y1="10" x2="5.5" y2="10" stroke="#f5f5f4" strokeWidth="1.2" opacity="0.85" />
							<line x1="14.5" y1="10" x2="18" y2="10" stroke="#f5f5f4" strokeWidth="1.2" opacity="0.85" />
						</svg>
					</div>

					{(crosshair.label || crosshair.interactLabel || crosshair.warning || crosshair.meterReadout) && (
						<div
							data-testid="crosshair-tooltip"
							className="pointer-events-none fixed left-1/2 top-[calc(50%+18px)] -translate-x-1/2 flex max-w-md flex-col items-center gap-1 text-center"
						>
							{crosshair.interactLabel && (
								<div
									data-testid="crosshair-interact-label"
									className="rounded border border-white/60 bg-[#0e1116]/95 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white whitespace-nowrap shadow"
								>
									{crosshair.interactLabel}
								</div>
							)}
							{crosshair.label && (
								<div className="rounded bg-[#0e1116]/90 px-2.5 py-1 text-xs font-semibold text-stone-100 border border-stone-700/80 whitespace-nowrap">
									{crosshair.label}
								</div>
							)}
							{crosshair.subLabel && (
								<div className="rounded bg-[#0e1116]/85 px-2.5 py-0.5 text-[11px] text-stone-300">
									{crosshair.subLabel}
								</div>
							)}
							{crosshair.meterReadout && (
								<div className="rounded border border-sky-500/50 bg-[#0d1926]/95 px-2.5 py-1 font-mono text-xs font-semibold text-sky-300">
									{crosshair.meterReadout}
								</div>
							)}
							{crosshair.warning && (
								<div className="inline-flex items-center gap-1.5 rounded border border-rose-500/70 bg-rose-950/95 px-3 py-1 text-xs font-semibold text-rose-200">
									<AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
									<span>{crosshair.warning}</span>
								</div>
							)}
						</div>
					)}

					{activeHint && (
						<div
							data-testid="routine-hint-banner"
							className="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2 max-w-lg rounded-lg border border-sky-400/60 bg-[#0c1622]/95 px-4 py-2 text-center text-xs font-medium text-sky-100 shadow-xl"
						>
							{activeHint.message}
						</div>
					)}
				</>
			)}

			{/* Cutscene Dialogue & Skip Bar */}
			{cutsceneActive && gameState === "playing" && (
				<div className="pointer-events-auto mx-auto mb-2 flex w-full max-w-2xl items-center justify-between gap-4 rounded-xl border border-amber-500/50 bg-[#12161d]/95 px-5 py-3.5 shadow-2xl">
					<div>
						<div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
							Grandma · 3:00 AM Walkthrough
						</div>
						<p className="mt-0.5 text-sm font-medium text-stone-100">{grandmaDialogue}</p>
					</div>
					<button
						type="button"
						onClick={onSkipCutscene}
						className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
					>
						<FastForward className="h-3.5 w-3.5" />
						<span>Skip Cutscene</span>
					</button>
				</div>
			)}

			{/* Bottom Unified Tool + Inventory Dock */}
			{!cutsceneActive && gameState === "playing" && (
				<div className="pointer-events-auto mx-auto flex max-w-[96vw] flex-col items-center gap-2">
					{/* Selectable Inventory Strip */}
					<div className="flex max-w-full items-center gap-1.5 overflow-x-auto rounded-lg border border-stone-700/90 bg-[#12161d]/94 px-2.5 py-1.5 shadow-lg">
						{inventory.length === 0 ? (
							<span className="px-2 py-1 text-xs text-stone-400">Inventory empty — press [B] to buy parts</span>
						) : (
							inventory.map((item) => {
								const selected = item.uid === selectedInventoryUid;
								return (
									<button
										key={item.uid}
										type="button"
										onClick={() => onSelectInventory(item.uid)}
										className={`flex items-center gap-2 rounded-md border px-2.5 py-1 text-left text-xs transition-colors whitespace-nowrap shrink-0 ${
											selected
												? "border-amber-400 bg-amber-500/20 text-amber-200"
												: "border-stone-700/80 bg-stone-900/80 text-stone-300 hover:bg-stone-800"
										}`}
									>
										<span className="font-medium">{item.label}</span>
										<span className="font-mono text-[11px] text-stone-400">
											{item.kind === "cable"
												? `${item.quantity}m`
												: item.wear > 0
													? `${item.wear.toFixed(0)}% worn`
													: `x${item.quantity}`}
										</span>
									</button>
								);
							})
						)}
					</div>

					{/* Primary Tool Bar + Control Hint */}
					<div className="flex items-center gap-1.5 rounded-xl border border-stone-700 bg-[#12161d]/96 p-1.5 shadow-xl">
						{TOOL_BUTTONS.map((tb) => {
							const active = tool === tb.id;
							const IconComp = tb.Icon;
							return (
								<button
									key={tb.id}
									type="button"
									onClick={() => onSelectTool(tb.id)}
									className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
										active
											? "bg-amber-500 text-stone-950"
											: "bg-stone-900/70 text-stone-200 hover:bg-stone-800"
									}`}
								>
									<IconComp className="h-4 w-4" />
									<span>{tb.label}</span>
									<span className={`font-mono text-[10px] ${active ? "text-stone-900" : "text-stone-400"}`}>
										[{tb.keyNum}] {tb.role}
									</span>
								</button>
							);
						})}
					</div>

					<div className="flex items-center gap-3 text-[11px] text-stone-400">
						<span>Q/E Cycle Inventory · Scroll / 1-6 Cycle Tools · Hold Alt Cursor · O Settings</span>
						{altPointerUnlocked && (
							<span className="rounded border border-sky-500/60 bg-sky-950/90 px-2 py-0.5 font-semibold text-sky-200">
								Cursor Unlocked (Alt)
							</span>
						)}
					</div>
				</div>
			)}

			{/* Pause Modal */}
			{gameState === "paused" && (
				<div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
					<div className="w-full max-w-sm rounded-xl border border-stone-700 bg-[#171b22] p-6 text-stone-100 shadow-2xl">
						<h2 className="text-xl font-bold">Shift Paused</h2>
						<p className="mt-1 text-xs text-stone-400">
							Tasks completed: {completedCount} / {tasks.length} · Budget ${cash.toFixed(0)}
						</p>
						<div className="mt-5 flex flex-col gap-2.5">
							<button
								type="button"
								onClick={onTogglePause}
								className="rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400"
							>
								Resume Shift
							</button>
							<button
								type="button"
								onClick={onOpenSaveLoad}
								className="rounded-lg border border-stone-600 bg-stone-800 px-4 py-2.5 text-sm font-semibold text-stone-100 hover:bg-stone-700"
							>
								Save / Load Shift
							</button>
							<button
								type="button"
								onClick={onOpenCheats}
								className="rounded-lg border border-stone-600 bg-stone-800 px-4 py-2.5 text-sm font-semibold text-stone-100 hover:bg-stone-700"
							>
								Cheat Console [~]
							</button>
							<button
								type="button"
								onClick={onOpenSettings}
								className="rounded-lg border border-stone-600 bg-stone-800 px-4 py-2.5 text-sm font-semibold text-stone-100 hover:bg-stone-700"
							>
								Lighting &amp; Wire Settings
							</button>
							<button
								type="button"
								onClick={onOpenDevEditor}
								className="rounded-lg border border-sky-500/50 bg-sky-950/90 px-4 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-900"
							>
								Developer Editor [F10]
							</button>
							<button
								type="button"
								onClick={onRestart}
								className="rounded-lg border border-stone-600 bg-stone-800 px-4 py-2.5 text-sm font-semibold text-stone-100 hover:bg-stone-700"
							>
								Restart House
							</button>
						</div>
					</div>
				</div>
			)}

			{/* Victory / Game Over Modal */}
			{gameState === "gameover" && outcomeResult && (
				<div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
					<div className="w-full max-w-md rounded-xl border border-stone-700 bg-[#171b22] p-6 text-stone-100 shadow-2xl">
						<h2
							className={`text-2xl font-extrabold ${
								outcomeResult.victory ? "text-emerald-400" : "text-rose-400"
							}`}
						>
							{outcomeResult.victory ? "Grandma Approved!" : "Inspection Failed!"}
						</h2>
						<p className="mt-2 text-sm text-stone-300">{outcomeResult.reason}</p>

						<div className="mt-5 grid grid-cols-3 gap-2 rounded-lg border border-stone-800 bg-[#11151b] p-3 text-center">
							<div>
								<div className="text-[11px] uppercase text-stone-400">Tasks</div>
								<div className="font-mono text-base font-bold text-stone-100">
									{outcomeResult.completedCount}/{outcomeResult.totalCount}
								</div>
							</div>
							<div>
								<div className="text-[11px] uppercase text-stone-400">Shift Time</div>
								<div className="font-mono text-base font-bold text-stone-100">
									{Math.round(outcomeResult.elapsedSec)}s
								</div>
							</div>
							<div>
								<div className="text-[11px] uppercase text-stone-400">Cash Left</div>
								<div className="font-mono text-base font-bold text-amber-300">
									${outcomeResult.cashRemaining.toFixed(0)}
								</div>
							</div>
						</div>

						<div className="mt-5 flex gap-3">
							<button
								type="button"
								data-start="true"
								onClick={onRestart}
								className="flex-1 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400"
							>
								Try Again
							</button>
						</div>
					</div>
				</div>
			)}

			{/* RoutineSystem Blocking Context Message Dialog */}
			{activeContextMessage && (
				<div
					data-testid="routine-context-message-modal"
					className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
				>
					<div className="w-full max-w-md rounded-xl border border-stone-600 bg-[#151921] p-6 text-stone-100 shadow-2xl">
						<h3 className="text-lg font-bold text-amber-300">{activeContextMessage.title}</h3>
						<p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-stone-200">
							{activeContextMessage.message}
						</p>
						<div className="mt-5 flex justify-end">
							<button
								type="button"
								data-testid="routine-context-dismiss-btn"
								onClick={onDismissContextMessage}
								className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400"
							>
								{activeContextMessage.buttonLabel}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
};
