import * as THREE from "three";
import { ElectricalCatalog } from "../simulation/ElectricalCatalog";
import { ElectricalCatalogTypes } from "../simulation/ElectricalCatalogTypes";
import { PartCatalogLoaderTypes } from "../simulation/PartCatalogLoaderTypes";
import { HouseMaterialPalette } from "./HouseMaterials";

export interface FixtureVisualHandle {
	fixtureId: string;
	group: THREE.Group;
	coverGroup: THREE.Group;
	leftRockerMesh?: THREE.Mesh;
	rightRockerMesh?: THREE.Mesh;
	bulbGroup: THREE.Group;
	bulbGlassMat?: THREE.MeshStandardMaterial;
	bulbLight?: THREE.PointLight;
	hitboxMesh: THREE.Mesh;
	highlightRing: THREE.Mesh;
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
): THREE.Material {
	if (matKey.startsWith("#")) {
		return new THREE.MeshStandardMaterial({
			color: matKey,
			roughness: roughnessOverride ?? 0.55,
			metalness: 0.08,
		});
	}
	const base = (palette as unknown as Record<string, THREE.Material | undefined>)[matKey];
	return base ?? palette.plasticCheap;
}

function buildElementMesh(
	el: PartCatalogLoaderTypes.PartGeometryElement,
	palette: HouseMaterialPalette,
): THREE.Mesh | null {
	let geo: THREE.BufferGeometry | null = null;

	if (el.shape === "box") {
		const [w, h, d] = el.size ?? [0.1, 0.1, 0.02];
		geo = new THREE.BoxGeometry(w, h, d);
	} else if (el.shape === "cylinder") {
		geo = new THREE.CylinderGeometry(
			el.radiusTop ?? 0.04,
			el.radiusBottom ?? 0.04,
			el.height ?? 0.04,
			el.segments ?? 16,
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
		// Group of links handled separately below; single link fallback here
		geo = new THREE.TorusGeometry(el.radius ?? 0.022, el.tubeRadius ?? 0.0055, 8, 14);
	}

	if (!geo) return null;
	const mat = resolveMaterial(el.material, palette, el.roughness);
	const mesh = new THREE.Mesh(geo, mat);
	if (el.pos) {
		mesh.position.set(el.pos[0], el.pos[1], el.pos[2]);
	}
	if (el.rot) {
		mesh.rotation.set(el.rot[0], el.rot[1], el.rot[2]);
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
		allowPointLight: boolean,
	): FixtureVisualHandle {
		const group = new THREE.Group();
		group.position.set(fixture.position.x, fixture.position.y, fixture.position.z);
		orientGroupToNormal(group, fixture.normal);

		const coverGroup = new THREE.Group();
		const bulbGroup = new THREE.Group();
		group.add(coverGroup);
		group.add(bulbGroup);

		let leftRockerMesh: THREE.Mesh | undefined;
		let rightRockerMesh: THREE.Mesh | undefined;
		let bulbGlassMat: THREE.MeshStandardMaterial | undefined;
		let bulbLight: THREE.PointLight | undefined;
		const partMeshes: THREE.Mesh[] = [];

		const geoDef = ElectricalCatalog.getGeometryForFixture(fixture);

		if (geoDef) {
			for (const el of geoDef.elements) {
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
						group.add(link);
						partMeshes.push(link);
					}
					continue;
				}

				const mesh = buildElementMesh(el, palette);
				if (!mesh) continue;
				partMeshes.push(mesh);

				if (el.role === "cover") {
					coverGroup.add(mesh);
				} else if (el.role === "leftRocker") {
					leftRockerMesh = mesh;
					if (fixture.kind === "breaker") {
						group.add(mesh);
					} else {
						coverGroup.add(mesh);
					}
				} else if (el.role === "rightRocker") {
					rightRockerMesh = mesh;
					coverGroup.add(mesh);
				} else {
					group.add(mesh);
				}
			}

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
			const lightOffsetZ = geoDef?.lightOffsetZ ?? 0.255;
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

			if (allowPointLight) {
				bulbLight = new THREE.PointLight(0xffcb80, 0, 14, 2);
				bulbLight.position.set(0, 0, lightOffsetZ);
				bulbLight.shadow.mapSize.set(1024, 1024);
				bulbLight.shadow.bias = -0.0005;
				bulbLight.shadow.normalBias = 0.028;
				bulbLight.shadow.camera.near = 0.15;
				bulbLight.shadow.camera.far = 12;
				group.add(bulbLight);
			}
		}

		// Crisp Hover Highlight Ring around fixture perimeter (shown when crosshair targets this fixture)
		const ringInner = fixture.kind === "breaker" ? 0.29 : 0.145;
		const ringOuter = fixture.kind === "breaker" ? 0.325 : 0.172;
		const highlightRing = new THREE.Mesh(
			new THREE.RingGeometry(ringInner, ringOuter, 32),
			new THREE.MeshBasicMaterial({
				color: 0x38bdf8,
				side: THREE.DoubleSide,
				transparent: true,
				opacity: 0.9,
				depthTest: true,
			}),
		);
		highlightRing.position.z = 0.018;
		highlightRing.visible = false;
		group.add(highlightRing);

		const hitboxSize = geoDef?.hitboxSize ?? (fixture.kind === "breaker" ? [0.5, 0.62, 0.22] : [0.24, 0.24, 0.34]);
		const hitboxMesh = new THREE.Mesh(
			new THREE.BoxGeometry(hitboxSize[0], hitboxSize[1], hitboxSize[2]),
			new THREE.MeshBasicMaterial({ visible: false }),
		);
		hitboxMesh.position.z = hitboxSize[2] * 0.4;
		hitboxMesh.userData.fixtureId = fixture.id;
		hitboxMesh.layers.set(1);
		group.add(hitboxMesh);

		return {
			fixtureId: fixture.id,
			group,
			coverGroup,
			leftRockerMesh,
			rightRockerMesh,
			bulbGroup,
			bulbGlassMat,
			bulbLight,
			hitboxMesh,
			highlightRing,
			partMeshes,
		};
	},

	setFixtureHovered(handle: FixtureVisualHandle, hovered: boolean, accentHex = 0x38bdf8): void {
		handle.highlightRing.visible = hovered;
		if (hovered) {
			(handle.highlightRing.material as THREE.MeshBasicMaterial).color.setHex(accentHex);
		}
	},

	syncFixtureVisuals(
		handle: FixtureVisualHandle,
		fixture: ElectricalCatalogTypes.PlacedFixture,
		brightness: number,
		exploded: boolean,
		allowShadowCast = false,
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

		if (fixture.kind === "lamp") {
			handle.bulbGroup.visible = Boolean(fixture.installedBulb) && !exploded;
			if (handle.bulbGlassMat && fixture.installedBulb) {
				const def = ElectricalCatalog.BULBS[fixture.installedBulb.bulbType];
				if (fixture.installedBulb.burnedOut || exploded) {
					handle.bulbGlassMat.color.setHex(0x2a2523);
					handle.bulbGlassMat.emissive.setHex(0x000000);
					handle.bulbGlassMat.emissiveIntensity = 0;
				} else if (brightness > 0.02 && def) {
					handle.bulbGlassMat.color.set(def.colorHex);
					handle.bulbGlassMat.emissive.set(def.colorHex);
					handle.bulbGlassMat.emissiveIntensity = brightness * 2.8;
				} else {
					handle.bulbGlassMat.color.setHex(0xebe5d8);
					handle.bulbGlassMat.emissive.setHex(0x000000);
					handle.bulbGlassMat.emissiveIntensity = 0;
				}
			}
			if (handle.bulbLight) {
				if (fixture.installedBulb && !fixture.installedBulb.burnedOut && !exploded && brightness > 0.02) {
					const def = ElectricalCatalog.BULBS[fixture.installedBulb.bulbType];
					handle.bulbLight.color.set(def?.colorHex ?? "#ffcb80");
					const wattScale = Math.sqrt((def?.watts ?? 60) / 60);
					handle.bulbLight.intensity = brightness * 14.5 * Math.min(1.85, Math.max(0.55, wattScale));
					handle.bulbLight.castShadow = allowShadowCast;
				} else {
					handle.bulbLight.intensity = 0;
					handle.bulbLight.castShadow = false;
				}
			}
		}
	},
};
