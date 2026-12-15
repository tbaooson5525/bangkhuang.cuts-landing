// Shaders ported from the original photoyoshi.com bundle.
// Plane shaders are kept as-is; the full-screen post effects had dead code removed.

export const passthroughVert = `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

export const homePlaneFrag = `varying vec2 vUv;
uniform sampler2D noise;
uniform sampler2D tA;
uniform float hoverN;
uniform int f_type;
uniform bool u_isHovered;
uniform vec2 vUvScale;
uniform float opacityN;
uniform float scrollPow;
uniform float u_time;
uniform vec2 uMouse;
uniform float radius;
uniform vec2 u_res;
uniform float mode;        //mode

float random(vec2 st) {
    float seed = dot(st, vec2(501., 302.));
    return fract(sin(seed) * 1000. * (u_time + 1.));
}
float circle(in vec2 _st, in float _radius, in float blurriness) {
    vec2 dist = _st;
    return 1. - smoothstep(_radius - (_radius * blurriness), _radius + (_radius * blurriness), dot(dist * 0.4, dist) * 1.0);
}

void main() {
    if(f_type == 1) {

          //Texture
        vec2 uv = (vUv - 0.5) * vUvScale + 0.5;
        if(uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { discard; }


        vec2 distortedUv = uv + vec2(
            sin(uv.y * 50.0 + u_time) * 0.001,
            cos(uv.x * 50.0 + u_time) * 0.001
        );
          //Texture
        vec4  color       = texture2D(tA, uv);
        float gray        = (color.r + color.g + color.b) / 3.0;
        float opacity     = u_isHovered ? color.a : opacityN;
        vec4  colorD      = texture2D(tA, distortedUv);//full
              colorD.rgb += 0.01;
        vec4  colorC      = texture2D(tA, distortedUv);//grid
              colorC.rgb += 0.05;

          //circle
        vec2  res            = u_res;
        vec2  st             = gl_FragCoord.xy / res.xy - vec2(0.5);
              st.y          *= u_res.y / u_res.x;
        vec2  mouse          = uMouse - .5;
              mouse.y       *= u_res.y / u_res.x;
              mouse         *= -1.;
        vec2  circlePos      = st + mouse;
        float c              = circle(circlePos, 0.015, 0.015) * 1.;
        float mouseDistance  = length(circlePos);


        float outher            = smoothstep(radius, radius * (  40.0  + ( hoverN * 40.)  +  ( (mode * 300.) * hoverN))  , mouseDistance);
        vec2  adjustedCirclePos = circlePos * (1.0 - outher * 0.5);
        vec4  texSample = texture2D(noise, vUv + adjustedCirclePos * 0.2);
        float r         = outher * (1.0 + 0.0000001 * 2.0) - 0.0000001;
        float mixf      = clamp((texSample.r - r) * (1.0 / 0.0000001), 0.0, 1.0);

          //MIX&Export
        vec4 hoverColor   = mix(vec4(gray, gray, gray, opacity), color, hoverN);
        vec4 modeColor    = mix( colorC,colorD, mode);
        vec4 noiseColor   = mix(hoverColor, modeColor, mixf);
        vec4 finalColor   = mix(color, noiseColor, 1.);
        gl_FragColor      = finalColor;

    }

}`;

export const homePlaneVert = `varying vec2  vUv;
uniform int   u_type;
uniform float pw;
const float curvePower = 5.0;

void main() {

    vUv = uv;

    if(u_type == 1) {

        float normalizedX = position.x / 1.0;
        float tz          = pw * curvePower * normalizedX;
        vec3  newPosition = vec3(position.x, position.y, tz);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);


    }
}`;

export const homeEffectFrag = `uniform sampler2D tDiffuse;
uniform vec2 uMouse;
uniform vec2 resolution;
uniform int u_type;
uniform float scroll_pow;
uniform float modeChangePow;
uniform float mode;
uniform float device; // 0 = desktop, 1 = mobile
varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  if (u_type == 1) {
    // Twist
    vec2 uvTwist = uv;
    float angleX = (uv.x - 0.5) * 3.14159 * 0.9;
    uvTwist.y -= tan(angleX) * 0.15;

    // Twist 2 (mobile, almost flat)
    vec2 uvTwist2 = uv;
    float angleX2 = (uv.x - 0.5) * 3.14159;
    float blend = smoothstep(0.2, 0.8, uv.x);
    uvTwist2.y += tan(angleX2) * -0.002 * (1. - blend);
    uvTwist2.y -= tan(angleX2) * -0.002 * blend;

    // Depth (trapezoid) used while switching modes
    vec2 uvDepth2 = uv;
    float edgeInfluenceX2 = smoothstep(0.0, 0.2, uv.x) - smoothstep(0.8, 1.0, uv.x);
    uvDepth2.y -= (edgeInfluenceX2 - 1.0) * .025;

    vec2 uvFlat = uv;

    vec2 powEffect = mix(uvFlat, uvTwist, scroll_pow * 0.5);
    vec2 modeEffect = mix(powEffect, uvFlat, mode);
    vec2 modeEffect2 = mix(uvDepth2, uvTwist, 0.5);
    vec2 transitionEffect = mix(modeEffect, modeEffect2, modeChangePow);

    vec2 deviceEffect = mix(modeEffect, uvTwist2, device);
    vec2 finalUV = mix(deviceEffect, transitionEffect, modeChangePow);

    float edgeDarkness = smoothstep(0.3, 0., uv.x) + smoothstep(0.7, 1., uv.x);
    edgeDarkness = clamp(edgeDarkness, 0.0, 1.0);
    vec4 baseColor = texture2D(tDiffuse, finalUV);
    vec4 darkenedColor = baseColor * (1.0 - edgeDarkness * 0.8);

    gl_FragColor = mix(baseColor, darkenedColor, mode);
  }
}`;

export const workPlaneFrag = `varying vec2 vUv;
uniform sampler2D tA;
uniform sampler2D noise;
uniform vec2 scale;
uniform float fade;
uniform int f_type;
uniform vec2 vUvScale;
uniform float u_time;
uniform vec2 uMouse;
uniform float radius;
uniform vec2 u_res;
uniform float u_mousePow;
uniform float ttP;
uniform float zoom;
uniform float device;

float circle(in vec2 _st, in float _radius, in float blurriness) {
        vec2 dist = _st;
        return 1. - smoothstep(_radius - (_radius * blurriness), _radius + (_radius * blurriness), dot(dist * 0.4, dist) * 1.0);
}
void main() {
        if(f_type == 4) {
        //CROP
                vec2 uv = (vUv - 0.5) * vUvScale + 0.5;
                if(uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { discard; }

        // Mouse Interaction
                vec2 res = u_res;
                vec2 st = gl_FragCoord.xy / res.xy - vec2(0.5);
                st.y *= u_res.y / u_res.x;
                vec2 mouse = uMouse - 0.5;
                mouse.y *= u_res.y / u_res.x;
                mouse *= -1.0;
                vec2 circlePos = st + mouse;
                float c = circle(circlePos, 0.015, 0.015);
                float mouseDistance = length(circlePos);
                float outher = smoothstep(radius, radius * (((100. + (100. * u_mousePow)) * (1.0 - device)) + 0.025) * (1.01 - zoom)  , mouseDistance);
                vec2 adjustedCirclePos = circlePos * (1.0 - outher * 0.5);



                // vec2 refractUv = uv + vec2(sin(texSample.r * 0.02 + u_time) * 0.01, cos(texSample.g * 0.02 + u_time) * 0.01);
                // vec2 refractUv = uv + vec2(sin(uv.y * 10.0 + (u_time)) * 0.005, cos(uv.x * 10.0 + u_time) * 0.006);
                vec2 refractUv = uv + vec2(sin(uv.y * 30.0 + u_time) * 0.003, cos(uv.x * 30.0 + u_time) * 0.003);
                vec4 refractedColor = texture2D(tA, refractUv);
                vec4 texSample = texture2D(noise, refractUv);

                float dynamicScale = 1.0 + (1.0 - smoothstep(0.0, radius, mouseDistance)) * 1.0;
                vec2 noiseUV = vUv * dynamicScale;
                float r = outher * (1.0 + 0.0000001 * 2.0) - 0.0000001;
                float mixf = clamp((texSample.r - r) * (1.0 / 0.0000001), 0.0, 1.0);


                // Center Interaction
                float y = 0.0 + (ttP * 0.5);
                vec2 center = vec2(0.5, y);
                vec2 circlePos3 = uv - center;
                float centerDistance3 = length(circlePos3);
                float outher3 = smoothstep(radius, radius * (5000.0 * 0.), centerDistance3);
                vec2 adjustedCirclePos3 = circlePos3 * (1.0 - outher3 * 0.5);
                vec4 texSample3 = texture2D(noise, refractUv);
                float r3 = outher3 * (1.0 + 0.0000001 * 2.0) - 0.0000001;
                float mixf3 = clamp((texSample3.r - r3) * (1.0 / 0.0000001), 0.0, 1.0);


                //COLOR /MIX
                vec4 color = texture2D(tA, uv);
                vec4 colorNoise = vec4(refractedColor.rgb*1.09, 1.0);

                vec4 initColor        = mix(colorNoise, color, mixf3);
                vec4 finalColor       = mix(initColor, colorNoise, mixf);
                vec4 heoverOpacity    = mix(initColor,finalColor,u_mousePow);
                vec4 finalDeviceColor = mix(heoverOpacity, color, device);



                gl_FragColor          = finalDeviceColor;
        }

}`;

export const workPlaneVert = `varying vec2 vUv;
uniform int u_type;
uniform float pw;
const float curvePower = 5.0;

void main() {

    vUv = uv;

    if(u_type == 2) {

        float normalizedX = position.x / 1.0;
        float tz = pw * curvePower * normalizedX;
        vec3 newPosition = vec3(position.x, position.y, tz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);

    }
}`;

export const workEffectFrag = `varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform int u_type;
uniform float zoomTransition;

void main() {
  vec2 uv = vUv;
  if (u_type == 123) {
    vec2 centeredUV = uv - 0.5;
    float dist = length(centeredUV);
    float strength = -0.06;
    float effect = smoothstep(0.45, 0.0, dist);
    vec2 uvBulge = uv + centeredUV * effect * strength;

    gl_FragColor = texture2D(tDiffuse, mix(vUv, uvBulge, zoomTransition));
  }
}`;

export const aboutPlaneFrag = `varying vec2 vUv;
uniform sampler2D tA;
uniform sampler2D tB;
uniform sampler2D noise;
uniform float hoverN;
uniform int f_type;
uniform bool u_isHovered;
uniform vec2 vUvScale;
uniform float opacityN;
uniform float u_time;
uniform vec2 uMouse;
uniform float radius;
uniform float ttP;
uniform vec2 u_res;
uniform float device; //1.mob
uniform float u_mousePow;

float circle(in vec2 _st, in float _radius, in float blurriness) {
  vec2 dist = _st;
  return 1. - smoothstep(_radius - (_radius * blurriness), _radius + (_radius * blurriness), dot(dist * 0.4, dist) * 1.0);
}
void main() {

  if(f_type == 1) {

    //CROP
    vec2 uv = (vUv - 0.5) * vUvScale + 0.5;
    if(uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      discard;
    }

    //Mouse
    float y = 0.0 + (ttP * .5);
    vec2 center = vec2(0.5, y);
    vec2 circlePos = uv - center;
    float centerDistance = length(circlePos);
    float outher = smoothstep(radius, radius * (2200. * ttP) * (1.0 - device), centerDistance);
    vec2 adjustedCirclePos = circlePos * (1.0 - outher * 0.5);
    vec4 texSample = texture2D(noise, uv + adjustedCirclePos * 0.02);
    float r = outher * (1.0 + 0.0000001 * 2.0) - 0.0000001;
    float mixf = clamp((texSample.r - r) * (1.0 / 0.0000001), 0.0, 1.0);

    vec2 refractUv = uv + vec2(sin(uv.y * 50.0 + u_time) * 0.003, cos(uv.x * 50.0 + u_time) * 0.003);
    vec4 refractedColor = texture2D(tA, refractUv);

    //Noise
    vec2 res = u_res;
    vec2 st = gl_FragCoord.xy / res.xy - vec2(0.5);
    st.y *= u_res.y / u_res.x;
    vec2 mouse = uMouse - .5;
    mouse.y *= u_res.y / u_res.x;
    mouse *= -1.;
    vec2 circlePos2 = st + mouse;
    float c = circle(circlePos2, 0.015, 0.015);
    float mouseDistance = length(circlePos2);
    float outher2 = smoothstep(radius, radius * 80.5 * (1.0 - device), mouseDistance);
    vec2 adjustedCirclePos2 = circlePos2 * (1.0 - outher * 0.5);
    vec4 texSample2 = texture2D(noise, refractUv);
    float r2 = outher2 * (1.0 + 0.0000001 * 2.0) - 0.0000001;
    float mixf2 = clamp((texSample2.r - r2) * (1.0 / 0.0000001), 0.0, 1.0);

    //COLOR / MIX
    vec4 color = texture2D(tA, uv);
    vec4 colorNoise = vec4(refractedColor.rgb * 1.05, 1.);
    vec4 initColor = mix(colorNoise, vec4(color.rgb * 1.0, 1.), mixf);
    vec4 finalColor = mix(initColor, colorNoise, mixf2);
    vec4 heoverOpacity = mix(initColor, finalColor, u_mousePow);

    gl_FragColor = heoverOpacity;
  }

}`;

export const aboutPlaneVert = `varying float vDisp;
varying vec2 vUv;

uniform int u_type;
uniform float pw;
uniform vec2 uMouse;

const float curvePower = 300.0;

const float twistPower = 10.;
const float twistHeight = 10.0;
const float twistDepth = 5.0;
const float twistAngle = 180.0;

vec4 twist(vec4 pos, float t) {
    float st = sin(t);
    float ct = cos(t);
    float wt = sin(t);
    vec4 new_pos;
    new_pos.x = pos.x * ct - pos.z * st;
    new_pos.z = (pos.x * st + pos.z * ct) * twistDepth;
    new_pos.y = pos.y;
    new_pos.w = pos.w;
    return (new_pos);
}

void main() {
    vUv = uv;

    if(u_type == 1) {

        float normalizedX = (position.x / 50.0) - 1.0;
        float tz = (curvePower * pw) * (1.0 - abs(normalizedX));
        vec3 newPosition = vec3(position.x, position.y, tz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
    }
}`;

export const aboutEffectFrag = `uniform int u_type;
uniform vec2 uMouse;
uniform vec2 resolution;
uniform sampler2D tDiffuse;

varying vec2 vUv;

float circle(vec2 uv, vec2 disc_center, float disc_radius, float border_size) {
    uv -= disc_center;
    uv *= resolution;
    float dist = sqrt(dot(uv, uv));
    return smoothstep(disc_radius + border_size, disc_radius - border_size, dist);
}

float hash(vec2 p) {
    float h = dot(p, vec2(1.0, 1.0));
    return fract(tan(h) * 0.1);
}

void main() {
    vec2 uv = vUv;

    if(u_type == 123) {

        float hash = hash(vUv * 0.5);
        float c = circle(uv, uMouse, 0.0, 0.06) * 0.1;
        vec2 warpedUV = vUv + vec2(hash - 0.5) * c ;


        vec2 finalUV = mix(uv, warpedUV, 0.);
        gl_FragColor = texture2D(tDiffuse, finalUV);
    }
}`;

