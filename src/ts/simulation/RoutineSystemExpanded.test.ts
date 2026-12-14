import test from "node:test";
import assert from "node:assert/strict";
import { RoutineSystem } from "./RoutineSystem";
import { HouseLayout } from "./HouseLayout";
import { ElectricalCatalog } from "./ElectricalCatalog";

test("RoutineSystem executes math_op, read_solver, repeat, string interpolation, and all world/player handlers", () => {
	const log: string[] = [];
	const cashAwarded: number[] = [];
	const sounds: string[] = [];
	const fxList: string[] = [];
	const hints: string[] = [];
	const contextMessages: string[] = [];
	const moved: Array<{ id: string; pos: [number, number, number]; mode: string }> = [];

	const rs = new RoutineSystem({
		querySolver: (query) => {
			if (query === "total_watts") return 1840;
			if (query === "tasks_completed") return 3;
			return 1;
		},
		moveObject: (targetId, pos, mode) => moved.push({ id: targetId, pos, mode }),
		rotateObject: (targetId, rotDeg) => log.push(`rot:${targetId}:${rotDeg.join(",")}`),
		setObjectVisible: (targetId, vis) => log.push(`vis:${targetId}:${vis}`),
		toggleFixtureSwitch: (fid, rocker, state) => log.push(`sw:${fid}:${rocker}:${String(state)}`),
		setBreaker: (on) => log.push(`brk:${on}`),
		setSubpartSignal: (tid, sig, val) => log.push(`sub:${tid}:${sig}=${String(val)}`),
		playSound: (sid) => sounds.push(sid),
		spawnFx: (kind, tid) => fxList.push(`${kind}:${tid ?? ""}`),
		setTimeOfDay: (mode) => log.push(`tod:${mode}`),
		giveCash: (amt) => cashAwarded.push(amt),
		giveItem: (kind, itemId, qty) => log.push(`item:${kind}:${itemId}x${qty}`),
		openUi: (scr) => log.push(`ui:${scr}`),
		startGrandmaInspection: () => log.push("grandma_start"),
		teleportPlayer: (pos) => log.push(`tp:${pos.join(",")}`),
		onHint: (h) => hints.push(h.message),
		onContextMessage: (m) => contextMessages.push(m.message),
	});

	rs.registerInlineRoutine({
		id: "test_expanded_pipeline",
		name: "Expanded Test",
		description: "Exercises all RoutineSystem instructions",
		steps: [
			{ type: "read_solver", query: "total_watts", storeSignal: "w" },
			{ type: "math_op", signal: "w", op: "div", value: 10 },
			{ type: "math_op", signal: "w", op: "add", value: 16 },
			{ type: "math_op", signal: "w", op: "clamp", min: 0, max: 250 },
			{ type: "set_signal", signal: "status_txt", value: "nominal_load" },
			{
				type: "if",
				signal: "status_txt",
				operator: "contains",
				operand: "nominal",
				thenSteps: [
					{ type: "give_cash", amount: 75, reason: "Bonus" },
					{ type: "give_item", kind: "bulb", itemId: "led_9", quantity: 2 },
					{ type: "play_sound", soundId: "switch_click" },
					{ type: "spawn_fx", fxKind: "sparks", targetId: "brk_1" },
					{ type: "move_object", targetId: "drawer_1", pos: [0, 0, 0.3], mode: "add" },
					{ type: "set_object_visible", targetId: "marker_1", visible: false },
					{ type: "set_breaker", on: true },
					{ type: "set_time_of_day", mode: "night" },
					{ type: "open_ui", screen: "shop" },
					{ type: "teleport_player", pos: [1, 0, 4] },
				],
			},
			{
				type: "repeat",
				count: 3,
				steps: [{ type: "toggle_signal", signal: "pulse_flag" }],
			},
			{ type: "hint", message: "Load metric={{w}} status={{status_txt}}", timeoutSec: 2 },
		],
	});

	const res = rs.executeRoutine("test_expanded_pipeline");
	assert.equal(res.ok, true);
	assert.equal(rs.getSignal("w"), 200);
	assert.equal(rs.getSignal("pulse_flag"), true);
	assert.deepEqual(cashAwarded, [75]);
	assert.ok(sounds.includes("switch_click"));
	assert.ok(fxList.includes("sparks:brk_1"));
	assert.equal(moved.length, 1);
	assert.ok(log.includes("item:bulb:led_9x2"));
	assert.ok(log.includes("brk:true"));
	assert.ok(log.includes("tod:night"));
	assert.ok(log.includes("ui:shop"));
	assert.ok(log.includes("tp:1,0,4"));
	assert.equal(hints[0], "Load metric=200 status=nominal_load");
});

test("Built-in JSON routines execute gameplay interactions cleanly", () => {
	const subSignals: Array<{ targetId: string; signal: string; value: unknown }> = [];
	const rotated: Array<{ targetId: string; rotDeg: [number, number, number] }> = [];
	const meterMsgs: string[] = [];

	const rs = new RoutineSystem({
		querySolver: (q) => {
			if (q === "mains_on") return true;
			if (q === "total_watts") return 120;
			if (q === "total_amps") return 0.52;
			if (q === "hazard_count") return 0;
			if (q === "short_circuit") return false;
			return 0;
		},
		rotateObject: (targetId, rotDeg) => rotated.push({ targetId, rotDeg }),
		setSubpartSignal: (targetId, signal, value) => subSignals.push({ targetId, signal, value }),
		onContextMessage: (m) => meterMsgs.push(m.message),
	});

	const ids = rs.listRoutines().map((r) => r.id);
	assert.ok(ids.includes("interact_front_door"));
	assert.ok(ids.includes("interact_street_light"));
	assert.ok(ids.includes("interact_utility_meter"));
	assert.ok(ids.includes("on_shift_start"));
	assert.ok(ids.includes("on_short_circuit"));
	assert.ok(ids.includes("on_breaker_toggle"));
	assert.ok(ids.includes("on_task_completed"));

	// Toggle street light ON then OFF
	rs.setSignal("street_light_on", false);
	rs.executeRoutine("interact_street_light");
	assert.equal(rs.getSignal("street_light_on"), true);
	assert.equal(subSignals[subSignals.length - 1]?.value, true);

	rs.executeRoutine("interact_street_light");
	assert.equal(rs.getSignal("street_light_on"), false);
	assert.equal(subSignals[subSignals.length - 1]?.value, false);

	// Front door opens and closes
	rs.executeRoutine("interact_front_door");
	assert.equal(rs.getSignal("front_door_open"), true);
	assert.deepEqual(rotated[rotated.length - 1], { targetId: "frontDoor", rotDeg: [0, -82, 0] });

	// Utility meter queries solver metrics and displays live telemetry modal
	rs.executeRoutine("interact_utility_meter");
	assert.ok(meterMsgs.some((m) => m.includes("120 W") && m.includes("Main Breaker: ON")));
});

test("Exterior/interior modular props generate active colliders and frontDoor state controls walkthrough", () => {
	assert.ok(ElectricalCatalog.PROPS.pine_tree !== undefined);
	assert.ok(ElectricalCatalog.PROPS.street_light !== undefined);
	assert.ok(ElectricalCatalog.PROPS.utility_meter_box !== undefined);
	assert.ok(ElectricalCatalog.PROPS.mailbox_post !== undefined);
	assert.ok(ElectricalCatalog.PROPS.garden_bench !== undefined);

	HouseLayout.setActiveHouse("house0");
	const cols = HouseLayout.getWallColliders(true);
	assert.ok(cols.some((c) => c.id?.includes("prop_pine_west_front")));
	assert.ok(cols.some((c) => c.id?.includes("prop_street_light")));
	assert.ok(cols.some((c) => c.id?.includes("prop_garden_bench")));

	// Front door closed (frontDoorOpen=false) blocks crossing threshold at z=7.0
	const closedStep = HouseLayout.resolvePlayerMovement(
		{ x: 0, y: 0, z: 6.4 },
		{ x: 0, y: 0, z: 7.8 },
		false,
	);
	assert.ok(closedStep.z < 7.0);

	// Front door open (frontDoorOpen=true) allows stepping outside onto the porch!
	const openStep = HouseLayout.resolvePlayerMovement(
		{ x: 0, y: 0, z: 6.4 },
		{ x: 0, y: 0, z: 7.8 },
		true,
	);
	assert.ok(openStep.z > 7.4);

	// Pine tree trunk at (-10.5, 0, 4.5) blocks walking straight through trunk center
	const treeBlocked = HouseLayout.resolvePlayerMovement(
		{ x: -10.5, y: 0, z: 3.4 },
		{ x: -10.5, y: 0, z: 5.2 },
		true,
	);
	assert.ok(treeBlocked.z < 4.5);
});

test("Part-local subroutine context isolates local signals and resolves @self / @subpart per instance", () => {
	const rotated: Array<{ targetId: string; rotDeg: [number, number, number]; owner?: string; sub?: string }> = [];
	const subpartUpdates: Array<{ targetId: string; signal: string; value: unknown; scopeId?: string }> = [];
	const hints: string[] = [];

	const rs = new RoutineSystem({
		rotateObject: (targetId, rotDeg, _mode, ctx) => {
			rotated.push({
				targetId,
				rotDeg,
				owner: ctx?.partInstanceId,
				sub: ctx?.subpartId,
			});
		},
		setSubpartSignal: (targetId, signal, value, ctx) => {
			subpartUpdates.push({
				targetId,
				signal,
				value,
				scopeId: RoutineSystem.resolveScopeKey(ctx),
			});
		},
		onHint: (h) => hints.push(h.message),
	});

	rs.registerInlineRoutine({
		id: "test_part_local_lamp",
		name: "Part Local Lamp Toggle",
		contextMode: "part_local",
		contextPartId: "street_light",
		defaultSignals: { is_lit: false, clicks: 0 },
		steps: [
			{ type: "toggle_signal", signal: "is_lit" },
			{ type: "math_op", signal: "clicks", op: "add", value: 1 },
			{ type: "math_op", signal: "total_all_clicks", op: "add", value: 1, scope: "global" },
			{ type: "set_subpart_signal", targetId: "@self", signal: "is_lit", value: true },
			{ type: "rotate_object", targetId: "@subpart:door_pivot", rotDeg: [0, 90, 0], mode: "set" },
			{
				type: "hint",
				message: "{{@part}} in {{@room}} lit={{is_lit}} localClicks={{clicks}} globalClicks={{global.total_all_clicks}}",
			},
		],
	});

	const ctxA = {
		partInstanceId: "prop_lamp_a",
		partAssetId: "street_light",
		subpartId: "mantle_switch",
		room: "Yard",
	};
	const ctxB = {
		partInstanceId: "prop_lamp_b",
		partAssetId: "street_light",
		subpartId: "mantle_switch",
		room: "Porch",
	};

	// Trigger lamp A twice and lamp B once
	rs.executeRoutine("test_part_local_lamp", undefined, 0, ctxA);
	rs.executeRoutine("test_part_local_lamp", undefined, 0, ctxB);
	rs.executeRoutine("test_part_local_lamp", undefined, 0, ctxA);

	// Global signal map should NOT contain local is_lit/clicks, only total_all_clicks = 3
	assert.equal(rs.getSignal("is_lit"), undefined);
	assert.equal(rs.getSignal("clicks"), undefined);
	assert.equal(rs.getSignal("total_all_clicks"), 3);

	// Scope A toggled true -> false -> wait: set_subpart_signal also sets local "is_lit" = true when targetId is @self!
	// Wait: let's check clicks for A (=2) vs B (=1)!
	assert.equal(rs.getScopedSignal("part:prop_lamp_a", "clicks"), 2);
	assert.equal(rs.getScopedSignal("part:prop_lamp_b", "clicks"), 1);

	// Verify @self resolved per instance and @subpart:door_pivot kept owner context
	assert.equal(subpartUpdates[0]?.targetId, "prop_lamp_a");
	assert.equal(subpartUpdates[1]?.targetId, "prop_lamp_b");
	assert.equal(rotated[0]?.targetId, "door_pivot");
	assert.equal(rotated[0]?.owner, "prop_lamp_a");
	assert.equal(rotated[1]?.owner, "prop_lamp_b");

	assert.ok(hints[0]?.includes("prop_lamp_a in Yard"));
	assert.ok(hints[1]?.includes("prop_lamp_b in Porch"));
	assert.ok(hints[2]?.includes("localClicks=2 globalClicks=3"));
});
