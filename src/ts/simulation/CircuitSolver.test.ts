import test from "node:test";
import assert from "node:assert/strict";
import mission0Data from "../../json/mission0_tasks.json";
import mission1Data from "../../json/mission1_tasks.json";
import { ElectricalCatalog } from "./ElectricalCatalog";
import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { CircuitSolver } from "./CircuitSolver";
import { InventoryManager } from "./InventoryManager";
import { HouseLayout } from "./HouseLayout";
import { WireColorConventions } from "./WireColorConventions";
import { PartCatalogLoader } from "./PartCatalogLoader";
import { GrandmaPathfinder } from "./GrandmaPathfinder";
import { SaveGameManager } from "./SaveGameManager";
import { SaveGameManagerTypes } from "./SaveGameManagerTypes";
import { CheatCodeEngine } from "./CheatCodeEngine";
import { MissionCatalog } from "./MissionCatalog";
import { HouseLoader } from "./HouseLoader";
import { DeveloperContentStore } from "./DeveloperContentStore";
import { PartSubpartUtils } from "./PartSubpartUtils";
import { GraphicsSettings } from "./GraphicsSettings";
import { KeybindManager } from "../input/KeybindManager";
import { EditorLayerUtils } from "../editor/EditorLayerUtils";
import { RotationDegreesUtils } from "./RotationDegreesUtils";
import { RoutineSystem } from "./RoutineSystem";

function makeFixture(
	partial: Partial<ElectricalCatalogTypes.PlacedFixture> & {
		id: string;
		kind: "breaker" | "switch" | "lamp" | "outlet" | "appliance";
		subType: string;
	},
): ElectricalCatalogTypes.PlacedFixture {
	return {
		room: "vestibule",
		position: { x: 0, y: 1.35, z: 4 },
		normal: { x: 0, y: 0, z: -1 },
		coverRemoved: false,
		leftRockerOn: false,
		rightRockerOn: false,
		installedBulb: null,
		exploded: false,
		charred: false,
		...partial,
	};
}

function makeCable(
	id: string,
	startId: string,
	endId: string,
	connections: Record<string, string>,
	lengthMeters = 5,
	crossSectionMm2 = 1.5,
	material: ElectricalCatalogTypes.ConductorMaterialId = "copper",
): ElectricalCatalogTypes.PlacedCable {
	const spec = ElectricalCatalog.buildCableSpec({
		coreCount: 3,
		insulationThicknessMm: 0.8,
		crossSectionMm2,
		material,
	});
	const r = ElectricalCatalog.computeCoreResistanceOhm(spec, lengthMeters);
	return {
		id,
		spec,
		points: [
			{ x: 0, y: 0, z: 0 },
			{ x: lengthMeters, y: 0, z: 0 },
		],
		lengthMeters,
		resistancePerCoreOhm: r,
		start: { fixtureId: startId },
		end: { fixtureId: endId },
		coreConnections: connections,
		cores: [],
		melted: false,
	};
}

test("cable resistance per core follows R = rho * L / A", () => {
	const spec = ElectricalCatalog.buildCableSpec({
		coreCount: 3,
		insulationThicknessMm: 0.8,
		crossSectionMm2: 1.5,
		material: "copper",
	});
	const resistance = ElectricalCatalog.computeCoreResistanceOhm(spec, 10);
	assert.ok(Math.abs(resistance - (0.0172 * 10) / 1.5) < 1e-6);
});

test("single-pole Type 1 switch energizes 60W bulb with accurate current and voltage", () => {
	const breaker = makeFixture({ id: "brk", kind: "breaker", subType: "main" });
	const sw = makeFixture({ id: "sw1", kind: "switch", subType: "type1", leftRockerOn: true });
	const lamp = makeFixture({
		id: "lamp1",
		kind: "lamp",
		subType: "fixed_plastic",
		installedBulb: { bulbType: "incandescent_60", wear: 0, burnedOut: false, warmupProgress: 1 },
	});

	const c1 = makeCable("c1", "brk", "sw1", {
		"brk:0": "L_MAIN",
		"sw1:0": "L_IN",
	});
	const c2 = makeCable("c2", "sw1", "lamp1", {
		"sw1:0": "L_OUT",
		"lamp1:0": "L",
	});
	const c3 = makeCable("c3", "brk", "lamp1", {
		"brk:1": "N_MAIN",
		"lamp1:1": "N",
	});

	const onResult = CircuitSolver.solve([breaker, sw, lamp], [c1, c2, c3], true);
	assert.equal(onResult.shortCircuitDetected, false);
	assert.equal(onResult.lamps.lamp1.lit, true);
	assert.ok(onResult.lamps.lamp1.terminalVoltageDiffV > 228);
	assert.ok(onResult.lamps.lamp1.currentA > 0.25 && onResult.lamps.lamp1.currentA < 0.27);
	assert.ok(c2.cores[0].voltageV > 228 && c2.cores[0].currentA > 0.25);

	sw.leftRockerOn = false;
	const offResult = CircuitSolver.solve([breaker, sw, lamp], [c1, c2, c3], true);
	assert.equal(offResult.lamps.lamp1.lit, false);
	assert.equal(offResult.lamps.lamp1.currentA, 0);
});

test("dead short L to N triggers shortCircuitDetected", () => {
	const breaker = makeFixture({ id: "brk", kind: "breaker", subType: "main" });
	const sw = makeFixture({ id: "sw1", kind: "switch", subType: "type1", leftRockerOn: true });
	const shortCable = makeCable("c_short", "brk", "sw1", {
		"brk:0": "L_MAIN",
		"sw1:0": "L_IN",
		"brk:1": "N_MAIN",
		"sw1:1": "L_OUT",
	});

	const res = CircuitSolver.solve([breaker, sw], [shortCable], true);
	assert.equal(res.shortCircuitDetected, true);
	assert.equal(res.breakerTripped, true);
});

test("wiring live to brass lamp PE chassis creates shock hazard", () => {
	const breaker = makeFixture({ id: "brk", kind: "breaker", subType: "main" });
	const lamp = makeFixture({
		id: "lamp_brass",
		kind: "lamp",
		subType: "fixed_brass",
		room: "lobby",
	});
	const badCable = makeCable("c_bad", "brk", "lamp_brass", {
		"brk:0": "L_MAIN",
		"lamp_brass:0": "PE",
	});

	const res = CircuitSolver.solve([breaker, lamp], [badCable], true);
	assert.equal(res.lamps.lamp_brass.shockHazard, true);
	assert.ok(res.lamps.lamp_brass.chassisVoltageV > 220);
});

test("two Type 6 SPDT switches implement true 2-way stairwell toggling in mission0", () => {
	const tasks = mission0Data.tasks as ElectricalCatalogTypes.MissionTaskDefinition[];
	const stairTask = tasks.find((t) => t.id === "task_stairwell")!;

	const brk = makeFixture({ id: "brk", kind: "breaker", subType: "main", room: "vestibule" });
	const swA = makeFixture({ id: "swA", kind: "switch", subType: "type6", room: "stairwell" });
	const swB = makeFixture({ id: "swB", kind: "switch", subType: "type6", room: "stairwell" });
	const lamp = makeFixture({
		id: "lampS",
		kind: "lamp",
		subType: "coiled_cord",
		room: "stairwell",
		installedBulb: { bulbType: "led_9", wear: 0, burnedOut: false, warmupProgress: 1 },
	});

	const cFeed = makeCable("c1", "brk", "swA", {
		"brk:0": "L_MAIN",
		"swA:0": "COM",
	});
	const cTrav = makeCable("c2", "swA", "swB", {
		"swA:0": "L1",
		"swB:0": "L1",
		"swA:1": "L2",
		"swB:1": "L2",
	});
	const cReturn = makeCable("c3", "swB", "lampS", {
		"swB:0": "COM",
		"lampS:0": "L",
	});
	const cNeut = makeCable("c4", "brk", "lampS", {
		"brk:1": "N_MAIN",
		"lampS:1": "N",
	});

	const statuses = CircuitSolver.evaluateMissionTasks(
		[stairTask],
		[brk, swA, swB, lamp],
		[cFeed, cTrav, cReturn, cNeut],
		false,
	);
	assert.equal(statuses[0].completed, true);

	// Break one traveler: 2-way toggle check must fail!
	delete cTrav.coreConnections["swB:1"];
	const brokenStatuses = CircuitSolver.evaluateMissionTasks(
		[stairTask],
		[brk, swA, swB, lamp],
		[cFeed, cTrav, cReturn, cNeut],
		false,
	);
	assert.equal(brokenStatuses[0].completed, false);
});

test("worn bulbs are NOT stackable in inventory while fresh bulbs stack", () => {
	let seq = 0;
	const nextUid = () => `uid_${++seq}`;
	let inv: ElectricalCatalogTypes.InventoryItem[] = [];

	inv = InventoryManager.addItem(
		inv,
		{ kind: "bulb", itemId: "incandescent_60", label: "60W", quantity: 1, wear: 0 },
		nextUid,
	);
	inv = InventoryManager.addItem(
		inv,
		{ kind: "bulb", itemId: "incandescent_60", label: "60W", quantity: 1, wear: 0 },
		nextUid,
	);
	assert.equal(inv.length, 1);
	assert.equal(inv[0].quantity, 2);

	inv = InventoryManager.addItem(
		inv,
		{ kind: "bulb", itemId: "incandescent_60", label: "60W (Used)", quantity: 1, wear: 18 },
		nextUid,
	);
	inv = InventoryManager.addItem(
		inv,
		{ kind: "bulb", itemId: "incandescent_60", label: "60W (Used)", quantity: 1, wear: 18 },
		nextUid,
	);
	assert.equal(inv.length, 3);
	assert.equal(inv[1].quantity, 1);
	assert.equal(inv[2].quantity, 1);
});

test("player collision keeps player inside house and supports stairs & basement", () => {
	const spawn = { x: 0, y: 0, z: 5.6 };
	const movedForward = HouseLayout.resolvePlayerMovement(spawn, { x: 0, y: 0, z: 3.4 });
	assert.ok(Math.abs(movedForward.z - 3.4) < 1e-6);

	// Try walking through exterior front wall at z = 7.0
	const blocked = HouseLayout.resolvePlayerMovement(spawn, { x: 0, y: 0, z: 8.0 });
	assert.ok(blocked.z < 7.0);

	// Walk mid-stairs up to second floor
	const stairPos = HouseLayout.resolvePlayerMovement({ x: 3.0, y: 0, z: 1.5 }, { x: 3.0, y: 0, z: 0 });
	assert.ok(Math.abs(stairPos.y - 1.5) < 0.05);

	// Kitchen, bathroom, basement, and upstairs bedroom room bounds exist
	assert.equal(HouseLayout.getRoomAt({ x: -6.5, y: 1.2, z: 0 }), "kitchen");
	assert.equal(HouseLayout.getRoomAt({ x: -3.0, y: 1.2, z: -5.0 }), "bathroom");
	assert.equal(HouseLayout.getRoomAt({ x: 0, y: -2.0, z: -5.0 }), "basement");
	assert.equal(HouseLayout.getRoomAt({ x: -2.0, y: 4.0, z: -2.5 }), "bedroom");
});

test("cable routing snaps to level horizontal and plumb vertical runs and preserves cable tags", () => {
	const prev = { x: -2.888, y: 1.48, z: 4.0 };
	const levelHit = ElectricalCatalog.snapCableRoutePoint(
		prev,
		{ x: -2.91, y: 1.62, z: 5.2 },
		{ x: 1, y: 0, z: 0 },
	);
	assert.equal(levelHit.snapMode, "LEVEL");
	assert.equal(levelHit.point.y, prev.y);

	const plumbHit = ElectricalCatalog.snapCableRoutePoint(
		prev,
		{ x: -2.91, y: 2.65, z: 4.12 },
		{ x: 1, y: 0, z: 0 },
	);
	assert.equal(plumbHit.snapMode, "PLUMB");
	assert.equal(plumbHit.point.x, prev.x);
	assert.equal(plumbHit.point.z, prev.z);

	const taggedCable = makeCable("c_tag", "brk", "sw1", { "brk:0": "L_MAIN", "sw1:0": "L_IN" });
	taggedCable.tag = "Vestibule Switch Feed";
	const brk = makeFixture({ id: "brk", kind: "breaker", subType: "main" });
	const sw = makeFixture({ id: "sw1", kind: "switch", subType: "type1" });
	const res = CircuitSolver.solve([brk, sw], [taggedCable], true);
	assert.equal(res.switches.sw1.livePresent, true);
	assert.equal(taggedCable.tag, "Vestibule Switch Feed");
});

test("core-to-core splice inside switch passes Neutral cleanly and getNodeVoltage reads terminal & core voltages", () => {
	const brk = makeFixture({ id: "brk", kind: "breaker", subType: "main" });
	const sw = makeFixture({
		id: "sw1",
		kind: "switch",
		subType: "type1",
		leftRockerOn: true,
		internalConnections: [{ from: "core:c_feed:1", to: "core:c_load:1" }],
	});
	const lamp = makeFixture({
		id: "lamp1",
		kind: "lamp",
		subType: "fixed_plastic",
		installedBulb: { bulbType: "incandescent_60", wear: 0, burnedOut: false, warmupProgress: 1 },
	});

	// Feed cable brings L (core 0) and N (core 1) into switch box
	const cFeed = makeCable("c_feed", "brk", "sw1", {
		"brk:0": "L_MAIN",
		"brk:1": "N_MAIN",
		"sw1:0": "L_IN",
	});
	// Load cable leaves switch box to lamp: L from L_OUT, N from direct core splice in sw1!
	const cLoad = makeCable("c_load", "sw1", "lamp1", {
		"sw1:0": "L_OUT",
		"lamp1:0": "L",
		"lamp1:1": "N",
	});

	const res = CircuitSolver.solve([brk, sw, lamp], [cFeed, cLoad], true);
	assert.equal(res.lamps.lamp1.lit, true);
	assert.ok(CircuitSolver.getNodeVoltage(res, "sw1", "term:L_IN") > 228);
	assert.ok(CircuitSolver.getNodeVoltage(res, "sw1", "core:c_feed:0") > 228);
	assert.ok(CircuitSolver.getNodeVoltage(res, "sw1", "core:c_feed:1") < 2);
});

test("directory-based JSON part library & wire color conventions load properly", () => {
	const lib = PartCatalogLoader.loadFromPartList();
	assert.ok(lib.breakerMeta !== null);
	assert.equal(Object.keys(lib.switches).length, 4);
	assert.equal(Object.keys(lib.lampBases).length, 6);
	assert.equal(Object.keys(lib.outlets).length, 2);
	assert.equal(Object.keys(lib.appliances).length, 2);
	assert.equal(Object.keys(lib.bulbs).length, 5);
	assert.equal(lib.partPathsScanned.every((p) => p.endsWith(".part.json")), true);

	// Non-.part.json paths must be skipped when scanning partlist
	const filtered = PartCatalogLoader.loadFromPartList(["type1/type1_geometry.json", "type1/type1.part.json"]);
	assert.deepEqual(filtered.partPathsScanned, ["type1/type1.part.json"]);

	const presets = WireColorConventions.getPresets();
	assert.equal(presets.length, 4);
	const altPurple = WireColorConventions.getCoreSwatch("alt_purple", 5, 2);
	assert.equal(altPurple.role, "L3");
	assert.equal(altPurple.label, "Purple");
});

test("Grandma multi-floor A* pathfinder routes cleanly without phasing through walls", () => {
	const meta = HouseLayout.getHouseBundle().meta;
	const wps = HouseLayout.getGrandmaTourWaypoints();
	assert.ok(wps.length >= 4);

	// From front door exterior spawn -> vestibule entry -> lobby -> stairs -> upstairs bedroom
	let prev = meta.grandmaDoorSpawn.doorEntryPoint;
	for (const wp of wps) {
		const path = GrandmaPathfinder.findPath(prev, wp.position);
		assert.ok(path.length >= 2, `Path to ${wp.id} failed`);
		for (let i = 1; i < path.length; i++) {
			assert.equal(
				GrandmaPathfinder.isSegmentClear(path[i - 1], path[i]),
				true,
				`Wall intersection on path to ${wp.id} segment ${i}`,
			);
		}
		prev = wp.position;
	}
	assert.ok(prev.y >= 2.8, "Grandma tour ends upstairs in bedroom");
});

test("grounded outlets verify true PE earth continuity and mission1 evaluates outlet, radiator, and boiler", () => {
	const tasks = mission1Data.tasks as ElectricalCatalogTypes.MissionTaskDefinition[];
	const brk = makeFixture({ id: "brk", kind: "breaker", subType: "main", room: "vestibule", leftRockerOn: true });
	const kitchenOut = makeFixture({ id: "out_k", kind: "outlet", subType: "outlet_single", room: "kitchen" });
	const bedRad = makeFixture({
		id: "rad_b",
		kind: "appliance",
		subType: "radiator_electric",
		room: "bedroom",
		leftRockerOn: true,
	});
	const baseBoiler = makeFixture({
		id: "boil_b",
		kind: "appliance",
		subType: "boiler_water",
		room: "basement",
		leftRockerOn: true,
	});

	// Wire outlet with L & N only (missing PE_MAIN -> PE bond)
	const cOutUnbonded = makeCable(
		"c_out",
		"brk",
		"out_k",
		{
			"brk:0": "L_MAIN",
			"out_k:0": "L",
			"brk:1": "N_MAIN",
			"out_k:1": "N",
		},
		6,
		2.5,
	);
	const simNoPe = CircuitSolver.solve([brk, kitchenOut], [cOutUnbonded], true);
	assert.equal(simNoPe.outlets.out_k.energized, true);
	assert.equal(simNoPe.outlets.out_k.peProperlyGrounded, false);

	// Undersized 0.5mm² alloy cable on 3000W boiler (~13A) must trigger wire_melt hazard
	const cBoilerThin = makeCable(
		"c_boil_thin",
		"brk",
		"boil_b",
		{
			"brk:0": "L_MAIN",
			"boil_b:0": "L",
			"brk:1": "N_MAIN",
			"boil_b:1": "N",
			"brk:2": "PE_MAIN",
			"boil_b:2": "PE",
		},
		8,
		0.5,
		"tinned_alloy",
	);
	const simThin = CircuitSolver.solve([brk, baseBoiler], [cBoilerThin], true);
	assert.equal(simThin.appliances.boil_b.heatingActive, true);
	assert.ok(simThin.hazards.some((h) => h.kind === "wire_melt"));

	// Proper 2.5mm² copper cables with PE_MAIN earth bonding for all three Mission 1 circuits
	const cOut = makeCable(
		"c_out_ok",
		"brk",
		"out_k",
		{
			"brk:0": "L_MAIN",
			"out_k:0": "L",
			"brk:1": "N_MAIN",
			"out_k:1": "N",
			"brk:2": "PE_MAIN",
			"out_k:2": "PE",
		},
		6,
		2.5,
	);
	const cRad = makeCable(
		"c_rad_ok",
		"brk",
		"rad_b",
		{
			"brk:0": "L_MAIN",
			"rad_b:0": "L",
			"brk:1": "N_MAIN",
			"rad_b:1": "N",
			"brk:2": "PE_MAIN",
			"rad_b:2": "PE",
		},
		10,
		2.5,
	);
	const cBoil = makeCable(
		"c_boil_ok",
		"brk",
		"boil_b",
		{
			"brk:0": "L_MAIN",
			"boil_b:0": "L",
			"brk:1": "N_MAIN",
			"boil_b:1": "N",
			"brk:2": "PE_MAIN",
			"boil_b:2": "PE",
		},
		8,
		2.5,
	);

	const fullSim = CircuitSolver.solve([brk, kitchenOut, bedRad, baseBoiler], [cOut, cRad, cBoil], true);
	assert.equal(fullSim.outlets.out_k.peProperlyGrounded, true);
	assert.ok(fullSim.appliances.rad_b.powerW > 1800 && fullSim.appliances.rad_b.heatingActive);
	assert.ok(fullSim.appliances.boil_b.powerW > 2700 && fullSim.appliances.boil_b.heatingActive);
	assert.equal(fullSim.hazards.length, 0);

	const statuses = CircuitSolver.evaluateMissionTasks(
		tasks,
		[brk, kitchenOut, bedRad, baseBoiler],
		[cOut, cRad, cBoil],
		true,
	);
	assert.equal(statuses.every((s) => s.completed), true);
});

test("SaveGameManager round-trips multi-slot saves using injected storage adapter", () => {
	const map = new Map<string, string>();
	const storage: SaveGameManagerTypes.StorageAdapter = {
		getItem: (k) => map.get(k) ?? null,
		setItem: (k, v) => map.set(k, v),
		removeItem: (k) => map.delete(k),
	};

	const brk = makeFixture({ id: "brk", kind: "breaker", subType: "main" });
	const saved = SaveGameManager.saveToSlot(
		"slot1",
		{
			label: "Bedroom Progress",
			missionId: "mission1",
			cash: 550,
			elapsedSec: 94,
			tool: "hammer",
			selectedInventoryUid: null,
			timeOfDay: "night",
			headlampOn: true,
			godMode: false,
			grandmaPassed: false,
			inventory: [],
			fixtures: [brk],
			cables: [],
			playerPose: {
				position: { x: -1.8, y: 3.0, z: -1.6 },
				yaw: 3.14,
				pitch: -0.1,
				room: "bedroom",
			},
		},
		storage,
	);
	assert.ok(saved !== null);

	const loaded = SaveGameManager.loadFromSlot("slot1", storage);
	assert.ok(loaded !== null);
	assert.equal(loaded.missionId, "mission1");
	assert.equal(loaded.cash, 550);
	assert.equal(loaded.playerPose.room, "bedroom");

	const slots = SaveGameManager.listSlots(storage);
	assert.equal(slots.length, 4);
	assert.equal(slots.find((s) => s.slotId === "slot1")?.save?.label, "Bedroom Progress");
	assert.equal(slots.find((s) => s.slotId === "slot2")?.save, null);

	SaveGameManager.deleteSlot("slot1", storage);
	assert.equal(SaveGameManager.loadFromSlot("slot1", storage), null);
});

test("CheatCodeEngine executes cash, part spawning, godmode, teleport, cover repair, and invalid codes", () => {
	const brk = makeFixture({ id: "brk", kind: "breaker", subType: "main", coverRemoved: true, leftRockerOn: false });
	const baseCtx = {
		cash: 100,
		godMode: false,
		timeOfDay: "night" as const,
		inventory: [],
		fixtures: [brk],
		cables: [],
	};

	const cashRes = CheatCodeEngine.execute("MOTHERLODE", baseCtx);
	assert.equal(cashRes.ok, true);
	assert.equal(cashRes.cashDelta, 1000);

	const giveAll = CheatCodeEngine.execute("GIVEALL", baseCtx, (p) => `${p}_1`);
	assert.equal(giveAll.ok, true);
	assert.ok(giveAll.nextInventory?.some((i) => i.itemId === "outlet_single"));
	assert.ok(giveAll.nextInventory?.some((i) => i.itemId === "radiator_electric"));
	assert.ok(giveAll.nextInventory?.some((i) => i.itemId === "boiler_water"));

	const godRes = CheatCodeEngine.execute("godmode", baseCtx);
	assert.equal(godRes.ok, true);
	assert.equal(godRes.nextGodMode, true);

	const tpRes = CheatCodeEngine.execute("TP basement", baseCtx);
	assert.equal(tpRes.ok, true);
	assert.equal(tpRes.teleport?.room, "basement");
	assert.equal(tpRes.teleport?.position.y, -3.0);

	const fixRes = CheatCodeEngine.execute("FIXCOVERS", baseCtx);
	assert.equal(fixRes.ok, true);
	assert.equal(fixRes.nextFixtures?.[0].coverRemoved, false);

	const repairRes = CheatCodeEngine.execute("REPAIRALL", baseCtx);
	assert.equal(repairRes.ok, true);
	assert.equal(repairRes.nextFixtures?.[0].leftRockerOn, true);

	const badRes = CheatCodeEngine.execute("NOTAREALCODE", baseCtx);
	assert.equal(badRes.ok, false);
});

test("Update 3.0 modular *list.json manifests, custom parts/houses/missions, and catalog reload work end-to-end", () => {
	const missions = MissionCatalog.getAll();
	assert.ok(missions.some((m) => m.missionId === "mission0"));
	assert.ok(missions.some((m) => m.missionId === "mission1"));

	const houses = HouseLoader.listHouseIds();
	assert.ok(houses.includes("house0"));

	DeveloperContentStore.clearAllCustomContent();
	DeveloperContentStore.saveCustomPart(
		{
			id: "led_integrated_spot",
			kind: "lamp_base",
			name: "Integrated 18W LED Spot",
			description: "Built-in directional LED lamp without screw-in bulb.",
			price: 38,
			lidName: "LED Trim Ring",
			isConductiveChassis: false,
			terminals: [
				{ id: "L", label: "L (Switched)", roleHint: "live", uiX: 110, uiY: 110 },
				{ id: "N", label: "N (Neutral)", roleHint: "neutral", uiX: 250, uiY: 110 },
			],
			geometryFile: "led_integrated_spot_geometry.json",
		},
		{
			hitboxSize: [0.22, 0.22, 0.16],
			terminalPostMode: "ring",
			elements: [{ role: "base", shape: "cylinder", material: "steelBrushed", pos: [0, 0, 0.02] }],
			subparts: [
				{
					type: "subpart",
					template: "light_source",
					pos: [0, 0, 0.08],
					signalBindingIn: "voltage",
					templateArgs: {
						lightType: "spot",
						watts: 18,
						ratedVoltage: 230,
						dimThresholdV: 85,
						useInstalledBulb: false,
						flareEnabled: true,
					},
				},
			],
		},
	);

	ElectricalCatalog.reloadRegistry();
	assert.ok(ElectricalCatalog.LAMP_BASES.led_integrated_spot !== undefined);

	// Integrated LED spot emits light & passes task without requiring removable screw-in bulb!
	const brk = makeFixture({ id: "brk", kind: "breaker", subType: "main", room: "vestibule", leftRockerOn: true });
	const sw = makeFixture({ id: "sw1", kind: "switch", subType: "type1", room: "lobby", leftRockerOn: true });
	const spot = makeFixture({ id: "spot1", kind: "lamp", subType: "led_integrated_spot", room: "lobby" });
	const c1 = makeCable("c1", "brk", "sw1", { "brk:0": "L_MAIN", "sw1:0": "L_IN" });
	const c2 = makeCable("c2", "sw1", "spot1", { "sw1:0": "L_OUT", "spot1:0": "L" });
	const c3 = makeCable("c3", "brk", "spot1", { "brk:1": "N_MAIN", "spot1:1": "N" });

	const sim = CircuitSolver.solve([brk, sw, spot], [c1, c2, c3], true);
	assert.equal(sim.lamps.spot1.lit, true);
	assert.ok(sim.lamps.spot1.powerW > 16 && sim.lamps.spot1.powerW < 20);
	assert.ok(PartSubpartUtils.computeSignalDimFactor(230, 230, 85) === 1);
	assert.ok(PartSubpartUtils.computeSignalDimFactor(60, 230, 85) === 0);
	assert.ok(PartSubpartUtils.computeSignalDimFactor(150, 230, 85) > 0.3);

	const taskStatuses = CircuitSolver.evaluateMissionTasks(
		[
			{
				id: "t_led",
				room: "lobby",
				title: "Integrated LED Test",
				description: "Test integrated spot",
				requiredLampTypes: ["led_integrated_spot"],
			},
		],
		[brk, sw, spot],
		[c1, c2, c3],
		false,
	);
	assert.equal(taskStatuses[0].completed, true);

	DeveloperContentStore.clearAllCustomContent();
	ElectricalCatalog.reloadRegistry();
});

test("Update 3.0 oriented colliders, placed appliance colliders, and editable NavMesh A* work accurately", () => {
	const baseHouse = HouseLayout.getHouseBundle();
	const customHouse = structuredClone(baseHouse);
	customHouse.meta.id = "test_col_house";
	customHouse.geometry.colliders.push({
		id: "rot_table",
		minX: -0.8,
		maxX: 0.8,
		minY: 0,
		maxY: 1.2,
		minZ: -0.25,
		maxZ: 0.25,
		rotY: Math.PI / 4,
		enabled: true,
	});
	HouseLayout.setActiveHouse("test_col_house", customHouse);

	// Oriented collider around origin blocks player walking through center
	const pushed = HouseLayout.resolvePlayerMovement(
		{ x: 0, y: 0, z: 1.0 },
		{ x: 0, y: 0, z: 0 },
		false,
	);
	assert.ok(Math.hypot(pushed.x, pushed.z) > 0.25);

	// Disabled collider should not block
	customHouse.geometry.colliders[customHouse.geometry.colliders.length - 1].enabled = false;
	HouseLayout.setActiveHouse("test_col_house", customHouse);
	const passThrough = HouseLayout.resolvePlayerMovement(
		{ x: 0, y: 0, z: 1.0 },
		{ x: 0, y: 0, z: 0 },
		false,
	);
	assert.ok(Math.abs(passThrough.z) < 0.05);

	// Placed appliance dynamic collider generation
	const boiler = makeFixture({
		id: "boil_dyn",
		kind: "appliance",
		subType: "boiler_water",
		position: { x: 1.5, y: 0.9, z: 1.5 },
		normal: { x: 0, y: 0, z: -1 },
	});
	const dynCols = HouseLayout.buildPlacedFixtureColliders([boiler]);
	assert.equal(dynCols.length, 1);

	// Rebuild colliders & generate NavMesh on house0
	HouseLayout.setActiveHouse("house0");
	const house0 = HouseLayout.getHouseBundle();
	const autoCols = HouseLayout.rebuildCollidersFromGeometry(house0.geometry);
	assert.ok(autoCols.length > 10);

	const generatedNav = GrandmaPathfinder.generateNavMeshFromBundle(house0);
	assert.ok(generatedNav.nodes.length > 20);
	assert.ok(generatedNav.edges.length > 20);

	// Test explicit custom NavMesh graph A* traversal
	const explicitHouse = structuredClone(house0);
	explicitHouse.meta.navMesh = {
		nodes: [
			{ id: "n0", x: 0, y: 0, z: 6, floorTag: "ground" },
			{ id: "n1", x: 0, y: 0, z: 3, floorTag: "ground" },
			{ id: "n2", x: 2, y: 0, z: 3, floorTag: "ground" },
		],
		edges: [
			{ a: "n0", b: "n1" },
			{ a: "n1", b: "n2" },
		],
	};
	HouseLayout.setActiveHouse("house0", explicitHouse);
	GrandmaPathfinder.invalidateCache();
	const navPath = GrandmaPathfinder.findPath({ x: 0, y: 0, z: 6 }, { x: 2, y: 0, z: 3 });
	assert.ok(navPath.length >= 2);
	HouseLayout.setActiveHouse("house0");
	GrandmaPathfinder.invalidateCache();
});

test("GraphicsSettings presets configure bloom, flares, shadows, and clamp safe bounds", () => {
	const low = GraphicsSettings.fromPreset("low");
	assert.equal(low.bloomEnabled, false);
	assert.equal(low.flaresEnabled, false);
	assert.equal(low.shadowsEnabled, false);

	const high = GraphicsSettings.fromPreset("high");
	assert.equal(high.bloomEnabled, true);
	assert.equal(high.flaresEnabled, true);
	assert.equal(high.shadowMapSize, 1024);
	assert.ok(high.bloomStrength > 0 && high.bloomStrength <= 0.35);
});

test("KeybindManager enforces single active group, multi-layer priority precedence, and rebinding", () => {
	KeybindManager.resetAllDefaults();

	// Single active group check
	KeybindManager.setActiveGroup("house_editor");
	assert.equal(KeybindManager.getActiveGroupId(), "house_editor");
	KeybindManager.setActiveGroup("part_editor");
	assert.equal(KeybindManager.getActiveGroupId(), "part_editor");

	// In part_editor, Space is bound to part_toggle_power; in house_editor it is unbound
	const fakeSpace = {
		code: "Space",
		shiftKey: false,
		ctrlKey: false,
		metaKey: false,
		altKey: false,
		target: null,
	} as unknown as KeyboardEvent;
	assert.equal(KeybindManager.resolveEvent(fakeSpace)?.binding.action, "part_toggle_power");
	KeybindManager.setActiveGroup("house_editor");
	assert.equal(KeybindManager.resolveEvent(fakeSpace), null);

	// Priority precedence across simultaneous layers in house_editor:
	// editor_actions (priority 40) binds KeyS -> mode_scale
	// When editor_fly_cam (priority 60) is enabled, KeyS -> fly_back MUST precede mode_scale!
	const fakeS = {
		code: "KeyS",
		shiftKey: false,
		ctrlKey: false,
		metaKey: false,
		altKey: false,
		target: null,
	} as unknown as KeyboardEvent;
	KeybindManager.setRuntimeLayerEnabled("editor_fly_cam", false);
	assert.equal(KeybindManager.resolveEvent(fakeS)?.binding.action, "mode_scale");

	KeybindManager.setRuntimeLayerEnabled("editor_fly_cam", true);
	const flyRes = KeybindManager.resolveEvent(fakeS);
	assert.equal(flyRes?.layer.id, "editor_fly_cam");
	assert.equal(flyRes?.binding.action, "fly_back");

	// Disabling editor_transform_lock (80) yields KeyX back, re-enabling restores priority 80
	const fakeX = {
		code: "KeyX",
		shiftKey: false,
		ctrlKey: false,
		metaKey: false,
		altKey: false,
		target: null,
	} as unknown as KeyboardEvent;
	assert.equal(KeybindManager.resolveEvent(fakeX)?.binding.action, "axis_lock_x");
	KeybindManager.setLayerEnabled("editor_transform_lock", false);
	assert.equal(KeybindManager.resolveEvent(fakeX), null);
	KeybindManager.setLayerEnabled("editor_transform_lock", true);
	assert.equal(KeybindManager.resolveEvent(fakeX)?.binding.action, "axis_lock_x");

	// Rebind + reset
	KeybindManager.rebindAction("ed_focus", "KeyH", { shift: true });
	const fakeShiftH = {
		code: "KeyH",
		shiftKey: true,
		ctrlKey: false,
		metaKey: false,
		altKey: false,
		target: null,
	} as unknown as KeyboardEvent;
	assert.equal(KeybindManager.resolveEvent(fakeShiftH)?.binding.action, "focus_selection");
	KeybindManager.resetAllDefaults();
	assert.equal(KeybindManager.getPrimaryBindingForAction("focus_selection", "house_editor")?.code, "KeyF");
	KeybindManager.setActiveGroup("gameplay");
});

test("EditorLayerUtils handles layer creation, ID renaming migration, deletion, and selection limits", () => {
	let layers = EditorLayerUtils.ensureHouseLayers(undefined);
	assert.ok(layers.some((l) => l.id === "structure"));

	const created = EditorLayerUtils.createLayer(layers, "custom_fx", "Custom FX");
	layers = created.nextLayers;
	assert.equal(created.created.id, "custom_fx");

	let assignedIds = ["custom_fx", "structure", "custom_fx"];
	const renamed = EditorLayerUtils.updateLayer(
		layers,
		"custom_fx",
		{ id: "lighting_fx" },
		(oldId, newId) => {
			assignedIds = assignedIds.map((id) => (id === oldId ? newId : id));
		},
	);
	assert.equal(renamed.resolvedId, "lighting_fx");
	layers = renamed.nextLayers;
	assert.deepEqual(assignedIds, ["lighting_fx", "structure", "lighting_fx"]);

	// Hidden or locked layer prevents selection
	layers = EditorLayerUtils.updateLayer(layers, "lighting_fx", { visible: false }).nextLayers;
	assert.equal(EditorLayerUtils.isItemSelectable("lighting_fx", layers, "structure", false), false);
	layers = EditorLayerUtils.updateLayer(layers, "lighting_fx", { visible: true, locked: true }).nextLayers;
	assert.equal(EditorLayerUtils.isItemSelectable("lighting_fx", layers, "lighting_fx", true), false);
	layers = EditorLayerUtils.updateLayer(layers, "lighting_fx", { locked: false }).nextLayers;

	// Limit selection to active layer rejects non-active layer items
	assert.equal(EditorLayerUtils.isItemSelectable("structure", layers, "lighting_fx", true), false);
	assert.equal(EditorLayerUtils.isItemSelectable("lighting_fx", layers, "lighting_fx", true), true);

	const deleted = EditorLayerUtils.deleteLayer(layers, "lighting_fx", (oldId, fbId) => {
		assignedIds = assignedIds.map((id) => (id === oldId ? fbId : id));
	});
	layers = deleted.nextLayers;
	assert.ok(!layers.some((l) => l.id === "lighting_fx"));
	assert.ok(deleted.fallbackId.length > 0);
	assert.ok(assignedIds.every((id) => id !== "lighting_fx"));
});

test("RotationDegreesUtils resolves 3-axis degree and legacy radian fallbacks accurately", () => {
	assert.deepEqual(RotationDegreesUtils.resolveEulerDegrees([45, -90, 15]), [45, -90, 15]);
	assert.deepEqual(
		RotationDegreesUtils.resolveEulerDegrees(undefined, [Math.PI / 2, -Math.PI, 0]),
		[90, -180, 0],
	);
	assert.deepEqual(
		RotationDegreesUtils.resolveEulerDegrees(undefined, undefined, Math.PI / 4),
		[0, 45, 0],
	);
	const rads = RotationDegreesUtils.resolveEulerRadians([90, 180, -45]);
	assert.ok(Math.abs(rads[0] - Math.PI / 2) < 1e-5);
	assert.ok(Math.abs(rads[1] - Math.PI) < 1e-5);
	assert.ok(Math.abs(rads[2] + Math.PI / 4) < 1e-5);
});

test("HouseLayout resolves rotated OBB rooms, element collider components, and nested part colliders", () => {
	const baseHouse = HouseLayout.getHouseBundle();
	const customHouse = structuredClone(baseHouse);
	customHouse.meta.id = "test_room_comp_house";
	customHouse.meta.rooms = [
		{
			id: "diag_room",
			label: "Diagonal Studio",
			minX: -2,
			maxX: 2,
			minY: 0,
			maxY: 3,
			minZ: -1,
			maxZ: 1,
			rotDeg: [0, 45, 0],
		},
	];
	customHouse.geometry.furnishings.push({
		id: "desk_with_comp",
		size: [1.0, 0.8, 0.6],
		pos: [0, 0.4, 0],
		rotDeg: [0, 0, 0],
		material: "trimWood",
		collider: {
			enabled: true,
			offset: [0, 0, 0],
			size: [1.2, 1.0, 0.8],
		},
	});
	HouseLayout.setActiveHouse("test_room_comp_house", customHouse);

	// Diagonal point (1.4, 1.0, -1.4) lies inside the 45°-rotated 4x2 box (long local X axis)!
	assert.equal(HouseLayout.getRoomAt({ x: 1.4, y: 1.0, z: -1.4 }), "diag_room");
	// Whereas unrotated bounding box would misclassify (-2.5, 1, 2.5) if axis-aligned — check outside rotated Z face:
	assert.equal(HouseLayout.getRoomAt({ x: 1.6, y: 1.0, z: 1.6 }), "exterior");

	// Element collider component adds to wall/furnishing colliders
	const allCols = HouseLayout.getWallColliders();
	assert.ok(allCols.some((c) => c.id === "comp_col_desk_with_comp"));

	// Verify nested "empty" pivot + "collider" subpart + "interactable" metadata extraction
	DeveloperContentStore.clearAllCustomContent();
	DeveloperContentStore.saveCustomPart(
		{
			id: "nested_pivot_unit",
			kind: "appliance",
			name: "Nested Pivot Control Unit",
			description: "Test nested hierarchy & collider subpart",
			price: 55,
			lidName: "Panel",
			interactable: {
				enabled: true,
				label: "Toggle Control Hinge",
				outlineColor: "#ffffff",
				routineId: "sample_door_toggle",
			},
			terminals: [
				{ id: "L", label: "L", roleHint: "live", uiX: 100, uiY: 120 },
				{ id: "N", label: "N", roleHint: "neutral", uiX: 240, uiY: 120 },
			],
			geometryFile: "nested_pivot_unit_geometry.json",
		},
		{
			hitboxSize: [0.3, 0.3, 0.2],
			terminalPostMode: "linear",
			colliders: [{ id: "explicit_base_col", pos: [0, 0, 0.05], size: [0.28, 0.28, 0.16], enabled: true }],
			elements: [{ role: "base", shape: "box", material: "steelBrushed", pos: [0, 0, 0.02], size: [0.24, 0.24, 0.04] }],
			subparts: [
				{
					id: "hinge_empty",
					type: "subpart",
					template: "empty",
					pos: [-0.1, 0, 0.05],
					rotDeg: [0, 30, 0],
					children: [
						{
							id: "door_col",
							type: "subpart",
							template: "collider",
							pos: [0.1, 0, 0.02],
							rotDeg: [0, 15, 0],
							templateArgs: { size: [0.2, 0.2, 0.08], colliderEnabled: true },
						},
					],
				},
			],
		},
	);
	ElectricalCatalog.reloadRegistry();

	const meta = ElectricalCatalog.PART_REGISTRY.partMetas?.nested_pivot_unit;
	assert.ok(meta, "Expected partMetas.nested_pivot_unit to exist");
	const geo = ElectricalCatalog.PART_REGISTRY.applianceGeometries.nested_pivot_unit;
	const cols = PartSubpartUtils.collectPartColliderComponents(geo);
	assert.equal(cols.length, 2);
	assert.ok(Math.abs(cols[1].pos[0] - 0) < 1e-6);
	assert.deepEqual(cols[1].rotDeg, [0, 15, 0]);

	const interactInfo = PartSubpartUtils.extractPartInteractableInfo(meta, geo);
	assert.equal(interactInfo?.enabled, true);
	assert.equal(interactInfo?.label, "Toggle Control Hinge");

	const placed = makeFixture({
		id: "pivot_fx_1",
		kind: "appliance",
		subType: "nested_pivot_unit",
		position: { x: 0, y: 1.2, z: 0 },
		normal: { x: 0, y: 0, z: 1 },
	});
	const dynCols = HouseLayout.buildPlacedFixtureColliders([placed]);
	assert.equal(dynCols.length, 2);

	DeveloperContentStore.clearAllCustomContent();
	ElectricalCatalog.reloadRegistry();
	HouseLayout.setActiveHouse("house0");
});

test("RoutineSystem executes JSON subroutines: rotate_object (degrees), if, call_subroutine, context_message, and hint", () => {
	const rotated: Array<{ targetId: string; rotDeg: [number, number, number]; mode: string }> = [];
	const contextMessages: Array<{ title: string; message: string }> = [];
	const hints: Array<{ message: string; timeoutSec: number }> = [];

	const rs = new RoutineSystem({
		rotateObject: (targetId, rotDeg, mode) => rotated.push({ targetId, rotDeg, mode }),
		onContextMessage: (m) => contextMessages.push({ title: m.title, message: m.message }),
		onHint: (h) => hints.push({ message: h.message, timeoutSec: h.timeoutSec }),
	});

	assert.ok(rs.listRoutines().some((r) => r.id === "sample_door_toggle"));
	assert.ok(rs.listRoutines().some((r) => r.id === "safety_notice"));

	// First execution: sample_door_open undefined/false -> opens to [0, 85, 0] and emits hint
	const res1 = rs.executeRoutine("sample_door_toggle");
	assert.equal(res1.ok, true);
	assert.equal(rs.getSignal("sample_door_open"), true);
	assert.deepEqual(rotated[rotated.length - 1], {
		targetId: "door_pivot",
		rotDeg: [0, 85, 0],
		mode: "set",
	});
	assert.ok(hints.some((h) => h.timeoutSec === 3.0));

	// Second execution: sample_door_open == true -> closes back to [0, 0, 0]
	const res2 = rs.executeRoutine("sample_door_toggle");
	assert.equal(res2.ok, true);
	assert.equal(rs.getSignal("sample_door_open"), false);
	assert.deepEqual(rotated[rotated.length - 1], {
		targetId: "door_pivot",
		rotDeg: [0, 0, 0],
		mode: "set",
	});

	// Notice routine triggers blocking context_message + transient hint
	const resNotice = rs.executeRoutine("safety_notice");
	assert.equal(resNotice.ok, true);
	assert.equal(contextMessages.length, 1);
	assert.equal(contextMessages[0].title, "Apprentice Safety Briefing");
	assert.ok(hints.some((h) => h.timeoutSec === 4.0));
});





