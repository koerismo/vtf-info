import { VDataCollection, type Vtf } from 'vtf-js';
import { VHeaderTags, type HotspotRect, type VHotspotResource } from 'vtf-js/resources';
import { MeshBasicArrayMaterial } from './shaders/array.ts';
import { MeshBasicSingleMaterial } from './shaders/basic.ts';
import { collectionToTextures, type VCollected, type VCollectedFace } from './viewport/texLoader.ts';

import * as Three from 'three';
import { remap } from './utils/math.ts';
import { DEG2RAD } from 'three/src/math/MathUtils.js';
import { writable } from 'svelte/store';

const ZOOM_MIN = 0.8;
const ZOOM_MAX = 1.18;

export type ViewportSliceTexture = Three.DataTexture | Three.CompressedTexture | Three.DataArrayTexture | Three.CompressedArrayTexture;
export type ViewportSliceMaterial = MeshBasicArrayMaterial | MeshBasicSingleMaterial;
export type ViewportSliceMesh = Three.Mesh<Three.PlaneGeometry, ViewportSliceMaterial>;

// shit
import { Timeline } from './viewport/animTimeline.ts';
import { lerpf, lerpv } from './viewport/lerpAny.ts';

import { hover } from './hover.svelte.ts';
import { MipsViewportLayout, SlicesViewportLayout, StandardViewportLayout, type VCollectionCoords, type ViewportLayout } from './viewport/layoutType.ts';
import { cubicInOut, quartInOut, quartOut, quintInOut, quintOut } from 'svelte/easing';

export const enum ViewportModes {
	None, // only on startup
	Single,
	ArraySlices,
	LayoutMips,
}

export const gViewportMode = writable(ViewportModes.None);

export class Viewport {
	mode: ViewportModes = ViewportModes.None;
	vtf?: Vtf;
	animator: Timeline = new Timeline();
	needsRender: boolean = true;
	coords: VCollectionCoords = { mip: 0, frame: 0, face: 0, slice: 0 };

	viewModes: Partial<Record<ViewportModes, ViewportLayout>> = {
		[ViewportModes.Single]: new StandardViewportLayout(),
		[ViewportModes.LayoutMips]: new MipsViewportLayout(),
		[ViewportModes.ArraySlices]: new SlicesViewportLayout(),
	}

	materialsList: ViewportSliceMaterial[] = [];
	texturesData: VCollected<ViewportSliceTexture> = { faces: [] };
	meshesData: VCollectedFace<ViewportSliceMesh> = { mips: [] };

	hotspotObject: HotspotObject | undefined;

	element: HTMLCanvasElement;
	cameraOrbit: Three.Object3D;
	camera: Three.OrthographicCamera;
	scene = new Three.Scene();

	sliceContainer = new Three.Object3D();
	meshContainer = new Three.Object3D();
	meshScaler = new Three.Object3D();

	renderer: Three.WebGLRenderer;
	rendering: number=0;

	mousePos = new Three.Vector2();
	mouseActive: boolean = false;
	mouseInBounds: boolean = false;

	static currentViewport?: Viewport;

	constructor(canvas: HTMLCanvasElement) {
		// TODO: FIGURE OUT A LESS STUPID WAY TO DO THIS
		gViewportMode.subscribe((v) => {
			this.animateInto(v);
		});
		
		Viewport.currentViewport = this;
		this.element = canvas;
		this.renderer = new Three.WebGLRenderer({ antialias: true, canvas });

		this.camera = new Three.OrthographicCamera();
		this.cameraOrbit = new Three.Object3D();
		this.camera.position.set(0, 0, 4);
		this.cameraOrbit.add(this.camera);

		const rotBase = 30*DEG2RAD;
		const rotSide = -20*DEG2RAD;
		this.cameraOrbit.rotation.order = 'YXZ';
		this.cameraOrbit.rotation.set(rotSide, rotBase, 0);
		
		this.scene.add(this.cameraOrbit);
		this.scene.add(this.meshScaler);
		this.meshScaler.add(this.meshContainer);
		this.meshContainer.add(this.sliceContainer);
		this.camera.updateProjectionMatrix();
		this.onResized();

		this.scene.background = new Three.Color(0x151515);
		// this.scene.add(new Three.AxesHelper(2));
		// this.scene.add(new Three.PlaneHelper(new Three.Plane(new Three.Vector3(0, 1, 0)), 2));
		// this.scene.add(
		// 	this.makeSlicePlane(-1, null!),
		// 	this.makeSlicePlane(-0.5, null!),
		// 	this.makeSlicePlane(0, null!),
		// 	this.makeSlicePlane(0.5, null!),
		// 	this.makeSlicePlane(1, null!)
		// );
		
		let resizeTimeout: number | undefined;
		window.addEventListener('resize', () => {
			clearTimeout(resizeTimeout);
			resizeTimeout = setTimeout(() => this.onResized(), 10);
		});

		this.element.addEventListener('mouseenter', ev => {
			this.mouseActive = true;
			this.mousePos.x = ev.offsetX;
			this.mousePos.y = ev.offsetY;
		});

		this.element.addEventListener('mouseleave', ev => {
			this.mouseActive = false;
			this.mousePos.x = ev.offsetX;
			this.mousePos.y = ev.offsetY;

			if (this.hotspotObject && this.mouseInBounds) {
				hover.setHover(undefined);
				this.mouseInBounds = false;
				if (this.hotspotObject.setActiveRect(null)) {
					this.needsRender = true;
				}
			}
		});

		this.element.addEventListener('mousemove', ev => {
			this.mousePos.x = ev.offsetX;
			this.mousePos.y = ev.offsetY;
			if (this.mode === ViewportModes.Single && this.hotspotObject) {
				const uv = this.getWorldFromScreen(this.mousePos);
				const inBounds = Math.abs(uv.x) <= 0.5 && Math.abs(uv.y) <= 0.5;
				uv.addScalar(0.5);

				// In rect
				if (inBounds) {
					const rid = this.hotspotObject.getRectAtCoords(uv);
					const rect = this.hotspotObject.getRect(rid);
					if (this.hotspotObject.setActiveRect(rid)) {
						if (rect) {
							const rectFlagStr = Object.keys(HotSpotRectFlagNames)
									.filter(x => (+x) & rect.flags)
									.map(x => HotSpotRectFlagNames[x])
									.join(' | ');
							hover.setHover(`${rid}: ${rectFlagStr}`);
						}
						this.needsRender = true;
					}
				}

				// Exiting rect
				else if (this.mouseInBounds) {
					hover.setHover(undefined);
					if (this.hotspotObject.setActiveRect(null)) {
						this.needsRender = true;
					}
				}

				// Update
				this.mouseInBounds = inBounds;
			}
		});

		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		// TEMPORARY
		let f = 0;
		setInterval(() => {
			f = (f+1) % 50;
			MeshBasicArrayMaterial.setGlobalFrame(f);
			this.needsRender = true;
		}, 1000 / 12);
		
		this.render();
	}

	render() {
		if (this.rendering) return console.error('VIEWPORT HAS >1 RENDERING THREADS!!!! WTF!!!!!');
		this.rendering ++;

		if (this.animator.frame()) this.needsRender ||= true;

		// this.cameraOrbit.rotation.y = approach(this.cameraOrbit.rotation.y, 30*DEG2RAD, 0.02);
		// this.cameraOrbit.rotation.x = approach(this.cameraOrbit.rotation.x, -20*DEG2RAD, 0.02);
	
		if (this.needsRender) {
			this.camera.updateProjectionMatrix();
			this.renderer.render(this.scene, this.camera);
			this.needsRender = false;
		}
		
		this.rendering --;
		requestAnimationFrame(() => this.render());
	}

	getWorldFromScreen(coords: Three.Vector2): Three.Vector3 {
		const origin = new Three.Vector3(
			(coords.x * 2 / this.element.offsetWidth - 1),
			(coords.y * 2 / this.element.offsetHeight - 1), 1);
		origin.unproject(this.camera);
		return origin;
	}

	onResized() {
		const w = this.element.clientWidth, h = this.element.clientHeight;
		const aspect = w / h;
		const camWidth = 0.8;
		this.camera.left = -camWidth * aspect;
		this.camera.right = camWidth * aspect;
		this.camera.top = camWidth;
		this.camera.bottom = -camWidth;
		this.camera.updateProjectionMatrix();
		this.renderer.setSize(w * devicePixelRatio, h * devicePixelRatio, false);
		this.needsRender = true;
	}

	makeSlicePlane(width: number, height: number, mat: ViewportSliceMaterial) {
		const geo = new Three.PlaneGeometry(width, -height);
		const obj = new Three.Mesh(geo, mat);
		return obj;
	}

	/* UPDATED */
	makeSliceMaterial(tex: Three.Texture | undefined, fallbackTint: number = 1.0): ViewportSliceMaterial {
		if (!tex)
			return new MeshBasicSingleMaterial({ color: new Three.Color(fallbackTint, fallbackTint, fallbackTint), transparent: true, opacity: 0.0, side: Three.BackSide });
		else if (tex.depth > 0)
			return new MeshBasicArrayMaterial({ map: tex, transparent: true, opacity: 1.0, side: Three.BackSide, useGlobalFrame: true });
		else
			return new MeshBasicSingleMaterial({ map: tex, transparent: true, opacity: 1.0, side: Three.BackSide });
	}

	setSceneHotspots(width: number, height: number, z: number, res?: VHotspotResource) {
		if (this.hotspotObject) {
			this.meshContainer.remove(this.hotspotObject);
			delete this.hotspotObject;
		}
		if (!res) return;

		const hs = this.hotspotObject = new HotspotObject(res.rects, width, height);
		hs.position.set(width * -0.5, height * 0.5, Math.max(width, height) * (z + 0.05));
		hs.rotation.set(0, Math.PI, Math.PI);
		this.meshContainer.add(hs);
	}

	/* UPDATED */
	getDefaultMode() {
		const p = this.meshesData?.mips[0]?.slices.length;
		return (p && p > 1) ? ViewportModes.ArraySlices : ViewportModes.Single;
	}

	/* WIP */
	doSceneSetup(mode: ViewportModes): ReturnType<ViewportLayout['setup']> | void {
		if (!this.vtf) return;
		const viewLayout = this.viewModes[mode];
		if (!viewLayout)
			return console.warn("whoops (no view layout for given mode)");

		const viewBounds = viewLayout.setup(
			this.vtf.data as VDataCollection,
			{ faces: [this.meshesData] },
			this.coords,
		);
		return viewBounds;
	}

	animateInto(mode: ViewportModes) {
		const viewBounds = this.doSceneSetup(mode);
		if (!viewBounds) return;

		if (this.mode === ViewportModes.None) {
			this.cameraOrbit.setRotationFromEuler(viewBounds.angle);
			this.meshContainer.position.copy(viewBounds.offset);
			this.meshScaler.scale.setScalar(viewBounds.scale * 0.8);
		}

		this.animator.clear();

		const startOrbit = this.cameraOrbit.rotation.clone();
		const startPosition = this.meshContainer.position.clone();
		const startScale = this.meshScaler.scale.x;

		this.animator
			.add({ length: 0.8 }, vv => {
				vv = quintOut(vv);
				this.meshScaler.scale.setScalar(lerpf(vv, startScale, viewBounds.scale));
				lerpv(vv, startPosition, viewBounds.offset, this.meshContainer.position);
				lerpv(vv, startOrbit, viewBounds.angle, this.cameraOrbit.rotation);
			})

		this.mode = mode;
		this.animator.start();


		if (this.hotspotObject) {
			const startOpacity = this.hotspotObject.opacity;
			this.animator
				.add({ length: 0.8 }, vv => {
					if (!this.hotspotObject) return;
					this.hotspotObject.opacity = lerpf(quartOut(vv), startOpacity, +(this.mode === ViewportModes.Single));
				});
		}
		
		return;

		console.log('Requesting animate from', this.mode, 'to', mode);
		if (this.mode === mode) return;
		this.animator.clear();
	}

	/* WIP */
	setupFile(vtf: Vtf) {
		if (this.vtf) throw Error('Viewport cannot setup new file without running teardownFile!');
		this.vtf = vtf;

		const dataCollection = vtf.data as VDataCollection;

		this.texturesData = collectionToTextures(
			dataCollection,
			this.vtf.format,
			this.vtf.flags,
		);

		const [width, height] = dataCollection.getSize();
		const mipCount = dataCollection.getMipmapCount();
		const faceCount = dataCollection.getFaceCount();
		const sliceCount = dataCollection.getSliceCount();

		this.sliceContainer.clear();
		this.meshesData = {
			mips: this.texturesData.faces[0].mips.map((mip, mipIdx) => ({
				slices: mip.slices.map((slice, sliceIdx) => {
					const tint = remap(sliceIdx, 0, sliceCount, 0.15, 0.4) ** 2.2;
					const mat = this.makeSliceMaterial(slice, tint);
					const mesh = this.makeSlicePlane(slice.width, slice.height, mat);
					this.materialsList.push(mat);
					this.sliceContainer.add(mesh);
					return mesh;
				})
			}))
		}

		this.mode = ViewportModes.None;
		gViewportMode.set(this.getDefaultMode());

		// Create scene hotspots
		const res_hotspots = <VHotspotResource | undefined>vtf.meta.find(x => x.tag === VHeaderTags.TAG_HOTSPOT);
		this.setSceneHotspots(width, height, 0.05, res_hotspots);

		// Queue render
		this.needsRender = true;
	}

	teardownFile() {
		this.animator.stop();
		this.mode = ViewportModes.None;
		gViewportMode.set(ViewportModes.None);
		this.vtf = undefined;
	}
}

// let ColorSetIndex = 0;
// const ColorSet = Object.values(Three.Color.NAMES);
// function nextColor() {
// 	ColorSetIndex++;
// 	if (ColorSetIndex >= ColorSet.length) ColorSetIndex = 0;
// 	return ColorSet[ColorSetIndex-1];
// }

const RECT = new Three.Color(0x888888);
const RECT_ALT = new Three.Color(0x992222);
const RECT_ACTIVE = new Three.Color(0xffffff);
const RECT_ACTIVE_ALT = new Three.Color(0xff5555);

export const enum HotSpotRectFlags {
    AllowRotation = 1,
    AllowReflection = 2,
    AltGroup = 4
}

export const HotSpotRectFlagNames: Record<string | number, string> = {
	[HotSpotRectFlags.AllowRotation]: 'ROT',
	[HotSpotRectFlags.AllowReflection]: 'FLIP',
	[HotSpotRectFlags.AltGroup]: 'ALT'
}

export class HotspotObject extends Three.Object3D {
	protected mat: Three.Material;
	protected meshes: Three.InstancedMesh;
	protected lastActiveRect: number = -1;

	constructor(
			protected rects: HotspotRect[],
			protected imageWidth: number,
			protected imageHeight: number) {
		super();

		const plane = new Three.PlaneGeometry(1, 1);
		plane.translate(0.5, 0.5, 0);

		const mat = this.mat = new Three.MeshBasicMaterial({ color: 0xffffff, wireframe: true, blending: Three.NormalBlending, transparent: true, opacity: 0 });
		const meshes = this.meshes = new Three.InstancedMesh(plane, mat, rects.length);

		const PAD = 1.0; // 0.001 * Math.max(imageWidth, imageHeight);
		for (let i=0; i<rects.length; i++) {
			const rect = rects[i];
			const matrix = new Three.Matrix4();
			matrix.makeScale(
				(rect.max_x - rect.min_x - PAD * 2),
				(rect.max_y - rect.min_y - PAD * 2),
				1,
			);
			matrix.setPosition(
				(rect.min_x + PAD),
				(rect.min_y + PAD),
				0,
			);
			meshes.setMatrixAt(i, matrix);
			meshes.setColorAt(i, this.getColor(rect));
		}

		this.add(meshes);
	}

	getColor(rect: HotspotRect, active?: boolean): Three.Color {
		const alt = (rect.flags & HotSpotRectFlags.AltGroup) !== 0;
		if (active) return alt ? RECT_ACTIVE_ALT : RECT_ACTIVE;
		return alt ? RECT_ALT : RECT;
	}

	getRectAtCoords(uv: Three.Vector2Like): number | null {
		const x = uv.x * this.imageWidth;
		const y = uv.y * this.imageHeight;

		for (let i=0; i<this.rects.length; i++) {
			const r = this.rects[i];
			if (x >= r.min_x && x <= r.max_x && y >= r.min_y && y <= r.max_y) return i;
		}
		return null;
	}

	getRect(id: number | null): HotspotRect | null {
		if (id !== null) return this.rects[id];
		return null;
	}

	/** Sets the currently-active rect, and returns true if a render update is necessary. */
	setActiveRect(id: number | null): boolean {
		if (this.lastActiveRect !== -1) {
			if (this.lastActiveRect === id) return false;
			const r = this.rects[this.lastActiveRect];
			this.meshes.setColorAt(this.lastActiveRect, this.getColor(r));
			this.lastActiveRect = -1;
		}
		if (id !== null) {
			const r = this.rects[id];
			this.meshes.setColorAt(id, this.getColor(r, true));
			this.lastActiveRect = id;
		}
		this.meshes.instanceColor!.needsUpdate = true;
		return true;
	}

	set opacity(v: number) {
		this.mat.opacity = v;
		this.mat.needsUpdate = true;
	}
	
	get opacity() {
		return this.mat.opacity;
	}
}
