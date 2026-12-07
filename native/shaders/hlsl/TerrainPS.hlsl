cbuffer FrameConstants : register(b0) {
  float4x4 uViewProj;
  float4 uSunDirAndExposure;
  float4 uLayerScales;
  float4 uOverlayParams;      // x: overlayMode, y: waterLevel
  float4 uLayerRandParams[4]; // x: offsetX, y: offsetY, z: rotationRad, w: randomAmount
  float4 uLayerExtraParams;   // x..w: seed per channel
};

Texture2D uLayer0Albedo : register(t0);
Texture2D uLayer1Albedo : register(t1);
Texture2D uLayer2Albedo : register(t2);
Texture2D uLayer3Albedo : register(t3);
SamplerState uLinearWrap : register(s0);

struct PSInput {
  float4 clipPos   : SV_POSITION;
  float3 worldPos  : TEXCOORD0;
  float3 worldNorm : TEXCOORD1;
  float4 weights   : COLOR0;
};

float cellHash2(float2 p, float seed) {
  float3 q = float3(p.x, p.y, seed * 0.137);
  return frac(sin(dot(q, float3(127.1, 311.7, 74.7))) * 43758.5453);
}

float2 transformLayerUv(float2 uv, float4 randParams, float seed, out float colorTint) {
  float c = cos(randParams.z);
  float s = sin(randParams.z);
  float2 p = uv + randParams.xy;
  float2 rotUv = float2(p.x * c - p.y * s, p.x * s + p.y * c);

  float amt = saturate(randParams.w);
  colorTint = 1.0;
  if (amt <= 1e-4) {
    return rotUv;
  }

  float2 cell = floor(rotUv);
  float h0 = cellHash2(cell, seed);
  float h1 = cellHash2(cell + float2(1.0, 0.0), seed + 17.0);
  float scaleJitter = 1.0 + (h0 - 0.5) * 0.30 * amt;
  colorTint = clamp(1.0 + (h1 - 0.5) * 0.36 * amt, 0.65, 1.35);
  return rotUv * scaleJitter + float2(h0 - 0.5, h1 - 0.5) * (amt * 0.35);
}

float3 sampleTriplanar(Texture2D tex, float3 wp, float3 n, float scale, float sharpness, float4 randParams, float seed) {
  float3 an = pow(abs(n) + 1e-4, sharpness);
  float3 blend = an / max(1e-4, an.x + an.y + an.z);

  float tintX, tintY, tintZ;
  float2 uvX = transformLayerUv(wp.zy * scale, randParams, seed, tintX);
  float2 uvY = transformLayerUv(wp.xz * scale, randParams, seed, tintY);
  float2 uvZ = transformLayerUv(wp.xy * scale, randParams, seed, tintZ);

  float3 cx = tex.Sample(uLinearWrap, uvX).rgb * tintX;
  float3 cy = tex.Sample(uLinearWrap, uvY).rgb * tintY;
  float3 cz = tex.Sample(uLinearWrap, uvZ).rgb * tintZ;
  return cx * blend.x + cy * blend.y + cz * blend.z;
}

float4 main(PSInput input) : SV_TARGET {
  float3 n = normalize(input.worldNorm);
  float4 w = max(input.weights, 0.0);
  float sumW = max(1e-4, w.x + w.y + w.z + w.w);
  w /= sumW;

  float3 c0 = sampleTriplanar(uLayer0Albedo, input.worldPos, n, uLayerScales.x, 4.0, uLayerRandParams[0], uLayerExtraParams.x);
  float3 c1 = sampleTriplanar(uLayer1Albedo, input.worldPos, n, uLayerScales.y, 5.0, uLayerRandParams[1], uLayerExtraParams.y);
  float3 c2 = sampleTriplanar(uLayer2Albedo, input.worldPos, n, uLayerScales.z, 3.5, uLayerRandParams[2], uLayerExtraParams.z);
  float3 c3 = sampleTriplanar(uLayer3Albedo, input.worldPos, n, uLayerScales.w, 4.5, uLayerRandParams[3], uLayerExtraParams.w);

  float3 albedo = c0 * w.x + c1 * w.y + c2 * w.z + c3 * w.w;
  float3 sunDir = normalize(uSunDirAndExposure.xyz);
  float ndotl = saturate(dot(n, sunDir));
  float3 lit = albedo * (0.28 + 0.85 * ndotl) * uSunDirAndExposure.w;
  return float4(saturate(lit), 1.0);
}
