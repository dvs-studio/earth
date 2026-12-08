cbuffer WaterConstants : register(b0) {
  float4x4 uViewProj;
  float4 uWaterTimeParams;   // x: waveTime, y: texTime, z: waterLevel, w: waterRadius
  float4 uWaterModeParams;   // x: surfaceMode (0=Plane, 1=Ocean), y: waveScale, z: waveAmp, w: waveDirRad
  float4 uWaterDetailParams; // x: waveSpeed, y: waveDetail (1..4), z: oceanSeed, w: worldSize
  float4 uWaterColorTint;    // rgb: shallow tint, a: opacity
  float4 uWaterDeepColor;    // rgb: deep tint, a: shoreDepth
};

Texture2D uTerrainHeightTex : register(t0);
SamplerState uLinearClamp : register(s0);

struct WaterPSInput {
  float4 clipPos   : SV_POSITION;
  float3 worldPos  : TEXCOORD0;
  float3 worldNorm : TEXCOORD1;
  float2 uv        : TEXCOORD2;
};

float4 main(WaterPSInput input) : SV_TARGET {
  float waterRadius = uWaterTimeParams.w;
  float boundDist = max(abs(input.worldPos.x), abs(input.worldPos.z));
  if (boundDist > waterRadius + 0.001) {
    discard;
  }

  float worldSize = max(1.0, uWaterDetailParams.w);
  float halfWorld = worldSize * 0.5;
  float outsideTerrain = max(0.0, boundDist - halfWorld);
  float2 rawUv = (input.worldPos.xz / worldSize) + 0.5;
  float2 safeUv = clamp(rawUv, 0.004, 0.996);

  float hNorm = uTerrainHeightTex.Sample(uLinearClamp, safeUv).r;
  float terrainY = hNorm * 80.0 - 20.0;
  float insideDepth = max(0.0, uWaterTimeParams.z - terrainY);
  float openOceanFactor = smoothstep(0.0, 4.0, outsideTerrain);
  float depth = lerp(insideDepth, max(insideDepth, uWaterDeepColor.a), openOceanFactor);

  float depthFactor = saturate(depth / max(0.25, uWaterDeepColor.a));
  float3 baseCol = lerp(uWaterColorTint.rgb, uWaterDeepColor.rgb, depthFactor);

  // Independent surface texture sheen animation (Plane & Ocean modes)
  float texT = uWaterTimeParams.y;
  float2 flow = float2(cos(uWaterModeParams.w), sin(uWaterModeParams.w)) * texT * 0.45;
  float ripple = sin(input.worldPos.x * 0.6 + flow.x) * cos(input.worldPos.z * 0.6 + flow.y);
  baseCol += ripple * 0.035;

  float edgeFeather = 1.0 - smoothstep(max(0.0, waterRadius - 0.18), waterRadius, boundDist);
  float alpha = saturate(uWaterColorTint.a * lerp(0.55, 1.0, depthFactor)) * edgeFeather;
  return float4(saturate(baseCol), alpha);
}
