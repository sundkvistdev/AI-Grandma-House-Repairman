import * as THREE from "three";
import { ElectricalCatalog } from "../simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { HouseLoaderTypes } from "../simulation/HouseLoaderTypes";
import { PartCatalogLoaderTypes } from "../simulation/PartCatalogLoaderTypes";
import { HouseMaterialPalette } from "./HouseMaterials";

import { PartSubpartEngine } from "./PartSubpartEngine";
import { PartSubpartEngineTypes } from "./PartSubpartEngineTypes";
import { GraphicsSettingsTypes } from "../simulation/GraphicsSettingsTypes";
import { PartSubpartUtils } from "../simulation/PartSubpartUtils";
import { RotationDegreesUtils } from "../simulation/RotationDegreesUtils";
import { MeshBakeCache } from "../modeling/MeshBakeCache";

export interface FixtureVisualHandle {
	fixtureId: string;
	group: THREE.Group;
	coverGroup: THREE.Group;
	leftRockerMesh?: THREE.Mesh;
	rightRockerMesh?: THREE.Mesh;
	bulbGroup: THREE.Group;
	bulbGlassMat?: THREE.MeshStandardMaterial;
	heatIndicatorMats: THREE.MeshStandardMaterial[];
	subpartHandles: PartSubpartEngineTypes.SubpartRuntimeHandle[];
	hitboxMesh: THREE.Mesh;
	highlightBox: THREE.LineSegments;
	partMeshes: THREE.Mesh[];
	signalOverrides?: Record<string, number | boolean | string>;
}

export interface PropVisualHandle {
	propId: string;
	partId: string;
	group: THREE.Group;
	subpartHandles: PartSubpartEngineTypes.SubpartRuntimeHandle[];
	signalOverrides?: Record<string, number | boolean | string>;
	partMeshes: THREE.Mesh[];
}

function orientGroupToNormal(group: THREE.Object3D, normal: ElectricalCatalogTypes.Vec3): void {
	const dir = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();
	const up = new THREE.Vector3(0, 0, 1);
	const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
	group.quaternion.copy(q);
}

function resolveMaterial(
	matKey: string,
	palette: HouseMaterialPalette,
	roughnessOverride?: number,
	metalnessOverride?: number,
): THREE.Material {
	if (matKey.startsWith("#")) {
		return new THREE.MeshStandardMaterial({
			color: matKey,
			roughness: roughnessOverride ?? 0.55,
			metalness: metalnessOverride ?? 0.08,
		});
	}
	const base = (palette as unknown as Record<string, THREE.Material | undefined>)[matKey];
	return base ?? palette.plasticCheap;
}

function buildBufferGeometryFromBakedArrays(
	positions: Float32Array,
	normals: Float32Array,
	uvs: Float32Array,
): THREE.BufferGeometry {
	const geo = new THREE.BufferGeometry();
	geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
	geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
	geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
	geo.computeBoundingBox();
	geo.computeBoundingSphere();
	return geo;
}

function buildElementMesh(
	el: PartCatalogLoaderTypes.PartGeometryElement,
	palette: HouseMaterialPalette,
	partId = "preview",
	elIndex = 0,
): THREE.Mesh | null {
	let geo: THREE.BufferGeometry | null = null;

	const baked = MeshBakeCache.bakeElement(partId, elIndex, el);
	if (baked && baked.triangleCount > 0) {
		geo = buildBufferGeometryFromBakedArrays(baked.positions, baked.normals, baked.uvs);
	} else if (el.shape === "box") {
		const [w, h, d] = el.size ?? [0.1, 0.1, 0.02];
		geo = new THREE.BoxGeometry(w, h, d);
	} else if (el.shape === "cylinder") {
		geo = new THREE.CylinderGeometry(
			el.radiusTop ?? 0.04,
			el.radiusBottom ?? 0.04,
			el.height ?? 0.04,
			el.segments ?? 16,
		);
	} else if (el.shape === "cone") {
		geo = new THREE.ConeGeometry(
			el.radiusBottom ?? el.radius ?? 0.3,
			el.height ?? 0.6,
			el.segments ?? 12,
		);
	} else if (el.shape === "lathe") {
		const pts = (el.points ?? []).map(([x, y]) => new THREE.Vector2(x, y));
		if (pts.length >= 2) {
			geo = new THREE.LatheGeometry(pts, el.segments ?? 24);
		}
	} else if (el.shape === "torus") {
		geo = new THREE.TorusGeometry(
			el.radius ?? 0.16,
			el.tube ?? 0.015,
			el.radialSegments ?? 10,
			el.tubularSegments ?? 24,
		);
	} else if (el.shape === "dome") {
		geo = new THREE.SphereGeometry(
			el.radius ?? 0.16,
			el.widthSegments ?? 20,
			el.heightSegments ?? 14,
			0,
			Math.PI * 2,
			0,
			el.thetaLength ?? Math.PI * 0.55,
		);
	} else if (el.shape === "helix") {
		const turns = el.turns ?? 5;
		const r = el.radius ?? 0.024;
		const startZ = el.startZ ?? 0.06;
		const lengthZ = el.lengthZ ?? 0.34;
		const helixPts: THREE.Vector3[] = [];
		for (let i = 0; i <= 36; i++) {
			const t = i / 36;
			const ang = t * Math.PI * 2 * turns;
			helixPts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, startZ + t * lengthZ));
		}
		const curve = new THREE.CatmullRomCurve3(helixPts);
		geo = new THREE.TubeGeometry(curve, 48, el.tubeRadius ?? 0.008, 8, false);
	} else if (el.shape === "chain") {
		geo = new THREE.TorusGeometry(el.radius ?? 0.022, el.tubeRadius ?? 0.0055, 8, 14);
	}

	if (!geo) return null;
	const mat = resolveMaterial(el.material, palette, el.roughness, el.metalness);
	const mesh = new THREE.Mesh(geo, mat);
	if (el.pos) {
		mesh.position.set(el.pos[0], el.pos[1], el.pos[2]);
	}
	const [rx, ry, rz] = RotationDegreesUtils.resolveEulerRadians(el.rotDeg, el.rot);
	if (rx !== 0 || ry !== 0 || rz !== 0) {
		mesh.rotation.set(rx, ry, rz);
	}
	if (el.scale) {
		mesh.scale.set(el.scale[0], el.scale[1], el.scale[2]);
	}
	if (el.castShadow) {
		mesh.castShadow = true;
	}
	if (el.receiveShadow !== false) {
		mesh.receiveShadow = true;
	}
	if (el.renderOrder !== undefined) {
		mesh.renderOrder = el.renderOrder;
	}
	return mesh;
}

function buildBulbGeometry(
	bulbType: ElectricalCatalogTypes.BulbTypeId,
	palette: HouseMaterialPalette,
	bulbGlassMat: THREE.MeshStandardMaterial,
	bulbGroup: THREE.Group,
): void {
	const bulbGeoDef = ElectricalCatalog.getGeometryForBulb(bulbType);
	const collarR = bulbGeoDef?.collarRadius ?? 0.025;
	const globeR = bulbGeoDef?.globeRadius ?? 0.048;
	const globeZ = bulbGeoDef?.globeOffsetZ ?? 0.062;
	const shape = bulbGeoDef?.bulbShape ?? "globe";

	const bulbCollar = new THREE.Mesh(
		new THREE.CylinderGeometry(collarR, collarR + 0.001, 0.03, 14),
		palette.brassPolished,
	);
	bulbCollar.rotation.x = Math.PI / 2;
	bulbCollar.position.z = 0.01;
	bulbGroup.add(bulbCollar);

	if (shape === "led_dome") {
		const heatSink = new THREE.Mesh(
			new THREE.CylinderGeometry(globeR * 0.88, collarR, 0.032, 16),
			palette.plasticCheap,
		);
		heatSink.rotation.x = Math.PI / 2;
		heatSink.position.z = 0.035;
		bulbGroup.add(heatSink);

		const dome = new THREE.Mesh(
			new THREE.SphereGeometry(globeR, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
			bulbGlassMat,
		);
		dome.rotation.x = Math.PI / 2;
		dome.position.z = globeZ;
		bulbGroup.add(dome);
	} else if (shape === "spiral") {
		const spiralPts: THREE.Vector3[] = [];
		for (let i = 0; i <= 32; i++) {
			const t = i / 32;
			const ang = t * Math.PI * 6;
			const r = 0.026 * (1 - t * 0.32);
			spiralPts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, 0.032 + t * 0.075));
		}
		const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
		const tube = new THREE.Mesh(new THREE.TubeGeometry(spiralCurve, 40, 0.008, 8, false), bulbGlassMat);
		bulbGroup.add(tube);
	} else {
		const bulbGlobe = new THREE.Mesh(new THREE.SphereGeometry(globeR, 16, 12), bulbGlassMat);
		bulbGlobe.position.z = globeZ;
		bulbGroup.add(bulbGlobe);
	}
}

export const FixtureMeshes = {
	buildFixture(
		fixture: ElectricalCatalogTypes.PlacedFixture,
		palette: HouseMaterialPalette,
		allowLights: boolean,
		geoDefOverride?: PartCatalogLoaderTypes.FixtureGeometryDefinition | null,
	): FixtureVisualHandle {
		const group = new THREE.Group();
		group.position.set(fixture.position.x, fixture.position.y, fixture.position.z);
		group.userData.routineTargetId = fixture.id;
		group.userData.fixtureId = fixture.id;
		group.userData.partAssetId = fixture.subType;
		group.userData.room = fixture.room;
		orientGroupToNormal(group, fixture.normal);

		const coverGroup = new THREE.Group();
		const bulbGroup = new THREE.Group();
		group.add(coverGroup);
		group.add(bulbGroup);

		let leftRockerMesh: THREE.Mesh | undefined;
		let rightRockerMesh: THREE.Mesh | undefined;
		let bulbGlassMat: THREE.MeshStandardMaterial | undefined;
		const heatIndicatorMats: THREE.MeshStandardMaterial[] = [];
		const partMeshes: THREE.Mesh[] = [];
		let subpartHandles: PartSubpartEngineTypes.SubpartRuntimeHandle[] = [];

		const geoDef = geoDefOverride !== undefined ? geoDefOverride : ElectricalCatalog.getGeometryForFixture(fixture);

		if (geoDef) {
			geoDef.elements.forEach((el, elIdx) => {
				if (el.shape === "chain") {
					const links = el.links ?? 6;
					const startZ = el.startZ ?? 0.08;
					const stepZ = el.stepZ ?? 0.048;
					const mat = resolveMaterial(el.material, palette, el.roughness);
					const linkGeo = new THREE.TorusGeometry(el.radius ?? 0.022, el.tubeRadius ?? 0.0055, 8, 14);
					for (let l = 0; l < links; l++) {
						const link = new THREE.Mesh(linkGeo, mat);
						link.position.z = startZ + l * stepZ;
						if (l % 2 === 1) link.rotation.y = Math.PI / 2;
						link.userData.partElIndex = elIdx;
						group.add(link);
						partMeshes.push(link);
					}
					return;
				}

				const mesh = buildElementMesh(el, palette, fixture.subType, elIdx);
				if (!mesh) return;
				mesh.userData.partElIndex = elIdx;
				partMeshes.push(mesh);

				if (el.role === "cover") {
					coverGroup.add(mesh);
				} else if (el.role === "leftRocker") {
					leftRockerMesh = mesh;
					if (fixture.kind === "breaker" || fixture.kind === "appliance") {
						group.add(mesh);
					} else {
						coverGroup.add(mesh);
					}
				} else if (el.role === "rightRocker") {
					rightRockerMesh = mesh;
					coverGroup.add(mesh);
				} else if (el.role === "heatIndicator") {
					const mat = mesh.material as THREE.MeshStandardMaterial;
					heatIndicatorMats.push(mat);
					group.add(mesh);
				} else {
					group.add(mesh);
				}
			});

			// Build modular JSON subpart hierarchy (rocker_switch, indicator_bulb, light_source, etc.)
			subpartHandles = PartSubpartEngine.buildSubpartTree(
				geoDef.subparts,
				group,
				coverGroup,
				palette,
				allowLights,
				partMeshes,
			);

			// Render terminal posts for switches / lamps driven by part JSON metadata
			const defs = ElectricalCatalog.getTerminalsForFixture(fixture);
			if (geoDef.terminalPostMode === "ring") {
				defs.forEach((d, idx) => {
					const angle = (idx / Math.max(1, defs.length)) * Math.PI * 2;
					const post = new THREE.Mesh(
						new THREE.CylinderGeometry(0.009, 0.009, 0.02, 8),
						d.id === "PE" ? palette.steelBrushed : palette.copperTerminal,
					);
					post.rotation.x = Math.PI / 2;
					post.position.set(Math.cos(angle) * 0.024, Math.sin(angle) * 0.024, 0.038);
					group.add(post);
					partMeshes.push(post);
				});
			} else if (geoDef.terminalPostMode === "linear") {
				defs.forEach((d, idx) => {
					const post = new THREE.Mesh(
						new THREE.CylinderGeometry(0.01, 0.01, 0.024, 8),
						d.id === "PE" ? palette.steelBrushed : palette.copperTerminal,
					);
					post.rotation.x = Math.PI / 2;
					post.position.set(-0.028 + idx * 0.028, 0, 0.058);
					group.add(post);
					partMeshes.push(post);
				});
			}
		}

		coverGroup.visible = !fixture.coverRemoved;

		if (fixture.kind === "lamp") {
			const bulbOffsetZ = geoDef?.bulbOffsetZ ?? 0.11;
			bulbGroup.position.z = bulbOffsetZ;

			bulbGlassMat = new THREE.MeshStandardMaterial({
				color: 0xf7f2e6,
				emissive: 0x000000,
				emissiveIntensity: 0,
				roughness: 0.25,
				metalness: 0.05,
			});

			const bulbType = fixture.installedBulb?.bulbType ?? "incandescent_60";
			buildBulbGeometry(bulbType, palette, bulbGlassMat, bulbGroup);
			bulbGroup.visible = Boolean(fixture.installedBulb);
		}

		const hitboxSize = geoDef?.hitboxSize ?? (fixture.kind === "breaker" ? [0.5, 0.62, 0.22] : [0.24, 0.24, 0.34]);
		const hitboxMesh = new THREE.Mesh(
			new THREE.BoxGeometry(hitboxSize[0], hitboxSize[1], hitboxSize[2]),
			new THREE.MeshBasicMaterial({ visible: false }),
		);
		hitboxMesh.position.z = hitboxSize[2] * 0.4;
		hitboxMesh.userData.fixtureId = fixture.id;
		hitboxMesh.layers.set(1);
		group.add(hitboxMesh);

		const partMeta = ElectricalCatalog.getMetaForFixture(fixture);
		const interactCfg = PartSubpartUtils.extractPartInteractableInfo(partMeta, geoDef);
		const defaultOutlineHex = interactCfg?.outlineColor ?? "#ffffff";
		if (interactCfg) {
			hitboxMesh.userData.interactable = true;
			hitboxMesh.userData.interactLabel = interactCfg.label ?? "";
			hitboxMesh.userData.outlineColor = defaultOutlineHex;
			hitboxMesh.userData.routineId = interactCfg.routineId;
		} else {
			hitboxMesh.userData.outlineColor = "#ffffff";
		}

		// Compute local-space bounding box around visible fixture geometry for crisp white raster hover outline
		group.updateMatrixWorld(true);
		const invGroupMat = new THREE.Matrix4().copy(group.matrixWorld).invert();
		const localBounds = new THREE.Box3();
		const tmpCorner = new THREE.Vector3();
		let hasBounds = false;
		const meshBox = new THREE.Box3();
		for (const pm of partMeshes) {
			if (pm.userData.isEditorOnlyProxy) continue;
			pm.geometry.computeBoundingBox();
			if (!pm.geometry.boundingBox) continue;
			meshBox.copy(pm.geometry.boundingBox).applyMatrix4(pm.matrixWorld).applyMatrix4(invGroupMat);
			localBounds.union(meshBox);
			hasBounds = true;
		}
		if (!hasBounds) {
			localBounds.setFromCenterAndSize(
				tmpCorner.set(0, 0, hitboxSize[2] * 0.4),
				new THREE.Vector3(hitboxSize[0], hitboxSize[1], hitboxSize[2]),
			);
		}
		localBounds.expandByScalar(0.014);
		const boundSize = new THREE.Vector3();
		const boundCenter = new THREE.Vector3();
		localBounds.getSize(boundSize);
		localBounds.getCenter(boundCenter);

		const highlightBox = new THREE.LineSegments(
			new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
			new THREE.LineBasicMaterial({
				color: new THREE.Color(defaultOutlineHex),
				transparent: true,
				opacity: 0.96,
			}),
		);
		highlightBox.position.copy(boundCenter);
		highlightBox.scale.set(
			Math.max(0.06, boundSize.x),
			Math.max(0.06, boundSize.y),
			Math.max(0.06, boundSize.z),
		);
		highlightBox.visible = false;
		group.add(highlightBox);

		return {
			fixtureId: fixture.id,
			group,
			coverGroup,
			leftRockerMesh,
			rightRockerMesh,
			bulbGroup,
			bulbGlassMat,
			heatIndicatorMats,
			subpartHandles,
			hitboxMesh,
			highlightBox,
			partMeshes,
		};
	},

	setFixtureHovered(handle: FixtureVisualHandle, hovered: boolean, accentHex = 0xffffff): void {
		handle.highlightBox.visible = hovered;
		if (hovered) {
			(handle.highlightBox.material as THREE.LineBasicMaterial).color.setHex(accentHex);
		}
	},

	syncFixtureVisuals(
		handle: FixtureVisualHandle,
		fixture: ElectricalCatalogTypes.PlacedFixture,
		signalData: {
			voltageV: number;
			currentA: number;
			brightness: number;
			heatingActive: boolean;
		},
		exploded: boolean,
		graphics: GraphicsSettingsTypes.GraphicsSettings,
		allowShadowCast = false,
		allowLightEmission = true,
		localSignals?: Record<string, number | boolean | string>,
	): void {
		handle.coverGroup.visible = !fixture.coverRemoved && !exploded;

		if (handle.leftRockerMesh) {
			if (fixture.kind === "breaker") {
				handle.leftRockerMesh.position.y = fixture.leftRockerOn ? 0.115 : 0.075;
			} else {
				handle.leftRockerMesh.rotation.x = fixture.leftRockerOn ? -0.24 : 0.24;
			}
		}
		if (handle.rightRockerMesh) {
			handle.rightRockerMesh.rotation.x = fixture.rightRockerOn ? -0.24 : 0.24;
		}

		if (fixture.kind === "appliance" && handle.heatIndicatorMats.length > 0) {
			const heating = signalData.heatingActive && !exploded;
			for (const mat of handle.heatIndicatorMats) {
				if (heating) {
					mat.color.setHex(0xff6b2b);
					mat.emissive.setHex(0xff4d0a);
					mat.emissiveIntensity = 1.9;
				} else {
					mat.color.setHex(0x4a2218);
					mat.emissive.setHex(0x000000);
					mat.emissiveIntensity = 0;
				}
			}
		}

		let bulbColorHex = "#ffcb80";
		let bulbWatts = 60;
		let effectiveBulbBrightness = 0;

		if (fixture.kind === "lamp") {
			handle.bulbGroup.visible = Boolean(fixture.installedBulb) && !exploded;
			if (handle.bulbGlassMat && fixture.installedBulb) {
				const def = ElectricalCatalog.BULBS[fixture.installedBulb.bulbType];
				bulbColorHex = def?.colorHex ?? "#ffcb80";
				bulbWatts = def?.watts ?? 60;
				if (fixture.installedBulb.burnedOut || exploded) {
					handle.bulbGlassMat.color.setHex(0x2a2523);
					handle.bulbGlassMat.emissive.setHex(0x000000);
					handle.bulbGlassMat.emissiveIntensity = 0;
				} else if (signalData.brightness > 0.02 && def) {
					effectiveBulbBrightness = signalData.brightness;
					handle.bulbGlassMat.color.set(def.colorHex);
					handle.bulbGlassMat.emissive.set(def.colorHex);
					handle.bulbGlassMat.emissiveIntensity = signalData.brightness * 2.8;
				} else {
					handle.bulbGlassMat.color.setHex(0xebe5d8);
					handle.bulbGlassMat.emissive.setHex(0x000000);
					handle.bulbGlassMat.emissiveIntensity = 0;
				}
			}
		}

		const bus: PartSubpartEngineTypes.FixtureSignalBus = {
			voltage: signalData.voltageV,
			normalized_voltage: Math.min(1.5, signalData.voltageV / 230),
			current: signalData.currentA,
			is_energized: !exploded && signalData.voltageV >= 100,
			heating_active: !exploded && signalData.heatingActive,
			left_rocker: fixture.leftRockerOn,
			right_rocker: fixture.rightRockerOn,
			is_on: fixture.leftRockerOn,
			cover_closed: !fixture.coverRemoved,
			bulb_brightness: effectiveBulbBrightness,
			bulb_color: bulbColorHex,
			bulb_watts: bulbWatts,
			...(localSignals ?? {}),
			...(handle.signalOverrides ?? {}),
		};

		PartSubpartEngine.syncSubparts(handle.subpartHandles, bus, {
			allowShadowCast,
			allowLightEmission,
			shadowMapSize: graphics.shadowMapSize,
			flaresEnabled: graphics.flaresEnabled,
			flareIntensity: graphics.flareIntensity,
			exploded,
		});
	},

	buildPropVisual(
		prop: HouseLoaderTypes.HousePropPlacementDef,
		palette: HouseMaterialPalette,
		allowLights: boolean,
		editorIndex?: number,
	): PropVisualHandle {
		const group = new THREE.Group();
		group.position.set(prop.pos[0], prop.pos[1], prop.pos[2]);
		const [rx, ry, rz] = RotationDegreesUtils.resolveEulerRadians(prop.rotDeg);
		group.rotation.set(rx, ry, rz);
		if (prop.scale) {
			group.scale.set(prop.scale[0], prop.scale[1], prop.scale[2]);
		}
		group.userData.routineTargetId = prop.id;
		group.userData.propId = prop.id;
		group.userData.partAssetId = prop.partId;
		if (editorIndex !== undefined) {
			group.userData.editorElementType = "prop";
			group.userData.editorIndex = editorIndex;
		}

		const coverGroup = new THREE.Group();
		group.add(coverGroup);
		const partMeshes: THREE.Mesh[] = [];
		const geoDef = ElectricalCatalog.getGeometryForProp(prop.partId);
		const meta = ElectricalCatalog.getMetaForProp(prop.partId);

		let subpartHandles: PartSubpartEngineTypes.SubpartRuntimeHandle[] = [];
		if (geoDef) {
			geoDef.elements.forEach((el, elIdx) => {
				const mesh = buildElementMesh(el, palette, prop.partId, elIdx);
				if (!mesh) return;
				if (prop.castShadow !== undefined) {
					mesh.castShadow = prop.castShadow;
				}
				mesh.userData.partElIndex = elIdx;
				partMeshes.push(mesh);
				group.add(mesh);
			});

			subpartHandles = PartSubpartEngine.buildSubpartTree(
				geoDef.subparts,
				group,
				coverGroup,
				palette,
				allowLights,
				partMeshes,
			);
		}

		const partInteract = PartSubpartUtils.extractPartInteractableInfo(meta, geoDef);
		const finalInteract = prop.interactable?.enabled !== undefined ? prop.interactable : partInteract;
		if (finalInteract?.enabled) {
			group.userData.interactable = true;
			group.userData.interactLabel = finalInteract.label ?? prop.label ?? meta?.name ?? prop.partId;
			group.userData.outlineColor = finalInteract.outlineColor ?? "#ffffff";
			group.userData.routineId = finalInteract.routineId ?? prop.routineId;
			for (const m of partMeshes) {
				m.userData.interactable = true;
				m.userData.interactLabel = group.userData.interactLabel;
				m.userData.outlineColor = group.userData.outlineColor;
				m.userData.routineId = group.userData.routineId;
			}
		}

		return {
			propId: prop.id,
			partId: prop.partId,
			group,
			subpartHandles,
			signalOverrides: prop.signalOverrides,
			partMeshes,
		};
	},

	syncPropVisuals(
		handle: PropVisualHandle,
		routineSignals: Record<string, number | boolean | string>,
		allowLightEmission: boolean,
		graphics: GraphicsSettingsTypes.GraphicsSettings,
		localScopedSignals?: Record<string, number | boolean | string>,
	): void {
		if (handle.subpartHandles.length === 0) return;
		const bus: PartSubpartEngineTypes.FixtureSignalBus = {
			voltage: 230,
			normalized_voltage: 1,
			current: 0,
			is_energized: Boolean(routineSignals.mains_on ?? true),
			heating_active: false,
			left_rocker: false,
			right_rocker: false,
			is_on: true,
			cover_closed: true,
			bulb_brightness: 0,
			bulb_color: "#ffcb80",
			bulb_watts: 60,
			...routineSignals,
			...(handle.signalOverrides ?? {}),
			...(localScopedSignals ?? {}),
		};
		PartSubpartEngine.syncSubparts(handle.subpartHandles, bus, {
			allowShadowCast: false,
			allowLightEmission,
			shadowMapSize: graphics.shadowMapSize,
			flaresEnabled: graphics.flaresEnabled,
			flareIntensity: graphics.flareIntensity,
			exploded: false,
		});
	},
};


