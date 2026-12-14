import React, { useState } from "react";
import { Box, CheckSquare, Combine, FileCode2, Layers, Plus, Scissors, Sparkles, Triangle } from "lucide-react";
import { MeshModelerTypes } from "../../modeling/MeshModelerTypes";
import { MeshModelerCore } from "../../modeling/MeshModelerCore";
import { PartCatalogLoaderTypes } from "../../simulation/PartCatalogLoaderTypes";

export interface PartModelerPanelProps {
	meta: PartCatalogLoaderTypes.PartMetadataFile;
	geo: PartCatalogLoaderTypes.FixtureGeometryDefinition;
	primaryKey: string | null;
	currentElement: PartCatalogLoaderTypes.PartGeometryElement | null;
	currentEditableMesh: MeshModelerTypes.EditableMeshData | null;
	currentEdges: Array<[number, number]>;
	meshEditMode: MeshModelerTypes.MeshEditSelectionMode;
	selectedVerts: number[];
	selectedEdges: number[];
	selectedFaces: number[];
	materialsList: string[];
	onChangeMeshEditMode: (mode: MeshModelerTypes.MeshEditSelectionMode) => void;
	onChangeSelectedVerts: (verts: number[]) => void;
	onChangeSelectedEdges: (edges: number[]) => void;
	onChangeSelectedFaces: (faces: number[]) => void;
	onApplyMeshEdit: (
		mutator: (mesh: MeshModelerTypes.EditableMeshData) => MeshModelerTypes.EditableMeshData,
		summary: string,
	) => void;
	onSpawnPrimitiveElement: (
		params: MeshModelerTypes.PrimitiveBuildParams,
		material: string,
		label: string,
	) => void;
	onRunCsgOperation: (
		op: MeshModelerTypes.CsgBooleanOp,
		sourceMode: "primitive" | "element",
		primParams: MeshModelerTypes.PrimitiveBuildParams,
		targetElIndex: number,
		removeTargetElement: boolean,
	) => void;
	onBakeElementObj: () => void;
	onBakeWholePartObj: () => void;
}

export const PartModelerPanel: React.FC<PartModelerPanelProps> = ({
	geo,
	primaryKey,
	currentElement,
	currentEditableMesh,
	currentEdges,
	meshEditMode,
	selectedVerts,
	selectedEdges,
	selectedFaces,
	materialsList,
	onChangeMeshEditMode,
	onChangeSelectedVerts,
	onChangeSelectedEdges,
	onChangeSelectedFaces,
	onApplyMeshEdit,
	onSpawnPrimitiveElement,
	onRunCsgOperation,
	onBakeElementObj,
	onBakeWholePartObj,
}) => {
	// Spawn primitive state
	const [spawnKind, setSpawnKind] = useState<MeshModelerTypes.PrimitivePresetKind>("box");
	const [spawnMaterial, setSpawnMaterial] = useState<string>(materialsList[0] ?? "steelBrushed");
	const [spawnPos, setSpawnPos] = useState<[number, number, number]>([0, 0.25, 0]);
	const [spawnSize, setSpawnSize] = useState<[number, number, number]>([0.3, 0.3, 0.3]);
	const [spawnScale, setSpawnScale] = useState<[number, number, number]>([1, 1, 1]);
	const [spawnRadius, setSpawnRadius] = useState<number>(0.18);
	const [spawnHeight, setSpawnHeight] = useState<number>(0.4);

	// Custom triangle builder state
	const [triP0, setTriP0] = useState<[number, number, number]>([-0.15, 0, 0]);
	const [triP1, setTriP1] = useState<[number, number, number]>([0.15, 0, 0]);
	const [triP2, setTriP2] = useState<[number, number, number]>([0, 0.26, 0]);

	// Sub-object transform & extrusion state
	const [moveDelta, setMoveDelta] = useState<[number, number, number]>([0, 0.05, 0]);
	const [extrudeDist, setExtrudeDist] = useState<number>(0.08);
	const [extrudeInset, setExtrudeInset] = useState<number>(0.1);

	// CSG Boolean state
	const [csgOp, setCsgOp] = useState<MeshModelerTypes.CsgBooleanOp>("subtract");
	const [csgSourceMode, setCsgSourceMode] = useState<"primitive" | "element">("primitive");
	const [csgPrimKind, setCsgPrimKind] = useState<MeshModelerTypes.PrimitivePresetKind>("box");
	const [csgPrimPos, setCsgPrimPos] = useState<[number, number, number]>([0, 0, 0]);
	const [csgPrimRotDeg, setCsgPrimRotDeg] = useState<[number, number, number]>([0, 0, 0]);
	const [csgPrimSize, setCsgPrimSize] = useState<[number, number, number]>([0.16, 0.16, 0.4]);
	const [csgPrimScale, setCsgPrimScale] = useState<[number, number, number]>([1, 1, 1]);
	const [csgPrimRadius, setCsgPrimRadius] = useState<number>(0.12);
	const [csgPrimHeight, setCsgPrimHeight] = useState<number>(0.36);
	const [csgTargetElIndex, setCsgTargetElIndex] = useState<number>(0);
	const [csgDeleteTargetEl, setCsgDeleteTargetEl] = useState<boolean>(true);

	const selectedElIdx = primaryKey?.startsWith("el:") ? Number(primaryKey.slice(3)) : -1;

	const toggleInList = (list: number[], val: number): number[] =>
		list.includes(val) ? list.filter((x) => x !== val) : [...list, val];

	return (
		<div className="space-y-1.5 text-xs">
			{/* Sub-Object Edit Mode Switcher */}
			<div className="rounded border border-amber-500/40 bg-[#0b0e14] p-1.5">
				<div className="mb-1 flex items-center justify-between">
					<span className="text-[11px] font-bold text-amber-300">Sub-Object Selection Mode</span>
					{currentEditableMesh && (
						<span className="font-mono text-[10px] text-stone-400">
							V:{currentEditableMesh.vertices.length} · E:{currentEdges.length} · F:{currentEditableMesh.faces.length}
						</span>
					)}
				</div>
				<div className="grid grid-cols-4 gap-1">
					{(
						[
							["object", "Object"],
							["vertex", "Vertex"],
							["edge", "Edge"],
							["face", "Face"],
						] as const
					).map(([m, lbl]) => (
						<button
							key={m}
							type="button"
							data-testid={`mesh-mode-${m}`}
							onClick={() => onChangeMeshEditMode(m)}
							className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
								meshEditMode === m
									? "bg-amber-500 text-stone-950"
									: "bg-stone-800 text-stone-300 hover:bg-stone-700"
							}`}
						>
							{lbl}
						</button>
					))}
				</div>
			</div>

			{/* Scaled Primitive Spawner */}
			<div className="space-y-1 rounded border border-stone-700 bg-[#0b0e14] p-1.5">
				<div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
					<Box className="h-3 w-3" />
					<span>Spawn Scaled Primitive Element</span>
				</div>
				<div className="grid grid-cols-2 gap-1.5">
					<label className="text-[10px] text-stone-400">
						Primitive Shape
						<select
							data-testid="modeler-spawn-shape"
							value={spawnKind}
							onChange={(e) => setSpawnKind(e.target.value as MeshModelerTypes.PrimitivePresetKind)}
							className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1.5 py-1 text-[11px] text-stone-100"
						>
							<option value="box">box</option>
							<option value="cylinder">cylinder</option>
							<option value="cone">cone</option>
							<option value="sphere">sphere</option>
							<option value="wedge">wedge</option>
							<option value="triangle">triangle (single tri)</option>
						</select>
					</label>
					<label className="text-[10px] text-stone-400">
						Material
						<select
							value={spawnMaterial}
							onChange={(e) => setSpawnMaterial(e.target.value)}
							className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1.5 py-1 text-[11px] text-stone-100"
						>
							{materialsList.map((m) => (
								<option key={m} value={m}>
									{m}
								</option>
							))}
						</select>
					</label>
				</div>

				<div className="grid grid-cols-3 gap-1">
					{(["Pos X", "Pos Y", "Pos Z"] as const).map((lbl, i) => (
						<label key={lbl} className="text-[10px] text-stone-400">
							{lbl}
							<input
								type="number"
								step={0.05}
								value={spawnPos[i]}
								onChange={(e) => {
									const next: [number, number, number] = [...spawnPos];
									next[i] = Number(e.target.value) || 0;
									setSpawnPos(next);
								}}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
							/>
						</label>
					))}
				</div>

				<div className="grid grid-cols-3 gap-1">
					{(["Scale X", "Scale Y", "Scale Z"] as const).map((lbl, i) => (
						<label key={lbl} className="text-[10px] text-stone-400">
							{lbl}
							<input
								type="number"
								step={0.1}
								min={0.05}
								value={spawnScale[i]}
								onChange={(e) => {
									const next: [number, number, number] = [...spawnScale];
									next[i] = Math.max(0.05, Number(e.target.value) || 1);
									setSpawnScale(next);
								}}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
							/>
						</label>
					))}
				</div>

				{(spawnKind === "box" || spawnKind === "wedge") && (
					<div className="grid grid-cols-3 gap-1">
						{(["Size W", "Size H", "Size D"] as const).map((lbl, i) => (
							<label key={lbl} className="text-[10px] text-stone-400">
								{lbl}
								<input
									type="number"
									step={0.05}
									min={0.02}
									value={spawnSize[i]}
									onChange={(e) => {
										const next: [number, number, number] = [...spawnSize];
										next[i] = Math.max(0.02, Number(e.target.value) || 0.1);
										setSpawnSize(next);
									}}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
								/>
							</label>
						))}
					</div>
				)}

				{(spawnKind === "cylinder" || spawnKind === "cone" || spawnKind === "sphere") && (
					<div className="grid grid-cols-2 gap-1">
						<label className="text-[10px] text-stone-400">
							Radius
							<input
								type="number"
								step={0.02}
								min={0.02}
								value={spawnRadius}
								onChange={(e) => setSpawnRadius(Math.max(0.02, Number(e.target.value) || 0.1))}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
							/>
						</label>
						{spawnKind !== "sphere" && (
							<label className="text-[10px] text-stone-400">
								Height
								<input
									type="number"
									step={0.05}
									min={0.02}
									value={spawnHeight}
									onChange={(e) => setSpawnHeight(Math.max(0.02, Number(e.target.value) || 0.2))}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
								/>
							</label>
						)}
					</div>
				)}

				<button
					type="button"
					data-testid="btn-modeler-spawn-primitive"
					onClick={() =>
						onSpawnPrimitiveElement(
							{
								kind: spawnKind,
								pos: spawnPos,
								scale: spawnScale,
								size: spawnSize,
								radiusTop: spawnRadius,
								radiusBottom: spawnRadius,
								height: spawnHeight,
								segments: 12,
							},
							spawnMaterial,
							`Primitive ${spawnKind}`,
						)
					}
					className="inline-flex w-full items-center justify-center gap-1 rounded bg-sky-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-sky-500"
				>
					<Plus className="h-3 w-3" />
					<span>Add Scaled {spawnKind} Element</span>
				</button>
			</div>

			{/* Mesh Topology / Vertex-Edge-Face / Extrude / Triangle Editing */}
			{currentElement && currentEditableMesh ? (
				<div className="space-y-1.5 rounded border border-stone-700 bg-[#0b0e14] p-1.5">
					<div className="flex items-center justify-between">
						<span className="text-[11px] font-bold text-emerald-300">
							Editing Mesh: {currentElement.label ?? currentElement.id ?? primaryKey} ({currentElement.shape})
						</span>
					</div>

					{/* Sub-object index picker */}
					{meshEditMode !== "object" && (
						<div className="space-y-1.5 rounded border border-stone-800 bg-stone-950/80 p-1.5">
							<div className="flex items-center justify-between text-[10px]">
								<span className="font-semibold text-amber-200">
									{meshEditMode === "vertex"
										? `Vertices (${selectedVerts.length}/${currentEditableMesh.vertices.length})`
										: meshEditMode === "edge"
											? `Edges (${selectedEdges.length}/${currentEdges.length})`
											: `Faces (${selectedFaces.length}/${currentEditableMesh.faces.length})`}
								</span>
								<div className="flex items-center gap-1">
									<button
										type="button"
										onClick={() => {
											if (meshEditMode === "vertex") {
												onChangeSelectedVerts(currentEditableMesh.vertices.map((_, i) => i));
											} else if (meshEditMode === "edge") {
												onChangeSelectedEdges(currentEdges.map((_, i) => i));
											} else {
												onChangeSelectedFaces(currentEditableMesh.faces.map((_, i) => i));
											}
										}}
										className="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-stone-200 hover:bg-stone-700"
									>
										All
									</button>
									<button
										type="button"
										onClick={() => {
											if (meshEditMode === "vertex") onChangeSelectedVerts([]);
											else if (meshEditMode === "edge") onChangeSelectedEdges([]);
											else onChangeSelectedFaces([]);
										}}
										className="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-stone-300 hover:bg-stone-700"
									>
										Clear
									</button>
								</div>
							</div>

							<div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
								{meshEditMode === "vertex" &&
									currentEditableMesh.vertices.slice(0, 96).map((v, vi) => (
										<button
											key={vi}
											type="button"
											onClick={() => onChangeSelectedVerts(toggleInList(selectedVerts, vi))}
											className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
												selectedVerts.includes(vi)
													? "bg-amber-500 font-bold text-stone-950"
													: "bg-stone-800 text-stone-300 hover:bg-stone-700"
											}`}
											title={`[${v[0].toFixed(2)}, ${v[1].toFixed(2)}, ${v[2].toFixed(2)}]`}
										>
											v{vi}
										</button>
									))}

								{meshEditMode === "edge" &&
									currentEdges.slice(0, 96).map(([a, b], ei) => (
										<button
											key={ei}
											type="button"
											onClick={() => onChangeSelectedEdges(toggleInList(selectedEdges, ei))}
											className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
												selectedEdges.includes(ei)
													? "bg-amber-500 font-bold text-stone-950"
													: "bg-stone-800 text-stone-300 hover:bg-stone-700"
											}`}
										>
											e{ei}({a}-{b})
										</button>
									))}

								{meshEditMode === "face" &&
									currentEditableMesh.faces.slice(0, 96).map((f, fi) => (
										<button
											key={fi}
											type="button"
											data-testid={`btn-select-face-${fi}`}
											onClick={() => onChangeSelectedFaces(toggleInList(selectedFaces, fi))}
											className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
												selectedFaces.includes(fi)
													? "bg-amber-500 font-bold text-stone-950"
													: "bg-stone-800 text-stone-300 hover:bg-stone-700"
											}`}
										>
											f{fi}({f.indices.length})
										</button>
									))}
							</div>
						</div>
					)}

					{/* Move Selected Sub-Objects */}
					<div className="space-y-1">
						<div className="text-[10px] font-semibold text-stone-300">
							Move Selected {meshEditMode === "object" ? "Faces (All if none)" : meshEditMode}(s)
						</div>
						<div className="grid grid-cols-4 gap-1">
							{(["dX", "dY", "dZ"] as const).map((lbl, i) => (
								<input
									key={lbl}
									type="number"
									step={0.01}
									value={moveDelta[i]}
									onChange={(e) => {
										const next: [number, number, number] = [...moveDelta];
										next[i] = Number(e.target.value) || 0;
										setMoveDelta(next);
									}}
									aria-label={lbl}
									className="rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
								/>
							))}
							<button
								type="button"
								data-testid="btn-modeler-move-sub"
								onClick={() => {
									onApplyMeshEdit(
										(mesh) => {
											if (meshEditMode === "vertex" && selectedVerts.length > 0) {
												return MeshModelerCore.translateVertices(mesh, selectedVerts, moveDelta);
											}
											if (meshEditMode === "edge" && selectedEdges.length > 0) {
												const pairs = selectedEdges
													.map((ei) => currentEdges[ei])
													.filter((p): p is [number, number] => Boolean(p));
												return MeshModelerCore.translateEdges(mesh, pairs, moveDelta);
											}
											const faces =
												selectedFaces.length > 0
													? selectedFaces
													: mesh.faces.map((_, idx) => idx);
											return MeshModelerCore.translateFaces(mesh, faces, moveDelta);
										},
										`Moved selected ${meshEditMode}s by [${moveDelta.join(", ")}]`,
									);
								}}
								className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-stone-950 hover:bg-amber-500"
							>
								Move
							</button>
						</div>
					</div>

					{/* Extrude Faces & Extrude Edges */}
					<div className="grid grid-cols-2 gap-1.5 border-t border-stone-800 pt-1.5">
						<label className="text-[10px] text-stone-400">
							Extrude Dist
							<input
								type="number"
								step={0.02}
								value={extrudeDist}
								onChange={(e) => setExtrudeDist(Number(e.target.value) || 0)}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] text-stone-100"
							/>
						</label>
						<label className="text-[10px] text-stone-400">
							Face Inset (0..0.8)
							<input
								type="number"
								step={0.05}
								min={-0.3}
								max={0.8}
								value={extrudeInset}
								onChange={(e) => setExtrudeInset(Number(e.target.value) || 0)}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] text-stone-100"
							/>
						</label>
						<button
							type="button"
							data-testid="btn-extrude-face"
							onClick={() => {
								const targets = selectedFaces.length > 0 ? selectedFaces : [0];
								onApplyMeshEdit((mesh) => {
									const res = MeshModelerCore.extrudeFaces(mesh, targets, extrudeDist, extrudeInset);
									onChangeSelectedFaces(res.newFaceIndices);
									return res.mesh;
								}, `Extruded face(s) [${targets.join(",")}] by ${extrudeDist}m`);
							}}
							className="inline-flex items-center justify-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600"
						>
							<Layers className="h-3 w-3" />
							<span>Extrude Face(s)</span>
						</button>
						<button
							type="button"
							data-testid="btn-extrude-edge"
							onClick={() => {
								const pairs = (selectedEdges.length > 0 ? selectedEdges : [0])
									.map((ei) => currentEdges[ei])
									.filter((p): p is [number, number] => Boolean(p));
								onApplyMeshEdit(
									(mesh) => MeshModelerCore.extrudeEdges(mesh, pairs, moveDelta),
									`Extruded ${pairs.length} edge(s)`,
								);
							}}
							className="inline-flex items-center justify-center gap-1 rounded bg-teal-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-teal-600"
						>
							<CheckSquare className="h-3 w-3" />
							<span>Extrude Edge(s)</span>
						</button>
					</div>

					{/* Topology Tools & Custom Triangle */}
					<div className="flex flex-wrap gap-1 border-t border-stone-800 pt-1.5">
						<button
							type="button"
							data-testid="btn-modeler-subdivide"
							onClick={() =>
								onApplyMeshEdit(
									(mesh) =>
										MeshModelerCore.subdivideFaces(
											mesh,
											selectedFaces.length > 0 ? selectedFaces : undefined,
										),
									"Subdivided faces",
								)
							}
							className="rounded bg-stone-800 px-2 py-1 text-[10px] font-semibold text-stone-200 hover:bg-stone-700"
						>
							Subdivide
						</button>
						<button
							type="button"
							onClick={() =>
								onApplyMeshEdit((mesh) => MeshModelerCore.triangulate(mesh), "Triangulated mesh")
							}
							className="rounded bg-stone-800 px-2 py-1 text-[10px] font-semibold text-stone-200 hover:bg-stone-700"
						>
							Triangulate
						</button>
						<button
							type="button"
							onClick={() =>
								onApplyMeshEdit(
									(mesh) =>
										MeshModelerCore.flipNormals(
											mesh,
											selectedFaces.length > 0 ? selectedFaces : undefined,
										),
									"Flipped normals",
								)
							}
							className="rounded bg-stone-800 px-2 py-1 text-[10px] font-semibold text-stone-200 hover:bg-stone-700"
						>
							Flip Normals
						</button>
						<button
							type="button"
							onClick={() =>
								onApplyMeshEdit((mesh) => MeshModelerCore.weldVertices(mesh), "Welded vertices")
							}
							className="rounded bg-stone-800 px-2 py-1 text-[10px] font-semibold text-stone-200 hover:bg-stone-700"
						>
							Weld Verts
						</button>
					</div>

					{/* Append Triangle directly into current mesh */}
					<div className="space-y-1 border-t border-stone-800 pt-1.5">
						<div className="flex items-center gap-1 text-[10px] font-semibold text-sky-300">
							<Triangle className="h-3 w-3" />
							<span>Append Custom Triangle (P0, P1, P2)</span>
						</div>
						{(
							[
								["P0", triP0, setTriP0],
								["P1", triP1, setTriP1],
								["P2", triP2, setTriP2],
							] as const
						).map(([lbl, vec, setter]) => (
							<div key={lbl} className="grid grid-cols-4 items-center gap-1">
								<span className="font-mono text-[10px] text-stone-400">{lbl}</span>
								{[0, 1, 2].map((axis) => (
									<input
										key={axis}
										type="number"
										step={0.02}
										value={vec[axis]}
										onChange={(e) => {
											const next: [number, number, number] = [...vec];
											next[axis] = Number(e.target.value) || 0;
											setter(next);
										}}
										className="rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
									/>
								))}
							</div>
						))}
						<button
							type="button"
							data-testid="btn-modeler-add-tri"
							onClick={() =>
								onApplyMeshEdit(
									(mesh) => MeshModelerCore.addTriangle(mesh, triP0, triP1, triP2),
									"Appended custom triangle face",
								)
							}
							className="inline-flex w-full items-center justify-center gap-1 rounded border border-sky-500/40 bg-sky-950/70 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900"
						>
							<Plus className="h-3 w-3" />
							<span>Add Triangle to Current Element</span>
						</button>
					</div>
				</div>
			) : (
				<div className="rounded border border-stone-800 bg-[#0b0e14] p-1.5 text-[11px] text-stone-400">
					Select a mesh element (<span className="font-mono text-amber-300">el:0</span>, etc.) in the Hierarchy or Viewport to edit vertices, edges, faces, or run CSG booleans.
				</div>
			)}

			{/* BSP CSG Boolean Carve / Union / Intersect / XOR */}
			{currentElement && (
				<div className="space-y-1 rounded border border-purple-500/40 bg-[#0d1018] p-1.5">
					<div className="flex items-center gap-1.5 text-[11px] font-bold text-purple-300">
						<Scissors className="h-3 w-3" />
						<span>BSP CSG Boolean (Carve / Combine)</span>
					</div>
					<div className="grid grid-cols-2 gap-1.5">
						<label className="text-[10px] text-stone-400">
							Boolean Operation
							<select
								data-testid="csg-op-select"
								value={csgOp}
								onChange={(e) => setCsgOp(e.target.value as MeshModelerTypes.CsgBooleanOp)}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1.5 py-1 text-[11px] font-semibold text-stone-100"
							>
								<option value="subtract">subtract (carve B from A)</option>
								<option value="union">union (merge A + B)</option>
								<option value="intersect">intersect (overlap A &amp; B)</option>
								<option value="xor">xor (symmetric diff)</option>
							</select>
						</label>
						<label className="text-[10px] text-stone-400">
							Operand B Source
							<select
								data-testid="csg-source-select"
								value={csgSourceMode}
								onChange={(e) => setCsgSourceMode(e.target.value as "primitive" | "element")}
								className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1.5 py-1 text-[11px] text-stone-100"
							>
								<option value="primitive">Scaled Primitive Cutter</option>
								<option value="element">Another Element in Part</option>
							</select>
						</label>
					</div>

					{csgSourceMode === "element" ? (
						<div className="space-y-1.5">
							<label className="block text-[10px] text-stone-400">
								Operand B Element
								<select
									value={csgTargetElIndex}
									onChange={(e) => setCsgTargetElIndex(Number(e.target.value))}
									className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1.5 py-1 text-[11px] text-stone-100"
								>
									{geo.elements.map((el, idx) =>
										idx === selectedElIdx ? null : (
											<option key={idx} value={idx}>
												el:{idx} · {el.label ?? el.id ?? el.shape}
											</option>
										),
									)}
								</select>
							</label>
							<label className="flex items-center gap-2 text-[10px] text-stone-300">
								<input
									type="checkbox"
									checked={csgDeleteTargetEl}
									onChange={(e) => setCsgDeleteTargetEl(e.target.checked)}
									className="h-3.5 w-3.5 accent-purple-500"
								/>
								<span>Remove Operand B Element after CSG</span>
							</label>
						</div>
					) : (
						<div className="space-y-1">
							<div className="grid grid-cols-2 gap-1">
								<label className="text-[10px] text-stone-400">
									Cutter Shape
									<select
										value={csgPrimKind}
										onChange={(e) => setCsgPrimKind(e.target.value as MeshModelerTypes.PrimitivePresetKind)}
										className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 text-[10px] text-stone-100"
									>
										<option value="box">box</option>
										<option value="cylinder">cylinder</option>
										<option value="cone">cone</option>
										<option value="sphere">sphere</option>
										<option value="wedge">wedge</option>
									</select>
								</label>
								<label className="text-[10px] text-stone-400">
									Scale (X=Y=Z)
									<input
										type="number"
										step={0.1}
										min={0.05}
										value={csgPrimScale[0]}
										onChange={(e) => {
											const s = Math.max(0.05, Number(e.target.value) || 1);
											setCsgPrimScale([s, s, s]);
										}}
										className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
									/>
								</label>
							</div>
							<div className="grid grid-cols-3 gap-1">
								{(["Offset X", "Offset Y", "Offset Z"] as const).map((lbl, i) => (
									<label key={lbl} className="text-[10px] text-stone-400">
										{lbl}
										<input
											type="number"
											step={0.02}
											value={csgPrimPos[i]}
											onChange={(e) => {
												const next: [number, number, number] = [...csgPrimPos];
												next[i] = Number(e.target.value) || 0;
												setCsgPrimPos(next);
											}}
											className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
										/>
									</label>
								))}
							</div>
							<div className="grid grid-cols-3 gap-1">
								{(["Rot X°", "Rot Y°", "Rot Z°"] as const).map((lbl, i) => (
									<label key={lbl} className="text-[10px] text-stone-400">
										{lbl}
										<input
											type="number"
											step={15}
											value={csgPrimRotDeg[i]}
											onChange={(e) => {
												const next: [number, number, number] = [...csgPrimRotDeg];
												next[i] = Number(e.target.value) || 0;
												setCsgPrimRotDeg(next);
											}}
											className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
										/>
									</label>
								))}
							</div>
							{csgPrimKind === "box" || csgPrimKind === "wedge" ? (
								<div className="grid grid-cols-3 gap-1">
									{(["Cut W", "Cut H", "Cut D"] as const).map((lbl, i) => (
										<label key={lbl} className="text-[10px] text-stone-400">
											{lbl}
											<input
												type="number"
												step={0.02}
												min={0.02}
												value={csgPrimSize[i]}
												onChange={(e) => {
													const next: [number, number, number] = [...csgPrimSize];
													next[i] = Math.max(0.02, Number(e.target.value) || 0.1);
													setCsgPrimSize(next);
												}}
												className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
											/>
										</label>
									))}
								</div>
							) : (
								<div className="grid grid-cols-2 gap-1">
									<label className="text-[10px] text-stone-400">
										Radius
										<input
											type="number"
											step={0.02}
											min={0.02}
											value={csgPrimRadius}
											onChange={(e) => setCsgPrimRadius(Math.max(0.02, Number(e.target.value) || 0.08))}
											className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
										/>
									</label>
									<label className="text-[10px] text-stone-400">
										Height
										<input
											type="number"
											step={0.02}
											min={0.02}
											value={csgPrimHeight}
											onChange={(e) => setCsgPrimHeight(Math.max(0.02, Number(e.target.value) || 0.2))}
											className="mt-0.5 w-full rounded border border-stone-700 bg-stone-900 px-1 py-0.5 font-mono text-[10px] text-stone-100"
										/>
									</label>
								</div>
							)}
						</div>
					)}

					<button
						type="button"
						data-testid="btn-run-csg"
						disabled={csgSourceMode === "element" && geo.elements.length < 2}
						onClick={() =>
							onRunCsgOperation(
								csgOp,
								csgSourceMode,
								{
									kind: csgPrimKind,
									pos: csgPrimPos,
									rotDeg: csgPrimRotDeg,
									scale: csgPrimScale,
									size: csgPrimSize,
									radiusTop: csgPrimRadius,
									radiusBottom: csgPrimRadius,
									height: csgPrimHeight,
									segments: 12,
								},
								csgTargetElIndex,
								csgDeleteTargetEl,
							)
						}
						className="inline-flex w-full items-center justify-center gap-1 rounded bg-purple-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-purple-500 disabled:opacity-40"
					>
						<Combine className="h-3 w-3" />
						<span>Execute CSG {csgOp.toUpperCase()} &amp; Bake</span>
					</button>
				</div>
			)}

			{/* Bake & Save OBJ Section */}
			<div className="space-y-1 rounded border border-emerald-500/40 bg-[#0b0e14] p-1.5">
				<div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
					<Sparkles className="h-3 w-3" />
					<span>Wavefront .OBJ Baking &amp; IndexedDB Cache</span>
				</div>
				<div className="grid grid-cols-2 gap-1">
					<button
						type="button"
						data-testid="btn-bake-element-obj"
						disabled={!currentElement}
						onClick={onBakeElementObj}
						className="inline-flex items-center justify-center gap-1 rounded bg-emerald-700 px-1.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:opacity-40"
					>
						<FileCode2 className="h-3 w-3" />
						<span>Bake Element .OBJ</span>
					</button>
					<button
						type="button"
						data-testid="btn-export-part-obj"
						onClick={onBakeWholePartObj}
						className="inline-flex items-center justify-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/60 px-1.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900"
					>
						<FileCode2 className="h-3 w-3" />
						<span>Export Part .OBJ</span>
					</button>
				</div>
			</div>
		</div>
	);
};
