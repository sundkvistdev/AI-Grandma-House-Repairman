import { ElectricalCatalog } from "./ElectricalCatalog";
import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { MissionCatalogTypes } from "./MissionCatalogTypes";

import { MissionCatalog } from "./MissionCatalog";

export const InventoryManager = {
	createStarterInventory(
		missionIdOrDef: MissionCatalogTypes.MissionId | MissionCatalogTypes.MissionDefinition = "mission0",
	): ElectricalCatalogTypes.InventoryItem[] {
		const missionDef =
			typeof missionIdOrDef === "string"
				? MissionCatalog.getById(missionIdOrDef)
				: missionIdOrDef;

		if (missionDef?.starterItems && missionDef.starterItems.length > 0) {
			const items: ElectricalCatalogTypes.InventoryItem[] = [];
			missionDef.starterItems.forEach((st, idx) => {
				let label = st.itemId;
				if (st.kind === "switch") {
					label = ElectricalCatalog.SWITCHES[st.itemId]?.name ?? st.itemId;
				} else if (st.kind === "lamp_base") {
					label = ElectricalCatalog.LAMP_BASES[st.itemId]?.name ?? st.itemId;
				} else if (st.kind === "outlet") {
					label = ElectricalCatalog.OUTLETS[st.itemId]?.name ?? st.itemId;
				} else if (st.kind === "appliance") {
					label = ElectricalCatalog.APPLIANCES[st.itemId]?.name ?? st.itemId;
				} else if (st.kind === "bulb") {
					label = ElectricalCatalog.BULBS[st.itemId]?.name ?? st.itemId;
				}
				items.push({
					uid: `inv_custom_${idx}_${st.itemId}`,
					kind: st.kind,
					itemId: st.itemId,
					label,
					quantity: st.quantity,
					wear: 0,
				});
			});
			const cableMm2 = missionDef.cableCrossSectionMm2 ?? 2.5;
			const cableSpec = ElectricalCatalog.buildCableSpec({
				coreCount: 3,
				insulationThicknessMm: cableMm2 >= 2.5 ? 1.2 : 0.8,
				crossSectionMm2: cableMm2,
				material: "copper",
			});
			items.push({
				uid: `inv_custom_cable_${cableSpec.id}`,
				kind: "cable",
				itemId: cableSpec.id,
				label: cableSpec.name,
				quantity: missionDef.cableMeters ?? 20,
				wear: 0,
				cableSpec,
			});
			return items;
		}

		const missionId = typeof missionIdOrDef === "string" ? missionIdOrDef : missionIdOrDef.missionId;
		if (missionId === "mission1") {
			const heavyCable = ElectricalCatalog.buildCableSpec({
				coreCount: 3,
				insulationThicknessMm: 1.2,
				crossSectionMm2: 2.5,
				material: "copper",
			});
			return [
				{
					uid: "inv_outlet_single_starter",
					kind: "outlet",
					itemId: "outlet_single",
					label: ElectricalCatalog.OUTLETS.outlet_single.name,
					quantity: 1,
					wear: 0,
				},
				{
					uid: "inv_radiator_starter",
					kind: "appliance",
					itemId: "radiator_electric",
					label: ElectricalCatalog.APPLIANCES.radiator_electric.name,
					quantity: 1,
					wear: 0,
				},
				{
					uid: "inv_cable_heavy_starter",
					kind: "cable",
					itemId: heavyCable.id,
					label: heavyCable.name,
					quantity: 22,
					wear: 0,
					cableSpec: heavyCable,
				},
			];
		}

		const standardCable = ElectricalCatalog.buildCableSpec({
			coreCount: 3,
			insulationThicknessMm: 0.8,
			crossSectionMm2: 1.5,
			material: "copper",
		});
		return [
			{
				uid: "inv_sw_type1_starter",
				kind: "switch",
				itemId: "type1",
				label: ElectricalCatalog.SWITCHES.type1.name,
				quantity: 1,
				wear: 0,
			},
			{
				uid: "inv_lamp_plastic_starter",
				kind: "lamp_base",
				itemId: "fixed_plastic",
				label: ElectricalCatalog.LAMP_BASES.fixed_plastic.name,
				quantity: 1,
				wear: 0,
			},
			{
				uid: "inv_bulb_60w_starter",
				kind: "bulb",
				itemId: "incandescent_60",
				label: ElectricalCatalog.BULBS.incandescent_60.name,
				quantity: 1,
				wear: 0,
			},
			{
				uid: "inv_cable_starter",
				kind: "cable",
				itemId: standardCable.id,
				label: standardCable.name,
				quantity: 18,
				wear: 0,
				cableSpec: standardCable,
			},
		];
	},

	/**
	 * Adds an item to inventory.
	 * Crucial rule: worn bulbs (wear > 0) and lids bound to a fixture are NEVER stacked!
	 */
	addItem(
		items: ElectricalCatalogTypes.InventoryItem[],
		incoming: Omit<ElectricalCatalogTypes.InventoryItem, "uid">,
		uidFactory: () => string,
	): ElectricalCatalogTypes.InventoryItem[] {
		const next = items.map((i) => ({ ...i }));
		const canStack =
			incoming.kind !== "lid" &&
			!(incoming.kind === "bulb" && incoming.wear > 0);

		if (canStack) {
			const existing = next.find(
				(it) =>
					it.kind === incoming.kind &&
					it.itemId === incoming.itemId &&
					it.wear === 0 &&
					(incoming.kind !== "cable" || it.cableSpec?.id === incoming.cableSpec?.id),
			);
			if (existing) {
				existing.quantity += incoming.quantity;
				return next;
			}
		}

		next.push({
			...incoming,
			uid: uidFactory(),
		});
		return next;
	},

	consumeOne(
		items: ElectricalCatalogTypes.InventoryItem[],
		uid: string,
	): { items: ElectricalCatalogTypes.InventoryItem[]; consumed: ElectricalCatalogTypes.InventoryItem | null } {
		const next: ElectricalCatalogTypes.InventoryItem[] = [];
		let consumed: ElectricalCatalogTypes.InventoryItem | null = null;
		for (const item of items) {
			if (item.uid === uid && !consumed) {
				consumed = { ...item, quantity: 1 };
				if (item.quantity > 1) {
					next.push({ ...item, quantity: item.quantity - 1 });
				}
			} else {
				next.push({ ...item });
			}
		}
		return { items: next, consumed };
	},

	consumeCableMeters(
		items: ElectricalCatalogTypes.InventoryItem[],
		uid: string,
		meters: number,
	): { items: ElectricalCatalogTypes.InventoryItem[]; ok: boolean } {
		const needed = Math.ceil(meters);
		const target = items.find((i) => i.uid === uid && i.kind === "cable");
		if (!target || target.quantity < needed) {
			return { items, ok: false };
		}
		const next: ElectricalCatalogTypes.InventoryItem[] = [];
		for (const item of items) {
			if (item.uid === uid) {
				const rem = item.quantity - needed;
				if (rem > 0) {
					next.push({ ...item, quantity: rem });
				}
			} else {
				next.push({ ...item });
			}
		}
		return { items: next, ok: true };
	},
};

