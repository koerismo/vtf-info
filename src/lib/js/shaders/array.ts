import * as Three from 'three';

const vertexShader = /* glsl */`
varying vec2 vUv;

void main()	{
	vUv = uv;
	vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
	gl_Position = projectionMatrix * mvPosition;
	// gl_Position = vec4( position, 1.0 );
}
`;

const fragmentShader = /* glsl */`
// uniform sampler3D map;
uniform sampler2DArray map;
// uniform sampler2D map;
in vec2 vUv;
uniform int frame;

void main() {
	vec4 color = texture( map, vec3(vUv, frame) );
	// vec4 color = texture( map, vUv );
	gl_FragColor = color;
	// gl_FragColor.a = 1.0;
}
`;

export class MeshBasicArrayMaterial extends Three.ShaderMaterial {
	static globalFrameUniform = new Three.Uniform<number>(0);
	readonly useGlobalFrame: boolean = false;

	static setGlobalFrame(frame: number) {
		this.globalFrameUniform.value = frame;
	}

	constructor(parameters: Three.ShaderMaterialParameters & Partial<{ map: Three.Texture, useGlobalFrame: boolean }> = {}) {
		super({
			uniforms: {
				frame: { value: 0 },
				map: { value: parameters.map ?? new Three.DataArrayTexture() },
			},

			// Avoid a weird warning by putting this after uniforms.
			// super() calls setValues internally, which tries to access
			// this.map, which returns undefined since the uniforms haven't been set yet.
			...parameters,

			vertexShader,
			fragmentShader,
		});

		this.useGlobalFrame = parameters.useGlobalFrame ?? false;

		if (this.useGlobalFrame) {
			this.uniforms.frame = MeshBasicArrayMaterial.globalFrameUniform;
		}

		this.uniformsNeedUpdate = true;
		this.needsUpdate = true;
	}

	get map(): Three.Texture {
		return this.uniforms.map?.value;
	}

	set map(v: Three.Texture) {
		this.uniforms.map.value = v;
		// this.uniformsNeedUpdate = true;
		// this.needsUpdate = true;
	}
}
