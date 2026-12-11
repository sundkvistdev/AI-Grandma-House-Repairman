import { MissionCatalogTypes } from "./MissionCatalogTypes";
import { JsonAssetDiscovery } from "./JsonAssetDiscovery";
import { DeveloperContentStore } from "./DeveloperContentStore";

function loadBundledMissions(): Record<string, MissionCatalogTypes.MissionDefinition> {
	const manifest = JsonAssetDiscovery.readJson<MissionCatalogTypes.MissionListManifest>("missionlist.json");
	const files = manifest?.missions ?? ["mission0_tasks.json", "mission1_tasks.json"];
	const map: Record<string, MissionCatalogTypes.MissionDefinition> = {};
	for (const file of files) {
		const parsed = JsonAssetDiscovery.readJson<MissionCatalogTypes.MissionDefinition>(file);
		if (parsed && parsed.missionId) {
			map[parsed.missionId] = parsed;
		}
	}
	return map;
}

export const MissionCatalog = {
	getAll(): MissionCatalogTypes.MissionDefinition[] {
		const map = loadBundledMissions();
		const custom = DeveloperContentStore.loadBundle();
		for (const [id, m] of Object.entries(custom.missions)) {
			map[id] = m;
		}
		return Object.values(map);
	},

	getById(id: MissionCatalogTypes.MissionId | string): MissionCatalogTypes.MissionDefinition {
		const all = MissionCatalog.getAll();
		const match = all.find((m) => m.missionId === id);
		if (match) {
			return match;
		}
		return all[0];
	},
};
