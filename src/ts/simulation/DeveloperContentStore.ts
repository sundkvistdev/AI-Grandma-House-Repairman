import { DeveloperContentStoreTypes } from "./DeveloperContentStoreTypes";
import { HouseLoaderTypes } from "./HouseLoaderTypes";
import { MissionCatalogTypes } from "./MissionCatalogTypes";
import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";
import { RoutineSystemTypes } from "./RoutineSystemTypes";

const CUSTOM_CONTENT_KEY = "ghr_developer_custom_content_v1";

function createEmptyBundle(): DeveloperContentStoreTypes.StoredCustomBundle {
	return {
		version: 1,
		parts: {},
		houses: {},
		missions: {},
		routines: {},
	};
}

let inMemoryOverride: DeveloperContentStoreTypes.StoredCustomBundle | null = null;

export const DeveloperContentStore = {
	loadBundle(): DeveloperContentStoreTypes.StoredCustomBundle {
		if (inMemoryOverride) {
			return inMemoryOverride;
		}
		try {
			if (typeof window !== "undefined" && window.localStorage) {
				const raw = window.localStorage.getItem(CUSTOM_CONTENT_KEY);
				if (raw) {
					const parsed = JSON.parse(raw) as Partial<DeveloperContentStoreTypes.StoredCustomBundle>;
					return {
						version: 1,
						parts: parsed.parts ?? {},
						houses: parsed.houses ?? {},
						missions: parsed.missions ?? {},
						routines: parsed.routines ?? {},
					};
				}
			}
		} catch {
			// Fall back to empty bundle
		}
		return createEmptyBundle();
	},

	saveBundle(bundle: DeveloperContentStoreTypes.StoredCustomBundle): void {
		inMemoryOverride = bundle;
		try {
			if (typeof window !== "undefined" && window.localStorage) {
				window.localStorage.setItem(CUSTOM_CONTENT_KEY, JSON.stringify(bundle));
			}
		} catch {
			// Ignore quota issues
		}
	},

	setInMemoryBundle(bundle: DeveloperContentStoreTypes.StoredCustomBundle | null): void {
		inMemoryOverride = bundle;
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

	getSummary(): DeveloperContentStoreTypes.ExportSummary {
		const b = DeveloperContentStore.loadBundle();
		return {
			partCount: Object.keys(b.parts).length,
			houseCount: Object.keys(b.houses).length,
			missionCount: Object.keys(b.missions).length,
			routineCount: Object.keys(b.routines ?? {}).length,
		};
	},

	clearAllCustomContent(): void {
		inMemoryOverride = createEmptyBundle();
		try {
			if (typeof window !== "undefined" && window.localStorage) {
				window.localStorage.removeItem(CUSTOM_CONTENT_KEY);
			}
		} catch {
			// Ignore
		}
	},
};
