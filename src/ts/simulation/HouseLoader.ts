import { HouseLoaderTypes } from "./HouseLoaderTypes";
import { JsonAssetDiscovery } from "./JsonAssetDiscovery";
import { DeveloperContentStore } from "./DeveloperContentStore";

interface HouseListManifest {
	houses: string[];
	defaultHouse: string;
}

export const HouseLoader = {
	getDefaultHouseId(): string {
		const manifest = JsonAssetDiscovery.readJson<HouseListManifest>("houses/houselist.json");
		return manifest?.defaultHouse ?? "house0";
	},

	listHouseIds(): string[] {
		const manifest = JsonAssetDiscovery.readJson<HouseListManifest>("houses/houselist.json");
		const ids = new Set<string>();
		for (const houseFile of manifest?.houses ?? []) {
			if (!houseFile.endsWith(".house.json")) continue;
			const meta = JsonAssetDiscovery.readJson<HouseLoaderTypes.HouseMetaDefinition>(
				`houses/${houseFile}`,
			);
			if (meta) {
				ids.add(meta.id);
			}
		}
		const custom = DeveloperContentStore.loadBundle();
		for (const id of Object.keys(custom.houses)) {
			ids.add(id);
		}
		return Array.from(ids);
	},

	loadHouse(houseId?: string): HouseLoaderTypes.LoadedHouseBundle {
		const targetId = houseId ?? HouseLoader.getDefaultHouseId();
		const custom = DeveloperContentStore.loadBundle();
		if (custom.houses[targetId]) {
			return structuredClone(custom.houses[targetId]);
		}

		const manifest = JsonAssetDiscovery.readJson<HouseListManifest>("houses/houselist.json");
		for (const houseFile of manifest?.houses ?? []) {
			if (!houseFile.endsWith(".house.json")) continue;
			const meta = JsonAssetDiscovery.readJson<HouseLoaderTypes.HouseMetaDefinition>(
				`houses/${houseFile}`,
			);
			if (!meta) continue;
			if (meta.id === targetId) {
				const geometry = JsonAssetDiscovery.readJson<HouseLoaderTypes.HouseGeometryDefinition>(
					`houses/${meta.geometryFile}`,
				);
				if (!geometry) {
					throw new Error(`Missing geometry file ${meta.geometryFile} for house ${targetId}`);
				}
				return {
					meta: structuredClone(meta),
					geometry: structuredClone(geometry),
				};
			}
		}
		throw new Error(`House "${targetId}" not listed in houselist.json or custom houses`);
	},
};
