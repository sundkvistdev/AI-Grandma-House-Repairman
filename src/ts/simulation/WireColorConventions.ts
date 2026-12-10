import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";

export interface CoreColorSwatch {
	role: ElectricalCatalogTypes.CoreRole;
	label: string;
	primaryHex: string;
	stripeHex?: string;
}

export interface WireColorConventionPreset {
	id: ElectricalCatalogTypes.WireColorConventionId;
	name: string;
	summary: string;
	slots: Record<ElectricalCatalogTypes.CoreRole, CoreColorSwatch>;
}

const CONVENTIONS: Record<ElectricalCatalogTypes.WireColorConventionId, WireColorConventionPreset> = {
	eu_iec: {
		id: "eu_iec",
		name: "IEC Harmonized (Brown · Black · Gray · Blue · Green-Yellow)",
		summary: "BROWN / BLACK / GRAY / BLUE / GREEN-YELLOW",
		slots: {
			L1: { role: "L1", label: "Brown", primaryHex: "#8c4a1e" },
			L2: { role: "L2", label: "Black", primaryHex: "#1f2329" },
			L3: { role: "L3", label: "Gray", primaryHex: "#7b8494" },
			N: { role: "N", label: "Blue", primaryHex: "#2563eb" },
			E: { role: "E", label: "Green-Yellow", primaryHex: "#22c55e", stripeHex: "#facc15" },
		},
	},
	us_industrial: {
		id: "us_industrial",
		name: "Classic 3-Phase (Black · Brown · White · Light Blue · Green/Green-Yellow)",
		summary: "BLACK / BROWN / WHITE / LIGHTBLUE / GREEN-YELLOW",
		slots: {
			L1: { role: "L1", label: "Black", primaryHex: "#1f2329" },
			L2: { role: "L2", label: "Brown", primaryHex: "#8c4a1e" },
			L3: { role: "L3", label: "White", primaryHex: "#e5e7eb" },
			N: { role: "N", label: "Light Blue", primaryHex: "#38bdf8" },
			E: { role: "E", label: "Green / Green-Yellow", primaryHex: "#16a34a", stripeHex: "#fde047" },
		},
	},
	alt_purple: {
		id: "alt_purple",
		name: "Three-Phase Boy/Alt (Yellow · Green · Purple · Gray · Black)",
		summary: "YELLOW / GREEN / PURPLE / GRAY / BLACK",
		slots: {
			L1: { role: "L1", label: "Yellow", primaryHex: "#eab308" },
			L2: { role: "L2", label: "Green", primaryHex: "#22c55e" },
			L3: { role: "L3", label: "Purple", primaryHex: "#9333ea" },
			N: { role: "N", label: "Gray", primaryHex: "#7b8494" },
			E: { role: "E", label: "Black", primaryHex: "#1f2329" },
		},
	},
	dark_orange: {
		id: "dark_orange",
		name: "Industrial Control (Black · Orange · Purple · Gray · Red)",
		summary: "BLACK / ORANGE / PURPLE / GRAY / RED",
		slots: {
			L1: { role: "L1", label: "Black", primaryHex: "#1f2329" },
			L2: { role: "L2", label: "Orange", primaryHex: "#f97316" },
			L3: { role: "L3", label: "Purple", primaryHex: "#9333ea" },
			N: { role: "N", label: "Gray", primaryHex: "#7b8494" },
			E: { role: "E", label: "Red", primaryHex: "#ef4444" },
		},
	},
};

const STORAGE_KEY = "gm_wire_color_convention";

export const WireColorConventions = {
	ALL_ROLES: ["L1", "L2", "L3", "N", "E"] as ElectricalCatalogTypes.CoreRole[],

	getPresets(): WireColorConventionPreset[] {
		return Object.values(CONVENTIONS);
	},

	getPreset(id: ElectricalCatalogTypes.WireColorConventionId): WireColorConventionPreset {
		return CONVENTIONS[id] ?? CONVENTIONS.eu_iec;
	},

	loadSavedId(): ElectricalCatalogTypes.WireColorConventionId {
		if (typeof window === "undefined") {
			return "eu_iec";
		}
		try {
			const val = window.localStorage.getItem(STORAGE_KEY) as ElectricalCatalogTypes.WireColorConventionId | null;
			if (val && CONVENTIONS[val]) {
				return val;
			}
		} catch {
			// ignore storage failure
		}
		return "eu_iec";
	},

	saveId(id: ElectricalCatalogTypes.WireColorConventionId): void {
		if (typeof window === "undefined") {
			return;
		}
		try {
			window.localStorage.setItem(STORAGE_KEY, id);
		} catch {
			// ignore storage failure
		}
	},

	getRolesForCoreCount(coreCount: 2 | 3 | 4 | 5): ElectricalCatalogTypes.CoreRole[] {
		if (coreCount === 2) return ["L1", "N"];
		if (coreCount === 3) return ["L1", "N", "E"];
		if (coreCount === 4) return ["L1", "L2", "N", "E"];
		return ["L1", "L2", "L3", "N", "E"];
	},

	getCoreSwatch(
		conventionId: ElectricalCatalogTypes.WireColorConventionId,
		coreCount: 2 | 3 | 4 | 5,
		coreIndex: number,
	): CoreColorSwatch {
		const roles = WireColorConventions.getRolesForCoreCount(coreCount);
		const role = roles[coreIndex] ?? WireColorConventions.ALL_ROLES[coreIndex] ?? "E";
		const preset = WireColorConventions.getPreset(conventionId);
		return preset.slots[role];
	},
};
