(function () {
  function createMaterials(T) {
    const uniforms = {
      seconds: { value: 0 }, sun: { value: new T.Vector3() },
      silk: { value: new T.Color() }, light: { value: new T.Color() },
    };
    const pigmentNoise = `
      float fleck(vec2 q) {
        vec3 a = fract(q.xyx * vec3(.1031,.1030,.0973));
        a += dot(a, a.yzx + 33.33);
        return fract((a.x+a.y)*a.z);
      }
      float stain(vec2 q) {
        vec2 cell = floor(q);
        vec2 f = smoothstep(vec2(0.), vec2(1.), fract(q));
        return mix(mix(fleck(cell), fleck(cell+vec2(1,0)), f.x),
          mix(fleck(cell+vec2(0,1)), fleck(cell+1.), f.x), f.y);
      }`;
    const vertexShader = `
      varying vec3 p, n;
      varying vec2 st;
      void main() {
        st = uv;
        p = (modelMatrix * vec4(position, 1.)).xyz;
        n = mat3(modelMatrix) * normal;
        #ifdef SKY
          p += cameraPosition;
        #endif
        vec3 projected = p;
        #ifdef MIRROR
          projected.y *= -1.;
        #endif
        gl_Position = projectionMatrix * viewMatrix * vec4(projected, 1.);
        #ifdef SKY
          gl_Position.z = gl_Position.w;
        #endif
      }`;
    function paint(body, options = {}) {
      return new T.ShaderMaterial({
        uniforms, vertexShader, ...options,
        fragmentShader: `
          uniform vec3 silk, sun, light;
          uniform float seconds;
          ${pigmentNoise}
          varying vec3 p, n;
          varying vec2 st;
          void main() {
            vec3 ray = p - cameraPosition;
            float range = length(ray);
            float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))) - .5;
            vec3 color;
            float alpha = 1.;
            ${body}
            gl_FragColor = vec4(color, alpha);
            #include <colorspace_fragment>
            gl_FragColor.rgb += grain * .027;
          }`,
      });
    }
    const sky = paint(`
      vec3 dir = normalize(ray);
      float glow = max(0., dot(dir, sun));
      color = mix(silk, vec3(.19,.42,.47) * light, smoothstep(.02,.93,dir.y));
      color += vec3(.5,.32,.13) * (pow(glow,16.) + smoothstep(.9987,.999,glow));
      color += .009 * sin(gl_FragCoord.x * 2.2);
    `, { side: T.BackSide, depthWrite: false, defines: { SKY: 1 } });

    const terrain = paint(`
      if (p.y < 0.) discard;
      vec3 norm = normalize(n);
      vec2 q = p.xz + vec2(.13,.09)*p.y;
      float vein = stain(q*.32) + .55*stain(q*1.7) - .775;
      float h = p.y + 5.*vein + 5.*norm.x;
      vec3 ochre = vec3(.66,.365,.12);
      vec3 malachite = vec3(.035,.41,.23);
      vec3 azurite = vec3(.015,.16,.385);
      color = mix(ochre, malachite, smoothstep(0.,17.,h));
      color = mix(color, azurite, smoothstep(14.,68.,h + 18.*(1.-norm.y)));
      float wash = .5 + .64*max(0.,dot(norm,sun)) + .17*vein;
      color *= light * wash * (.59 + .41*smoothstep(.05,.62,norm.y));
      float belt = exp(-abs(p.y-44.-5.*sin(p.x*.063+p.z*.04))*.095);
      float haze = smoothstep(30.,390.,range);
      color = mix(color, silk, haze + (1.-haze)*(.25*belt + .18*exp(-p.y*.09)));
    `);
    const reflection = terrain.clone();
    reflection.uniforms = uniforms;
    reflection.defines = { MIRROR: 1 };
    reflection.side = T.BackSide;
    const water = paint(`
      float wave = stain(vec2(p.x*.43,p.z*4.) + seconds*vec2(.19,.7));
      float glint = smoothstep(.79,.96,wave);
      color = mix(vec3(.055,.34,.31)*light, silk, .23 + .45*smoothstep(40.,310.,range));
      color += .34*glint*light;
      alpha = .45 + .35*abs(normalize(ray).y) + .16*glint;
    `, { transparent: true });
    const mist = paint(`
      vec2 q = st*2.-1.;
      q.y += .24*sin(q.x*6.+seconds*.18) + .12*sin(q.x*15.);
      alpha = .52 * pow(max(0.,1.-dot(q,q)),2.) * smoothstep(1.,18.,range);
      color = silk * 1.14;
    `, { transparent: true, depthWrite: false, side: T.DoubleSide });
    const falls = paint(`
      float stream = sin(44.*st.x + sin(13.*st.y + seconds*4.));
      color = mix(silk,vec3(.28,.71,.8),.35) * (1.07 + .14*stream + .1*sin(90.*st.y + seconds*8.));
      alpha = .77 + .18*stream;
    `, { transparent: true, side: T.DoubleSide });
    return { uniforms, sky, terrain, reflection, water, mist, falls };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { createMaterials };
  else window.ShowcaseShaders = { createMaterials };
})();
