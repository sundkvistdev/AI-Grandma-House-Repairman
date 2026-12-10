import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { HouseLoader } from "./HouseLoader";
import { HouseLoaderTypes } from "./HouseLoaderTypes";

export namespace HouseLayoutTypes {
	export interface BoxCollider {
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
		minZ: number;
		maxZ: number;
		isFrontDoorCollider?: boolean;
	}

	export type RecommendedMountSlot = HouseLoaderTypes.RecommendedMountSlotDef;
	export type GrandmaWaypoint = HouseLoaderTypes.GrandmaWaypointDef;
}

const ACTIVE_HOUSE = HouseLoader.loadHouse("house0");

export const HouseLayout = {
	ACTIVE_HOUSE,
	FLOOR_HEIGHT: ACTIVE_HOUSE.meta.floorHeight,
	PLAYER_EYE_HEIGHT: ACTIVE_HOUSE.meta.playerEyeHeight,
	PLAYER_RADIUS: ACTIVE_HOUSE.meta.playerRadius,

	getHouseBundle(): HouseLoaderTypes.LoadedHouseBundle {
		return ACTIVE_HOUSE;
	},

	getRoomAt(pos: ElectricalCatalogTypes.Vec3): ElectricalCatalogTypes.RoomId {
		for (const room of ACTIVE_HOUSE.meta.rooms) {
			if (
				pos.x >= room.minX &&
				pos.x <= room.maxX &&
				pos.y >= room.minY &&
				pos.y <= room.maxY &&
				pos.z >= room.minZ &&
				pos.z <= room.maxZ
			) {
				return room.id;
			}
		}
		return "exterior";
	},

	getFloorElevationAt(x: number, z: number, currentY: number): number {
		for (const ramp of ACTIVE_HOUSE.meta.stairRamps) {
			if (
				x >= ramp.minX &&
				x <= ramp.maxX &&
				z >= ramp.minZ &&
				z <= ramp.maxZ &&
				currentY >= ramp.minCurrentY &&
				currentY <= ramp.maxCurrentY
			) {
				const t = Math.max(0, Math.min(1, (z - ramp.startZ) / (ramp.endZ - ramp.startZ)));
				return ramp.startY + t * (ramp.endY - ramp.startY);
			}
		}

		for (const zone of ACTIVE_HOUSE.meta.upperFloorZones) {
			if (
				currentY >= (zone.minCurrentY ?? 1.8) &&
				x >= zone.minX &&
				x <= zone.maxX &&
				z >= zone.minZ &&
				z <= zone.maxZ
			) {
				return zone.y;
			}
		}

		for (const zone of ACTIVE_HOUSE.meta.basementFloorZones) {
			if (
				currentY <= (zone.maxCurrentY ?? -1.3) &&
				x >= zone.minX &&
				x <= zone.maxX &&
				z >= zone.minZ &&
				z <= zone.maxZ
			) {
				return zone.y;
			}
		}

		return 0;
	},

	getWallColliders(includeFrontDoor = true): HouseLayoutTypes.BoxCollider[] {
		if (includeFrontDoor) {
			return ACTIVE_HOUSE.geometry.colliders;
		}
		return ACTIVE_HOUSE.geometry.colliders.filter((c) => !c.isFrontDoorCollider);
	},

	resolvePlayerMovement(
		currentPos: ElectricalCatalogTypes.Vec3,
		desiredPos: ElectricalCatalogTypes.Vec3,
		frontDoorOpen = false,
	): ElectricalCatalogTypes.Vec3 {
		const r = HouseLayout.PLAYER_RADIUS;
		const colliders = HouseLayout.getWallColliders(!frontDoorOpen);
		const dxTotal = desiredPos.x - currentPos.x;
		const dzTotal = desiredPos.z - currentPos.z;
		const dist = Math.hypot(dxTotal, dzTotal);
		const steps = Math.max(1, Math.ceil(dist / 0.12));

		let posX = currentPos.x;
		let posZ = currentPos.z;
		let posY = currentPos.y;

		for (let step = 0; step < steps; step++) {
			const stepX = posX + dxTotal / steps;
			const stepZ = posZ + dzTotal / steps;
			const nextY = HouseLayout.getFloorElevationAt(stepX, stepZ, posY);

			let nextX = stepX;
			for (const box of colliders) {
				if (nextY + 1.6 <= box.minY || nextY + 0.3 >= box.maxY) {
					continue;
				}
				if (
					nextX + r > box.minX &&
					nextX - r < box.maxX &&
					posZ + r > box.minZ &&
					posZ - r < box.maxZ
				) {
					if (posX < box.minX) {
						nextX = box.minX - r;
					} else if (posX > box.maxX) {
						nextX = box.maxX + r;
					}
				}
			}

			let nextZ = stepZ;
			for (const box of colliders) {
				if (nextY + 1.6 <= box.minY || nextY + 0.3 >= box.maxY) {
					continue;
				}
				if (
					nextX + r > box.minX &&
					nextX - r < box.maxX &&
					nextZ + r > box.minZ &&
					nextZ - r < box.maxZ
				) {
					if (posZ < box.minZ) {
						nextZ = box.minZ - r;
					} else if (posZ > box.maxZ) {
						nextZ = box.maxZ + r;
					}
				}
			}

			posX = nextX;
			posZ = nextZ;
			posY = HouseLayout.getFloorElevationAt(posX, posZ, posY);
		}

		return {
			x: posX,
			y: posY,
			z: posZ,
		};
	},

	getRecommendedMountSlots(): HouseLayoutTypes.RecommendedMountSlot[] {
		return ACTIVE_HOUSE.meta.recommendedSlots;
	},

	getGrandmaTourWaypoints(): HouseLayoutTypes.GrandmaWaypoint[] {
		return ACTIVE_HOUSE.meta.grandmaWaypoints;
	},
};
