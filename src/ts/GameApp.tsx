import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import mission0Data from "../json/mission0_tasks.json";
import { ElectricalCatalog } from "./simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "./simulation/ElectricalCatalogTypes";
import { CircuitSolver } from "./simulation/CircuitSolver";
import { CircuitSolverTypes } from "./simulation/CircuitSolverTypes";
import { InventoryManager } from "./simulation/InventoryManager";
import { HouseLayout } from "./simulation/HouseLayout";
import { SoundEngine } from "./audio/SoundEngine";
import { CrosshairTargetInfo, HouseViewport, ViewportExternalState } from "./world/HouseViewport";
import { TitleOverlay } from "./ui/TitleOverlay";
import { GameHud } from "./ui/GameHud";
import { WiringCadEditor } from "./ui/WiringCadEditor";
import { SupplyShopModal } from "./ui/SupplyShopModal";
import { CableTaggerModal } from "./ui/CableTaggerModal";
import { SettingsModal } from "./ui/SettingsModal";
import { WireColorConventions } from "./simulation/WireColorConventions";

const MISSION_TASKS = mission0Data.tasks as ElectricalCatalogTypes.MissionTaskDefinition[];
const TOOL_ORDER: ElectricalCatalogTypes.ToolMode[] = [
	"hand",
	"screwdriver",
	"hammer",
	"wire",
	"multimeter",
	"tagger",
];

function createInitialFixtures(): ElectricalCatalogTypes.PlacedFixture[] {
	const initBrk = HouseLayout.getHouseBundle().meta.initialBreaker;
	return [
		{
			id: initBrk.id,
			kind: "breaker",
			subType: initBrk.subType,
			room: initBrk.room,
			position: { ...initBrk.position },
			normal: { ...initBrk.normal },
			coverRemoved: false,
			leftRockerOn: true,
			rightRockerOn: false,
			installedBulb: null,
			exploded: false,
			charred: false,
			internalConnections: [],
		},
	];
}

export const GameApp: React.FC = () => {
	const mountRef = useRef<HTMLDivElement | null>(null);
	const viewportRef = useRef<HouseViewport | null>(null);
	const soundRef = useRef<SoundEngine | null>(null);
	const uidCounterRef = useRef<number>(100);
	const nextUid = useCallback((prefix = "id") => `${prefix}_${++uidCounterRef.current}`, []);

	const initialAutostart =
		typeof window !== "undefined" && new URLSearchParams(window.location.search).get("autostart") === "1";

	const [gameState, setGameState] = useState<"title" | "playing" | "paused" | "gameover">(
		initialAutostart ? "playing" : "title",
	);
	const [room, setRoom] = useState<ElectricalCatalogTypes.RoomId>("vestibule");
	const [cash, setCash] = useState<number>(mission0Data.startingCash);
	const [tool, setTool] = useState<ElectricalCatalogTypes.ToolMode>("hand");
	const [inventory, setInventory] = useState<ElectricalCatalogTypes.InventoryItem[]>(() =>
		InventoryManager.createStarterInventory(),
	);
	const [selectedInventoryUid, setSelectedInventoryUid] = useState<string | null>(
		"inv_sw_type1_starter",
	);
	const [fixtures, setFixtures] = useState<ElectricalCatalogTypes.PlacedFixture[]>(() =>
		createInitialFixtures(),
	);
	const [cables, setCables] = useState<ElectricalCatalogTypes.PlacedCable[]>([]);
	const [draftCable, setDraftCable] = useState<{
		startFixtureId: string;
		cableInventoryUid: string;
		spec: ElectricalCatalogTypes.CableSpec;
		points: ElectricalCatalogTypes.Vec3[];
	} | null>(null);

	const [wiringFixtureId, setWiringFixtureId] = useState<string | null>(null);
	const [taggerTarget, setTaggerTarget] = useState<{ cableId: string | null; fixtureId: string | null } | null>(null);
	const [shopOpen, setShopOpen] = useState<boolean>(false);
	const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
	const [wireColorConvention, setWireColorConvention] = useState<ElectricalCatalogTypes.WireColorConventionId>(
		() => WireColorConventions.loadSavedId(),
	);
	const [altPointerUnlocked, setAltPointerUnlocked] = useState<boolean>(false);
	const [fadeToBlack, setFadeToBlack] = useState<boolean>(false);
	const [showMissionLog, setShowMissionLog] = useState<boolean>(false);
	const [headlampOn, setHeadlampOn] = useState<boolean>(true);
	const [timeOfDay, setTimeOfDay] = useState<ElectricalCatalogTypes.TimeOfDayMode>("night");
	const [muted, setMuted] = useState<boolean>(false);
	const [cutsceneActive, setCutsceneActive] = useState<boolean>(false);
	const [grandmaDialogue, setGrandmaDialogue] = useState<string>("");
	const [grandmaShocked, setGrandmaShocked] = useState<boolean>(false);
	const [grandmaPassed, setGrandmaPassed] = useState<boolean>(false);
	const [elapsedSec, setElapsedSec] = useState<number>(0);
	const [outcomeResult, setOutcomeResult] = useState<{
		victory: boolean;
		reason: string;
		completedCount: number;
		totalCount: number;
		elapsedSec: number;
		cashRemaining: number;
	} | null>(null);

	const [crosshair, setCrosshair] = useState<CrosshairTargetInfo>({
		label: "",
		subLabel: "",
		warning: null,
		fixtureId: null,
		cableId: null,
		grandmaHovered: false,
		meterReadout: null,
	});
	const transientWarningRef = useRef<{ text: string; expiresAt: number } | null>(null);
	const fadeTimerRef = useRef<number[]>([]);

	const mainsBreakerOn = useMemo(() => {
		const brk = fixtures.find((f) => f.kind === "breaker");
		return Boolean(brk?.leftRockerOn && !brk?.exploded);
	}, [fixtures]);

	const simResult = useMemo(
		() => CircuitSolver.solve(fixtures, cables, mainsBreakerOn, wireColorConvention),
		[fixtures, cables, mainsBreakerOn, wireColorConvention],
	);

	const taskStatuses = useMemo(
		() => CircuitSolver.evaluateMissionTasks(MISSION_TASKS, fixtures, cables, grandmaPassed),
		[fixtures, cables, grandmaPassed],
	);

	// Keep document.body.dataset.state mirrored at all times & manage pointer lock
	useEffect(() => {
		document.body.dataset.state = gameState;
		if (
			gameState !== "playing" ||
			shopOpen ||
			wiringFixtureId !== null ||
			taggerTarget !== null ||
			settingsOpen ||
			altPointerUnlocked
		) {
			document.exitPointerLock?.();
		}
	}, [gameState, shopOpen, wiringFixtureId, taggerTarget, settingsOpen, altPointerUnlocked]);

	const showWarningToast = useCallback((text: string) => {
		transientWarningRef.current = { text, expiresAt: performance.now() + 2400 };
		setCrosshair((prev) => ({ ...prev, warning: text }));
	}, []);

	const stateRef = useRef({
		gameState,
		tool,
		timeOfDay,
		inventory,
		selectedInventoryUid,
		fixtures,
		cables,
		draftCable,
		simResult,
		shopOpen,
		wiringFixtureId,
		taggerTarget,
		cutsceneActive,
		headlampOn,
		cash,
		elapsedSec,
	});
	stateRef.current = {
		gameState,
		tool,
		timeOfDay,
		inventory,
		selectedInventoryUid,
		fixtures,
		cables,
		draftCable,
		simResult,
		shopOpen,
		wiringFixtureId,
		taggerTarget,
		cutsceneActive,
		headlampOn,
		cash,
		elapsedSec,
	};

	const startShift = useCallback(() => {
		document.body.dataset.state = "playing";
		if (document.activeElement instanceof HTMLElement) {
			document.activeElement.blur();
		}
		setGameState("playing");
		window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
	}, []);

	const restartHouse = useCallback(() => {
		for (const id of fadeTimerRef.current) {
			window.clearTimeout(id);
		}
		fadeTimerRef.current = [];
		setFadeToBlack(false);
		setFixtures(createInitialFixtures());
		setCables([]);
		setDraftCable(null);
		setInventory(InventoryManager.createStarterInventory());
		setSelectedInventoryUid("inv_sw_type1_starter");
		setCash(mission0Data.startingCash);
		setTool("hand");
		setWiringFixtureId(null);
		setTaggerTarget(null);
		setShopOpen(false);
		setSettingsOpen(false);
		setCutsceneActive(false);
		setGrandmaShocked(false);
		setGrandmaPassed(false);
		setOutcomeResult(null);
		setElapsedSec(0);
		viewportRef.current?.resetPlayerSpawn();
		document.body.dataset.state = "playing";
		setGameState("playing");
		window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
	}, []);

	const finalizeGrandmaInspection = useCallback(
		(forcedFailure?: { reason: string; shocked?: boolean }) => {
			setCutsceneActive(false);
			const s = stateRef.current;

			if (forcedFailure) {
				if (forcedFailure.shocked) {
					setGrandmaShocked(true);
					soundRef.current?.playElectricShock();
				}
				const statuses = CircuitSolver.evaluateMissionTasks(
					MISSION_TASKS,
					s.fixtures,
					s.cables,
					false,
				);
				setOutcomeResult({
					victory: false,
					reason: forcedFailure.reason,
					completedCount: statuses.filter((t) => t.completed).length,
					totalCount: MISSION_TASKS.length,
					elapsedSec: s.elapsedSec,
					cashRemaining: s.cash,
				});
				setGameState("gameover");
				return;
			}

			// Evaluate all non-Grandma tasks thoroughly
			const preStatuses = CircuitSolver.evaluateMissionTasks(
				MISSION_TASKS,
				s.fixtures,
				s.cables,
				false,
			);
			const wiringTasks = preStatuses.filter((t) => t.taskId !== "task_grandma");
			const firstFailure = wiringTasks.find((t) => !t.completed);

			// Also check for any active hazard when switches are on
			if (s.simResult.hazards.some((h) => h.severity === "critical")) {
				const crit = s.simResult.hazards.find((h) => h.severity === "critical")!;
				soundRef.current?.playElectricShock();
				setOutcomeResult({
					victory: false,
					reason: crit.message,
					completedCount: wiringTasks.filter((t) => t.completed).length,
					totalCount: MISSION_TASKS.length,
					elapsedSec: s.elapsedSec,
					cashRemaining: s.cash,
				});
				setGameState("gameover");
				return;
			}

			if (firstFailure) {
				setOutcomeResult({
					victory: false,
					reason: `Grandma stumbled in the dark! ${firstFailure.reason}`,
					completedCount: wiringTasks.filter((t) => t.completed).length,
					totalCount: MISSION_TASKS.length,
					elapsedSec: s.elapsedSec,
					cashRemaining: s.cash,
				});
				setGameState("gameover");
				return;
			}

			setGrandmaPassed(true);
			soundRef.current?.playSuccessChime();
			setOutcomeResult({
				victory: true,
				reason: "Every switch, brass dome, and stairwell circuit lit up safely at 3:00 AM. Grandma made it to bed without a single spark!",
				completedCount: MISSION_TASKS.length,
				totalCount: MISSION_TASKS.length,
				elapsedSec: s.elapsedSec,
				cashRemaining: s.cash,
			});
			setGameState("gameover");
		},
		[],
	);

	const triggerGrandmaInspection = useCallback(() => {
		for (const id of fadeTimerRef.current) {
			window.clearTimeout(id);
		}
		fadeTimerRef.current = [];
		setShopOpen(false);
		setWiringFixtureId(null);
		setTaggerTarget(null);
		setSettingsOpen(false);
		setGrandmaShocked(false);
		setFadeToBlack(true);

		const t1 = window.setTimeout(() => {
			setGrandmaDialogue("3:00 AM — Grandma unlocks the front door and steps into the vestibule...");
			setCutsceneActive(true);
			const t2 = window.setTimeout(() => {
				setFadeToBlack(false);
			}, 120);
			fadeTimerRef.current.push(t2);
		}, 420);
		fadeTimerRef.current.push(t1);
	}, []);

	// Initialize WebGL Viewport once
	useEffect(() => {
		if (!mountRef.current) return;
		const sound = new SoundEngine();
		soundRef.current = sound;

		const initialViewportState: ViewportExternalState = {
			gameState: stateRef.current.gameState,
			overlayOpen: false,
			tool: stateRef.current.tool,
			timeOfDay: stateRef.current.timeOfDay,
			selectedInventoryItem: null,
			fixtures: stateRef.current.fixtures,
			cables: stateRef.current.cables,
			simResult: stateRef.current.simResult,
			draftCablePoints: [],
			headlampOn: stateRef.current.headlampOn,
			cutsceneActive: false,
			grandmaShocked: false,
		};

		const viewport = new HouseViewport(mountRef.current, initialViewportState, {
			onCrosshairTargetChange: (info) => {
				const tr = transientWarningRef.current;
				if (tr && performance.now() < tr.expiresAt && !info.warning) {
					setCrosshair({ ...info, warning: tr.text });
				} else {
					setCrosshair(info);
				}
			},

			onRoomChange: (newRoom) => setRoom(newRoom),

			onToggleHeadlamp: () => {
				setHeadlampOn((prev) => !prev);
				soundRef.current?.playSwitchClick(true);
			},

			onToggleTimeOfDay: () => {
				setTimeOfDay((prev) => (prev === "night" ? "day" : "night"));
				soundRef.current?.playSwitchClick(true);
			},

			onCycleTool: (delta) => {
				setTool((prev) => {
					const idx = TOOL_ORDER.indexOf(prev);
					const nextIdx = (idx + delta + TOOL_ORDER.length) % TOOL_ORDER.length;
					return TOOL_ORDER[nextIdx];
				});
			},

			onCycleInventory: (delta) => {
				const s = stateRef.current;
				if (s.inventory.length === 0) return;
				const idx = s.inventory.findIndex((i) => i.uid === s.selectedInventoryUid);
				const base = idx === -1 ? 0 : idx;
				const nextIdx = (base + delta + s.inventory.length) % s.inventory.length;
				setSelectedInventoryUid(s.inventory[nextIdx].uid);
			},

			onAltPointerUnlockChange: (unlocked) => {
				setAltPointerUnlocked(unlocked);
			},

			onGrandmaFootstep: () => {
				soundRef.current?.playFootstep();
			},

			onGrandmaDoorOpen: () => {
				soundRef.current?.playDoorOpen();
			},

			onInteractGrandma: () => {
				triggerGrandmaInspection();
			},

			onInteractCable: (cableId, button) => {
				const s = stateRef.current;
				if (s.tool === "tagger" && button === "left") {
					setTaggerTarget({ cableId, fixtureId: null });
					soundRef.current?.playCableTag();
				} else if ((s.tool === "tagger" || s.tool === "wire") && button === "right") {
					setCables((prev) => prev.filter((c) => c.id !== cableId));
					showWarningToast("Removed cable run.");
					soundRef.current?.playWireSnap();
				} else if (s.tool === "multimeter") {
					soundRef.current?.playMultimeterBeep();
				}
			},

			onGrandmaStepUpdate: (wpIdx, dialogue) => {
				setGrandmaDialogue(dialogue);
				const waypoints = HouseLayout.getGrandmaTourWaypoints();
				const wp = waypoints[wpIdx];
				if (!wp) return;

				const s = stateRef.current;
				// Check room hazards or flip room switch during walkthrough
				const roomFixes = s.fixtures.filter((f) => f.room === wp.room && !f.exploded);
				const roomSwitch = roomFixes.find((f) => f.kind === "switch");
				if (roomSwitch) {
					if (roomSwitch.coverRemoved) {
						viewportRef.current?.triggerShockFx(roomSwitch.position);
						finalizeGrandmaInspection({
							reason: `Grandma touched exposed live terminals on the uncovered ${wp.room} switch!`,
							shocked: true,
						});
						return;
					}
					// Toggle switch so live lighting changes visibly during cutscene
					setFixtures((prev) =>
						prev.map((f) =>
							f.id === roomSwitch.id ? { ...f, leftRockerOn: !f.leftRockerOn } : f,
						),
					);
					soundRef.current?.playSwitchClick(!roomSwitch.leftRockerOn);
				}

				for (const rf of roomFixes) {
					const lampState = s.simResult.lamps[rf.id];
					if (lampState?.shockHazard) {
						viewportRef.current?.triggerShockFx(rf.position);
						finalizeGrandmaInspection({
							reason: `Grandma brushed the ungrounded ${wp.room} metal fixture (${lampState.chassisVoltageV.toFixed(0)}V)!`,
							shocked: true,
						});
						return;
					}
				}
			},

			onGrandmaTourFinished: () => {
				finalizeGrandmaInspection();
			},

			onFrameSimTick: (dt) => {
				const s = stateRef.current;
				setElapsedSec((prev) => prev + dt);

				// Check for critical short circuit or overload in real time
				if (s.simResult.shortCircuitDetected) {
					const breaker = s.fixtures.find((f) => f.kind === "breaker");
					if (breaker && breaker.leftRockerOn) {
						soundRef.current?.playExplosion();
						viewportRef.current?.triggerExplosionFx(breaker.position);
						showWarningToast("SHORT CIRCUIT! Main Breaker Tripped!");
						setFixtures((prev) =>
							prev.map((f) =>
								f.kind === "breaker" ? { ...f, leftRockerOn: false } : f,
							),
						);
					}
				}

				// Advance bulb warmup (especially Mercury 23W!) & gentle wear
				let anyBulbChanged = false;
				for (const f of s.fixtures) {
					if (f.kind !== "lamp" || !f.installedBulb || f.installedBulb.burnedOut) continue;
					const lampSim = s.simResult.lamps[f.id];
					if (lampSim?.lit && f.installedBulb.warmupProgress < 1) {
						anyBulbChanged = true;
					}
				}
				if (anyBulbChanged) {
					setFixtures((prev) =>
						prev.map((f) => {
							if (f.kind !== "lamp" || !f.installedBulb || f.installedBulb.burnedOut) return f;
							const lampSim = s.simResult.lamps[f.id];
							if (!lampSim?.lit) return f;
							const def = ElectricalCatalog.BULBS[f.installedBulb.bulbType];
							const nextWarmup = Math.min(
								1,
								f.installedBulb.warmupProgress + dt / Math.max(0.05, def.warmupSeconds),
							);
							const nextWear = Math.min(100, f.installedBulb.wear + dt * 0.08);
							return {
								...f,
								installedBulb: {
									...f.installedBulb,
									warmupProgress: nextWarmup,
									wear: nextWear,
								},
							};
						}),
					);
				}
			},

			onInteractWall: (point, normal, hitRoom, slotId, button) => {
				const s = stateRef.current;
				if (s.tool === "hammer" && button === "left") {
					const sel = s.inventory.find((i) => i.uid === s.selectedInventoryUid);
					if (!sel || (sel.kind !== "switch" && sel.kind !== "lamp_base")) {
						showWarningToast("Select a Switch or Lamp Base from inventory first!");
						return;
					}
					if (hitRoom === "exterior") {
						showWarningToast("Mount fixtures inside the house!");
						return;
					}
					const { items: nextInv, consumed } = InventoryManager.consumeOne(s.inventory, sel.uid);
					if (!consumed) return;
					const newFixture: ElectricalCatalogTypes.PlacedFixture = {
						id: nextUid("fix"),
						kind: consumed.kind === "switch" ? "switch" : "lamp",
						subType: consumed.itemId,
						room: hitRoom,
						position: point,
						normal,
						coverRemoved: false,
						leftRockerOn: false,
						rightRockerOn: false,
						installedBulb: null,
						exploded: false,
						charred: false,
						slotId,
					};
					setInventory(nextInv);
					if (!nextInv.some((i) => i.uid === s.selectedInventoryUid)) {
						setSelectedInventoryUid(nextInv[0]?.uid ?? null);
					}
					setFixtures((prev) => [...prev, newFixture]);
					soundRef.current?.playHammerThud();
				} else if (s.tool === "wire") {
					if (button === "left" && s.draftCable) {
						setDraftCable({
							...s.draftCable,
							points: [...s.draftCable.points, point],
						});
						soundRef.current?.playWireSnap();
					} else if (button === "right" && s.draftCable) {
						if (s.draftCable.points.length > 1) {
							setDraftCable({
								...s.draftCable,
								points: s.draftCable.points.slice(0, -1),
							});
						} else {
							setDraftCable(null);
						}
						soundRef.current?.playWireSnap();
					}
				}
			},

			onInteractFixture: (fixtureId, button) => {
				const s = stateRef.current;
				const fx = s.fixtures.find((f) => f.id === fixtureId);
				if (!fx) return;

				if (s.tool === "screwdriver") {
					if (button === "right") {
						if (fx.coverRemoved) {
							showWarningToast("Cover is already removed.");
							return;
						}
						const lidLabel =
							fx.kind === "breaker"
								? "Breaker Door"
								: fx.kind === "switch"
									? ElectricalCatalog.SWITCHES[fx.subType as ElectricalCatalogTypes.SwitchTypeId]?.lidName ?? "Switch Lid"
									: ElectricalCatalog.LAMP_BASES[fx.subType as ElectricalCatalogTypes.LampBaseTypeId]?.lidName ?? "Lamp Cover";

						setFixtures((prev) =>
							prev.map((f) => (f.id === fx.id ? { ...f, coverRemoved: true } : f)),
						);
						setInventory((prev) =>
							InventoryManager.addItem(
								prev,
								{
									kind: "lid",
									itemId: fx.subType,
									label: lidLabel,
									quantity: 1,
									wear: 0,
									lidFixtureId: fx.id,
								},
								() => nextUid("lid"),
							),
						);
						soundRef.current?.playScrewTurn();
					} else {
						if (!fx.coverRemoved) {
							showWarningToast("Use RMB to unscrew the lid.");
							return;
						}
						const lidItem =
							s.inventory.find((i) => i.kind === "lid" && i.lidFixtureId === fx.id) ??
							s.inventory.find((i) => i.kind === "lid" && i.itemId === fx.subType);
						if (!lidItem) {
							showWarningToast("No matching lid in inventory!");
							return;
						}
						const { items: nextInv } = InventoryManager.consumeOne(s.inventory, lidItem.uid);
						setInventory(nextInv);
						setFixtures((prev) =>
							prev.map((f) => (f.id === fx.id ? { ...f, coverRemoved: false } : f)),
						);
						soundRef.current?.playScrewTurn();
					}
					return;
				}

				if (s.tool === "hammer" && button === "right") {
					if (fx.kind === "breaker") {
						showWarningToast("Cannot remove the main house breaker panel.");
						return;
					}
					if (!fx.coverRemoved) {
						showWarningToast("Unscrew lid with Screwdriver (RMB) before pulling fixture out!");
						return;
					}
					const hasCables = s.cables.some(
						(c) => c.start.fixtureId === fx.id || c.end.fixtureId === fx.id,
					);
					if (hasCables) {
						showWarningToast("Disconnect/remove cables attached to this fixture first!");
						return;
					}
					setFixtures((prev) => prev.filter((f) => f.id !== fx.id));
					const itemKind = fx.kind === "switch" ? "switch" : "lamp_base";
					const label =
						fx.kind === "switch"
							? ElectricalCatalog.SWITCHES[fx.subType as ElectricalCatalogTypes.SwitchTypeId]?.name ?? fx.subType
							: ElectricalCatalog.LAMP_BASES[fx.subType as ElectricalCatalogTypes.LampBaseTypeId]?.name ?? fx.subType;
					setInventory((prev) =>
						InventoryManager.addItem(
							prev,
							{ kind: itemKind, itemId: fx.subType, label, quantity: 1, wear: 0 },
							() => nextUid("fx"),
						),
					);
					soundRef.current?.playHammerThud();
					return;
				}

				if (s.tool === "wire") {
					if (button === "right") {
						if (s.draftCable) {
							if (s.draftCable.points.length > 1) {
								setDraftCable({
									...s.draftCable,
									points: s.draftCable.points.slice(0, -1),
								});
							} else {
								setDraftCable(null);
							}
							soundRef.current?.playWireSnap();
						} else {
							// RMB on fixture with no draft deletes last attached cable to clean up wiring mistakes
							const attached = s.cables.find(
								(c) => c.end.fixtureId === fx.id || c.start.fixtureId === fx.id,
							);
							if (attached) {
								setCables((prev) => prev.filter((c) => c.id !== attached.id));
								showWarningToast("Removed attached cable.");
								soundRef.current?.playWireSnap();
							}
						}
						return;
					}

					const anchorPt = {
						x: fx.position.x + fx.normal.x * 0.04,
						y: fx.position.y + fx.normal.y * 0.04,
						z: fx.position.z + fx.normal.z * 0.04,
					};

					if (!s.draftCable) {
						const sel = s.inventory.find((i) => i.uid === s.selectedInventoryUid && i.kind === "cable");
						const cableItem = sel ?? s.inventory.find((i) => i.kind === "cable");
						if (!cableItem || !cableItem.cableSpec) {
							showWarningToast("Out of cable! Buy a reel in Shop [B].");
							return;
						}
						setDraftCable({
							startFixtureId: fx.id,
							cableInventoryUid: cableItem.uid,
							spec: cableItem.cableSpec,
							points: [anchorPt],
						});
						soundRef.current?.playWireSnap();
					} else {
						if (s.draftCable.startFixtureId === fx.id) {
							showWarningToast("Pick a different fixture to finish the cable run.");
							return;
						}
						const finalPts = [...s.draftCable.points, anchorPt];
						const lengthMeters = ElectricalCatalog.computeCableLengthMeters(finalPts);
						const { items: nextInv, ok } = InventoryManager.consumeCableMeters(
							s.inventory,
							s.draftCable.cableInventoryUid,
							lengthMeters,
						);
						if (!ok) {
							showWarningToast(`Need ${Math.ceil(lengthMeters)}m on reel! Buy more cable in Shop [B].`);
							return;
						}

						const resPerCore = ElectricalCatalog.computeCoreResistanceOhm(
							s.draftCable.spec,
							lengthMeters,
						);
						const newCable: ElectricalCatalogTypes.PlacedCable = {
							id: nextUid("cab"),
							spec: s.draftCable.spec,
							points: finalPts,
							lengthMeters,
							resistancePerCoreOhm: resPerCore,
							start: { fixtureId: s.draftCable.startFixtureId },
							end: { fixtureId: fx.id },
							coreConnections: {},
							cores: [],
							melted: false,
						};
						setInventory(nextInv);
						setCables((prev) => [...prev, newCable]);
						setDraftCable(null);
						soundRef.current?.playWireSnap();
						// Open terminal wiring immediately if cover is already off
						if (fx.coverRemoved) {
							setWiringFixtureId(fx.id);
						}
					}
					return;
				}

				if (s.tool === "multimeter") {
					soundRef.current?.playMultimeterBeep();
					return;
				}

				if (s.tool === "tagger") {
					const attached = s.cables.filter(
						(c) => c.start.fixtureId === fx.id || c.end.fixtureId === fx.id,
					);
					if (attached.length === 0) {
						showWarningToast("No cables attached to this fixture yet.");
						return;
					}
					setTaggerTarget({ cableId: attached[0].id, fixtureId: fx.id });
					soundRef.current?.playWireSnap();
					return;
				}

				// HAND tool interactions
				if (s.tool === "hand") {
					if (fx.coverRemoved) {
						setWiringFixtureId(fx.id);
						return;
					}
					if (fx.kind === "breaker") {
						const nextOn = !fx.leftRockerOn;
						setFixtures((prev) =>
							prev.map((f) => (f.id === fx.id ? { ...f, leftRockerOn: nextOn } : f)),
						);
						soundRef.current?.playSwitchClick(nextOn);
						return;
					}
					if (fx.kind === "switch") {
						const swDef = ElectricalCatalog.SWITCHES[fx.subType as ElectricalCatalogTypes.SwitchTypeId];
						if (button === "right" && swDef?.hasRightRocker) {
							setFixtures((prev) =>
								prev.map((f) =>
									f.id === fx.id ? { ...f, rightRockerOn: !f.rightRockerOn } : f,
								),
							);
							soundRef.current?.playSwitchClick(!fx.rightRockerOn);
						} else {
							setFixtures((prev) =>
								prev.map((f) =>
									f.id === fx.id ? { ...f, leftRockerOn: !f.leftRockerOn } : f,
								),
							);
							soundRef.current?.playSwitchClick(!fx.leftRockerOn);
						}
						return;
					}
					if (fx.kind === "lamp") {
						if (fx.installedBulb) {
							const removed = fx.installedBulb;
							const bulbDef = ElectricalCatalog.BULBS[removed.bulbType];
							setFixtures((prev) =>
								prev.map((f) => (f.id === fx.id ? { ...f, installedBulb: null } : f)),
							);
							setInventory((prev) =>
								InventoryManager.addItem(
									prev,
									{
										kind: "bulb",
										itemId: removed.bulbType,
										label: removed.wear > 0 ? `${bulbDef.name} (Used)` : bulbDef.name,
										quantity: 1,
										wear: Math.round(Math.max(1, removed.wear)),
									},
									() => nextUid("bulb"),
								),
							);
							soundRef.current?.playScrewTurn();
						} else {
							const selBulb =
								s.inventory.find((i) => i.uid === s.selectedInventoryUid && i.kind === "bulb") ??
								s.inventory.find((i) => i.kind === "bulb");
							if (!selBulb) {
								showWarningToast("No bulb in inventory! Buy a bulb in Shop [B].");
								return;
							}
							const { items: nextInv, consumed } = InventoryManager.consumeOne(s.inventory, selBulb.uid);
							if (!consumed) return;
							setInventory(nextInv);
							setFixtures((prev) =>
								prev.map((f) =>
									f.id === fx.id
										? {
												...f,
												installedBulb: {
													bulbType: consumed.itemId as ElectricalCatalogTypes.BulbTypeId,
													wear: consumed.wear,
													burnedOut: false,
													warmupProgress: 0,
												},
											}
										: f,
								),
							);
							soundRef.current?.playScrewTurn();
						}
					}
				}
			},
		});

		viewportRef.current = viewport;
		return () => {
			viewport.dispose();
			viewportRef.current = null;
		};
	}, [finalizeGrandmaInspection, nextUid, showWarningToast, triggerGrandmaInspection]);

	// Push React state changes into the isolated Three.js viewport without recreating the canvas
	useEffect(() => {
		const selItem = inventory.find((i) => i.uid === selectedInventoryUid) ?? null;
		viewportRef.current?.syncExternalState({
			gameState,
			overlayOpen: shopOpen || wiringFixtureId !== null || taggerTarget !== null || settingsOpen,
			tool,
			timeOfDay,
			selectedInventoryItem: selItem,
			fixtures,
			cables,
			simResult,
			draftCablePoints: draftCable?.points ?? [],
			headlampOn,
			cutsceneActive,
			grandmaShocked,
		});
	}, [
		gameState,
		shopOpen,
		wiringFixtureId,
		taggerTarget,
		settingsOpen,
		tool,
		timeOfDay,
		inventory,
		selectedInventoryUid,
		fixtures,
		cables,
		simResult,
		draftCable,
		headlampOn,
		cutsceneActive,
		grandmaShocked,
	]);

	// Global keyboard shortcuts (Start on Title, Tool hotkeys, Shop, Settings, Mission Log, Pause)
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (gameState === "title") {
				if (e.code === "Enter" || e.code === "Space") {
					e.preventDefault();
					startShift();
				} else if (e.code === "KeyO") {
					e.preventDefault();
					setSettingsOpen((prev) => !prev);
				} else if (e.code === "Escape" && settingsOpen) {
					e.preventDefault();
					setSettingsOpen(false);
				}
				return;
			}
			if (gameState === "gameover") {
				return;
			}

			if (e.code === "Escape") {
				e.preventDefault();
				if (settingsOpen) {
					setSettingsOpen(false);
					window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
				} else if (taggerTarget) {
					setTaggerTarget(null);
					window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
				} else if (wiringFixtureId) {
					setWiringFixtureId(null);
					window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
				} else if (shopOpen) {
					setShopOpen(false);
					window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
				} else {
					setGameState((prev) => {
						const next = prev === "playing" ? "paused" : "playing";
						if (next === "playing") {
							window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
						}
						return next;
					});
				}
				return;
			}

			if (taggerTarget) {
				// Let text input accept keys freely while CableTaggerModal is open
				return;
			}

			if (e.code === "KeyO" && !wiringFixtureId) {
				e.preventDefault();
				setShopOpen(false);
				setSettingsOpen((prev) => !prev);
				return;
			}

			if (e.code === "KeyP" && !shopOpen && !wiringFixtureId && !settingsOpen) {
				setGameState((prev) => (prev === "playing" ? "paused" : "playing"));
				return;
			}

			if (e.code === "KeyM") {
				setMuted((prev) => {
					const next = !prev;
					soundRef.current?.setMuted(next);
					return next;
				});
				return;
			}

			if (gameState !== "playing" || cutsceneActive) return;

			if (e.code === "KeyB") {
				setWiringFixtureId(null);
				setSettingsOpen(false);
				setShopOpen((prev) => !prev);
				return;
			}

			if (e.code === "Tab") {
				e.preventDefault();
				setShowMissionLog((prev) => !prev);
				return;
			}

			if (shopOpen || wiringFixtureId || settingsOpen) return;

			if (e.code === "Digit1") setTool("hand");
			if (e.code === "Digit2") setTool("screwdriver");
			if (e.code === "Digit3") setTool("hammer");
			if (e.code === "Digit4") setTool("wire");
			if (e.code === "Digit5") setTool("multimeter");
			if (e.code === "Digit6") setTool("tagger");
		};

		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [gameState, shopOpen, wiringFixtureId, taggerTarget, settingsOpen, cutsceneActive, startShift]);

	const handleLiveWireShock = useCallback(
		(_voltageV: number, detail: string) => {
			const s = stateRef.current;
			const fx = s.fixtures.find((f) => f.id === s.wiringFixtureId);
			setWiringFixtureId(null);
			soundRef.current?.playElectricShock();
			if (fx) {
				viewportRef.current?.triggerShockFx(fx.position);
			}
			const statuses = CircuitSolver.evaluateMissionTasks(
				MISSION_TASKS,
				s.fixtures,
				s.cables,
				false,
			);
			setOutcomeResult({
				victory: false,
				reason: detail,
				completedCount: statuses.filter((t) => t.completed).length,
				totalCount: MISSION_TASKS.length,
				elapsedSec: s.elapsedSec,
				cashRemaining: s.cash,
			});
			setGameState("gameover");
		},
		[],
	);

	const handleConnectNodes = useCallback(
		(nodeA: string, nodeB: string) => {
			if (!wiringFixtureId) return;
			const s = stateRef.current;
			const vA = CircuitSolver.getNodeVoltage(s.simResult, wiringFixtureId, nodeA);
			const vB = CircuitSolver.getNodeVoltage(s.simResult, wiringFixtureId, nodeB);
			if (Math.max(vA, vB) > 45) {
				handleLiveWireShock(
					Math.max(vA, vB),
					`Electrocuted! You connected energized ${Math.max(vA, vB).toFixed(0)}V AC wiring without isolating the Main Breaker first.`,
				);
				return;
			}

			const isCoreA = nodeA.startsWith("core:");
			const isCoreB = nodeB.startsWith("core:");
			const isTermA = nodeA.startsWith("term:");
			const isTermB = nodeB.startsWith("term:");

			if ((isCoreA && isTermB) || (isCoreB && isTermA)) {
				const coreTok = isCoreA ? nodeA : nodeB;
				const termTok = isTermA ? nodeA : nodeB;
				const [, cabId, idxStr] = coreTok.split(":");
				const termId = termTok.slice(5);
				const key = `${wiringFixtureId}:${idxStr}`;
				setCables((prev) =>
					prev.map((c) => {
						if (c.id !== cabId) return c;
						return {
							...c,
							coreConnections: {
								...c.coreConnections,
								[key]: termId,
							},
						};
					}),
				);
				soundRef.current?.playWireSnap();
				return;
			}

			// Core-to-core splice OR terminal-to-terminal jumper inside fixture.internalConnections
			setFixtures((prev) =>
				prev.map((f) => {
					if (f.id !== wiringFixtureId) return f;
					const existing = f.internalConnections ?? [];
					const dup = existing.some(
						(ic) =>
							(ic.from === nodeA && ic.to === nodeB) ||
							(ic.from === nodeB && ic.to === nodeA),
					);
					if (dup) return f;
					return {
						...f,
						internalConnections: [...existing, { from: nodeA, to: nodeB }],
					};
				}),
			);
			soundRef.current?.playWireSnap();
		},
		[wiringFixtureId, handleLiveWireShock],
	);

	const handleDisconnectNodes = useCallback(
		(nodeA: string, nodeB: string) => {
			if (!wiringFixtureId) return;
			const s = stateRef.current;
			const vA = CircuitSolver.getNodeVoltage(s.simResult, wiringFixtureId, nodeA);
			const vB = CircuitSolver.getNodeVoltage(s.simResult, wiringFixtureId, nodeB);
			if (Math.max(vA, vB) > 45) {
				handleLiveWireShock(
					Math.max(vA, vB),
					`Electrocuted! You detached energized ${Math.max(vA, vB).toFixed(0)}V AC conductors without isolating the Main Breaker first.`,
				);
				return;
			}

			const isCoreA = nodeA.startsWith("core:");
			const isCoreB = nodeB.startsWith("core:");
			const isTermA = nodeA.startsWith("term:");
			const isTermB = nodeB.startsWith("term:");

			if ((isCoreA && isTermB) || (isCoreB && isTermA)) {
				const coreTok = isCoreA ? nodeA : nodeB;
				const termTok = isTermA ? nodeA : nodeB;
				const [, cabId, idxStr] = coreTok.split(":");
				const termId = termTok.slice(5);
				const key = `${wiringFixtureId}:${idxStr}`;
				setCables((prev) =>
					prev.map((c) => {
						if (c.id !== cabId) return c;
						if (c.coreConnections[key] !== termId) return c;
						const nextConns = { ...c.coreConnections };
						delete nextConns[key];
						return { ...c, coreConnections: nextConns };
					}),
				);
			}

			setFixtures((prev) =>
				prev.map((f) => {
					if (f.id !== wiringFixtureId || !f.internalConnections) return f;
					return {
						...f,
						internalConnections: f.internalConnections.filter(
							(ic) =>
								!(
									(ic.from === nodeA && ic.to === nodeB) ||
									(ic.from === nodeB && ic.to === nodeA)
								),
						),
					};
				}),
			);
			soundRef.current?.playWireSnap();
		},
		[wiringFixtureId, handleLiveWireShock],
	);

	const handleUpdateCableTag = useCallback((cableId: string, tag: string) => {
		const trimmed = tag.trim();
		setCables((prev) =>
			prev.map((c) =>
				c.id === cableId ? { ...c, tag: trimmed.length > 0 ? trimmed : undefined } : c,
			),
		);
		soundRef.current?.playCableTag();
	}, []);

	const activeWiringFixture = wiringFixtureId
		? fixtures.find((f) => f.id === wiringFixtureId) ?? null
		: null;

	return (
		<div className="relative h-screen w-screen overflow-hidden bg-[#0e1116]">
			{/* Dedicated Isolated Three.js Mount Container */}
			<div ref={mountRef} data-testid="game-canvas-container" className="h-full w-full" />

			{gameState === "title" && (
				<TitleOverlay
					onStart={startShift}
					onOpenSettings={() => setSettingsOpen(true)}
				/>
			)}

			{gameState !== "title" && (
				<GameHud
					gameState={gameState}
					room={room}
					cash={cash}
					tool={tool}
					timeOfDay={timeOfDay}
					inventory={inventory}
					selectedInventoryUid={selectedInventoryUid}
					tasks={MISSION_TASKS}
					taskStatuses={taskStatuses}
					simResult={simResult}
					crosshair={crosshair}
					headlampOn={headlampOn}
					muted={muted}
					showMissionLog={showMissionLog}
					cutsceneActive={cutsceneActive}
					grandmaDialogue={grandmaDialogue}
					altPointerUnlocked={altPointerUnlocked}
					outcomeResult={outcomeResult}
					onSelectTool={setTool}
					onSelectInventory={setSelectedInventoryUid}
					onOpenShop={() => {
						setWiringFixtureId(null);
						setTaggerTarget(null);
						setSettingsOpen(false);
						setShopOpen(true);
					}}
					onOpenSettings={() => {
						setWiringFixtureId(null);
						setTaggerTarget(null);
						setShopOpen(false);
						setSettingsOpen(true);
					}}
					onToggleMissionLog={() => setShowMissionLog((prev) => !prev)}
					onToggleHeadlamp={() => setHeadlampOn((prev) => !prev)}
					onToggleTimeOfDay={() => setTimeOfDay((prev) => (prev === "night" ? "day" : "night"))}
					onToggleMute={() =>
						setMuted((prev) => {
							const next = !prev;
							soundRef.current?.setMuted(next);
							return next;
						})
					}
					onTogglePause={() =>
						setGameState((prev) => {
							const next = prev === "playing" ? "paused" : "playing";
							if (next === "playing") {
								window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
							}
							return next;
						})
					}
					onTriggerGrandmaWalk={triggerGrandmaInspection}
					onSkipCutscene={() => finalizeGrandmaInspection()}
					onRestart={restartHouse}
				/>
			)}

			{shopOpen && gameState === "playing" && (
				<SupplyShopModal
					cash={cash}
					onBuySwitch={(id) => {
						const item = ElectricalCatalog.SWITCHES[id];
						if (cash < item.price) return;
						setCash((c) => c - item.price);
						setInventory((prev) => {
							const updated = InventoryManager.addItem(
								prev,
								{ kind: "switch", itemId: id, label: item.name, quantity: 1, wear: 0 },
								() => nextUid("sw"),
							);
							const match = updated.find((u) => u.kind === "switch" && u.itemId === id);
							if (match) setSelectedInventoryUid(match.uid);
							return updated;
						});
					}}
					onBuyLampBase={(id) => {
						const item = ElectricalCatalog.LAMP_BASES[id];
						if (cash < item.price) return;
						setCash((c) => c - item.price);
						setInventory((prev) => {
							const updated = InventoryManager.addItem(
								prev,
								{ kind: "lamp_base", itemId: id, label: item.name, quantity: 1, wear: 0 },
								() => nextUid("lamp"),
							);
							const match = updated.find((u) => u.kind === "lamp_base" && u.itemId === id);
							if (match) setSelectedInventoryUid(match.uid);
							return updated;
						});
					}}
					onBuyBulb={(id) => {
						const item = ElectricalCatalog.BULBS[id];
						if (cash < item.price) return;
						setCash((c) => c - item.price);
						setInventory((prev) => {
							const updated = InventoryManager.addItem(
								prev,
								{ kind: "bulb", itemId: id, label: item.name, quantity: 1, wear: 0 },
								() => nextUid("bulb"),
							);
							const match = updated.find((u) => u.kind === "bulb" && u.itemId === id && u.wear === 0);
							if (match) setSelectedInventoryUid(match.uid);
							return updated;
						});
					}}
					onBuyCable={(spec, meters) => {
						const cost = Number((spec.pricePerMeter * meters).toFixed(2));
						if (cash < cost) return;
						setCash((c) => c - cost);
						setInventory((prev) => {
							const updated = InventoryManager.addItem(
								prev,
								{
									kind: "cable",
									itemId: spec.id,
									label: spec.name,
									quantity: meters,
									wear: 0,
									cableSpec: spec,
								},
								() => nextUid("cab"),
							);
							const match = updated.find((u) => u.kind === "cable" && u.cableSpec?.id === spec.id);
							if (match) setSelectedInventoryUid(match.uid);
							return updated;
						});
					}}
					onClose={() => {
						setShopOpen(false);
						window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
					}}
				/>
			)}

			{activeWiringFixture && gameState === "playing" && (
				<WiringCadEditor
					fixture={activeWiringFixture}
					fixtures={fixtures}
					cables={cables}
					simResult={simResult}
					wireColorConvention={wireColorConvention}
					onConnectNodes={handleConnectNodes}
					onDisconnectNodes={handleDisconnectNodes}
					onUpdateCableTag={handleUpdateCableTag}
					onProbeBeep={() => soundRef.current?.playMultimeterBeep()}
					onLiveWireShock={handleLiveWireShock}
					onClose={() => {
						setWiringFixtureId(null);
						window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
					}}
				/>
			)}

			{taggerTarget && gameState === "playing" && (
				<CableTaggerModal
					cables={cables}
					fixtures={fixtures}
					initialCableId={taggerTarget.cableId}
					fixtureId={taggerTarget.fixtureId}
					onSaveTag={handleUpdateCableTag}
					onClose={() => {
						setTaggerTarget(null);
						window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
					}}
				/>
			)}

			{settingsOpen && (
				<SettingsModal
					wireColorConvention={wireColorConvention}
					onChangeWireColorConvention={(id) => {
						setWireColorConvention(id);
						WireColorConventions.saveId(id);
					}}
					onClose={() => {
						setSettingsOpen(false);
						window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
					}}
				/>
			)}

			{/* Black fade curtain for Grandma 3 AM front door transition */}
			<div
				className={`pointer-events-none fixed inset-0 z-50 bg-black transition-opacity duration-300 ${
					fadeToBlack ? "opacity-100" : "opacity-0"
				}`}
			/>
		</div>
	);
};
