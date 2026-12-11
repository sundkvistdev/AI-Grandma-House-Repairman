import { CheatCodeEngineTypes } from "./CheatCodeEngineTypes";
import { ElectricalCatalog } from "./ElectricalCatalog";
import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { InventoryManager } from "./InventoryManager";

const TELEPORT_POINTS: Record<
	Exclude<ElectricalCatalogTypes.RoomId, "exterior" | "landing">,
	CheatCodeEngineTypes.TeleportTarget
> = {
	vestibule: { room: "vestibule", position: { x: 0, y: 0, z: 5.5 }, yaw: 0, pitch: -0.05 },
	lobby: { room: "lobby", position: { x: -1.4, y: 0, z: 0.4 }, yaw: 0, pitch: -0.05 },
	kitchen: { room: "kitchen", position: { x: -6.2, y: 0, z: 0.2 }, yaw: 0, pitch: -0.05 },
	bathroom: { room: "bathroom", position: { x: -2.8, y: 0, z: -4.2 }, yaw: 0, pitch: -0.05 },
	basement: { room: "basement", position: { x: 1.5, y: -3.0, z: -4.2 }, yaw: -Math.PI / 2, pitch: -0.05 },
	stairwell: { room: "stairwell", position: { x: 3.1, y: 0, z: 2.2 }, yaw: 0, pitch: -0.05 },
	bedroom: { room: "bedroom", position: { x: -1.8, y: 3.0, z: -1.6 }, yaw: Math.PI, pitch: -0.1 },
};

export const CheatCodeEngine = {
	CHEAT_REFERENCE: [
		{ code: "MOTHERLODE", desc: "Add +$1,000 budget (or CASH 500)" },
		{ code: "GIVEALL", desc: "Add switches, lamps, outlets, radiator, boiler, bulbs & 35m 2.5mm² copper" },
		{ code: "GIVE <part> [qty]", desc: "Add specific part (e.g. GIVE outlet_single, GIVE boiler_water, GIVE radiator_electric)" },
		{ code: "GODMODE", desc: "Toggle 230V electrocution immunity (insulated PPE mode)" },
		{ code: "TP <room>", desc: "Teleport to vestibule, lobby, kitchen, bathroom, basement, stairwell, or bedroom" },
		{ code: "FIXCOVERS", desc: "Screw all open fixture lids/covers back on" },
		{ code: "REPAIRALL", desc: "Restore burned bulbs, melted cables, exploded fixtures & reset MCB ON" },
		{ code: "DAY / NIGHT", desc: "Switch lighting between Dim Day and 3:00 AM Night" },
		{ code: "WIN", desc: "Instant inspection certification override" },
	],

	execute(
		rawInput: string,
		context: CheatCodeEngineTypes.CheatContext,
		uidFactory: (prefix?: string) => string = (p = "cheat") => `${p}_${Math.random().toString(36).slice(2, 8)}`,
	): CheatCodeEngineTypes.CheatExecutionResult {
		const cleaned = rawInput.trim().replace(/^\/+/, "");
		if (!cleaned) {
			return {
				ok: false,
				commandNormalized: "",
				message: "Enter a cheat code or type HELP.",
			};
		}

		const parts = cleaned.split(/\s+/);
		const cmd = parts[0].toUpperCase();
		const arg1 = parts[1]?.toLowerCase() ?? "";
		const arg2 = parts[2] ? Number(parts[2]) : undefined;

		if (cmd === "HELP" || cmd === "?") {
			return {
				ok: true,
				commandNormalized: "HELP",
				message: "Cheats: MOTHERLODE, CASH <amt>, GIVEALL, GIVE <id>, GODMODE, TP <room>, FIXCOVERS, REPAIRALL, DAY, NIGHT, WIN",
			};
		}

		if (cmd === "MOTHERLODE" || cmd === "ROSEBUD") {
			return {
				ok: true,
				commandNormalized: cmd,
				cashDelta: 1000,
				message: "Granted +$1,000.00 apprentice hazard bonus.",
			};
		}

		if (cmd === "CASH") {
			const amt = Number.isFinite(Number(parts[1])) && Number(parts[1]) > 0 ? Number(parts[1]) : 500;
			return {
				ok: true,
				commandNormalized: `CASH ${amt}`,
				cashDelta: amt,
				message: `Added +$${amt.toFixed(0)} to shift budget.`,
			};
		}

		if (cmd === "GODMODE" || cmd === "INSULATED") {
			const next = !context.godMode;
			return {
				ok: true,
				commandNormalized: "GODMODE",
				nextGodMode: next,
				message: next
					? "GODMODE ENABLED: High-voltage rubber PPE active — immune to live-wire electrocution."
					: "GODMODE DISABLED: Standard 230V AC safety hazard active.",
			};
		}

		if (cmd === "DAY") {
			return {
				ok: true,
				commandNormalized: "DAY",
				nextTimeOfDay: "day",
				message: "Switched house time to Dim Overcast Day.",
			};
		}

		if (cmd === "NIGHT") {
			return {
				ok: true,
				commandNormalized: "NIGHT",
				nextTimeOfDay: "night",
				message: "Switched house time to 3:00 AM Night.",
			};
		}

		if (cmd === "FIXCOVERS" || cmd === "CLOSELIDS") {
			return {
				ok: true,
				commandNormalized: "FIXCOVERS",
				nextFixtures: context.fixtures.map((f) => ({ ...f, coverRemoved: false })),
				message: "Secured all open fixture covers and lids.",
			};
		}

		if (cmd === "REPAIRALL") {
			return {
				ok: true,
				commandNormalized: "REPAIRALL",
				nextFixtures: context.fixtures.map((f) => ({
					...f,
					exploded: false,
					charred: false,
					leftRockerOn: f.kind === "breaker" ? true : f.leftRockerOn,
					installedBulb: f.installedBulb
						? { ...f.installedBulb, burnedOut: false, wear: 0, warmupProgress: 1 }
						: null,
				})),
				nextCables: context.cables.map((c) => ({ ...c, melted: false })),
				message: "Repaired all fixtures, bulbs, melted cables, and reset Main Breaker ON.",
			};
		}

		if (cmd === "WIN" || cmd === "PASS") {
			return {
				ok: true,
				commandNormalized: "WIN",
				triggerInstantVictory: true,
				message: "Certified Grandma inspection passed via apprentice override.",
			};
		}

		if (cmd === "TP" || cmd === "GOTO") {
			const target = TELEPORT_POINTS[arg1 as keyof typeof TELEPORT_POINTS];
			if (!target) {
				return {
					ok: false,
					commandNormalized: cleaned.toUpperCase(),
					message: `Unknown room "${arg1}". Try: vestibule, lobby, kitchen, bathroom, basement, stairwell, bedroom.`,
				};
			}
			return {
				ok: true,
				commandNormalized: `TP ${target.room}`,
				teleport: target,
				message: `Teleported to ${target.room}.`,
			};
		}

		if (cmd === "GIVEALL" || cmd === "FULLKIT") {
			let inv = [...context.inventory];
			const add = (item: Omit<ElectricalCatalogTypes.InventoryItem, "uid">) => {
				inv = InventoryManager.addItem(inv, item, () => uidFactory("cht"));
			};

			for (const sw of Object.values(ElectricalCatalog.SWITCHES)) {
				add({ kind: "switch", itemId: sw.id, label: sw.name, quantity: 2, wear: 0 });
			}
			for (const lb of Object.values(ElectricalCatalog.LAMP_BASES)) {
				add({ kind: "lamp_base", itemId: lb.id, label: lb.name, quantity: 1, wear: 0 });
			}
			for (const out of Object.values(ElectricalCatalog.OUTLETS)) {
				add({ kind: "outlet", itemId: out.id, label: out.name, quantity: 2, wear: 0 });
			}
			for (const app of Object.values(ElectricalCatalog.APPLIANCES)) {
				add({ kind: "appliance", itemId: app.id, label: app.name, quantity: 1, wear: 0 });
			}
			for (const bulb of Object.values(ElectricalCatalog.BULBS)) {
				add({ kind: "bulb", itemId: bulb.id, label: bulb.name, quantity: 2, wear: 0 });
			}
			const heavyCu = ElectricalCatalog.buildCableSpec({
				coreCount: 3,
				insulationThicknessMm: 1.2,
				crossSectionMm2: 2.5,
				material: "copper",
			});
			add({
				kind: "cable",
				itemId: heavyCu.id,
				label: heavyCu.name,
				quantity: 35,
				wear: 0,
				cableSpec: heavyCu,
			});

			return {
				ok: true,
				commandNormalized: "GIVEALL",
				nextInventory: inv,
				message: "Stocked inventory with switches, lamps, outlets, radiator, boiler, bulbs, and 35m 2.5mm² copper.",
			};
		}

		if (cmd === "GIVE") {
			const qty = arg2 && Number.isFinite(arg2) && arg2 > 0 ? Math.min(20, Math.round(arg2)) : 1;
			let inv = [...context.inventory];
			const add = (item: Omit<ElectricalCatalogTypes.InventoryItem, "uid">) => {
				inv = InventoryManager.addItem(inv, item, () => uidFactory("cht"));
			};

			if (arg1 === "copper" || arg1 === "cable") {
				const spec = ElectricalCatalog.buildCableSpec({
					coreCount: 3,
					insulationThicknessMm: 1.2,
					crossSectionMm2: 2.5,
					material: "copper",
				});
				const meters = qty === 1 ? 25 : qty;
				add({ kind: "cable", itemId: spec.id, label: spec.name, quantity: meters, wear: 0, cableSpec: spec });
				return { ok: true, commandNormalized: `GIVE copper ${meters}`, nextInventory: inv, message: `Added ${meters}m of ${spec.name}.` };
			}
			const sw = ElectricalCatalog.SWITCHES[arg1 as ElectricalCatalogTypes.SwitchTypeId];
			if (sw) {
				add({ kind: "switch", itemId: sw.id, label: sw.name, quantity: qty, wear: 0 });
				return { ok: true, commandNormalized: `GIVE ${sw.id}`, nextInventory: inv, message: `Added ${qty}x ${sw.name}.` };
			}
			const lb = ElectricalCatalog.LAMP_BASES[arg1 as ElectricalCatalogTypes.LampBaseTypeId];
			if (lb) {
				add({ kind: "lamp_base", itemId: lb.id, label: lb.name, quantity: qty, wear: 0 });
				return { ok: true, commandNormalized: `GIVE ${lb.id}`, nextInventory: inv, message: `Added ${qty}x ${lb.name}.` };
			}
			const out = ElectricalCatalog.OUTLETS[arg1 as ElectricalCatalogTypes.OutletTypeId];
			if (out) {
				add({ kind: "outlet", itemId: out.id, label: out.name, quantity: qty, wear: 0 });
				return { ok: true, commandNormalized: `GIVE ${out.id}`, nextInventory: inv, message: `Added ${qty}x ${out.name}.` };
			}
			const app = ElectricalCatalog.APPLIANCES[arg1 as ElectricalCatalogTypes.ApplianceTypeId];
			if (app) {
				add({ kind: "appliance", itemId: app.id, label: app.name, quantity: qty, wear: 0 });
				return { ok: true, commandNormalized: `GIVE ${app.id}`, nextInventory: inv, message: `Added ${qty}x ${app.name}.` };
			}
			const bulb = ElectricalCatalog.BULBS[arg1 as ElectricalCatalogTypes.BulbTypeId];
			if (bulb) {
				add({ kind: "bulb", itemId: bulb.id, label: bulb.name, quantity: qty, wear: 0 });
				return { ok: true, commandNormalized: `GIVE ${bulb.id}`, nextInventory: inv, message: `Added ${qty}x ${bulb.name}.` };
			}

			return {
				ok: false,
				commandNormalized: cleaned.toUpperCase(),
				message: `Unknown part "${arg1}". Try outlet_single, outlet_double, radiator_electric, boiler_water, type1, copper.`,
			};
		}

		return {
			ok: false,
			commandNormalized: cmd,
			message: `Unknown cheat code "${cmd}". Type HELP for available commands.`,
		};
	},
};

