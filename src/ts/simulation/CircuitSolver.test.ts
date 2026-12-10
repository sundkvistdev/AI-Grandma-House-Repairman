import test from "node:test";
import assert from "node:assert/strict";
import mission0Data from "../../json/mission0_tasks.json";
import { ElectricalCatalog } from "./ElectricalCatalog";
import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { CircuitSolver } from "./CircuitSolver";
import { InventoryManager } from "./InventoryManager";
import { HouseLayout } from "./HouseLayout";
import { WireColorConventions } from "./WireColorConventions";
import { PartCatalogLoader } from "./PartCatalogLoader";
import { GrandmaPathfinder } from "./GrandmaPathfinder";

function makeFixture(
	partial: Partial<ElectricalCatalogTypes.PlacedFixture> & {
		id: string;
		kind: "breaker" | "switch" | "lamp";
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
): ElectricalCatalogTypes.PlacedCable {
	const spec = ElectricalCatalog.buildCableSpec({
		coreCount: 3,
		insulationThicknessMm: 0.8,
		crossSectionMm2,
		material: "copper",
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

