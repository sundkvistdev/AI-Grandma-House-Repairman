import { ElectricalCatalog } from "./ElectricalCatalog";
import { ElectricalCatalogTypes } from "./ElectricalCatalogTypes";
import { CircuitSolverTypes } from "./CircuitSolverTypes";
import { WireColorConventions } from "./WireColorConventions";

interface ResistorEdge {
	a: number;
	b: number;
	resistance: number;
}

const MAINS_VOLTAGE_RMS = 230;
const MAINS_INTERNAL_IMPEDANCE = 0.25;
const SWITCH_CONTACT_RESISTANCE = 0.02;
const SPLICE_CONTACT_RESISTANCE = 0.004;
const LEAKAGE_CONDUCTANCE = 1e-9;

function solveLinearSystem(matrix: number[][], rhs: number[]): number[] {
	const n = rhs.length;
	const a = matrix.map((row) => row.slice());
	const b = rhs.slice();

	for (let col = 0; col < n; col++) {
		let pivotRow = col;
		let maxAbs = Math.abs(a[col][col]);
		for (let row = col + 1; row < n; row++) {
			const val = Math.abs(a[row][col]);
			if (val > maxAbs) {
				maxAbs = val;
				pivotRow = row;
			}
		}

		if (pivotRow !== col) {
			const tmpRow = a[col];
			a[col] = a[pivotRow];
			a[pivotRow] = tmpRow;
			const tmpB = b[col];
			b[col] = b[pivotRow];
			b[pivotRow] = tmpB;
		}

		const pivot = a[col][col];
		if (Math.abs(pivot) < 1e-12) {
			continue;
		}

		for (let row = col + 1; row < n; row++) {
			const factor = a[row][col] / pivot;
			if (factor === 0) {
				continue;
			}
			for (let k = col; k < n; k++) {
				a[row][k] -= factor * a[col][k];
			}
			b[row] -= factor * b[col];
		}
	}

	const x = new Array<number>(n).fill(0);
	for (let i = n - 1; i >= 0; i--) {
		let sum = b[i];
		for (let j = i + 1; j < n; j++) {
			sum -= a[i][j] * x[j];
		}
		const diag = a[i][i];
		x[i] = Math.abs(diag) > 1e-12 ? sum / diag : 0;
	}
	return x;
}

function getSwitchInternalEdges(
	fixture: ElectricalCatalogTypes.PlacedFixture,
): Array<[string, string]> {
	const sub = fixture.subType as ElectricalCatalogTypes.SwitchTypeId;
	if (sub === "type1") {
		return fixture.leftRockerOn ? [["L_IN", "L_OUT"]] : [];
	}
	if (sub === "type5") {
		const edges: Array<[string, string]> = [];
		if (fixture.leftRockerOn) {
			edges.push(["L_IN", "L_OUT1"]);
		}
		if (fixture.rightRockerOn) {
			edges.push(["L_IN", "L_OUT2"]);
		}
		return edges;
	}
	if (sub === "type6") {
		return fixture.leftRockerOn ? [["COM", "L1"]] : [["COM", "L2"]];
	}
	if (sub === "type7") {
		if (fixture.leftRockerOn) {
			return [
				["A1", "B1"],
				["A2", "B2"],
			];
		}
		return [
			["A1", "B2"],
			["A2", "B1"],
		];
	}
	return [];
}

function resolveFixtureNodeKey(fixtureId: string, localNodeId: string): string {
	if (localNodeId.startsWith("term:")) {
		return `${fixtureId}:${localNodeId.slice(5)}`;
	}
	if (localNodeId.startsWith("core:")) {
		return `${fixtureId}:${localNodeId}`;
	}
	return `${fixtureId}:${localNodeId}`;
}

export const CircuitSolver = {
	solve(
		fixtures: ElectricalCatalogTypes.PlacedFixture[],
		cables: ElectricalCatalogTypes.PlacedCable[],
		mainsBreakerOn: boolean,
		colorConvention: ElectricalCatalogTypes.WireColorConventionId = "eu_iec",
	): CircuitSolverTypes.CircuitSimulationResult {
		const nodeIndexMap = new Map<string, number>();
		const nodeKeys: string[] = [];

		const getOrCreateNode = (key: string): number => {
			const existing = nodeIndexMap.get(key);
			if (existing !== undefined) {
				return existing;
			}
			const idx = nodeKeys.length;
			nodeKeys.push(key);
			nodeIndexMap.set(key, idx);
			return idx;
		};

		const groundKey = "GND_REF";
		const groundIdx = getOrCreateNode(groundKey);
		const liveSourceKey = "IDEAL_230V";
		const liveSourceIdx = getOrCreateNode(liveSourceKey);

		const fixtureMap = new Map<string, ElectricalCatalogTypes.PlacedFixture>();
		for (const f of fixtures) {
			fixtureMap.set(f.id, f);
			if (f.exploded) {
				continue;
			}
			const defs = ElectricalCatalog.getTerminalsForFixture(f);
			for (const d of defs) {
				getOrCreateNode(`${f.id}:${d.id}`);
			}
		}

		const edges: ResistorEdge[] = [];

		// Wire breaker terminals to supply
		for (const f of fixtures) {
			if (f.kind === "breaker" && !f.exploded) {
				const nIdx = getOrCreateNode(`${f.id}:N_MAIN`);
				const peIdx = getOrCreateNode(`${f.id}:PE_MAIN`);
				edges.push({ a: nIdx, b: groundIdx, resistance: 0.01 });
				edges.push({ a: peIdx, b: groundIdx, resistance: 0.05 });

				if (mainsBreakerOn) {
					const lIdx = getOrCreateNode(`${f.id}:L_MAIN`);
					edges.push({
						a: liveSourceIdx,
						b: lIdx,
						resistance: MAINS_INTERNAL_IMPEDANCE,
					});
				}
			}
		}

		// Switch internal mechanical contacts
		for (const f of fixtures) {
			if (f.kind !== "switch" || f.exploded) {
				continue;
			}
			const internalLinks = getSwitchInternalEdges(f);
			for (const [tA, tB] of internalLinks) {
				const idxA = getOrCreateNode(`${f.id}:${tA}`);
				const idxB = getOrCreateNode(`${f.id}:${tB}`);
				edges.push({ a: idxA, b: idxB, resistance: SWITCH_CONTACT_RESISTANCE });
			}
		}

		// User-defined arbitrary internal node-to-node links (core-to-core splices, terminal jumpers, core-to-terminal)
		for (const f of fixtures) {
			if (f.exploded || !f.internalConnections) {
				continue;
			}
			for (const conn of f.internalConnections) {
				const keyA = resolveFixtureNodeKey(f.id, conn.from);
				const keyB = resolveFixtureNodeKey(f.id, conn.to);
				const idxA = getOrCreateNode(keyA);
				const idxB = getOrCreateNode(keyB);
				if (idxA !== idxB) {
					edges.push({ a: idxA, b: idxB, resistance: SPLICE_CONTACT_RESISTANCE });
				}
			}
		}

		// Lamp filament / driver loads
		for (const f of fixtures) {
			if (f.kind !== "lamp" || f.exploded) {
				continue;
			}
			if (f.installedBulb && !f.installedBulb.burnedOut) {
				const bulbDef = ElectricalCatalog.BULBS[f.installedBulb.bulbType];
				if (bulbDef) {
					const rBulb = (MAINS_VOLTAGE_RMS * MAINS_VOLTAGE_RMS) / bulbDef.watts;
					const idxL = getOrCreateNode(`${f.id}:L`);
					const idxN = getOrCreateNode(`${f.id}:N`);
					edges.push({ a: idxL, b: idxN, resistance: rBulb });
				}
			}
		}

		// Cable core resistances + legacy coreConnections bindings
		for (const cable of cables) {
			if (cable.melted) {
				continue;
			}
			const startFix = fixtureMap.get(cable.start.fixtureId);
			const endFix = fixtureMap.get(cable.end.fixtureId);
			if (!startFix || !endFix || startFix.exploded || endFix.exploded) {
				continue;
			}
			const rCore = Math.max(0.005, cable.resistancePerCoreOhm);

			for (let c = 0; c < cable.spec.coreCount; c++) {
				const coreStartIdx = getOrCreateNode(`${cable.start.fixtureId}:core:${cable.id}:${c}`);
				const coreEndIdx = getOrCreateNode(`${cable.end.fixtureId}:core:${cable.id}:${c}`);
				edges.push({ a: coreStartIdx, b: coreEndIdx, resistance: rCore });

				const termStart = cable.coreConnections[`${cable.start.fixtureId}:${c}`];
				if (termStart) {
					const termIdx = getOrCreateNode(`${cable.start.fixtureId}:${termStart}`);
					edges.push({ a: coreStartIdx, b: termIdx, resistance: SPLICE_CONTACT_RESISTANCE });
				}
				const termEnd = cable.coreConnections[`${cable.end.fixtureId}:${c}`];
				if (termEnd) {
					const termIdx = getOrCreateNode(`${cable.end.fixtureId}:${termEnd}`);
					edges.push({ a: coreEndIdx, b: termIdx, resistance: SPLICE_CONTACT_RESISTANCE });
				}
			}
		}

		// Build conductance matrix
		const n = nodeKeys.length;
		const G: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
		const I: number[] = new Array<number>(n).fill(0);

		for (let i = 0; i < n; i++) {
			G[i][i] += LEAKAGE_CONDUCTANCE;
		}

		const stiffConductance = 1e6;
		G[groundIdx][groundIdx] += stiffConductance;
		I[groundIdx] += 0;

		if (mainsBreakerOn) {
			G[liveSourceIdx][liveSourceIdx] += stiffConductance;
			I[liveSourceIdx] += stiffConductance * MAINS_VOLTAGE_RMS;
		} else {
			G[liveSourceIdx][liveSourceIdx] += stiffConductance;
			I[liveSourceIdx] += 0;
		}

		for (const edge of edges) {
			const g = 1 / Math.max(1e-4, edge.resistance);
			G[edge.a][edge.a] += g;
			G[edge.b][edge.b] += g;
			G[edge.a][edge.b] -= g;
			G[edge.b][edge.a] -= g;
		}

		const voltages = solveLinearSystem(G, I);
		const nodeVoltages: Record<string, number> = {};
		for (let i = 0; i < n; i++) {
			nodeVoltages[nodeKeys[i]] = Number(voltages[i].toFixed(2));
		}

		const hazards: CircuitSolverTypes.HazardEvent[] = [];
		let shortCircuitDetected = false;
		let totalCurrentA = 0;

		// Compute mains current from liveSourceIdx to breaker L_MAIN
		for (const f of fixtures) {
			if (f.kind === "breaker" && !f.exploded && mainsBreakerOn) {
				const lIdx = nodeIndexMap.get(`${f.id}:L_MAIN`);
				if (lIdx !== undefined) {
					const vL = voltages[lIdx];
					const iMains = Math.abs((voltages[liveSourceIdx] - vL) / MAINS_INTERNAL_IMPEDANCE);
					totalCurrentA += iMains;
					if (iMains > 32) {
						shortCircuitDetected = true;
						hazards.push({
							kind: "short_circuit",
							fixtureId: f.id,
							message: `Dead short detected (${iMains.toFixed(0)} A surge)! MCB tripped.`,
							severity: "critical",
						});
					}
				}
			}
		}

		// Update per-core telemetry on cables
		for (const cable of cables) {
			const updatedCores: ElectricalCatalogTypes.CoreRuntimeState[] = [];
			const rCore = Math.max(0.005, cable.resistancePerCoreOhm);

			for (let c = 0; c < cable.spec.coreCount; c++) {
				const swatch = WireColorConventions.getCoreSwatch(colorConvention, cable.spec.coreCount, c);
				const idxStart = nodeIndexMap.get(`${cable.start.fixtureId}:core:${cable.id}:${c}`);
				const idxEnd = nodeIndexMap.get(`${cable.end.fixtureId}:core:${cable.id}:${c}`);

				let vCore = 0;
				let iCore = 0;
				if (!cable.melted && idxStart !== undefined && idxEnd !== undefined) {
					const vA = voltages[idxStart];
					const vB = voltages[idxEnd];
					vCore = Math.max(Math.abs(vA), Math.abs(vB));
					iCore = Math.abs(vA - vB) / rCore;
				}

				const pLoss = iCore * iCore * cable.resistancePerCoreOhm;
				const overloaded = iCore > cable.spec.maxSafeCurrentA * 1.15;
				if (overloaded && !shortCircuitDetected) {
					hazards.push({
						kind: "wire_melt",
						cableId: cable.id,
						message: `Cable ${cable.spec.name} overloaded (${iCore.toFixed(1)} A > ${cable.spec.maxSafeCurrentA} A max)!`,
						severity: "critical",
					});
				}

				updatedCores.push({
					coreIndex: c,
					role: swatch.role,
					colorHex: swatch.primaryHex,
					resistanceOhm: Number(cable.resistancePerCoreOhm.toFixed(4)),
					voltageV: Number(vCore.toFixed(1)),
					currentA: Number(iCore.toFixed(3)),
					powerLossW: Number(pLoss.toFixed(2)),
					overloaded,
				});
			}
			cable.cores = updatedCores;
		}

		// Evaluate lamps
		const lamps: Record<string, CircuitSolverTypes.LampRuntimeState> = {};
		let totalLoadWatts = 0;

		for (const f of fixtures) {
			if (f.kind !== "lamp") {
				continue;
			}
			const baseDef = ElectricalCatalog.LAMP_BASES[f.subType as ElectricalCatalogTypes.LampBaseTypeId];
			const vL = nodeVoltages[`${f.id}:L`] ?? 0;
			const vN = nodeVoltages[`${f.id}:N`] ?? 0;
			const vPE = nodeVoltages[`${f.id}:PE`] ?? 0;
			const diffV = Math.abs(vL - vN);

			let currentA = 0;
			let powerW = 0;
			let brightness = 0;
			let lit = false;

			if (!f.exploded && f.installedBulb && !f.installedBulb.burnedOut) {
				const bulbDef = ElectricalCatalog.BULBS[f.installedBulb.bulbType];
				if (bulbDef) {
					const rBulb = (MAINS_VOLTAGE_RMS * MAINS_VOLTAGE_RMS) / bulbDef.watts;
					currentA = diffV / rBulb;
					powerW = diffV * currentA;
					totalLoadWatts += powerW;

					if (diffV >= 110) {
						lit = true;
						const voltageFactor = Math.min(1.25, Math.pow(diffV / MAINS_VOLTAGE_RMS, 1.6));
						const wearFactor = 1 - Math.min(0.45, f.installedBulb.wear / 220);
						const warmupFactor =
							f.installedBulb.bulbType === "mercury_23"
								? 0.14 + 0.52 * f.installedBulb.warmupProgress
								: 0.25 + 0.75 * f.installedBulb.warmupProgress;
						brightness = Math.max(0.05, Math.min(1.15, voltageFactor * wearFactor * warmupFactor));
					}

					if (diffV > MAINS_VOLTAGE_RMS * bulbDef.maxOvervoltageRatio) {
						hazards.push({
							kind: "bulb_overload",
							fixtureId: f.id,
							message: `${bulbDef.name} over-volted (${diffV.toFixed(0)} V)!`,
							severity: "critical",
						});
					}
				}
			}

			const chassisVoltageV = baseDef?.isConductiveChassis ? Math.abs(vPE) : 0;
			const shockHazard = baseDef?.isConductiveChassis ? chassisVoltageV > 45 : false;
			const exposedLiveHazard = f.coverRemoved && Math.max(Math.abs(vL), Math.abs(vN), Math.abs(vPE)) > 45;

			if (shockHazard) {
				hazards.push({
					kind: "shock_hazard",
					fixtureId: f.id,
					message: `Live voltage (${chassisVoltageV.toFixed(0)} V) on ${baseDef?.name ?? "lamp"} metal chassis!`,
					severity: "critical",
				});
			}

			lamps[f.id] = {
				fixtureId: f.id,
				terminalVoltageDiffV: Number(diffV.toFixed(1)),
				currentA: Number(currentA.toFixed(3)),
				powerW: Number(powerW.toFixed(1)),
				brightness: Number(brightness.toFixed(3)),
				lit,
				chassisVoltageV: Number(chassisVoltageV.toFixed(1)),
				shockHazard,
				exposedLiveHazard,
			};
		}

		// Evaluate switches (check both terminal screws and internal core splices)
		const switches: Record<string, CircuitSolverTypes.SwitchRuntimeState> = {};
		for (const f of fixtures) {
			if (f.kind !== "switch") {
				continue;
			}
			const defs = ElectricalCatalog.getTerminalsForFixture(f);
			let maxV = 0;
			for (const d of defs) {
				maxV = Math.max(maxV, Math.abs(nodeVoltages[`${f.id}:${d.id}`] ?? 0));
			}
			for (const cab of cables) {
				if (cab.start.fixtureId === f.id || cab.end.fixtureId === f.id) {
					for (let c = 0; c < cab.spec.coreCount; c++) {
						maxV = Math.max(maxV, Math.abs(nodeVoltages[`${f.id}:core:${cab.id}:${c}`] ?? 0));
					}
				}
			}
			const vPE = Math.abs(nodeVoltages[`${f.id}:PE`] ?? 0);
			const exposedLiveHazard = f.coverRemoved && maxV > 45;
			if (vPE > 45) {
				hazards.push({
					kind: "shock_hazard",
					fixtureId: f.id,
					message: `Switch earth terminal PE energized at ${vPE.toFixed(0)} V!`,
					severity: "critical",
				});
			}
			switches[f.id] = {
				fixtureId: f.id,
				livePresent: maxV > 45,
				chassisVoltageV: Number(vPE.toFixed(1)),
				exposedLiveHazard,
			};
		}

		return {
			breakerTripped: shortCircuitDetected || !mainsBreakerOn,
			totalLoadWatts: Number(totalLoadWatts.toFixed(1)),
			totalCurrentA: Number(totalCurrentA.toFixed(2)),
			nodeVoltages,
			lamps,
			switches,
			hazards,
			shortCircuitDetected,
		};
	},

	getNodeVoltage(
		simResult: CircuitSolverTypes.CircuitSimulationResult,
		fixtureId: string,
		localNodeId: string,
	): number {
		const key = resolveFixtureNodeKey(fixtureId, localNodeId);
		return Math.abs(simResult.nodeVoltages[key] ?? 0);
	},

	evaluateMissionTasks(
		tasks: ElectricalCatalogTypes.MissionTaskDefinition[],
		fixtures: ElectricalCatalogTypes.PlacedFixture[],
		cables: ElectricalCatalogTypes.PlacedCable[],
		grandmaPassed: boolean,
	): CircuitSolverTypes.TaskCompletionStatus[] {
		const cloneFixtures = (src: ElectricalCatalogTypes.PlacedFixture[]) =>
			src.map((f) => ({
				...f,
				installedBulb: f.installedBulb ? { ...f.installedBulb } : null,
				internalConnections: f.internalConnections?.map((ic) => ({ ...ic })),
			}));
		const cloneCables = (src: ElectricalCatalogTypes.PlacedCable[]) =>
			src.map((c) => ({
				...c,
				coreConnections: { ...c.coreConnections },
				cores: c.cores.map((core) => ({ ...core })),
			}));

		return tasks.map((task) => {
			if (task.isGrandmaInspection) {
				return {
					taskId: task.id,
					completed: grandmaPassed,
					reason: grandmaPassed
						? "Grandma inspected every room safely."
						: "Complete wiring and meet Grandma in her upstairs bedroom for the 3:00 AM walkthrough.",
				};
			}

			const roomSwitches = fixtures.filter(
				(f) => f.kind === "switch" && f.room === task.room && !f.exploded,
			);
			const roomLamps = fixtures.filter(
				(f) => f.kind === "lamp" && f.room === task.room && !f.exploded,
			);

			if (task.requiredLampTypes && roomLamps.length === 0) {
				return { taskId: task.id, completed: false, reason: `Mount a lamp base in the ${task.room}.` };
			}
			const matchingLamp = roomLamps.find(
				(l) => !task.requiredLampTypes || task.requiredLampTypes.includes(l.subType as ElectricalCatalogTypes.LampBaseTypeId),
			);
			if (!matchingLamp) {
				return {
					taskId: task.id,
					completed: false,
					reason: `Requires ${task.requiredLampTypes?.join(" or ")} in ${task.room}.`,
				};
			}
			if (!matchingLamp.installedBulb || matchingLamp.installedBulb.burnedOut) {
				return { taskId: task.id, completed: false, reason: `Install a working bulb in the ${task.room} lamp.` };
			}
			if (
				task.requiredBulbCategory &&
				!task.requiredBulbCategory.includes(matchingLamp.installedBulb.bulbType)
			) {
				return {
					taskId: task.id,
					completed: false,
					reason: `Wrong bulb type in ${task.room} lamp.`,
				};
			}

			const matchingSwitches = roomSwitches.filter(
				(s) => !task.requiredSwitchTypes || task.requiredSwitchTypes.includes(s.subType as ElectricalCatalogTypes.SwitchTypeId),
			);
			const reqCount = task.requiredSwitchCount ?? 1;
			if (matchingSwitches.length < reqCount) {
				return {
					taskId: task.id,
					completed: false,
					reason: `Mount ${reqCount} required switch(es) in the ${task.room}.`,
				};
			}

			if (task.requireClosedCover) {
				if (matchingLamp.coverRemoved) {
					return { taskId: task.id, completed: false, reason: `Screw the lamp cover back on in ${task.room}.` };
				}
				if (matchingSwitches.some((s) => s.coverRemoved)) {
					return { taskId: task.id, completed: false, reason: `Screw all switch lids back on in ${task.room}.` };
				}
			}

			if (task.requireTwoWayToggle && matchingSwitches.length >= 2) {
				const swA = matchingSwitches[0];
				const swB = matchingSwitches[1];
				const states: boolean[][] = [
					[false, false],
					[true, false],
					[false, true],
					[true, true],
				];
				const results: boolean[] = [];
				let anyHazard = false;

				for (const [aOn, bOn] of states) {
					const simFixtures = cloneFixtures(fixtures);
					const simCables = cloneCables(cables);
					for (const sf of simFixtures) {
						if (sf.id === swA.id) sf.leftRockerOn = aOn;
						if (sf.id === swB.id) sf.leftRockerOn = bOn;
					}
					const sim = CircuitSolver.solve(simFixtures, simCables, true);
					const lampRes = sim.lamps[matchingLamp.id];
					if (sim.shortCircuitDetected || lampRes?.shockHazard) {
						anyHazard = true;
					}
					results.push(Boolean(lampRes?.lit));
				}

				if (anyHazard) {
					return { taskId: task.id, completed: false, reason: `Fault or shock hazard detected on ${task.room} circuit!` };
				}
				const xorValid =
					results[0] !== results[1] &&
					results[0] !== results[2] &&
					results[3] !== results[1] &&
					results[3] !== results[2];
				if (!xorValid) {
					return {
						taskId: task.id,
						completed: false,
						reason: `Both Type 6 switches must toggle the ${task.room} lamp from either end.`,
					};
				}
			} else if (task.requireIndependentControl && matchingSwitches.length >= 1) {
				const sw = matchingSwitches[0];
				const outcomes: boolean[] = [];
				let anyHazard = false;

				const modes: Array<[boolean, boolean]> =
					sw.subType === "type5"
						? [
								[false, false],
								[true, false],
								[false, true],
							]
						: [
								[false, false],
								[true, false],
							];

				for (const [leftOn, rightOn] of modes) {
					const simFixtures = cloneFixtures(fixtures);
					const simCables = cloneCables(cables);
					for (const sf of simFixtures) {
						if (sf.id === sw.id) {
							sf.leftRockerOn = leftOn;
							sf.rightRockerOn = rightOn;
						}
					}
					const sim = CircuitSolver.solve(simFixtures, simCables, true);
					const lampRes = sim.lamps[matchingLamp.id];
					if (sim.shortCircuitDetected || lampRes?.shockHazard) {
						anyHazard = true;
					}
					outcomes.push(Boolean(lampRes?.lit));
				}

				if (anyHazard) {
					return { taskId: task.id, completed: false, reason: `Fault or shock hazard detected on ${task.room} circuit!` };
				}
				const hasOn = outcomes.some((x) => x);
				const hasOff = outcomes.some((x) => !x);
				if (!hasOn || !hasOff) {
					return {
						taskId: task.id,
						completed: false,
						reason: `Switch must actively turn the ${task.room} light ON and OFF.`,
					};
				}
			}

			return {
				taskId: task.id,
				completed: true,
				reason: `${task.title} wired & verified.`,
			};
		});
	},
};
