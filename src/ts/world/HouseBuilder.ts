import * as THREE from "three";
import { HouseLayout } from "../simulation/HouseLayout";
import { HouseLoaderTypes } from "../simulation/HouseLoaderTypes";
import { RotationDegreesUtils } from "../simulation/RotationDegreesUtils";
import { HouseMaterialPalette } from "./HouseMaterials";

export interface HouseBuildResult {
	root: THREE.Group;
	surfaceMeshes: THREE.Mesh[];
	interactableHouseMeshes: THREE.Object3D[];
	slotRings: Map<string, THREE.Mesh>;
	frontDoorPivot: THREE.Group;
}

function getPaletteMat(palette: HouseMaterialPalette, name: string): THREE.Material {
	const rec = palette as unknown as Record<string, THREE.Material | undefined>;
	return rec[name] ?? palette.wallpaperWarm;
}

function attachInteractableMeta(
	obj: THREE.Object3D,
	interactable: HouseLoaderTypes.InteractableComponentDef | undefined,
	id: string | undefined,
	routineId: string | undefined,
	bucket?: THREE.Object3D[],
): void {
	if (id) {
		obj.userData.routineTargetId = id;
	}
	if (interactable?.enabled) {
		obj.userData.interactable = true;
		obj.userData.interactLabel = interactable.label ?? "";
		obj.userData.outlineColor = interactable.outlineColor ?? "#ffffff";
		obj.userData.routineId = interactable.routineId ?? routineId;
		bucket?.push(obj);
	} else if (routineId) {
		obj.userData.routineId = routineId;
	}
}

function addBox(
	parent: THREE.Group,
	w: number,
	h: number,
	d: number,
	x: number,
	y: number,
	z: number,
	mat: THREE.Material,
	receiveShadow = true,
	castShadow = false,
	raycastSurface?: THREE.Mesh[],
	rotY = 0,
	rot?: [number, number, number],
	editorTag?: { type: string; index: number },
	rotDeg?: [number, number, number],
): THREE.Mesh {
	const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
	mesh.position.set(x, y, z);
	const [rx, ry, rz] = RotationDegreesUtils.resolveEulerRadians(rotDeg, rot, rotY);
	if (rx !== 0 || ry !== 0 || rz !== 0) {
		mesh.rotation.set(rx, ry, rz);
	}
	mesh.receiveShadow = receiveShadow;
	mesh.castShadow = castShadow;
	if (raycastSurface) {
		mesh.userData.isMountSurface = true;
		raycastSurface.push(mesh);
	}
	if (editorTag) {
		mesh.userData.editorElementType = editorTag.type;
		mesh.userData.editorIndex = editorTag.index;
	}
	parent.add(mesh);
	return mesh;
}

function addWindowFrame(
	parent: THREE.Group,
	x: number,
	y: number,
	z: number,
	rotY: number,
	width: number,
	height: number,
	palette: HouseMaterialPalette,
	editorIndex?: number,
	rot?: [number, number, number],
	rotDeg?: [number, number, number],
): THREE.Group {
	const winGroup = new THREE.Group();
	winGroup.position.set(x, y, z);
	const [rx, ry, rz] = RotationDegreesUtils.resolveEulerRadians(rotDeg, rot, rotY);
	winGroup.rotation.set(rx, ry, rz);
	if (editorIndex !== undefined) {
		winGroup.userData.editorElementType = "window";
		winGroup.userData.editorIndex = editorIndex;
	}

	const sx = width / 1.36;
	const sy = height / 1.36;

	const sill = new THREE.Mesh(new THREE.BoxGeometry(1.36 * sx, 0.08, 0.24), palette.trimWood);
	sill.position.y = -0.68 * sy;
	sill.castShadow = true;
	sill.receiveShadow = true;
	winGroup.add(sill);

	const header = new THREE.Mesh(new THREE.BoxGeometry(1.36 * sx, 0.08, 0.22), palette.trimWood);
	header.position.y = 0.68 * sy;
	header.castShadow = true;
	header.receiveShadow = true;
	winGroup.add(header);

	const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.32 * sy, 0.22), palette.trimWood);
	jambL.position.x = -0.64 * sx;
	jambL.castShadow = true;
	jambL.receiveShadow = true;
	winGroup.add(jambL);

	const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.32 * sy, 0.22), palette.trimWood);
	jambR.position.x = 0.64 * sx;
	jambR.castShadow = true;
	jambR.receiveShadow = true;
	winGroup.add(jambR);

	const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.28 * sy, 0.06), palette.trimWood);
	mullionV.castShadow = true;
	winGroup.add(mullionV);
	const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.2 * sx, 0.04, 0.06), palette.trimWood);
	mullionH.castShadow = true;
	winGroup.add(mullionH);

	const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2 * sx, 1.26 * sy), palette.windowGlass);
	winGroup.add(glass);

	parent.add(winGroup);
	return winGroup;
}

export const HouseBuilder = {
	build(
		palette: HouseMaterialPalette,
		bundleOverride?: HouseLoaderTypes.LoadedHouseBundle,
	): HouseBuildResult {
		const root = new THREE.Group();
		const surfaceMeshes: THREE.Mesh[] = [];
		const interactableHouseMeshes: THREE.Object3D[] = [];
		const slotRings = new Map<string, THREE.Mesh>();
		const bundle = bundleOverride ?? HouseLayout.getHouseBundle();
		const geo = bundle.geometry;

		// 1. Exterior 3 AM Night Lawn & Porch Path + Streetlamp
		const lawnFront = new THREE.Mesh(new THREE.PlaneGeometry(60, 26), palette.nightLawn);
		lawnFront.rotation.x = -Math.PI / 2;
		lawnFront.position.set(0, -0.05, 16.0);
		lawnFront.receiveShadow = true;
		root.add(lawnFront);

		const lawnWest = new THREE.Mesh(new THREE.PlaneGeometry(22, 34), palette.nightLawn);
		lawnWest.rotation.x = -Math.PI / 2;
		lawnWest.position.set(-15.5, -0.05, -14.0);
		lawnWest.receiveShadow = true;
		root.add(lawnWest);

		const lawnEast = new THREE.Mesh(new THREE.PlaneGeometry(22, 34), palette.nightLawn);
		lawnEast.rotation.x = -Math.PI / 2;
		lawnEast.position.set(15.5, -0.05, -14.0);
		lawnEast.receiveShadow = true;
		root.add(lawnEast);

		const lawnBack = new THREE.Mesh(new THREE.PlaneGeometry(14, 20), palette.nightLawn);
		lawnBack.rotation.x = -Math.PI / 2;
		lawnBack.position.set(0, -0.05, -17.5);
		lawnBack.receiveShadow = true;
		root.add(lawnBack);

		const stonePath = new THREE.Mesh(
			new THREE.BoxGeometry(2.2, 0.04, 7.5),
			new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.9 }),
		);
		stonePath.position.set(0, -0.02, 10.8);
		stonePath.receiveShadow = true;
		root.add(stonePath);

		const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.8, 10), palette.ironRustic);
		lampPost.position.set(-5.2, 1.85, 6.4);
		lampPost.castShadow = true;
		root.add(lampPost);
		const lampHead = new THREE.Mesh(
			new THREE.SphereGeometry(0.22, 12, 10),
			new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffb347, emissiveIntensity: 1.8 }),
		);
		lampHead.position.set(-5.2, 3.85, 6.4);
		root.add(lampHead);

		const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2d2118, roughness: 0.92 });
		const foliageMat = new THREE.MeshStandardMaterial({ color: 0x16261d, roughness: 0.88 });
		const treeCoords = [
			[-10.5, 4.5],
			[-10.0, -4.5],
			[7.2, 4.5],
			[7.6, -2.5],
			[-2.5, -10.5],
		];
		for (const [tx, tz] of treeCoords) {
			const tree = new THREE.Group();
			tree.position.set(tx, 0, tz);
			const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.4, 8), trunkMat);
			trunk.position.y = 1.2;
			trunk.castShadow = true;
			tree.add(trunk);
			const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 9), foliageMat);
			crown1.position.y = 3.0;
			crown1.castShadow = true;
			tree.add(crown1);
			const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.9, 9), foliageMat);
			crown2.position.y = 4.2;
			crown2.castShadow = true;
			tree.add(crown2);
			root.add(tree);
		}

		// 2. Ceilings and Floors
		geo.ceilingsAndFloors.forEach((item, index) => {
			const mesh = addBox(
				root,
				item.size[0],
				item.size[1],
				item.size[2],
				item.pos[0],
				item.pos[1],
				item.pos[2],
				getPaletteMat(palette, item.material),
				true,
				Boolean(item.castShadow),
				item.mount ? surfaceMeshes : undefined,
				item.rotY ?? 0,
				item.rot,
				{ type: "floor", index },
				item.rotDeg,
			);
			attachInteractableMeta(mesh, item.interactable, item.id, item.routineId, interactableHouseMeshes);
		});

		// 3. Structural Walls
		geo.walls.forEach((item, index) => {
			const mesh = addBox(
				root,
				item.size[0],
				item.size[1],
				item.size[2],
				item.pos[0],
				item.pos[1],
				item.pos[2],
				getPaletteMat(palette, item.material),
				true,
				true,
				item.mount ? surfaceMeshes : undefined,
				item.rotY ?? 0,
				item.rot,
				{ type: "wall", index },
				item.rotDeg,
			);
			attachInteractableMeta(mesh, item.interactable, item.id, item.routineId, interactableHouseMeshes);
		});

		// Hinged Swinging Front Door
		const fd = geo.frontDoor;
		addBox(root, 0.1, 2.28, 0.2, -0.65, 1.14, fd.hingePos[2], palette.trimWood, true, true);
		addBox(root, 0.1, 2.28, 0.2, 0.65, 1.14, fd.hingePos[2], palette.trimWood, true, true);
		addBox(root, 1.4, 0.1, 0.2, 0, 2.28, fd.hingePos[2], palette.trimWood, true, true);

		const frontDoorPivot = new THREE.Group();
		frontDoorPivot.position.set(fd.hingePos[0], fd.hingePos[1], fd.hingePos[2]);
		frontDoorPivot.userData.routineTargetId = "frontDoor";
		const doorLeaf = new THREE.Mesh(
			new THREE.BoxGeometry(fd.width, fd.height, fd.thickness),
			palette.trimWood,
		);
		doorLeaf.position.set(fd.width * 0.5, 0, 0.02);
		doorLeaf.castShadow = true;
		doorLeaf.receiveShadow = true;
		frontDoorPivot.add(doorLeaf);
		const doorKnob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), palette.brassPolished);
		doorKnob.position.set(fd.width * 0.88, -0.05, -0.04);
		frontDoorPivot.add(doorKnob);
		root.add(frontDoorPivot);

		// 4. Windows
		geo.windows.forEach((win, idx) => {
			const winGroup = addWindowFrame(
				root,
				win.pos[0],
				win.pos[1],
				win.pos[2],
				win.rotY,
				win.width ?? 1.36,
				win.height ?? 1.36,
				palette,
				idx,
				win.rot,
				win.rotDeg,
			);
			attachInteractableMeta(winGroup, win.interactable, win.id, win.interactable?.routineId, interactableHouseMeshes);
		});

		// 5. Staircases & Railings
		for (const st of geo.stairs) {
			const stepRun = (st.endZ - st.startZ) / st.stepCount;
			const stepRise = (st.endY - st.startY) / st.stepCount;
			const isDescending = stepRise < 0;
			const absRise = Math.abs(stepRise);
			const absRun = Math.abs(stepRun);

			for (let i = 0; i < st.stepCount; i++) {
				const sy = st.startY + (i + 0.5) * stepRise;
				const sz = st.startZ + (i + 0.5) * stepRun;
				addBox(
					root,
					st.width,
					absRise,
					absRun + 0.03,
					st.centerX,
					sy,
					sz,
					isDescending ? palette.concreteWall : palette.stairOak,
					true,
					true,
				);
				if (st.hasRailings && i % 2 === 0) {
					const postH = 0.88;
					addBox(
						root,
						0.045,
						postH,
						0.045,
						st.railX,
						st.startY + i * stepRise + postH * 0.5,
						sz,
						palette.trimWood,
						true,
						true,
					);
				}
			}

			if (st.hasRailings) {
				const dy = st.endY - st.startY;
				const dz = st.endZ - st.startZ;
				const len = Math.sqrt(dy * dy + dz * dz);
				const railMesh = new THREE.Mesh(
					new THREE.CylinderGeometry(0.034, 0.034, len + 0.12, 10),
					palette.trimWood,
				);
				railMesh.position.set(
					st.railX,
					(st.startY + st.endY) * 0.5 + 0.86,
					(st.startZ + st.endZ) * 0.5,
				);
				const slopeAngle = Math.atan2(dz, dy);
				railMesh.rotation.x = slopeAngle;
				railMesh.castShadow = true;
				railMesh.receiveShadow = true;
				root.add(railMesh);
			}
		}

		geo.upperRailing.forEach((rail, index) => {
			const mesh = addBox(
				root,
				rail.size[0],
				rail.size[1],
				rail.size[2],
				rail.pos[0],
				rail.pos[1],
				rail.pos[2],
				getPaletteMat(palette, rail.material),
				true,
				true,
				undefined,
				rail.rotY ?? 0,
				rail.rot,
				{ type: "railing", index },
				rail.rotDeg,
			);
			attachInteractableMeta(mesh, rail.interactable, rail.id, rail.routineId, interactableHouseMeshes);
		});

		// 6. Furnishings
		geo.furnishings.forEach((f, index) => {
			const mesh = addBox(
				root,
				f.size[0],
				f.size[1],
				f.size[2],
				f.pos[0],
				f.pos[1],
				f.pos[2],
				getPaletteMat(palette, f.material),
				true,
				f.kind !== "rug",
				undefined,
				f.rotY ?? 0,
				f.rot,
				{ type: "furnishing", index },
				f.rotDeg,
			);
			attachInteractableMeta(mesh, f.interactable, f.id, f.routineId, interactableHouseMeshes);
		});

		// 7. Recommended Chalk/Blueprint Mounting Rings
		const ringGeo = new THREE.RingGeometry(0.075, 0.098, 24);
		for (const slot of bundle.meta.recommendedSlots) {
			const ringMat = new THREE.MeshBasicMaterial({
				color: 0xf59e0b,
				side: THREE.DoubleSide,
				transparent: true,
				opacity: 0.8,
			});
			const ring = new THREE.Mesh(ringGeo, ringMat);
			ring.position.set(
				slot.position.x + slot.normal.x * 0.015,
				slot.position.y + slot.normal.y * 0.015,
				slot.position.z + slot.normal.z * 0.015,
			);
			const q = new THREE.Quaternion().setFromUnitVectors(
				new THREE.Vector3(0, 0, 1),
				new THREE.Vector3(slot.normal.x, slot.normal.y, slot.normal.z).normalize(),
			);
			ring.quaternion.copy(q);
			ring.userData.slotId = slot.id;
			root.add(ring);
			slotRings.set(slot.id, ring);
		}

		return { root, surfaceMeshes, interactableHouseMeshes, slotRings, frontDoorPivot };
	},
};
