import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial, ShaderLib } from 'three';
import { addSwimToMaterial } from '../../../resources/js/World/components/squidSwim.js';

function fakeShader() {
    return { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: '' };
}

describe('addSwimToMaterial', () => {
    it('injects the tentacle uniforms and code into the vertex shader', () => {
        const material = new MeshStandardMaterial();
        const uniforms = addSwimToMaterial(material, { amplitude: 0.3, trail: 0.5 });
        const shader = fakeShader();

        material.onBeforeCompile(shader);

        expect(uniforms.uAmp.value).toBe(0.3);
        expect(uniforms.uTrail.value).toBe(0.5);
        // The same objects, so later writes reach the GPU.
        for (const name of ['uTime', 'uPhase', 'uSwim', 'uAmp', 'uTrail']) {
            expect(shader.uniforms[name]).toBe(uniforms[name]);
        }
        expect(shader.vertexShader).toContain('attribute vec2 aTentacle;');
        expect(shader.vertexShader).toMatch(/#include <begin_vertex>[\s\S]*transformed\.xy \+=/);
        // Declarations come before main().
        expect(shader.vertexShader.indexOf('uniform float uSwim;')).toBeLessThan(shader.vertexShader.indexOf('void main'));
    });

    it('uses one stable program key, so every level reuses the same program', () => {
        const a = new MeshStandardMaterial();
        const b = new MeshStandardMaterial();
        addSwimToMaterial(a);
        addSwimToMaterial(b);
        expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
    });
});
