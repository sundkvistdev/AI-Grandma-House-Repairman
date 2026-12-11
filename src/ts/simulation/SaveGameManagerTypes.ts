import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { MissionCatalogTypes } from "./MissionCatalogTypes";

export namespace SaveGameManagerTypes {
	export type SaveSlotId = "autosave" | "slot1" | "slot2" | "slot3";

	export interface StorageAdapter {
		getItem: (key: string) => string | null;
		setItem: (key: string, value: string) => void;
		removeItem: (key: string) => void;
	}

	export interface SaveGamePayload {
		version: 1;
		slotId: SaveSlotId;
		label: string;
		savedAtIso: string;
		missionId: MissionCatalogTypes.MissionId;
		cash: number;
		elapsedSec: number;
		tool: ElectricalCatalogTypes.ToolMode;
		timeOfDay: ElectricalCatalogTypes.TimeOfDayMode;
		headlampOn: boolean;
		godMode: boolean;
		inventory: ElectricalCatalogTypes.InventoryItem[];
		selectedInventoryUid: string | null;
		fixtures: ElectricalCatalogTypes.PlacedFixture[];
		cables: ElectricalCatalogTypes.PlacedCable[];
		playerPose: {
			position: ElectricalCatalogTypes.Vec3;
			yaw: number;
			pitch: number;
			room: ElectricalCatalogTypes.RoomId;
		};
		grandmaPassed: boolean;
	}

	export interface SaveSlotSummary {
		slotId: SaveSlotId;
		defaultName: string;
		save: SaveGamePayload | null;
	}
}

