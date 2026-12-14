import { DeveloperContentStoreTypes } from "./DeveloperContentStoreTypes";
import { HouseLoaderTypes } from "./HouseLoaderTypes";
import { MissionCatalogTypes } from "./MissionCatalogTypes";
import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";
import { RoutineSystemTypes } from "./RoutineSystemTypes";
import { IndexedDbContentStore } from "../storage/IndexedDbContentStore";

const CUSTOM_CONTENT_KEY = "ghr_developer_custom_content_v1";

function createEmptyBundle(): DeveloperContentStoreTypes.StoredCustomBundle {
	return {
		version: 1,
		parts: {},
		houses: {},
		missions: {},
		routines: {},
		bakedObjs: {},
	};
}

function normalizeBundle(
	raw: Partial<DeveloperContentStoreTypes.StoredCustomBundle> | null | undefined,
): DeveloperContentStoreTypes.StoredCustomBundle {
	return {
		version: 1,
		parts: raw?.parts ?? {},
		houses: raw?.houses ?? {},
		missions: raw?.missions ?? {},
		routines: raw?.routines ?? {},
		bakedObjs: raw?.bakedObjs ?? {},
	};
}

let inMemoryOverride: DeveloperContentStoreTypes.StoredCustomBundle | null = null;

function readLegacyLocalStorage(): DeveloperContentStoreTypes.StoredCustomBundle | null {
	try {
		if (typeof window !== "undefined" && window.localStorage) {
			const raw = window.localStorage.getItem(CUSTOM_CONTENT_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as Partial<DeveloperContentStoreTypes.StoredCustomBundle>;
				return normalizeBundle(parsed);
			}
		}
	} catch {
		// Fall back safely
	}
	return null;
}

export const DeveloperContentStore = {
	loadBundle(): DeveloperContentStoreTypes.StoredCustomBundle {
		if (inMemoryOverride) {
			return inMemoryOverride;
		}
		const legacy = readLegacyLocalStorage();
		if (legacy) {
			inMemoryOverride = legacy;
			return legacy;
		}
		return createEmptyBundle();
	},

	saveBundle(bundle: DeveloperContentStoreTypes.StoredCustomBundle): void {
		const normalized = normalizeBundle(bundle);
		inMemoryOverride = normalized;
		// Primary persistent backing: IndexedDB (handles large baked OBJs without 5MB localStorage caps)
		void IndexedDbContentStore.writeBundle(normalized);
		// Lightweight sync mirror to localStorage when size fits comfortably (< 3.5MB)
		try {
			if (typeof window !== "undefined" && window.localStorage) {
				const serialized = JSON.stringify(normalized);
				if (serialized.length < 3_500_000) {
					window.localStorage.setItem(CUSTOM_CONTENT_KEY, serialized);
				}
			}
		} catch {
			// IndexedDB handles large bundles cleanly
		}
	},

	async hydrateFromIndexedDb(): Promise<{ hydrated: boolean; hasContent: boolean }> {
		const idbBundle = await IndexedDbContentStore.readBundle();
		if (idbBundle) {
			inMemoryOverride = normalizeBundle(idbBundle);
			const summary = DeveloperContentStore.getSummary();
			const hasContent =
				summary.partCount + summary.houseCount + summary.missionCount + summary.routineCount > 0;
			return { hydrated: true, hasContent };
		}
		// Migrate legacy localStorage bundle into IndexedDB on first load
		const legacy = readLegacyLocalStorage();
		if (legacy) {
			inMemoryOverride = legacy;
			await IndexedDbContentStore.writeBundle(legacy);
			const summary = DeveloperContentStore.getSummary();
			const hasContent =
				summary.partCount + summary.houseCount + summary.missionCount + summary.routineCount > 0;
			return { hydrated: true, hasContent };
		}
		return { hydrated: true, hasContent: false };
	},

	setInMemoryBundle(bundle: DeveloperContentStoreTypes.StoredCustomBundle | null): void {
		inMemoryOverride = bundle ? normalizeBundle(bundle) : null;
	},

	saveCustomPart(
		meta: PartCatalogLoaderTypes.PartMetadataFile,
		geometry:
			| PartCatalogLoaderTypes.FixtureGeometryDefinition
			| PartCatalogLoaderTypes.BulbGeometryDefinition,
	): void {
		const bundle = DeveloperContentStore.loadBundle();
		bundle.parts[meta.id] = {
			meta: { ...meta, isCustom: true },
			geometry: structuredClone(geometry),
		};
		DeveloperContentStore.saveBundle(bundle);
	},

	deleteCustomPart(partId: string): void {
		const bundle = DeveloperContentStore.loadBundle();
		delete bundle.parts[partId];
		DeveloperContentStore.saveBundle(bundle);
	},

	saveCustomHouse(houseBundle: HouseLoaderTypes.LoadedHouseBundle): void {
		const bundle = DeveloperContentStore.loadBundle();
		bundle.houses[houseBundle.meta.id] = {
			meta: structuredClone({ ...houseBundle.meta, isCustom: true }),
			geometry: structuredClone(houseBundle.geometry),
		};
		DeveloperContentStore.saveBundle(bundle);
	},

	deleteCustomHouse(houseId: string): void {
		const bundle = DeveloperContentStore.loadBundle();
		delete bundle.houses[houseId];
		DeveloperContentStore.saveBundle(bundle);
	},

	saveCustomMission(mission: MissionCatalogTypes.MissionDefinition): void {
		const bundle = DeveloperContentStore.loadBundle();
		bundle.missions[mission.missionId] = structuredClone({ ...mission, isCustom: true });
		DeveloperContentStore.saveBundle(bundle);
	},

	deleteCustomMission(missionId: string): void {
		const bundle = DeveloperContentStore.loadBundle();
		delete bundle.missions[missionId];
		DeveloperContentStore.saveBundle(bundle);
	},

	saveCustomRoutine(routine: RoutineSystemTypes.SubroutineDefinition): void {
		const bundle = DeveloperContentStore.loadBundle();
		if (!bundle.routines) {
			bundle.routines = {};
		}
		bundle.routines[routine.id] = structuredClone({ ...routine, isCustom: true });
		DeveloperContentStore.saveBundle(bundle);
	},

	deleteCustomRoutine(routineId: string): void {
		const bundle = DeveloperContentStore.loadBundle();
		if (bundle.routines) {
			delete bundle.routines[routineId];
			DeveloperContentStore.saveBundle(bundle);
		}
	},

	saveBakedObj(key: string, objData: string): void {
		const bundle = DeveloperContentStore.loadBundle();
		if (!bundle.bakedObjs) {
			bundle.bakedObjs = {};
		}
		bundle.bakedObjs[key] = objData;
		DeveloperContentStore.saveBundle(bundle);
	},

	getSummary(): DeveloperContentStoreTypes.ExportSummary {
		const b = DeveloperContentStore.loadBundle();
		return {
			partCount: Object.keys(b.parts).length,
			houseCount: Object.keys(b.houses).length,
			missionCount: Object.keys(b.missions).length,
			routineCount: Object.keys(b.routines ?? {}).length,
			bakedObjCount: Object.keys(b.bakedObjs ?? {}).length,
		};
	},

	clearAllCustomContent(): void {
		inMemoryOverride = createEmptyBundle();
		void IndexedDbContentStore.clearBundle();
		try {
			if (typeof window !== "undefined" && window.localStorage) {
				window.localStorage.removeItem(CUSTOM_CONTENT_KEY);
			}
		} catch {
			// Ignore
		}
	},
};
