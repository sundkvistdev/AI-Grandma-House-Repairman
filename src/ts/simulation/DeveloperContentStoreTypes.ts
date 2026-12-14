import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { HouseLoaderTypes } from "./HouseLoaderTypes";
import { MissionCatalogTypes } from "./MissionCatalogTypes";
import { PartCatalogLoaderTypes } from "./PartCatalogLoaderTypes";
import { RoutineSystemTypes } from "./RoutineSystemTypes";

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
		routines?: Record<string, RoutineSystemTypes.SubroutineDefinition>;
		bakedObjs?: Record<string, string>;
	}

	export interface ExportSummary {
		partCount: number;
		houseCount: number;
		missionCount: number;
		routineCount: number;
		bakedObjCount?: number;
	}
}
