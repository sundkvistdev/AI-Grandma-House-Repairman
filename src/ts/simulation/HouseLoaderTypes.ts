import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";

export namespace HouseLoaderTypes {
	export interface RoomBoundsDef {
		id: ElectricalCatalogTypes.RoomId;
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
		minZ: number;
		maxZ: number;
	}

	export interface StairRampDef {
		id: string;
		minX: number;
		maxX: number;
		minZ: number;
		maxZ: number;
		startZ: number;
		endZ: number;
		startY: number;
		endY: number;
		minCurrentY: number;
		maxCurrentY: number;
	}

	export interface FloorZoneDef {
		minX: number;
		maxX: number;
		minZ: number;
		maxZ: number;
		y: number;
		minCurrentY?: number;
		maxCurrentY?: number;
	}

	export interface RecommendedMountSlotDef {
		id: string;
		room: ElectricalCatalogTypes.RoomId;
		kind: "switch" | "lamp";
		label: string;
		hintSubType: string;
		position: ElectricalCatalogTypes.Vec3;
		normal: ElectricalCatalogTypes.Vec3;
	}

	export interface GrandmaWaypointDef {
		id: string;
		room: ElectricalCatalogTypes.RoomId;
		position: ElectricalCatalogTypes.Vec3;
		lookTarget: ElectricalCatalogTypes.Vec3;
		reachFixtureRoom?: ElectricalCatalogTypes.RoomId;
		dialogue: string;
	}

	export interface HouseMetaDefinition {
		id: string;
		name: string;
		description: string;
		floorHeight: number;
		playerEyeHeight: number;
		playerRadius: number;
		playerSpawn: ElectricalCatalogTypes.Vec3;
		grandmaBedPose: {
			position: ElectricalCatalogTypes.Vec3;
			rotation: [number, number, number];
		};
		grandmaDoorSpawn: {
			position: ElectricalCatalogTypes.Vec3;
			doorEntryPoint: ElectricalCatalogTypes.Vec3;
		};
		initialBreaker: {
			id: string;
			kind: "breaker";
			subType: string;
			room: ElectricalCatalogTypes.RoomId;
			position: ElectricalCatalogTypes.Vec3;
			normal: ElectricalCatalogTypes.Vec3;
		};
		rooms: RoomBoundsDef[];
		stairRamps: StairRampDef[];
		upperFloorZones: FloorZoneDef[];
		basementFloorZones: FloorZoneDef[];
		recommendedSlots: RecommendedMountSlotDef[];
		grandmaWaypoints: GrandmaWaypointDef[];
		geometryFile: string;
	}

	export interface HouseBoxElement {
		size: [number, number, number];
		pos: [number, number, number];
		material: string;
		castShadow?: boolean;
		mount?: boolean;
		kind?: string;
	}

	export interface HouseWindowDef {
		pos: [number, number, number];
		rotY: number;
	}

	export interface HouseStairVisualDef {
		id: string;
		stepCount: number;
		width: number;
		centerX: number;
		startY: number;
		endY: number;
		startZ: number;
		endZ: number;
		hasRailings: boolean;
		railX: number;
	}

	export interface HouseColliderDef {
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
		minZ: number;
		maxZ: number;
		isFrontDoorCollider?: boolean;
	}

	export interface HouseGeometryDefinition {
		ceilingsAndFloors: HouseBoxElement[];
		walls: HouseBoxElement[];
		windows: HouseWindowDef[];
		stairs: HouseStairVisualDef[];
		upperRailing: HouseBoxElement[];
		frontDoor: {
			hingePos: [number, number, number];
			width: number;
			height: number;
			thickness: number;
		};
		furnishings: HouseBoxElement[];
		colliders: HouseColliderDef[];
	}

	export interface LoadedHouseBundle {
		meta: HouseMetaDefinition;
		geometry: HouseGeometryDefinition;
	}
}
