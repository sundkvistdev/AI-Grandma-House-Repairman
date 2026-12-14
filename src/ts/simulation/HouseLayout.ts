import { ElectricalCatalog } from "./ElectricalCatalog";
import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { HouseLoader } from "./HouseLoader";
import { HouseLoaderTypes } from "./HouseLoaderTypes";
import { PartSubpartUtils } from "./PartSubpartUtils";
import { RotationDegreesUtils } from "./RotationDegreesUtils";

export namespace HouseLayoutTypes {
	export interface BoxCollider {
		id?: string;
		label?: string;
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

	export type RecommendedMountSlot = HouseLoaderTypes.RecommendedMountSlotDef;
	export type GrandmaWaypoint = HouseLoaderTypes.GrandmaWaypointDef;
}

let ACTIVE_HOUSE = HouseLoader.loadHouse();

function resolveColliderPush2D(
	px: number,
	pz: number,
	r: number,
	box: HouseLayoutTypes.BoxCollider,
): { hit: boolean; outX: number; outZ: number } {
	const cx = (box.minX + box.maxX) * 0.5;
	const cz = (box.minZ + box.maxZ) * 0.5;
	const hx = Math.max(0.01, (box.maxX - box.minX) * 0.5);
	const hz = Math.max(0.01, (box.maxZ - box.minZ) * 0.5);
	const rot = RotationDegreesUtils.resolveEulerRadians(box.rotDeg, undefined, box.rotY)[1];

	if (Math.abs(rot) < 1e-4) {
		if (px + r <= box.minX || px - r >= box.maxX || pz + r <= box.minZ || pz - r >= box.maxZ) {
			return { hit: false, outX: px, outZ: pz };
		}
		const penLeft = px + r - box.minX;
		const penRight = box.maxX - (px - r);
		const penTop = pz + r - box.minZ;
		const penBottom = box.maxZ - (pz - r);
		const minPen = Math.min(penLeft, penRight, penTop, penBottom);
		if (minPen === penLeft) return { hit: true, outX: box.minX - r, outZ: pz };
		if (minPen === penRight) return { hit: true, outX: box.maxX + r, outZ: pz };
		if (minPen === penTop) return { hit: true, outX: px, outZ: box.minZ - r };
		return { hit: true, outX: px, outZ: box.maxZ + r };
	}

	const cosR = Math.cos(rot);
	const sinR = Math.sin(rot);
	const dx = px - cx;
	const dz = pz - cz;
	// Inverse of Three.js +Y rotation matrix: local = R_y(-rot) * world_delta
	const lx = dx * cosR - dz * sinR;
	const lz = dx * sinR + dz * cosR;

	if (Math.abs(lx) >= hx + r || Math.abs(lz) >= hz + r) {
		return { hit: false, outX: px, outZ: pz };
	}

	const penX = hx + r - Math.abs(lx);
	const penZ = hz + r - Math.abs(lz);
	let adjLx = lx;
	let adjLz = lz;
	if (penX < penZ) {
		adjLx = lx >= 0 ? hx + r : -(hx + r);
	} else {
		adjLz = lz >= 0 ? hz + r : -(hz + r);
	}

	// Forward Three.js +Y rotation matrix: world = R_y(+rot) * local
	return {
		hit: true,
		outX: cx + (adjLx * cosR + adjLz * sinR),
		outZ: cz + (-adjLx * sinR + adjLz * cosR),
	};
}

function buildElementComponentCollider(
	box: HouseLoaderTypes.HouseBoxElement,
	sourceId: string,
	fallbackLabel: string,
): HouseLayoutTypes.BoxCollider | null {
	const comp = box.collider;
	if (!comp || !comp.enabled || comp.isTrigger) {
		return null;
	}
	const ox = comp.offset?.[0] ?? 0;
	const oy = comp.offset?.[1] ?? 0;
	const oz = comp.offset?.[2] ?? 0;
	const size = comp.size ?? box.size;
	const cx = box.pos[0] + ox;
	const cy = box.pos[1] + oy;
	const cz = box.pos[2] + oz;
	const rotDeg = comp.rotDeg ?? RotationDegreesUtils.resolveEulerDegrees(box.rotDeg, box.rot, box.rotY);

	return {
		id: `comp_col_${sourceId}`,
		label: box.label ?? fallbackLabel,
		minX: Number((cx - size[0] * 0.5).toFixed(3)),
		maxX: Number((cx + size[0] * 0.5).toFixed(3)),
		minY: Number((cy - size[1] * 0.5).toFixed(3)),
		maxY: Number((cy + size[1] * 0.5).toFixed(3)),
		minZ: Number((cz - size[2] * 0.5).toFixed(3)),
		maxZ: Number((cz + size[2] * 0.5).toFixed(3)),
		rotDeg,
		rotY: RotationDegreesUtils.degToRad(rotDeg[1]),
		enabled: true,
		sourceElementId: sourceId,
	};
}

export const HouseLayout = {
	ACTIVE_HOUSE,
	FLOOR_HEIGHT: ACTIVE_HOUSE.meta.floorHeight,
	PLAYER_EYE_HEIGHT: ACTIVE_HOUSE.meta.playerEyeHeight,
	PLAYER_RADIUS: ACTIVE_HOUSE.meta.playerRadius,

	getHouseBundle(): HouseLoaderTypes.LoadedHouseBundle {
		return ACTIVE_HOUSE;
	},

	getActiveHouseId(): string {
		return ACTIVE_HOUSE.meta.id;
	},

	setActiveHouse(
		houseId?: string,
		overrideBundle?: HouseLoaderTypes.LoadedHouseBundle,
	): HouseLoaderTypes.LoadedHouseBundle {
		ACTIVE_HOUSE = overrideBundle
			? structuredClone(overrideBundle)
			: HouseLoader.loadHouse(houseId);
		HouseLayout.ACTIVE_HOUSE = ACTIVE_HOUSE;
		HouseLayout.FLOOR_HEIGHT = ACTIVE_HOUSE.meta.floorHeight;
		HouseLayout.PLAYER_EYE_HEIGHT = ACTIVE_HOUSE.meta.playerEyeHeight;
		HouseLayout.PLAYER_RADIUS = ACTIVE_HOUSE.meta.playerRadius;
		return ACTIVE_HOUSE;
	},

	getRoomAt(pos: ElectricalCatalogTypes.Vec3): ElectricalCatalogTypes.RoomId {
		for (const room of ACTIVE_HOUSE.meta.rooms) {
			const rotY = RotationDegreesUtils.resolveEulerRadians(room.rotDeg, undefined, room.rotY)[1];
			if (Math.abs(rotY) < 1e-4) {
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
			} else {
				const cx = (room.minX + room.maxX) * 0.5;
				const cz = (room.minZ + room.maxZ) * 0.5;
				const hx = (room.maxX - room.minX) * 0.5;
				const hz = (room.maxZ - room.minZ) * 0.5;
				const dx = pos.x - cx;
				const dz = pos.z - cz;
				const cosR = Math.cos(rotY);
				const sinR = Math.sin(rotY);
				const lx = dx * cosR - dz * sinR;
				const lz = dx * sinR + dz * cosR;
				if (
					Math.abs(lx) <= hx &&
					Math.abs(lz) <= hz &&
					pos.y >= room.minY &&
					pos.y <= room.maxY
				) {
					return room.id;
				}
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
		const baseColliders = ACTIVE_HOUSE.geometry.colliders.filter(
			(c) => c.enabled !== false && (includeFrontDoor || !c.isFrontDoorCollider),
		);
		const coveredSourceIds = new Set<string>();
		for (const c of ACTIVE_HOUSE.geometry.colliders) {
			if (c.sourceElementId) coveredSourceIds.add(c.sourceElementId);
		}

		const extra: HouseLayoutTypes.BoxCollider[] = [];
		const geo = ACTIVE_HOUSE.geometry;
		const collectFromList = (list: HouseLoaderTypes.HouseBoxElement[], prefix: string) => {
			list.forEach((item, idx) => {
				const sid = item.id ?? `${prefix}_${idx}`;
				if (coveredSourceIds.has(sid)) return;
				const col = buildElementComponentCollider(item, sid, `${prefix} #${idx + 1}`);
				if (col) extra.push(col);
			});
		};
		collectFromList(geo.walls, "wall");
		collectFromList(geo.ceilingsAndFloors, "floor");
		collectFromList(geo.upperRailing, "rail");
		collectFromList(geo.furnishings, "furn");

		for (const prop of geo.props ?? []) {
			if (prop.colliderEnabled === false || coveredSourceIds.has(prop.id)) continue;
			const propGeo = ElectricalCatalog.getGeometryForProp(prop.partId);
			const propCols = PartSubpartUtils.collectPropColliders(propGeo, prop);
			for (const pc of propCols) {
				extra.push({ ...pc, enabled: true });
			}
		}

		return extra.length > 0 ? [...baseColliders, ...extra] : baseColliders;
	},

	buildPlacedFixtureColliders(
		fixtures: ElectricalCatalogTypes.PlacedFixture[],
	): HouseLayoutTypes.BoxCollider[] {
		const out: HouseLayoutTypes.BoxCollider[] = [];
		for (const f of fixtures) {
			if (f.exploded) {
				continue;
			}
			const geo = ElectricalCatalog.getGeometryForFixture(f);
			const partCols = PartSubpartUtils.collectPartColliderComponents(geo);

			if (partCols.length > 0) {
				// Orient local Z=(0,0,1) along fixture normal cleanly in horizontal plane
				const yawRad = Math.atan2(f.normal.x, f.normal.z);
				const cosN = Math.cos(yawRad);
				const sinN = Math.sin(yawRad);

				for (const pc of partCols) {
					const worldOffX = pc.pos[0] * cosN + pc.pos[2] * sinN;
					const worldOffZ = -pc.pos[0] * sinN + pc.pos[2] * cosN;
					const cx = f.position.x + worldOffX;
					const cy = f.position.y + pc.pos[1];
					const cz = f.position.z + worldOffZ;
					const hx = pc.size[0] * 0.5;
					const hy = pc.size[1] * 0.5;
					const hz = pc.size[2] * 0.5;
					const combinedYawRad = yawRad + RotationDegreesUtils.degToRad(pc.rotDeg[1]);
					out.push({
						id: `dyn_${f.id}_${pc.id}`,
						minX: cx - hx,
						maxX: cx + hx,
						minY: cy - hy,
						maxY: cy + hy,
						minZ: cz - hz,
						maxZ: cz + hz,
						rotY: combinedYawRad,
						enabled: true,
					});
				}
				continue;
			}

			if (f.kind !== "appliance") {
				continue;
			}
			const halfX = Math.abs(f.normal.x) > 0.5 ? 0.16 : 0.36;
			const halfZ = Math.abs(f.normal.z) > 0.5 ? 0.16 : 0.36;
			out.push({
				id: `dyn_${f.id}`,
				minX: f.position.x - halfX + f.normal.x * 0.12,
				maxX: f.position.x + halfX + f.normal.x * 0.12,
				minY: f.position.y - 0.55,
				maxY: f.position.y + 0.55,
				minZ: f.position.z - halfZ + f.normal.z * 0.12,
				maxZ: f.position.z + halfZ + f.normal.z * 0.12,
				enabled: true,
			});
		}
		return out;
	},

	isPointBlockedByColliders(
		x: number,
		y: number,
		z: number,
		radius: number,
		includeFrontDoor = true,
		extraColliders: HouseLayoutTypes.BoxCollider[] = [],
	): boolean {
		const colliders = [...HouseLayout.getWallColliders(includeFrontDoor), ...extraColliders];
		for (const box of colliders) {
			if (box.enabled === false) continue;
			if (y + 1.5 <= box.minY || y + 0.25 >= box.maxY) {
				continue;
			}
			const res = resolveColliderPush2D(x, z, radius, box);
			if (res.hit) {
				return true;
			}
		}
		return false;
	},

	resolvePlayerMovement(
		currentPos: ElectricalCatalogTypes.Vec3,
		desiredPos: ElectricalCatalogTypes.Vec3,
		frontDoorOpen = false,
		extraColliders: HouseLayoutTypes.BoxCollider[] = [],
	): ElectricalCatalogTypes.Vec3 {
		const r = HouseLayout.PLAYER_RADIUS;
		const colliders = [...HouseLayout.getWallColliders(!frontDoorOpen), ...extraColliders];
		const dxTotal = desiredPos.x - currentPos.x;
		const dzTotal = desiredPos.z - currentPos.z;
		const dist = Math.hypot(dxTotal, dzTotal);
		const steps = Math.max(1, Math.ceil(dist / 0.12));

		let posX = currentPos.x;
		let posZ = currentPos.z;
		let posY = currentPos.y;

		for (let step = 0; step < steps; step++) {
			let nextX = posX + dxTotal / steps;
			let nextZ = posZ + dzTotal / steps;
			const nextY = HouseLayout.getFloorElevationAt(nextX, nextZ, posY);

			for (const box of colliders) {
				if (box.enabled === false) continue;
				if (nextY + 1.6 <= box.minY || nextY + 0.3 >= box.maxY) {
					continue;
				}
				const pushed = resolveColliderPush2D(nextX, nextZ, r, box);
				if (pushed.hit) {
					nextX = pushed.outX;
					nextZ = pushed.outZ;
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

	rebuildCollidersFromGeometry(
		geo: HouseLoaderTypes.HouseGeometryDefinition,
	): HouseLoaderTypes.HouseColliderDef[] {
		const out: HouseLoaderTypes.HouseColliderDef[] = [];
		const pushBox = (
			box: HouseLoaderTypes.HouseBoxElement,
			idPrefix: string,
			idx: number,
			defaultEnabled: boolean,
		) => {
			if (box.collider && box.collider.enabled === false) {
				return;
			}
			if (box.collider?.isTrigger) {
				return;
			}
			if (!box.collider && !defaultEnabled) {
				return;
			}
			const sourceId = box.id ?? `${idPrefix}_${idx}`;
			const ox = box.collider?.offset?.[0] ?? 0;
			const oy = box.collider?.offset?.[1] ?? 0;
			const oz = box.collider?.offset?.[2] ?? 0;
			const size = box.collider?.size ?? box.size;
			const rotDeg =
				box.collider?.rotDeg ??
				RotationDegreesUtils.resolveEulerDegrees(box.rotDeg, box.rot, box.rotY);

			out.push({
				id: `col_${sourceId}`,
				label: box.label ?? `${idPrefix} #${idx + 1}`,
				minX: Number((box.pos[0] + ox - size[0] * 0.5).toFixed(3)),
				maxX: Number((box.pos[0] + ox + size[0] * 0.5).toFixed(3)),
				minY: Number((box.pos[1] + oy - size[1] * 0.5).toFixed(3)),
				maxY: Number((box.pos[1] + oy + size[1] * 0.5).toFixed(3)),
				minZ: Number((box.pos[2] + oz - size[2] * 0.5).toFixed(3)),
				maxZ: Number((box.pos[2] + oz + size[2] * 0.5).toFixed(3)),
				rotDeg,
				rotY: RotationDegreesUtils.degToRad(rotDeg[1]),
				enabled: true,
				sourceElementId: sourceId,
			});
		};

		geo.walls.forEach((w, idx) => pushBox(w, "wall", idx, true));
		geo.ceilingsAndFloors.forEach((fl, idx) => pushBox(fl, "floor", idx, false));
		geo.upperRailing.forEach((r, idx) => pushBox(r, "rail", idx, true));
		geo.furnishings.forEach((f, idx) => {
			pushBox(f, "furn", idx, f.kind !== "rug");
		});

		const fd = geo.frontDoor;
		out.push({
			id: "col_front_door",
			label: "Front Door Leaf",
			minX: Number((fd.hingePos[0]).toFixed(3)),
			maxX: Number((fd.hingePos[0] + fd.width).toFixed(3)),
			minY: Number((fd.hingePos[1] - fd.height * 0.5).toFixed(3)),
			maxY: Number((fd.hingePos[1] + fd.height * 0.5).toFixed(3)),
			minZ: Number((fd.hingePos[2] - fd.thickness).toFixed(3)),
			maxZ: Number((fd.hingePos[2] + fd.thickness).toFixed(3)),
			isFrontDoorCollider: true,
			enabled: true,
		});

		return out;
	},

	getRecommendedMountSlots(): HouseLayoutTypes.RecommendedMountSlot[] {
		return ACTIVE_HOUSE.meta.recommendedSlots;
	},

	getGrandmaTourWaypoints(): HouseLayoutTypes.GrandmaWaypoint[] {
		return ACTIVE_HOUSE.meta.grandmaWaypoints;
	},
};
