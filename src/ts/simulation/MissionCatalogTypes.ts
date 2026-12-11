import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";

export namespace MissionCatalogTypes {
	export type MissionId = string;

	export interface MissionStarterItemDef {
		kind: "switch" | "lamp_base" | "outlet" | "appliance" | "bulb";
		itemId: string;
		quantity: number;
	}

	export interface MissionDefinition {
		missionId: MissionId;
		title: string;
		subtitle: string;
		houseId?: string;
		startingCash: number;
		starterItems?: MissionStarterItemDef[];
		cableMeters?: number;
		cableCrossSectionMm2?: number;
		tasks: ElectricalCatalogTypes.MissionTaskDefinition[];
		isCustom?: boolean;
	}

	export interface MissionListManifest {
		defaultMission: string;
		missions: string[];
	}
}
