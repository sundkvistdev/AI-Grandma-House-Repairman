import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { HouseLoaderTypes } from "./HouseLoaderTypes";
import { MissionCatalogTypes } from "./MissionCatalogTypes";
import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";

export namespace DeveloperContentStoreTypes {
	export interface StoredCustomPart {
		meta: PartCatalogLoaderTypes.PartMetadataFile;
		geometry:
			| PartCatalogLoaderTypes.FixtureGeometryDefinition
			| PartCatalogLoaderTypes.BulbGeometryDefinition;
	}

	export interface StoredCustomBundle {
		version: number;
		parts: Record<string, StoredCustomPart>;
		houses: Record<string, HouseLoaderTypes.LoadedHouseBundle>;
		missions: Record<string, MissionCatalogTypes.MissionDefinition>;
	}

	export interface ExportSummary {
		partCount: number;
		houseCount: number;
		missionCount: number;
	}
}
