import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { EditorCoreTypes } from "../editor/EditorCoreTypes";

export namespace HouseLoaderTypes {
	export interface InteractableComponentDef {
		enabled: boolean;
		label?: string;
		outlineColor?: string;
		routineId?: string;
	}

	export interface ElementColliderComponentDef {
		enabled: boolean;
		offset?: [number, number, number];
		size?: [number, number, number];
		rotDeg?: [number, number, number];
		isTrigger?: boolean;
	}

	export interface RoomBoundsDef {
		id: ElectricalCatalogTypes.RoomId;
		label?: string;
		layerId?: string;
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
		minZ: number;
		maxZ: number;
		rotDeg?: [number, number, number];
		rotY?: number;
		collider?: ElementColliderComponentDef;
		interactable?: InteractableComponentDef;
		routineId?: string;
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
		kind: "switch" | "lamp" | "outlet" | "appliance";
		label: string;
		layerId?: string;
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

	export interface HouseNavNodeDef {
		id: string;
		x: number;
		y: number;
		z: number;
		floorTag: "ground" | "upper" | "basement" | "stair" | "custom";
	}

	export interface HouseNavEdgeDef {
		a: string;
		b: string;
	}

	export interface HouseNavMeshDef {
		nodes: HouseNavNodeDef[];
		edges: HouseNavEdgeDef[];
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
		navMesh?: HouseNavMeshDef;
		geometryFile: string;
		isCustom?: boolean;
	}

	export interface HouseBoxElement {
		id?: string;
		label?: string;
		layerId?: string;
		size: [number, number, number];
		pos: [number, number, number];
		rotY?: number;
		rot?: [number, number, number];
		rotDeg?: [number, number, number];
		material: string;
		castShadow?: boolean;
		mount?: boolean;
		kind?: string;
		collider?: ElementColliderComponentDef;
		interactable?: InteractableComponentDef;
		routineId?: string;
	}

	export interface HouseWindowDef {
		id?: string;
		label?: string;
		layerId?: string;
		pos: [number, number, number];
		rotY: number;
		rot?: [number, number, number];
		rotDeg?: [number, number, number];
		width?: number;
		height?: number;
		interactable?: InteractableComponentDef;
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
		id?: string;
		label?: string;
		layerId?: string;
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
		minZ: number;
		maxZ: number;
		rotY?: number;
		rotDeg?: [number, number, number];
		enabled?: boolean;
		isFrontDoorCollider?: boolean;
		sourceElementId?: string;
	}

	export interface HousePropPlacementDef {
		id: string;
		partId: string;
		label?: string;
		layerId?: string;
		pos: [number, number, number];
		rotDeg?: [number, number, number];
		scale?: [number, number, number];
		colliderEnabled?: boolean;
		castShadow?: boolean;
		interactable?: InteractableComponentDef;
		routineId?: string;
		/** Optional default signal key/value overrides for subpart lighting/indicators */
		signalOverrides?: Record<string, number | boolean | string>;
	}

	export interface HouseGeometryDefinition {
		layers?: EditorCoreTypes.EditorLayerDef[];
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
			interactable?: InteractableComponentDef;
			routineId?: string;
		};
		furnishings: HouseBoxElement[];
		props?: HousePropPlacementDef[];
		colliders: HouseColliderDef[];
	}

	export interface LoadedHouseBundle {
		meta: HouseMetaDefinition;
		geometry: HouseGeometryDefinition;
	}
}
