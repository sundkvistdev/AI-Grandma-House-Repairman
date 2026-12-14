import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ElectricalCatalog } from "./simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "./simulation/ElectricalCatalogTypes";
import { MissionCatalog } from "./simulation/MissionCatalog";
import { MissionCatalogTypes } from "./simulation/MissionCatalogTypes";
import { CircuitSolver } from "./simulation/CircuitSolver";
import { CircuitSolverTypes } from "./simulation/CircuitSolverTypes";
import { InventoryManager } from "./simulation/InventoryManager";
import { HouseLayout } from "./simulation/HouseLayout";
import { SaveGameManager } from "./simulation/SaveGameManager";
import { SaveGameManagerTypes } from "./simulation/SaveGameManagerTypes";
import { CheatCodeEngine } from "./simulation/CheatCodeEngine";
import { SoundEngine } from "./audio/SoundEngine";
import { CrosshairTargetInfo, HouseViewport, ViewportExternalState } from "./world/HouseViewport";
import { TitleOverlay } from "./ui/TitleOverlay";
import { GameHud } from "./ui/GameHud";
import { WiringCadEditor } from "./ui/WiringCadEditor";
import { SupplyShopModal } from "./ui/SupplyShopModal";
import { CableTaggerModal } from "./ui/CableTaggerModal";
import { SettingsModal } from "./ui/SettingsModal";
import { SaveLoadModal } from "./ui/SaveLoadModal";
import { CheatConsoleModal } from "./ui/CheatConsoleModal";
import { DeveloperEditorModal } from "./ui/DeveloperEditorModal";
import { WireColorConventions } from "./simulation/WireColorConventions";
import { GraphicsSettings } from "./simulation/GraphicsSettings";
import { GraphicsSettingsTypes } from "./simulation/GraphicsSettingsTypes";
import { DeveloperContentStore } from "./simulation/DeveloperContentStore";
import { GrandmaPathfinder } from "./simulation/GrandmaPathfinder";
import { KeybindManager } from "./input/KeybindManager";
import { RoutineSystem } from "./simulation/RoutineSystem";
import { RoutineSystemTypes } from "./simulation/RoutineSystemTypes";
import { PartSubpartUtils } from "./simulation/PartSubpartUtils";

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

	const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
	const initialAutostart = urlParams?.get("autostart") === "1";
	const urlMissionParam = urlParams?.get("mission");
	const initialMissionId: MissionCatalogTypes.MissionId =
		urlMissionParam && urlMissionParam.length > 0 ? urlMissionParam : "mission0";
	const initialMission = MissionCatalog.getById(initialMissionId);
	if (initialMission.houseId && HouseLayout.getActiveHouseId() !== initialMission.houseId) {
		HouseLayout.setActiveHouse(initialMission.houseId);
	}

	const [missionId, setMissionId] = useState<MissionCatalogTypes.MissionId>(initialMissionId);
	const [catalogRevision, setCatalogRevision] = useState<number>(0);
	const [houseRevision, setHouseRevision] = useState<number>(0);
	const missionDef = useMemo(() => {
		void catalogRevision;
		return MissionCatalog.getById(missionId);
	}, [missionId, catalogRevision]);
	const missionTasks = missionDef.tasks;

	const [gameState, setGameState] = useState<"title" | "playing" | "paused" | "gameover">(
		initialAutostart ? "playing" : "title",
	);
	const [room, setRoom] = useState<ElectricalCatalogTypes.RoomId>("vestibule");
	const [cash, setCash] = useState<number>(initialMission.startingCash);
	const [tool, setTool] = useState<ElectricalCatalogTypes.ToolMode>("hand");
	const [inventory, setInventory] = useState<ElectricalCatalogTypes.InventoryItem[]>(() =>
		InventoryManager.createStarterInventory(initialMissionId),
	);
	const [selectedInventoryUid, setSelectedInventoryUid] = useState<string | null>(
		() => InventoryManager.createStarterInventory(initialMissionId)[0]?.uid ?? null,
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
	const [saveLoadOpen, setSaveLoadOpen] = useState<boolean>(false);
	const [devEditorOpen, setDevEditorOpen] = useState<boolean>(false);
	const [saveNotice, setSaveNotice] = useState<string | null>(null);
	const [saveSlotsRevision, setSaveSlotsRevision] = useState<number>(0);
	const [cheatConsoleOpen, setCheatConsoleOpen] = useState<boolean>(false);
	const [godMode, setGodMode] = useState<boolean>(false);
	const [cheatHistory, setCheatHistory] = useState<
		Array<{ id: string; command: string; message: string; ok: boolean }>
	>([]);
	const [wireColorConvention, setWireColorConvention] = useState<ElectricalCatalogTypes.WireColorConventionId>(
		() => WireColorConventions.loadSavedId(),
	);
	const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettingsTypes.GraphicsSettings>(
		() => GraphicsSettings.load(),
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
	const [activeContextMessage, setActiveContextMessage] = useState<RoutineSystemTypes.ActiveContextMessage | null>(null);
	const [activeHint, setActiveHint] = useState<RoutineSystemTypes.ActiveHintMessage | null>(null);
	const [routineSignals, setRoutineSignals] = useState<Record<string, RoutineSystemTypes.RoutineSignalValue>>({
		street_light_on: true,
		front_door_open: false,
		mains_on: true,
	});
	const [scopedRoutineSignals, setScopedRoutineSignals] = useState<
		Record<string, Record<string, RoutineSystemTypes.RoutineSignalValue>>
	>({});
	const routineSystemRef = useRef<RoutineSystem | null>(null);
	const hintTimerRef = useRef<number | null>(null);
	const prevCompletedTasksRef = useRef<number>(0);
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

	const saveSlots = useMemo(() => {
		void saveSlotsRevision;
		return SaveGameManager.listSlots();
	}, [saveSlotsRevision]);

	const mainsBreakerOn = useMemo(() => {
		const brk = fixtures.find((f) => f.kind === "breaker");
		return Boolean(brk?.leftRockerOn && !brk?.exploded);
	}, [fixtures]);

	const simResult = useMemo(
		() => CircuitSolver.solve(fixtures, cables, mainsBreakerOn, wireColorConvention),
		[fixtures, cables, mainsBreakerOn, wireColorConvention],
	);

	const taskStatuses = useMemo(
		() => CircuitSolver.evaluateMissionTasks(missionTasks, fixtures, cables, grandmaPassed),
		[missionTasks, fixtures, cables, grandmaPassed],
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
			saveLoadOpen ||
			cheatConsoleOpen ||
			devEditorOpen ||
			activeContextMessage !== null ||
			altPointerUnlocked
		) {
			document.exitPointerLock?.();
		}
	}, [
		gameState,
		shopOpen,
		wiringFixtureId,
		taggerTarget,
		settingsOpen,
		saveLoadOpen,
		cheatConsoleOpen,
		devEditorOpen,
		activeContextMessage,
		altPointerUnlocked,
	]);

	useEffect(() => {
		if (!routineSystemRef.current) {
			routineSystemRef.current = new RoutineSystem();
		}
		const rs = routineSystemRef.current;
		rs.setSignal("street_light_on", true);
		rs.setSignal("front_door_open", false);
		rs.setSignal("mains_on", true);

		rs.setHandlers({
			rotateObject: (targetId, rotDeg, mode, context) => {
				viewportRef.current?.rotateTargetObjectDegrees(targetId, rotDeg, mode, context);
			},
			moveObject: (targetId, pos, mode, context) => {
				viewportRef.current?.moveTargetObject(targetId, pos, mode, context);
			},
			setObjectVisible: (targetId, visible, context) => {
				viewportRef.current?.setTargetObjectVisible(targetId, visible, context);
			},
			querySolver: (query, targetId) => {
				const s = stateRef.current;
				const brk = s.fixtures.find((f) => f.kind === "breaker");
				const mainsLive = Boolean(brk?.leftRockerOn && !brk?.exploded);
				if (query === "mains_on") return mainsLive;
				if (query === "total_watts") return Number(s.simResult.totalLoadWatts.toFixed(1));
				if (query === "total_amps") {
					let totalA = 0;
					for (const ls of Object.values(s.simResult.lamps)) totalA += ls.currentA;
					for (const ap of Object.values(s.simResult.appliances)) totalA += ap.currentA;
					return Number(totalA.toFixed(2));
				}
				if (query === "short_circuit") return s.simResult.shortCircuitDetected;
				if (query === "hazard_count") return s.simResult.hazards.length;
				if (query === "room_name") return s.room;
				if (query === "player_cash") return Number(s.cash.toFixed(0));
				if (query === "tasks_completed") {
					return CircuitSolver.evaluateMissionTasks(
						s.missionTasks,
						s.fixtures,
						s.cables,
						s.grandmaPassed,
					).filter((t) => t.completed).length;
				}
				if (query === "time_of_day") return s.timeOfDay;
				if (targetId) {
					const fx = s.fixtures.find((f) => f.id === targetId);
					if (query === "fixture_voltage") {
						return (
							s.simResult.lamps[targetId]?.terminalVoltageDiffV ??
							s.simResult.appliances[targetId]?.terminalVoltageDiffV ??
							s.simResult.outlets[targetId]?.terminalVoltageDiffV ??
							(s.simResult.switches[targetId]?.livePresent ? 230 : 0)
						);
					}
					if (query === "fixture_current") {
						return (
							s.simResult.lamps[targetId]?.currentA ??
							s.simResult.appliances[targetId]?.currentA ??
							0
						);
					}
					if (query === "fixture_lit") return Boolean(s.simResult.lamps[targetId]?.lit);
					if (query === "fixture_switch_on") return Boolean(fx?.leftRockerOn);
					if (query === "fixture_cover_removed") return Boolean(fx?.coverRemoved);
				}
				return 0;
			},
			toggleFixtureSwitch: (fixtureId, rocker, state) => {
				setFixtures((prev) =>
					prev.map((f) => {
						if (f.id !== fixtureId) return f;
						const nextL = rocker === "right" ? f.leftRockerOn : (state ?? !f.leftRockerOn);
						const nextR = rocker === "left" ? f.rightRockerOn : (state ?? !f.rightRockerOn);
						return { ...f, leftRockerOn: nextL, rightRockerOn: nextR };
					}),
				);
				soundRef.current?.playSwitchClick(true);
			},
			setBreaker: (on) => {
				setFixtures((prev) =>
					prev.map((f) => (f.kind === "breaker" ? { ...f, leftRockerOn: on } : f)),
				);
				soundRef.current?.playSwitchClick(on);
			},
			setSubpartSignal: (targetId, signal, value, context) => {
				viewportRef.current?.setPropSubpartSignal(targetId, signal, value, context);
			},
			playSound: (soundId) => {
				const snd = soundRef.current;
				if (!snd) return;
				if (soundId === "door" || soundId === "door_open") snd.playDoorOpen();
				else if (soundId === "spark" || soundId === "thunder") snd.playExplosion();
				else if (soundId === "cash" || soundId === "cash_register" || soundId === "success_chime") {
					snd.playSuccessChime();
				} else if (soundId === "buzz" || soundId === "short_zap" || soundId === "grandma_gasp") {
					snd.playElectricShock();
				} else if (soundId === "breaker" || soundId === "switch_off") snd.playSwitchClick(false);
				else if (soundId === "screw_turn") snd.playScrewTurn();
				else if (soundId === "hammer_thud") snd.playHammerThud();
				else if (soundId === "wire_snap") snd.playWireSnap();
				else if (soundId === "multimeter_beep") snd.playMultimeterBeep();
				else if (soundId === "cable_tag") snd.playCableTag();
				else if (soundId === "footstep") snd.playFootstep();
				else snd.playSwitchClick(true);
			},
			spawnFx: (fxKind, targetId, pos) => {
				const targetFx = targetId ? stateRef.current.fixtures.find((f) => f.id === targetId) : null;
				const fxPos = pos
					? { x: pos[0], y: pos[1], z: pos[2] }
					: targetFx?.position ?? viewportRef.current?.getPlayerPose().position;
				if (fxPos) {
					if (fxKind === "sparks") viewportRef.current?.triggerShockFx(fxPos);
					else viewportRef.current?.triggerExplosionFx(fxPos);
				}
			},
			setTimeOfDay: (mode) => {
				setTimeOfDay((prev) => (mode === "toggle" ? (prev === "night" ? "day" : "night") : mode));
			},
			giveCash: (amount) => {
				setCash((prev) => Math.max(0, prev + amount));
			},
			giveItem: (kind, itemId, quantity) => {
				setInventory((prev) =>
					InventoryManager.addItem(
						prev,
						{
							kind,
							itemId,
							label: itemId,
							quantity,
							wear: 0,
						},
						() => nextUid(kind),
					),
				);
			},
			openUi: (screen) => {
				setShopOpen(screen === "shop");
				setSettingsOpen(screen === "settings");
				setDevEditorOpen(screen === "developer");
			},
			teleportPlayer: (pos) => {
				const pose = viewportRef.current?.getPlayerPose();
				viewportRef.current?.setPlayerPose({
					position: { x: pos[0], y: pos[1], z: pos[2] },
					yaw: pose?.yaw ?? 0,
					pitch: pose?.pitch ?? 0,
				});
			},
			onSignalChange: (sig, val, scopeId) => {
				if (scopeId) {
					setScopedRoutineSignals((prev) => ({
						...prev,
						[scopeId]: {
							...(prev[scopeId] ?? {}),
							[sig]: val,
						},
					}));
				} else {
					setRoutineSignals((prev) => ({ ...prev, [sig]: val }));
				}
			},
			onContextMessage: (msg) => {
				setActiveContextMessage(msg);
			},
			onHint: (hint) => {
				setActiveHint(hint);
				if (hintTimerRef.current !== null) {
					window.clearTimeout(hintTimerRef.current);
				}
				hintTimerRef.current = window.setTimeout(() => {
					setActiveHint((cur) => (cur?.id === hint.id ? null : cur));
				}, Math.max(250, hint.timeoutSec * 1000));
			},
		});

		let cancelled = false;
		void DeveloperContentStore.hydrateFromIndexedDb().then((res) => {
			if (cancelled || !res.hasContent) return;
			ElectricalCatalog.reloadRegistry();
			HouseLayout.setActiveHouse(HouseLayout.getActiveHouseId());
			GrandmaPathfinder.invalidateCache();
			routineSystemRef.current?.reloadRoutines();
			setCatalogRevision((c) => c + 1);
			setHouseRevision((h) => h + 1);
			viewportRef.current?.reloadHouseBundle();
		});

		return () => {
			cancelled = true;
			routineSystemRef.current?.disposePendingWaits();
			if (hintTimerRef.current !== null) {
				window.clearTimeout(hintTimerRef.current);
			}
		};
	}, [nextUid]);

	const showWarningToast = useCallback((text: string) => {
		transientWarningRef.current = { text, expiresAt: performance.now() + 2400 };
		setCrosshair((prev) => ({ ...prev, warning: text }));
	}, []);

	const stateRef = useRef({
		missionId,
		missionTasks,
		gameState,
		room,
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
		saveLoadOpen,
		cheatConsoleOpen,
		godMode,
		cutsceneActive,
		headlampOn,
		cash,
		elapsedSec,
		grandmaPassed,
		activeContextMessage,
	});
	stateRef.current = {
		missionId,
		missionTasks,
		gameState,
		room,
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
		saveLoadOpen,
		cheatConsoleOpen,
		godMode,
		cutsceneActive,
		headlampOn,
		cash,
		elapsedSec,
		grandmaPassed,
		activeContextMessage,
	};

	const startShift = useCallback(() => {
		document.body.dataset.state = "playing";
		if (document.activeElement instanceof HTMLElement) {
			document.activeElement.blur();
		}
		setGameState("playing");
		routineSystemRef.current?.executeRoutine("on_shift_start");
		window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
	}, []);

	const selectMission = useCallback((nextMissionId: MissionCatalogTypes.MissionId) => {
		const m = MissionCatalog.getById(nextMissionId);
		const targetHouseId = m.houseId ?? "house0";
		if (HouseLayout.getActiveHouseId() !== targetHouseId) {
			HouseLayout.setActiveHouse(targetHouseId);
			GrandmaPathfinder.invalidateCache();
			setHouseRevision((r) => r + 1);
			viewportRef.current?.reloadHouseBundle();
			viewportRef.current?.resetPlayerSpawn();
		}
		const starter = InventoryManager.createStarterInventory(nextMissionId);
		setMissionId(nextMissionId);
		setCash(m.startingCash);
		setInventory(starter);
		setSelectedInventoryUid(starter[0]?.uid ?? null);
		setFixtures(createInitialFixtures());
		setCables([]);
		setDraftCable(null);
		setGrandmaPassed(false);
		setGrandmaShocked(false);
		setOutcomeResult(null);
		setElapsedSec(0);
	}, []);

	const restartHouse = useCallback(() => {
		for (const id of fadeTimerRef.current) {
			window.clearTimeout(id);
		}
		fadeTimerRef.current = [];
		const activeMission = MissionCatalog.getById(stateRef.current.missionId);
		const targetHouseId = activeMission.houseId ?? "house0";
		if (HouseLayout.getActiveHouseId() !== targetHouseId) {
			HouseLayout.setActiveHouse(targetHouseId);
			GrandmaPathfinder.invalidateCache();
			setHouseRevision((r) => r + 1);
			viewportRef.current?.reloadHouseBundle();
		}
		const starter = InventoryManager.createStarterInventory(activeMission.missionId);
		setFadeToBlack(false);
		setFixtures(createInitialFixtures());
		setCables([]);
		setDraftCable(null);
		setInventory(starter);
		setSelectedInventoryUid(starter[0]?.uid ?? null);
		setCash(activeMission.startingCash);
		setTool("hand");
		setWiringFixtureId(null);
		setTaggerTarget(null);
		setShopOpen(false);
		setSettingsOpen(false);
		setSaveLoadOpen(false);
		setCheatConsoleOpen(false);
		setDevEditorOpen(false);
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

	const saveToSlot = useCallback(
		(slotId: SaveGameManagerTypes.SaveSlotId, silent = false) => {
			const s = stateRef.current;
			const cam = viewportRef.current?.getCameraState() ?? {
				position: HouseLayout.getHouseBundle().meta.playerSpawn,
				yaw: 0,
				pitch: -0.05,
			};
			const activeMission = MissionCatalog.getById(s.missionId);
			const saved = SaveGameManager.saveToSlot(slotId, {
				label: activeMission.title,
				missionId: s.missionId,
				cash: s.cash,
				elapsedSec: s.elapsedSec,
				tool: s.tool,
				timeOfDay: s.timeOfDay,
				headlampOn: s.headlampOn,
				godMode: s.godMode,
				inventory: s.inventory,
				selectedInventoryUid: s.selectedInventoryUid,
				fixtures: s.fixtures,
				cables: s.cables,
				playerPose: {
					position: cam.position,
					yaw: cam.yaw,
					pitch: cam.pitch,
					room: s.room,
				},
				grandmaPassed: s.grandmaPassed,
			});
			setSaveSlotsRevision((r) => r + 1);
			if (saved) {
				const slotTitle = SaveGameManager.SLOT_DEFS.find((d) => d.slotId === slotId)?.defaultName ?? slotId;
				setSaveNotice(`Saved shift to ${slotTitle}.`);
				if (!silent) {
					showWarningToast(`Saved to ${slotTitle}!`);
				}
			}
		},
		[showWarningToast],
	);

	const loadFromSlot = useCallback(
		(slotId: SaveGameManagerTypes.SaveSlotId) => {
			const save = SaveGameManager.loadFromSlot(slotId);
			if (!save) {
				showWarningToast("Selected save slot is empty.");
				return;
			}
			for (const id of fadeTimerRef.current) {
				window.clearTimeout(id);
			}
			fadeTimerRef.current = [];
			const loadedMission = MissionCatalog.getById(save.missionId);
			const targetHouseId = loadedMission.houseId ?? "house0";
			if (HouseLayout.getActiveHouseId() !== targetHouseId) {
				HouseLayout.setActiveHouse(targetHouseId);
				GrandmaPathfinder.invalidateCache();
				setHouseRevision((r) => r + 1);
				viewportRef.current?.reloadHouseBundle();
			}
			setFadeToBlack(false);
			setMissionId(save.missionId);
			setCash(save.cash);
			setElapsedSec(save.elapsedSec);
			setTool(save.tool);
			setTimeOfDay(save.timeOfDay);
			setHeadlampOn(save.headlampOn);
			setGodMode(save.godMode);
			setInventory(save.inventory);
			setSelectedInventoryUid(save.selectedInventoryUid);
			setFixtures(save.fixtures);
			setCables(save.cables);
			setDraftCable(null);
			setGrandmaPassed(save.grandmaPassed);
			setGrandmaShocked(false);
			setCutsceneActive(false);
			setOutcomeResult(null);
			setShopOpen(false);
			setWiringFixtureId(null);
			setTaggerTarget(null);
			setSettingsOpen(false);
			setCheatConsoleOpen(false);
			setDevEditorOpen(false);
			setSaveLoadOpen(false);
			setSaveNotice(null);
			viewportRef.current?.setCameraState(
				save.playerPose.position,
				save.playerPose.yaw,
				save.playerPose.pitch,
			);
			setRoom(save.playerPose.room);
			document.body.dataset.state = "playing";
			setGameState("playing");
			soundRef.current?.playSuccessChime();
			showWarningToast(`Loaded ${slotId}.`);
			window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
		},
		[showWarningToast],
	);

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
					s.missionTasks,
					s.fixtures,
					s.cables,
					false,
				);
				setOutcomeResult({
					victory: false,
					reason: forcedFailure.reason,
					completedCount: statuses.filter((t) => t.completed).length,
					totalCount: s.missionTasks.length,
					elapsedSec: s.elapsedSec,
					cashRemaining: s.cash,
				});
				setGameState("gameover");
				return;
			}

			// Evaluate all non-Grandma tasks thoroughly
			const preStatuses = CircuitSolver.evaluateMissionTasks(
				s.missionTasks,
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
					totalCount: s.missionTasks.length,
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
					totalCount: s.missionTasks.length,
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
				reason:
					s.missionId === "mission1"
						? "Outlets grounded, bedroom convector warm, and basement boiler steaming safely at 3:00 AM!"
						: "Every switch, brass dome, and stairwell circuit lit up safely at 3:00 AM. Grandma made it to bed without a single spark!",
				completedCount: s.missionTasks.length,
				totalCount: s.missionTasks.length,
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
		saveToSlot("autosave", true);
		setShopOpen(false);
		setWiringFixtureId(null);
		setTaggerTarget(null);
		setSettingsOpen(false);
		setSaveLoadOpen(false);
		setCheatConsoleOpen(false);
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
	}, [saveToSlot]);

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
			graphicsSettings: GraphicsSettings.load(),
			houseRevision: 0,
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

			onInteractRoutineTarget: (routineId, context) => {
				routineSystemRef.current?.executeRoutine(routineId, undefined, 0, context);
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
					const outState = s.simResult.outlets[rf.id];
					const appState = s.simResult.appliances[rf.id];
					const haz =
						lampState?.shockHazard
							? lampState.chassisVoltageV
							: outState?.shockHazard
								? outState.chassisVoltageV
								: appState?.shockHazard
									? appState.chassisVoltageV
									: null;
					if (haz !== null) {
						viewportRef.current?.triggerShockFx(rf.position);
						finalizeGrandmaInspection({
							reason: `Grandma brushed the ungrounded ${wp.room} fixture (${haz.toFixed(0)}V)!`,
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
				if (s.activeContextMessage) return;
				setElapsedSec((prev) => prev + dt);

				// Check for critical short circuit or wire overload in real time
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
						routineSystemRef.current?.executeRoutine("on_short_circuit");
					}
				}

				const meltHazards = s.simResult.hazards.filter((h) => h.kind === "wire_melt" && h.cableId);
				if (meltHazards.length > 0) {
					const meltedIds = new Set(meltHazards.map((h) => h.cableId!));
					const activeMelts = s.cables.filter((c) => meltedIds.has(c.id) && !c.melted);
					if (activeMelts.length > 0) {
						soundRef.current?.playExplosion();
						const pt = activeMelts[0].points[0];
						if (pt) {
							viewportRef.current?.triggerExplosionFx(pt);
						}
						showWarningToast(meltHazards[0].message);
						setCables((prev) =>
							prev.map((c) => (meltedIds.has(c.id) ? { ...c, melted: true } : c)),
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
					const canMount =
						sel &&
						(sel.kind === "switch" ||
							sel.kind === "lamp_base" ||
							sel.kind === "outlet" ||
							sel.kind === "appliance");
					if (!canMount) {
						showWarningToast("Select a Switch, Lamp, Outlet, or Appliance from inventory first!");
						return;
					}
					if (hitRoom === "exterior") {
						showWarningToast("Mount fixtures inside the house!");
						return;
					}
					const { items: nextInv, consumed } = InventoryManager.consumeOne(s.inventory, sel.uid);
					if (!consumed) return;
					const placedKind: ElectricalCatalogTypes.PlacedFixture["kind"] =
						consumed.kind === "switch"
							? "switch"
							: consumed.kind === "outlet"
								? "outlet"
								: consumed.kind === "appliance"
									? "appliance"
									: "lamp";
					const newFixture: ElectricalCatalogTypes.PlacedFixture = {
						id: nextUid("fix"),
						kind: placedKind,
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
									: fx.kind === "outlet"
										? ElectricalCatalog.OUTLETS[fx.subType as ElectricalCatalogTypes.OutletTypeId]?.lidName ?? "Outlet Faceplate"
										: fx.kind === "appliance"
											? ElectricalCatalog.APPLIANCES[fx.subType as ElectricalCatalogTypes.ApplianceTypeId]?.lidName ?? "Appliance Cover"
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
					const itemKind: ElectricalCatalogTypes.InventoryItem["kind"] =
						fx.kind === "switch"
							? "switch"
							: fx.kind === "outlet"
								? "outlet"
								: fx.kind === "appliance"
									? "appliance"
									: "lamp_base";
					const label =
						fx.kind === "switch"
							? ElectricalCatalog.SWITCHES[fx.subType as ElectricalCatalogTypes.SwitchTypeId]?.name ?? fx.subType
							: fx.kind === "outlet"
								? ElectricalCatalog.OUTLETS[fx.subType as ElectricalCatalogTypes.OutletTypeId]?.name ?? fx.subType
								: fx.kind === "appliance"
									? ElectricalCatalog.APPLIANCES[fx.subType as ElectricalCatalogTypes.ApplianceTypeId]?.name ?? fx.subType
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
					if (button === "left") {
						const partMeta = ElectricalCatalog.getMetaForFixture(fx);
						const partGeo = ElectricalCatalog.getGeometryForFixture(fx);
						const interactInfo = PartSubpartUtils.extractPartInteractableInfo(partMeta, partGeo);
						if (interactInfo?.enabled && interactInfo.routineId) {
							routineSystemRef.current?.executeRoutine(interactInfo.routineId, undefined, 0, {
								scopeId: `fixture:${fx.id}`,
								partInstanceId: fx.id,
								fixtureId: fx.id,
								partAssetId: fx.subType,
								room: fx.room,
							});
						}
					}
					if (fx.kind === "breaker") {
						const nextOn = !fx.leftRockerOn;
						setFixtures((prev) =>
							prev.map((f) => (f.id === fx.id ? { ...f, leftRockerOn: nextOn } : f)),
						);
						soundRef.current?.playSwitchClick(nextOn);
						routineSystemRef.current?.setSignal("mains_on", nextOn);
						routineSystemRef.current?.executeRoutine("on_breaker_toggle");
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
					if (fx.kind === "appliance") {
						const nextOn = !fx.leftRockerOn;
						setFixtures((prev) =>
							prev.map((f) => (f.id === fx.id ? { ...f, leftRockerOn: nextOn } : f)),
						);
						soundRef.current?.playSwitchClick(nextOn);
						return;
					}
					if (fx.kind === "outlet") {
						showWarningToast("Use Screwdriver [2] RMB to remove faceplate & wire L/N/PE.");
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

	// Track newly verified mission tasks via RoutineSystem
	useEffect(() => {
		const completedCount = taskStatuses.filter((t) => t.completed).length;
		if (gameState === "playing" && completedCount > prevCompletedTasksRef.current) {
			routineSystemRef.current?.executeRoutine("on_task_completed");
		}
		prevCompletedTasksRef.current = completedCount;
	}, [taskStatuses, gameState]);

	// Push React state changes into the isolated Three.js viewport without recreating the canvas
	useEffect(() => {
		const selItem = inventory.find((i) => i.uid === selectedInventoryUid) ?? null;
		viewportRef.current?.syncExternalState({
			gameState,
			overlayOpen:
				shopOpen ||
				wiringFixtureId !== null ||
				taggerTarget !== null ||
				settingsOpen ||
				saveLoadOpen ||
				cheatConsoleOpen ||
				devEditorOpen ||
				activeContextMessage !== null,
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
			graphicsSettings,
			houseRevision,
			routineSignals,
			scopedRoutineSignals,
		});
	}, [
		gameState,
		shopOpen,
		wiringFixtureId,
		taggerTarget,
		settingsOpen,
		saveLoadOpen,
		cheatConsoleOpen,
		devEditorOpen,
		activeContextMessage,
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
		graphicsSettings,
		houseRevision,
		routineSignals,
		scopedRoutineSignals,
	]);

	// Sync single active KeybindManager group + cutscene priority layer automatically
	useEffect(() => {
		KeybindManager.setRuntimeLayerEnabled("cutscene_override", cutsceneActive);
		if (devEditorOpen) {
			// DeveloperEditorModal / active sub-editor owns the active group ("house_editor" | "part_editor" | "mission_editor")
			return;
		}
		if (wiringFixtureId) {
			KeybindManager.setActiveGroup("cad_wiring");
		} else if (
			shopOpen ||
			settingsOpen ||
			saveLoadOpen ||
			taggerTarget ||
			cheatConsoleOpen ||
			activeContextMessage
		) {
			KeybindManager.setActiveGroup("modal_ui");
		} else {
			KeybindManager.setActiveGroup("gameplay");
		}
	}, [
		devEditorOpen,
		wiringFixtureId,
		shopOpen,
		settingsOpen,
		saveLoadOpen,
		taggerTarget,
		cheatConsoleOpen,
		activeContextMessage,
		cutsceneActive,
	]);

	// Global keyboard shortcuts powered by layered KeybindManager
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.defaultPrevented) return;

			// Allow closing Dev Studio with Escape when child editors didn't already consume it to unlock axis
			if (devEditorOpen && e.code === "Escape") {
				e.preventDefault();
				setDevEditorOpen(false);
				return;
			}

			const match = KeybindManager.resolveEvent(e);
			const act = match?.binding.action;

			if (act === "toggle_dev_editor") {
				e.preventDefault();
				setShopOpen(false);
				setSettingsOpen(false);
				setSaveLoadOpen(false);
				setCheatConsoleOpen(false);
				setWiringFixtureId(null);
				setTaggerTarget(null);
				setDevEditorOpen((prev) => !prev);
				return;
			}

			if (devEditorOpen) {
				return;
			}

			if (act === "quick_save" && (gameState === "playing" || gameState === "paused")) {
				e.preventDefault();
				saveToSlot("slot1");
				return;
			}
			if (act === "quick_load" && gameState !== "gameover") {
				e.preventDefault();
				loadFromSlot("slot1");
				return;
			}

			if (gameState === "title") {
				if (saveLoadOpen || settingsOpen) {
					if (act === "modal_close" || e.code === "Escape") {
						e.preventDefault();
						setSaveLoadOpen(false);
						setSettingsOpen(false);
					}
					return;
				}
				if (e.code === "Enter" || e.code === "Space") {
					e.preventDefault();
					startShift();
				} else if (act === "toggle_settings") {
					e.preventDefault();
					setSettingsOpen((prev) => !prev);
				}
				return;
			}
			if (gameState === "gameover") {
				return;
			}

			if (act === "modal_close" || e.code === "Escape") {
				e.preventDefault();
				if (activeContextMessage) {
					setActiveContextMessage(null);
					if (gameState === "playing") {
						window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
					}
				} else if (cheatConsoleOpen) {
					setCheatConsoleOpen(false);
					window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
				} else if (saveLoadOpen) {
					setSaveLoadOpen(false);
					window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
				} else if (settingsOpen) {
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

			if (act === "toggle_cheat_console") {
				e.preventDefault();
				setShopOpen(false);
				setSettingsOpen(false);
				setSaveLoadOpen(false);
				setWiringFixtureId(null);
				setTaggerTarget(null);
				setCheatConsoleOpen((prev) => !prev);
				return;
			}

			if (taggerTarget || cheatConsoleOpen || saveLoadOpen) {
				return;
			}

			if (act === "toggle_settings" && !wiringFixtureId) {
				e.preventDefault();
				setShopOpen(false);
				setSettingsOpen((prev) => !prev);
				return;
			}

			if (act === "toggle_pause" && !shopOpen && !wiringFixtureId && !settingsOpen) {
				e.preventDefault();
				setGameState((prev) => (prev === "playing" ? "paused" : "playing"));
				return;
			}

			if (act === "toggle_mute") {
				e.preventDefault();
				setMuted((prev) => {
					const next = !prev;
					soundRef.current?.setMuted(next);
					return next;
				});
				return;
			}

			if (gameState !== "playing") return;

			if (cutsceneActive) {
				if (act === "skip_cutscene") {
					e.preventDefault();
					finalizeGrandmaInspection();
				}
				return;
			}

			if (act === "open_shop") {
				e.preventDefault();
				setWiringFixtureId(null);
				setSettingsOpen(false);
				setShopOpen((prev) => !prev);
				return;
			}

			if (act === "toggle_tasks") {
				e.preventDefault();
				setShowMissionLog((prev) => !prev);
				return;
			}

			if (shopOpen || wiringFixtureId || settingsOpen) return;

			if (act === "tool_hand") setTool("hand");
			else if (act === "tool_screwdriver") setTool("screwdriver");
			else if (act === "tool_hammer") setTool("hammer");
			else if (act === "tool_wire") setTool("wire");
			else if (act === "tool_multimeter") setTool("multimeter");
			else if (act === "tool_tagger") setTool("tagger");
		};

		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [
		gameState,
		shopOpen,
		wiringFixtureId,
		taggerTarget,
		settingsOpen,
		saveLoadOpen,
		cheatConsoleOpen,
		devEditorOpen,
		cutsceneActive,
		startShift,
		saveToSlot,
		loadFromSlot,
		finalizeGrandmaInspection,
	]);

	const handleLiveWireShock = useCallback(
		(voltageV: number, detail: string) => {
			const s = stateRef.current;
			if (s.godMode) {
				showWarningToast(`GODMODE PPE absorbed ${voltageV.toFixed(0)}V AC shock!`);
				return;
			}
			const fx = s.fixtures.find((f) => f.id === s.wiringFixtureId);
			setWiringFixtureId(null);
			soundRef.current?.playElectricShock();
			if (fx) {
				viewportRef.current?.triggerShockFx(fx.position);
			}
			const statuses = CircuitSolver.evaluateMissionTasks(
				s.missionTasks,
				s.fixtures,
				s.cables,
				false,
			);
			setOutcomeResult({
				victory: false,
				reason: detail,
				completedCount: statuses.filter((t) => t.completed).length,
				totalCount: s.missionTasks.length,
				elapsedSec: s.elapsedSec,
				cashRemaining: s.cash,
			});
			setGameState("gameover");
		},
		[showWarningToast],
	);

	const handleExecuteCheat = useCallback(
		(rawCommand: string) => {
			const s = stateRef.current;
			const res = CheatCodeEngine.execute(
				rawCommand,
				{
					cash: s.cash,
					godMode: s.godMode,
					timeOfDay: s.timeOfDay,
					inventory: s.inventory,
					fixtures: s.fixtures,
					cables: s.cables,
				},
				nextUid,
			);

			setCheatHistory((prev) => [
				{
					id: nextUid("cmd"),
					command: rawCommand.trim(),
					message: res.message,
					ok: res.ok,
				},
				...prev.slice(0, 14),
			]);

			if (!res.ok) return;
			if (res.cashDelta) {
				setCash((c) => c + res.cashDelta!);
			}
			if (res.nextGodMode !== undefined) {
				setGodMode(res.nextGodMode);
			}
			if (res.nextTimeOfDay) {
				setTimeOfDay(res.nextTimeOfDay);
			}
			if (res.nextInventory) {
				setInventory(res.nextInventory);
				if (!res.nextInventory.some((i) => i.uid === s.selectedInventoryUid)) {
					setSelectedInventoryUid(res.nextInventory[0]?.uid ?? null);
				}
			}
			if (res.nextFixtures) {
				setFixtures(res.nextFixtures);
			}
			if (res.nextCables) {
				setCables(res.nextCables);
			}
			if (res.teleport) {
				viewportRef.current?.setCameraState(
					res.teleport.position,
					res.teleport.yaw,
					res.teleport.pitch,
				);
				setRoom(res.teleport.room);
			}
			if (res.triggerInstantVictory) {
				setCheatConsoleOpen(false);
				setGrandmaPassed(true);
				soundRef.current?.playSuccessChime();
				setOutcomeResult({
					victory: true,
					reason: "Grandma inspection passed via apprentice override.",
					completedCount: s.missionTasks.length,
					totalCount: s.missionTasks.length,
					elapsedSec: s.elapsedSec,
					cashRemaining: s.cash,
				});
				setGameState("gameover");
			} else {
				soundRef.current?.playCableTag();
			}
		},
		[nextUid],
	);

	const handleConnectNodes = useCallback(
		(nodeA: string, nodeB: string) => {
			if (!wiringFixtureId) return;
			const s = stateRef.current;
			const vA = CircuitSolver.getNodeVoltage(s.simResult, wiringFixtureId, nodeA);
			const vB = CircuitSolver.getNodeVoltage(s.simResult, wiringFixtureId, nodeB);
			if (Math.max(vA, vB) > 45 && !s.godMode) {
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
			if (Math.max(vA, vB) > 45 && !s.godMode) {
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
					key={catalogRevision}
					selectedMissionId={missionId}
					hasAnySave={saveSlots.some((s) => s.save !== null)}
					onSelectMission={selectMission}
					onStart={startShift}
					onOpenSaveLoad={() => {
						setSaveNotice(null);
						setSaveLoadOpen(true);
					}}
					onOpenSettings={() => setSettingsOpen(true)}
					onOpenDevEditor={() => {
						setSettingsOpen(false);
						setSaveLoadOpen(false);
						setDevEditorOpen(true);
					}}
				/>
			)}

			{gameState !== "title" && (
				<GameHud
					gameState={gameState}
					missionTitle={missionDef.title}
					room={room}
					cash={cash}
					tool={tool}
					timeOfDay={timeOfDay}
					inventory={inventory}
					selectedInventoryUid={selectedInventoryUid}
					tasks={missionTasks}
					taskStatuses={taskStatuses}
					simResult={simResult}
					crosshair={crosshair}
					headlampOn={headlampOn}
					muted={muted}
					godMode={godMode}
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
						setSaveLoadOpen(false);
						setCheatConsoleOpen(false);
						setShopOpen(true);
					}}
					onOpenSaveLoad={() => {
						setWiringFixtureId(null);
						setTaggerTarget(null);
						setSettingsOpen(false);
						setShopOpen(false);
						setCheatConsoleOpen(false);
						setSaveNotice(null);
						setSaveLoadOpen(true);
					}}
					onOpenCheats={() => {
						setWiringFixtureId(null);
						setTaggerTarget(null);
						setSettingsOpen(false);
						setShopOpen(false);
						setSaveLoadOpen(false);
						setCheatConsoleOpen(true);
					}}
					onOpenSettings={() => {
						setWiringFixtureId(null);
						setTaggerTarget(null);
						setShopOpen(false);
						setSaveLoadOpen(false);
						setCheatConsoleOpen(false);
						setSettingsOpen(true);
					}}
					onOpenDevEditor={() => {
						setWiringFixtureId(null);
						setTaggerTarget(null);
						setShopOpen(false);
						setSaveLoadOpen(false);
						setCheatConsoleOpen(false);
						setSettingsOpen(false);
						setDevEditorOpen(true);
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
					activeContextMessage={activeContextMessage}
					activeHint={activeHint}
					onDismissContextMessage={() => {
						setActiveContextMessage(null);
						if (gameState === "playing") {
							window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
						}
					}}
				/>
			)}

			{shopOpen && gameState === "playing" && (
				<SupplyShopModal
					key={catalogRevision}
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
					onBuyOutlet={(id) => {
						const item = ElectricalCatalog.OUTLETS[id];
						if (cash < item.price) return;
						setCash((c) => c - item.price);
						setInventory((prev) => {
							const updated = InventoryManager.addItem(
								prev,
								{ kind: "outlet", itemId: id, label: item.name, quantity: 1, wear: 0 },
								() => nextUid("out"),
							);
							const match = updated.find((u) => u.kind === "outlet" && u.itemId === id);
							if (match) setSelectedInventoryUid(match.uid);
							return updated;
						});
					}}
					onBuyAppliance={(id) => {
						const item = ElectricalCatalog.APPLIANCES[id];
						if (cash < item.price) return;
						setCash((c) => c - item.price);
						setInventory((prev) => {
							const updated = InventoryManager.addItem(
								prev,
								{ kind: "appliance", itemId: id, label: item.name, quantity: 1, wear: 0 },
								() => nextUid("app"),
							);
							const match = updated.find((u) => u.kind === "appliance" && u.itemId === id);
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

			{saveLoadOpen && (
				<SaveLoadModal
					canSave={gameState === "playing" || gameState === "paused"}
					slots={saveSlots}
					statusNotice={saveNotice}
					onSaveSlot={(slotId) => saveToSlot(slotId)}
					onLoadSlot={(slotId) => loadFromSlot(slotId)}
					onDeleteSlot={(slotId) => {
						SaveGameManager.deleteSlot(slotId);
						setSaveSlotsRevision((r) => r + 1);
						setSaveNotice(`Deleted ${slotId}.`);
					}}
					onClose={() => {
						setSaveLoadOpen(false);
						window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
					}}
				/>
			)}

			{cheatConsoleOpen && gameState !== "title" && gameState !== "gameover" && (
				<CheatConsoleModal
					godMode={godMode}
					history={cheatHistory}
					onExecuteCheat={handleExecuteCheat}
					onClose={() => {
						setCheatConsoleOpen(false);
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
					graphicsSettings={graphicsSettings}
					onChangeGraphicsSettings={(next) => {
						setGraphicsSettings(next);
						GraphicsSettings.save(next);
					}}
					onClose={() => {
						setSettingsOpen(false);
						window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
					}}
				/>
			)}

			{devEditorOpen && (
				<DeveloperEditorModal
					activeHouseId={HouseLayout.getActiveHouseId()}
					onHouseSaved={(bundle) => {
						HouseLayout.setActiveHouse(bundle.meta.id, bundle);
						GrandmaPathfinder.invalidateCache();
						setHouseRevision((r) => r + 1);
						viewportRef.current?.reloadHouseBundle();
					}}
					onPartSaved={() => {
						ElectricalCatalog.reloadRegistry();
						setCatalogRevision((r) => r + 1);
						setHouseRevision((r) => r + 1);
						viewportRef.current?.reloadHouseBundle();
					}}
					onMissionSaved={() => {
						setCatalogRevision((r) => r + 1);
					}}
					onRoutineSaved={() => {
						routineSystemRef.current?.reloadRoutines();
					}}
					onBundleImported={() => {
						ElectricalCatalog.reloadRegistry();
						routineSystemRef.current?.reloadRoutines();
						HouseLayout.setActiveHouse(HouseLayout.getActiveHouseId());
						GrandmaPathfinder.invalidateCache();
						setCatalogRevision((r) => r + 1);
						setHouseRevision((r) => r + 1);
						viewportRef.current?.reloadHouseBundle();
					}}
					onPlaytestMission={(targetMissionId) => {
						setDevEditorOpen(false);
						setCatalogRevision((r) => r + 1);
						const m = MissionCatalog.getById(targetMissionId);
						const targetHouseId = m.houseId ?? "house0";
						HouseLayout.setActiveHouse(targetHouseId);
						GrandmaPathfinder.invalidateCache();
						setHouseRevision((r) => r + 1);
						viewportRef.current?.reloadHouseBundle();
						viewportRef.current?.resetPlayerSpawn();
						const starter = InventoryManager.createStarterInventory(targetMissionId);
						setMissionId(targetMissionId);
						setCash(m.startingCash);
						setInventory(starter);
						setSelectedInventoryUid(starter[0]?.uid ?? null);
						setFixtures(createInitialFixtures());
						setCables([]);
						setDraftCable(null);
						setGrandmaPassed(false);
						setGrandmaShocked(false);
						setOutcomeResult(null);
						setElapsedSec(0);
						document.body.dataset.state = "playing";
						setGameState("playing");
						window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 40);
					}}
					onClearCustomContent={() => {
						DeveloperContentStore.clearAllCustomContent();
						ElectricalCatalog.reloadRegistry();
						routineSystemRef.current?.reloadRoutines();
						HouseLayout.setActiveHouse("house0");
						GrandmaPathfinder.invalidateCache();
						setCatalogRevision((r) => r + 1);
						setHouseRevision((r) => r + 1);
						viewportRef.current?.reloadHouseBundle();
						viewportRef.current?.resetPlayerSpawn();
					}}
					onClose={() => {
						setDevEditorOpen(false);
						if (gameState === "playing") {
							window.setTimeout(() => viewportRef.current?.requestPointerLockSafe(), 30);
						}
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

