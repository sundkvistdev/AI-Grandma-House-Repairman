import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";

export namespace CheatCodeEngineTypes {
	export interface TeleportTarget {
		room: ElectricalCatalogTypes.RoomId;
		position: ElectricalCatalogTypes.Vec3;
		yaw: number;
		pitch: number;
	}

	export interface CheatContext {
		cash: number;
		godMode: boolean;
		timeOfDay: ElectricalCatalogTypes.TimeOfDayMode;
		inventory: ElectricalCatalogTypes.InventoryItem[];
		fixtures: ElectricalCatalogTypes.PlacedFixture[];
		cables: ElectricalCatalogTypes.PlacedCable[];
	}

	export interface CheatExecutionResult {
		ok: boolean;
		commandNormalized: string;
		message: string;
		cashDelta?: number;
		nextGodMode?: boolean;
		nextTimeOfDay?: ElectricalCatalogTypes.TimeOfDayMode;
		nextInventory?: ElectricalCatalogTypes.InventoryItem[];
		nextFixtures?: ElectricalCatalogTypes.PlacedFixture[];
		nextCables?: ElectricalCatalogTypes.PlacedCable[];
		teleport?: TeleportTarget;
		triggerInstantVictory?: boolean;
	}
}

