import * as THREE from "three";
import { HouseLayout } from "../simulation/HouseLayout";

export interface GrandmaActorHandle {
	group: THREE.Group;
	leftLeg: THREE.Mesh;
	rightLeg: THREE.Mesh;
	leftArm: THREE.Mesh;
	rightArm: THREE.Mesh;
	hitbox: THREE.Mesh;
	contactShadow: THREE.Mesh;
}

export const GrandmaActor = {
	create(): GrandmaActorHandle {
		const group = new THREE.Group();

		const robeMat = new THREE.MeshStandardMaterial({ color: 0x745873, roughness: 0.85, metalness: 0.02 });
		const skinMat = new THREE.MeshStandardMaterial({ color: 0xebc6ae, roughness: 0.72, metalness: 0.0 });
		const hairMat = new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.78, metalness: 0.05 });
		const slipperMat = new THREE.MeshStandardMaterial({ color: 0xb85866, roughness: 0.88 });
		const glassesMat = new THREE.MeshStandardMaterial({ color: 0xd8ad4f, roughness: 0.25, metalness: 0.9 });

		const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 6, 10), slipperMat);
		leftLeg.position.set(-0.1, 0.22, 0);
		leftLeg.castShadow = true;
		group.add(leftLeg);

		const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 6, 10), slipperMat);
		rightLeg.position.set(0.1, 0.22, 0);
		rightLeg.castShadow = true;
		group.add(rightLeg);

		const torsoPts = [
			new THREE.Vector2(0.24, 0.24),
			new THREE.Vector2(0.22, 0.65),
			new THREE.Vector2(0.18, 1.15),
			new THREE.Vector2(0.11, 1.32),
		];
		const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), robeMat);
		torso.castShadow = true;
		torso.receiveShadow = true;
		group.add(torso);

		const shawl = new THREE.Mesh(
			new THREE.TorusGeometry(0.15, 0.04, 8, 16),
			new THREE.MeshStandardMaterial({ color: 0xded4c3, roughness: 0.9 }),
		);
		shawl.rotation.x = Math.PI / 2;
		shawl.position.y = 1.24;
		shawl.castShadow = true;
		group.add(shawl);

		const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.36, 6, 10), robeMat);
		leftArm.position.set(-0.23, 1.02, 0);
		leftArm.castShadow = true;
		group.add(leftArm);

		const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.36, 6, 10), robeMat);
		rightArm.position.set(0.23, 1.02, 0);
		rightArm.castShadow = true;
		group.add(rightArm);

		const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat);
		head.position.y = 1.46;
		head.castShadow = true;
		group.add(head);

		const hairCap = new THREE.Mesh(
			new THREE.SphereGeometry(0.152, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
			hairMat,
		);
		hairCap.position.y = 1.48;
		hairCap.rotation.x = -0.22;
		hairCap.castShadow = true;
		group.add(hairCap);

		const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), hairMat);
		bun.position.set(0, 1.56, -0.13);
		bun.castShadow = true;
		group.add(bun);

		const lensL = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 6, 14), glassesMat);
		lensL.position.set(-0.048, 1.47, 0.138);
		group.add(lensL);

		const lensR = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 6, 14), glassesMat);
		lensR.position.set(0.048, 1.47, 0.138);
		group.add(lensR);

		const contactShadow = new THREE.Mesh(
			new THREE.CircleGeometry(0.32, 20),
			new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.42, depthWrite: false }),
		);
		contactShadow.rotation.x = -Math.PI / 2;
		contactShadow.position.y = 0.018;
		group.add(contactShadow);

		const hitbox = new THREE.Mesh(
			new THREE.BoxGeometry(0.65, 1.65, 0.65),
			new THREE.MeshBasicMaterial({ visible: false }),
		);
		hitbox.position.y = 0.85;
		hitbox.userData.grandmaInteract = true;
		hitbox.layers.set(1);
		group.add(hitbox);

		GrandmaActor.setSleepingPose(group);

		return {
			group,
			leftLeg,
			rightLeg,
			leftArm,
			rightArm,
			hitbox,
			contactShadow,
		};
	},

	setSleepingPose(group: THREE.Group): void {
		const bedPose = HouseLayout.getHouseBundle().meta.grandmaBedPose;
		group.position.set(bedPose.position.x, bedPose.position.y, bedPose.position.z);
		group.rotation.set(bedPose.rotation[0], bedPose.rotation[1], bedPose.rotation[2]);
	},

	animateWalk(
		handle: GrandmaActorHandle,
		distanceWalked: number,
		shocked: boolean,
		timeSec: number,
		reachProgress = 0,
	): void {
		handle.group.rotation.x = reachProgress * 0.09;
		handle.group.rotation.z = shocked ? Math.sin(timeSec * 45) * 0.16 : 0;
		if (shocked) {
			handle.leftArm.rotation.x = -2.1;
			handle.rightArm.rotation.x = -2.1;
			handle.rightArm.position.z = 0;
			return;
		}
		const swing = Math.sin(distanceWalked * 4.2) * 0.42;
		handle.leftLeg.rotation.x = swing;
		handle.rightLeg.rotation.x = -swing;
		handle.leftArm.rotation.x = -swing * 0.65;

		if (reachProgress > 0.02) {
			handle.rightArm.rotation.x = THREE.MathUtils.lerp(swing * 0.65, -1.5, reachProgress);
			handle.rightArm.position.set(0.21, 1.02 + reachProgress * 0.16, reachProgress * 0.22);
		} else {
			handle.rightArm.rotation.x = swing * 0.65;
			handle.rightArm.position.set(0.23, 1.02, 0);
		}
	},
};
