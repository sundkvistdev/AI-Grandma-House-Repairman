import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ElectricalCatalog } from "../simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { CircuitSolverTypes } from "../simulation/CircuitSolverTypes";
import { HouseLayout, HouseLayoutTypes } from "../simulation/HouseLayout";
import { GrandmaPathfinder } from "../simulation/GrandmaPathfinder";
import { GraphicsSettings } from "../simulation/GraphicsSettings";
import { GraphicsSettingsTypes } from "../simulation/GraphicsSettingsTypes";
import { HouseMaterials, HouseMaterialPalette } from "./HouseMaterials";
import { HouseBuilder } from "./HouseBuilder";
import { FixtureMeshes, FixtureVisualHandle, PropVisualHandle } from "./FixtureMeshes";
import { GrandmaActor, GrandmaActorHandle } from "./GrandmaActor";
import { SparkPool } from "./SparkPool";
import { KeybindManager } from "../input/KeybindManager";
import { RotationDegreesUtils } from "../simulation/RotationDegreesUtils";
import { RoutineSystemTypes } from "../simulation/RoutineSystemTypes";

export interface CrosshairTargetInfo {
	label: string;
	subLabel: string;
	warning: string | null;
	fixtureId: string | null;
	cableId: string | null;
	grandmaHovered: boolean;
	meterReadout: string | null;
	interactLabel?: string;
	hoveredInteractTargetId?: string;
	hoveredRoutineId?: string;
}

export interface HouseViewportCallbacks {
	onCrosshairTargetChange: (info: CrosshairTargetInfo) => void;
	onInteractFixture: (fixtureId: string, button: "left" | "right") => void;
	onInteractCable: (cableId: string, button: "left" | "right") => void;
	onInteractWall: (
		point: ElectricalCatalogTypes.Vec3,
		normal: ElectricalCatalogTypes.Vec3,
		room: ElectricalCatalogTypes.RoomId,
		slotId: string | undefined,
		button: "left" | "right",
	) => void;
	onInteractRoutineTarget?: (
		routineId: string,
		context?: RoutineSystemTypes.RoutineExecutionContext,
	) => void;
	onInteractGrandma: () => void;
	onToggleHeadlamp: () => void;
	onToggleTimeOfDay: () => void;
	onCycleTool: (delta: -1 | 1) => void;
	onCycleInventory: (delta: -1 | 1) => void;
	onAltPointerUnlockChange: (unlocked: boolean) => void;
	onRoomChange: (room: ElectricalCatalogTypes.RoomId) => void;
	onGrandmaStepUpdate: (waypointIndex: number, dialogue: string) => void;
	onGrandmaFootstep: () => void;
	onGrandmaDoorOpen: () => void;
	onGrandmaTourFinished: () => void;
	onFrameSimTick: (dt: number) => void;
}

export interface ViewportExternalState {
	gameState: "title" | "playing" | "paused" | "gameover";
	overlayOpen: boolean;
	tool: ElectricalCatalogTypes.ToolMode;
	timeOfDay: ElectricalCatalogTypes.TimeOfDayMode;
	selectedInventoryItem: ElectricalCatalogTypes.InventoryItem | null;
	fixtures: ElectricalCatalogTypes.PlacedFixture[];
	cables: ElectricalCatalogTypes.PlacedCable[];
	simResult: CircuitSolverTypes.CircuitSimulationResult;
	draftCablePoints: ElectricalCatalogTypes.Vec3[];
	headlampOn: boolean;
	cutsceneActive: boolean;
	grandmaShocked: boolean;
	graphicsSettings: GraphicsSettingsTypes.GraphicsSettings;
	houseRevision?: number;
	routineSignals?: Record<string, number | boolean | string>;
	scopedRoutineSignals?: Record<string, Record<string, number | boolean | string>>;
}

interface GrandmaSegment {
	pos: ElectricalCatalogTypes.Vec3;
	waypointIndex: number | null;
	waypoint?: HouseLayoutTypes.GrandmaWaypoint;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, "YXZ");
const _box3 = new THREE.Box3();
const _boxCenter = new THREE.Vector3();
const _boxSize = new THREE.Vector3();

function findInteractableMetaObject(obj: THREE.Object3D | null): THREE.Object3D | null {
	let cur: THREE.Object3D | null = obj;
	while (cur) {
		if (cur.userData?.interactable) {
			return cur;
		}
		cur = cur.parent;
	}
	return null;
}

function extractRoutineExecutionContext(
	hitObj: THREE.Object3D | null,
	metaObj: THREE.Object3D | null,
): RoutineSystemTypes.RoutineExecutionContext {
	let propId: string | undefined;
	let fixtureId: string | undefined;
	let partAssetId: string | undefined;
	let subpartPath: string | undefined;
	let subpartId: string | undefined;

	let cur: THREE.Object3D | null = hitObj ?? metaObj;
	while (cur) {
		const ud = cur.userData ?? {};
		if (!subpartPath && typeof ud.partSubPath === "string") {
			subpartPath = ud.partSubPath;
		}
		if (!subpartId && typeof ud.partSubPath === "string" && typeof ud.routineTargetId === "string") {
			subpartId = ud.routineTargetId;
		}
		if (!propId && typeof ud.propId === "string") {
			propId = ud.propId;
		}
		if (!fixtureId && typeof ud.fixtureId === "string") {
			fixtureId = ud.fixtureId;
		}
		if (!partAssetId && typeof ud.partAssetId === "string") {
			partAssetId = ud.partAssetId;
		}
		cur = cur.parent;
	}

	const fallbackTargetId =
		typeof metaObj?.userData?.routineTargetId === "string"
			? metaObj.userData.routineTargetId
			: undefined;
	const partInstanceId = propId ?? fixtureId ?? fallbackTargetId;
	const scopeId = propId
		? `part:${propId}`
		: fixtureId
			? `fixture:${fixtureId}`
			: partInstanceId
				? `part:${partInstanceId}`
				: undefined;

	const worldPos = new THREE.Vector3();
	(metaObj ?? hitObj)?.getWorldPosition(worldPos);
	const room = HouseLayout.getRoomAt({ x: worldPos.x, y: worldPos.y, z: worldPos.z });

	return {
		scopeId,
		partInstanceId,
		partAssetId,
		fixtureId,
		subpartId,
		subpartPath,
		room,
	};
}

function buildArchitecturalCurvePath(points: THREE.Vector3[]): THREE.CurvePath<THREE.Vector3> {
	const path = new THREE.CurvePath<THREE.Vector3>();
	for (let i = 1; i < points.length; i++) {
		if (points[i - 1].distanceToSquared(points[i]) > 1e-6) {
			path.add(new THREE.LineCurve3(points[i - 1], points[i]));
		}
	}
	return path;
}

export class HouseViewport {
	private readonly container: HTMLElement;
	private readonly renderer: THREE.WebGLRenderer;
	private readonly scene: THREE.Scene;
	private readonly sceneFog: THREE.FogExp2;
	private readonly camera: THREE.PerspectiveCamera;
	private readonly palette: HouseMaterialPalette;
	private readonly isSoftwareGl: boolean;
	private readonly raycaster = new THREE.Raycaster();
	private readonly centerNdc = new THREE.Vector2(0, 0);

	private readonly hemiLight: THREE.HemisphereLight;
	private readonly skyKeyLight: THREE.DirectionalLight;
	private readonly headlamp: THREE.SpotLight;

	private composer: EffectComposer | null = null;
	private bloomPass: UnrealBloomPass | null = null;
	private graphicsSettings: GraphicsSettingsTypes.GraphicsSettings;

	private houseRoot: THREE.Group;
	private surfaceMeshes: THREE.Mesh[];
	private interactableHouseMeshes: THREE.Object3D[];
	private propHandles: PropVisualHandle[] = [];
	private slotRings: Map<string, THREE.Mesh>;
	private frontDoorPivot: THREE.Group;
	private frontDoorAngle = 0;
	private frontDoorOpen = false;
	private routineSignals: Record<string, number | boolean | string> = {
		street_light_on: true,
		mains_on: true,
		front_door_open: false,
	};
	private scopedRoutineSignals: Record<string, Record<string, number | boolean | string>> = {};
	private readonly houseHoverOutline: THREE.LineSegments;

	private readonly fixtureGroup = new THREE.Group();
	private readonly cableGroup = new THREE.Group();
	private readonly cableHitGroup = new THREE.Group();
	private readonly cableVisuals = new Map<string, { mat: THREE.MeshStandardMaterial; baseColor: number }>();
	private readonly cableHitboxes: THREE.Mesh[] = [];
	private readonly fixtureHandles = new Map<string, FixtureVisualHandle>();
	private readonly grandmaHandle: GrandmaActorHandle;
	private readonly sparkPool: SparkPool;

	private readonly hologramMesh: THREE.Group;
	private readonly hologramWireGroup: THREE.Group;
	private readonly hologramWireMat: THREE.MeshBasicMaterial;
	private readonly hologramGuideLine: THREE.Line;
	private readonly hologramGuideGeo: THREE.BufferGeometry;
	private readonly hologramTipRing: THREE.Mesh;
	private hologramTubeMesh: THREE.Mesh | null = null;
	private readonly hologramNodeSpheres: THREE.Mesh[] = [];
	private lastDraftPreviewSig = "";

	private frameId = 0;
	private lastTimeMs = performance.now();
	private disposed = false;

	private playerPos: ElectricalCatalogTypes.Vec3 = { x: 0, y: 0, z: 5.6 };
	private yaw = 0;
	private pitch = -0.05;
	private titleTime = 0;
	private cameraShake = 0;

	private readonly keysPressed = new Set<string>();
	private altHeld = false;
	private isMouseDragging = false;
	private dragStartX = 0;
	private dragStartY = 0;
	private lastClientX = 0;
	private lastClientY = 0;
	private dragMoved = false;

	private externalState: ViewportExternalState;
	private callbacks: HouseViewportCallbacks;
	private lastRoom: ElectricalCatalogTypes.RoomId = "vestibule";
	private lastCableSignature = "";
	private lastFixtureSignature = "";
	private lastTimeOfDay: ElectricalCatalogTypes.TimeOfDayMode | null = null;
	private lastHouseRevision = -1;
	private lastActiveHouseId = HouseLayout.getActiveHouseId();
	private highlightedCableId: string | null = null;
	private highlightedFixtureId: string | null = null;

	// Grandma A* tour state
	private grandmaSegments: GrandmaSegment[] = [];
	private grandmaSegmentCursor = 0;
	private grandmaPauseTimer = 0;
	private grandmaTriggeredAtPause = false;
	private grandmaReachProgress = 0;
	private grandmaWalkDist = 0;
	private grandmaStepAccum = 0;
	private grandmaDoorSfxPlayed = false;
	private grandmaTourRunning = false;

	private readonly resizeObserver: ResizeObserver;

	constructor(
		container: HTMLElement,
		initialState: ViewportExternalState,
		callbacks: HouseViewportCallbacks,
	) {
		this.container = container;
		this.externalState = initialState;
		this.callbacks = callbacks;

		this.isSoftwareGl = (() => {
			const gl = document.createElement("canvas").getContext("webgl2");
			if (!gl) return true;
			const ext = gl.getExtension("WEBGL_debug_renderer_info");
			const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
			const gpu = String(gl.getParameter(param));
			gl.getExtension("WEBGL_lose_context")?.loseContext();
			return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
		})();

		this.renderer = new THREE.WebGLRenderer({
			antialias: !this.isSoftwareGl,
			powerPreference: "high-performance",
		});
		this.graphicsSettings = initialState.graphicsSettings ?? GraphicsSettings.getDefault();
		const w = container.clientWidth || window.innerWidth;
		const h = Math.max(1, container.clientHeight || window.innerHeight);

		this.renderer.outputColorSpace = THREE.SRGBColorSpace;
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.1;
		this.renderer.setPixelRatio(
			this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2) * this.graphicsSettings.pixelRatioScale,
		);
		this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.graphicsSettings.shadowsEnabled;
		this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
		this.renderer.setSize(w, h);

		this.renderer.domElement.style.display = "block";
		this.renderer.domElement.style.width = "100%";
		this.renderer.domElement.style.height = "100%";
		container.appendChild(this.renderer.domElement);

		this.scene = new THREE.Scene();
		this.scene.background = new THREE.Color(0x05070c);
		this.sceneFog = new THREE.FogExp2(0x05070c, 0.036);
		this.scene.fog = this.sceneFog;

		const pmrem = new THREE.PMREMGenerator(this.renderer);
		const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
		this.scene.environment = envTex;
		this.scene.environmentIntensity = 0.25;
		pmrem.dispose();

		const aspect = w / h;
		this.camera = new THREE.PerspectiveCamera(68, aspect, 0.08, 90);
		this.scene.add(this.camera);

		this.hemiLight = new THREE.HemisphereLight(0x3a527a, 0x1b1612, 0.14);
		this.scene.add(this.hemiLight);

		this.skyKeyLight = new THREE.DirectionalLight(0x7aa4e0, 0.22);
		this.skyKeyLight.position.set(-9, 13, 8);
		if (!this.isSoftwareGl) {
			this.skyKeyLight.castShadow = this.graphicsSettings.shadowsEnabled;
			this.skyKeyLight.shadow.mapSize.set(
				this.graphicsSettings.shadowMapSize,
				this.graphicsSettings.shadowMapSize,
			);
			this.skyKeyLight.shadow.camera.near = 1;
			this.skyKeyLight.shadow.camera.far = 36;
			this.skyKeyLight.shadow.camera.left = -12;
			this.skyKeyLight.shadow.camera.right = 12;
			this.skyKeyLight.shadow.camera.top = 12;
			this.skyKeyLight.shadow.camera.bottom = -12;
			this.skyKeyLight.shadow.bias = -0.0005;
		}
		this.scene.add(this.skyKeyLight);

		this.palette = HouseMaterials.create(this.renderer, this.isSoftwareGl);

		// Brighter, warmer, flimsy incandescent headlamp with realistic projector cookie
		this.headlamp = new THREE.SpotLight(0xffe7b8, 2.8, 15.0, Math.PI / 4.8, 0.55, 1.35);
		this.headlamp.map = this.palette.flashlightCookie;
		this.headlamp.position.set(0, -0.04, 0.05);
		this.headlamp.target.position.set(0, -0.02, -4.5);
		this.camera.add(this.headlamp);
		this.camera.add(this.headlamp.target);

		const builtHouse = HouseBuilder.build(this.palette, undefined, true);
		this.houseRoot = builtHouse.root;
		this.surfaceMeshes = builtHouse.surfaceMeshes;
		this.interactableHouseMeshes = builtHouse.interactableHouseMeshes;
		this.propHandles = builtHouse.propHandles;
		this.slotRings = builtHouse.slotRings;
		this.frontDoorPivot = builtHouse.frontDoorPivot;
		this.scene.add(this.houseRoot);

		this.houseHoverOutline = new THREE.LineSegments(
			new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
			new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96 }),
		);
		this.houseHoverOutline.visible = false;
		this.houseHoverOutline.frustumCulled = false;
		this.scene.add(this.houseHoverOutline);

		if (!this.isSoftwareGl) {
			const composer = new EffectComposer(this.renderer);
			composer.addPass(new RenderPass(this.scene, this.camera));
			const bloomPass = new UnrealBloomPass(
				new THREE.Vector2(w, h),
				this.graphicsSettings.bloomStrength,
				this.graphicsSettings.bloomRadius,
				this.graphicsSettings.bloomThreshold,
			);
			composer.addPass(bloomPass);
			composer.addPass(new OutputPass());
			this.composer = composer;
			this.bloomPass = bloomPass;
		}

		this.scene.add(this.fixtureGroup);
		this.scene.add(this.cableGroup);
		this.scene.add(this.cableHitGroup);

		this.grandmaHandle = GrandmaActor.create();
		this.scene.add(this.grandmaHandle.group);

		this.sparkPool = new SparkPool();
		this.scene.add(this.sparkPool.mesh);

		this.hologramMesh = new THREE.Group();
		const holoBox = new THREE.Mesh(
			new THREE.BoxGeometry(0.14, 0.14, 0.06),
			new THREE.MeshBasicMaterial({ color: 0x22f3d8, wireframe: true, transparent: true, opacity: 0.95 }),
		);
		const holoRing = new THREE.Mesh(
			new THREE.RingGeometry(0.085, 0.11, 24),
			new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }),
		);
		holoRing.position.z = 0.01;
		this.hologramMesh.add(holoBox);
		this.hologramMesh.add(holoRing);
		this.hologramMesh.visible = false;
		this.scene.add(this.hologramMesh);

		this.hologramWireGroup = new THREE.Group();
		this.hologramWireMat = new THREE.MeshBasicMaterial({
			color: 0x14f1d9,
			transparent: true,
			opacity: 0.94,
		});
		this.hologramGuideGeo = new THREE.BufferGeometry();
		this.hologramGuideLine = new THREE.Line(
			this.hologramGuideGeo,
			new THREE.LineBasicMaterial({ color: 0xfde047 }),
		);
		this.hologramGuideLine.frustumCulled = false;
		this.hologramWireGroup.add(this.hologramGuideLine);

		this.hologramTipRing = new THREE.Mesh(
			new THREE.RingGeometry(0.04, 0.062, 20),
			new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.98 }),
		);
		this.hologramWireGroup.add(this.hologramTipRing);
		this.hologramWireGroup.visible = false;
		this.scene.add(this.hologramWireGroup);

		if (!this.isSoftwareGl) {
			this.renderer.compile(this.scene, this.camera);
		}

		this.bindEvents();
		this.resizeObserver = new ResizeObserver(() => this.handleResize());
		this.resizeObserver.observe(this.container);

		this.syncExternalState(initialState);
		this.stepMovementAndCamera(0);
		this.renderer.render(this.scene, this.camera);
		this.scheduleNextFrame();
	}

	public requestPointerLockSafe(): void {
		if (this.isSoftwareGl || this.altHeld) return;
		if (this.externalState.gameState !== "playing" || this.externalState.overlayOpen || this.externalState.cutsceneActive) {
			return;
		}
		if (document.pointerLockElement !== this.renderer.domElement) {
			try {
				this.renderer.domElement.requestPointerLock?.();
			} catch {
				// ignore browser pointer lock restrictions
			}
		}
	}

	private applyLightingMode(timeOfDay: ElectricalCatalogTypes.TimeOfDayMode): void {
		if (this.lastTimeOfDay === timeOfDay) return;
		this.lastTimeOfDay = timeOfDay;

		if (timeOfDay === "day") {
			this.scene.background = new THREE.Color(0x4b5b70);
			this.sceneFog.color.setHex(0x4b5b70);
			this.sceneFog.density = 0.014;
			this.scene.environmentIntensity = 0.09;
			this.hemiLight.color.setHex(0xc4d3e3);
			this.hemiLight.groundColor.setHex(0x28221b);
			this.hemiLight.intensity = 0.14;
			this.skyKeyLight.color.setHex(0xeef4fc);
			this.skyKeyLight.intensity = 0.36;
			this.renderer.toneMappingExposure = 1.05;
		} else {
			this.scene.background = new THREE.Color(0x04060b);
			this.sceneFog.color.setHex(0x04060b);
			this.sceneFog.density = 0.038;
			this.scene.environmentIntensity = 0.04;
			this.hemiLight.color.setHex(0x3a527a);
			this.hemiLight.groundColor.setHex(0x14100d);
			this.hemiLight.intensity = 0.06;
			this.skyKeyLight.color.setHex(0x7aa4e0);
			this.skyKeyLight.intensity = 0.14;
			this.renderer.toneMappingExposure = 1.02;
		}
	}

	private buildGrandmaTourSegments(): GrandmaSegment[] {
		const meta = HouseLayout.getHouseBundle().meta;
		const waypoints = HouseLayout.getGrandmaTourWaypoints();
		const segments: GrandmaSegment[] = [];

		let prev = meta.grandmaDoorSpawn.position;
		const firstEntry = meta.grandmaDoorSpawn.doorEntryPoint;
		const doorLeg = GrandmaPathfinder.findPath(prev, firstEntry);
		for (let i = 1; i < doorLeg.length; i++) {
			segments.push({ pos: doorLeg[i], waypointIndex: null });
		}
		prev = firstEntry;

		waypoints.forEach((wp, wpIdx) => {
			const leg = GrandmaPathfinder.findPath(prev, wp.position);
			for (let i = 1; i < leg.length; i++) {
				const isLast = i === leg.length - 1;
				segments.push({
					pos: leg[i],
					waypointIndex: isLast ? wpIdx : null,
					waypoint: isLast ? wp : undefined,
				});
			}
			prev = wp.position;
		});

		return segments;
	}

	private applyGraphicsSettings(nextGraphics: GraphicsSettingsTypes.GraphicsSettings): void {
		this.graphicsSettings = nextGraphics;
		if (!this.isSoftwareGl) {
			this.renderer.setPixelRatio(
				Math.min(window.devicePixelRatio, 2) * nextGraphics.pixelRatioScale,
			);
			this.renderer.shadowMap.enabled = nextGraphics.shadowsEnabled;
			this.skyKeyLight.castShadow = nextGraphics.shadowsEnabled;
			if (this.skyKeyLight.shadow.mapSize.x !== nextGraphics.shadowMapSize) {
				this.skyKeyLight.shadow.mapSize.set(nextGraphics.shadowMapSize, nextGraphics.shadowMapSize);
				this.skyKeyLight.shadow.map?.dispose();
				this.skyKeyLight.shadow.map = null;
			}
			if (this.bloomPass) {
				this.bloomPass.strength = nextGraphics.bloomStrength;
				this.bloomPass.radius = nextGraphics.bloomRadius;
				this.bloomPass.threshold = nextGraphics.bloomThreshold;
			}
		}
	}

	public reloadHouseBundle(): void {
		if (this.houseRoot) {
			this.scene.remove(this.houseRoot);
			this.houseRoot.traverse((obj) => {
				if ((obj as THREE.Mesh).geometry) {
					(obj as THREE.Mesh).geometry.dispose();
				}
			});
		}
		const builtHouse = HouseBuilder.build(this.palette, undefined, true);
		this.houseRoot = builtHouse.root;
		this.surfaceMeshes = builtHouse.surfaceMeshes;
		this.interactableHouseMeshes = builtHouse.interactableHouseMeshes;
		this.propHandles = builtHouse.propHandles;
		this.slotRings = builtHouse.slotRings;
		this.frontDoorPivot = builtHouse.frontDoorPivot;
		this.scene.add(this.houseRoot);
		this.houseHoverOutline.visible = false;
		this.lastFixtureSignature = "";
		this.lastCableSignature = "";
		this.lastActiveHouseId = HouseLayout.getActiveHouseId();
		GrandmaPathfinder.invalidateCache();
		this.rebuildFixtures();
		this.rebuildCables();
		for (const ph of this.propHandles) {
			const scoped =
				this.scopedRoutineSignals[`part:${ph.propId}`] ??
				this.scopedRoutineSignals[ph.propId];
			FixtureMeshes.syncPropVisuals(ph, this.routineSignals, true, this.graphicsSettings, scoped);
		}
		GrandmaActor.setSleepingPose(this.grandmaHandle.group);
	}

	public syncExternalState(next: ViewportExternalState): void {
		this.externalState = next;
		if (next.routineSignals) {
			this.routineSignals = { ...next.routineSignals };
			this.frontDoorOpen = Boolean(next.routineSignals.front_door_open);
		}
		if (next.scopedRoutineSignals) {
			this.scopedRoutineSignals = { ...next.scopedRoutineSignals };
		}
		const revChanged = next.houseRevision !== undefined && next.houseRevision !== this.lastHouseRevision;
		const idChanged = HouseLayout.getActiveHouseId() !== this.lastActiveHouseId;
		if (revChanged || idChanged) {
			this.lastHouseRevision = next.houseRevision ?? this.lastHouseRevision;
			this.reloadHouseBundle();
		}

		this.applyLightingMode(next.timeOfDay);
		if (next.graphicsSettings) {
			this.applyGraphicsSettings(next.graphicsSettings);
		}
		for (const ph of this.propHandles) {
			const scoped =
				this.scopedRoutineSignals[`part:${ph.propId}`] ??
				this.scopedRoutineSignals[ph.propId];
			FixtureMeshes.syncPropVisuals(ph, this.routineSignals, true, this.graphicsSettings, scoped);
		}

		const fixSig = next.fixtures
			.map((f) => `${f.id}:${f.exploded}:${f.coverRemoved}:${f.installedBulb?.bulbType ?? "none"}`)
			.join("|");
		if (fixSig !== this.lastFixtureSignature) {
			this.rebuildFixtures();
			this.lastFixtureSignature = fixSig;
		}

		// Sort fixtures by distance to camera so nearest maxActiveLights get dynamic emission
		const camPos = this.camera.position;
		const orderedFixtures = [...next.fixtures].sort((a, b) => {
			const da = Math.hypot(a.position.x - camPos.x, a.position.y - camPos.y, a.position.z - camPos.z);
			const db = Math.hypot(b.position.x - camPos.x, b.position.y - camPos.y, b.position.z - camPos.z);
			return da - db;
		});

		let shadowLampBudget = this.isSoftwareGl || !this.graphicsSettings.shadowsEnabled ? 0 : 2;
		let activeLightBudget = this.graphicsSettings.maxActiveLights;

		for (const f of orderedFixtures) {
			const handle = this.fixtureHandles.get(f.id);
			if (!handle) continue;
			const lampSim = next.simResult.lamps[f.id];
			const appSim = next.simResult.appliances[f.id];
			const outSim = next.simResult.outlets[f.id];
			const swSim = next.simResult.switches[f.id];

			const voltageV =
				lampSim?.terminalVoltageDiffV ??
				appSim?.terminalVoltageDiffV ??
				outSim?.terminalVoltageDiffV ??
				(swSim?.livePresent ? 230 : 0);
			const currentA = lampSim?.currentA ?? appSim?.currentA ?? 0;
			const brightness = lampSim?.brightness ?? (appSim?.heatingActive ? 1 : 0);
			const heatingActive = Boolean(appSim?.heatingActive);

			const hasLightSubparts = handle.subpartHandles.some((sh) => sh.kind === "light_source");
			const wantsLight = hasLightSubparts && !f.exploded && (brightness > 0.02 || heatingActive || voltageV > 25);

			let allowLightEmission = false;
			if (wantsLight && activeLightBudget > 0) {
				allowLightEmission = true;
				activeLightBudget--;
			}

			let allowShadowCast = false;
			if (allowLightEmission && shadowLampBudget > 0 && brightness > 0.05) {
				allowShadowCast = true;
				shadowLampBudget--;
			}

			const localFxSignals =
				this.scopedRoutineSignals[`fixture:${f.id}`] ??
				this.scopedRoutineSignals[`part:${f.id}`] ??
				this.scopedRoutineSignals[f.id];

			FixtureMeshes.syncFixtureVisuals(
				handle,
				f,
				{ voltageV, currentA, brightness, heatingActive },
				f.exploded,
				this.graphicsSettings,
				allowShadowCast,
				allowLightEmission,
				localFxSignals,
			);
			if (f.slotId) {
				const ring = this.slotRings.get(f.slotId);
				if (ring) {
					ring.visible = false;
				}
			}
		}

		const cableSig = next.cables
			.map((c) => `${c.id}:${c.melted}:${c.points.length}:${c.tag ?? ""}`)
			.join("|");
		if (cableSig !== this.lastCableSignature) {
			this.rebuildCables();
			this.lastCableSignature = cableSig;
		}

		if (next.cutsceneActive && !this.grandmaTourRunning) {
			this.grandmaTourRunning = true;
			this.grandmaSegments = this.buildGrandmaTourSegments();
			this.grandmaSegmentCursor = 0;
			this.grandmaPauseTimer = 0;
			this.grandmaTriggeredAtPause = false;
			this.grandmaReachProgress = 0;
			this.grandmaWalkDist = 0;
			this.grandmaStepAccum = 0;
			this.grandmaDoorSfxPlayed = false;

			const doorSpawn = HouseLayout.getHouseBundle().meta.grandmaDoorSpawn.position;
			this.grandmaHandle.group.position.set(doorSpawn.x, doorSpawn.y, doorSpawn.z);
			this.grandmaHandle.group.rotation.set(0, Math.PI, 0);
			this.frontDoorAngle = -1.45;
			this.frontDoorPivot.rotation.y = this.frontDoorAngle;

			// Place cutscene camera cleanly inside Vestibule facing the front door arrival
			this.camera.position.set(-1.6, 1.75, 4.3);
			this.camera.lookAt(0, 1.3, 7.0);
		} else if (!next.cutsceneActive && this.grandmaTourRunning) {
			this.grandmaTourRunning = false;
			this.frontDoorAngle = this.frontDoorOpen ? -1.43 : 0;
			this.frontDoorPivot.rotation.y = this.frontDoorAngle;
		} else if (!next.cutsceneActive && next.gameState !== "gameover") {
			GrandmaActor.setSleepingPose(this.grandmaHandle.group);
			this.frontDoorAngle = this.frontDoorOpen ? -1.43 : 0;
			this.frontDoorPivot.rotation.y = this.frontDoorAngle;
		}
	}

	public resetPlayerSpawn(): void {
		const spawn = HouseLayout.getHouseBundle().meta.playerSpawn;
		this.playerPos = { ...spawn };
		this.yaw = 0;
		this.pitch = -0.05;
		this.lastRoom = HouseLayout.getRoomAt(this.playerPos);
		this.grandmaTourRunning = false;
		this.frontDoorAngle = 0;
		this.frontDoorPivot.rotation.y = 0;
		GrandmaActor.setSleepingPose(this.grandmaHandle.group);
	}

	public getPlayerPose(): {
		position: ElectricalCatalogTypes.Vec3;
		yaw: number;
		pitch: number;
		room: ElectricalCatalogTypes.RoomId;
	} {
		return {
			position: { ...this.playerPos },
			yaw: this.yaw,
			pitch: this.pitch,
			room: this.lastRoom,
		};
	}

	public setPlayerPose(pose: {
		position: ElectricalCatalogTypes.Vec3;
		yaw: number;
		pitch: number;
		room?: ElectricalCatalogTypes.RoomId;
	}): void {
		this.playerPos = { ...pose.position };
		this.yaw = pose.yaw;
		this.pitch = pose.pitch;
		const resolvedRoom = pose.room ?? HouseLayout.getRoomAt(this.playerPos);
		this.lastRoom = resolvedRoom;
		this.callbacks.onRoomChange(resolvedRoom);
	}

	public getCameraState(): {
		position: ElectricalCatalogTypes.Vec3;
		yaw: number;
		pitch: number;
	} {
		return {
			position: { ...this.playerPos },
			yaw: this.yaw,
			pitch: this.pitch,
		};
	}

	public setCameraState(position: ElectricalCatalogTypes.Vec3, yaw: number, pitch: number): void {
		this.setPlayerPose({ position, yaw, pitch });
	}

	public triggerExplosionFx(pos: ElectricalCatalogTypes.Vec3): void {
		this.cameraShake = 0.55;
		this.sparkPool.emitBurst(pos.x, pos.y, pos.z, 26, false);
		this.sparkPool.emitBurst(pos.x, pos.y, pos.z, 10, true);
	}

	public triggerShockFx(pos: ElectricalCatalogTypes.Vec3): void {
		this.cameraShake = 0.45;
		this.sparkPool.emitBurst(pos.x, pos.y + 1.1, pos.z, 22, false);
	}

	private rebuildFixtures(): void {
		while (this.fixtureGroup.children.length > 0) {
			this.fixtureGroup.remove(this.fixtureGroup.children[0]);
		}
		this.fixtureHandles.clear();
		this.highlightedFixtureId = null;

		for (const ring of this.slotRings.values()) {
			ring.visible = true;
		}

		let pointLightBudget = 12;
		for (const f of this.externalState.fixtures) {
			const allowLight = pointLightBudget > 0;
			if (allowLight && f.kind === "lamp") {
				pointLightBudget--;
			}
			const handle = FixtureMeshes.buildFixture(f, this.palette, allowLight);
			this.fixtureGroup.add(handle.group);
			this.fixtureHandles.set(f.id, handle);
		}
	}

	private rebuildCables(): void {
		while (this.cableGroup.children.length > 0) {
			const child = this.cableGroup.children[0] as THREE.Mesh;
			child.geometry?.dispose();
			if (Array.isArray(child.material)) {
				child.material.forEach((m) => m.dispose());
			} else {
				child.material?.dispose();
			}
			this.cableGroup.remove(child);
		}
		while (this.cableHitGroup.children.length > 0) {
			const child = this.cableHitGroup.children[0] as THREE.Mesh;
			child.geometry?.dispose();
			this.cableHitGroup.remove(child);
		}
		this.cableVisuals.clear();
		this.cableHitboxes.length = 0;
		this.highlightedCableId = null;

		const hitMat = new THREE.MeshBasicMaterial({ visible: false });

		for (const cable of this.externalState.cables) {
			if (cable.points.length < 2) continue;
			const pts = cable.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
			const path = buildArchitecturalCurvePath(pts);
			if (path.curves.length === 0) continue;

			const tubularSegments = Math.max(8, path.curves.length * 10);
			const tubeGeo = new THREE.TubeGeometry(path, tubularSegments, 0.015, 7, false);
			const baseColor = cable.melted
				? 0x1a1515
				: cable.spec.material === "copper"
					? 0x3b424d
					: cable.spec.material === "aluminum"
						? 0x626b78
						: 0x7a6e56;
			const tubeMat = new THREE.MeshStandardMaterial({
				color: baseColor,
				roughness: 0.58,
				metalness: 0.16,
				emissive: 0x000000,
				emissiveIntensity: 0,
			});
			const mesh = new THREE.Mesh(tubeGeo, tubeMat);
			mesh.castShadow = true;
			mesh.receiveShadow = true;
			this.cableGroup.add(mesh);
			this.cableVisuals.set(cable.id, { mat: tubeMat, baseColor });

			const hitGeo = new THREE.TubeGeometry(path, Math.max(6, path.curves.length * 6), 0.045, 6, false);
			const hitMesh = new THREE.Mesh(hitGeo, hitMat);
			hitMesh.userData.cableId = cable.id;
			hitMesh.layers.set(1);
			this.cableHitGroup.add(hitMesh);
			this.cableHitboxes.push(hitMesh);
		}
	}

	private setHighlightedCable(cableId: string | null): void {
		if (this.highlightedCableId === cableId) return;
		if (this.highlightedCableId) {
			const prev = this.cableVisuals.get(this.highlightedCableId);
			if (prev) {
				prev.mat.emissive.setHex(0x000000);
				prev.mat.emissiveIntensity = 0;
			}
		}
		this.highlightedCableId = cableId;
		if (cableId) {
			const next = this.cableVisuals.get(cableId);
			if (next) {
				next.mat.emissive.setHex(this.externalState.tool === "tagger" ? 0xfacc15 : 0x38bdf8);
				next.mat.emissiveIntensity = 0.95;
			}
		}
	}

	private setHighlightedFixture(fixtureId: string | null): void {
		if (this.highlightedFixtureId === fixtureId) return;
		if (this.highlightedFixtureId) {
			const prevHandle = this.fixtureHandles.get(this.highlightedFixtureId);
			if (prevHandle) {
				FixtureMeshes.setFixtureHovered(prevHandle, false);
			}
		}
		this.highlightedFixtureId = fixtureId;
		if (fixtureId) {
			const nextHandle = this.fixtureHandles.get(fixtureId);
			if (nextHandle) {
				const customOutline = nextHandle.hitboxMesh.userData.outlineColor;
				const accent =
					typeof customOutline === "string" && customOutline.startsWith("#")
						? new THREE.Color(customOutline).getHex()
						: 0xffffff;
				FixtureMeshes.setFixtureHovered(nextHandle, true, accent);
			}
		}
	}

	private findScopedTargetObjects(
		targetId: string,
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): THREE.Object3D[] {
		const results: THREE.Object3D[] = [];
		const ownerId = context?.partInstanceId ?? context?.fixtureId;
		if (ownerId) {
			const ownerGroup =
				this.propHandles.find((p) => p.propId === ownerId)?.group ??
				this.fixtureHandles.get(ownerId)?.group;
			if (ownerGroup) {
				ownerGroup.traverse((obj) => {
					if (obj.userData?.routineTargetId === targetId || obj.userData?.fixtureId === targetId) {
						results.push(obj);
					}
				});
				if (results.length > 0) {
					return results;
				}
			}
		}
		const visit = (rootObj: THREE.Object3D) => {
			rootObj.traverse((obj) => {
				if (obj.userData?.routineTargetId === targetId || obj.userData?.fixtureId === targetId) {
					results.push(obj);
				}
			});
		};
		visit(this.houseRoot);
		visit(this.fixtureGroup);
		return results;
	}

	public rotateTargetObjectDegrees(
		targetId: string,
		rotDeg: [number, number, number],
		mode: "set" | "add" = "set",
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): boolean {
		const rx = RotationDegreesUtils.degToRad(rotDeg[0]);
		const ry = RotationDegreesUtils.degToRad(rotDeg[1]);
		const rz = RotationDegreesUtils.degToRad(rotDeg[2]);
		const matches = this.findScopedTargetObjects(targetId, context);
		for (const obj of matches) {
			if (mode === "add") {
				obj.rotation.x += rx;
				obj.rotation.y += ry;
				obj.rotation.z += rz;
			} else {
				obj.rotation.set(rx, ry, rz);
			}
		}
		if (targetId === "frontDoor") {
			this.frontDoorOpen = Math.abs(rotDeg[1]) > 15;
			this.frontDoorAngle = this.frontDoorPivot.rotation.y;
		}
		return matches.length > 0;
	}

	public moveTargetObject(
		targetId: string,
		pos: [number, number, number],
		mode: "set" | "add" = "set",
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): boolean {
		const matches = this.findScopedTargetObjects(targetId, context);
		for (const obj of matches) {
			if (mode === "add") {
				obj.position.x += pos[0];
				obj.position.y += pos[1];
				obj.position.z += pos[2];
			} else {
				obj.position.set(pos[0], pos[1], pos[2]);
			}
		}
		return matches.length > 0;
	}

	public setTargetObjectVisible(
		targetId: string,
		visible: boolean,
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): boolean {
		const matches = this.findScopedTargetObjects(targetId, context);
		for (const obj of matches) {
			obj.visible = visible;
		}
		return matches.length > 0;
	}

	public setPropSubpartSignal(
		targetId: string,
		signal: string,
		value: number | boolean | string,
		context?: RoutineSystemTypes.RoutineExecutionContext,
	): void {
		const ownerId = context?.partInstanceId ?? context?.fixtureId;
		const resolvedTarget =
			targetId === "@self" || targetId === "@part" || targetId === "@fixture"
				? ownerId ?? targetId
				: targetId;

		let matchedPropOrFixture = false;
		for (const ph of this.propHandles) {
			if (ph.propId === resolvedTarget || (!ownerId && ph.partId === resolvedTarget)) {
				if (!ph.signalOverrides) {
					ph.signalOverrides = {};
				}
				ph.signalOverrides[signal] = value;
				const scopeKey = `part:${ph.propId}`;
				this.scopedRoutineSignals[scopeKey] = {
					...(this.scopedRoutineSignals[scopeKey] ?? {}),
					[signal]: value,
				};
				FixtureMeshes.syncPropVisuals(
					ph,
					this.routineSignals,
					true,
					this.graphicsSettings,
					this.scopedRoutineSignals[scopeKey],
				);
				matchedPropOrFixture = true;
			}
		}
		const fxHandle = this.fixtureHandles.get(resolvedTarget);
		if (fxHandle) {
			if (!fxHandle.signalOverrides) {
				fxHandle.signalOverrides = {};
			}
			fxHandle.signalOverrides[signal] = value;
			const fx = this.externalState.fixtures.find((f) => f.id === resolvedTarget);
			if (fx) {
				const scopeKey = `fixture:${fx.id}`;
				this.scopedRoutineSignals[scopeKey] = {
					...(this.scopedRoutineSignals[scopeKey] ?? {}),
					[signal]: value,
				};
				const lampSim = this.externalState.simResult.lamps[fx.id];
				const appSim = this.externalState.simResult.appliances[fx.id];
				const outSim = this.externalState.simResult.outlets[fx.id];
				const swSim = this.externalState.simResult.switches[fx.id];
				FixtureMeshes.syncFixtureVisuals(
					fxHandle,
					fx,
					{
						voltageV:
							lampSim?.terminalVoltageDiffV ??
							appSim?.terminalVoltageDiffV ??
							outSim?.terminalVoltageDiffV ??
							(swSim?.livePresent ? 230 : 0),
						currentA: lampSim?.currentA ?? appSim?.currentA ?? 0,
						brightness: lampSim?.brightness ?? (appSim?.heatingActive ? 1 : 0),
						heatingActive: Boolean(appSim?.heatingActive),
					},
					fx.exploded,
					this.graphicsSettings,
					false,
					true,
					this.scopedRoutineSignals[scopeKey],
				);
			}
			matchedPropOrFixture = true;
		}
		if (!matchedPropOrFixture && !ownerId) {
			this.routineSignals[signal] = value;
		}
	}

	private handleResize(): void {
		if (this.disposed) return;
		const w = this.container.clientWidth || window.innerWidth;
		const h = Math.max(1, this.container.clientHeight || window.innerHeight);
		this.camera.aspect = w / h;
		this.camera.updateProjectionMatrix();
		this.renderer.setSize(w, h);
		this.composer?.setSize(w, h);
		this.bloomPass?.setSize(w, h);
	}

	private bindEvents(): void {
		window.addEventListener("keydown", this.onKeyDown);
		window.addEventListener("keyup", this.onKeyUp);
		window.addEventListener("blur", this.onWindowBlur);
		window.addEventListener("wheel", this.onWheel, { passive: true });
		document.addEventListener("visibilitychange", this.onVisibilityChange);

		const dom = this.renderer.domElement;
		dom.addEventListener("mousedown", this.onMouseDown);
		window.addEventListener("mousemove", this.onMouseMove);
		window.addEventListener("mouseup", this.onMouseUp);
		dom.addEventListener("contextmenu", this.onContextMenu);
	}

	private onContextMenu = (e: MouseEvent): void => {
		e.preventDefault();
	};

	private onWindowBlur = (): void => {
		this.keysPressed.clear();
		this.isMouseDragging = false;
		if (this.altHeld) {
			this.altHeld = false;
			this.callbacks.onAltPointerUnlockChange(false);
		}
	};

	private onVisibilityChange = (): void => {
		if (document.hidden) {
			this.keysPressed.clear();
			this.isMouseDragging = false;
		}
	};

	private onWheel = (e: WheelEvent): void => {
		if (
			this.externalState.gameState !== "playing" ||
			this.externalState.overlayOpen ||
			this.externalState.cutsceneActive
		) {
			return;
		}
		if (Math.abs(e.deltaY) < 2) return;
		this.callbacks.onCycleTool(e.deltaY > 0 ? 1 : -1);
	};

	private onKeyDown = (e: KeyboardEvent): void => {
		this.keysPressed.add(e.code);

		if (
			this.externalState.gameState !== "playing" ||
			this.externalState.overlayOpen
		) {
			return;
		}

		const match = KeybindManager.resolveEvent(e, { groupId: "gameplay" });
		if (match?.binding.action === "alt_cursor_unlock" || e.code === "AltLeft" || e.code === "AltRight") {
			e.preventDefault();
			if (!this.altHeld) {
				this.altHeld = true;
				this.callbacks.onAltPointerUnlockChange(true);
				document.exitPointerLock?.();
			}
			return;
		}

		if (!this.externalState.cutsceneActive && match) {
			const act = match.binding.action;
			if (act === "toggle_headlamp") {
				this.callbacks.onToggleHeadlamp();
			} else if (act === "toggle_day_night") {
				this.callbacks.onToggleTimeOfDay();
			} else if (act === "inv_prev") {
				this.callbacks.onCycleInventory(-1);
			} else if (act === "inv_next") {
				this.callbacks.onCycleInventory(1);
			}
		}
	};

	private onKeyUp = (e: KeyboardEvent): void => {
		this.keysPressed.delete(e.code);
		const altBinding = KeybindManager.getPrimaryBindingForAction("alt_cursor_unlock", "gameplay");
		if (e.code === altBinding?.code || e.code === "AltLeft" || e.code === "AltRight") {
			if (this.altHeld) {
				this.altHeld = false;
				this.callbacks.onAltPointerUnlockChange(false);
				this.requestPointerLockSafe();
			}
		}
	};

	private onMouseDown = (e: MouseEvent): void => {
		if (this.externalState.gameState !== "playing" || this.externalState.overlayOpen) {
			return;
		}
		if (this.externalState.cutsceneActive) {
			return;
		}
		if (e.button === 0) {
			this.isMouseDragging = true;
			this.dragStartX = e.clientX;
			this.dragStartY = e.clientY;
			this.lastClientX = e.clientX;
			this.lastClientY = e.clientY;
			this.dragMoved = false;

			if (!this.altHeld && !document.pointerLockElement && !this.isSoftwareGl) {
				this.requestPointerLockSafe();
			}
		} else if (e.button === 2) {
			this.triggerCrosshairAction("right");
		}
	};

	private onMouseMove = (e: MouseEvent): void => {
		if (this.externalState.gameState !== "playing" || this.externalState.overlayOpen || this.externalState.cutsceneActive) {
			return;
		}
		if (document.pointerLockElement === this.renderer.domElement) {
			this.yaw -= e.movementX * 0.0022;
			this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.42, 1.42);
		} else if (this.isMouseDragging) {
			const dx = e.clientX - this.dragStartX;
			const dy = e.clientY - this.dragStartY;
			if (Math.hypot(dx, dy) > 4) {
				this.dragMoved = true;
			}
			const stepX = e.clientX - this.lastClientX;
			const stepY = e.clientY - this.lastClientY;
			this.lastClientX = e.clientX;
			this.lastClientY = e.clientY;
			this.yaw -= stepX * 0.0036;
			this.pitch = THREE.MathUtils.clamp(this.pitch - stepY * 0.0036, -1.42, 1.42);
		}
	};

	private onMouseUp = (e: MouseEvent): void => {
		if (e.button === 0 && this.isMouseDragging) {
			this.isMouseDragging = false;
			if (
				!this.dragMoved &&
				this.externalState.gameState === "playing" &&
				!this.externalState.overlayOpen &&
				!this.externalState.cutsceneActive
			) {
				this.triggerCrosshairAction("left");
			}
		}
	};

	private performCrosshairRaycast(): {
		fixtureId: string | null;
		cableId: string | null;
		grandmaHovered: boolean;
		houseInteractTarget: {
			object: THREE.Object3D;
			label: string;
			outlineColor: string;
			routineId?: string;
			targetId?: string;
			context?: RoutineSystemTypes.RoutineExecutionContext;
		} | null;
		surfaceHit: { point: THREE.Vector3; normal: THREE.Vector3; slotId?: string } | null;
	} {
		this.raycaster.setFromCamera(this.centerNdc, this.camera);
		this.raycaster.far = 5.5;

		this.raycaster.layers.set(1);
		const interactables: THREE.Object3D[] = [];
		for (const h of this.fixtureHandles.values()) {
			interactables.push(h.hitboxMesh);
		}
		interactables.push(this.grandmaHandle.hitbox);
		for (const ch of this.cableHitboxes) {
			interactables.push(ch);
		}
		const hitInteract = this.raycaster.intersectObjects(interactables, false);

		this.raycaster.layers.set(0);
		const hitSurface = this.raycaster.intersectObjects(this.surfaceMeshes, false);
		const hitHouseInteract =
			this.interactableHouseMeshes.length > 0
				? this.raycaster.intersectObjects(this.interactableHouseMeshes, true)
				: [];

		const nearestSurfaceDist = hitSurface.length > 0 ? hitSurface[0].distance : Infinity;

		let fixtureId: string | null = null;
		let cableId: string | null = null;
		let grandmaHovered = false;
		let bestInteractDist = Infinity;

		if (hitInteract.length > 0) {
			const fixtureOrGrandmaHit = hitInteract.find(
				(i) => i.object.userData.fixtureId || i.object.userData.grandmaInteract,
			);
			const cableHit = hitInteract.find((i) => i.object.userData.cableId);

			const preferCable =
				(this.externalState.tool === "tagger" || this.externalState.tool === "multimeter") &&
				cableHit &&
				(!fixtureOrGrandmaHit || cableHit.distance < fixtureOrGrandmaHit.distance - 0.08);

			if (preferCable && cableHit && cableHit.distance <= nearestSurfaceDist + 0.16) {
				cableId = String(cableHit.object.userData.cableId);
				bestInteractDist = cableHit.distance;
			} else if (fixtureOrGrandmaHit && fixtureOrGrandmaHit.distance <= nearestSurfaceDist + 0.18) {
				const ud = fixtureOrGrandmaHit.object.userData;
				bestInteractDist = fixtureOrGrandmaHit.distance;
				if (ud.grandmaInteract) {
					grandmaHovered = true;
				} else if (ud.fixtureId) {
					fixtureId = String(ud.fixtureId);
				}
			} else if (cableHit && cableHit.distance <= nearestSurfaceDist + 0.16) {
				cableId = String(cableHit.object.userData.cableId);
				bestInteractDist = cableHit.distance;
			}
		}

		let houseInteractTarget: {
			object: THREE.Object3D;
			label: string;
			outlineColor: string;
			routineId?: string;
			targetId?: string;
			context?: RoutineSystemTypes.RoutineExecutionContext;
		} | null = null;
		if (!fixtureId && !cableId && !grandmaHovered && hitHouseInteract.length > 0) {
			const hi = hitHouseInteract[0];
			const metaObj = findInteractableMetaObject(hi.object);
			if (metaObj && hi.distance <= nearestSurfaceDist + 0.04 && hi.distance < bestInteractDist) {
				const context = extractRoutineExecutionContext(hi.object, metaObj);
				houseInteractTarget = {
					object: metaObj,
					label: String(metaObj.userData.interactLabel ?? ""),
					outlineColor: String(metaObj.userData.outlineColor ?? "#ffffff"),
					routineId: typeof metaObj.userData.routineId === "string" ? metaObj.userData.routineId : undefined,
					targetId: context.partInstanceId,
					context,
				};
			}
		}

		let surfaceHit: { point: THREE.Vector3; normal: THREE.Vector3; slotId?: string } | null = null;
		if (hitSurface.length > 0) {
			const h = hitSurface[0];
			const worldNormal = new THREE.Vector3(0, 1, 0);
			if (h.face) {
				worldNormal.copy(h.face.normal).transformDirection(h.object.matrixWorld).normalize();
			}
			let matchedSlotId: string | undefined;
			const finalPt = h.point.clone();
			const finalNorm = worldNormal.clone();
			if (this.externalState.tool !== "wire") {
				for (const slot of HouseLayout.getRecommendedMountSlots()) {
					const d = finalPt.distanceTo(_vec3A.set(slot.position.x, slot.position.y, slot.position.z));
					if (d < 0.38) {
						finalPt.set(slot.position.x, slot.position.y, slot.position.z);
						finalNorm.set(slot.normal.x, slot.normal.y, slot.normal.z);
						matchedSlotId = slot.id;
						break;
					}
				}
			}
			surfaceHit = { point: finalPt, normal: finalNorm, slotId: matchedSlotId };
		}

		return { fixtureId, cableId, grandmaHovered, houseInteractTarget, surfaceHit };
	}

	private computeSnappedWallCableTarget(
		surfaceHit: { point: THREE.Vector3; normal: THREE.Vector3 },
	): { point: ElectricalCatalogTypes.Vec3; snapMode: "LEVEL" | "PLUMB" | "FREE"; segmentLength: number } {
		const rawPt = {
			x: surfaceHit.point.x,
			y: surfaceHit.point.y,
			z: surfaceHit.point.z,
		};
		const norm = {
			x: surfaceHit.normal.x,
			y: surfaceHit.normal.y,
			z: surfaceHit.normal.z,
		};
		const draft = this.externalState.draftCablePoints;
		if (draft.length > 0) {
			return ElectricalCatalog.snapCableRoutePoint(draft[draft.length - 1], rawPt, norm);
		}
		return {
			point: {
				x: Number((rawPt.x + norm.x * 0.022).toFixed(3)),
				y: Number((rawPt.y + norm.y * 0.022).toFixed(3)),
				z: Number((rawPt.z + norm.z * 0.022).toFixed(3)),
			},
			snapMode: "FREE",
			segmentLength: 0,
		};
	}

	private triggerCrosshairAction(button: "left" | "right"): void {
		const hit = this.performCrosshairRaycast();
		if (hit.grandmaHovered && button === "left") {
			this.callbacks.onInteractGrandma();
			return;
		}
		if (hit.cableId) {
			this.callbacks.onInteractCable(hit.cableId, button);
			return;
		}
		if (hit.fixtureId) {
			this.callbacks.onInteractFixture(hit.fixtureId, button);
			return;
		}
		if (button === "left" && hit.houseInteractTarget?.routineId) {
			this.callbacks.onInteractRoutineTarget?.(
				hit.houseInteractTarget.routineId,
				hit.houseInteractTarget.context,
			);
			return;
		}
		if (hit.surfaceHit) {
			const norm = {
				x: Number(hit.surfaceHit.normal.x.toFixed(3)),
				y: Number(hit.surfaceHit.normal.y.toFixed(3)),
				z: Number(hit.surfaceHit.normal.z.toFixed(3)),
			};
			let pt: ElectricalCatalogTypes.Vec3;
			if (this.externalState.tool === "wire" && this.externalState.draftCablePoints.length > 0) {
				pt = this.computeSnappedWallCableTarget(hit.surfaceHit).point;
			} else {
				pt = {
					x: Number(hit.surfaceHit.point.x.toFixed(3)),
					y: Number(hit.surfaceHit.point.y.toFixed(3)),
					z: Number(hit.surfaceHit.point.z.toFixed(3)),
				};
			}
			const room = HouseLayout.getRoomAt({
				x: pt.x - norm.x * 0.2,
				y: pt.y - 0.5,
				z: pt.z - norm.z * 0.2,
			});
			this.callbacks.onInteractWall(pt, norm, room, hit.surfaceHit.slotId, button);
		}
	}

	private updateWireHologramPreview(
		pts: THREE.Vector3[],
		tipNormal: THREE.Vector3 | null,
		snapMode: "LEVEL" | "PLUMB" | "FREE",
	): void {
		if (pts.length === 0) {
			this.hologramWireGroup.visible = false;
			return;
		}
		this.hologramWireGroup.visible = true;

		const previewColor = snapMode === "FREE" ? 0x22d3ee : 0x10f5c4;
		this.hologramWireMat.color.setHex(previewColor);

		while (this.hologramNodeSpheres.length < pts.length) {
			const s = new THREE.Mesh(
				new THREE.SphereGeometry(0.025, 10, 8),
				new THREE.MeshBasicMaterial({ color: 0xfde047 }),
			);
			this.hologramWireGroup.add(s);
			this.hologramNodeSpheres.push(s);
		}
		for (let i = 0; i < this.hologramNodeSpheres.length; i++) {
			const s = this.hologramNodeSpheres[i];
			if (i < pts.length) {
				s.visible = true;
				s.position.copy(pts[i]);
			} else {
				s.visible = false;
			}
		}

		const tip = pts[pts.length - 1];
		if (tipNormal) {
			this.hologramTipRing.visible = true;
			this.hologramTipRing.position.copy(tip).addScaledVector(tipNormal, 0.006);
			const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tipNormal);
			this.hologramTipRing.quaternion.copy(q);
		} else {
			this.hologramTipRing.visible = false;
		}

		const sig = pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).join(";");
		if (sig !== this.lastDraftPreviewSig) {
			this.lastDraftPreviewSig = sig;
			if (pts.length >= 2) {
				this.hologramGuideLine.geometry.dispose();
				this.hologramGuideLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
				this.hologramGuideLine.visible = true;

				const path = buildArchitecturalCurvePath(pts);
				if (this.hologramTubeMesh) {
					this.hologramTubeMesh.geometry.dispose();
					this.hologramWireGroup.remove(this.hologramTubeMesh);
					this.hologramTubeMesh = null;
				}
				if (path.curves.length > 0) {
					const geo = new THREE.TubeGeometry(path, Math.max(8, path.curves.length * 10), 0.017, 6, false);
					this.hologramTubeMesh = new THREE.Mesh(geo, this.hologramWireMat);
					this.hologramWireGroup.add(this.hologramTubeMesh);
				}
			} else {
				this.hologramGuideLine.visible = false;
				if (this.hologramTubeMesh) {
					this.hologramTubeMesh.geometry.dispose();
					this.hologramWireGroup.remove(this.hologramTubeMesh);
					this.hologramTubeMesh = null;
				}
			}
		}
	}

	private updateCrosshairHudAndPreviews(): void {
		if (this.externalState.gameState !== "playing" || this.externalState.overlayOpen || this.externalState.cutsceneActive) {
			this.hologramMesh.visible = false;
			this.hologramWireGroup.visible = false;
			this.houseHoverOutline.visible = false;
			this.setHighlightedCable(null);
			this.setHighlightedFixture(null);
			return;
		}

		const hit = this.performCrosshairRaycast();
		const tool = this.externalState.tool;
		const selItem = this.externalState.selectedInventoryItem;

		this.setHighlightedCable(hit.cableId);
		this.setHighlightedFixture(hit.fixtureId);

		if (hit.houseInteractTarget) {
			_box3.setFromObject(hit.houseInteractTarget.object);
			if (!_box3.isEmpty()) {
				_box3.getCenter(_boxCenter);
				_box3.getSize(_boxSize);
				this.houseHoverOutline.position.copy(_boxCenter);
				this.houseHoverOutline.scale.set(
					Math.max(0.06, _boxSize.x + 0.016),
					Math.max(0.06, _boxSize.y + 0.016),
					Math.max(0.06, _boxSize.z + 0.016),
				);
				(this.houseHoverOutline.material as THREE.LineBasicMaterial).color.set(
					hit.houseInteractTarget.outlineColor || "#ffffff",
				);
				this.houseHoverOutline.visible = true;
			} else {
				this.houseHoverOutline.visible = false;
			}
		} else {
			this.houseHoverOutline.visible = false;
		}

		if (
			tool === "hammer" &&
			!hit.fixtureId &&
			hit.surfaceHit &&
			selItem &&
			(selItem.kind === "switch" ||
				selItem.kind === "lamp_base" ||
				selItem.kind === "outlet" ||
				selItem.kind === "appliance")
		) {
			this.hologramMesh.visible = true;
			this.hologramMesh.position.copy(hit.surfaceHit.point);
			const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.surfaceHit.normal);
			this.hologramMesh.quaternion.copy(q);
		} else {
			this.hologramMesh.visible = false;
		}

		let activeSnapMode: "LEVEL" | "PLUMB" | "FREE" = "FREE";
		let activeSegLen = 0;
		if (tool === "wire" && this.externalState.draftCablePoints.length > 0) {
			const pts = this.externalState.draftCablePoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
			let tipNormal: THREE.Vector3 | null = null;
			if (hit.fixtureId) {
				const fx = this.externalState.fixtures.find((f) => f.id === hit.fixtureId);
				if (fx) {
					const endPt = new THREE.Vector3(
						fx.position.x + fx.normal.x * 0.04,
						fx.position.y + fx.normal.y * 0.04,
						fx.position.z + fx.normal.z * 0.04,
					);
					activeSegLen = Number(pts[pts.length - 1].distanceTo(endPt).toFixed(2));
					pts.push(endPt);
					tipNormal = new THREE.Vector3(fx.normal.x, fx.normal.y, fx.normal.z).normalize();
				}
			} else if (hit.surfaceHit) {
				const snapped = this.computeSnappedWallCableTarget(hit.surfaceHit);
				activeSnapMode = snapped.snapMode;
				activeSegLen = snapped.segmentLength;
				pts.push(new THREE.Vector3(snapped.point.x, snapped.point.y, snapped.point.z));
				tipNormal = hit.surfaceHit.normal;
			}
			this.updateWireHologramPreview(pts, tipNormal, activeSnapMode);
		} else {
			this.hologramWireGroup.visible = false;
		}

		let label = "";
		let subLabel = "";
		let warning: string | null = null;
		let meterReadout: string | null = null;
		let interactLabel: string | undefined;
		let hoveredInteractTargetId: string | undefined;
		let hoveredRoutineId: string | undefined;

		if (hit.grandmaHovered) {
			label = "Grandma (Sleeping Upstairs)";
			subLabel = "LMB: Start 3:00 AM Front-Door Inspection";
			interactLabel = "Inspect With Grandma";
		} else if (hit.cableId) {
			const cab = this.externalState.cables.find((c) => c.id === hit.cableId);
			if (cab) {
				const tagPart = cab.tag && cab.tag.trim().length > 0 ? `"${cab.tag.trim()}"` : "Untagged Cable";
				label = `${tagPart} · ${cab.spec.coreCount}x${cab.spec.crossSectionMm2}mm² (${cab.lengthMeters.toFixed(1)}m)`;
				if (tool === "tagger") {
					subLabel = "LMB: Set / Edit Cable Tag · RMB: Remove Cable";
				} else if (tool === "wire") {
					subLabel = "RMB: Remove Cable";
				} else if (tool === "multimeter") {
					const coreSummary = cab.cores
						.slice(0, 3)
						.map((c) => `${c.role}:${c.voltageV.toFixed(0)}V/${c.currentA.toFixed(2)}A`)
						.join(" · ");
					meterReadout = coreSummary || `R/core ${cab.resistancePerCoreOhm.toFixed(3)} Ω`;
				} else {
					subLabel = "Equip Tagger [6] to label cable";
				}
			}
		} else if (hit.fixtureId) {
			const fx = this.externalState.fixtures.find((f) => f.id === hit.fixtureId);
			if (fx) {
				if (fx.kind === "breaker") {
					label = "Main Breaker Box (230V AC)";
					subLabel =
						tool === "tagger"
							? "LMB: Label Cables Connected to Breaker"
							: fx.coverRemoved
								? "Hand LMB: Open CAD Wiring · Screwdriver LMB: Close Door"
								: `Hand LMB: Toggle Main MCB (${fx.leftRockerOn ? "ON" : "TRIPPED/OFF"}) · Screwdriver RMB: Open Panel`;
				} else if (fx.kind === "switch") {
					const def = ElectricalCatalog.SWITCHES[fx.subType as ElectricalCatalogTypes.SwitchTypeId];
					label = `${def?.name ?? fx.subType}${fx.coverRemoved ? " (Opened)" : ""}`;
					if (tool === "screwdriver") {
						subLabel = fx.coverRemoved ? "LMB: Screw Lid Back On" : "RMB: Unscrew Switch Lid";
					} else if (tool === "hammer") {
						subLabel = "RMB: Pull Fixture from Wall";
						if (!fx.coverRemoved) {
							warning = "Disassemble lid with Screwdriver (RMB) before pulling out!";
						}
					} else if (tool === "wire") {
						subLabel =
							this.externalState.draftCablePoints.length > 0
								? "LMB: Finish Cable Run Here · RMB: Cancel Node"
								: "LMB: Start Cable Run Here";
					} else if (tool === "tagger") {
						subLabel = "LMB: Label Cables Attached to This Switch";
					} else if (tool === "hand") {
						subLabel = fx.coverRemoved
							? "LMB: Open Full-Screen CAD Connection Editor"
							: def?.hasRightRocker
								? "LMB: Left Rocker · RMB: Right Rocker"
								: "LMB: Flip Switch";
					}
				} else if (fx.kind === "lamp") {
					const def = ElectricalCatalog.LAMP_BASES[fx.subType as ElectricalCatalogTypes.LampBaseTypeId];
					const bulbName = fx.installedBulb
						? ElectricalCatalog.BULBS[fx.installedBulb.bulbType].name
						: "Empty Socket";
					label = `${def?.name ?? fx.subType} · ${bulbName}`;
					if (tool === "screwdriver") {
						subLabel = fx.coverRemoved ? "LMB: Screw Shade/Collar Back On" : "RMB: Unscrew Cover";
					} else if (tool === "hammer") {
						subLabel = "RMB: Pull Fixture from Wall";
						if (!fx.coverRemoved) {
							warning = "Disassemble cover with Screwdriver (RMB) before pulling out!";
						}
					} else if (tool === "wire") {
						subLabel =
							this.externalState.draftCablePoints.length > 0
								? "LMB: Finish Cable Run Here · RMB: Cancel Node"
								: "LMB: Start Cable Run Here";
					} else if (tool === "tagger") {
						subLabel = "LMB: Label Cables Attached to This Lamp";
					} else if (tool === "hand") {
						subLabel = fx.coverRemoved
							? "LMB: Open Full-Screen CAD Connection Editor"
							: "LMB: Screw / Unscrew Selected Bulb";
					}
				} else if (fx.kind === "outlet") {
					const def = ElectricalCatalog.OUTLETS[fx.subType as ElectricalCatalogTypes.OutletTypeId];
					const outState = this.externalState.simResult.outlets[fx.id];
					label = `${def?.name ?? fx.subType}${fx.coverRemoved ? " (Opened)" : outState?.energized ? (outState.peProperlyGrounded ? " · 230V Grounded" : " · NO PE EARTH") : ""}`;
					if (tool === "screwdriver") {
						subLabel = fx.coverRemoved ? "LMB: Screw Faceplate Back On" : "RMB: Unscrew Outlet Faceplate";
					} else if (tool === "hammer") {
						subLabel = "RMB: Pull Outlet from Wall";
						if (!fx.coverRemoved) {
							warning = "Disassemble faceplate with Screwdriver (RMB) before pulling out!";
						}
					} else if (tool === "wire") {
						subLabel =
							this.externalState.draftCablePoints.length > 0
								? "LMB: Finish Cable Run Here · RMB: Cancel Node"
								: "LMB: Start Cable Run Here";
					} else if (tool === "tagger") {
						subLabel = "LMB: Label Cables Attached to This Outlet";
					} else if (tool === "hand") {
						subLabel = fx.coverRemoved
							? "LMB: Open Full-Screen CAD Connection Editor"
							: "Screwed shut — RMB with Screwdriver to wire L/N/PE";
					}
				} else if (fx.kind === "appliance") {
					const def = ElectricalCatalog.APPLIANCES[fx.subType as ElectricalCatalogTypes.ApplianceTypeId];
					const appState = this.externalState.simResult.appliances[fx.id];
					label = `${def?.name ?? fx.subType}${fx.coverRemoved ? " (Opened)" : appState?.heatingActive ? ` · HEATING (${appState.powerW.toFixed(0)}W)` : fx.leftRockerOn ? " · Switch ON (No 230V)" : " · Switch OFF"}`;
					if (tool === "screwdriver") {
						subLabel = fx.coverRemoved ? "LMB: Screw Junction Cover Back On" : "RMB: Unscrew Terminal Cover";
					} else if (tool === "hammer") {
						subLabel = "RMB: Uninstall Appliance from Wall";
						if (!fx.coverRemoved) {
							warning = "Disassemble cover with Screwdriver (RMB) before uninstalling!";
						}
					} else if (tool === "wire") {
						subLabel =
							this.externalState.draftCablePoints.length > 0
								? "LMB: Finish Cable Run Here · RMB: Cancel Node"
								: "LMB: Start Cable Run Here";
					} else if (tool === "tagger") {
						subLabel = "LMB: Label Cables Attached to This Appliance";
					} else if (tool === "hand") {
						subLabel = fx.coverRemoved
							? "LMB: Open Full-Screen CAD Connection Editor"
							: "LMB: Toggle Appliance Power Switch ON/OFF";
					}
				}

				if (tool === "multimeter") {
					const lampState = this.externalState.simResult.lamps[fx.id];
					const swState = this.externalState.simResult.switches[fx.id];
					const outState = this.externalState.simResult.outlets[fx.id];
					const appState = this.externalState.simResult.appliances[fx.id];
					if (lampState) {
						meterReadout = `${lampState.terminalVoltageDiffV.toFixed(1)} V · ${lampState.currentA.toFixed(2)} A · Chassis ${lampState.chassisVoltageV.toFixed(0)} V`;
					} else if (outState) {
						meterReadout = `${outState.terminalVoltageDiffV.toFixed(1)} V · ${outState.peProperlyGrounded ? "PE OK" : "PE UNBONDED"} · PE ${outState.chassisVoltageV.toFixed(0)} V`;
					} else if (appState) {
						meterReadout = `${appState.terminalVoltageDiffV.toFixed(1)} V · ${appState.currentA.toFixed(2)} A (${appState.powerW.toFixed(0)} W) · ${appState.peProperlyGrounded ? "PE OK" : "PE UNBONDED"}`;
					} else if (swState) {
						meterReadout = `${swState.livePresent ? "230.0 V LIVE" : "0.0 V"} · PE ${swState.chassisVoltageV.toFixed(0)} V`;
					} else {
						meterReadout = `230.0 V RMS · Total Load ${this.externalState.simResult.totalLoadWatts.toFixed(0)} W`;
					}
				}
				const fxHandle = this.fixtureHandles.get(fx.id);
				if (fxHandle?.hitboxMesh.userData.interactable) {
					const customLbl = String(fxHandle.hitboxMesh.userData.interactLabel ?? "").trim();
					if (customLbl) interactLabel = customLbl;
					hoveredInteractTargetId = fx.id;
					if (typeof fxHandle.hitboxMesh.userData.routineId === "string") {
						hoveredRoutineId = fxHandle.hitboxMesh.userData.routineId;
					}
				}
			}
		} else if (hit.houseInteractTarget) {
			interactLabel = hit.houseInteractTarget.label || "Interact";
			label = hit.houseInteractTarget.label || "Interactable Object";
			subLabel = hit.houseInteractTarget.routineId ? "LMB: Interact" : "";
			hoveredInteractTargetId = hit.houseInteractTarget.targetId;
			hoveredRoutineId = hit.houseInteractTarget.routineId;
		} else if (hit.surfaceHit) {
			if (tool === "hammer") {
				if (
					selItem &&
					(selItem.kind === "switch" ||
						selItem.kind === "lamp_base" ||
						selItem.kind === "outlet" ||
						selItem.kind === "appliance")
				) {
					label = hit.surfaceHit.slotId ? "Recommended Blueprint Slot" : "Wall / Ceiling Surface";
					subLabel = `LMB: Mount ${selItem.label} (Q/E cycles inventory)`;
				} else {
					label = "Hammer Ready";
					warning = "Use Q/E to select a Switch, Lamp Base, Outlet, or Appliance from inventory to mount.";
				}
			} else if (tool === "wire") {
				if (this.externalState.draftCablePoints.length > 0) {
					const snapText =
						activeSnapMode === "LEVEL"
							? "LEVEL SNAP"
							: activeSnapMode === "PLUMB"
								? "PLUMB SNAP"
								: "FREE ANGLE";
					label = `Routing Cable · ${snapText} (${activeSegLen.toFixed(2)}m)`;
					subLabel = "LMB: Add Node · RMB: Undo Node";
				} else {
					label = "Wire Routing Tool";
					subLabel = "Aim at Breaker, Switch, Outlet, Radiator, Boiler, or Lamp and LMB to begin cable run";
				}
			} else if (tool === "tagger") {
				label = "Cable Tagger";
				subLabel = "Aim at any placed cable or wired fixture and LMB to label";
			} else if (hit.surfaceHit.slotId) {
				const slot = HouseLayout.getRecommendedMountSlots().find((s) => s.id === hit.surfaceHit?.slotId);
				if (slot) {
					label = slot.label;
					subLabel = "Equip Hammer [3] + Fixture (Q/E) to install here";
				}
			}
		}

		this.callbacks.onCrosshairTargetChange({
			label,
			subLabel,
			warning,
			fixtureId: hit.fixtureId,
			cableId: hit.cableId,
			grandmaHovered: hit.grandmaHovered,
			meterReadout,
			interactLabel,
			hoveredInteractTargetId,
			hoveredRoutineId,
		});
	}

	private updateFlashlightFlicker(timeSec: number): void {
		if (!this.externalState.headlampOn) {
			this.headlamp.intensity = 0;
			return;
		}
		// Subtle flimsy incandescent filament flutter & occasional contact dip
		const dip = Math.sin(timeSec * 8.7) > 0.945 && Math.cos(timeSec * 3.1) > 0.35 ? 0.65 : 0;
		const flutter = Math.sin(timeSec * 24) * 0.09 + Math.sin(timeSec * 61) * 0.05;
		this.headlamp.intensity = Math.max(1.4, 2.85 + flutter - dip);
	}

	private stepMovementAndCamera(dt: number): void {
		if (this.externalState.gameState === "title") {
			this.titleTime += dt;
			const angle = this.titleTime * 0.14;
			this.camera.position.set(
				Math.sin(angle) * 2.2 - 0.6,
				1.75 + Math.sin(this.titleTime * 0.35) * 0.15,
				2.5 + Math.cos(angle) * 2.4,
			);
			this.camera.lookAt(0.4, 1.35, -0.8);
			return;
		}

		if (this.externalState.cutsceneActive && this.grandmaTourRunning) {
			const seg = this.grandmaSegments[this.grandmaSegmentCursor];
			if (!seg) {
				this.grandmaTourRunning = false;
				this.callbacks.onGrandmaTourFinished();
				return;
			}

			const gPos = this.grandmaHandle.group.position;
			// Smoothly animate front door opening/closing around Grandma passing threshold
			const nearDoor = gPos.z > 5.0 && gPos.y < 1.0;
			const targetDoorAngle = nearDoor ? -1.45 : 0;
			this.frontDoorAngle = THREE.MathUtils.lerp(this.frontDoorAngle, targetDoorAngle, 1 - Math.exp(-5.0 * dt));
			this.frontDoorPivot.rotation.y = this.frontDoorAngle;
			if (!this.grandmaDoorSfxPlayed && gPos.z < 7.8) {
				this.grandmaDoorSfxPlayed = true;
				this.callbacks.onGrandmaDoorOpen();
			}

			const targetVec = _vec3A.set(seg.pos.x, seg.pos.y, seg.pos.z);
			const dist = gPos.distanceTo(targetVec);

			if (dist > 0.1 && this.grandmaPauseTimer <= 0) {
				const moveSpeed = 2.15;
				const step = Math.min(dist, moveSpeed * dt);
				_vec3B.copy(targetVec).sub(gPos).normalize();
				gPos.addScaledVector(_vec3B, step);
				gPos.y = HouseLayout.getFloorElevationAt(gPos.x, gPos.z, gPos.y);
				this.grandmaWalkDist += step;
				this.grandmaStepAccum += step;
				if (this.grandmaStepAccum >= 0.68) {
					this.grandmaStepAccum = 0;
					this.callbacks.onGrandmaFootstep();
				}
				const targetYaw = Math.atan2(_vec3B.x, _vec3B.z);
				this.grandmaHandle.group.rotation.y = targetYaw;
				GrandmaActor.animateWalk(
					this.grandmaHandle,
					this.grandmaWalkDist,
					this.externalState.grandmaShocked,
					performance.now() * 0.001,
					0,
				);
			} else if (seg.waypointIndex !== null && seg.waypoint) {
				// Pause at waypoint: face target fixture, extend arm to reach out, then interact!
				if (this.grandmaPauseTimer <= 0 && !this.grandmaTriggeredAtPause) {
					this.grandmaPauseTimer = 1.45;
				}
				const wp = seg.waypoint;
				const dxLook = wp.lookTarget.x - gPos.x;
				const dzLook = wp.lookTarget.z - gPos.z;
				this.grandmaHandle.group.rotation.y = Math.atan2(dxLook, dzLook);

				this.grandmaPauseTimer -= dt;
				const progressNorm = 1 - Math.max(0, this.grandmaPauseTimer) / 1.45;
				// Smooth bell curve reach: extends to 1.0 around midpoint, pulls back smoothly
				this.grandmaReachProgress = Math.sin(Math.min(1, progressNorm) * Math.PI);

				if (!this.grandmaTriggeredAtPause && progressNorm >= 0.45) {
					this.grandmaTriggeredAtPause = true;
					this.callbacks.onGrandmaStepUpdate(seg.waypointIndex, wp.dialogue);
				}

				GrandmaActor.animateWalk(
					this.grandmaHandle,
					this.grandmaWalkDist,
					this.externalState.grandmaShocked,
					performance.now() * 0.001,
					this.grandmaReachProgress,
				);

				if (this.grandmaPauseTimer <= 0) {
					this.grandmaPauseTimer = 0;
					this.grandmaTriggeredAtPause = false;
					this.grandmaReachProgress = 0;
					this.grandmaSegmentCursor++;
				}
			} else {
				this.grandmaSegmentCursor++;
			}

			// Follow camera safely behind/beside Grandma inside house bounds
			const camOffsetX = gPos.x > 1.2 ? -0.9 : 1.0;
			const camOffsetZ = gPos.z > 5.2 ? -1.9 : 1.75;
			const desiredCamX = THREE.MathUtils.clamp(gPos.x + camOffsetX, -4.0, 4.1);
			const desiredCamY = gPos.y + 1.85;
			const desiredCamZ = THREE.MathUtils.clamp(gPos.z + camOffsetZ, -4.1, 6.4);
			const dampAlpha = 1 - Math.exp(-4.5 * dt);
			this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, desiredCamX, dampAlpha);
			this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, desiredCamY, dampAlpha);
			this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, desiredCamZ, dampAlpha);
			this.camera.lookAt(gPos.x, gPos.y + 1.28, gPos.z);
			return;
		}

		if (this.externalState.gameState !== "playing" || this.externalState.overlayOpen) {
			return;
		}

		const lookSpeed = 2.45;
		if (this.keysPressed.has("ArrowLeft")) this.yaw += lookSpeed * dt;
		if (this.keysPressed.has("ArrowRight")) this.yaw -= lookSpeed * dt;
		if (this.keysPressed.has("ArrowUp")) this.pitch = THREE.MathUtils.clamp(this.pitch + 1.3 * dt, -1.42, 1.42);
		if (this.keysPressed.has("ArrowDown")) this.pitch = THREE.MathUtils.clamp(this.pitch - 1.3 * dt, -1.42, 1.42);

		let forward = 0;
		let strafe = 0;
		if (KeybindManager.isActionHeld("move_forward", this.keysPressed, "gameplay")) forward += 1;
		if (KeybindManager.isActionHeld("move_back", this.keysPressed, "gameplay")) forward -= 1;
		if (KeybindManager.isActionHeld("move_right", this.keysPressed, "gameplay")) strafe += 1;
		if (KeybindManager.isActionHeld("move_left", this.keysPressed, "gameplay")) strafe -= 1;

		if (forward !== 0 || strafe !== 0) {
			const len = Math.hypot(forward, strafe);
			const fNorm = forward / len;
			const sNorm = strafe / len;
			const speed = KeybindManager.isActionHeld("sprint", this.keysPressed, "gameplay") ? 4.4 : 3.05;

			const sinY = Math.sin(this.yaw);
			const cosY = Math.cos(this.yaw);
			const moveX = (-sinY * fNorm + cosY * sNorm) * speed * dt;
			const moveZ = (-cosY * fNorm - sinY * sNorm) * speed * dt;

			const dynColliders = HouseLayout.buildPlacedFixtureColliders(this.externalState.fixtures);
			this.playerPos = HouseLayout.resolvePlayerMovement(
				this.playerPos,
				{
					x: this.playerPos.x + moveX,
					y: this.playerPos.y,
					z: this.playerPos.z + moveZ,
				},
				this.frontDoorOpen,
				dynColliders,
			);

			const room = HouseLayout.getRoomAt(this.playerPos);
			if (room !== this.lastRoom) {
				this.lastRoom = room;
				this.callbacks.onRoomChange(room);
			}
		}

		let shakeX = 0;
		let shakeY = 0;
		if (this.cameraShake > 0.005) {
			const s = this.cameraShake * this.cameraShake * 0.14;
			shakeX = (Math.random() - 0.5) * s;
			shakeY = (Math.random() - 0.5) * s;
			this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
		}

		this.camera.position.set(
			this.playerPos.x + shakeX,
			this.playerPos.y + HouseLayout.PLAYER_EYE_HEIGHT + shakeY,
			this.playerPos.z,
		);
		_euler.set(this.pitch, this.yaw, 0, "YXZ");
		this.camera.quaternion.setFromEuler(_euler);
	}

	private tick = (): void => {
		if (this.disposed) return;

		const nowMs = performance.now();
		const dt = Math.min((nowMs - this.lastTimeMs) / 1000, 0.05);
		this.lastTimeMs = nowMs;

		this.updateFlashlightFlicker(nowMs * 0.001);
		this.stepMovementAndCamera(dt);
		this.updateCrosshairHudAndPreviews();
		this.sparkPool.update(dt);
		if (this.externalState.gameState === "playing") {
			this.callbacks.onFrameSimTick(dt);
		}

		if (!this.isSoftwareGl && this.graphicsSettings.bloomEnabled && this.composer) {
			this.composer.render();
		} else {
			this.renderer.render(this.scene, this.camera);
		}
		this.scheduleNextFrame();
	};

	private scheduleNextFrame(): void {
		if (this.disposed) return;
		if (this.isSoftwareGl) {
			this.afterDraw(this.tick);
		} else {
			this.frameId = requestAnimationFrame(this.tick);
		}
	}

	private afterDraw(cb: () => void): void {
		const gl = this.renderer.getContext() as WebGL2RenderingContext;
		const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
		gl.flush();
		const poll = () => {
			if (this.disposed) return;
			const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
			if (state === gl.UNSIGNALED) {
				this.frameId = window.setTimeout(poll, 5);
			} else {
				if (sync) gl.deleteSync(sync);
				this.frameId = window.setTimeout(cb, 80);
			}
		};
		this.frameId = window.setTimeout(poll, 5);
	}

	public dispose(): void {
		this.disposed = true;
		cancelAnimationFrame(this.frameId);
		clearTimeout(this.frameId);
		this.resizeObserver.disconnect();
		window.removeEventListener("keydown", this.onKeyDown);
		window.removeEventListener("keyup", this.onKeyUp);
		window.removeEventListener("blur", this.onWindowBlur);
		window.removeEventListener("wheel", this.onWheel);
		document.removeEventListener("visibilitychange", this.onVisibilityChange);
		const dom = this.renderer.domElement;
		dom.removeEventListener("mousedown", this.onMouseDown);
		window.removeEventListener("mousemove", this.onMouseMove);
		window.removeEventListener("mouseup", this.onMouseUp);
		dom.removeEventListener("contextmenu", this.onContextMenu);
		this.sparkPool.dispose();
		for (const d of this.palette.disposables) {
			d.dispose();
		}
		this.renderer.dispose();
		if (dom.parentNode === this.container) {
			this.container.removeChild(dom);
		}
	}
}
